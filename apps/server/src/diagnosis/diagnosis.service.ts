import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  AnswerResponse,
  DiagnosisNextStateDto,
  DiagnosisPathItemDto,
  DiagnosisQuestionView,
  DiagnosisReportDto,
  DiagnosisRootGapDto,
  DiagnosisSessionSummaryDto,
  DiagnosisStatus,
  DiagnosisStepRecordDto,
  QuestionAnswer,
  QuestionFigure,
  QuestionOptionDto,
  QuestionType,
} from '@jingyun/contracts';
import { iso, num } from '../admin/helpers';
import { normalizeBlank } from '../attempt/attempt.service';
import type { JwtUser } from '../auth/auth.service';
import { questionNeedsReview } from '../grading/formula-blank.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDiagnosisSessionDto, SubmitDiagnosisAnswerDto } from './diagnosis.dto';
import {
  buildGraphTopology,
  buildNodeStates,
  buildRecommendedPath,
  buildRootGaps,
  computeEstimatedMasteryAvg,
  type GraphCatEdgeInput,
  type GraphCatNodeInput,
  initPosterior,
  type PosteriorMap,
  selectNextProbe,
  shouldStopDiagnosis,
  updatePosterior,
} from './graph-cat.engine';

interface StoredScopeConfig {
  subject: string;
  grade: string | null;
  chapter: string | null;
  maxQuestions: number;
  candidateNodeCount: number;
  candidateNodeIds: number[];
  nodeQuestionMap: Record<string, number[]>;
  edges: GraphCatEdgeInput[];
  pendingQuestionId: number | null;
  pendingKpNodeId: number | null;
}

@Injectable()
export class DiagnosisService {
  constructor(private readonly prisma: PrismaService) {}

  /** POST /student/diagnosis/sessions */
  async createSession(
    user: JwtUser,
    dto: CreateDiagnosisSessionDto,
  ): Promise<DiagnosisNextStateDto> {
    const subject = dto.subject.trim();
    const grade = dto.grade?.trim() || null;
    const chapter = dto.chapter?.trim() || null;
    const maxQuestions = dto.maxQuestions ?? 12;

    // 1. 选择目标学科课程图谱：优先 code.includes('kb53')，无则回退任意 curriculum_knowledge 图谱
    const allGraphs = await this.prisma.client.kpGraph.findMany({
      where: { graphType: 'curriculum_knowledge', subject },
      orderBy: { id: 'asc' },
      select: { id: true, code: true },
    });
    const kb53Graphs = allGraphs.filter((g) => g.code.includes('kb53'));
    const targetGraphs = kb53Graphs.length > 0 ? kb53Graphs : allGraphs;
    if (!targetGraphs.length) {
      throw new BadRequestException('所选学科或章节暂无可用于自适应诊断的客观母题');
    }

    const targetGraphIds = targetGraphs.map((g) => g.id);
    const allNodes = await this.prisma.client.kpNode.findMany({
      where: { graphId: { in: targetGraphIds } },
      orderBy: { id: 'asc' },
      select: { id: true, graphId: true, code: true, name: true, grade: true, chapter: true },
    });
    if (!allNodes.length) {
      throw new BadRequestException('所选学科或章节暂无可用于自适应诊断的客观母题');
    }

    const filteredNodes = allNodes.filter((n) => {
      if (grade && n.grade !== grade) return false;
      if (chapter && !(n.chapter ?? '').includes(chapter)) return false;
      return true;
    });
    if (!filteredNodes.length) {
      throw new BadRequestException('所选学科或章节暂无可用于自适应诊断的客观母题');
    }

    const allNodeIds = allNodes.map((n) => n.id);
    const rawQuestions = await this.prisma.client.question.findMany({
      where: {
        deletedAt: null,
        status: 'published',
        type: { in: ['single', 'multi', 'blank'] },
        tags: { some: { nodeId: { in: allNodeIds } } },
      },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        type: true,
        answer: true,
        tags: { where: { nodeId: { in: allNodeIds } }, select: { nodeId: true } },
      },
    });

