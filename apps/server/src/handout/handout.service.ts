import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  DiagnosisNodeStateDto,
  DiagnosisPathItemDto,
  DiagnosisRootGapDto,
  DiagnosisStepRecordDto,
  HandoutKind,
  HandoutPaperSize,
  HandoutPdfResultDto,
  KpNodeMetaDto,
  MasteryBand,
  QuestionAnswer,
  QuestionFigure,
  RubricStep,
} from '@jingyun/contracts';
import { randomBytes } from 'crypto';
import { existsSync } from 'fs';
import { readdir, readFile, stat, unlink } from 'fs/promises';
import type Redis from 'ioredis';
import { basename, join, resolve, sep } from 'path';
import { num } from '../common/helpers';
import type { JwtUser } from '../auth/auth.service';
import { getJwtSecret } from '../common/env-assert';
import { getInFlightHomeworkQuestionIds } from '../lecture/in-flight-homework.util';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { LocalStorageAdapter } from '../upload/storage/local-storage.adapter';
import { signStorageUrl } from '../upload/storage/storage-sign.util';
import { STORAGE_ADAPTER, StorageAdapter } from '../upload/storage/storage.adapter';
import { GenerateHandoutDto } from './handout.dto';
import {
  cleanBareFigureTags,
  escapeTypstText,
  renderFallbackSafeTypst,
  renderMixedToTypst,
  splitBalancedHtmlTables,
} from './latex-to-typst.util';
import { TypstCompilerService } from './typst-compiler.service';

interface QuestionRenderItem {
  id: number;
  seq: number;
  type: string;
  subject: string;
  score?: number;
  stemLatex: string;
  figures: QuestionFigure[];
  options: { label: string; contentLatex: string; isCorrect: boolean }[];
  answer: QuestionAnswer | null;
  rubric: RubricStep[];
  analysisLatex: string | null;
  analysisBriefLatex: string | null;
  analysisDetailLatex: string | null;
}

interface KpRenderItem {
  id: number;
  code: string;
  name: string;
  subject: string;
  grade: string | null;
  chapter: string | null;
  section: string | null;
  summary: string | null;
  content: string | null;
  meta: KpNodeMetaDto;
  examples: QuestionRenderItem[];
}

interface WrongBookRenderItem {
  seq: number;
  questionId: number;
  wrongCount: number;
  status: string;
  errorCauseLabel: string;
  nextReviewDate: string;
  sourceName: string;
  kpNames: string[];
  question: QuestionRenderItem;
}

interface LoadedFigureAsset {
  virtualPath: string;
  shadowRelName: string;
  format: 'jpg' | 'png' | 'gif' | 'svg';
  bytes: Uint8Array;
}

interface RenderModeContext {
  globalSafeMode: boolean;
  degradedQuestionIds: Set<number>;
  degradedKpIds: Set<number>;
}

const HANDOUT_RATE_LIMIT_PER_MIN = 8;
const HANDOUT_TEMP_TTL_MS = 24 * 3600_000;
const MAX_FIGURE_EMBED_BYTES = 5 * 1024 * 1024;

const ERROR_CAUSE_LABELS: Record<string, string> = {
  reading: '审题失误',
  concept: '概念不清',
  calculation: '计算粗心',
  method: '方法卡壳',
};

const MASTERY_BAND_INFO: Record<MasteryBand, { label: string; color: string; bg: string }> = {
  mastered: { label: '掌握', color: '#15803d', bg: '#dcfce7' },
  partial: { label: '熟悉', color: '#1d4ed8', bg: '#dbeafe' },
  weak: { label: '薄弱', color: '#b45309', bg: '#fef3c7' },
  gap: { label: '断点', color: '#b91c1c', bg: '#fee2e2' },
  untested: { label: '未测', color: '#64748b', bg: '#f1f5f9' },
};

const QUESTION_TYPE_LABELS: Record<string, string> = {
  single: '单选题',
  multi: '多选题',
  blank: '填空题',
  solution: '解答题',
};

