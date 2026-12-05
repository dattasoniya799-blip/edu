import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import type Redis from 'ioredis';
import type {
  AttemptQuestionView,
  CheckKpExampleResultDto,
  KpLessonDto,
  KpNodeDto,
  KpNodeMetaDto,
  QuestionAnswer,
  QuestionExplainerDto,
  QuestionFigure,
  QuestionType,
  RubricStep,
  SlideSkin,
  StudentKpCatalogItemDto,
  StudentKpChapterSummaryDto,
  StudentKpHubDto,
  UnifiedLessonScriptDto,
} from '@jingyun/contracts';
import { iso, num } from '../common/helpers';
import { normalizeBlank } from '../attempt/attempt.service';
import type { JwtUser } from '../auth/auth.service';
import { FEATURE_DUAL_CLASSROOM } from '../features/feature-catalog';
import { FeatureGateService } from '../features/feature-gate.service';
import { questionNeedsReview } from '../grading/formula-blank.util';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import {
  extractAnalysisFigures,
  getInFlightHomeworkQuestionIds,
  stripAnalysisFigures,
} from './in-flight-homework.util';
import {
  LectureScriptBuilder,
  type RealCheckpointQuestionInput,
  validateUnifiedScript,
} from './lecture-script.builder';
import {
  CheckKpExampleDto,
  GenerateKpLessonDto,
  GenerateQuestionExplainerDto,
  PublishKpLessonDto,
  PublishQuestionExplainerDto,
  StudentKpCatalogQueryDto,
  StudentKpHubQueryDto,
  UpdateKpLessonDto,
} from './lecture.dto';

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

function isUniqueConstraintError(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === 'P2002';
}

function normalizeChapterQuery(s: string): string {
  return s.replace(/[、，,·\s\-—:：()（）]/g, '').toLowerCase();
}

const KP_SELF_CHECKED_TTL_SEC = 30 * 86400;

function kpSelfCheckedKey(orgId: number, uid: number, questionId: number): string {
  return `kp:ex:checked:${orgId}:${uid}:${questionId}`;
}