    const nodeQuestionMapAll = new Map<number, number[]>();
    for (const q of rawQuestions) {
      if (questionNeedsReview(q.type, q.answer)) continue;
      const qid = num(q.id);
      for (const tag of q.tags) {
        const nid = num(tag.nodeId);
        const list = nodeQuestionMapAll.get(nid) ?? [];
        if (!list.includes(qid)) list.push(qid);
        nodeQuestionMapAll.set(nid, list);
      }
    }

    const seedNodes = filteredNodes.filter(
      (n) => (nodeQuestionMapAll.get(num(n.id))?.length ?? 0) > 0,
    );
    if (!seedNodes.length) {
      throw new BadRequestException('所选学科或章节暂无可用于自适应诊断的客观母题');
    }

    // 2. 同图谱内的 prerequisite 上下游关联扩展
    const nodeGraphMap = new Map(allNodes.map((n) => [num(n.id), num(n.graphId)]));
    const rawEdges = await this.prisma.client.kpEdge.findMany({
      where: {
        graphId: { in: targetGraphIds },
        relation: 'prerequisite',
        fromNodeId: { in: allNodeIds },
        toNodeId: { in: allNodeIds },
      },
      orderBy: { id: 'asc' },
      select: { graphId: true, fromNodeId: true, toNodeId: true },
    });

    const sameGraphEdges: GraphCatEdgeInput[] = [];
    const undirectedAdj = new Map<number, number[]>();
    for (const e of rawEdges) {
      const gid = num(e.graphId);
      const fromId = num(e.fromNodeId);
      const toId = num(e.toNodeId);
      if (nodeGraphMap.get(fromId) !== gid || nodeGraphMap.get(toId) !== gid) continue;
      sameGraphEdges.push({ fromNodeId: fromId, toNodeId: toId });
      const l1 = undirectedAdj.get(fromId) ?? [];
      l1.push(toId);
      undirectedAdj.set(fromId, l1);
      const l2 = undirectedAdj.get(toId) ?? [];
      l2.push(fromId);
      undirectedAdj.set(toId, l2);
    }

    const candidateSet = new Set<number>(seedNodes.map((n) => num(n.id)));
    const bfsQueue = [...candidateSet];
    let head = 0;
    while (head < bfsQueue.length) {
      const cur = bfsQueue[head++];
      for (const nxt of undirectedAdj.get(cur) ?? []) {
        if (candidateSet.has(nxt)) continue;
        candidateSet.add(nxt);
        bfsQueue.push(nxt);
      }
    }

    const candidateNodes = allNodes.filter((n) => candidateSet.has(num(n.id)));
    const candidateNodeIds = candidateNodes.map((n) => num(n.id));
    const candidateEdges = sameGraphEdges.filter(
      (e) => candidateSet.has(e.fromNodeId) && candidateSet.has(e.toNodeId),
    );

    const nodeQuestionRecord: Record<string, number[]> = {};
    let totalQuestions = 0;
    for (const nid of candidateNodeIds) {
      const qids = nodeQuestionMapAll.get(nid) ?? [];
      nodeQuestionRecord[String(nid)] = qids;
      totalQuestions += qids.length;
    }
    if (totalQuestions === 0) {
      throw new BadRequestException('所选学科或章节暂无可用于自适应诊断的客观母题');
    }

    // 3. 融合学生历史 MasterySnapshot 初始化先验后验概率
    const masteryRows = await this.prisma.client.masterySnapshot.findMany({
      where: {
        studentId: BigInt(user.uid),
        nodeId: { in: candidateNodeIds.map((id) => BigInt(id)) },
      },
      select: { nodeId: true, mastery: true },
    });
    const masteryMap = new Map(masteryRows.map((m) => [num(m.nodeId), m.mastery]));