@Injectable()
export class HandoutService {
  private readonly logger = new Logger(HandoutService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cfg: ConfigService,
    private readonly compiler: TypstCompilerService,
    @Inject(STORAGE_ADAPTER) private readonly storage: StorageAdapter,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** POST /handouts/pdf */
  async generatePdf(user: JwtUser, dto: GenerateHandoutDto): Promise<HandoutPdfResultDto> {
    const paperSize: HandoutPaperSize = dto.paperSize ?? 'A4';
    const shortId = randomBytes(2).toString('hex').toUpperCase();

    const webBase = this.resolvePublicWebBase();

    let qrAnchorCode = '';
    let qrPayload = '';
    let filenamePrefix = '';
    let badgeText = '';
    let badgeColor = '#1d4ed8';
    let subtitle = '';
    let allQuestions: QuestionRenderItem[] = [];
    let allKpItems: KpRenderItem[] = [];
    let compilerFiles: Record<string, Uint8Array> | undefined;
    let buildBody: (ctx: RenderModeContext) => string;
    let buildQuestionProbe: ((q: QuestionRenderItem) => string) | null = null;
    let buildKpProbe: ((kp: KpRenderItem) => string) | null = null;

    if (dto.kind === 'lesson_student_blank' || dto.kind === 'lesson_teacher_key') {
      const isTeacherKey = dto.kind === 'lesson_teacher_key';
      if (isTeacherKey) {
        if (user.role !== 'teacher' && user.role !== 'admin') {
          throw new ForbiddenException('仅教师可导出教师详案');
        }
      } else if (user.role === 'student') {
        if (dto.paperId != null) {
          throw new ForbiddenException('学生不可导出试卷讲义，请按自选知识点导出速查讲义');
        }
        if (!dto.kpNodeIds || dto.kpNodeIds.length === 0) {
          throw new ForbiddenException('学生仅可按自选知识点导出速查讲义');
        }
      } else if (user.role !== 'teacher' && user.role !== 'admin') {
        throw new ForbiddenException('仅教师可导出讲义');
      }
      const excludedQuestionIds =
        user.role === 'student'
          ? await getInFlightHomeworkQuestionIds(this.prisma, user.uid)
          : undefined;
      const { kpItems, paperTitle, paperQuestions } = await this.loadLessonData(
        dto,
        excludedQuestionIds,
        user.role === 'student',
      );
      const figMap = await this.preloadQuestionFigures(
        [...kpItems.flatMap((k) => k.examples), ...paperQuestions],
        user.orgId,
        isTeacherKey,
      );
      compilerFiles = this.buildCompilerFiles(figMap);

      const anchorKey = kpItems.length
        ? `KP-${kpItems[0].id}`
        : `PR-${dto.paperId}`;
      qrAnchorCode = `JY-${isTeacherKey ? 'H2' : 'H1'}-${anchorKey}-${shortId}`;
      qrPayload = kpItems.length
        ? `${webBase}/kp/${kpItems[0].id}`
        : `${webBase}/teacher/papers/${dto.paperId}/edit`;
      filenamePrefix = isTeacherKey ? '鲸云讲义-教师红字详案' : '鲸云讲义-学生挖空版';
      badgeText = isTeacherKey ? '教师红字批注详案' : '学生挖空笔记讲义';
      badgeColor = isTeacherKey ? '#b91c1c' : '#1d4ed8';
      subtitle = paperTitle
        ? `试卷：${paperTitle}`
        : kpItems.map((k) => k.name).slice(0, 2).join(' / ');

      allKpItems = kpItems;
      allQuestions = this.dedupQuestions([
        ...kpItems.flatMap((k) => k.examples),
        ...paperQuestions,
      ]);

      buildBody = (ctx) =>
        this.renderLessonBody({
          isTeacherKey,
          kpItems,
          paperTitle,
          paperQuestions,
          ctx,
          figMap,
        });
      buildQuestionProbe = (q) => this.renderQuestionBlock(q, isTeacherKey, false, figMap);
      buildKpProbe = (kp) => this.renderSingleKpSection(kp, isTeacherKey, false);
    } else if (dto.kind === 'diagnosis_report') {
      if (dto.diagnosisSessionId == null) {
        throw new BadRequestException('diagnosisSessionId 必填');
      }
      const reportData = await this.loadDiagnosisData(user, dto.diagnosisSessionId);
      qrAnchorCode = `JY-DR-${dto.diagnosisSessionId}-${shortId}`;
      qrPayload = `${webBase}/diagnosis/${dto.diagnosisSessionId}/report`;
      filenamePrefix = `鲸云诊断处方单-${reportData.studentName}`;
      badgeText = '自适应诊断星图与补弱处方单';
      badgeColor = '#0f766e';
      subtitle = `${reportData.studentName} · ${reportData.subject}`;

      buildBody = (ctx) => this.renderDiagnosisBody(reportData, ctx.globalSafeMode);
    } else if (dto.kind === 'student_wrong_booklet') {
      const bookletData = await this.loadWrongBookletData(user, dto.studentId, dto.subject);
      const figMap = await this.preloadQuestionFigures(
        bookletData.items.map((it) => it.question),
        user.orgId,
        true,
      );
      compilerFiles = this.buildCompilerFiles(figMap);

      qrAnchorCode = `JY-WB-${user.orgId}-${bookletData.studentId}-${shortId}`;
      qrPayload = `${webBase}/wrong-book`;
      filenamePrefix = `鲸云错题周清册-${bookletData.studentName}`;
      badgeText = '专属二维码错题周清册';
      badgeColor = '#7c3aed';
      subtitle = `${bookletData.studentName}${dto.subject ? ` · ${dto.subject}` : ''}`;

      allQuestions = this.dedupQuestions(bookletData.items.map((it) => it.question));

      buildBody = (ctx) => this.renderWrongBookletBody(bookletData, ctx, figMap);
      buildQuestionProbe = (q) => {
        const fakeItem: WrongBookRenderItem = {
          seq: 1,
          questionId: q.id,
          wrongCount: 1,
          status: 'open',
          errorCauseLabel: '概念不清',
          nextReviewDate: '待安排',
          sourceName: '练习',
          kpNames: [],
          question: q,
        };
        return (
          this.renderWrongBookFrontCard(fakeItem, false, figMap) +
          '\n' +
          this.renderWrongBookAppendixCard(fakeItem, false, figMap)
        );
      };
    } else {
      throw new BadRequestException('不支持的讲义类型');
    }

    // S-5: 每用户每分钟 8 次 Redis 编译限流（放在参数与越权门禁之后，避免 400/403/404 消耗配额）
    await this.enforceCompileRateLimit(user);

    const qrSvg = await this.compiler.generateQrSvg(qrPayload);
    const preamble = this.compiler.buildDocumentPreamble({
      paperSize,
      badgeText,
      badgeColor,
      subtitle,
      qrAnchorCode,
      qrSvg,
    });

    const primaryCtx: RenderModeContext = {
      globalSafeMode: false,
      degradedQuestionIds: new Set<number>(),
      degradedKpIds: new Set<number>(),
    };

    let buffer: Buffer;
    let pageCount: number;
    let degraded = false;
    const degradedQuestionIdSet = new Set<number>();
    const degradedKpIdSet = new Set<number>();

    try {
      const fastCompiled = await this.compiler.compilePdfRaw(
        preamble + buildBody(primaryCtx),
        false,
        compilerFiles,
      );
      buffer = fastCompiled.buffer;
      pageCount = fastCompiled.pageCount;
    } catch (firstErr) {
      if (firstErr instanceof ServiceUnavailableException) {
        throw firstErr;
      }
      // D-8 / C-3: 整本首次编译异常时，逐题/逐知识块独立探针校验，仅将问题块局部切换为 safeMode=true
      this.logger.warn(
        `讲义整本首次编译异常，启动单题级局部探针降级: kind=${dto.kind}, err=${firstErr instanceof Error ? firstErr.message : String(firstErr)}`,
      );
      const probeHeader = `#set text(font: ("Noto Sans CJK SC", "PingFang SC", "Source Han Sans SC", "Songti SC", "SimHei"), size: 10pt, lang: "zh")\n`;

      if (buildQuestionProbe && allQuestions.length > 0) {
        for (const q of allQuestions) {
          try {
            await this.compiler.compilePdfRaw(
              probeHeader + buildQuestionProbe(q),
              false,
              compilerFiles,
            );
          } catch (qErr) {
            if (qErr instanceof ServiceUnavailableException) {
              throw qErr;
            }
            degradedQuestionIdSet.add(q.id);
            this.logger.warn(
              `单题公式或配图编译异常，已局部降级为纯文本安全块: questionId=${q.id}, err=${qErr instanceof Error ? qErr.message : String(qErr)}`,
            );
          }
        }
      }

      if (buildKpProbe && allKpItems.length > 0) {
        for (const kp of allKpItems) {
          try {
            await this.compiler.compilePdfRaw(probeHeader + buildKpProbe(kp));
          } catch (kpErr) {
            if (kpErr instanceof ServiceUnavailableException) {
              throw kpErr;
            }
            degradedKpIdSet.add(kp.id);
            this.logger.warn(
              `知识点块公式编译异常，已局部降级为纯文本安全块: kpNodeId=${kp.id}, err=${kpErr instanceof Error ? kpErr.message : String(kpErr)}`,
            );
          }
        }
      }

      const partialCtx: RenderModeContext = {
        globalSafeMode: false,
        degradedQuestionIds: degradedQuestionIdSet,
        degradedKpIds: degradedKpIdSet,
      };
      const fullSafeCtx: RenderModeContext = {
        globalSafeMode: true,
        degradedQuestionIds: degradedQuestionIdSet,
        degradedKpIds: degradedKpIdSet,
      };

      const recovered = await this.compiler.compilePdf(
        preamble + buildBody(partialCtx),
        preamble + buildBody(fullSafeCtx),
        compilerFiles,
      );
      buffer = recovered.buffer;
      pageCount = recovered.pageCount;
      degraded =
        degradedQuestionIdSet.size > 0 ||
        degradedKpIdSet.size > 0 ||
        recovered.degraded;

      if (recovered.degraded && degradedQuestionIdSet.size === 0) {
        for (const q of allQuestions) degradedQuestionIdSet.add(q.id);
      }
    }

    const degradedQuestionIds = [...degradedQuestionIdSet];
    if (degradedQuestionIds.length > 0) {
      degraded = true;
    }

    // S-6: 教师红字详案使用独立 handout_teacher 用途前缀，拦截学生通过 /uploads/view-url 续签
    const fileId = randomBytes(12).toString('hex');
    const purposePrefix = dto.kind === 'lesson_teacher_key' ? 'handout_teacher' : 'resource';
    const ossKey = `${purposePrefix}/${user.orgId}/handouts/${fileId}.pdf`;
    await this.storage.saveObject(ossKey, buffer);
    await this.cleanupExpiredLocalHandouts(user.orgId);

    const storageBase = this.cfg.get<string>(
      'UPLOAD_PUBLIC_BASE',
      `http://127.0.0.1:${this.cfg.get('PORT', '3000')}`,
    );
    const secret = getJwtSecret(this.cfg);
    const downloadUrl = signStorageUrl(storageBase, secret, ossKey);
    const safeFilename = `${filenamePrefix.replace(/[\\/:*?"<>|]/g, '_')}-${qrAnchorCode}.pdf`;

    return {
      downloadUrl,
      ossKey,
      filename: safeFilename,
      pageCount,
      kind: dto.kind,
      paperSize,
      qrAnchorCode,
      degraded,
      degradedQuestionIds,
    };
  }

  // ==================== 限流、安全校验与存储维护 ====================

  private async enforceCompileRateLimit(user: JwtUser): Promise<void> {
    const bucket = Math.floor(Date.now() / 60_000);
    const key = `ratelimit:handout:pdf:${user.orgId}:${user.uid}:${bucket}`;
    let count = 0;
    try {
      count = await this.redis.incr(key);
      if (count === 1) {
        await this.redis.expire(key, 65);
      }
    } catch (err) {
      this.logger.warn(
        `讲义限流 Redis 计数异常(fail-open): ${err instanceof Error ? err.message : String(err)}`,
      );
      return;
    }
    if (count > HANDOUT_RATE_LIMIT_PER_MIN) {
      throw new HttpException(
        `讲义导出过于频繁（每分钟上限 ${HANDOUT_RATE_LIMIT_PER_MIN} 次），请稍后再试`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * S-4 师生授课关系校验：
   * 教师（role === 'teacher'）导出学生诊断报告或错题本时，目标学生必须属于该教师未删除课程的 active 学员，否则抛 404；
   * admin 可导出本机构任意学生。
   */
  private async assertTeacherTeachesStudent(user: JwtUser, studentId: bigint): Promise<void> {
    if (user.role !== 'teacher') return;
    const activeEnrollment = await this.prisma.client.courseStudent.findFirst({
      where: {
        studentId,
        status: 'active',
        course: {
          teacherId: BigInt(user.uid),
          deletedAt: null,
        },
      },
      select: { id: true },
    });
    if (!activeEnrollment) {
      throw new NotFoundException('学生不存在');
    }
  }

  private resolvePublicWebBase(): string {
    const raw =
      this.cfg.get<string>('PUBLIC_WEB_BASE') ||
      this.cfg.get<string>(
        'UPLOAD_PUBLIC_BASE',
        `http://127.0.0.1:${this.cfg.get('PORT', '3000')}`,
      );
    return raw.replace(/\/+$/, '');
  }

  /** 清理本地存储卷下超过 24 小时的历史临时讲义 PDF 文件 */
  private async cleanupExpiredLocalHandouts(orgId: number): Promise<void> {
    if (!(this.storage instanceof LocalStorageAdapter)) return;
    const root = resolve(this.cfg.get<string>('UPLOAD_ROOT', './storage'));
    const now = Date.now();
    for (const prefix of ['resource', 'handout_teacher']) {
      const dir = resolve(root, prefix, String(orgId), 'handouts');
      if (!dir.startsWith(root + sep)) continue;
      let files: string[];
      try {
        files = await readdir(dir);
      } catch {
        continue;
      }
      for (const name of files) {
        if (!name.endsWith('.pdf')) continue;
        const fullPath = join(dir, name);
        try {
          const st = await stat(fullPath);
          if (st.isFile() && now - st.mtimeMs > HANDOUT_TEMP_TTL_MS) {
            await unlink(fullPath);
          }
        } catch {
          // 忽略并发清理文件已不存在
        }
      }
    }
  }

  private dedupQuestions(list: QuestionRenderItem[]): QuestionRenderItem[] {
    const seen = new Set<number>();
    const out: QuestionRenderItem[] = [];
    for (const q of list) {
      if (seen.has(q.id)) continue;
      seen.add(q.id);
      out.push(q);
    }
    return out;
  }

  // ==================== 题图读取与 Typst 零拷贝虚拟文件映射 ====================

  private isAnswerSideFigure(f: QuestionFigure): boolean {
    const t = f.anchor?.target;
    return t === 'analysis' || t === 'reference' || t === 'rubric';
  }

  private async preloadQuestionFigures(
    questions: QuestionRenderItem[],
    orgId: number,
    includeAnswerFigures = true,
  ): Promise<Map<string, LoadedFigureAsset>> {
    const map = new Map<string, LoadedFigureAsset>();
    const keys = new Set<string>();
    for (const q of questions) {
      for (const f of q.figures) {
        if (!includeAnswerFigures && this.isAnswerSideFigure(f)) continue;
        if (f?.ossKey && typeof f.ossKey === 'string') {
          keys.add(f.ossKey);
        }
      }
    }
    const batchId = randomBytes(4).toString('hex');
    let idx = 0;
    for (const ossKey of keys) {
      const asset = await this.loadFigureAsset(ossKey, orgId, batchId, idx++);
      if (asset) {
        map.set(ossKey, asset);
      }
    }
    return map;
  }

  private buildCompilerFiles(
    figMap: Map<string, LoadedFigureAsset>,
  ): Record<string, Uint8Array> | undefined {
    if (figMap.size === 0) return undefined;
    const files: Record<string, Uint8Array> = {};
    for (const asset of figMap.values()) {
      files[asset.shadowRelName] = asset.bytes;
    }
    return files;
  }

  private async loadFigureAsset(
    ossKey: string,
    orgId: number,
    batchId: string,
    index: number,
  ): Promise<LoadedFigureAsset | null> {
    if (!ossKey || ossKey.includes('..') || ossKey.includes('\\')) return null;

    // 严防跨租户 / 跨用途路径穿越读取 UPLOAD_ROOT：仅放行当前机构 question_figure/${orgId}/ 前缀
    const scopedOrgMatch = /^(?:question_figure|answer_photo|resource|handout_teacher)\/(\d+)\//.exec(
      ossKey,
    );
    if (scopedOrgMatch && scopedOrgMatch[1] !== String(orgId)) {
      return null;
    }

    const allowedUploadPrefix = `question_figure/${orgId}/`;
    let buf: Buffer | null = null;
    if (ossKey.startsWith(allowedUploadPrefix)) {
      const uploadRoot = resolve(this.cfg.get<string>('UPLOAD_ROOT', './storage'));
      const localTarget = resolve(uploadRoot, ossKey);
      if (localTarget.startsWith(uploadRoot + sep)) {
        try {
          buf = await readFile(localTarget);
        } catch {
          buf = null;
        }
      }
    }

    // 测试或未同步环境回退查找只读题库图目录 data/kb53/figs/
    if (!buf && (ossKey.startsWith(allowedUploadPrefix) || ossKey.startsWith('kb53/'))) {
      const fileName = basename(ossKey);
      if (/^[A-Za-z0-9_.-]+$/.test(fileName)) {
        const fallbackPath = this.findKb53FallbackFigPath(fileName);
        if (fallbackPath) {
          try {
            buf = await readFile(fallbackPath);
          } catch {
            buf = null;
          }
        }
      }
    }

    if (!buf || buf.length < 4 || buf.length > MAX_FIGURE_EMBED_BYTES) {
      return null;
    }

    const format = this.detectImageFormat(ossKey, buf);
    if (!format) return null;

    const shadowRelName = `__jy_fig_${batchId}_${index}.${format}`;
    return {
      virtualPath: `/${shadowRelName}`,
      shadowRelName,
      format,
      bytes: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
    };
  }

  private findKb53FallbackFigPath(fileName: string): string | null {
    const roots = [
      resolve(process.cwd(), 'data/kb53/figs'),
      resolve(process.cwd(), '../../data/kb53/figs'),
      resolve(__dirname, '../../../../data/kb53/figs'),
      resolve(__dirname, '../../../../../data/kb53/figs'),
    ];
    const subdirs = fileName.startsWith('math_')
      ? ['math', '']
      : fileName.startsWith('physics_')
        ? ['physics', '']
        : fileName.startsWith('chem_')
          ? ['chem', '']
          : ['math', 'physics', 'chem', ''];

    for (const r of roots) {
      if (!existsSync(r)) continue;
      for (const sub of subdirs) {
        const candidate = sub ? join(r, sub, fileName) : join(r, fileName);
        if (existsSync(candidate)) return candidate;
      }
    }
    return null;
  }

  private detectImageFormat(
    ossKey: string,
    buf: Buffer,
  ): 'jpg' | 'png' | 'gif' | 'svg' | null {
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
    if (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    ) {
      return 'png';
    }
    if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return 'gif';
    const head = buf.subarray(0, 256).toString('utf8').trimStart();
    if (
      ossKey.toLowerCase().endsWith('.svg') ||
      head.startsWith('<svg') ||
      (head.startsWith('<?xml') && head.includes('<svg'))
    ) {
      return 'svg';
    }
    return null;
  }

  private renderFigureImageExpr(
    ossKey: string,
    figMap: Map<string, LoadedFigureAsset>,
    width = '42mm',
  ): string | null {
    const asset = figMap.get(ossKey);
    if (!asset) return null;
    return `#image("${asset.virtualPath}", format: "${asset.format}", width: ${width})`;
  }

  private renderFigureGallery(
    figures: QuestionFigure[],
    figMap: Map<string, LoadedFigureAsset>,
    width = '42mm',
    safeMode = false,
  ): string {
    if (!figures.length) return '';
    if (safeMode) {
      const hasAny = figures.some((f) => figMap.has(f.ossKey) || Boolean(f.ossKey));
      return hasAny ? `#v(4pt)\n  #text(size: 8.5pt, fill: rgb("#64748b"))[\\[配图略\\]]` : '';
    }
    const exprs = figures
      .map((f) => this.renderFigureImageExpr(f.ossKey, figMap, width))
      .filter((v): v is string => Boolean(v));
    if (!exprs.length) return '';
    return `#v(4pt)\n  #stack(dir: ltr, spacing: 8pt, ${exprs.map((e) => `box[${e}]`).join(', ')})`;
  }

  // ==================== 数据查询与租户校验 ====================

  private async loadLessonData(
    dto: GenerateHandoutDto,
    excludedQuestionIds?: Set<number>,
    onlyPublishedExamples = false,
  ): Promise<{
    kpItems: KpRenderItem[];
    paperTitle: string | null;
    paperQuestions: QuestionRenderItem[];
  }> {
    const hasKp = Array.isArray(dto.kpNodeIds) && dto.kpNodeIds.length > 0;
    const hasPaper = dto.paperId != null;
    if (!hasKp && !hasPaper) {
      throw new BadRequestException('请至少提供 kpNodeIds 或 paperId');
    }

    const kpItems: KpRenderItem[] = [];
    if (hasKp) {
      const uniqIds = [...new Set(dto.kpNodeIds!)];
      const nodes = await this.prisma.client.kpNode.findMany({
        where: { id: { in: uniqIds.map(BigInt) } },
        include: { graph: { select: { subject: true } } },
      });
      if (nodes.length !== uniqIds.length) {
        throw new NotFoundException('知识点不存在');
      }
      const nodeMap = new Map(nodes.map((n) => [num(n.id), n]));

      const excludedBigIds =
        excludedQuestionIds && excludedQuestionIds.size > 0
          ? [...excludedQuestionIds].map(BigInt)
          : null;

      const tags = await this.prisma.client.questionTag.findMany({
        where: {
          nodeId: { in: uniqIds.map(BigInt) },
          ...(excludedBigIds ? { questionId: { notIn: excludedBigIds } } : {}),
          question: {
            deletedAt: null,
            ...(onlyPublishedExamples ? { status: 'published' } : {}),
          },
        },
        include: {
          question: {
            include: {
              options: { orderBy: { label: 'asc' } },
            },
          },
        },
        orderBy: { id: 'asc' },
      });

      const examplesByNode = new Map<number, QuestionRenderItem[]>();
      for (const t of tags) {
        if (excludedQuestionIds?.has(num(t.questionId))) continue;
        const nid = num(t.nodeId);
        const list = examplesByNode.get(nid) ?? [];
        if (list.length >= 4) continue;
        if (list.some((q) => q.stemLatex === t.question.stemLatex)) continue;
        list.push(this.mapQuestion(t.question, list.length + 1));
        examplesByNode.set(nid, list);
      }

      for (const id of uniqIds) {
        const n = nodeMap.get(id)!;
        const meta =
          n.meta && typeof n.meta === 'object' && !Array.isArray(n.meta)
            ? (n.meta as KpNodeMetaDto)
            : {};
        kpItems.push({
          id: num(n.id),
          code: n.code,
          name: n.name,
          subject: n.graph.subject,
          grade: n.grade,
          chapter: n.chapter,
          section: n.section,
          summary: n.summary,
          content: n.content,
          meta,
          examples: examplesByNode.get(id) ?? [],
        });
      }
    }

    let paperTitle: string | null = null;
    const paperQuestions: QuestionRenderItem[] = [];
    if (hasPaper) {
      const paper = await this.prisma.client.paper.findFirst({
        where: { id: BigInt(dto.paperId!) },
        include: {
          questions: {
            orderBy: { seq: 'asc' },
            include: {
              question: {
                include: {
                  options: { orderBy: { label: 'asc' } },
                },
              },
            },
          },
        },
      });
      if (!paper) {
        throw new NotFoundException('试卷不存在');
      }
      paperTitle = paper.name;
      for (const pq of paper.questions) {
        paperQuestions.push(this.mapQuestion(pq.question, pq.seq, Number(pq.score)));
      }
    }

    return { kpItems, paperTitle, paperQuestions };
  }

  private async loadDiagnosisData(user: JwtUser, sessionId: number) {
    const session = await this.prisma.client.diagnosisSession.findFirst({
      where: { id: BigInt(sessionId) },
      include: {
        student: { select: { id: true, name: true, studentNo: true } },
      },
    });
    if (!session) {
      throw new NotFoundException('诊断会话不存在');
    }
    if (user.role === 'student' && session.studentId !== BigInt(user.uid)) {
      throw new NotFoundException('诊断会话不存在');
    }
    await this.assertTeacherTeachesStudent(user, session.studentId);

    const history = Array.isArray(session.history)
      ? (session.history as unknown as DiagnosisStepRecordDto[])
      : [];
    const rootGaps = Array.isArray(session.rootGaps)
      ? (session.rootGaps as unknown as DiagnosisRootGapDto[])
      : [];
    const recommendedPath = Array.isArray(session.recommendedPath)
      ? (session.recommendedPath as unknown as DiagnosisPathItemDto[])
      : [];

    const evidencedIds = new Set<number>([
      ...history.map((h) => Number(h.kpNodeId)),
      ...rootGaps.map((g) => Number(g.rootNodeId)),
      ...recommendedPath.map((p) => Number(p.nodeId)),
    ]);

    const nodes = await this.parseDiagnosisNodes(session.posterior, history, evidencedIds);
    const evidencedNodes = nodes.filter((n) => n.band !== 'untested');
    const answeredCount = history.length;
    const correctCount = history.filter((h) => h.isCorrect).length;
    const accuracy = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
    const overallScore = evidencedNodes.length
      ? Math.round(evidencedNodes.reduce((acc, n) => acc + n.prob, 0) / evidencedNodes.length)
      : accuracy;

    return {
      sessionId: num(session.id),
      studentName: session.student.name,
      studentNo: session.student.studentNo ?? '-',
      subject: session.subject,
      status: session.status,
      maxQuestions: session.maxQuestions,
      answeredCount,
      correctCount,
      accuracy,
      overallScore,
      nodes,
      rootGaps,
      recommendedPath,
      history,
      startedAt: session.startedAt,
      completedAt: session.completedAt,
    };
  }

  private async parseDiagnosisNodes(
    posteriorRaw: unknown,
    history: DiagnosisStepRecordDto[],
    evidencedIds: Set<number>,
  ): Promise<DiagnosisNodeStateDto[]> {
    const testedSet = new Set(history.map((h) => Number(h.kpNodeId)));

    // 情况 1: { nodes: DiagnosisNodeStateDto[] } 或数组
    if (Array.isArray(posteriorRaw)) {
      return (posteriorRaw as DiagnosisNodeStateDto[]).map((n) => {
        const p = this.normalizeProb(n.prob);
        const testedDirect = Boolean(n.testedDirect || testedSet.has(Number(n.nodeId)));
        const band =
          n.band === 'untested'
            ? 'untested'
            : !testedDirect && p === 50 && !evidencedIds.has(Number(n.nodeId))
              ? 'untested'
              : n.band ?? this.bandOf(p);
        return { ...n, prob: p, band, testedDirect };
      });
    }
    if (
      posteriorRaw &&
      typeof posteriorRaw === 'object' &&
      Array.isArray((posteriorRaw as Record<string, unknown>).nodes)
    ) {
      return ((posteriorRaw as Record<string, unknown>).nodes as DiagnosisNodeStateDto[]).map(
        (n) => {
          const p = this.normalizeProb(n.prob);
          const testedDirect = Boolean(n.testedDirect || testedSet.has(Number(n.nodeId)));
          const band =
            n.band === 'untested'
              ? 'untested'
              : !testedDirect && p === 50 && !evidencedIds.has(Number(n.nodeId))
                ? 'untested'
                : n.band ?? this.bandOf(p);
          return { ...n, prob: p, band, testedDirect };
        },
      );
    }

    // 情况 2: { [nodeId]: number | { prob, ... } }
    if (posteriorRaw && typeof posteriorRaw === 'object') {
      const entries = Object.entries(posteriorRaw as Record<string, unknown>).filter(
        ([k]) => /^\d+$/.test(k),
      );
      if (entries.length) {
        const rawNums = entries.map(([, v]) =>
          typeof v === 'number'
            ? v
            : v && typeof v === 'object' && typeof (v as { prob?: number }).prob === 'number'
              ? (v as { prob: number }).prob
              : 0.5,
        );
        const maxVal = Math.max(...rawNums);
        const isUnitScale = maxVal <= 1;

        const nodeIds = entries.map(([k]) => BigInt(k));
        const kpRows = await this.prisma.client.kpNode.findMany({
          where: { id: { in: nodeIds } },
          select: { id: true, code: true, name: true, chapter: true },
        });
        const kpMap = new Map(kpRows.map((r) => [String(r.id), r]));

        return entries.map(([k, v]) => {
          const nid = Number(k);
          const obj = v && typeof v === 'object' ? (v as Partial<DiagnosisNodeStateDto>) : null;
          const rawP = typeof v === 'number' ? v : typeof obj?.prob === 'number' ? obj.prob : 0.5;
          const prob = Math.max(0, Math.min(100, Math.round(isUnitScale ? rawP * 100 : rawP)));
          const testedDirect = obj?.testedDirect ?? testedSet.has(nid);
          const isUntestedNeutral =
            obj?.band === 'untested' || (!testedDirect && prob === 50 && !evidencedIds.has(nid));
          const kp = kpMap.get(k);
          return {
            nodeId: nid,
            code: obj?.code ?? kp?.code ?? `KP-${k}`,
            name: obj?.name ?? kp?.name ?? `知识点 #${k}`,
            chapter: obj?.chapter ?? kp?.chapter ?? '未分章节',
            prob,
            band: isUntestedNeutral ? 'untested' : obj?.band ?? this.bandOf(prob),
            testedDirect,
          };
        });
      }
    }

    // 兜底：若 posterior 为空，从 history 提取已测节点
    const byNode = new Map<number, { code: string; name: string; ok: number; total: number }>();
    for (const h of history) {
      const cur = byNode.get(h.kpNodeId) ?? { code: h.kpCode, name: h.kpName, ok: 0, total: 0 };
      cur.total += 1;
      if (h.isCorrect) cur.ok += 1;
      byNode.set(h.kpNodeId, cur);
    }
    return [...byNode.entries()].map(([nodeId, v]) => {
      const prob = Math.round((v.ok / v.total) * 100);
      return {
        nodeId,
        code: v.code,
        name: v.name,
        chapter: '本次测评',
        prob,
        band: this.bandOf(prob),
        testedDirect: true,
      };
    });
  }

  private normalizeProb(p: number): number {
    if (!Number.isFinite(p)) return 0;
    if (p > 0 && p <= 1) return Math.round(p * 100);
    return Math.max(0, Math.min(100, Math.round(p)));
  }

  /** C-5 / D-4 统一四档阈值：>=80 掌握 / >=55 熟悉 / >=30 薄弱 / <30 断点 */
  private bandOf(prob: number): MasteryBand {
    if (prob >= 80) return 'mastered';
    if (prob >= 55) return 'partial';
    if (prob >= 30) return 'weak';
    return 'gap';
  }

  private async loadWrongBookletData(
    user: JwtUser,
    studentIdParam?: number,
    subjectFilter?: string,
  ): Promise<{
    studentId: number;
    studentName: string;
    studentNo: string;
    subject: string | null;
    items: WrongBookRenderItem[];
    isClearedOnly: boolean;
  }> {
    let targetStudentId: bigint;
    if (user.role === 'student') {
      if (studentIdParam != null && BigInt(studentIdParam) !== BigInt(user.uid)) {
        throw new NotFoundException('学生不存在');
      }
      targetStudentId = BigInt(user.uid);
    } else {
      if (studentIdParam == null) {
        throw new BadRequestException('教师导出学生错题本时 studentId 必填');
      }
      targetStudentId = BigInt(studentIdParam);
    }

    const student = await this.prisma.client.user.findFirst({
      where: { id: targetStudentId, role: 'student', deletedAt: null },
      select: { id: true, name: true, studentNo: true },
    });
    if (!student) {
      throw new NotFoundException('学生不存在');
    }
    await this.assertTeacherTeachesStudent(user, targetStudentId);

    const normalizedSubject = subjectFilter?.trim() || undefined;
    const inFlightQIds =
      user.role === 'student'
        ? await getInFlightHomeworkQuestionIds(this.prisma, user.uid)
        : new Set<number>();

    // C-6 + 防作弊门禁: 学科过滤与在途未完结作业题目剔除在 take: 30 截断前下推到 wrongBookEntry 查询条件
    let subjectEntryWhere: { questionId?: { in?: bigint[]; notIn?: bigint[] } } = {};
    if (normalizedSubject) {
      const studentQuestionLinks = await this.prisma.client.wrongBookEntry.findMany({
        where: { studentId: targetStudentId },
        select: { questionId: true },
      });
      const candidateQIds = [...new Set(studentQuestionLinks.map((r) => r.questionId))].filter(
        (qid) => !inFlightQIds.has(num(qid)),
      );
      const subjectQuestions = candidateQIds.length
        ? await this.prisma.client.question.findMany({
            where: {
              id: { in: candidateQIds },
              subject: normalizedSubject,
              deletedAt: null,
            },
            select: { id: true },
          })
        : [];
      subjectEntryWhere = { questionId: { in: subjectQuestions.map((q) => q.id) } };
    } else if (inFlightQIds.size > 0) {
      subjectEntryWhere = {
        questionId: { notIn: [...inFlightQIds].map((id) => BigInt(id)) },
      };
    }

    let entries = await this.prisma.client.wrongBookEntry.findMany({
      where: {
        studentId: targetStudentId,
        status: 'open',
        ...subjectEntryWhere,
      },
      orderBy: [{ wrongCount: 'desc' }, { id: 'desc' }],
      take: 30,
      include: {
        sourceAnswer: {
          select: {
            attempt: {
              select: { assignment: { select: { paper: { select: { name: true } } } } },
            },
          },
        },
      },
    });
    let isClearedOnly = false;
    if (!entries.length) {
      const cleared = await this.prisma.client.wrongBookEntry.findMany({
        where: {
          studentId: targetStudentId,
          status: 'cleared',
          ...subjectEntryWhere,
        },
        orderBy: [{ updatedAt: 'desc' }],
        take: 10,
        include: {
          sourceAnswer: {
            select: {
              attempt: {
                select: { assignment: { select: { paper: { select: { name: true } } } } },
              },
            },
          },
        },
      });
      if (cleared.length) {
        entries = cleared;
        isClearedOnly = true;
      }
    }

    const qIds = [...new Set(entries.map((e) => e.questionId))];
    const questions = qIds.length
      ? await this.prisma.client.question.findMany({
          where: {
            id: { in: qIds },
            deletedAt: null,
            ...(normalizedSubject ? { subject: normalizedSubject } : {}),
          },
          include: {
            options: { orderBy: { label: 'asc' } },
            tags: {
              where: { node: { graph: { graphType: 'curriculum_knowledge' } } },
              select: { node: { select: { name: true } } },
            },
          },
        })
      : [];
    const qMap = new Map(questions.map((q) => [String(q.id), q]));

    const cards = qIds.length
      ? await this.prisma.client.reviewCard.findMany({
          where: {
            studentId: targetStudentId,
            cardKey: { in: qIds.map((id) => `wq:${id}`) },
          },
          select: { questionId: true, due: true },
        })
      : [];
    const dueMap = new Map<string, string>();
    for (const c of cards) {
      if (c.questionId != null) {
        dueMap.set(String(c.questionId), c.due.toISOString().slice(0, 10));
      }
    }

    const items: WrongBookRenderItem[] = [];
    for (const entry of entries) {
      if (inFlightQIds.has(num(entry.questionId))) continue;
      const q = qMap.get(String(entry.questionId));
      if (!q) continue;
      const seq = items.length + 1;
      const causeKey = entry.errorCause ?? '';
      items.push({
        seq,
        questionId: num(entry.questionId),
        wrongCount: entry.wrongCount,
        status: entry.status,
        errorCauseLabel: ERROR_CAUSE_LABELS[causeKey] ?? '待标注',
        nextReviewDate: dueMap.get(String(entry.questionId)) ?? '待安排',
        sourceName: entry.sourceAnswer?.attempt?.assignment?.paper?.name ?? '日常练习',
        kpNames: q.tags.map((t) => t.node.name),
        question: this.mapQuestion(q, seq),
      });
    }

    return {
      studentId: num(student.id),
      studentName: student.name,
      studentNo: student.studentNo ?? '-',
      subject: normalizedSubject ?? null,
      items,
      isClearedOnly,
    };
  }

  private mapQuestion(
    q: {
      id: bigint;
      type: string;
      subject: string;
      stemLatex: string;
      figures: unknown;
      answer: unknown;
      rubric: unknown;
      analysisLatex: string | null;
      analysisBriefLatex: string | null;
      analysisDetailLatex: string | null;
      options: { label: string; contentLatex: string; isCorrect: boolean }[];
    },
    seq: number,
    score?: number,
  ): QuestionRenderItem {
    const rawFigs = Array.isArray(q.figures) ? (q.figures as QuestionFigure[]) : [];
    const figures = rawFigs
      .filter((f) => f && typeof f === 'object' && typeof f.ossKey === 'string')
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));

    return {
      id: num(q.id),
      seq,
      type: q.type,
      subject: q.subject,
      score,
      stemLatex: q.stemLatex,
      figures,
      options: q.options.map((o) => ({
        label: o.label,
        contentLatex: o.contentLatex,
        isCorrect: o.isCorrect,
      })),
      answer: (q.answer as QuestionAnswer) ?? null,
      rubric: Array.isArray(q.rubric) ? (q.rubric as RubricStep[]) : [],
      analysisLatex: q.analysisLatex,
      analysisBriefLatex: q.analysisBriefLatex,
      analysisDetailLatex: q.analysisDetailLatex,
    };
  }

  // ==================== 四大出版级 Typst 模板渲染 ====================

  private tex(input: string | null | undefined, safeMode: boolean): string {
    return safeMode ? renderFallbackSafeTypst(input) : renderMixedToTypst(input);
  }

  private renderSingleKpSection(
    kp: KpRenderItem,
    isTeacherKey: boolean,
    safeMode: boolean,
  ): string {
    const chunks: string[] = [];
    const starsCount = Math.max(1, Math.min(5, kp.meta.stars ?? 3));
    const starsStr = '★'.repeat(starsCount) + '☆'.repeat(5 - starsCount);
    const freqStr = kp.meta.freq ? ` · ${escapeTypstText(kp.meta.freq)}` : '';
    const metaChips = [kp.subject, kp.grade, kp.chapter]
      .filter((v): v is string => Boolean(v))
      .map(escapeTypstText);
    const tags = (kp.meta.tags ?? []).slice(0, 4).map(escapeTypstText);

    chunks.push(`
#block(width: 100%, fill: rgb("#f8fafc"), stroke: 0.8pt + rgb("#cbd5e1"), radius: 5pt, inset: 10pt)[
  #grid(
    columns: (1fr, auto),
    align: (left + horizon, right + horizon),
    [
      #text(size: 13pt, weight: "bold", fill: rgb("#0f172a"))[${escapeTypstText(kp.name)}]
      #h(6pt)
      #text(size: 8.5pt, fill: rgb("#64748b"))[${escapeTypstText(kp.code)}]
    ],
    [
      #text(size: 9.5pt, fill: rgb("#d97706"), weight: "bold")[${starsStr}${freqStr}]
    ]
  )
  #v(3pt)
  #text(size: 8.5pt, fill: rgb("#475569"))[${metaChips.join('  |  ')}${tags.length ? `  ·  标签：${tags.join('、')}` : ''}]
]
#v(6pt)
`);

    const intuition = kp.meta.aiIntuition || kp.summary;
    if (intuition) {
      chunks.push(`
#block(width: 100%, fill: rgb("#eff6ff"), stroke: (left: 3pt + rgb("#2563eb")), inset: 8pt, radius: 3pt)[
  #text(weight: "bold", fill: rgb("#1e40af"))[【直观导读】]
  ${this.tex(intuition, safeMode)}
]
#v(6pt)
`);
    }

    const mainBody =
      [kp.content, kp.meta.imageSummary].filter(Boolean).join('\n\n') ||
      kp.summary ||
      '请结合课堂板书整理本节核心概念与公式推导。';
    if (isTeacherKey) {
      chunks.push(`
#block(width: 100%, stroke: 0.6pt + rgb("#cbd5e1"), radius: 4pt, inset: 9pt)[
  #text(weight: "bold", fill: rgb("#0f172a"))[【核心知识全文（教师详案）】]
  #v(4pt)
  ${this.tex(mainBody, safeMode)}
]
#v(6pt)
`);
    } else {
      chunks.push(`
#block(width: 100%, stroke: 0.7pt + rgb("#94a3b8"), radius: 4pt, inset: 9pt)[
  #text(weight: "bold", fill: rgb("#1d4ed8"))[【核心要点挖空笔记区】]
  #h(6pt)
  #text(size: 8pt, fill: rgb("#64748b"))[（请随堂补全下划线处关键结论与公式）]
  #v(4pt)
  ${this.buildBlankedContent(mainBody, safeMode)}
  #v(6pt)
  #text(size: 8.5pt, fill: rgb("#475569"))[课堂补充笔记：#box(width: 78%, stroke: (bottom: 0.6pt + rgb("#94a3b8")))[#h(10pt)]]
  #v(4pt)
  #box(width: 100%, stroke: (bottom: 0.6pt + rgb("#94a3b8")))[#h(10pt)]
]
#v(6pt)
`);
    }

    const sides = kp.meta.sides ?? [];
    if (sides.length || kp.meta.pedagogicalNote) {
      const sideLines = sides.map(
        (s) =>
          `- *${escapeTypstText(s.title || s.kind || '提示')}*：${this.tex(s.body, safeMode)}`,
      );
      if (kp.meta.pedagogicalNote) {
        sideLines.push(`- *教学点拨*：${this.tex(kp.meta.pedagogicalNote, safeMode)}`);
      }
      chunks.push(`
#block(width: 100%, fill: rgb("#fffbeb"), stroke: (left: 3pt + rgb("#d97706")), inset: 8pt, radius: 3pt)[
  #text(weight: "bold", fill: rgb("#b45309"))[【易错提醒与关键侧栏】]
  #v(3pt)
  ${sideLines.join('\n  ')}
]
#v(6pt)
`);
    }

    if (isTeacherKey && kp.meta.quickCheck?.q) {
      chunks.push(`
#block(width: 100%, fill: rgb("#fef2f2"), stroke: (left: 3pt + rgb("#dc2626")), inset: 8pt, radius: 3pt)[
  #text(weight: "bold", fill: rgb("#b91c1c"))[【课堂一句话自测（含标答）】]
  #v(3pt)
  *问*：${this.tex(kp.meta.quickCheck.q, safeMode)}
  #v(2pt)
  #text(fill: rgb("#b91c1c"), weight: "bold")[答]：#text(fill: rgb("#991b1b"))[${this.tex(kp.meta.quickCheck.a, safeMode)}]
]
#v(6pt)
`);
    }

    return chunks.join('\n');
  }

  private renderLessonBody(params: {
    isTeacherKey: boolean;
    kpItems: KpRenderItem[];
    paperTitle: string | null;
    paperQuestions: QuestionRenderItem[];
    ctx: RenderModeContext;
    figMap: Map<string, LoadedFigureAsset>;
  }): string {
    const { isTeacherKey, kpItems, paperTitle, paperQuestions, ctx, figMap } = params;
    const chunks: string[] = [];

    for (const kp of kpItems) {
      const kpSafe = ctx.globalSafeMode || ctx.degradedKpIds.has(kp.id);
      chunks.push(this.renderSingleKpSection(kp, isTeacherKey, kpSafe));

      if (kp.examples.length) {
        chunks.push(
          `#text(size: 10.5pt, weight: "bold", fill: rgb("#0f172a"))[【经典例题演练】]\n#v(4pt)\n`,
        );
        for (const ex of kp.examples) {
          const qSafe = ctx.globalSafeMode || ctx.degradedQuestionIds.has(ex.id);
          chunks.push(this.renderQuestionBlock(ex, isTeacherKey, qSafe, figMap));
        }
      }

      chunks.push(`#v(8pt)\n`);
    }

    if (paperQuestions.length) {
      chunks.push(`
#block(width: 100%, fill: rgb("#f1f5f9"), inset: 8pt, radius: 4pt)[
  #text(size: 12pt, weight: "bold", fill: rgb("#0f172a"))[试卷精编讲练：${escapeTypstText(paperTitle ?? '配套练习')}]
  #h(8pt)
  #text(size: 8.5pt, fill: rgb("#475569"))[共 ${paperQuestions.length} 题]
]
#v(6pt)
`);
      for (const q of paperQuestions) {
        const qSafe = ctx.globalSafeMode || ctx.degradedQuestionIds.has(q.id);
        chunks.push(this.renderQuestionBlock(q, isTeacherKey, qSafe, figMap));
      }
    }

    return chunks.join('\n');
  }

  private hasBalancedGroups(tex: string): boolean {
    let brace = 0;
    let paren = 0;
    for (let i = 0; i < tex.length; i++) {
      if (tex[i] === '\\') {
        i++;
        continue;
      }
      if (tex[i] === '{') brace++;
      else if (tex[i] === '}') brace--;
      else if (tex[i] === '(') paren++;
      else if (tex[i] === ')') paren--;
      if (brace < 0 || paren < 0) return false;
    }
    return brace === 0 && paren === 0 && !tex.includes('\\begin');
  }

  /** 将教材要点中关键结论/公式等号右侧转为挖空下划线（保留 HTML 表格完整渲染不被按行切碎） */
  private buildBlankedContent(content: string, safeMode: boolean): string {
    const cleaned = cleanBareFigureTags(content);
    const segments = splitBalancedHtmlTables(cleaned);

    const blankSlot = `#box(width: 36mm, stroke: (bottom: 0.75pt + rgb("#334155")))[#h(36mm)]`;
    const outBlocks: string[] = [];

    for (const seg of segments) {
      if (seg.isTable) {
        outBlocks.push(this.tex(seg.raw, safeMode));
        continue;
      }
      const lines = seg.raw
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      for (const line of lines) {
        const eqFormulaMatch = line.match(/\$([^$]*?=)([^$]+)\$/);
        if (
          eqFormulaMatch &&
          this.hasBalancedGroups(eqFormulaMatch[1]) &&
          this.hasBalancedGroups(eqFormulaMatch[2])
        ) {
          const prefix = line.slice(0, eqFormulaMatch.index!);
          const lhs = eqFormulaMatch[1];
          const suffix = line.slice(eqFormulaMatch.index! + eqFormulaMatch[0].length);
          outBlocks.push(
            `${this.tex(prefix, safeMode)}${this.tex(`$${lhs}$`, safeMode)} ${blankSlot}${this.tex(suffix, safeMode)}`,
          );
          continue;
        }
        const colonIdx = line.indexOf('：');
        if (colonIdx > 1 && colonIdx < line.length - 4) {
          const left = line.slice(0, colonIdx + 1);
          const preview = line
            .slice(colonIdx + 1)
            .replace(/\$[^$]*\$/g, '')
            .replace(/[*$\\{}]/g, '')
            .trim()
            .slice(0, 4);
          const hint = preview ? `（${escapeTypstText(preview)}……）` : '';
          outBlocks.push(`${this.tex(left, safeMode)} ${blankSlot}${hint}`);
          continue;
        }
        outBlocks.push(`${this.tex(line, safeMode)}  ${blankSlot}`);
      }
    }

    return outBlocks.join('\n\n');
  }

  /**
   * 渲染选项区（含选项配图：anchor.target === 'option' && anchor.ref === label）
   */
  private renderOptionsWithFigures(
    q: QuestionRenderItem,
    showCorrectMark: boolean,
    safeMode: boolean,
    figMap: Map<string, LoadedFigureAsset>,
  ): string {
    const parts: string[] = [];
    if (q.options.length) {
      const optRendered = q.options.map((o) => {
        const mark =
          showCorrectMark && o.isCorrect
            ? '#text(fill: rgb("#b91c1c"), weight: "bold")[✓] '
            : '';
        const optFigs = q.figures.filter(
          (f) => f.anchor?.target === 'option' && f.anchor?.ref === o.label,
        );
        const optImgExprs = safeMode
          ? optFigs.length > 0
            ? ['#text(size: 8.5pt, fill: rgb("#64748b"))[\\[配图略\\]]']
            : []
          : optFigs
              .map((f) => this.renderFigureImageExpr(f.ossKey, figMap, '42mm'))
              .filter((v): v is string => Boolean(v));
        const textLabel =
          o.contentLatex === '[见选项图]' && optImgExprs.length > 0 && !safeMode
            ? ''
            : this.tex(o.contentLatex, safeMode);
        const imgPart = optImgExprs.length > 0 ? ` ${optImgExprs.join(' ')}` : '';
        return `#box[${mark}*${escapeTypstText(o.label)}.* ${textLabel}${imgPart}]`;
      });
      parts.push(optRendered.join('  #h(10pt)  '));
    }

    // 兼容未指定有效 ref 的 option 图（仍严格过滤非 analysis）
    const unmatchedOptFigs = q.figures.filter(
      (f) =>
        f.anchor?.target === 'option' &&
        (!f.anchor?.ref || !q.options.some((o) => o.label === f.anchor?.ref)),
    );
    const unmatchedGallery = this.renderFigureGallery(unmatchedOptFigs, figMap, '42mm', safeMode);
    if (unmatchedGallery) {
      parts.push(unmatchedGallery);
    }

    return parts.join('\n  ');
  }

  /** 单题渲染（学生版仅题干+题干图+选项/选项图+作答区；教师版额外附朱砂红字答案+Rubric+解析及解析附图） */
  private renderQuestionBlock(
    q: QuestionRenderItem,
    isTeacherKey: boolean,
    safeMode: boolean,
    figMap: Map<string, LoadedFigureAsset>,
  ): string {
    const typeLabel = QUESTION_TYPE_LABELS[q.type] ?? '练习题';
    const scoreTag = q.score != null ? `（${q.score} 分）` : '';

    // 题干区严格排除 analysis / reference / rubric / option 图片，防止泄露答案或重复渲染选项图
    const stemFigs = q.figures.filter(
      (f) =>
        f.anchor?.target !== 'analysis' &&
        f.anchor?.target !== 'reference' &&
        f.anchor?.target !== 'rubric' &&
        f.anchor?.target !== 'option',
    );
    const stemGallery = this.renderFigureGallery(stemFigs, figMap, '42mm', safeMode);
    const optsTypst = this.renderOptionsWithFigures(q, isTeacherKey, safeMode, figMap);

    let tail = '';
    if (isTeacherKey) {
      const answerStr = this.formatAnswerText(q.answer, safeMode);
      const rubricLines = q.rubric.length
        ? q.rubric
            .map((r) => `步骤 ${r.step}（${r.score} 分）：${this.tex(r.desc, safeMode)}`)
            .join('；')
        : '按标准答案要点与步骤分步给分。';
      const analysisRaw =
        q.analysisDetailLatex || q.analysisLatex || q.analysisBriefLatex || '（暂无文字解析）';
      const analysisFigs = q.figures.filter((f) => this.isAnswerSideFigure(f));
      const analysisGallery = this.renderFigureGallery(analysisFigs, figMap, '42mm', safeMode);

      tail = `
  #v(4pt)
  #block(width: 100%, fill: rgb("#fef2f2"), stroke: (left: 2.5pt + rgb("#dc2626")), inset: 7pt, radius: 3pt)[
    #text(fill: rgb("#b91c1c"), weight: "bold")[【标准答案】] #text(fill: rgb("#991b1b"))[${answerStr}]
    #v(3pt)
    #text(fill: rgb("#b91c1c"), weight: "bold")[【评分细则 Rubric】] #text(fill: rgb("#7f1d1d"))[${rubricLines}]
    #v(3pt)
    #text(fill: rgb("#b91c1c"), weight: "bold")[【详细解析与教学点拨】] #text(fill: rgb("#991b1b"))[${this.tex(analysisRaw, safeMode)}]
    ${analysisGallery}
  ]`;
    } else {
      const rows = q.type === 'solution' ? 6 : 3;
      tail = `
  #v(4pt)
  #text(size: 8pt, fill: rgb("#64748b"))[手写作答区（请保持字迹工整）：]
  #v(2pt)
  ${this.renderFaintGridBox(rows)}`;
    }

    return `
#block(width: 100%, breakable: false, stroke: 0.5pt + rgb("#e2e8f0"), radius: 4pt, inset: 8pt)[
  #text(weight: "bold", fill: rgb("#1e293b"))[第 ${q.seq} 题]
  #h(4pt)
  #box(fill: rgb("#e2e8f0"), inset: (x: 4pt, y: 1.5pt), radius: 2pt)[#text(size: 7.5pt, fill: rgb("#334155"))[${typeLabel}${scoreTag}]]
  #v(3pt)
  ${this.tex(q.stemLatex, safeMode)}
  ${stemGallery}
  ${optsTypst ? `#v(4pt)\n  ${optsTypst}` : ''}
  ${tail}
]
#v(6pt)
`;
  }

  /** 带淡灰网格线的手写作答区 */
  private renderFaintGridBox(rows: number): string {
    const cols = 10;
    const cellCount = cols * rows;
    const rowHeights = Array.from({ length: rows }, () => '6.5mm').join(', ');
    const colWidths = Array.from({ length: cols }, () => '1fr').join(', ');
    return `#box(width: 100%, stroke: 0.6pt + rgb("#cbd5e1"), radius: 3pt, clip: true)[
    #table(
      columns: (${colWidths}),
      rows: (${rowHeights}),
      stroke: 0.35pt + rgb("#e2e8f0"),
      ..range(${cellCount}).map(_ => [])
    )
  ]`;
  }

  private renderDiagnosisBody(
    data: Awaited<ReturnType<HandoutService['loadDiagnosisData']>>,
    safeMode: boolean,
  ): string {
    const chunks: string[] = [];

    chunks.push(`
