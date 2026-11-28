import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import type { PageResp, TeacherDto } from '@jingyun/contracts';
import { AuditService } from '../audit/audit.service';
import type { JwtUser } from '../auth/auth.service';
import { hashPassword, randomReadablePassword } from '../auth/password.util';
import { clearAccountDisabled, markAccountDisabled, markPasswordReset } from '../auth/pwd-reset';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { TeacherInputDto, TeacherListQueryDto } from './admin.dto';
import { num, profileField } from '../common/helpers';

type UserRow = {
  id: bigint;
  name: string;
  phone: string | null;
  teacherNo: string | null;
  status: 'active' | 'disabled' | 'pending';
  profile: unknown;
};

@Injectable()
export class TeachersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cfg: ConfigService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  // ---------------- 列表 ----------------
  async list(q: TeacherListQueryDto): Promise<PageResp<TeacherDto>> {
    const where = {
      role: 'teacher' as const,
      deletedAt: null,
      ...(q.status ? { status: q.status } : {}),
      ...(q.keyword
        ? {
            OR: [
              { name: { contains: q.keyword } },
              { phone: { contains: q.keyword } },
              { teacherNo: { contains: q.keyword } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.client.user.findMany({
        where,
        orderBy: { id: 'asc' },
        skip: (q.page - 1) * q.size,
        take: q.size,
      }),
      this.prisma.client.user.count({ where }),
    ]);
    return { items: await this.decorate(rows), total };
  }

  // ---------------- 创建(自动生成初始密码,active) ----------------
  async create(user: JwtUser, dto: TeacherInputDto, ip?: string): Promise<TeacherDto> {
    await this.assertPhoneFree(dto.phone);
    const teacherNo = dto.teacherNo ?? (await this.nextNo());
    await this.assertTeacherNoFree(teacherNo);

    // 初始密码:创建即可登录;明文不入库不入响应,管理员经 reset-password 取回明文告知教师
    const created = await this.prisma.client.user.create({
      data: {
        orgId: BigInt(user.orgId),
        role: 'teacher',
        name: dto.name,
        phone: dto.phone,
        teacherNo,
        passwordHash: await hashPassword(randomReadablePassword()),
        status: 'active',
        profile: { stage: dto.stage, subject: dto.subject },
      },
    });
    await this.audit.log({
      actorId: user.uid, orgId: user.orgId, action: 'admin.teacher.create',
      targetType: 'user', targetId: num(created.id), ip,
    });
    const [item] = await this.decorate([created]);
    return item;
  }

  // ---------------- 编辑 ----------------
  async update(user: JwtUser, id: number, dto: TeacherInputDto, ip?: string): Promise<null> {
    const t = await this.findTeacherOr404(id);
    await this.assertPhoneFree(dto.phone, t.id);
    const teacherNo = dto.teacherNo ?? t.teacherNo ?? (await this.nextNo());
    if (teacherNo !== t.teacherNo) await this.assertTeacherNoFree(teacherNo);

    await this.prisma.client.user.update({
      where: { id: t.id },
      data: {
        name: dto.name,
        phone: dto.phone,
        teacherNo,
        profile: { stage: dto.stage, subject: dto.subject },
      },
    });
    await this.audit.log({
      actorId: user.uid, orgId: user.orgId, action: 'admin.teacher.update',
      targetType: 'user', targetId: id, ip,
    });
    return null;
  }

  // ---------------- 停用(仅置 status=disabled,非删除,不写 deletedAt) ----------------
  async disable(user: JwtUser, id: number, ip?: string): Promise<null> {
    const t = await this.findTeacherOr404(id);
    await this.prisma.client.user.update({
      where: { id: t.id },
      data: { status: 'disabled' },
    });
    await this.revokeRefreshTokens(id); // 停用即作废其全部刷新令牌
    await markAccountDisabled(this.redis, this.cfg, id); // 已签发的 access token 立即失效(走查 D-1)
    await this.audit.log({
      actorId: user.uid, orgId: user.orgId, action: 'admin.teacher.disable',
      targetType: 'user', targetId: id, ip,
    });
    return null;
  }

  // ---------------- 启用(置 status=active) ----------------
  async enable(user: JwtUser, id: number, ip?: string): Promise<null> {
    const t = await this.findTeacherOr404(id);
    await this.prisma.client.user.update({
      where: { id: t.id },
      data: { status: 'active' },
    });
    await clearAccountDisabled(this.redis, this.cfg, id); // 解除停用位 + 吊销启用前旧 token(需重新登录)
    await this.audit.log({
      actorId: user.uid, orgId: user.orgId, action: 'admin.teacher.enable',
      targetType: 'user', targetId: id, ip,
    });
    return null;
  }

  // ---------------- 重置密码(返回明文临时密码,无短信) ----------------
  async resetPassword(user: JwtUser, id: number, ip?: string): Promise<{ password: string }> {
    const t = await this.findTeacherOr404(id);
    const password = randomReadablePassword();
    await this.prisma.client.user.update({
      where: { id: t.id },
      data: { passwordHash: await hashPassword(password) },
    });
    await this.revokeRefreshTokens(id); // 重置后旧刷新令牌全部作废
    await markPasswordReset(this.redis, this.cfg, id); // 旧 access token 也立即失效(守卫拦截)
    await this.audit.log({
      actorId: user.uid, orgId: user.orgId, action: 'admin.teacher.reset_password',
      targetType: 'user', targetId: id, ip,
    });
    return { password };
  }

  // ---------------- 内部 ----------------
  private async findTeacherOr404(id: number) {
    const t = await this.prisma.client.user.findFirst({
      where: { id: BigInt(id), role: 'teacher', deletedAt: null },
    });
    if (!t) throw new NotFoundException('教师不存在');
    return t;
  }

  /** 手机号(登录账号)在本机构 admin/teacher 中唯一 */
  private async assertPhoneFree(phone: string, exceptId?: bigint) {
    const dup = await this.prisma.client.user.findFirst({
      where: {
        phone, role: { in: ['admin', 'teacher'] }, deletedAt: null,
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
    });
    if (dup) throw new ConflictException('该手机号已被其他账号使用');
  }

  private async assertTeacherNoFree(teacherNo: string) {
    const dup = await this.prisma.client.user.findFirst({ where: { teacherNo } });
    if (dup) throw new ConflictException('工号已存在');
  }

  /** 自动生成工号 T-XXXX(取现有最大序号 +1) */
  private async nextNo(): Promise<string> {
    const rows = await this.prisma.client.user.findMany({
      where: { teacherNo: { startsWith: 'T-' } },
      select: { teacherNo: true },
    });
    const max = rows.reduce((m, r) => {
      const n = Number(r.teacherNo?.slice(2));
      return Number.isFinite(n) && n > m ? n : m;
    }, 0);
    return `T-${String(max + 1).padStart(4, '0')}`;
  }

  /** 与 A1 AuthService 的 Redis 键约定一致(rt:{jti} / rtu:{uid}) */
  private async revokeRefreshTokens(uid: number) {
    const jtis = await this.redis.smembers(`rtu:${uid}`);
    if (jtis.length) await this.redis.del(...jtis.map((j) => `rt:${j}`));
    await this.redis.del(`rtu:${uid}`);
  }

  /** 批量补齐 courseCount/questionCount/resourceCount */
  private async decorate(rows: UserRow[]): Promise<TeacherDto[]> {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const [courses, questions, resources] = await Promise.all([
      this.prisma.client.course.groupBy({
        by: ['teacherId'], where: { teacherId: { in: ids }, deletedAt: null }, _count: { _all: true },
      }),
      this.prisma.client.question.groupBy({
        by: ['ownerId'], where: { ownerId: { in: ids }, deletedAt: null }, _count: { _all: true },
      }),
      this.prisma.client.resource.groupBy({
        by: ['ownerId'], where: { ownerId: { in: ids }, deletedAt: null }, _count: { _all: true },
      }),
    ]);
    const courseCnt = new Map(courses.map((c) => [String(c.teacherId), c._count._all]));
    const questionCnt = new Map(questions.map((c) => [String(c.ownerId), c._count._all]));
    const resourceCnt = new Map(resources.map((c) => [String(c.ownerId), c._count._all]));

    return rows.map((u) => ({
      id: num(u.id),
      name: u.name,
      teacherNo: u.teacherNo ?? '',
      phone: u.phone ?? '',
      stage: profileField(u.profile, 'stage'),
      subject: profileField(u.profile, 'subject'),
      status: u.status,
      courseCount: courseCnt.get(String(u.id)) ?? 0,
      questionCount: questionCnt.get(String(u.id)) ?? 0,
      resourceCount: resourceCnt.get(String(u.id)) ?? 0,
    }));
  }
}