    const engineNodes: GraphCatNodeInput[] = candidateNodes.map((n) => {
      const nid = num(n.id);
      return {
        nodeId: nid,
        code: n.code,
        name: n.name,
        chapter: n.chapter,
        questionIds: nodeQuestionRecord[String(nid)] ?? [],
        priorMastery: masteryMap.get(nid) ?? null,
      };
    });

    const topology = buildGraphTopology(candidateNodeIds, candidateEdges);
    const posterior = initPosterior(engineNodes);
    const askedQuestionIds = new Set<number>();
    const testedNodeIds = new Set<number>();

    const firstProbe = selectNextProbe({
      nodes: engineNodes,
      edges: candidateEdges,
      posterior,
      askedQuestionIds,
      testedNodeIds,
      topology,
    });
    if (!firstProbe) {
      throw new BadRequestException('所选学科或章节暂无可用于自适应诊断的客观母题');
    }

    const nodeStates = buildNodeStates({
      nodes: engineNodes,
      edges: candidateEdges,
      posterior,
      testedNodeIds,
      topology,
    });
    const rootGaps = buildRootGaps({ nodeStates, edges: candidateEdges, topology });
    const publishedLessonNodeIds = await this.getPublishedLessonNodeIds(
      nodeStates.filter((n) => n.prob < 65).map((n) => n.nodeId),
    );
    const recommendedPath = buildRecommendedPath({
      nodeStates,
      edges: candidateEdges,
      publishedLessonNodeIds,
      topology,
    });

    const scopeConfig: StoredScopeConfig = {
      subject,
      grade,
      chapter,
      maxQuestions,
      candidateNodeCount: candidateNodes.length,
      candidateNodeIds,
      nodeQuestionMap: nodeQuestionRecord,
      edges: candidateEdges,
      pendingQuestionId: firstProbe.questionId,
      pendingKpNodeId: firstProbe.nodeId,
    };

    const created = await this.prisma.client.diagnosisSession.create({
      data: {
        studentId: BigInt(user.uid),
        subject,
        scopeConfig: scopeConfig as unknown as object,
        status: 'in_progress',
        maxQuestions,
        history: [] as unknown as object,
        posterior: posterior as unknown as object,
        rootGaps: rootGaps as unknown as object,
        recommendedPath: recommendedPath as unknown as object,
      } as never,
    });

    const probeNode = engineNodes.find((n) => n.nodeId === firstProbe.nodeId)!;
    const currentQuestion = await this.loadQuestionView(firstProbe.questionId, probeNode, 1);

