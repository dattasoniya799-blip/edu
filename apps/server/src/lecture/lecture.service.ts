import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AttemptQuestionView,
  KpLessonDto,
  KpNodeDto,
  KpNodeMetaDto,
  QuestionAnswer,
  QuestionExplainerDto,
  QuestionFigure,
  RubricStep,
  SlideSkin,
  StudentKpCatalogItemDto,
  StudentKpHubDto,
  UnifiedLessonScriptDto,
} from '@jingyun/contracts';
import { iso, num } from '../admin/helpers';
import type { JwtUser } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { LectureScriptBuilder } from './lecture-script.builder';
import {
  GenerateKpLessonDto,
  GenerateQuestionExplainerDto,
  PublishKpLessonDto,
  PublishQuestionExplainerDto,
  StudentKpCatalogQueryDto,
  StudentKpHubQueryDto,
} from './lecture.dto';

@Injectable()
export class LectureService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly builder: LectureScriptBuilder,
  ) {}

  // ==================== 教师端：知识点双模课 ====================

  /** GET /lecture/kp-nodes/:nodeId */
  async getKpLesson(nodeId: number): Promise<{ lesson: KpLessonDto | null }> {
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
    const node = await this.prisma.client.kpNode.findFirst({
      where: { id: BigInt(nodeId) },
      include: { graph: { select: { subject: true } } },
    });
    if (!node) throw new NotFoundException('知识点节点不存在');

    const prereqEdges = await this.prisma.client.kpEdge.findMany({
      where: { toNodeId: node.id, relation: 'prerequisite' },
      include: {
        fromNode: {
          select: { id: true, code: true, name: true, graph: { select: { subject: true } } },
        },
      },
      orderBy: { id: 'asc' },
    });

    const defaultSkin: SlideSkin = dto.defaultSkin ?? 'academic';
    const meta = (node.meta && typeof node.meta === 'object' && !Array.isArray(node.meta)
      ? node.meta
      : {}) as KpNodeMetaDto;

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
      defaultSkin,
      focusNote: dto.focusNote,
    });

    const latest = await this.prisma.client.kpLesson.findFirst({
      where: { kpNodeId: node.id },
      orderBy: { version: 'desc' },
    });

    const saved =
      latest && latest.status === 'draft'
        ? await this.prisma.client.kpLesson.update({
            where: { id: latest.id },
            data: {
              title: script.title.slice(0, 128),
              defaultSkin,
              script: script as unknown as object,
              createdBy: BigInt(user.uid),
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
  }

  /** PUT /lecture/kp-lessons/:id/publish */
  async publishKpLesson(
    _user: JwtUser,
    id: number,
    dto: PublishKpLessonDto = {},
  ): Promise<KpLessonDto> {
    const existing = await this.prisma.client.kpLesson.findFirst({
      where: { id: BigInt(id) },
    });
    if (!existing) throw new NotFoundException('知识点双模课不存在');

    if (dto.script !== undefined) {
      this.assertValidScriptShape(dto.script);
    }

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

    const updated = await this.prisma.client.kpLesson.update({
      where: { id: existing.id },
      data: {
        status: 'published',
        publishedAt: new Date(),
        defaultSkin: nextSkin,
        title: nextTitle.slice(0, 128),
        script: nextScript as unknown as object,
      },
    });
    return this.toKpLessonDto(updated);
  }

  // ==================== 教师端：题目双模讲解剧本 ====================

  /** GET /lecture/questions/:questionId */
  async getQuestionExplainer(questionId: number): Promise<{ explainer: QuestionExplainerDto | null }> {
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
    const q = await this.prisma.client.question.findFirst({
      where: { id: BigInt(questionId), deletedAt: null },
      include: {
        options: { orderBy: { label: 'asc' } },
        tags: { include: { node: { select: { id: true, code: true, name: true } } } },
      },
    });
    if (!q) throw new NotFoundException('题目不存在');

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

    const latest = await this.prisma.client.questionExplainer.findFirst({
      where: { questionId: q.id },
      orderBy: { version: 'desc' },
    });

    const saved =
      latest && latest.status === 'draft'
        ? await this.prisma.client.questionExplainer.update({
            where: { id: latest.id },
            data: {
              script: script as unknown as object,
              createdBy: BigInt(user.uid),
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
  }

  /** PUT /lecture/question-explainers/:id/publish */
  async publishQuestionExplainer(
    _user: JwtUser,
    id: number,
    dto: PublishQuestionExplainerDto = {},
  ): Promise<QuestionExplainerDto> {
    const existing = await this.prisma.client.questionExplainer.findFirst({
      where: { id: BigInt(id) },
    });
    if (!existing) throw new NotFoundException('讲题剧本不存在');

    if (dto.script !== undefined) {
      this.assertValidScriptShape(dto.script);
    }

    const baseScript = (dto.script ?? existing.script) as unknown as UnifiedLessonScriptDto;
    const nextScript: UnifiedLessonScriptDto = {
      ...baseScript,
      version: 1,
      kind: 'question_explainer',
      questionId: num(existing.questionId),
    };

    const updated = await this.prisma.client.questionExplainer.update({
      where: { id: existing.id },
      data: {
        status: 'published',
        publishedAt: new Date(),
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
  ): Promise<{ subjects: string[]; items: StudentKpCatalogItemDto[] }> {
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
      return { subjects, items: [] };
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

    // 按图谱分组识别 3 级节点（若该图谱无 level=3 则回落为叶子节点，兼容简化测试图谱）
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
        nodes.map((n) => n.parentCode).filter((c): c is string => typeof c === 'string' && c.length > 0),
      );
      const leaves = nodes.filter((n) => !parentCodes.has(n.code));
      leafNodes.push(...(leaves.length > 0 ? leaves : nodes));
    }

    const keyword = q.keyword?.trim().toLowerCase();
    const matched = keyword
      ? leafNodes.filter((n) =>
          [n.name, n.chapter ?? '', n.section ?? '', n.code, n.summary ?? ''].some((s) =>
            s.toLowerCase().includes(keyword),
          ),
        )
      : leafNodes;

    const publishedLessons = await this.prisma.client.kpLesson.findMany({
      where: { status: 'published' },
      select: { kpNodeId: true },
      distinct: ['kpNodeId'],
    });
    const publishedSet = new Set(publishedLessons.map((l) => String(l.kpNodeId)));

    // 优先展示已有已发布双模课的节点，单次最多返回 200 条
    const sorted = [...matched].sort((a, b) => {
      const pa = publishedSet.has(String(a.id)) ? 0 : 1;
      const pb = publishedSet.has(String(b.id)) ? 0 : 1;
      return pa - pb || Number(a.id - b.id);
    });
    const picked = sorted.slice(0, 200);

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

    return { subjects, items };
  }

  /** GET /student/kp/:nodeId/hub */
  async studentKpHub(
    user: JwtUser,
    nodeId: number,
    q: StudentKpHubQueryDto = {},
  ): Promise<StudentKpHubDto> {
    const node = await this.prisma.client.kpNode.findFirst({
      where: { id: BigInt(nodeId) },
      include: { graph: { select: { subject: true } } },
    });
    if (!node) throw new NotFoundException('知识点节点不存在');

    const allowDraft = user.role === 'teacher' && q.preview === true;
    const lessonRow = await this.prisma.client.kpLesson.findFirst({
      where: {
        kpNodeId: node.id,
        ...(allowDraft ? {} : { status: 'published' }),
      },
      orderBy: { version: 'desc' },
    });

    const [prereqEdges, nextEdges, exampleRows] = await Promise.all([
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
        },
        orderBy: { id: 'desc' },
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
    if (user.role === 'student') {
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

    const examples: AttemptQuestionView[] = exampleRows.map((row, idx) => ({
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
    }));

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
      mastery: user.role === 'student' ? (masteryMap.get(String(node.id)) ?? null) : null,
    };
  }

  /** GET /student/questions/:questionId/explainer */
  async studentQuestionExplainer(
    user: JwtUser,
    questionId: number,
  ): Promise<{ explainer: QuestionExplainerDto | null }> {
    const q = await this.prisma.client.question.findFirst({
      where: { id: BigInt(questionId), deletedAt: null },
      select: { id: true },
    });
    if (!q) throw new NotFoundException('题目不存在');

    if (user.role === 'student') {
      const sid = BigInt(user.uid);
      const [wrongEntry, submittedAttempt] = await Promise.all([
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
      ]);
      if (!wrongEntry && !submittedAttempt) {
        throw new ForbiddenException('请先提交作业后再查看题目讲解');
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

  private assertValidScriptShape(script: UnifiedLessonScriptDto): void {
    if (!script || typeof script !== 'object' || !Array.isArray(script.slides) || !script.slides.length) {
      throw new BadRequestException('script.slides 必须为非空数组');
    }
    for (const s of script.slides) {
      if (!s || typeof s !== 'object' || !Array.isArray(s.blocks) || !Array.isArray(s.beats) || !s.beats.length) {
        throw new BadRequestException('每页幻灯片必须包含有效的 blocks 与非空 beats');
      }
    }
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