#block(width: 100%, fill: rgb("#f0fdfa"), stroke: 0.8pt + rgb("#99f6e4"), radius: 5pt, inset: 10pt)[
  #text(size: 13pt, weight: "bold", fill: rgb("#0f766e"))[${escapeTypstText(data.studentName)} · ${escapeTypstText(data.subject)}自适应知识图谱诊断报告]
  #v(4pt)
  #grid(
    columns: (1fr, 1fr, 1fr, 1fr),
    gutter: 6pt,
    [学号：*${escapeTypstText(data.studentNo)}*],
    [作答题数：*${data.answeredCount} / ${data.maxQuestions}*],
    [答题正确率：*${data.accuracy}%*],
    [综合掌握分：*${data.overallScore} 分*],
  )
]
#v(8pt)
`);

    // 1. 根源前置断点溯源表
    chunks.push(
      `#text(size: 11pt, weight: "bold", fill: rgb("#0f172a"))[一、根源前置断点溯源表（先修断层定位）]\n#v(4pt)\n`,
    );
    if (data.rootGaps.length) {
      const gapRows = data.rootGaps.map((g) => {
        const affected = g.affectedNodes?.length
          ? g.affectedNodes.map((a) => `${a.name}（${a.code}）`).join('、')
          : '暂无下游受牵连节点';
        return `[#text(fill: rgb("#b91c1c"), weight: "bold")[${escapeTypstText(g.rootName)}]\\ #text(size: 7.5pt, fill: rgb("#64748b"))[${escapeTypstText(g.rootCode)}]], [#text(fill: rgb("#b91c1c"), weight: "bold")[${this.normalizeProb(g.prob)}%]], [${escapeTypstText(affected)}], [${this.tex(g.reason, safeMode)}]`;
      });
      chunks.push(`
#table(
  columns: (auto, auto, 1fr, 1.2fr),
  inset: 6pt,
  stroke: 0.5pt + rgb("#fca5a5"),
  fill: (x, y) => if y == 0 { rgb("#fee2e2") } else { rgb("#fff5f5") },
  [*根源缺口节点*], [*掌握概率*], [*受牵连下游节点*], [*溯源诊断依据*],
  ${gapRows.join(',\n  ')}
)
#v(8pt)
`);
    } else {
      chunks.push(`
#block(width: 100%, fill: rgb("#f0fdf4"), stroke: 0.6pt + rgb("#86efac"), inset: 8pt, radius: 4pt)[
  #text(fill: rgb("#15803d"), weight: "bold")[未检出显著前置知识断层，基础概念链条较完整。]
]
#v(8pt)
`);
    }

    // 2. 各章节已测/有证据知识点四级掌握状态表（D-4: 严格排除 band === 'untested' 防止 34 页未测节点大表）
    const evidencedNodes = data.nodes.filter((n) => n.band !== 'untested');
    chunks.push(
      `#text(size: 11pt, weight: "bold", fill: rgb("#0f172a"))[二、已测与关联知识点四级掌握状态明细]\n#v(4pt)\n`,
    );
    if (evidencedNodes.length) {
      const sortedNodes = [...evidencedNodes].sort(
        (a, b) =>
          (a.chapter ?? '').localeCompare(b.chapter ?? '') || a.prob - b.prob,
      );
      const nodeRows = sortedNodes.map((n) => {
        const b = MASTERY_BAND_INFO[n.band] ?? MASTERY_BAND_INFO.weak;
        return `[${escapeTypstText(n.chapter || '综合')}], [${escapeTypstText(n.name)}\\ #text(size: 7.5pt, fill: rgb("#64748b"))[${escapeTypstText(n.code)}]], [${n.prob}%], [#box(fill: rgb("${b.bg}"), inset: (x: 5pt, y: 2pt), radius: 2pt)[#text(size: 8pt, fill: rgb("${b.color}"), weight: "bold")[${b.label}]]], [${n.testedDirect ? '直接测评' : '图谱推断'}]`;
      });
      chunks.push(`
#table(
  columns: (auto, 1fr, auto, auto, auto),
  inset: 5.5pt,
  stroke: 0.5pt + rgb("#cbd5e1"),
  fill: (x, y) => if y == 0 { rgb("#f1f5f9") } else { none },
  [*章节*], [*知识点*], [*后验概率*], [*掌握档位*], [*判定方式*],
  ${nodeRows.join(',\n  ')}
)
#v(8pt)
`);
    } else {
      chunks.push(`暂无已测知识点评估明细。\n#v(8pt)\n`);
    }

    // 3. 按拓扑排序的优先补弱学习处方清单
    chunks.push(
      `#text(size: 11pt, weight: "bold", fill: rgb("#0f172a"))[三、拓扑序优先补弱学习处方清单]\n#v(4pt)\n`,
    );
    const pathList: DiagnosisPathItemDto[] = data.recommendedPath.length
      ? data.recommendedPath
      : [...evidencedNodes]
          .filter((n) => n.prob < 80)
          .sort((a, b) => a.prob - b.prob)
          .map((n, idx) => ({
            seq: idx + 1,
            nodeId: n.nodeId,
            code: n.code,
            name: n.name,
            prob: n.prob,
            hasDualLesson: false,
          }));

    if (pathList.length) {
      for (const p of pathList) {
        const prob = this.normalizeProb(p.prob);
        chunks.push(`
#block(width: 100%, stroke: 0.5pt + rgb("#cbd5e1"), radius: 3pt, inset: 7pt)[
  *第 ${p.seq} 站：${escapeTypstText(p.name)}*（${escapeTypstText(p.code)}）
  #h(8pt)
  当前掌握度：*${prob}%*
  #h(8pt)
  ${p.hasDualLesson ? '#text(fill: rgb("#0f766e"))[✓ 配套双模微课已就绪]' : '建议复习讲义与典例巩固'}
]
#v(4pt)
`);
      }
    } else {
      chunks.push(`当前所测范围已全部达标，可进入综合提升训练！\n`);
    }

    return chunks.join('\n');
  }

  /** 错题本正面单题卡片（仅渲染题干图与选项图，严禁泄露 analysis / reference / rubric 附图） */
  private renderWrongBookFrontCard(
    item: WrongBookRenderItem,
    safeMode: boolean,
    figMap: Map<string, LoadedFigureAsset>,
  ): string {
    const q = item.question;
    const stemFigs = q.figures.filter(
      (f) =>
        f.anchor?.target !== 'analysis' &&
        f.anchor?.target !== 'reference' &&
        f.anchor?.target !== 'rubric' &&
        f.anchor?.target !== 'option',
    );
    const stemGallery = this.renderFigureGallery(stemFigs, figMap, '42mm', safeMode);
    const optsTypst = this.renderOptionsWithFigures(q, false, safeMode, figMap);
    const kpStr = item.kpNames.length ? item.kpNames.map(escapeTypstText).join('、') : '综合';

    return `
#block(width: 100%, breakable: false, stroke: 0.6pt + rgb("#cbd5e1"), radius: 4pt, inset: 9pt)[
  #grid(
    columns: (1fr, auto),
    [
      #text(weight: "bold", size: 10.5pt, fill: rgb("#4c1d95"))[错题 ${item.seq}]
      #h(6pt)
      #box(fill: rgb("#fee2e2"), inset: (x: 5pt, y: 1.5pt), radius: 2pt)[#text(size: 7.5pt, fill: rgb("#b91c1c"), weight: "bold")[累计错误 ${item.wrongCount} 次]]
      #h(4pt)
      #box(fill: rgb("#fef3c7"), inset: (x: 5pt, y: 1.5pt), radius: 2pt)[#text(size: 7.5pt, fill: rgb("#92400e"))[错因：${escapeTypstText(item.errorCauseLabel)}]]
    ],
    [
      #text(size: 8pt, fill: rgb("#64748b"))[下次 FSRS 复考：${escapeTypstText(item.nextReviewDate)}]
    ]
  )
  #v(2pt)
  #text(size: 8pt, fill: rgb("#64748b"))[来源：${escapeTypstText(item.sourceName)}  ·  考点：${kpStr}]
  #v(4pt)
  ${this.tex(q.stemLatex, safeMode)}
  ${stemGallery}
  ${optsTypst ? `#v(4pt)\n  ${optsTypst}` : ''}
  #v(6pt)
  #text(size: 8.5pt, weight: "bold", fill: rgb("#334155"))[重做订正手写区：]
  #v(2pt)
  ${this.renderFaintGridBox(5)}
  #v(5pt)
  #block(width: 100%, fill: rgb("#f8fafc"), stroke: 0.5pt + rgb("#cbd5e1"), inset: 6pt, radius: 3pt)[
    #text(size: 8.5pt, weight: "bold", fill: rgb("#475569"))[我的错因反思：]
    #h(6pt)
    #text(size: 8pt, fill: rgb("#475569"))[□ 审题失误   □ 概念不清   □ 计算粗心   □ 方法卡壳]
    #v(6pt)
    #box(width: 100%, stroke: (bottom: 0.5pt + rgb("#94a3b8")))[#h(10pt)]
  ]
]
#v(8pt)
`;
  }

  /** 错题本末尾独立答案附录单题卡片（允许印出 anchor.target === 'analysis' 的解析附图） */
  private renderWrongBookAppendixCard(
    item: WrongBookRenderItem,
    safeMode: boolean,
    figMap: Map<string, LoadedFigureAsset>,
  ): string {
    const q = item.question;
    const ansStr = this.formatAnswerText(q.answer, safeMode);
    const analysis =
      q.analysisDetailLatex || q.analysisLatex || q.analysisBriefLatex || '请核对标准答案步骤。';
    const analysisFigs = q.figures.filter((f) => this.isAnswerSideFigure(f));
    const analysisGallery = this.renderFigureGallery(analysisFigs, figMap, '42mm', safeMode);

    return `
