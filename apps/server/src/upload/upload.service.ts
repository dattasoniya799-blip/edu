import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { extname } from 'path';
import type Redis from 'ioredis';
import { REDIS } from '../redis/redis.module';
import { STORAGE_ADAPTER, StorageAdapter } from './storage/storage.adapter';
import { StsRequestDto } from './upload.dto';

/** 凭证有效期(秒) */
const STS_TTL_SEC = 300;
const STS_RATE_LIMIT_PER_MIN = 30;
const STS_RATE_KEY = (uid: number) => `upload:sts:rl:${uid}`;
const UPLOAD_OWNER_KEY = (ossKey: string) => `upload:owner:${ossKey}`;

const SAFE_ANSWER_PHOTO_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.heic',
  '.bmp',
]);

const INCR_TTL_LUA = `
local c = redis.call('INCR', KEYS[1])
if c == 1 or redis.call('TTL', KEYS[1]) < 0 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return c
`;

export interface StsCredentialDto {
  uploadUrl: string;
  ossKey: string;
  expiresAt: string;
}

export type StsCaller = number | { uid?: number; orgId: number; role?: string };

@Injectable()
export class UploadService {
  constructor(
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** POST /uploads/sts:生成 ossKey 并签发一次性直传凭证 */
  async createSts(caller: StsCaller, dto: StsRequestDto): Promise<StsCredentialDto> {
    const orgId = typeof caller === 'number' ? caller : caller.orgId;
    const uid = typeof caller === 'number' ? undefined : caller.uid;
    const role = typeof caller === 'number' ? undefined : caller.role;

    if (role === 'student' && dto.purpose !== 'answer_photo') {
      throw new ForbiddenException('学生仅允许签发作答照片(answer_photo)上传凭证');
    }

    // 文件名只保留扩展名(防注入/防中文路径问题),原名不参与落盘路径
    const ext = extname(dto.fileName).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 10);
    if (dto.purpose === 'answer_photo' && !SAFE_ANSWER_PHOTO_EXTS.has(ext)) {
      throw new BadRequestException(
        '作答照片仅允许上传图片格式(.jpg/.jpeg/.png/.webp/.gif/.heic/.bmp)',
      );
    }

    if (uid != null) {
      await this.enforceStsRateLimit(uid);
    }

    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const ossKey = `${dto.purpose}/${orgId}/${ym}/${randomBytes(12).toString('hex')}${ext}`;
    const signed = await this.storage.presignPut(ossKey, STS_TTL_SEC);

    if (uid != null && dto.purpose === 'answer_photo') {
      await this.redis.set(UPLOAD_OWNER_KEY(ossKey), String(uid), 'EX', 86_400).catch(() => undefined);
    }

    return { uploadUrl: signed.uploadUrl, ossKey, expiresAt: signed.expiresAt.toISOString() };
  }

  /** 查询 STS 签发记录的上传者 uid(供作答照片归属校验拦截横向越权) */
  async getUploaderUid(ossKey: string): Promise<string | null> {
    return this.redis.get(UPLOAD_OWNER_KEY(ossKey)).catch(() => null);
  }

  private async enforceStsRateLimit(uid: number): Promise<void> {
    let count = 0;
    try {
      count = Number(await this.redis.eval(INCR_TTL_LUA, 1, STS_RATE_KEY(uid), '60'));
    } catch {
      // Redis 异常 fail-open,不阻断正常交卷拍照
      return;
    }
    if (count > STS_RATE_LIMIT_PER_MIN) {
      throw new HttpException('获取上传凭证过于频繁,请稍后再试', HttpStatus.TOO_MANY_REQUESTS);
    }
  }
}