@Injectable()
export class LectureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly builder: LectureScriptBuilder,
    private readonly featureGate: FeatureGateService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  // ==================== 教师端：知识点双模课 ====================

  /** GET /lecture/kp-nodes/:nodeId */
  async getKpLesson(user: JwtUser, nodeId: number): Promise<{ lesson: KpLessonDto | null }> {
    await this.featureGate.assertStageAllowed(user, FEATURE_DUAL_CLASSROOM);
    const node = await this.prisma.client.kpNode.findFirst({
      where: { id: BigInt(nodeId) },
      select: { id: true },
    });
    if (!node) throw new NotFoundException('知识点节点不存在');

    const latest = await this.prisma.client.kpLesson.findFirst({
      where: { kpNodeId: node.id },
      orderBy: { version: 'desc' },
    });
    return { lesson: latest ? this.toKpLessonDto(latest) : null };
  }

  /** POST /lecture/kp-nodes/:nodeId/generate */
  async generateKpLesson(
    user: JwtUser,
    nodeId: number,
    dto: GenerateKpLessonDto = {},
  ): Promise<KpLessonDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_DUAL_CLASSROOM);
    const node = await this.prisma.client.kpNode.findFirst({
      where: { id: BigInt(nodeId) },
      include: { graph: { select: { subject: true } } },
    });
    if (!node) throw new NotFoundException('知识点节点不存在');

    const lockKey = `a5:lock:kp-gen:${user.orgId}:${nodeId}`;
    const reqStartMs = Date.now();
    return this.withGenerationLock(
      lockKey,
      async () => {
        const fresh = await this.prisma.client.kpLesson.findFirst({
          where: { kpNodeId: node.id },
          orderBy: { version: 'desc' },
        });
        if (fresh && fresh.updatedAt.getTime() >= reqStartMs - 500) {
          return this.toKpLessonDto(fresh);
        }
        return null;
      },
      async () => {
        const [prereqEdges, candidateSingleQuestions] = await Promise.all([
          this.prisma.client.kpEdge.findMany({
            where: { toNodeId: node.id, relation: 'prerequisite' },
            include: {
              fromNode: {
                select: { id: true, code: true, name: true, graph: { select: { subject: true } } },
              },
            },
            orderBy: { id: 'asc' },
          }),
          this.prisma.client.question.findMany({
            where: {
              deletedAt: null,
              status: 'published',
              type: 'single',
              tags: { some: { nodeId: node.id } },
            },
            orderBy: { id: 'asc' },
            take: 5,
            include: {
              options: {
                orderBy: { label: 'asc' },
                select: { label: true, contentLatex: true },
              },
            },
          }),
        ]);

        let checkpointQuestion: RealCheckpointQuestionInput | null = null;
        for (const q of candidateSingleQuestions) {
          const choice = (q.answer as { choice?: unknown } | null)?.choice;
          if (
            typeof choice === 'string' &&
            choice.trim() &&
            q.options.length >= 2 &&
            q.options.some((o) => o.label === choice.trim() && o.contentLatex.trim().length > 0)
          ) {
            checkpointQuestion = {
              id: num(q.id),
              stemLatex: q.stemLatex,
              options: q.options.map((o) => ({ label: o.label, contentLatex: o.contentLatex })),
              correctLabel: choice.trim(),
              analysisLatex:
                q.analysisLatex ?? q.analysisBriefLatex ?? q.analysisDetailLatex ?? null,
            };
            break;
          }
        }

        const defaultSkin: SlideSkin = dto.defaultSkin ?? 'academic';
        const meta = (
          node.meta && typeof node.meta === 'object' && !Array.isArray(node.meta) ? node.meta : {}
        ) as KpNodeMetaDto;

        const script = await this.builder.buildKpLessonScript({
          orgId: user.orgId,
          userId: user.uid,
          node: {
            id: num(node.id),
            code: node.code,
            name: node.name,
            subject: node.graph.subject,
            grade: node.grade,
            chapter: node.chapter,
            section: node.section,
            summary: node.summary,
            content: node.content,
            meta,
          },
          prereqs: prereqEdges.map((e) => ({
            nodeId: num(e.fromNode.id),
            code: e.fromNode.code,
            name: e.fromNode.name,
            crossSubject: e.fromNode.graph.subject !== node.graph.subject,
          })),
          checkpointQuestion,
          defaultSkin,
          focusNote: dto.focusNote,
        });
        validateUnifiedScript(script, 'kp_lesson');

        for (let attempt = 0; attempt < 3; attempt++) {
          const latest = await this.prisma.client.kpLesson.findFirst({
            where: { kpNodeId: node.id },
            orderBy: { version: 'desc' },
          });

          const canReuseDraft =
            latest &&
            latest.status === 'draft' &&
            (user.role === 'admin' || latest.createdBy === BigInt(user.uid));

          try {
            const saved = canReuseDraft
              ? await this.prisma.client.kpLesson.update({
                  where: { id: latest.id },
                  data: {
                    title: script.title.slice(0, 128),
                    defaultSkin,
                    script: script as unknown as object,
                  },
                })
              : await this.prisma.client.kpLesson.create({
                  data: {
                    kpNodeId: node.id,
                    version: (latest?.version ?? 0) + 1,
                    status: 'draft',
                    title: script.title.slice(0, 128),
                    defaultSkin,
                    script: script as unknown as object,
                    createdBy: BigInt(user.uid),
                  } as never,
                });
            return this.toKpLessonDto(saved);
          } catch (err) {
            if (isUniqueConstraintError(err) && attempt < 2) continue;
            throw err;
          }
        }
        throw new BadRequestException('双模课版本写入冲突，请重试');
      },
    );
  }

  /** PUT /lecture/kp-lessons/:id —— 保存草稿微调（已发布版本自动派生新版本行，不原地篡改） */
  async updateKpLesson(
    user: JwtUser,
    id: number,
    dto: UpdateKpLessonDto = {},
  ): Promise<KpLessonDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_DUAL_CLASSROOM);
    const existing = await this.prisma.client.kpLesson.findFirst({
      where: { id: BigInt(id) },
    });
    if (!existing) throw new NotFoundException('知识点双模课不存在');
    this.assertOwnerOrAdmin(user, existing.createdBy);

    const nextSkin: SlideSkin = dto.defaultSkin ?? (existing.defaultSkin as SlideSkin);
    const nextTitle = dto.title?.trim() || existing.title;
    const baseScript = (dto.script ?? existing.script) as unknown as UnifiedLessonScriptDto;
    const nextScript: UnifiedLessonScriptDto = {
      ...baseScript,
      version: 1,
      kind: 'kp_lesson',
      title: dto.script?.title?.trim() || nextTitle,
      defaultSkin: nextSkin,
    };
    validateUnifiedScript(nextScript, 'kp_lesson');

    if (existing.status === 'published') {
      for (let attempt = 0; attempt < 3; attempt++) {
        const maxRow = await this.prisma.client.kpLesson.findFirst({
          where: { kpNodeId: existing.kpNodeId },
          orderBy: { version: 'desc' },
          select: { version: true },
        });
        try {
          const created = await this.prisma.client.kpLesson.create({
            data: {
              kpNodeId: existing.kpNodeId,
              version: (maxRow?.version ?? existing.version) + 1,
              status: 'draft',
              publishedAt: null,
              defaultSkin: nextSkin,
              title: nextTitle.slice(0, 128),
              script: nextScript as unknown as object,
              createdBy: BigInt(user.uid),
            } as never,
          });
          return this.toKpLessonDto(created);
        } catch (err) {
          if (isUniqueConstraintError(err) && attempt < 2) continue;
          throw err;
        }
      }
    }

    const updated = await this.prisma.client.kpLesson.update({
      where: { id: existing.id },
      data: {
        status: 'draft',
        defaultSkin: nextSkin,
        title: nextTitle.slice(0, 128),
        script: nextScript as unknown as object,
      },
    });
    return this.toKpLessonDto(updated);
  }

  /** PUT /lecture/kp-lessons/:id/publish —— 发布双模课（已发布版本再次发布时派生新版本行） */
  async publishKpLesson(
    user: JwtUser,
    id: number,
    dto: PublishKpLessonDto = {},
  ): Promise<KpLessonDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_DUAL_CLASSROOM);
    const existing = await this.prisma.client.kpLesson.findFirst({
      where: { id: BigInt(id) },
    });
    if (!existing) throw new NotFoundException('知识点双模课不存在');
    this.assertOwnerOrAdmin(user, existing.createdBy);

    const nextSkin: SlideSkin = dto.defaultSkin ?? (existing.defaultSkin as SlideSkin);
    const nextTitle = dto.title?.trim() || existing.title;
    const baseScript = (dto.script ?? existing.script) as unknown as UnifiedLessonScriptDto;
    const nextScript: UnifiedLessonScriptDto = {
      ...baseScript,
      version: 1,
      kind: 'kp_lesson',
      title: dto.script?.title?.trim() || nextTitle,
      defaultSkin: nextSkin,
    };
    validateUnifiedScript(nextScript, 'kp_lesson');

    const now = new Date();
    if (existing.status === 'published') {
      for (let attempt = 0; attempt < 3; attempt++) {
        const maxRow = await this.prisma.client.kpLesson.findFirst({
          where: { kpNodeId: existing.kpNodeId },
          orderBy: { version: 'desc' },
          select: { version: true },
        });
        try {
          const created = await this.prisma.client.kpLesson.create({
            data: {
              kpNodeId: existing.kpNodeId,
              version: (maxRow?.version ?? existing.version) + 1,
              status: 'published',
              publishedAt: now,
              defaultSkin: nextSkin,
              title: nextTitle.slice(0, 128),
              script: nextScript as unknown as object,
              createdBy: BigInt(user.uid),
            } as never,
          });
          return this.toKpLessonDto(created);
        } catch (err) {
          if (isUniqueConstraintError(err) && attempt < 2) continue;
          throw err;
        }
      }
    }

    const updated = await this.prisma.client.kpLesson.update({
      where: { id: existing.id },
      data: {
        status: 'published',
        publishedAt: now,
        defaultSkin: nextSkin,
        title: nextTitle.slice(0, 128),
        script: nextScript as unknown as object,
      },
    });
    return this.toKpLessonDto(updated);
  }

  // ==================== 教师端：题目双模讲解剧本 ====================

  /** GET /lecture/questions/:questionId */
  async getQuestionExplainer(
    user: JwtUser,
    questionId: number,
  ): Promise<{ explainer: QuestionExplainerDto | null }> {
    await this.featureGate.assertStageAllowed(user, FEATURE_DUAL_CLASSROOM);
    const q = await this.prisma.client.question.findFirst({
      where: { id: BigInt(questionId), deletedAt: null },
      select: { id: true },
    });
    if (!q) throw new NotFoundException('题目不存在');

    const latest = await this.prisma.client.questionExplainer.findFirst({
      where: { questionId: q.id },
      orderBy: { version: 'desc' },
    });
    return { explainer: latest ? this.toExplainerDto(latest) : null };
  }

  /** POST /lecture/questions/:questionId/generate */
  async generateQuestionExplainer(
    user: JwtUser,
    questionId: number,
    dto: GenerateQuestionExplainerDto = {},
  ): Promise<QuestionExplainerDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_DUAL_CLASSROOM);
    const q = await this.prisma.client.question.findFirst({
      where: { id: BigInt(questionId), deletedAt: null },
      include: {
        options: { orderBy: { label: 'asc' } },
        tags: { include: { node: { select: { id: true, code: true, name: true } } } },
      },
    });
    if (!q) throw new NotFoundException('题目不存在');

    const lockKey = `a5:lock:q-exp-gen:${user.orgId}:${questionId}`;
    const reqStartMs = Date.now();
    return this.withGenerationLock(
      lockKey,
      async () => {
        const fresh = await this.prisma.client.questionExplainer.findFirst({
          where: { questionId: q.id },
          orderBy: { version: 'desc' },
        });
        if (fresh && fresh.updatedAt.getTime() >= reqStartMs - 500) {
          return this.toExplainerDto(fresh);
        }
        return null;
      },
      async () => {
        const defaultSkin: SlideSkin = dto.defaultSkin ?? 'academic';
        const script = await this.builder.buildQuestionExplainerScript({
          orgId: user.orgId,
          userId: user.uid,
          question: {
            id: num(q.id),
            type: q.type,
            stage: q.stage,
            subject: q.subject,
            chapter: q.chapter,
            stemLatex: q.stemLatex,
            figures: stripAnalysisFigures(q.figures),
            options: q.options.map((o) => ({
              label: o.label,
              contentLatex: o.contentLatex,
              isCorrect: o.isCorrect,
            })),
            answer: (q.answer ?? null) as QuestionAnswer | null,
            rubric: (q.rubric ?? []) as unknown as RubricStep[],
            analysisLatex: q.analysisLatex,
            analysisBriefLatex: q.analysisBriefLatex,
            analysisDetailLatex: q.analysisDetailLatex,
            tags: q.tags.map((t) => ({
              nodeId: num(t.node.id),
              code: t.node.code,
              name: t.node.name,
            })),
          },
          defaultSkin,
        });
        validateUnifiedScript(script, 'question_explainer');

        for (let attempt = 0; attempt < 3; attempt++) {
          const latest = await this.prisma.client.questionExplainer.findFirst({
            where: { questionId: q.id },
            orderBy: { version: 'desc' },
          });

          const canReuseDraft =
            latest &&
            latest.status === 'draft' &&
            (user.role === 'admin' || latest.createdBy === BigInt(user.uid));

          try {
            const saved = canReuseDraft
              ? await this.prisma.client.questionExplainer.update({
                  where: { id: latest.id },
                  data: {
                    script: script as unknown as object,
                  },
                })
              : await this.prisma.client.questionExplainer.create({
                  data: {
                    questionId: q.id,
                    version: (latest?.version ?? 0) + 1,
                    status: 'draft',
                    script: script as unknown as object,
                    createdBy: BigInt(user.uid),
                  } as never,
                });
            return this.toExplainerDto(saved);
          } catch (err) {
            if (isUniqueConstraintError(err) && attempt < 2) continue;
            throw err;
          }
        }
        throw new BadRequestException('讲题剧本版本写入冲突，请重试');
      },
    );
  }

  /** PUT /lecture/question-explainers/:id/publish */
  async publishQuestionExplainer(
    user: JwtUser,
    id: number,
    dto: PublishQuestionExplainerDto = {},
  ): Promise<QuestionExplainerDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_DUAL_CLASSROOM);
    const existing = await this.prisma.client.questionExplainer.findFirst({
      where: { id: BigInt(id) },
    });
    if (!existing) throw new NotFoundException('讲题剧本不存在');
    this.assertOwnerOrAdmin(user, existing.createdBy);

    const baseScript = (dto.script ?? existing.script) as unknown as UnifiedLessonScriptDto;
    const nextScript: UnifiedLessonScriptDto = {
      ...baseScript,
      version: 1,
      kind: 'question_explainer',
      questionId: num(existing.questionId),
    };
    validateUnifiedScript(nextScript, 'question_explainer');

    const now = new Date();
    if (existing.status === 'published') {
      for (let attempt = 0; attempt < 3; attempt++) {
        const maxRow = await this.prisma.client.questionExplainer.findFirst({
          where: { questionId: existing.questionId },
          orderBy: { version: 'desc' },
          select: { version: true },
        });
        try {
          const created = await this.prisma.client.questionExplainer.create({
            data: {
              questionId: existing.questionId,
              version: (maxRow?.version ?? existing.version) + 1,
              status: 'published',
              publishedAt: now,
              script: nextScript as unknown as object,
              createdBy: BigInt(user.uid),
            } as never,
          });
          return this.toExplainerDto(created);
        } catch (err) {
          if (isUniqueConstraintError(err) && attempt < 2) continue;
          throw err;
        }
      }
    }

    const updated = await this.prisma.client.questionExplainer.update({
      where: { id: existing.id },
      data: {
        status: 'published',
        publishedAt: now,
        script: nextScript as unknown as object,
      },
    });
    return this.toExplainerDto(updated);
  }

  // ==================== 学生端：知识点目录、自学中心与讲题防作弊门禁 ====================

  /** GET /student/kp/catalog */
  async studentKpCatalog(
    user: JwtUser,
    q: StudentKpCatalogQueryDto,
  ): Promise<{
    subjects: string[];
    total: number;
    chapters: StudentKpChapterSummaryDto[];
    items: StudentKpCatalogItemDto[];
  }> {
    await this.featureGate.assertStageAllowed(user, FEATURE_DUAL_CLASSROOM);
    const allGraphs = await this.prisma.client.kpGraph.findMany({
      where: { graphType: 'curriculum_knowledge' },
      orderBy: { id: 'asc' },
      select: { id: true, code: true, subject: true },
    });
    const kb53Graphs = allGraphs.filter((g) => g.code.includes('kb53'));
    const targetGraphs = kb53Graphs.length > 0 ? kb53Graphs : allGraphs;
    const subjects = [...new Set(targetGraphs.map((g) => g.subject))];

    const subjectFilter = q.subject?.trim();
    const filteredGraphs = subjectFilter
      ? targetGraphs.filter((g) => g.subject === subjectFilter)
      : targetGraphs;
    if (!filteredGraphs.length) {
      return { subjects, total: 0, chapters: [], items: [] };
    }

    const graphSubjectMap = new Map(filteredGraphs.map((g) => [String(g.id), g.subject]));
    const allNodes = await this.prisma.client.kpNode.findMany({
      where: { graphId: { in: filteredGraphs.map((g) => g.id) } },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        graphId: true,
        code: true,
        name: true,
        parentCode: true,
        level: true,
        category: true,
        grade: true,
        chapter: true,
        section: true,
        summary: true,
        meta: true,
      },
    });

    const byGraph = new Map<string, typeof allNodes>();
    for (const n of allNodes) {
      const k = String(n.graphId);
      const list = byGraph.get(k) ?? [];
      list.push(n);
      byGraph.set(k, list);
    }

    const leafNodes: typeof allNodes = [];
    for (const nodes of byGraph.values()) {
      const level3 = nodes.filter((n) => n.level === 3);
      if (level3.length > 0) {
        leafNodes.push(...level3);
        continue;
      }
      const parentCodes = new Set(
        nodes
          .map((n) => n.parentCode)
          .filter((c): c is string => typeof c === 'string' && c.length > 0),
      );
      const leaves = nodes.filter((n) => !parentCodes.has(n.code));
      leafNodes.push(...(leaves.length > 0 ? leaves : nodes));
    }

    // 统计该学科下各 grade + chapter 的知识点数（供学生端目录与诊断页选章节复用）
    const chapterMap = new Map<string, StudentKpChapterSummaryDto>();
    for (const n of leafNodes) {
      const ch = n.chapter?.trim();
      if (!ch) continue;
      const key = `${n.grade ?? ''}::${ch}`;
      const existing = chapterMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        chapterMap.set(key, { grade: n.grade ?? null, chapter: ch, count: 1 });
      }
    }
    const chapters = [...chapterMap.values()];

    const gradeFilter = q.grade?.trim();
    const chapterFilter = q.chapter?.trim();
    const normChapterFilter = chapterFilter ? normalizeChapterQuery(chapterFilter) : '';
    const keyword = q.keyword?.trim().toLowerCase();

    const matched = leafNodes.filter((n) => {
      if (gradeFilter && n.grade !== gradeFilter) return false;
      if (chapterFilter) {
        const nodeCh = n.chapter ?? '';
        if (!nodeCh.includes(chapterFilter) && !normalizeChapterQuery(nodeCh).includes(normChapterFilter)) {
          return false;
        }
      }
      if (keyword) {
        const hit = [n.name, n.chapter ?? '', n.section ?? '', n.code, n.summary ?? ''].some((s) =>
          s.toLowerCase().includes(keyword),
        );
        if (!hit) return false;
      }
      return true;
    });

    const total = matched.length;
    const takeLimit = Math.min(600, Math.max(1, q.limit ?? 200));

    const publishedLessons = await this.prisma.client.kpLesson.findMany({
      where: { status: 'published' },
      select: { kpNodeId: true },
      distinct: ['kpNodeId'],
    });
    const publishedSet = new Set(publishedLessons.map((l) => String(l.kpNodeId)));

    const sorted = [...matched].sort((a, b) => {
      const pa = publishedSet.has(String(a.id)) ? 0 : 1;
      const pb = publishedSet.has(String(b.id)) ? 0 : 1;
      return pa - pb || Number(a.id - b.id);
    });
    const picked = sorted.slice(0, takeLimit);

    const masteryRows = picked.length
      ? await this.prisma.client.masterySnapshot.findMany({
          where: { studentId: BigInt(user.uid), nodeId: { in: picked.map((n) => n.id) } },
          select: { nodeId: true, mastery: true },
        })
      : [];
    const masteryMap = new Map(masteryRows.map((m) => [String(m.nodeId), m.mastery]));

    const items: StudentKpCatalogItemDto[] = picked.map((n) => {
      const meta = (n.meta ?? {}) as KpNodeMetaDto;
      return {
        nodeId: num(n.id),
        code: n.code,
        name: n.name,
        subject: graphSubjectMap.get(String(n.graphId)) ?? '',
        grade: n.grade,
        chapter: n.chapter,
        section: n.section,
        category: n.category,
        stars: typeof meta.stars === 'number' ? meta.stars : null,
        hasPublishedLesson: publishedSet.has(String(n.id)),
        mastery: masteryMap.get(String(n.id)) ?? null,
      };
    });

    return { subjects, total, chapters, items };
  }

  /** GET /student/kp/:nodeId/hub */
  async studentKpHub(
    user: JwtUser,
    nodeId: number,
    q: StudentKpHubQueryDto = {},
  ): Promise<StudentKpHubDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_DUAL_CLASSROOM);
    const node = await this.prisma.client.kpNode.findFirst({
      where: { id: BigInt(nodeId) },
      include: { graph: { select: { subject: true } } },
    });
    if (!node) throw new NotFoundException('知识点节点不存在');

    const isStudent = user.role === 'student';
    const allowDraft = user.role === 'teacher' && q.preview === true;

    const inFlightIds = isStudent
      ? await getInFlightHomeworkQuestionIds(this.prisma, user.uid)
      : new Set<number>();

    const [lessonRow, prereqEdges, nextEdges, exampleRows] = await Promise.all([
      this.prisma.client.kpLesson.findFirst({
        where: {
          kpNodeId: node.id,
          ...(allowDraft ? {} : { status: 'published' }),
        },
        orderBy: { version: 'desc' },
      }),
      this.prisma.client.kpEdge.findMany({
        where: { toNodeId: node.id, relation: 'prerequisite' },
        include: {
          fromNode: {
            select: { id: true, code: true, name: true, graph: { select: { subject: true } } },
          },
        },
        orderBy: { id: 'asc' },
      }),
      this.prisma.client.kpEdge.findMany({
        where: { fromNodeId: node.id, relation: 'prerequisite' },
        include: {
          toNode: {
            select: { id: true, code: true, name: true, graph: { select: { subject: true } } },
          },
        },
        orderBy: { id: 'asc' },
      }),
      this.prisma.client.question.findMany({
        where: {
          deletedAt: null,
          status: 'published',
          tags: { some: { nodeId: node.id } },
          ...(inFlightIds.size > 0
            ? { id: { notIn: [...inFlightIds].map((id) => BigInt(id)) } }
            : {}),
        },
        orderBy: { id: 'asc' },
        take: 6,
        include: {
          options: {
            orderBy: { label: 'asc' },
            select: { label: true, contentLatex: true },
          },
        },
      }),
    ]);

    const masteryMap = new Map<string, number>();
    if (isStudent) {
      const targetNodeIds = [node.id, ...prereqEdges.map((e) => e.fromNode.id)];
      const rows = await this.prisma.client.masterySnapshot.findMany({
        where: { studentId: BigInt(user.uid), nodeId: { in: targetNodeIds } },
        select: { nodeId: true, mastery: true },
      });
      for (const r of rows) masteryMap.set(String(r.nodeId), r.mastery);
    }

    const nodeDto: KpNodeDto = {
      id: num(node.id),
      graphId: num(node.graphId),
      code: node.code,
      name: node.name,
      parentCode: node.parentCode,
      level: node.level,
      category: node.category,
      grade: node.grade,
      chapter: node.chapter,
      section: node.section,
      difficulty: node.difficulty,
      examWeight: node.examWeight === null ? null : Number(node.examWeight),
      summary: node.summary,
      content: node.content,
      ...(node.meta !== null &&
      typeof node.meta === 'object' &&
      !Array.isArray(node.meta) &&
      Object.keys(node.meta as Record<string, unknown>).length > 0
        ? { meta: node.meta as KpNodeMetaDto }
        : {}),
    };

    const examples: AttemptQuestionView[] = exampleRows.map((row, idx) => {
      if (isStudent) {
        return {
          seq: idx + 1,
          questionId: num(row.id),
          score: 5,
          type: row.type,
          stemLatex: row.stemLatex,
          figures: stripAnalysisFigures(row.figures),
          options: row.options.map((o) => ({ label: o.label, contentLatex: o.contentLatex })),
          correctAnswer: null,
          analysisLatex: null,
        };
      }
      return {
        seq: idx + 1,
        questionId: num(row.id),
        score: 5,
        type: row.type,
        stemLatex: row.stemLatex,
        figures: (row.figures ?? []) as unknown as QuestionFigure[],
        options: row.options.map((o) => ({ label: o.label, contentLatex: o.contentLatex })),
        correctAnswer: (row.answer ?? null) as QuestionAnswer | null,
        analysisLatex: row.analysisLatex,
        ...(row.analysisBriefLatex ? { analysisBriefLatex: row.analysisBriefLatex } : {}),
        ...(row.analysisDetailLatex ? { analysisDetailLatex: row.analysisDetailLatex } : {}),
      };
    });

    return {
      node: nodeDto,
      lesson: lessonRow ? this.toKpLessonDto(lessonRow) : null,
      prereqs: prereqEdges.map((e) => ({
        nodeId: num(e.fromNode.id),
        code: e.fromNode.code,
        name: e.fromNode.name,
        subject: e.fromNode.graph.subject,
        crossSubject: e.fromNode.graph.subject !== node.graph.subject,
        mastery: masteryMap.get(String(e.fromNode.id)) ?? null,
      })),
      nextNodes: nextEdges.map((e) => ({
        nodeId: num(e.toNode.id),
        code: e.toNode.code,
        name: e.toNode.name,
        subject: e.toNode.graph.subject,
      })),
      examples,
      mastery: isStudent ? (masteryMap.get(String(node.id)) ?? null) : null,
    };
  }

  /** POST /student/kp/:nodeId/examples/:questionId/check */
  async checkKpExample(
    user: JwtUser,
    nodeId: number,
    questionId: number,
    dto: CheckKpExampleDto = {},
  ): Promise<CheckKpExampleResultDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_DUAL_CLASSROOM);
    const node = await this.prisma.client.kpNode.findFirst({
      where: { id: BigInt(nodeId) },
      select: { id: true },
    });
    if (!node) throw new NotFoundException('知识点节点不存在');

    const q = await this.prisma.client.question.findFirst({
      where: {
        id: BigInt(questionId),
        deletedAt: null,
        status: 'published',
        tags: { some: { nodeId: node.id } },
      },
    });
    if (!q) throw new NotFoundException('该知识点下不存在此典例题目');

    if (user.role === 'student') {
      const inFlightIds = await getInFlightHomeworkQuestionIds(this.prisma, user.uid);
      if (inFlightIds.has(questionId)) {
        throw new ForbiddenException('该题目存在于未完结作业中，交卷出分前不可自测查看解析');
      }
    }

    const resp = dto?.response;
    if (!resp || typeof resp !== 'object' || Array.isArray(resp) || Object.keys(resp).length === 0) {
      throw new BadRequestException('请先提交作答再核对答案');
    }

    let judged = false;
    let isCorrect: boolean | null = null;
    if (!questionNeedsReview(q.type, q.answer)) {
      isCorrect = this.judgeObjectiveExample(q.type, q.answer, resp);
      judged = true;
    }

    if (user.role === 'student') {
      await this.redis
        .set(kpSelfCheckedKey(user.orgId, user.uid, questionId), '1', 'EX', KP_SELF_CHECKED_TTL_SEC)
        .catch(() => undefined);
    }

    const analysisFigures = extractAnalysisFigures(q.figures);

    return {
      questionId: num(q.id),
      judged,
      isCorrect,
      correctAnswer: (q.answer ?? null) as QuestionAnswer | null,
      analysisLatex: q.analysisLatex,
      ...(q.analysisBriefLatex ? { analysisBriefLatex: q.analysisBriefLatex } : {}),
      ...(q.analysisDetailLatex ? { analysisDetailLatex: q.analysisDetailLatex } : {}),
      ...(analysisFigures.length > 0 ? { analysisFigures } : {}),
    };
  }

  /** GET /student/questions/:questionId/explainer */
  async studentQuestionExplainer(
    user: JwtUser,
    questionId: number,
  ): Promise<{ explainer: QuestionExplainerDto | null }> {
    await this.featureGate.assertStageAllowed(user, FEATURE_DUAL_CLASSROOM);
    const q = await this.prisma.client.question.findFirst({
      where: { id: BigInt(questionId), deletedAt: null },
      select: { id: true },
    });
    if (!q) throw new NotFoundException('题目不存在');

    if (user.role === 'student') {
      const sid = BigInt(user.uid);
      const [inFlightIds, wrongEntry, submittedAttempt, selfChecked] = await Promise.all([
        getInFlightHomeworkQuestionIds(this.prisma, user.uid),
        this.prisma.client.wrongBookEntry.findFirst({
          where: { studentId: sid, questionId: q.id },
          select: { id: true },
        }),
        this.prisma.client.attempt.findFirst({
          where: {
            studentId: sid,
            status: { in: ['submitted', 'graded'] },
            OR: [
              { answers: { some: { questionId: q.id } } },
              { assignment: { paper: { questions: { some: { questionId: q.id } } } } },
            ],
          },
          select: { id: true },
        }),
        this.redis
          .get(kpSelfCheckedKey(user.orgId, user.uid, questionId))
          .catch(() => null),
      ]);
      if (inFlightIds.has(questionId) || (!wrongEntry && !submittedAttempt && !selfChecked)) {
        throw new ForbiddenException('请先完成自测或提交作业后再查看题目讲解');
      }

      const published = await this.prisma.client.questionExplainer.findFirst({
        where: { questionId: q.id, status: 'published' },
        orderBy: { version: 'desc' },
      });
      return { explainer: published ? this.toExplainerDto(published) : null };
    }

    // 教师预览：优先已发布，无则回退最新草稿
    const published = await this.prisma.client.questionExplainer.findFirst({
      where: { questionId: q.id, status: 'published' },
      orderBy: { version: 'desc' },
    });
    const latest =
      published ??
      (await this.prisma.client.questionExplainer.findFirst({
        where: { questionId: q.id },
        orderBy: { version: 'desc' },
      }));
    return { explainer: latest ? this.toExplainerDto(latest) : null };
  }

  // ==================== 内部工具 ====================

  /**
   * 双模剧本生成短互斥锁(SET NX PX 60000)：
   * 并发双击时后到请求等待先到请求落库后直接复用新生成的草稿，避免重复调用 LLM 双倍计费或触发 P2002 409。
   */
  private async withGenerationLock<T>(
    lockKey: string,
    checkFreshResult: () => Promise<T | null>,
    work: () => Promise<T>,
  ): Promise<T> {
    const token = randomUUID();
    let locked = false;
    let waited = false;

    for (let i = 0; i < 150; i++) {
      const ok = await this.redis.set(lockKey, token, 'PX', 60_000, 'NX').catch(() => 'OK');
      if (ok === 'OK') {
        locked = true;
        break;
      }
      waited = true;
      await new Promise((r) => setTimeout(r, 100));
    }

    try {
      if (waited) {
        const fresh = await checkFreshResult();
        if (fresh !== null) return fresh;
      }
      return await work();
    } finally {
      if (locked) {
        await this.redis.eval(RELEASE_LOCK_LUA, 1, lockKey, token).catch(() => undefined);
      }
    }
  }

  private assertOwnerOrAdmin(user: JwtUser, createdBy: bigint): void {
    if (user.role !== 'admin' && createdBy !== BigInt(user.uid)) {
      throw new ForbiddenException('仅创建者本人或管理员可修改或发布该双模剧本');
    }
  }

  private judgeObjectiveExample(
    type: QuestionType,
    rawAnswer: unknown,
    resp: Record<string, unknown>,
  ): boolean {
    const answer = rawAnswer as {
      choice?: string;
      choices?: string[];
      texts?: string[];
    } | null;

    if (type === 'single') {
      if (typeof resp.choice !== 'string' || !resp.choice.trim()) {
        throw new BadRequestException('single 题 response 需为 {choice}');
      }
      return resp.choice.trim() === answer?.choice;
    }
    if (type === 'multi') {
      if (
        !Array.isArray(resp.choices) ||
        !resp.choices.length ||
        resp.choices.some((c) => typeof c !== 'string')
      ) {
        throw new BadRequestException('multi 题 response 需为 {choices[]}');
      }
      const mine = [...(resp.choices as string[])].sort().join(',');
      const std = [...(answer?.choices ?? [])].sort().join(',');
      return std !== '' && mine === std;
    }
    if (type === 'blank') {
      if (
        !Array.isArray(resp.texts) ||
        !resp.texts.length ||
        resp.texts.some((t) => typeof t !== 'string')
      ) {
        throw new BadRequestException('blank 题 response 需为 {texts[]}');
      }
      const mine = resp.texts as string[];
      const std = answer?.texts ?? [];
      return (
        std.length > 0 &&
        mine.length === std.length &&
        mine.every((t, i) => normalizeBlank(t) === normalizeBlank(std[i]))
      );
    }
    throw new BadRequestException('仅支持客观题即时判分');
  }

  private toKpLessonDto(row: {
    id: bigint;
    kpNodeId: bigint;
    version: number;
    status: string;
    title: string;
    defaultSkin: string;
    script: unknown;
    publishedAt: Date | null;
    updatedAt: Date;
  }): KpLessonDto {
    return {
      id: num(row.id),
      kpNodeId: num(row.kpNodeId),
      version: row.version,
      status: row.status as KpLessonDto['status'],
      title: row.title,
      defaultSkin: row.defaultSkin as SlideSkin,
      script: row.script as UnifiedLessonScriptDto,
      publishedAt: iso(row.publishedAt),
      updatedAt: iso(row.updatedAt),
    };
  }

  private toExplainerDto(row: {
    id: bigint;
    questionId: bigint;
    version: number;
    status: string;
    script: unknown;
    publishedAt: Date | null;
    updatedAt: Date;
  }): QuestionExplainerDto {
    return {
      id: num(row.id),
      questionId: num(row.questionId),
      version: row.version,
      status: row.status as QuestionExplainerDto['status'],
      script: row.script as UnifiedLessonScriptDto,
      publishedAt: iso(row.publishedAt),
      updatedAt: iso(row.updatedAt),
    };
  }
}