    return {
      sessionId: num(created.id),
      status: 'in_progress',
      subject,
      answeredCount: 0,
      maxQuestions,
      estimatedMasteryAvg: computeEstimatedMasteryAvg(nodeStates),
      currentQuestion,
      lastFeedback: null,
    };
  }

  /** GET /student/diagnosis/sessions */
  async listForStudent(user: JwtUser): Promise<DiagnosisSessionSummaryDto[]> {
    const rows = await this.prisma.client.diagnosisSession.findMany({
      where: { studentId: BigInt(user.uid) },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take: 20,
    });
    return rows.map((r) => this.toSummaryDto(r));
  }

  /** GET /student/diagnosis/sessions/:id/state */
  async getState(user: JwtUser, id: number): Promise<DiagnosisNextStateDto> {
    const session = await this.mustOwnSession(user, id);
    const scope = this.parseScope(session.scopeConfig);
    const history = this.parseHistory(session.history);
    const posterior = this.parsePosterior(session.posterior);

    const engineNodes = await this.loadEngineNodes(scope);
    const testedNodeIds = new Set(history.map((h) => h.kpNodeId));
    const topology = buildGraphTopology(scope.candidateNodeIds, scope.edges);
    const nodeStates = buildNodeStates({
      nodes: engineNodes,
      edges: scope.edges,
      posterior,
      testedNodeIds,
      topology,
    });

    let currentQuestion: DiagnosisQuestionView | null = null;
    if (
      session.status === 'in_progress' &&
      scope.pendingQuestionId != null &&
      scope.pendingKpNodeId != null
    ) {
      const node = engineNodes.find((n) => n.nodeId === scope.pendingKpNodeId);
      if (node) {
        currentQuestion = await this.loadQuestionView(
          scope.pendingQuestionId,
          node,
          history.length + 1,
        );
      }
    }

    return {
      sessionId: num(session.id),
      status: session.status as DiagnosisStatus,
      subject: session.subject,
      answeredCount: history.length,
      maxQuestions: session.maxQuestions,
      estimatedMasteryAvg: computeEstimatedMasteryAvg(nodeStates),
      currentQuestion,
      lastFeedback: null,
    };
  }

  /** POST /student/diagnosis/sessions/:id/answer */
  async submitAnswer(
    user: JwtUser,
    id: number,
    dto: SubmitDiagnosisAnswerDto,
  ): Promise<DiagnosisNextStateDto> {
    const session = await this.mustOwnSession(user, id);
    if (session.status === 'completed') {
      throw new BadRequestException('该诊断会话已结束');
    }

    const scope = this.parseScope(session.scopeConfig);
    const history = this.parseHistory(session.history);
    const posterior = this.parsePosterior(session.posterior);

    if (scope.pendingQuestionId == null || scope.pendingKpNodeId == null) {
      throw new BadRequestException('当前会话无待作答题目');
    }
    if (dto.questionId !== scope.pendingQuestionId) {
      throw new BadRequestException('提交的题目与当前诊断题不匹配');
    }
    if (history.some((h) => h.questionId === dto.questionId)) {
      throw new BadRequestException('该题目已作答');
    }

    const question = await this.prisma.client.question.findFirst({
      where: { id: BigInt(dto.questionId), deletedAt: null },
      select: { id: true, type: true, answer: true, analysisLatex: true },
    });
    if (!question || questionNeedsReview(question.type, question.answer)) {
      throw new BadRequestException('题目不可用于客观诊断');
    }

    const normalizedResp = this.validateObjectiveResponse(question.type, dto.response);
    const isCorrect = this.judgeObjective(question.type, question.answer, normalizedResp);

    const engineNodes = await this.loadEngineNodes(scope);
    const answeredNode = engineNodes.find((n) => n.nodeId === scope.pendingKpNodeId);
    if (!answeredNode) {
      throw new BadRequestException('当前诊断知识点不在候选范围内');
    }

    const nextHistory: DiagnosisStepRecordDto[] = [
      ...history,
      {
        step: history.length + 1,
        questionId: dto.questionId,
        kpNodeId: answeredNode.nodeId,
        kpCode: answeredNode.code,
        kpName: answeredNode.name,
        isCorrect,
        timeSpentSec: dto.timeSpentSec ?? null,
      },
    ];

    const topology = buildGraphTopology(scope.candidateNodeIds, scope.edges);
    const nextPosterior = updatePosterior({
      nodeId: answeredNode.nodeId,
      isCorrect,
      posterior,
      nodeIds: scope.candidateNodeIds,
      edges: scope.edges,
      topology,
    });

    const askedQuestionIds = new Set(nextHistory.map((h) => h.questionId));
    const testedNodeIds = new Set(nextHistory.map((h) => h.kpNodeId));

    const stopNow = shouldStopDiagnosis({
      answeredCount: nextHistory.length,
      maxQuestions: session.maxQuestions,
      nodes: engineNodes,
      posterior: nextPosterior,
      askedQuestionIds,
    });

    const nextProbe = stopNow
      ? null
      : selectNextProbe({
          nodes: engineNodes,
          edges: scope.edges,
          posterior: nextPosterior,
          askedQuestionIds,
          testedNodeIds,
          topology,
        });

    const nextStatus: DiagnosisStatus = !nextProbe ? 'completed' : 'in_progress';
    const completedAt = nextStatus === 'completed' ? new Date() : null;

    const nodeStates = buildNodeStates({
      nodes: engineNodes,
      edges: scope.edges,
      posterior: nextPosterior,
      testedNodeIds,
      topology,
    });
    const rootGaps = buildRootGaps({ nodeStates, edges: scope.edges, topology });
    const publishedLessonNodeIds = await this.getPublishedLessonNodeIds(
      nodeStates.filter((n) => n.prob < 65).map((n) => n.nodeId),
    );
    const recommendedPath = buildRecommendedPath({
      nodeStates,
      edges: scope.edges,
      publishedLessonNodeIds,
      topology,
    });

    const nextScope: StoredScopeConfig = {
      ...scope,
      pendingQuestionId: nextProbe ? nextProbe.questionId : null,
      pendingKpNodeId: nextProbe ? nextProbe.nodeId : null,
    };

    // 条件 CAS 更新防止并发重复作答写乱历史
    const updated = await this.prisma.client.diagnosisSession.updateMany({
      where: {
        id: session.id,
        studentId: BigInt(user.uid),
        status: 'in_progress',
      },
      data: {
        status: nextStatus,
        completedAt,
        history: nextHistory as unknown as object,
        posterior: nextPosterior as unknown as object,
        rootGaps: rootGaps as unknown as object,
        recommendedPath: recommendedPath as unknown as object,
        scopeConfig: nextScope as unknown as object,
      },
    });
    if (updated.count === 0) {
      throw new BadRequestException('该诊断会话已结束');
    }

    let currentQuestion: DiagnosisQuestionView | null = null;
    if (nextProbe) {
      const nextNode = engineNodes.find((n) => n.nodeId === nextProbe.nodeId)!;
      currentQuestion = await this.loadQuestionView(
        nextProbe.questionId,
        nextNode,
        nextHistory.length + 1,
      );
    }

    return {
      sessionId: num(session.id),
      status: nextStatus,
      subject: session.subject,
      answeredCount: nextHistory.length,
      maxQuestions: session.maxQuestions,
      estimatedMasteryAvg: computeEstimatedMasteryAvg(nodeStates),
      currentQuestion,
      lastFeedback: {
        questionId: dto.questionId,
        isCorrect,
        correctAnswer: (question.answer ?? {}) as QuestionAnswer,
        analysisLatex: question.analysisLatex,
      },
    };
  }

  /** GET /student/diagnosis/sessions/:id/report */
  async getReport(user: JwtUser, id: number): Promise<DiagnosisReportDto> {
    const session = await this.prisma.client.diagnosisSession.findFirst({
      where: {
        id: BigInt(id),
        ...(user.role === 'student' ? { studentId: BigInt(user.uid) } : {}),
      },
      include: { student: { select: { name: true } } },
    });
    if (!session) {
      throw new NotFoundException('诊断会话不存在');
    }

    const scope = this.parseScope(session.scopeConfig);
    const history = this.parseHistory(session.history);
    const posterior = this.parsePosterior(session.posterior);

    const engineNodes = await this.loadEngineNodes(scope);
    const testedNodeIds = new Set(history.map((h) => h.kpNodeId));
    const topology = buildGraphTopology(scope.candidateNodeIds, scope.edges);
    const nodeStates = buildNodeStates({
      nodes: engineNodes,
      edges: scope.edges,
      posterior,
      testedNodeIds,
      topology,
    });
    const rootGaps = buildRootGaps({ nodeStates, edges: scope.edges, topology });
    const publishedLessonNodeIds = await this.getPublishedLessonNodeIds(
      nodeStates.filter((n) => n.prob < 65).map((n) => n.nodeId),
    );
    const recommendedPath = buildRecommendedPath({
      nodeStates,
      edges: scope.edges,
      publishedLessonNodeIds,
      topology,
    });

    const totalDurationSec = history.reduce((sum, h) => sum + (h.timeSpentSec ?? 0), 0);
    const correctCount = history.filter((h) => h.isCorrect).length;

    return {
      sessionId: num(session.id),
      studentId: num(session.studentId),
      studentName: session.student.name,
      subject: session.subject,
      status: session.status as DiagnosisStatus,
      scope: {
        subject: scope.subject,
        grade: scope.grade,
        chapter: scope.chapter,
        maxQuestions: session.maxQuestions,
        candidateNodeCount: scope.candidateNodeCount,
      },
      answeredCount: history.length,
      correctCount,
      totalDurationSec,
      overallScore: computeEstimatedMasteryAvg(nodeStates),
      startedAt: iso(session.startedAt),
      completedAt: iso(session.completedAt),
      nodes: nodeStates,
      rootGaps,
      recommendedPath,
      history,
    };
  }

  /** GET /diagnosis/students/:studentId/sessions */
  async listForStudentByTeacher(studentId: number): Promise<DiagnosisSessionSummaryDto[]> {
    const student = await this.prisma.client.user.findFirst({
      where: { id: BigInt(studentId), role: 'student', deletedAt: null },
      select: { id: true },
    });
    if (!student) {
      throw new NotFoundException('学生不存在');
    }

    const rows = await this.prisma.client.diagnosisSession.findMany({
      where: { studentId: student.id },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take: 20,
    });
    return rows.map((r) => this.toSummaryDto(r));
  }

  // ==================== 内部工具 ====================

  private async mustOwnSession(user: JwtUser, id: number) {
    const row = await this.prisma.client.diagnosisSession.findFirst({
      where: { id: BigInt(id), studentId: BigInt(user.uid) },
    });
    if (!row) {
      throw new NotFoundException('诊断会话不存在');
    }
    return row;
  }

  private toSummaryDto(row: {
    id: bigint;
    studentId: bigint;
    subject: string;
    status: string;
    maxQuestions: number;
    history: unknown;
    rootGaps: unknown;
    startedAt: Date;
    completedAt: Date | null;
  }): DiagnosisSessionSummaryDto {
    const history = this.parseHistory(row.history);
    const rootGaps = Array.isArray(row.rootGaps) ? (row.rootGaps as DiagnosisRootGapDto[]) : [];
    return {
      id: num(row.id),
      studentId: num(row.studentId),
      subject: row.subject,
      status: row.status as DiagnosisStatus,
      answeredCount: history.length,
      correctCount: history.filter((h) => h.isCorrect).length,
      maxQuestions: row.maxQuestions,
      rootGapCount: rootGaps.length,
      startedAt: iso(row.startedAt),
      completedAt: iso(row.completedAt),
    };
  }

  private parseScope(raw: unknown): StoredScopeConfig {
    const s = (raw ?? {}) as Partial<StoredScopeConfig>;
    return {
      subject: s.subject ?? '',
      grade: s.grade ?? null,
      chapter: s.chapter ?? null,
      maxQuestions: s.maxQuestions ?? 12,
      candidateNodeCount: s.candidateNodeCount ?? (s.candidateNodeIds?.length ?? 0),
      candidateNodeIds: Array.isArray(s.candidateNodeIds) ? s.candidateNodeIds : [],
      nodeQuestionMap: s.nodeQuestionMap ?? {},
      edges: Array.isArray(s.edges) ? s.edges : [],
      pendingQuestionId: s.pendingQuestionId ?? null,
      pendingKpNodeId: s.pendingKpNodeId ?? null,
    };
  }

  private parseHistory(raw: unknown): DiagnosisStepRecordDto[] {
    return Array.isArray(raw) ? (raw as DiagnosisStepRecordDto[]) : [];
  }

  private parsePosterior(raw: unknown): PosteriorMap {
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as PosteriorMap) : {};
  }

  private async loadEngineNodes(scope: StoredScopeConfig): Promise<GraphCatNodeInput[]> {
    if (!scope.candidateNodeIds.length) return [];
    const rows = await this.prisma.client.kpNode.findMany({
      where: { id: { in: scope.candidateNodeIds.map((id) => BigInt(id)) } },
      orderBy: { id: 'asc' },
      select: { id: true, code: true, name: true, chapter: true },
    });
    return rows.map((n) => {
      const nid = num(n.id);
      return {
        nodeId: nid,
        code: n.code,
        name: n.name,
        chapter: n.chapter,
        questionIds: scope.nodeQuestionMap[String(nid)] ?? [],
      };
    });
  }

  private async getPublishedLessonNodeIds(nodeIds: number[]): Promise<Set<number>> {
    if (!nodeIds.length) return new Set();
    const rows = await this.prisma.client.kpLesson.findMany({
      where: {
        kpNodeId: { in: nodeIds.map((id) => BigInt(id)) },
        status: 'published',
      },
      select: { kpNodeId: true },
      distinct: ['kpNodeId'],
    });
    return new Set(rows.map((r) => num(r.kpNodeId)));
  }

  private async loadQuestionView(
    questionId: number,
    node: { nodeId: number; code: string; name: string },
    seq: number,
  ): Promise<DiagnosisQuestionView> {
    const q = await this.prisma.client.question.findFirst({
      where: { id: BigInt(questionId), deletedAt: null },
      select: {
        id: true,
        type: true,
        stemLatex: true,
        figures: true,
        options: {
          orderBy: { label: 'asc' },
          select: { label: true, contentLatex: true },
        },
      },
    });
    if (!q) {
      throw new NotFoundException('诊断题目不存在');
    }
    return {
      seq,
      questionId: num(q.id),
      score: 5,
      type: q.type,
      stemLatex: q.stemLatex,
      figures: (q.figures ?? []) as unknown as QuestionFigure[],
      options: q.options.map(
        (o): QuestionOptionDto => ({ label: o.label, contentLatex: o.contentLatex }),
      ),
      correctAnswer: null,
      analysisLatex: null,
      kpNodeId: node.nodeId,
      kpCode: node.code,
      kpName: node.name,
    };
  }

  private validateObjectiveResponse(
    type: QuestionType,
    resp: Record<string, unknown>,
  ): AnswerResponse {
    const fail = (msg: string): never => {
      throw new BadRequestException(msg);
    };
    switch (type) {
      case 'single':
        if (typeof resp.choice !== 'string' || !resp.choice) {
          fail('single 题 response 需为 {choice}');
        }
        return { choice: resp.choice as string };
      case 'multi':
        if (
          !Array.isArray(resp.choices) ||
          !resp.choices.length ||
          resp.choices.some((c) => typeof c !== 'string')
        ) {
          fail('multi 题 response 需为 {choices[]}');
        }
        return { choices: resp.choices as string[] };
      case 'blank':
        if (
          !Array.isArray(resp.texts) ||
          !resp.texts.length ||
          resp.texts.some((t) => typeof t !== 'string')
        ) {
          fail('blank 题 response 需为 {texts[]}');
        }
        return { texts: resp.texts as string[] };
      default:
        return fail('自适应诊断仅支持 single | multi | blank 客观题');
    }
  }

  private judgeObjective(
    type: QuestionType,
    rawAnswer: unknown,
    response: AnswerResponse,
  ): boolean {
    const answer = rawAnswer as {
      choice?: string;
      choices?: string[];
      texts?: string[];
    } | null;

    if (type === 'single') {
      return (response as { choice: string }).choice === answer?.choice;
    }
    if (type === 'multi') {
      const mine = [...(response as { choices: string[] }).choices].sort().join(',');
      const std = [...(answer?.choices ?? [])].sort().join(',');
      return std !== '' && mine === std;
    }
    const mine = (response as { texts: string[] }).texts;
    const std = answer?.texts ?? [];
    return (
      std.length > 0 &&
      mine.length === std.length &&
      mine.every((t, i) => normalizeBlank(t) === normalizeBlank(std[i]))
    );
  }
}