#block(width: 100%, stroke: 0.5pt + rgb("#e2e8f0"), inset: 7pt, radius: 3pt)[
  *错题 ${item.seq}*（${escapeTypstText(q.subject)}）· #text(fill: rgb("#b91c1c"), weight: "bold")[答案：${ansStr}]
  #v(2pt)
  *精析*：${this.tex(analysis, safeMode)}
  ${analysisGallery}
]
#v(5pt)
`;
  }

  private renderWrongBookletBody(
    data: Awaited<ReturnType<HandoutService['loadWrongBookletData']>>,
    ctx: RenderModeContext,
    figMap: Map<string, LoadedFigureAsset>,
  ): string {
    const chunks: string[] = [];

    chunks.push(`
#block(width: 100%, fill: rgb("#f5f3ff"), stroke: 0.8pt + rgb("#ddd6fe"), radius: 5pt, inset: 10pt)[
  #text(size: 13pt, weight: "bold", fill: rgb("#5b21b6"))[${escapeTypstText(data.studentName)} · 专属错题周清订正册]
  #v(4pt)
  #text(size: 9pt, fill: rgb("#4c1d95"))[学号：${escapeTypstText(data.studentNo)}  |  学科范围：${escapeTypstText(data.subject ?? '全部学科')}  |  收录错题：${data.items.length} 道${data.isClearedOnly ? '（已清零回顾）' : ''}]
]
#v(8pt)
`);

    if (!data.items.length) {
      chunks.push(`
