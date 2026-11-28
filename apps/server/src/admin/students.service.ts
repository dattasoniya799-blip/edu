import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type Redis from 'ioredis';
import type { MasteryItemDto, PageResp, StudentDto } from '@jingyun/contracts';
import { AuditService } from '../audit/audit.service';
import type { JwtUser } from '../auth/auth.service';
import { hashPassword, randomReadablePassword } from '../auth/password.util';
import { clearAccountDisabled, markAccountDisabled, markPasswordReset } from '../auth/pwd-reset';
import { maskSensitive } from '../common/logging/mask';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { StudentInputDto, StudentListQueryDto } from './admin.dto';
import { COURSE_ROSTER_MAX } from './courses.service';
import { daysAgoUtc, num, profileField } from '../common/helpers';

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly cfg: ConfigService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  // ---------------- 列表 ----------------
  async list(q: StudentListQueryDto): Promise<PageResp<StudentDto>> {
    const where = {
      role: 'student' as const,
      deletedAt: null,
      ...(q.status ? { status: q.status } : {}),
      ...(q.courseId
        ? { enrollments: { some: { courseId: BigInt(q.courseId), status: 'active' } } }
        : {}),
      ...(q.keyword
        ? {
            OR: [
              { name: { contains: q.keyword } },
              { phone: { contains: q.keyword } },
              { studentNo: { contains: q.keyword } },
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
    return { items: await this.decorate(rows.map((r) => r.id)), total };
  }

  // ---------------- 创建(自动生成初始密码,active) ----------------
  async create(user: JwtUser, dto: StudentInputDto, ip?: string): Promise<StudentDto> {
    // 自定义学号统一 trim + 大写落库,与登录时的归一口径一致(走查 H-1)
    const studentNo = dto.studentNo?.trim().toUpperCase() || (await this.nextNo());
    await this.assertStudentNoFree(studentNo);
    const courseIds = await this.assertCoursesExist(dto.courseIds ?? []);

    // 初始密码:创建即可登录;明文不入库不入响应,管理员经 reset-password 取回明文告知学生
    const passwordHash = await hashPassword(randomReadablePassword());

    const orgId = BigInt(user.orgId);
    const created = await this.prisma.client.$transaction(async (tx) => {
      if (courseIds.length) {
        const counts = await tx.courseStudent.groupBy({
          by: ['courseId'],
          where: { courseId: { in: courseIds }, status: 'active' },
          _count: { _all: true },
        });
        for (const c of counts) {
          if (c._count._all + 1 > COURSE_ROSTER_MAX) {
            throw new ConflictException(
              `课程在册学生不能超过 ${COURSE_ROSTER_MAX} 人(本次操作后将达 ${c._count._all + 1} 人)`,
            );
          }
        }
      }
      const s = await tx.user.create({
        data: {
          orgId,
          role: 'student',
          name: dto.name,
          phone: dto.parentPhone,
          studentNo,
          status: 'active', // 账号密码登录:创建即激活(已无扫码激活流程)
          passwordHash,
          profile: { grade: dto.grade },
        },
      });
      if (courseIds.length) {
        await tx.courseStudent.createMany({
          data: courseIds.map((cid) => ({ orgId, courseId: cid, studentId: s.id })),
        });
      }
      return s;
    });
    await this.audit.log({
      actorId: user.uid, orgId: user.orgId, action: 'admin.student.create',
      targetType: 'user', targetId: num(created.id), ip,
    });
    const [item] = await this.decorate([created.id]);
    return item;
  }

  // ---------------- 编辑 ----------------
  async update(user: JwtUser, id: number, dto: StudentInputDto, ip?: string): Promise<null> {
    const s = await this.findStudentOr404(id);
    const studentNo = dto.studentNo?.trim().toUpperCase() || s.studentNo || (await this.nextNo());
    if (studentNo !== s.studentNo) await this.assertStudentNoFree(studentNo);

    if (dto.courseIds) await this.syncEnrollments(BigInt(user.orgId), s.id, dto.courseIds);
    await this.prisma.client.user.update({
      where: { id: s.id },
      data: {
        name: dto.name,
        phone: dto.parentPhone,
        studentNo,
        profile: { grade: dto.grade },
      },
    });
    await this.audit.log({
      actorId: user.uid, orgId: user.orgId, action: 'admin.student.update',
      targetType: 'user', targetId: id, ip,
    });
    return null;
  }

  // ---------------- 档案(课程+设备+学情摘要;教师仅可查所授课程学生且家长手机号脱敏) ----------------
  async profile(
    id: number,
    actor?: JwtUser,
  ): Promise<{ student: StudentDto; mastery: MasteryItemDto[]; wrongOpenCount: number }> {
    const s = await this.findStudentOr404(id);
    if (actor?.role === 'teacher') {
      const taught = await this.prisma.client.courseStudent.findFirst({
        where: {
          studentId: s.id,
          course: { teacherId: BigInt(actor.uid), deletedAt: null },
        },
        select: { id: true },
      });
      if (!taught) throw new NotFoundException('学生不存在');
    }
    const [snapshots, wrongOpenCount, [student]] = await Promise.all([
      this.prisma.client.masterySnapshot.findMany({
        where: { studentId: s.id },
        include: { node: { select: { name: true, graph: { select: { graphType: true } } } } },
        orderBy: { nodeId: 'asc' },
      }),
      this.prisma.client.wrongBookEntry.count({ where: { studentId: s.id, status: 'open' } }),
      this.decorate([s.id]),
    ]);
    const mastery: MasteryItemDto[] = snapshots.map((m) => ({
      nodeId: num(m.nodeId),
      nodeName: m.node.name,
      graphType: m.node.graph.graphType,
      mastery: m.mastery,
      sampleCount: m.sampleCount,
    }));
    const safeStudent =
      actor?.role === 'teacher'
        ? { ...student, parentPhone: maskSensitive(student.parentPhone) }
        : student;
    return { student: safeStudent, mastery, wrongOpenCount };
  }

  // ---------------- 重置学生密码(返回明文临时密码) ----------------
  async resetPassword(user: JwtUser, id: number, ip?: string): Promise<{ password: string }> {
    const s = await this.findStudentOr404(id);
    const password = randomReadablePassword();
    await this.prisma.client.user.update({
      where: { id: s.id },
      data: { passwordHash: await hashPassword(password) },
    });
    await this.revokeRefreshTokens(id); // 重置后旧刷新令牌全部作废(与 TeachersService 同口径)
    await markPasswordReset(this.redis, this.cfg, id); // 旧 access token 也立即失效(守卫拦截)
    await this.audit.log({
      actorId: user.uid, orgId: user.orgId, action: 'admin.student.reset_password',
      targetType: 'user', targetId: id, ip,
    });
    return { password };
  }

  /** 与 A1 AuthService 的 Redis 键约定一致(rt:{jti} / rtu:{uid}) */
  private async revokeRefreshTokens(uid: number) {
    const jtis = await this.redis.smembers(`rtu:${uid}`);
    if (jtis.length) await this.redis.del(...jtis.map((j) => `rt:${j}`));
    await this.redis.del(`rtu:${uid}`);
  }

  // ---------------- 停用(仅置 status=disabled,非删除,不写 deletedAt;与 TeachersService.disable 同口径) ----------------
  async disable(user: JwtUser, id: number, ip?: string): Promise<null> {
    const s = await this.findStudentOr404(id);
    await this.prisma.client.user.update({
      where: { id: s.id },
      data: { status: 'disabled' },
    });
    await this.revokeRefreshTokens(id); // 停用即作废其全部刷新令牌
    await markAccountDisabled(this.redis, this.cfg, id); // 已签发的 access token 立即失效(走查 D-1)
    await this.audit.log({
      actorId: user.uid, orgId: user.orgId, action: 'admin.student.disable',
      targetType: 'user', targetId: id, ip,
    });
    return null;
  }

  // ---------------- 启用(置 status=active) ----------------
  async enable(user: JwtUser, id: number, ip?: string): Promise<null> {
    const s = await this.findStudentOr404(id);
    await this.prisma.client.user.update({
      where: { id: s.id },
      data: { status: 'active' },
    });
    await clearAccountDisabled(this.redis, this.cfg, id); // 解除停用位 + 吊销启用前旧 token(需重新登录)
    await this.audit.log({
      actorId: user.uid, orgId: user.orgId, action: 'admin.student.enable',
      targetType: 'user', targetId: id, ip,
    });
    return null;
  }

  // ---------------- 内部 ----------------
  private async findStudentOr404(id: number) {
    const s = await this.prisma.client.user.findFirst({
      where: { id: BigInt(id), role: 'student', deletedAt: null },
    });
    if (!s) throw new NotFoundException('学生不存在');
    return s;
  }

  private async assertStudentNoFree(studentNo: string) {
    const dup = await this.prisma.client.user.findFirst({ where: { studentNo } });
    if (dup) throw new ConflictException('学号已存在');
  }

  private async assertCoursesExist(courseIds: number[]): Promise<bigint[]> {
    if (!courseIds.length) return [];
    const ids = [...new Set(courseIds)].map(BigInt);
    const found = await this.prisma.client.course.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { id: true },
    });
    if (found.length !== ids.length) throw new NotFoundException('课程不存在');
    return ids;
  }

  /** 全量同步选课:缺的补 active,多的置 quit(保留历史),并校验目标课程在册上限 */
  private async syncEnrollments(orgId: bigint, studentId: bigint, courseIds: number[]) {
    const target = await this.assertCoursesExist(courseIds);
    const targetSet = new Set(target.map(String));
    const existing = await this.prisma.client.courseStudent.findMany({ where: { studentId } });
    const existingMap = new Map(existing.map((e) => [String(e.courseId), e]));

    const newlyActiveCourses = target.filter((cid) => existingMap.get(String(cid))?.status !== 'active');
    if (newlyActiveCourses.length) {
      const counts = await this.prisma.client.courseStudent.groupBy({
        by: ['courseId'],
        where: { courseId: { in: newlyActiveCourses }, status: 'active' },
        _count: { _all: true },
      });
      for (const c of counts) {
        if (c._count._all + 1 > COURSE_ROSTER_MAX) {
          throw new ConflictException(
            `课程在册学生不能超过 ${COURSE_ROSTER_MAX} 人(本次操作后将达 ${c._count._all + 1} 人)`,
          );
        }
      }
    }

    for (const cid of target) {
      const cur = existingMap.get(String(cid));
      if (!cur) {
        await this.prisma.client.courseStudent.create({ data: { orgId, courseId: cid, studentId } });
      } else if (cur.status !== 'active') {
        await this.prisma.client.courseStudent.update({ where: { id: cur.id }, data: { status: 'active' } });
      }
    }
    for (const e of existing) {
      if (!targetSet.has(String(e.courseId)) && e.status === 'active') {
        await this.prisma.client.courseStudent.update({ where: { id: e.id }, data: { status: 'quit' } });
      }
    }
  }

  private async nextNo(): Promise<string> {
    const rows = await this.prisma.client.user.findMany({
      where: { studentNo: { startsWith: 'S-' } },
      select: { studentNo: true },
    });
    const max = rows.reduce((m, r) => {
      const n = Number(r.studentNo?.slice(2));
      return Number.isFinite(n) && n > m ? n : m;
    }, 0);
    return `S-${String(max + 1).padStart(4, '0')}`;
  }

  /** 组装 StudentDto(课程/设备/近 7 天学习时长) */
  private async decorate(ids: bigint[]): Promise<StudentDto[]> {
    if (!ids.length) return [];
    const [rows, study] = await Promise.all([
      this.prisma.client.user.findMany({
        where: { id: { in: ids } },
        include: {
          enrollments: {
            where: { status: 'active', course: { deletedAt: null } },
            include: { course: { select: { id: true, name: true, classType: true } } },
            orderBy: { courseId: 'asc' },
          },
        },
        orderBy: { id: 'asc' },
      }),
      this.prisma.client.attempt.groupBy({
        by: ['studentId'],
        where: { studentId: { in: ids }, startedAt: { gte: daysAgoUtc(7) } },
        _sum: { durationSec: true },
      }),
    ]);
    const studyMap = new Map(study.map((s) => [String(s.studentId), s._sum.durationSec ?? 0]));
    // 维持入参顺序
    const byId = new Map(rows.map((r) => [String(r.id), r]));
    return ids
      .map((id) => byId.get(String(id)))
      .filter((u): u is NonNullable<typeof u> => !!u)
      .map((u) => ({
        id: num(u.id),
        name: u.name,
        studentNo: u.studentNo ?? '',
        parentPhone: u.phone ?? '',
        grade: profileField(u.profile, 'grade'),
        status: u.status,
        courses: u.enrollments.map((e) => ({
          id: num(e.course.id),
          name: e.course.name,
          classType: e.course.classType,
        })),
        weekStudySec: studyMap.get(String(u.id)) ?? 0,
      }));
  }
}
