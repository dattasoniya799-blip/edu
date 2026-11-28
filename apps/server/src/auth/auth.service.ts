import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type Redis from 'ioredis';
import type { MeDto, OrgSettings, Role } from '@jingyun/contracts';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { AuditService } from '../audit/audit.service';
import { runWithoutTenant } from '../common/tenant-context';
import { hashPassword, randomToken, verifyPassword } from './password.util';
import {
  checkTokenRevoked,
  markPasswordReset,
  markTokenLoggedOut,
  REVOKE_MESSAGE,
  ttlSeconds,
} from './pwd-reset';

export interface JwtUser {
  uid: number;
  orgId: number;
  role: Role;
  jti?: string;
}

const RT_KEY = (jti: string) => `rt:${jti}`;
const RT_USER_KEY = (uid: number) => `rtu:${uid}`;
const LOGIN_FAIL_KEY = (kind: 'staff' | 'student', id: string, ip: string) =>
  `auth:login:fail:${kind}:${id}:${ip}`;
const LOGIN_FAIL_MAX = 10;
const LOGIN_FAIL_WINDOW_SEC = 60;

const INCR_TTL_LUA = `
local c = redis.call('INCR', KEYS[1])
if c == 1 or redis.call('TTL', KEYS[1]) < 0 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return c
`;

