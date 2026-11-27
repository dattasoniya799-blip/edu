/**
 * Stage 4 · C-4 Graph-CAT 图谱二分自适应知识诊断验收套件：
 * 1. 构建 4 节点先修链 N1 → N2 → N3 → N4 + 1 个未连边无题节点 N5（检验 untested 隔离），并挂在途未结作业题检验防泄题排除
 * 2. 发起诊断 → 首题命中拓扑中枢（N2 或 N3），同范围重复 createSession 断点续测，题面与作答过程 lastFeedback 不泄标准答案/解析
 * 3. 中枢题答错 + skipped: true（“我不会”）→ 探针回溯追测前置 N1 → 完卷报告精准定位 N1 为 rootGaps、recommendedPath[0] 带双模课，且全程不含在途作业题
 * 4. 全答对场景 → N1..N4 为 mastered，N5 保持 untested 不污染分数与处方，overallScore >= 80 且 rootGaps / recommendedPath 均为空
 * 5. S-4 师生授课班级门禁：授课教师与同机构 admin 访问学生诊断列表/报告返 200，同机构非授课教师返 404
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
  await raw.featureAccess.deleteMany({ where: { orgId } });
  await raw.featureFlag.deleteMany({ where: { orgId } });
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

  let admin1Token: string;
  let teacher1Token: string;
  let teacherOtherToken: string;
  let teacher2Token: string;
  let studentAToken: string;
  let studentBToken: string;
  let student2Token: string;

  let studentAId: number;

  let n1Id: number;
  let n2Id: number;
  let n3Id: number;
  let n4Id: number;
  let n5UntestedId: number;
  let inFlightHomeworkQuestionId: number;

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

  const loginByPhone = async (phone: string) => {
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

    const [adm1, t1, tOther, sA, sB, t2, s2] = await Promise.all([
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'admin',
          name: 'S4管理员1',
          phone: '13984000000',
          passwordHash: hash,
        },
      }),
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'teacher',
          name: 'S4授课教师1',
          phone: '13984000001',
          passwordHash: hash,
        },
      }),
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'teacher',
          name: 'S4非授课教师',
          phone: '13984000002',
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

    // 绑定 t1 授课班级包含 sA（tOther 不教 sA）
    const course1 = await raw.course.create({
      data: {
        orgId: org1Id,
        name: 'Stage4 · 初一数学班',
        classType: 'group',
        subject: '数学',
        stage: '初中',
        teacherId: t1.id,
        totalLessons: 1,
        status: 'ongoing',
      },
    });
    await raw.courseStudent.create({
      data: {
        orgId: org1Id,
        courseId: course1.id,
        studentId: sA.id,
        status: 'active',
      },
    });

    const mathGraph = await raw.kpGraph.create({
      data: {
        orgId: org1Id,
        code: 'math_kb53_v1',
        graphType: 'curriculum_knowledge',
        subject: '数学',
      },
    });

    const [n1, n2, n3, n4, n5] = await Promise.all([
      raw.kpNode.create({
        data: {
          orgId: org1Id,
          graphId: mathGraph.id,
          code: 'M-S4-01',
          name: '相反数与数轴',
          level: 3,
          category: 'kp',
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
          category: 'kp',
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
          category: 'kp',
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
          category: 'kp',
          grade: '初一',
          chapter: '第一章 有理数',
        },
      }),
      raw.kpNode.create({
        data: {
          orgId: org1Id,
          graphId: mathGraph.id,
          code: 'M-S4-05',
          name: '科学记数法导读（无题未测节点）',
          level: 3,
          category: 'kp',
          grade: '初一',
          chapter: '第一章 有理数',
        },
      }),
    ]);
    n1Id = Number(n1.id);
    n2Id = Number(n2.id);
    n3Id = Number(n3.id);
    n4Id = Number(n4.id);
    n5UntestedId = Number(n5.id);

    // 先修链 N1 -> N2 -> N3 -> N4（N5 独立无边无题，用于验证 untested 态隔离）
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
        figures: [
          {
            ossKey: `question_figure/${Number(org1Id)}/kb53/m_ana_secret.jpg`,
            position: 0,
            anchor: { target: 'analysis' },
          },
        ],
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

    // 在 N1 上额外挂载一道“在途未结作业题” qHw，断言绝不进入诊断题池
    const qHw = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'single',
        stage: 'junior',
        subject: '数学',
        chapter: '第一章 有理数',
        stemLatex: '（在途作业题）$5$ 的相反数是（  ）',
        answer: { choice: 'B' },
        analysisLatex: '$5$ 的相反数是 $-5$。',
        status: 'published',
        options: {
          create: [
            { orgId: org1Id, label: 'A', contentLatex: '$5$', isCorrect: false },
            { orgId: org1Id, label: 'B', contentLatex: '$-5$', isCorrect: true },
          ],
        },
        tags: { create: [{ orgId: org1Id, nodeId: n1.id }] },
      },
    });
    inFlightHomeworkQuestionId = Number(qHw.id);

    const hwPaper = await raw.paper.create({
      data: {
        orgId: org1Id,
        creatorId: t1.id,
        name: 'Stage4 在途作业卷',
        type: 'homework',
        totalScore: 5,
        status: 'published',
      },
    });
    await raw.paperQuestion.create({
      data: { orgId: org1Id, paperId: hwPaper.id, questionId: qHw.id, seq: 1, score: 5 },
    });
    await raw.assignment.create({
      data: {
        orgId: org1Id,
        paperId: hwPaper.id,
        teacherId: t1.id,
        kind: 'homework',
        target: { courseId: Number(course1.id) },
        scoreCounted: true,
      },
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
      correct: { texts: [' ４ '] },
      wrong: { texts: ['8'] },
    });

    admin1Token = await loginByPhone(adm1.phone!);
    teacher1Token = await loginByPhone(t1.phone!);
    teacherOtherToken = await loginByPhone(tOther.phone!);
    teacher2Token = await loginByPhone(t2.phone!);
    studentAToken = await loginStudentById(http, sA.id);
    studentBToken = await loginStudentById(http, sB.id);
    student2Token = await loginStudentById(http, s2.id);
  });

  afterAll(async () => {
    await cascadeDeleteOrg(org1Id);
    await cascadeDeleteOrg(org2Id);
    await app.close();
  });

  it('1. 发起诊断：无题学科 400；有效学科首题命中中枢（N2/N3）、同范围重复发起断点续测、题面置空答案与解析图', async () => {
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
    expect(state.currentQuestion!.questionId).not.toBe(inFlightHomeworkQuestionId);

    gapSessionId = state.sessionId;

    // 同范围重复发起 createSession → 直接断点续测同一 sessionId
    const dupRes = await request(http)
      .post('/api/v1/student/diagnosis/sessions')
      .set(auth(studentAToken))
      .send({ subject: '数学', grade: '初一', maxQuestions: 10 })
      .expect(200);
    expect((dupRes.body.data as DiagnosisNextStateDto).sessionId).toBe(gapSessionId);

    const resumeRes = await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/state`)
      .set(auth(studentAToken))
      .expect(200);
    const resumed = resumeRes.body.data as DiagnosisNextStateDto;
    expect(resumed.currentQuestion?.questionId).toBe(state.currentQuestion!.questionId);
    expect(resumed.currentQuestion?.correctAnswer).toBeNull();
    expect(resumed.currentQuestion?.analysisLatex).toBeNull();
  });

  it('2. 中枢题答错 + skipped(“我不会”) + 防泄题(lastFeedback.correctAnswer=null) + 在途题排除 → 定位 N1 为 rootGap', async () => {
    const stateRes = await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/state`)
      .set(auth(studentAToken))
      .expect(200);
    let cur = stateRes.body.data as DiagnosisNextStateDto;
    const firstNodeId = cur.currentQuestion!.kpNodeId;
    expect([n2Id, n3Id]).toContain(firstNodeId);

    // 第 1 题（中枢节点）答错 → lastFeedback 不下发答案与解析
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
    expect(cur.lastFeedback?.skipped).toBe(false);
    expect(cur.lastFeedback?.correctAnswer).toBeNull();
    expect(cur.lastFeedback?.analysisLatex).toBeNull();
    expect(cur.currentQuestion).not.toBeNull();

    // 回溯追测：首题为 N2 时第 2 题必直接追测 N1；首题为 N3 时第 2 题必直接追测 N2
    if (firstNodeId === n2Id) {
      expect(cur.currentQuestion!.kpNodeId).toBe(n1Id);
      expect(cur.currentQuestion!.figures.every((f) => f.anchor?.target !== 'analysis')).toBe(true);
    } else {
      expect(cur.currentQuestion!.kpNodeId).toBe(n2Id);
    }

    // 第 2 题测试 skipped: true（不传 response）
    const ans2 = await request(http)
      .post(`/api/v1/student/diagnosis/sessions/${gapSessionId}/answer`)
      .set(auth(studentAToken))
      .send({
        questionId: cur.currentQuestion!.questionId,
        skipped: true,
        timeSpentSec: 6,
      })
      .expect(200);
    cur = ans2.body.data as DiagnosisNextStateDto;
    expect(cur.lastFeedback?.isCorrect).toBe(false);
    expect(cur.lastFeedback?.skipped).toBe(true);
    expect(cur.lastFeedback?.correctAnswer).toBeNull();
    expect(cur.lastFeedback?.analysisLatex).toBeNull();

    // 其余题目全部答错直至会话完成，且全程不会抽到在途作业题 inFlightHomeworkQuestionId
    let guard = 0;
    while (cur.status === 'in_progress' && cur.currentQuestion && guard < 10) {
      guard += 1;
      expect(cur.currentQuestion.questionId).not.toBe(inFlightHomeworkQuestionId);
      const nid = cur.currentQuestion.kpNodeId;
      const r = await request(http)
        .post(`/api/v1/student/diagnosis/sessions/${gapSessionId}/answer`)
        .set(auth(studentAToken))
        .send({
          questionId: cur.currentQuestion.questionId,
          response: qByNode.get(nid)!.wrong,
          timeSpentSec: 15,
        })
        .expect(200);
      cur = r.body.data as DiagnosisNextStateDto;
      expect(cur.lastFeedback?.correctAnswer).toBeNull();
      expect(cur.lastFeedback?.analysisLatex).toBeNull();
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

    const reportRes = await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/report`)
      .set(auth(studentAToken))
      .expect(200);
    const report = reportRes.body.data as DiagnosisReportDto;

    expect(report.status).toBe('completed');
    expect(report.answeredCount).toBe(4);
    expect(report.correctCount).toBe(0);
    expect(report.overallScore).toBeLessThanOrEqual(20);
    expect(report.totalDurationSec).toBe(54);
    expect(report.scope.candidateNodeCount).toBe(5);
    expect(report.history).toHaveLength(4);
    expect(report.history.some((h) => h.skipped === true)).toBe(true);
    expect(report.history.some((h) => h.questionId === inFlightHomeworkQuestionId)).toBe(false);

    // N5 未测隔离节点保持 untested
    const n5State = report.nodes.find((n) => n.nodeId === n5UntestedId)!;
    expect(n5State.band).toBe('untested');

    // N1 被精准识别为源头断点，且 affectedNodes 包含下游节点
    expect(report.rootGaps.length).toBeGreaterThanOrEqual(1);
    const n1Gap = report.rootGaps.find((g) => g.rootNodeId === n1Id);
    expect(n1Gap).toBeDefined();
    expect(n1Gap!.prob).toBeLessThan(30);
    const affectedIds = n1Gap!.affectedNodes.map((a) => a.nodeId);
    expect(affectedIds).toEqual(expect.arrayContaining([n2Id, n3Id, n4Id]));

    // recommendedPath[0] 必为 N1 且 hasDualLesson === true，且不包含 untested 节点 N5
    expect(report.recommendedPath.length).toBeGreaterThanOrEqual(1);
    expect(report.recommendedPath[0].nodeId).toBe(n1Id);
    expect(report.recommendedPath[0].hasDualLesson).toBe(true);
    expect(report.recommendedPath.some((p) => p.nodeId === n5UntestedId)).toBe(false);
  });

  it('3. 全答对场景：untested 节点不污染分数，rootGaps 与 recommendedPath 均为空且 overallScore >= 80', async () => {
    const startRes = await request(http)
      .post('/api/v1/student/diagnosis/sessions')
      .set(auth(studentAToken))
      .send({ subject: '数学', maxQuestions: 10 })
      .expect(200);
    let cur = startRes.body.data as DiagnosisNextStateDto;
    masteredSessionId = cur.sessionId;

    // 答对第 1 题（中枢节点 N2 或 N3），验证直接前置后验概率抬升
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
    expect(cur.lastFeedback?.correctAnswer).toBeNull();

    const midReportRes = await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${masteredSessionId}/report`)
      .set(auth(studentAToken))
      .expect(200);
    const midReport = midReportRes.body.data as DiagnosisReportDto;
    const directPrereqId = firstNid === n2Id ? n1Id : n2Id;
    const prereqMid = midReport.nodes.find((n) => n.nodeId === directPrereqId)!;
    expect(prereqMid.prob).toBeGreaterThan(50);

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
    expect(report.recommendedPath).toEqual([]);
    expect(report.overallScore).toBeGreaterThanOrEqual(80);

    for (const nid of [n1Id, n2Id, n3Id, n4Id]) {
      expect(report.nodes.find((n) => n.nodeId === nid)?.band).toBe('mastered');
    }
    expect(report.nodes.find((n) => n.nodeId === n5UntestedId)?.band).toBe('untested');

    // 不修改 MasterySnapshot 表
    const snapCount = await raw.masterySnapshot.count({ where: { orgId: org1Id } });
    expect(snapCount).toBe(0);
  });

  it('4. S-4 授课班级门禁：授课教师与同机构 admin 返回 200，同机构非授课教师返回 404', async () => {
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

    // 授课教师 t1 → 200
    const teacherListRes = await request(http)
      .get(`/api/v1/diagnosis/students/${studentAId}/sessions`)
      .set(auth(teacher1Token))
      .expect(200);
    expect((teacherListRes.body.data as DiagnosisSessionSummaryDto[])).toHaveLength(2);

    await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/report`)
      .set(auth(teacher1Token))
      .expect(200);

    // 同机构管理员 admin1 → 200
    const adminListRes = await request(http)
      .get(`/api/v1/diagnosis/students/${studentAId}/sessions`)
      .set(auth(admin1Token))
      .expect(200);
    expect((adminListRes.body.data as DiagnosisSessionSummaryDto[])).toHaveLength(2);

    await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/report`)
      .set(auth(admin1Token))
      .expect(200);

    // 同机构非授课教师 tOther → 404
    await request(http)
      .get(`/api/v1/diagnosis/students/${studentAId}/sessions`)
      .set(auth(teacherOtherToken))
      .expect(404);

    await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/report`)
      .set(auth(teacherOtherToken))
      .expect(404);
  });

  it('5. 跨学生与跨租户 404 全覆盖', async () => {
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

    await request(http)
      .get(`/api/v1/diagnosis/students/${studentAId}/sessions`)
      .set(auth(teacher2Token))
      .expect(404);

    await request(http)
      .get(`/api/v1/student/diagnosis/sessions/${gapSessionId}/report`)
      .set(auth(teacher2Token))
      .expect(404);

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
