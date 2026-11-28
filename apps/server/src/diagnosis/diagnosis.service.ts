import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AnswerResponse,
  DiagnosisNextStateDto,
  DiagnosisQuestionView,
  DiagnosisReportDto,
  DiagnosisRootGapDto,
  DiagnosisSessionSummaryDto,
  DiagnosisStatus,
  DiagnosisStepRecordDto,
  QuestionOptionDto,
  QuestionType,
} from '@jingyun/contracts';
import { iso, num } from '../common/helpers';
import { normalizeBlank } from '../attempt/attempt.service';
import type { JwtUser } from '../auth/auth.service';
import { FEATURE_GRAPH_DIAGNOSIS } from '../features/feature-catalog';
import { FeatureGateService } from '../features/feature-gate.service';
import { questionNeedsReview } from '../grading/formula-blank.util';
import {
  getDiagnosisExcludedQuestionIds,
  stripAnalysisFigures,
} from '../lecture/in-flight-homework.util';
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
  guessRateForQuestionType,
  initPosterior,
  type PosteriorMap,
  prunePrerequisiteSubgraph,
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
  seedNodeIds?: number[];
  hopDistMap?: Record<string, number>;
  priorMasteryMap?: Record<string, number>;
  initialPosterior?: PosteriorMap;
  nodeQuestionMap: Record<string, number[]>;
  edges: GraphCatEdgeInput[];
  pendingQuestionId: number | null;
  pendingKpNodeId: number | null;
}

const MAX_SESSIONS_PER_MINUTE = 5;

function normalizeChapterQuery(s: string): string {
  return s.replace(/[、，,·\s\-—:：()（）]/g, '').toLowerCase();
}