#block(width: 100%, fill: rgb("#f0fdf4"), stroke: 0.8pt + rgb("#86efac"), radius: 5pt, inset: 14pt)[
  #align(center)[
    #text(size: 13pt, weight: "bold", fill: rgb("#15803d"))[本周错题满分清零达成！]
    #v(6pt)
    #text(size: 10pt, fill: rgb("#166534"))[当前无可订正的未消错题，请继续保持良好的审题习惯与按时 FSRS 复考节奏。]
  ]
]
#v(10pt)
#text(weight: "bold")[自我反思与下周学习计划：]
#v(4pt)
${this.renderFaintGridBox(6)}
`);
    } else {
      for (const item of data.items) {
        const qSafe = ctx.globalSafeMode || ctx.degradedQuestionIds.has(item.question.id);
        chunks.push(this.renderWrongBookFrontCard(item, qSafe, figMap));
      }
    }

    // 独立分页：《参考答案与精析附录》
    chunks.push(`
#pagebreak()
#block(width: 100%, fill: rgb("#f1f5f9"), inset: 8pt, radius: 4pt)[
  #text(size: 12pt, weight: "bold", fill: rgb("#0f172a"))[《参考答案与精析附录》]
  #h(8pt)
  #text(size: 8.5pt, fill: rgb("#64748b"))[请先独立完成正面重做订正，再翻阅本附录核对思路]
]
#v(6pt)
`);
    if (!data.items.length) {
      chunks.push(
        `本周错题已全部清零，暂无待核对题目答案。建议重点复习近两周高频核心知识点与易错公式。`,
      );
    } else {
      for (const item of data.items) {
        const qSafe = ctx.globalSafeMode || ctx.degradedQuestionIds.has(item.question.id);
        chunks.push(this.renderWrongBookAppendixCard(item, qSafe, figMap));
      }
    }

    return chunks.join('\n');
  }

  private formatAnswerText(ans: QuestionAnswer | null, safeMode: boolean): string {
    if (!ans) return '略';
    if ('choice' in ans && ans.choice) return escapeTypstText(ans.choice);
    if ('choices' in ans && Array.isArray(ans.choices)) {
      return escapeTypstText(ans.choices.join('、'));
    }
    if ('texts' in ans && Array.isArray(ans.texts)) {
      return ans.texts.map((t) => this.tex(t, safeMode)).join('；');
    }
    if ('referenceLatex' in ans && ans.referenceLatex) {
      return this.tex(ans.referenceLatex, safeMode);
    }
    return '略';
  }
}
