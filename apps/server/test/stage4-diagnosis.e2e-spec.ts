/**
 * Stage 4 · C-4 Graph-CAT 图谱二分自适应知识诊断验收套件：
 * 1. 构建 4 节点先修链 N1 → N2 → N3 → N4（各配发布态客观母题：single/multi/blank），N1 发布 KpLesson
 * 2. 发起诊断 → 首题命中拓扑中枢（N2 或 N3）且 correctAnswer/analysisLatex 为 null（防作弊）
 * 3. 中枢题答错 → 探针自动上移测前置 N1 → N1 也答错 → 完成后 /report 精准识别 N1 为 rootGaps、
 *    affectedNodes 含下游节点，recommendedPath[0] 为 N1 且 hasDualLesson === true
 * 4. 全答对场景 → 下游答对带动上游后验同步提升，完成后 rootGaps 为空且 overallScore >= 80
 * 5. 断点续测 /state、学生会话列表、教师查看学生诊断记录、不污染 MasterySnapshot
 * 6. 跨学生（同机构 studentB）与跨租户（org2 teacher2/student2）404 全覆盖
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type {
  DiagnosisNextStateDto,
  DiagnosisReportDto,
  DiagnosisSessionSummaryDto,
} from '@jingyun/contracts';
import { hashPassword } from '../src/auth/password.util';
import { createApp, loginStudentById, raw } from './fixtures/setup';

const TEST_PASS = 'Stage4@Pass123';
const ORG1_NAME = 'Stage4自适应诊断测试机构1';
const ORG2_NAME = 'Stage4跨租户诊断测试机构2';

async function cascadeDeleteOrg(orgId: bigint): Promise<void> {
  await raw.diagnosisSession.deleteMany({ where: { orgId } });
  await raw.kpLesson.deleteMany({ where: { orgId } });
  await raw.questionExplainer.deleteMany({ where: { orgId } });
  await raw.reviewCard.deleteMany({ where: { orgId } });
  await raw.sessionEvent.deleteMany({ where: { orgId } });
  await raw.sessionParticipant.deleteMany({ where: { orgId } });
  await raw.classSession.deleteMany({ where: { orgId } });
  await raw.masterySnapshot.deleteMany({ where: { orgId } });
  await raw.wrongBookEntry.deleteMany({ where: { orgId } });
  await raw.gradingRecord.deleteMany({ where: { orgId } });
  await raw.answer.deleteMany({ where: { orgId } });
  await raw.attempt.deleteMany({ where: { orgId } });
  await raw.assignment.deleteMany({ where: { orgId } });
  await raw.lessonSegment.deleteMany({ where: { orgId } });
  await raw.lesson.deleteMany({ where: { orgId } });
  await raw.paperQuestion.deleteMany({ where: { orgId } });
  await raw.paper.deleteMany({ where: { orgId } });
  await raw.questionOption.deleteMany({ where: { orgId } });
  await raw.questionTag.deleteMany({ where: { orgId } });
  await raw.question.deleteMany({ where: { orgId } });
  await raw.kpEdge.deleteMany({ where: { orgId } });
  await raw.kpNode.deleteMany({ where: { orgId } });
  await raw.kpGraph.deleteMany({ where: { orgId } });
  await raw.courseStudent.deleteMany({ where: { orgId } });
  await raw.course.deleteMany({ where: { orgId } });
  await raw.aiCall.deleteMany({ where: { orgId } });
  await raw.aiQuota.deleteMany({ where: { orgId } });
  await raw.auditLog.deleteMany({ where: { orgId } });
  await raw.device.deleteMany({ where: { orgId } });
  await raw.loginTicket.deleteMany({ where: { orgId } });
  await raw.user.deleteMany({ where: { orgId } });
  await raw.org.deleteMany({ where: { id: orgId } });
}

describe('Stage 4 · C-4 Graph-CAT 图谱二分自适应知识诊断', () => {
  let app: INestApplication;
  let http: any;

  let org1Id: bigint;
  let org2Id: bigint;

  let teacher1Token: string;
  let teacher2Token: string;
  let studentAToken: string;
  let studentBToken: string;
  let student2Token: string;

  let studentAId: number;

  let n1Id: number;
  let n2Id: number;
  let n3Id: number;
  let n4Id: number;

  const qByNode = new Map<
    number,
    {
      questionId: number;
      expectedAnswer: Record<string, unknown>;
      correct: Record<string, unknown>;
      wrong: Record<string, unknown>;
    }
  >();

  let gapSessionId: number;
  let masteredSessionId: number;

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  const loginTeacher = async (phone: string) => {
    const res = await request(http)
      .post('/api/v1/auth/login')
      .send({ phone, password: TEST_PASS })
      .expect(200);
    return res.body.data.accessToken as string;
  };

  beforeAll(async () => {
    const stale = await raw.org.findMany({
      where: { name: { in: [ORG1_NAME, ORG2_NAME] } },
      select: { id: true },
    });
    for (const o of stale) await cascadeDeleteOrg(o.id);

    app = await createApp();
    await app.listen(0);
    http = app.getHttpServer();

    const hash = await hashPassword(TEST_PASS);
    const [org1, org2] = await Promise.all([
      raw.org.create({
        data: {
          name: ORG1_NAME,
          settings: {
            ai: { qaGuideOnly: true, preGrading: false },
            studentHours: { start: '00:00', end: '23:59' },
            deviceBinding: false,
          },
        },
      }),
      raw.org.create({
        data: {
          name: ORG2_NAME,
          settings: {
            ai: { qaGuideOnly: true, preGrading: false },
            studentHours: { start: '00:00', end: '23:59' },
            deviceBinding: false,
          },
        },
      }),
    ]);
    org1Id = org1.id;
    org2Id = org2.id;

    const [t1, sA, sB, t2, s2] = await Promise.all([
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'teacher',
          name: 'S4教师1',
          phone: '13984000001',
          passwordHash: hash,
        },
      }),
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'student',
          name: 'S4学生A',
          phone: '13984000011',
          studentNo: 'S4-SA01',
        },
      }),
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'student',
          name: 'S4学生B',
          phone: '13984000012',
          studentNo: 'S4-SB01',
        },
      }),
      raw.user.create({
        data: {
          orgId: org2Id,
          role: 'teacher',
          name: 'S4教师2',
          phone: '13984000021',
          passwordHash: hash,
        },
      }),
      raw.user.create({
        data: {
          orgId: org2Id,
          role: 'student',
          name: 'S4跨租户学生',
          phone: '13984000022',
          studentNo: 'S4-ORG2-S1',
        },
      }),
    ]);
    studentAId = Number(sA.id);

    const mathGraph = await raw.kpGraph.create({
      data: {
        orgId: org1Id,
        code: 'math_kb53_v1',
        graphType: 'curriculum_knowledge',
        subject: '数学',
      },
    });

    const [n1, n2, n3, n4] = await Promise.all([
      raw.kpNode.create({
        data: {
          orgId: org1Id,
          graphId: mathGraph.id,
          code: 'M-S4-01',
          name: '相反数与数轴',
          level: 3,
          grade: '初一',
          chapter: '第一章 有理数',
        },
      }),
      raw.kpNode.create({
        data: {
          orgId: org1Id,
          graphId: mathGraph.id,
          code: 'M-S4-02',
          name: '绝对值的性质',
          level: 3,
          grade: '初一',
          chapter: '第一章 有理数',
        },
      }),
      raw.kpNode.create({
        data: {
          orgId: org1Id,
          graphId: mathGraph.id,
          code: 'M-S4-03',
          name: '有理数的加减混合运算',
          level: 3,
          grade: '初一',
          chapter: '第一章 有理数',
        },
      }),
      raw.kpNode.create({
        data: {
          orgId: org1Id,
          graphId: mathGraph.id,
          code: 'M-S4-04',
          name: '有理数综合应用',
          level: 3,
          grade: '初一',
          chapter: '第一章 有理数',
        },
      }),
    ]);
    n1Id = Number(n1.id);
    n2Id = Number(n2.id);
    n3Id = Number(n3.id);
    n4Id = Number(n4.id);

    // 先修链 N1 -> N2 -> N3 -> N4
    await raw.kpEdge.createMany({
      data: [
        {
          orgId: org1Id,
          graphId: mathGraph.id,
          fromNodeId: n1.id,
          toNodeId: n2.id,
          relation: 'prerequisite',
        },
        {
          orgId: org1Id,
          graphId: mathGraph.id,
          fromNodeId: n2.id,
          toNodeId: n3.id,
          relation: 'prerequisite',
        },
        {
          orgId: org1Id,
          graphId: mathGraph.id,
          fromNodeId: n3.id,
          toNodeId: n4.id,
          relation: 'prerequisite',
        },
      ],
    });

    // 为 N1 发布一节双模课 KpLesson
    await raw.kpLesson.create({
      data: {
        orgId: org1Id,
        kpNodeId: n1.id,
        version: 1,
        status: 'published',
        title: '相反数与数轴精讲',
        defaultSkin: 'academic',
        script: { version: 1, kind: 'kp_lesson', slides: [] },
        createdBy: t1.id,
        publishedAt: new Date(),
      },
    });

    // 为 N1..N4 各配 1 道已发布客观母题（覆盖 single / multi / blank）
    const q1 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'single',
        stage: 'junior',
        subject: '数学',
        chapter: '第一章 有理数',
        stemLatex: '$-3$ 的相反数是（  ）',
        answer: { choice: 'A' },
        analysisLatex: '只有符号不同的两个数互为相反数，故 $-3$ 的相反数是 $3$。',
        status: 'published',
        options: {
          create: [
            { orgId: org1Id, label: 'A', contentLatex: '$3$', isCorrect: true },
            { orgId: org1Id, label: 'B', contentLatex: '$-3$', isCorrect: false },
            { orgId: org1Id, label: 'C', contentLatex: '$\\frac{1}{3}$', isCorrect: false },
            { orgId: org1Id, label: 'D', contentLatex: '$-\\frac{1}{3}$', isCorrect: false },
          ],
        },
        tags: { create: [{ orgId: org1Id, nodeId: n1.id }] },
      },
    });
    qByNode.set(n1Id, {
      questionId: Number(q1.id),
      expectedAnswer: { choice: 'A' },
      correct: { choice: 'A' },
      wrong: { choice: 'B' },
    });

    const q2 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'single',
        stage: 'junior',
        subject: '数学',
        chapter: '第一章 有理数',
        stemLatex: '若 $|x|=5$，则 $x$ 的值为（  ）',
        answer: { choice: 'C' },
        analysisLatex: '绝对值等于 $5$ 的数有两个，分别是 $5$ 和 $-5$。',
        status: 'published',
        options: {
          create: [
            { orgId: org1Id, label: 'A', contentLatex: '$5$', isCorrect: false },
            { orgId: org1Id, label: 'B', contentLatex: '$-5$', isCorrect: false },
            { orgId: org1Id, label: 'C', contentLatex: '$\\pm 5$', isCorrect: true },
            { orgId: org1Id, label: 'D', contentLatex: '$0$', isCorrect: false },
          ],
        },
        tags: { create: [{ orgId: org1Id, nodeId: n2.id }] },
      },
    });
    qByNode.set(n2Id, {
      questionId: Number(q2.id),
      expectedAnswer: { choice: 'C' },
      correct: { choice: 'C' },
      wrong: { choice: 'A' },
    });

    const q3 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'multi',
        stage: 'junior',
        subject: '数学',
        chapter: '第一章 有理数',
        stemLatex: '下列运算结果为负数的是（  ）',
        answer: { choices: ['A', 'C'] },
        analysisLatex: '$-2-3=-5<0$，$-4+1=-3<0$。',
        status: 'published',
        options: {
          create: [
            { orgId: org1Id, label: 'A', contentLatex: '$-2-3$', isCorrect: true },
            { orgId: org1Id, label: 'B', contentLatex: '$-2+5$', isCorrect: false },
            { orgId: org1Id, label: 'C', contentLatex: '$-4+1$', isCorrect: true },
            { orgId: org1Id, label: 'D', contentLatex: '$0-(-2)$', isCorrect: false },
          ],
        },
        tags: { create: [{ orgId: org1Id, nodeId: n3.id }] },
      },
    });
    qByNode.set(n3Id, {
      questionId: Number(q3.id),
      expectedAnswer: { choices: ['A', 'C'] },
      correct: { choices: ['C', 'A'] },
      wrong: { choices: ['B'] },
    });

    const q4 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'blank',
        stage: 'junior',
        subject: '数学',
        chapter: '第一章 有理数',
        stemLatex: '计算：$|{-6}| + (-2) =$ ____。',
        answer: { texts: ['4'] },
        analysisLatex: '$|{-6}| + (-2) = 6 - 2 = 4$。',
        status: 'published',
        tags: { create: [{ orgId: org1Id, nodeId: n4.id }] },
      },
    });
    qByNode.set(n4Id, {
      questionId: Number(q4.id),
      expectedAnswer: { texts: ['4'] },
      correct: { texts: [' ４ '] }, // 测试全角与空白归一化
      wrong: { texts: ['8'] },
    });

    teacher1Token = await loginTeacher(t1.phone!);
    teacher2Token = await loginTeacher(t2.phone!);
    studentAToken = await loginStudentById(http, sA.id);
    studentBToken = await loginStudentById(http, sB.id);
    student2Token = await loginStudentById(http, s2.id);
  });

  afterAll(async () => {
    await cascadeDeleteOrg(org1Id);
    await cascadeDeleteOrg(org2Id);
    await app.close();
  });

  it('1. 发起诊断：无题学科返回 400；有效学科首题命中拓扑中枢（N2 或 N3）且防作弊置空答案与解析', async () => {
    await request(http)
      .post('/api/v1/student/diagnosis/sessions')
      .set(auth(studentAToken))
      .send({ subject: '化学' })
      .expect(400);

    const res = await request(http)
      .post('/api/v1/student/diagnosis/sessions')
      .set(auth(studentAToken))
      .send({ subject: '数学', grade: '初一', maxQuestions: 10 })
      .expect(200);

    const state = res.body.data as DiagnosisNextStateDto;
    expect(state.status).toBe('in_progress');
    expect(state.answeredCount).toBe(0);
    expect(state.maxQuestions).toBe(10);
    expect(state.estimatedMasteryAvg).toBe(50);
    expect(state.currentQuestion).not.toBeNull();
    expect([n2Id, n3Id]).toContain(state.currentQuestion!.kpNodeId);
    expect(state.currentQuestion!.correctAnswer).toBeNull();
    expect(state.currentQuestion!.analysisLatex).toBeNull();

    gapSessionId = state.sessionId;

    // 断点续测 /state 返回同一待答题目且依然防作弊
    const resumeRes = await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/state`)
      .set(auth(studentAToken))
      .expect(200);
    const resumed = resumeRes.body.data as DiagnosisNextStateDto;
    expect(resumed.currentQuestion?.questionId).toBe(state.currentQuestion!.questionId);
    expect(resumed.currentQuestion?.correctAnswer).toBeNull();
    expect(resumed.currentQuestion?.analysisLatex).toBeNull();
  });

  it('2. 中枢题答错 → 探针自动上移测前置 N1 → N1 答错 → 完卷报告精准定位 N1 为 rootGap 且 recommendedPath[0] 带双模课', async () => {
    const stateRes = await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/state`)
      .set(auth(studentAToken))
      .expect(200);
    let cur = stateRes.body.data as DiagnosisNextStateDto;
    const firstNodeId = cur.currentQuestion!.kpNodeId;
    expect([n2Id, n3Id]).toContain(firstNodeId);

    // 第 1 题（中枢节点）答错
    const ans1 = await request(http)
      .post(`/api/v1/student/diagnosis/sessions/${gapSessionId}/answer`)
      .set(auth(studentAToken))
      .send({
        questionId: cur.currentQuestion!.questionId,
        response: qByNode.get(firstNodeId)!.wrong,
        timeSpentSec: 18,
      })
      .expect(200);
    cur = ans1.body.data as DiagnosisNextStateDto;
    expect(cur.lastFeedback?.isCorrect).toBe(false);
    expect(cur.lastFeedback?.correctAnswer).toEqual(qByNode.get(firstNodeId)!.expectedAnswer);
    expect(cur.lastFeedback?.analysisLatex).toBeTruthy();
    expect(cur.currentQuestion).not.toBeNull();
    // 首题为 N2 时第 2 题直接上移至 N1
    if (firstNodeId === n2Id) {
      expect(cur.currentQuestion!.kpNodeId).toBe(n1Id);
    }

    // 其余题目全部答错直至会话自动完成
    let guard = 0;
    while (cur.status === 'in_progress' && cur.currentQuestion && guard < 10) {
      guard += 1;
      const nid = cur.currentQuestion.kpNodeId;
      const r = await request(http)
        .post(`/api/v1/student/diagnosis/sessions/${gapSessionId}/answer`)
        .set(auth(studentAToken))
        .send({
          questionId: cur.currentQuestion.questionId,
          response: qByNode.get(nid)!.wrong,
          timeSpentSec: 12,
        })
        .expect(200);
      cur = r.body.data as DiagnosisNextStateDto;
    }

    expect(cur.status).toBe('completed');
    expect(cur.currentQuestion).toBeNull();
    expect(cur.answeredCount).toBe(4);

    // 已完成会话再提交答案返回 400
    await request(http)
      .post(`/api/v1/student/diagnosis/sessions/${gapSessionId}/answer`)
      .set(auth(studentAToken))
      .send({
        questionId: qByNode.get(n1Id)!.questionId,
        response: qByNode.get(n1Id)!.wrong,
      })
      .expect(400);

    // 读取诊断报告校验 rootGaps 与 recommendedPath
    const reportRes = await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/report`)
      .set(auth(studentAToken))
      .expect(200);
    const report = reportRes.body.data as DiagnosisReportDto;

    expect(report.status).toBe('completed');
    expect(report.answeredCount).toBe(4);
    expect(report.correctCount).toBe(0);
    expect(report.totalDurationSec).toBe(54);
    expect(report.scope.candidateNodeCount).toBe(4);
    expect(report.history).toHaveLength(4);

    // N1 被精准识别为源头断点，且 affectedNodes 包含下游节点
    expect(report.rootGaps.length).toBeGreaterThanOrEqual(1);
    const n1Gap = report.rootGaps.find((g) => g.rootNodeId === n1Id);
    expect(n1Gap).toBeDefined();
    expect(n1Gap!.prob).toBeLessThan(30);
    const affectedIds = n1Gap!.affectedNodes.map((a) => a.nodeId);
    expect(affectedIds).toEqual(expect.arrayContaining([n2Id, n3Id, n4Id]));
    expect(n1Gap!.reason).toContain('相反数与数轴');

    // recommendedPath[0] 必为 N1 且 hasDualLesson === true
    expect(report.recommendedPath.length).toBeGreaterThanOrEqual(1);
    expect(report.recommendedPath[0].nodeId).toBe(n1Id);
    expect(report.recommendedPath[0].hasDualLesson).toBe(true);
  });

  it('3. 全答对场景：下游答对带动上游后验提升，rootGaps 为空且 overallScore >= 80，不改 MasterySnapshot', async () => {
    const startRes = await request(http)
      .post('/api/v1/student/diagnosis/sessions')
      .set(auth(studentAToken))
      .send({ subject: '数学', maxQuestions: 10 })
      .expect(200);
    let cur = startRes.body.data as DiagnosisNextStateDto;
    masteredSessionId = cur.sessionId;

    // 答对第 1 题（中枢节点 N2 或 N3），验证前置 N1 后验概率立即抬升（> 50%）
    const firstNid = cur.currentQuestion!.kpNodeId;
    const ans1 = await request(http)
      .post(`/api/v1/student/diagnosis/sessions/${masteredSessionId}/answer`)
      .set(auth(studentAToken))
      .send({
        questionId: cur.currentQuestion!.questionId,
        response: qByNode.get(firstNid)!.correct,
        timeSpentSec: 10,
      })
      .expect(200);
    cur = ans1.body.data as DiagnosisNextStateDto;
    expect(cur.lastFeedback?.isCorrect).toBe(true);

    const midReportRes = await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${masteredSessionId}/report`)
      .set(auth(studentAToken))
      .expect(200);
    const midReport = midReportRes.body.data as DiagnosisReportDto;
    const n1Mid = midReport.nodes.find((n) => n.nodeId === n1Id)!;
    expect(n1Mid.prob).toBeGreaterThan(50);

    // 其余题目全答对
    let guard = 0;
    while (cur.status === 'in_progress' && cur.currentQuestion && guard < 10) {
      guard += 1;
      const nid = cur.currentQuestion.kpNodeId;
      const r = await request(http)
        .post(`/api/v1/student/diagnosis/sessions/${masteredSessionId}/answer`)
        .set(auth(studentAToken))
        .send({
          questionId: cur.currentQuestion.questionId,
          response: qByNode.get(nid)!.correct,
          timeSpentSec: 10,
        })
        .expect(200);
      cur = r.body.data as DiagnosisNextStateDto;
    }

    expect(cur.status).toBe('completed');
    expect(cur.currentQuestion).toBeNull();

    const finalReportRes = await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${masteredSessionId}/report`)
      .set(auth(studentAToken))
      .expect(200);
    const report = finalReportRes.body.data as DiagnosisReportDto;
    expect(report.correctCount).toBe(4);
    expect(report.rootGaps).toEqual([]);
    expect(report.overallScore).toBeGreaterThanOrEqual(80);
    expect(report.nodes.every((n) => n.band === 'mastered')).toBe(true);

    // 不修改 MasterySnapshot 表
    const snapCount = await raw.masterySnapshot.count({ where: { orgId: org1Id } });
    expect(snapCount).toBe(0);
  });

  it('4. 学生诊断列表与教师查看指定学生诊断记录', async () => {
    const stuListRes = await request(http)
      .get('/api/v1/student/diagnosis/sessions')
      .set(auth(studentAToken))
      .expect(200);
    const stuList = stuListRes.body.data as DiagnosisSessionSummaryDto[];
    expect(stuList).toHaveLength(2);
    expect(stuList[0].id).toBe(masteredSessionId);
    expect(stuList[0].rootGapCount).toBe(0);
    expect(stuList[1].id).toBe(gapSessionId);
    expect(stuList[1].rootGapCount).toBeGreaterThanOrEqual(1);

    const teacherListRes = await request(http)
      .get(`/api/v1/diagnosis/students/${studentAId}/sessions`)
      .set(auth(teacher1Token))
      .expect(200);
    const teacherList = teacherListRes.body.data as DiagnosisSessionSummaryDto[];
    expect(teacherList).toHaveLength(2);

    await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/report`)
      .set(auth(teacher1Token))
      .expect(200);
  });

  it('5. 跨学生与跨租户 404 全覆盖', async () => {
    // 同机构学生 B 访问学生 A 的 /state /answer /report 全返 404
    await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/state`)
      .set(auth(studentBToken))
      .expect(404);

    await request(http)
      .post(`/api/v1/student/diagnosis/sessions/${gapSessionId}/answer`)
      .set(auth(studentBToken))
      .send({
        questionId: qByNode.get(n1Id)!.questionId,
        response: qByNode.get(n1Id)!.correct,
      })
      .expect(404);

    await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/report`)
      .set(auth(studentBToken))
      .expect(404);

    // 机构 2 教师访问机构 1 学生诊断记录与报告全返 404
    await request(http)
      .get(`/api/v1/diagnosis/students/${studentAId}/sessions`)
      .set(auth(teacher2Token))
      .expect(404);

    await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/report`)
      .set(auth(teacher2Token))
      .expect(404);

    // 机构 2 学生访问机构 1 学生诊断接口全返 404
    await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/state`)
      .set(auth(student2Token))
      .expect(404);

    await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/report`)
      .set(auth(student2Token))
      .expect(404);
  });
});