function candidateRank(c: { status: string; org: { status: string } }): number {
  if (c.status === 'active' && c.org.status === 'active') return 0;
  if (c.org.status === 'active') return 1;
  return 2;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly cfg: ConfigService,
    private readonly audit: AuditService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  private async assertLoginNotLocked(failKey: string): Promise<void> {
    const fails = Number((await this.redis.get(failKey).catch(() => null)) ?? 0);
    if (fails >= LOGIN_FAIL_MAX) {
      throw new HttpException('登录失败次数过多,请 1 分钟后再试', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private async recordLoginFailure(failKey: string): Promise<void> {
    await this.redis.eval(INCR_TTL_LUA, 1, failKey, String(LOGIN_FAIL_WINDOW_SEC)).catch(() => undefined);
  }

  private async clearLoginFailures(failKey: string): Promise<void> {
    await this.redis.del(failKey).catch(() => undefined);
  }

  // ---------------- 登录(admin/teacher) ----------------
  async login(phone: string, password: string, ip?: string) {
    const phoneNorm = phone.trim();
    const failKey = LOGIN_FAIL_KEY('staff', phoneNorm, (ip ?? 'unknown').trim());
    await this.assertLoginNotLocked(failKey);

    // phone 无全局唯一约束(多机构串号红线,方案见 docs/03):取全部同号账号逐一验密码定位本人,
    // 消除 findFirst 取到"别人的同号账号"就锁死的问题;不按 status 过滤——密码正确但已停用时要给出
    // 「已停用」而不是「账号或密码错误」(走查 D-4),状态判定放在验密之后,不泄露停用账号的存在性。
    // 同号跨机构并存时,优先排 active 账号+active 机构,避免停用副本遮蔽正常在用账号。
    const candidates = await runWithoutTenant(() =>
      this.prisma.client.user.findMany({
        where: {
          phone: phoneNorm,
          role: { in: ['admin', 'teacher'] },
          deletedAt: null,
        },
        include: { org: true },
      }),
    );
    candidates.sort((a, b) => candidateRank(a) - candidateRank(b));

    let user: (typeof candidates)[number] | null = null;
    let needsUpgrade = false;
    for (const c of candidates) {
      if (!c.passwordHash) continue;
      const r = await verifyPassword(password, c.passwordHash);
      if (r.ok) {
        user = c;
        needsUpgrade = r.needsUpgrade;
        break;
      }
    }
    if (!user) {
      await this.recordLoginFailure(failKey);
      throw new UnauthorizedException('账号或密码错误');
    }
    await this.clearLoginFailures(failKey);
    if (user.org.status !== 'active') throw new ForbiddenException('机构已停用');
    if (user.status !== 'active') throw new ForbiddenException('账号已停用,请联系机构管理员');

    // seed 的 scrypt 哈希 → 首次登录静默升级为 argon2
    if (needsUpgrade) {
      const upgraded = await hashPassword(password);
      await runWithoutTenant(() =>
        this.prisma.client.user.update({ where: { id: user.id }, data: { passwordHash: upgraded } }),
      );
    }

    const me = this.buildMe(user, user.org);
    const tokens = await this.issueTokens({ uid: me.id, orgId: me.orgId, role: me.role });
    await this.audit.log({
      actorId: me.id, orgId: me.orgId, action: 'auth.login',
      targetType: 'user', targetId: me.id, detail: { role: me.role }, ip,
    });
    return { ...tokens, me };
  }

  // ---------------- 学生账号密码登录 ----------------
  async studentLogin(studentNo: string, password: string, ip?: string) {
    const studentNoNorm = studentNo.trim().toUpperCase();
    const failKey = LOGIN_FAIL_KEY('student', studentNoNorm, (ip ?? 'unknown').trim());
    await this.assertLoginNotLocked(failKey);

    return runWithoutTenant(async () => {
      // studentNo 仅 org 内唯一(schema @@unique([orgId, studentNo]));登录请求不带 org,
      // 故取全部同号在读学生逐一用密码定位本人(跨 org 撞号时由密码区分)。
      // 学号归一:平板输入常带空格 / 小写(「 s-0002 」),trim + 大写后再查(走查 H-1;学号生成即为大写 S-xxxx)。
      const candidates = await this.prisma.client.user.findMany({
        where: { studentNo: studentNoNorm, role: 'student', deletedAt: null },
        include: { org: true },
      });
      candidates.sort((a, b) => candidateRank(a) - candidateRank(b));

      let matched: (typeof candidates)[number] | null = null;
      let needsUpgrade = false;
      for (const c of candidates) {
        if (!c.passwordHash) continue;
        const r = await verifyPassword(password, c.passwordHash);
        if (r.ok) {
          matched = c;
          needsUpgrade = r.needsUpgrade;
          break;
        }
      }
      if (!matched) {
        await this.recordLoginFailure(failKey);
        throw new UnauthorizedException('学号或密码错误');
      }
      await this.clearLoginFailures(failKey);
      if (matched.status !== 'active') throw new ForbiddenException('学生账号未激活或已停用');
      if (matched.org.status !== 'active') throw new ForbiddenException('机构已停用');

      // [2026-09-29] 学习时段门禁已取消(用户拍板):学生任何时间都可登录。
      // org.settings.studentHours 仍是契约字段(可读写),服务端不再据此做任何判定。

      // seed/旧 scrypt 哈希 → 首次登录静默升级为 argon2
      if (needsUpgrade) {
        const upgraded = await hashPassword(password);
        await this.prisma.client.user.update({
          where: { id: matched.id },
          data: { passwordHash: upgraded },
        });
      }

      const me = this.buildMe(matched, matched.org);
      const tokens = await this.issueTokens({ uid: me.id, orgId: me.orgId, role: 'student' });
      await this.audit.log({
        actorId: me.id, orgId: me.orgId, action: 'auth.student_login',
        targetType: 'user', targetId: me.id, ip,
      });
      return { ...tokens, me };
    });
  }

  // ---------------- 刷新轮换 ----------------
  async refresh(refreshToken: string) {
    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(refreshToken);
    } catch {
      throw new UnauthorizedException('刷新令牌无效或已过期');
    }
    if (payload.typ !== 'refresh' || !payload.jti) throw new UnauthorizedException('刷新令牌无效');

    // 轮换:旧 jti 原子作废(重放 → 401)
    const stored = await this.redis.getdel(RT_KEY(payload.jti));
    if (!stored) throw new UnauthorizedException('刷新令牌已失效');
    await this.redis.srem(RT_USER_KEY(Number(payload.uid)), payload.jti);

    // 吊销位与实时库态双校验:防停用/软删/机构停用/重置密码后仍凭旧 refresh 续签
    const revoked = await checkTokenRevoked(this.redis, payload).catch(() => null);
    if (revoked) throw new UnauthorizedException(REVOKE_MESSAGE[revoked]);

    const dbUser = await runWithoutTenant(() =>
      this.prisma.client.user.findFirst({
        where: { id: BigInt(payload.uid), deletedAt: null },
        include: { org: true },
      }),
    );
    if (!dbUser) throw new UnauthorizedException('用户不存在');
    if (dbUser.org.status !== 'active') throw new UnauthorizedException('机构已停用');
    if (dbUser.status !== 'active') throw new UnauthorizedException('账号已停用');

    return this.issueTokens({
      uid: Number(dbUser.id),
      orgId: Number(dbUser.orgId),
      role: dbUser.role,
    });
  }

  // ---------------- 退出 ----------------
  async logout(user: JwtUser) {
    await Promise.all([
      this.revokeAllRefreshTokens(user.uid),
      markTokenLoggedOut(this.redis, this.cfg, user.jti),
    ]);
    await this.audit.log({
      actorId: user.uid, orgId: user.orgId, action: 'auth.logout',
      targetType: 'user', targetId: user.uid,
    });
  }

  // ---------------- 当前用户(走租户注入) ----------------
  async me(user: JwtUser): Promise<MeDto> {
    const u = await this.prisma.client.user.findFirst({
      where: { id: user.uid, deletedAt: null },
      include: { org: true },
    });
    if (!u) throw new NotFoundException('用户不存在');
    return this.buildMe(u, u.org);
  }

  // ---------------- 修改密码 ----------------
  async changePassword(user: JwtUser, oldPassword: string, newPassword: string, ip?: string) {
    const u = await this.prisma.client.user.findFirst({ where: { id: user.uid, deletedAt: null } });
    if (!u?.passwordHash) throw new ForbiddenException('当前账号不支持密码登录');
    const { ok } = await verifyPassword(oldPassword, u.passwordHash);
    if (!ok) throw new UnauthorizedException('原密码错误');

    await this.prisma.client.user.update({
      where: { id: u.id },
      data: { passwordHash: await hashPassword(newPassword) },
    });
    await this.revokeAllRefreshTokens(user.uid); // 改密后所有刷新令牌作废
    await markPasswordReset(this.redis, this.cfg, user.uid); // 旧 access token 也立即失效(守卫拦截)
    await this.audit.log({
      actorId: user.uid, orgId: user.orgId, action: 'me.password_change',
      targetType: 'user', targetId: user.uid, ip,
    });
  }

  // ---------------- 内部 ----------------
  private buildMe(u: { id: bigint; orgId: bigint; role: Role; name: string }, org: { name: string; settings: unknown }): MeDto {
    return {
      id: Number(u.id),
      orgId: Number(u.orgId),
      role: u.role,
      name: u.name,
      orgName: org.name,
      orgSettings: org.settings as OrgSettings,
    };
  }

  private async issueTokens(user: JwtUser) {
    const accessTtl = this.cfg.get<string>('JWT_ACCESS_TTL', '2h');
    const refreshTtl = this.cfg.get<string>('JWT_REFRESH_TTL', '14d');
    const accessJti = randomToken(16);
    const jti = randomToken(16);

    const accessToken = await this.jwt.signAsync(
      { uid: user.uid, orgId: user.orgId, role: user.role, jti: accessJti },
      { expiresIn: accessTtl },
    );
    const refreshToken = await this.jwt.signAsync(
      { uid: user.uid, orgId: user.orgId, role: user.role, typ: 'refresh', jti },
      { expiresIn: refreshTtl },
    );

    const ttl = ttlSeconds(refreshTtl);
    await this.redis
      .multi()
      .set(RT_KEY(jti), JSON.stringify({ uid: user.uid, orgId: user.orgId, role: user.role }), 'EX', ttl)
      .sadd(RT_USER_KEY(user.uid), jti)
      .expire(RT_USER_KEY(user.uid), ttl)
      .exec();
    return { accessToken, refreshToken };
  }

  private async revokeAllRefreshTokens(uid: number) {
    const jtis = await this.redis.smembers(RT_USER_KEY(uid));
    if (jtis.length) await this.redis.del(...jtis.map(RT_KEY));
    await this.redis.del(RT_USER_KEY(uid));
  }
}