@Injectable()
export class DiagnosisService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly featureGate: FeatureGateService,
  ) {}

  /** POST /student/diagnosis/sessions */
  async createSession(
    user: JwtUser,
    dto: CreateDiagnosisSessionDto,
  ): Promise<DiagnosisNextStateDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_GRAPH_DIAGNOSIS);

    const subject = dto.subject.trim();
    const grade = dto.grade?.trim() || null;
    const chapter = dto.chapter?.trim() || null;
    const maxQuestions = dto.maxQuestions ?? 12;
    const studentBid = BigInt(user.uid);

    // 0. 限制每生同学科同时最多 1 个 in_progress 会话：同范围断点续测，异范围清理旧会话(0 题未答直接删除，已作答归档 completed)
    const activeSessions = await this.prisma.client.diagnosisSession.findMany({
      where: { studentId: studentBid, subject, status: 'in_progress' },
      orderBy: { id: 'desc' },
    });
    if (activeSessions.length > 0) {
      const latestActive = activeSessions[0];
      const latestScope = this.parseScope(latestActive.scopeConfig);
      if ((latestScope.grade ?? null) === grade && (latestScope.chapter ?? null) === chapter) {
        if (activeSessions.length > 1) {
          const extras = activeSessions.slice(1);
          const emptyExtraIds = extras
            .filter((s) => this.parseHistory(s.history).length === 0)
            .map((s) => s.id);
          const answeredExtraIds = extras
            .filter((s) => this.parseHistory(s.history).length > 0)
            .map((s) => s.id);
          if (emptyExtraIds.length > 0) {
            await this.prisma.client.diagnosisSession.deleteMany({
              where: { studentId: studentBid, status: 'in_progress', id: { in: emptyExtraIds } },
            });
          }
          if (answeredExtraIds.length > 0) {
            await this.prisma.client.diagnosisSession.updateMany({
              where: { studentId: studentBid, status: 'in_progress', id: { in: answeredExtraIds } },
              data: { status: 'completed', completedAt: new Date() },
            });
          }
        }
        return this.getState(user, num(latestActive.id));
      }

      const emptyIds = activeSessions
        .filter((s) => this.parseHistory(s.history).length === 0)
        .map((s) => s.id);
      const answeredIds = activeSessions
        .filter((s) => this.parseHistory(s.history).length > 0)
        .map((s) => s.id);
      if (emptyIds.length > 0) {
        await this.prisma.client.diagnosisSession.deleteMany({
          where: { studentId: studentBid, subject, status: 'in_progress', id: { in: emptyIds } },
        });
      }
      if (answeredIds.length > 0) {
        await this.prisma.client.diagnosisSession.updateMany({
          where: { studentId: studentBid, subject, status: 'in_progress', id: { in: answeredIds } },
          data: { status: 'completed', completedAt: new Date() },
        });
      }
    }

    // 频控：每生每分钟最多新建 5 次诊断会话，防恶意遍历刷题库
    const recentCount = await this.prisma.client.diagnosisSession.count({
      where: {
        studentId: studentBid,
        startedAt: { gte: new Date(Date.now() - 60_000) },
      },
    });
    if (recentCount >= MAX_SESSIONS_PER_MINUTE) {
      throw new HttpException('发起诊断过于频繁，请 1 分钟后再试', HttpStatus.TOO_MANY_REQUESTS);
    }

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
    const rawNodes = await this.prisma.client.kpNode.findMany({
      where: { graphId: { in: targetGraphIds } },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        graphId: true,
        code: true,
        name: true,
        category: true,
        grade: true,
        chapter: true,
      },
    });
    if (!rawNodes.length) {
      throw new BadRequestException('所选学科或章节暂无可用于自适应诊断的客观母题');
    }

    // 在《53》三维清单图谱中，先修 DAG 全部构建在 category='kp' 知识点上（F/E 方法考法例题已主挂到对应 K 节点）；
    // 若为兼容旧扁平测试图谱（无 category='kp' 标记），则保留全部节点。
    const hasKpCategory = rawNodes.some((n) => n.category === 'kp');
    const eligibleNodes = hasKpCategory
      ? rawNodes.filter((n) => n.category === 'kp')
      : rawNodes;

    const normChapter = chapter ? normalizeChapterQuery(chapter) : '';
    const filteredNodes = eligibleNodes.filter((n) => {
      if (grade && n.grade !== grade) return false;
      if (chapter) {
        const nodeCh = n.chapter ?? '';
        if (!nodeCh.includes(chapter) && !normalizeChapterQuery(nodeCh).includes(normChapter)) {
          return false;
        }
      }
      return true;
    });
    if (!filteredNodes.length) {
      throw new BadRequestException('所选学科或章节暂无可用于自适应诊断的客观母题');
    }

    const eligibleNodeIds = eligibleNodes.map((n) => n.id);
    const [inFlightIds, rawQuestions] = await Promise.all([
      getDiagnosisExcludedQuestionIds(this.prisma, user.uid),
      this.prisma.client.question.findMany({
        where: {
          deletedAt: null,
          status: 'published',
          type: { in: ['single', 'multi', 'blank'] },
          tags: { some: { nodeId: { in: eligibleNodeIds } } },
        },
        orderBy: { id: 'asc' },
        select: {
          id: true,
          type: true,
          answer: true,
          tags: { where: { nodeId: { in: eligibleNodeIds } }, select: { nodeId: true } },
        },
      }),
    ]);

    const nodeQuestionMapAll = new Map<number, number[]>();
    for (const q of rawQuestions) {
      const qid = num(q.id);
      if (inFlightIds.has(qid)) continue; // S-2: 排除在途未结作业题
      if (questionNeedsReview(q.type, q.answer)) continue; // D-5: 排除需复核填空题
      for (const tag of q.tags) {
        const nid = num(tag.nodeId);
        const list = nodeQuestionMapAll.get(nid) ?? [];
        if (!list.includes(qid)) list.push(qid);
        nodeQuestionMapAll.set(nid, list);
      }
    }

    const seedNodesWithQuestions = filteredNodes.filter(
      (n) => (nodeQuestionMapAll.get(num(n.id))?.length ?? 0) > 0,
    );
    if (!seedNodesWithQuestions.length) {
      throw new BadRequestException('所选学科或章节暂无可用于自适应诊断的客观母题');
    }

    // 2. D-3 有向先修子图裁剪：仅沿 prerequisite 反向边向上游回溯最多 2 跳（严禁向下游或无向扩展）
    const nodeGraphMap = new Map(eligibleNodes.map((n) => [num(n.id), num(n.graphId)]));
    const rawEdges = await this.prisma.client.kpEdge.findMany({
      where: {
        graphId: { in: targetGraphIds },
        relation: 'prerequisite',
        fromNodeId: { in: eligibleNodeIds },
        toNodeId: { in: eligibleNodeIds },
      },
      orderBy: { id: 'asc' },
      select: { graphId: true, fromNodeId: true, toNodeId: true },
    });

    const sameGraphEdges: GraphCatEdgeInput[] = [];
    for (const e of rawEdges) {
      const gid = num(e.graphId);
      const fromId = num(e.fromNodeId);
      const toId = num(e.toNodeId);
      if (nodeGraphMap.get(fromId) !== gid || nodeGraphMap.get(toId) !== gid) continue;
      sameGraphEdges.push({ fromNodeId: fromId, toNodeId: toId });
    }

    const allEligibleIds = eligibleNodes.map((n) => num(n.id));
    const seedIds = filteredNodes.map((n) => num(n.id));

    const { candidateNodeIds, candidateEdges, hopDistMap } =
      grade || chapter
        ? prunePrerequisiteSubgraph({
            allNodeIds: allEligibleIds,
            seedNodeIds: seedIds,
            edges: sameGraphEdges,
            maxUpstreamHops: 2,
          })
        : {
            candidateNodeIds: allEligibleIds,
            candidateEdges: sameGraphEdges,
            hopDistMap: new Map(allEligibleIds.map((id) => [id, 0])),
          };

    const candidateSet = new Set(candidateNodeIds);
    const candidateNodes = eligibleNodes.filter((n) => candidateSet.has(num(n.id)));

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

    // 3. 融合学生历史 MasterySnapshot 初始化先验概率
    const masteryRows = await this.prisma.client.masterySnapshot.findMany({
      where: {
        studentId: studentBid,
        nodeId: { in: candidateNodeIds.map((id) => BigInt(id)) },
      },
      select: { nodeId: true, mastery: true },
    });
    const priorMasteryRecord: Record<string, number> = {};
    for (const m of masteryRows) {
      priorMasteryRecord[String(num(m.nodeId))] = m.mastery;
    }

    const hopDistRecord: Record<string, number> = {};
    for (const [nid, dist] of hopDistMap.entries()) {
      hopDistRecord[String(nid)] = dist;
    }

    const seedSet = new Set(seedIds);
    const engineNodes: GraphCatNodeInput[] = candidateNodes.map((n) => {
      const nid = num(n.id);
      const hop = hopDistMap.get(nid) ?? 0;
      return {
        nodeId: nid,
        code: n.code,
        name: n.name,
        chapter: n.chapter,
        questionIds: nodeQuestionRecord[String(nid)] ?? [],
        priorMastery:
          priorMasteryRecord[String(nid)] !== undefined ? priorMasteryRecord[String(nid)] : null,
        isSeedTarget: seedSet.has(nid),
        hopDist: hop,
      };
    });

    const topology = buildGraphTopology(candidateNodeIds, candidateEdges);
    const initialPosterior = initPosterior(engineNodes);
    const askedQuestionIds = new Set<number>();
    const testedNodeIds = new Set<number>();

    const firstProbe = selectNextProbe({
      nodes: engineNodes,
      edges: candidateEdges,
      posterior: initialPosterior,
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
      posterior: initialPosterior,
      testedNodeIds,
      initialPosterior,
      topology,
    });
    const rootGaps = buildRootGaps({ nodeStates, edges: candidateEdges, topology });
    const weakNodeIds = nodeStates
      .filter((n) => n.band === 'gap' || n.band === 'weak')
      .map((n) => n.nodeId);
    const publishedLessonNodeIds = await this.getPublishedLessonNodeIds(weakNodeIds);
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
      seedNodeIds: seedIds.filter((id) => candidateSet.has(id)),
      hopDistMap: hopDistRecord,
      priorMasteryMap: priorMasteryRecord,
      initialPosterior,
      nodeQuestionMap: nodeQuestionRecord,
      edges: candidateEdges,
      pendingQuestionId: firstProbe.questionId,
      pendingKpNodeId: firstProbe.nodeId,
    };

    const created = await this.prisma.client.diagnosisSession.create({
      data: {
        studentId: studentBid,
        subject,
        scopeConfig: scopeConfig as unknown as object,
        status: 'in_progress',
        maxQuestions,
        history: [] as unknown as object,
        posterior: initialPosterior as unknown as object,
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
    await this.featureGate.assertStageAllowed(user, FEATURE_GRAPH_DIAGNOSIS);
    const rows = await this.prisma.client.diagnosisSession.findMany({
      where: { studentId: BigInt(user.uid) },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take: 20,
    });
    return rows.map((r) => this.toSummaryDto(r));
  }

  /** GET /student/diagnosis/sessions/:id/state */
  async getState(user: JwtUser, id: number): Promise<DiagnosisNextStateDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_GRAPH_DIAGNOSIS);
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
      initialPosterior: scope.initialPosterior,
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
    await this.featureGate.assertStageAllowed(user, FEATURE_GRAPH_DIAGNOSIS);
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
      select: { id: true, type: true, answer: true },
    });
    if (!question || questionNeedsReview(question.type, question.answer)) {
      throw new BadRequestException('题目不可用于客观诊断');
    }

    const skipped = dto.skipped === true;
    let isCorrect = false;
    if (!skipped) {
      if (!dto.response || typeof dto.response !== 'object' || Array.isArray(dto.response)) {
        throw new BadRequestException('response 不能为空');
      }
      const normalizedResp = this.validateObjectiveResponse(question.type, dto.response);
      isCorrect = this.judgeObjective(question.type, question.answer, normalizedResp);
    }

    const engineNodes = await this.loadEngineNodes(scope);
    const answeredNode = engineNodes.find((n) => n.nodeId === scope.pendingKpNodeId);
    if (!answeredNode) {
      throw new BadRequestException('当前诊断知识点不在候选范围内');
    }

    const prevTestedNodeIds = new Set(history.map((h) => h.kpNodeId));
    const nextHistory: DiagnosisStepRecordDto[] = [
      ...history,
      {
        step: history.length + 1,
        questionId: dto.questionId,
        kpNodeId: answeredNode.nodeId,
        kpCode: answeredNode.code,
        kpName: answeredNode.name,
        isCorrect,
        ...(skipped ? { skipped: true } : {}),
        timeSpentSec: dto.timeSpentSec ?? null,
      },
    ];

    const topology = buildGraphTopology(scope.candidateNodeIds, scope.edges);
    const guessRate = guessRateForQuestionType(question.type, skipped);
    const nextPosterior = updatePosterior({
      nodeId: answeredNode.nodeId,
      isCorrect,
      posterior,
      nodeIds: scope.candidateNodeIds,
      edges: scope.edges,
      guessRate,
      testedNodeIds: prevTestedNodeIds,
      topology,
    });

    const askedQuestionIds = new Set(nextHistory.map((h) => h.questionId));
    const testedNodeIds = new Set(nextHistory.map((h) => h.kpNodeId));
    const failedNodeIds = new Set(
      nextHistory.filter((h) => !h.isCorrect).map((h) => h.kpNodeId),
    );

    const stopNow = shouldStopDiagnosis({
      answeredCount: nextHistory.length,
      maxQuestions: session.maxQuestions,
      nodes: engineNodes,
      posterior: nextPosterior,
      askedQuestionIds,
      testedNodeIds,
      failedNodeIds,
      topology,
    });

    const nextProbe = stopNow
      ? null
      : selectNextProbe({
          nodes: engineNodes,
          edges: scope.edges,
          posterior: nextPosterior,
          askedQuestionIds,
          testedNodeIds,
          failedNodeIds,
          topology,
        });

    const nextStatus: DiagnosisStatus = !nextProbe ? 'completed' : 'in_progress';
    const completedAt = nextStatus === 'completed' ? new Date() : null;

    const nodeStates = buildNodeStates({
      nodes: engineNodes,
      edges: scope.edges,
      posterior: nextPosterior,
      testedNodeIds,
      initialPosterior: scope.initialPosterior,
      topology,
    });
    const rootGaps = buildRootGaps({ nodeStates, edges: scope.edges, topology });
    const weakNodeIds = nodeStates
      .filter((n) => n.band === 'gap' || n.band === 'weak')
      .map((n) => n.nodeId);
    const publishedLessonNodeIds = await this.getPublishedLessonNodeIds(weakNodeIds);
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

    // 条件 CAS 乐观锁：同时校验 status='in_progress' 且 pendingQuestionId === dto.questionId
    const updated = await this.prisma.client.diagnosisSession.updateMany({
      where: {
        id: session.id,
        studentId: BigInt(user.uid),
        status: 'in_progress',
        scopeConfig: {
          path: ['pendingQuestionId'],
          equals: dto.questionId,
        },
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
      throw new ConflictException('当前诊断题状态已变更，请勿重复提交');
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
      // S-2 防泄题：作答全过程绝不下发标准答案与解析
      lastFeedback: {
        questionId: dto.questionId,
        isCorrect,
        skipped,
        correctAnswer: null,
        analysisLatex: null,
      },
    };
  }

  /** GET /student/diagnosis/sessions/:id/report */
  async getReport(user: JwtUser, id: number): Promise<DiagnosisReportDto> {
    await this.featureGate.assertStageAllowed(user, FEATURE_GRAPH_DIAGNOSIS);
    const session = await this.prisma.client.diagnosisSession.findFirst({
      where: {
        id: BigInt(id),
        ...(user.role === 'student' ? { studentId: BigInt(user.uid) } : {}),
      },
      include: { student: { select: { id: true, name: true, deletedAt: true } } },
    });
    if (!session || session.student.deletedAt !== null) {
      throw new NotFoundException('诊断记录不存在');
    }

    if (user.role === 'teacher') {
      await this.assertTeacherTeachesStudent(user, session.studentId);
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
      initialPosterior: scope.initialPosterior,
      topology,
    });
    const rootGaps = buildRootGaps({ nodeStates, edges: scope.edges, topology });
    const weakNodeIds = nodeStates
      .filter((n) => n.band === 'gap' || n.band === 'weak')
      .map((n) => n.nodeId);
    const publishedLessonNodeIds = await this.getPublishedLessonNodeIds(weakNodeIds);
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
  async listForStudentByTeacher(
    user: JwtUser,
    studentId: number,
  ): Promise<DiagnosisSessionSummaryDto[]> {
    await this.featureGate.assertStageAllowed(user, FEATURE_GRAPH_DIAGNOSIS);
    const student = await this.prisma.client.user.findFirst({
      where: { id: BigInt(studentId), role: 'student', deletedAt: null },
      select: { id: true },
    });
    if (!student) {
      throw new NotFoundException('诊断记录不存在');
    }

    if (user.role === 'teacher') {
      await this.assertTeacherTeachesStudent(user, student.id);
    }

    const rows = await this.prisma.client.diagnosisSession.findMany({
      where: { studentId: student.id },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take: 20,
    });
    return rows.map((r) => this.toSummaryDto(r));
  }

  // ==================== 内部工具 ====================

  /** S-4 师生授课班级门禁：教师仅可查看本人所授课程（active 选课）学生的诊断记录 */
  private async assertTeacherTeachesStudent(user: JwtUser, studentId: bigint): Promise<void> {
    const enrolled = await this.prisma.client.courseStudent.findFirst({
      where: {
        studentId,
        status: 'active',
        course: { teacherId: BigInt(user.uid), deletedAt: null },
      },
      select: { id: true },
    });
    if (!enrolled) {
      throw new NotFoundException('诊断记录不存在');
    }
  }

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
      seedNodeIds: Array.isArray(s.seedNodeIds) ? s.seedNodeIds : undefined,
      hopDistMap:
        s.hopDistMap && typeof s.hopDistMap === 'object' && !Array.isArray(s.hopDistMap)
          ? s.hopDistMap
          : undefined,
      priorMasteryMap:
        s.priorMasteryMap &&
        typeof s.priorMasteryMap === 'object' &&
        !Array.isArray(s.priorMasteryMap)
          ? s.priorMasteryMap
          : undefined,
      initialPosterior:
        s.initialPosterior &&
        typeof s.initialPosterior === 'object' &&
        !Array.isArray(s.initialPosterior)
          ? s.initialPosterior
          : undefined,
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
    const seedSet = scope.seedNodeIds ? new Set(scope.seedNodeIds) : null;
    return rows.map((n) => {
      const nid = num(n.id);
      const key = String(nid);
      const priorMastery =
        scope.priorMasteryMap && scope.priorMasteryMap[key] !== undefined
          ? scope.priorMasteryMap[key]
          : null;
      const isSeedTarget = seedSet ? seedSet.has(nid) : true;
      const hopDist =
        scope.hopDistMap && scope.hopDistMap[key] !== undefined
          ? scope.hopDistMap[key]
          : isSeedTarget
            ? 0
            : 1;
      return {
        nodeId: nid,
        code: n.code,
        name: n.name,
        chapter: n.chapter,
        questionIds: scope.nodeQuestionMap[key] ?? [],
        priorMastery,
        isSeedTarget,
        hopDist,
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
      figures: stripAnalysisFigures(q.figures),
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
