/**
 * Stage 2 C-1 & C-2 验收套件（《53知识清单》图谱扩展 + ts-fsrs 记忆调度与错因四分类）:
 * - C-1: GET /kp/graphs、/kp/nodes（含 meta 透出）、/kp/edges（同图谱 + includeCrossSubject 跨科边 + 跨租户 404 + 学生 403）
 * - C-2:
 *   1. POST /assignments 禁止手动布置 kind=review（400）
 *   2. GET /student/flashcards/today 冷启动自动从《53》meta.quickCheck 播种，重复调用幂等
 *   3. POST /student/flashcards/:id/rate 四档评分（again/hard/good/easy）→ reps 递增、stability > 0、due 推迟
 *   4. 跨租户（org2 学生）与同机构他生（s2）访问 POST /student/flashcards/:id/rate → 404
 *   5. 错题自动入 wrong_question 卡（无标签题安全跳过）；错因四分类 + 教师复核优先权防覆盖（409）
 *   6. POST /student/flashcards/review-assignment 生成 kind=review 复考单（幂等）→ 作对 2 次消错 cleared
 */
import { INestApplication } from '@nestjs/common';
import Redis from 'ioredis';
import request from 'supertest';
import type {
  AssignmentDto,
  GradingAnswerBriefDto,
  GradingItemDto,
  KpEdgeDto,
  KpGraphDto,
  KpNodeDto,
  RateFlashcardResultDto,
  TodayFlashcardsDto,
  WrongBookItemDto,
} from '@jingyun/contracts';
import { hashPassword } from '../src/auth/password.util';
import { createApp, loginStudentById, raw } from './fixtures/setup';

const TEST_PASS = 'Stage2@Pass123';

describe('Stage 2 · C-1《53知识清单》图谱扩展 & C-2 FSRS 记忆调度与错因闭环', () => {
  let app: INestApplication;
  let http: any;

  let org1Id: bigint;
  let org2Id: bigint;
  let teacher1Token: string;
  let teacher2Token: string;
  let s1Token: string;
  let s2Token: string;
  let sOrg2Token: string;

  let s1Id: bigint;
  let mathGraphId: number;
  let phyGraphId: number;
  let mathNode1Id: bigint;
  let mathNode2Id: bigint;
  let phyNode1Id: bigint;

  let qObjId: number;
  let qNoTagId: number;
  let qSubjId: number;
  let objPaperId: number;
  let homeworkAssignmentId: number;
  let qSubjAnswerId: number;

  let seededCardIds: number[] = [];
  let reviewAssignmentId: number;

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const login = async (phone: string, password: string) => {
    const res = await request(http)
      .post('/api/v1/auth/login')
      .send({ phone, password })
      .expect(200);
    return res.body.data.accessToken as string;
  };

  beforeAll(async () => {
    app = await createApp();
    http = app.getHttpServer();

    const hash = await hashPassword(TEST_PASS);
    const org1 = await raw.org.create({
      data: {
        name: 'Stage2测试机构1',
        settings: {
          ai: { qaGuideOnly: true, preGrading: false },
          studentHours: { start: '00:00', end: '23:59' },
          deviceBinding: false,
        },
      },
    });
    org1Id = org1.id;

    const org2 = await raw.org.create({
      data: {
        name: 'Stage2测试机构2',
        settings: {
          ai: { qaGuideOnly: true, preGrading: false },
          studentHours: { start: '00:00', end: '23:59' },
          deviceBinding: false,
        },
      },
    });
    org2Id = org2.id;

    const [t1, s1, s2, t2, sOrg2] = await Promise.all([
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'teacher',
          name: 'S2教师1',
          phone: '13982000001',
          passwordHash: hash,
        },
      }),
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'student',
          name: 'S2学生1',
          phone: '13982000011',
          studentNo: 'S2-S001',
        },
      }),
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'student',
          name: 'S2学生2',
          phone: '13982000012',
          studentNo: 'S2-S002',
        },
      }),
      raw.user.create({
        data: {
          orgId: org2Id,
          role: 'teacher',
          name: 'S2教师2',
          phone: '13982000021',
          passwordHash: hash,
        },
      }),
      raw.user.create({
        data: {
          orgId: org2Id,
          role: 'student',
          name: 'S2跨租户学生',
          phone: '13982000022',
          studentNo: 'S2-B001',
        },
      }),
    ]);
    s1Id = s1.id;

    const course = await raw.course.create({
      data: {
        orgId: org1Id,
        name: 'Stage2 · 初一数学',
        classType: 'group',
        subject: '数学',
        stage: '初中',
        teacherId: t1.id,
        totalLessons: 4,
        status: 'ongoing',
      },
    });
    await raw.courseStudent.create({
      data: { orgId: org1Id, courseId: course.id, studentId: s1.id, status: 'active' },
    });

    // ---- 构建《53》扩展图谱（数学 + 物理）及同科/跨科关系边 ----
    const mathGraph = await raw.kpGraph.create({
      data: {
        orgId: org1Id,
        code: 'math_junior_kb53_v2',
        graphType: 'curriculum_knowledge',
        subject: '数学',
      },
    });
    mathGraphId = Number(mathGraph.id);

    const phyGraph = await raw.kpGraph.create({
      data: {
        orgId: org1Id,
        code: 'physics_junior_kb53_v2',
        graphType: 'curriculum_knowledge',
        subject: '物理',
      },
    });
    phyGraphId = Number(phyGraph.id);

    const mathNode1 = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: mathGraph.id,
        code: 'MATH-KB-01-01-K01',
        name: '相反数与数轴',
        level: 3,
        category: '知识点',
        grade: '七上',
        chapter: '有理数',
        meta: {
          stars: 5,
          freq: '高频',
          tags: ['基础必会', '易错'],
          aiIntuition: '相反数在数轴上分居原点两侧且到原点距离相等。',
          quickCheck: { q: '互为相反数的两数之和等于多少？', a: '0' },
          sides: [{ no: 1, kind: '注意', title: '0的相反数', body: '0的相反数仍是0' }],
          bookPages: [26],
        },
      },
    });
    mathNode1Id = mathNode1.id;

    const mathNode2 = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: mathGraph.id,
        code: 'MATH-KB-01-01-K02',
        name: '绝对值的性质',
        level: 3,
        category: '知识点',
        grade: '七上',
        chapter: '有理数',
        meta: {
          stars: 4,
          freq: '高频',
          quickCheck: { q: '正数的绝对值等于什么？', a: '它本身' },
          bookPages: [27],
        },
      },
    });
    mathNode2Id = mathNode2.id;

    const phyNode1 = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: phyGraph.id,
        code: 'PHY-KB-01-01-K01',
        name: '力的示意图与正负方向',
        level: 3,
        category: '知识点',
        grade: '八下',
        chapter: '力',
        meta: {
          stars: 4,
          quickCheck: { q: '力的国际单位是什么？', a: '牛顿（N）' },
          bookPages: [88],
        },
      },
    });
    phyNode1Id = phyNode1.id;

    await raw.kpEdge.createMany({
      data: [
        {
          orgId: org1Id,
          graphId: mathGraph.id,
          fromNodeId: mathNode1.id,
          toNodeId: mathNode2.id,
          relation: 'prerequisite',
          confidence: 0.95,
          rationale: '理解数轴与相反数是绝对值几何意义的前提',
        },
        {
          orgId: org1Id,
          graphId: phyGraph.id,
          fromNodeId: mathNode1.id,
          toNodeId: phyNode1.id,
          relation: 'prerequisite',
          confidence: 0.9,
          rationale: '用正负号表示一维方向需数学数轴与相反数前置',
        },
      ],
    });

    // ---- 题目：带标签客观题 + 无标签客观题 + 带标签解答题 ----
    const qObj = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'single',
        stage: '初中',
        subject: '数学',
        stemLatex: '$-3$ 的相反数是（  ）',
        answer: { choice: 'B' },
        analysisLatex: '负数的相反数是正数，故 $-3$ 的相反数为 $3$。',
        difficulty: 1,
        status: 'published',
      },
    });
    qObjId = Number(qObj.id);
    await raw.questionOption.createMany({
      data: ['A', 'B', 'C', 'D'].map((label, idx) => ({
        orgId: org1Id,
        questionId: qObj.id,
        label,
        contentLatex: label === 'B' ? '$3$' : `$-${idx + 1}$`,
        isCorrect: label === 'B',
      })),
    });
    await raw.questionTag.create({
      data: { orgId: org1Id, questionId: qObj.id, nodeId: mathNode1.id },
    });

    const qNoTag = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'single',
        stage: '初中',
        subject: '数学',
        stemLatex: '无标签测试题：$1+1=$（  ）',
        answer: { choice: 'A' },
        analysisLatex: '$1+1=2$。',
        difficulty: 1,
        status: 'published',
      },
    });
    qNoTagId = Number(qNoTag.id);
    await raw.questionOption.createMany({
      data: ['A', 'B'].map((label) => ({
        orgId: org1Id,
        questionId: qNoTag.id,
        label,
        contentLatex: label === 'A' ? '$2$' : '$3$',
        isCorrect: label === 'A',
      })),
    });

    const qSubj = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'solution',
        stage: '初中',
        subject: '数学',
        stemLatex: '若 $|a-2|=0$，求 $a$ 的相反数。',
        answer: { referenceLatex: '$-2$' },
        rubric: [{ step: 1, desc: '由绝对值性质求得 a=2 并写出相反数 -2', score: 10 }],
        analysisLatex: '非负数为 0 则 $a=2$，相反数为 $-2$。',
        difficulty: 2,
        status: 'published',
      },
    });
    qSubjId = Number(qSubj.id);
    await raw.questionTag.create({
      data: { orgId: org1Id, questionId: qSubj.id, nodeId: mathNode2.id },
    });

    // ---- 试卷与课后作业 ----
    const paper = await raw.paper.create({
      data: {
        orgId: org1Id,
        creatorId: t1.id,
        name: 'Stage2 · 有理数作业卷',
        type: 'homework',
        totalScore: 20,
        status: 'published',
      },
    });
    objPaperId = Number(paper.id);
    await raw.paperQuestion.createMany({
      data: [
        { orgId: org1Id, paperId: paper.id, questionId: qObj.id, seq: 1, score: 5 },
        { orgId: org1Id, paperId: paper.id, questionId: qNoTag.id, seq: 2, score: 5 },
        { orgId: org1Id, paperId: paper.id, questionId: qSubj.id, seq: 3, score: 10 },
      ],
    });

    const asg = await raw.assignment.create({
      data: {
        orgId: org1Id,
        paperId: paper.id,
        teacherId: t1.id,
        kind: 'homework',
        target: { courseId: Number(course.id) },
        dueAt: new Date(Date.now() + 7 * 86400_000),
        scoreCounted: true,
      },
    });
    homeworkAssignmentId = Number(asg.id);

    teacher1Token = await login(t1.phone!, TEST_PASS);
    teacher2Token = await login(t2.phone!, TEST_PASS);
    s1Token = await loginStudentById(http, s1.id);
    s2Token = await loginStudentById(http, s2.id);
    sOrg2Token = await loginStudentById(http, sOrg2.id);
  });

  afterAll(async () => {
    await app.close();
    for (const oid of [org1Id, org2Id]) {
      await raw.reviewCard.deleteMany({ where: { orgId: oid } });
      await raw.masterySnapshot.deleteMany({ where: { orgId: oid } });
      await raw.wrongBookEntry.deleteMany({ where: { orgId: oid } });
      await raw.gradingRecord.deleteMany({ where: { orgId: oid } });
      await raw.answer.deleteMany({ where: { orgId: oid } });
      await raw.attempt.deleteMany({ where: { orgId: oid } });
      await raw.assignment.deleteMany({ where: { orgId: oid } });
      await raw.paperQuestion.deleteMany({ where: { orgId: oid } });
      await raw.paper.deleteMany({ where: { orgId: oid } });
      await raw.questionTag.deleteMany({ where: { orgId: oid } });
      await raw.questionOption.deleteMany({ where: { orgId: oid } });
      await raw.question.deleteMany({ where: { orgId: oid } });
      await raw.kpEdge.deleteMany({ where: { orgId: oid } });
      await raw.kpNode.deleteMany({ where: { orgId: oid } });
      await raw.kpGraph.deleteMany({ where: { orgId: oid } });
      await raw.courseStudent.deleteMany({ where: { orgId: oid } });
      await raw.course.deleteMany({ where: { orgId: oid } });
      await raw.device.deleteMany({ where: { orgId: oid } });
      await raw.loginTicket.deleteMany({ where: { orgId: oid } });
      await raw.auditLog.deleteMany({ where: { orgId: oid } });
      await raw.user.deleteMany({ where: { orgId: oid } });
      await raw.org.deleteMany({ where: { id: oid } });
    }
    const redis = new Redis(process.env.REDIS_URL ?? 'redis://127.0.0.1:6379');
    const keys = [
      ...(await redis.keys('a5:pre_grading:*')),
      ...(await redis.keys('a5:mastery:*')),
    ];
    if (keys.length) await redis.del(...keys);
    await redis.quit();
    await raw.$disconnect();
  });

  // ================= C-1: 《53》图谱元信息与关系边 =================

  it('C-1: GET /kp/graphs 与 /kp/nodes 正确透出《53》meta 扩展字段', async () => {
    const graphsRes = await request(http)
      .get('/api/v1/kp/graphs')
      .set(auth(teacher1Token))
      .expect(200);
    const graphs = graphsRes.body.data as KpGraphDto[];
    expect(graphs.some((g) => g.code === 'math_junior_kb53_v2' && g.nodeCount === 2)).toBe(true);
    expect(graphs.some((g) => g.code === 'physics_junior_kb53_v2' && g.nodeCount === 1)).toBe(true);

    const nodesRes = await request(http)
      .get('/api/v1/kp/nodes')
      .query({ graphId: mathGraphId })
      .set(auth(teacher1Token))
      .expect(200);
    const nodes = nodesRes.body.data as KpNodeDto[];
    expect(nodes).toHaveLength(2);
    const k01 = nodes.find((n) => n.id === Number(mathNode1Id))!;
    expect(k01.meta).toBeDefined();
    expect(k01.meta?.stars).toBe(5);
    expect(k01.meta?.freq).toBe('高频');
    expect(k01.meta?.quickCheck).toEqual({
      q: '互为相反数的两数之和等于多少？',
      a: '0',
    });
    expect(k01.meta?.sides).toHaveLength(1);
    expect(k01.meta?.bookPages).toEqual([26]);
  });

  it('C-1: GET /kp/edges 支持同图谱边与 includeCrossSubject 跨科先修边过滤', async () => {
    const allPhyEdges = (
      await request(http)
        .get('/api/v1/kp/edges')
        .query({ graphId: phyGraphId, includeCrossSubject: 'true' })
        .set(auth(teacher1Token))
        .expect(200)
    ).body.data as KpEdgeDto[];
    expect(allPhyEdges).toHaveLength(1);
    expect(allPhyEdges[0]).toMatchObject({
      graphId: phyGraphId,
      fromNodeId: Number(mathNode1Id),
      toNodeId: Number(phyNode1Id),
      fromSubject: '数学',
      toSubject: '物理',
      relation: 'prerequisite',
      crossSubject: true,
    });

    const nonCrossPhyEdges = (
      await request(http)
        .get('/api/v1/kp/edges')
        .query({ graphId: phyGraphId, includeCrossSubject: 'false' })
        .set(auth(teacher1Token))
        .expect(200)
    ).body.data as KpEdgeDto[];
    expect(nonCrossPhyEdges).toHaveLength(0);

    const mathEdgesDefault = (
      await request(http)
        .get('/api/v1/kp/edges')
        .query({ graphId: mathGraphId })
        .set(auth(teacher1Token))
        .expect(200)
    ).body.data as KpEdgeDto[];
    expect(mathEdgesDefault).toHaveLength(2);
    expect(mathEdgesDefault.some((e) => !e.crossSubject && e.toNodeId === Number(mathNode2Id))).toBe(true);
    expect(mathEdgesDefault.some((e) => e.crossSubject && e.toNodeId === Number(phyNode1Id))).toBe(true);

    const mathEdgesOnly = (
      await request(http)
        .get('/api/v1/kp/edges')
        .query({ graphId: mathGraphId, includeCrossSubject: 'false' })
        .set(auth(teacher1Token))
        .expect(200)
    ).body.data as KpEdgeDto[];
    expect(mathEdgesOnly).toHaveLength(1);
    expect(mathEdgesOnly[0].crossSubject).toBe(false);
    expect(mathEdgesOnly[0].fromNodeId).toBe(Number(mathNode1Id));
    expect(mathEdgesOnly[0].toNodeId).toBe(Number(mathNode2Id));
  });

  it('C-1: 跨租户访问 /kp/nodes & /kp/edges → 404；学生角色访问 /kp/* → 403', async () => {
    await request(http)
      .get('/api/v1/kp/nodes')
      .query({ graphId: mathGraphId })
      .set(auth(teacher2Token))
      .expect(404);
    await request(http)
      .get('/api/v1/kp/edges')
      .query({ graphId: phyGraphId })
      .set(auth(teacher2Token))
      .expect(404);

    await request(http).get('/api/v1/kp/graphs').set(auth(s1Token)).expect(403);
    await request(http)
      .get('/api/v1/kp/nodes')
      .query({ graphId: mathGraphId })
      .set(auth(s1Token))
      .expect(403);
    await request(http)
      .get('/api/v1/kp/edges')
      .query({ graphId: phyGraphId })
      .set(auth(s1Token))
      .expect(403);
  });

  // ================= C-2: 教师手工布置禁 review + 闪卡冷启动与 FSRS 调度 =================

  it('C-2: 教师手工 POST /assignments 传入 kind=review 被拦截 → 400', async () => {
    await request(http)
      .post('/api/v1/assignments')
      .set(auth(teacher1Token))
      .send({
        paperId: objPaperId,
        kind: 'review',
        target: { studentIds: [Number(s1Id)] },
      })
      .expect(400);
  });

  it('C-2: GET /student/flashcards/today 冷启动自动播种《53》闪卡且幂等', async () => {
    const res1 = await request(http)
      .get('/api/v1/student/flashcards/today')
      .query({ limit: 10 })
      .set(auth(s1Token))
      .expect(200);
    const data1 = res1.body.data as TodayFlashcardsDto;
    expect(data1.dueCount).toBe(3);
    expect(data1.cards).toHaveLength(3);
    // 已报读数学课优先、且按星级降序排列
    expect(data1.cards[0]).toMatchObject({
      cardKind: 'kp_flashcard',
      kpCode: 'MATH-KB-01-01-K01',
      kpName: '相反数与数轴',
      subject: '数学',
      frontText: '互为相反数的两数之和等于多少？',
      backText: '0',
      reps: 0,
      state: 0,
    });
    seededCardIds = data1.cards.map((c) => c.id);

    // 再次请求幂等，不重复建卡
    const res2 = await request(http)
      .get('/api/v1/student/flashcards/today')
      .query({ subject: '数学' })
      .set(auth(s1Token))
      .expect(200);
    const data2 = res2.body.data as TodayFlashcardsDto;
    expect(data2.cards).toHaveLength(2);
    expect(data2.cards.every((c) => c.subject === '数学')).toBe(true);
  });

  it('C-2: POST /student/flashcards/:id/rate 四档评分更新 FSRS 参数与到期日', async () => {
    const beforeMs = Date.now();
    const ratings: Array<'good' | 'easy' | 'hard'> = ['good', 'easy', 'hard'];
    for (let i = 0; i < ratings.length; i++) {
      const r = await request(http)
        .post(`/api/v1/student/flashcards/${seededCardIds[i]}/rate`)
        .set(auth(s1Token))
        .send({ rating: ratings[i] })
        .expect(200);
      const body = r.body.data as RateFlashcardResultDto;
      expect(body.card.id).toBe(seededCardIds[i]);
      expect(body.card.reps).toBe(1);
      expect(body.card.stability).toBeGreaterThan(0);
      expect(new Date(body.nextDue).getTime()).toBeGreaterThan(beforeMs);
      expect(new Date(body.card.due).getTime()).toBeGreaterThan(beforeMs);
    }

    // 全部推迟后，今日到期队列应为 0
    const afterRes = await request(http)
      .get('/api/v1/student/flashcards/today')
      .set(auth(s1Token))
      .expect(200);
    expect(afterRes.body.data.dueCount).toBe(0);
    expect(afterRes.body.data.cards).toHaveLength(0);
  });

  it('C-2: 跨租户与跨学生评分闪卡 → 404；教师端访问闪卡接口 → 403', async () => {
    const targetCardId = seededCardIds[0];
    // org2 学生
    await request(http)
      .post(`/api/v1/student/flashcards/${targetCardId}/rate`)
      .set(auth(sOrg2Token))
      .send({ rating: 'again' })
      .expect(404);
    // 同机构另一学生 s2
    await request(http)
      .post(`/api/v1/student/flashcards/${targetCardId}/rate`)
      .set(auth(s2Token))
      .send({ rating: 'again' })
      .expect(404);
    // 教师越权访问学生闪卡接口
    await request(http).get('/api/v1/student/flashcards/today').set(auth(teacher1Token)).expect(403);
    await request(http)
      .post('/api/v1/student/flashcards/review-assignment')
      .set(auth(teacher1Token))
      .send({})
      .expect(403);
  });

  // ================= C-2: 错题入卡 + 错因四分类 + 复考单闭环 =================

  it('C-2: 作答交卷与批改 → 自动入错题卡（无标签题跳过）+ 教师错因优先权保护', async () => {
    // 1. 学生开始作答并全部答错（含带标签 qObj、无标签 qNoTag、带标签主观题 qSubj）
    const startRes = await request(http)
      .post('/api/v1/student/attempts')
      .set(auth(s1Token))
      .send({ assignmentId: homeworkAssignmentId })
      .expect(200);
    const attemptId = startRes.body.data.id as number;

    await request(http)
      .put(`/api/v1/student/attempts/${attemptId}/answers/${qObjId}`)
      .set(auth(s1Token))
      .send({ response: { choice: 'A' } })
      .expect(200);
    await request(http)
      .put(`/api/v1/student/attempts/${attemptId}/answers/${qNoTagId}`)
      .set(auth(s1Token))
      .send({ response: { choice: 'B' } })
      .expect(200);
    await request(http)
      .put(`/api/v1/student/attempts/${attemptId}/answers/${qSubjId}`)
      .set(auth(s1Token))
      .send({ response: { text: '不会做，乱写的步骤' } })
      .expect(200);

    await request(http)
      .post(`/api/v1/student/attempts/${attemptId}/submit`)
      .set(auth(s1Token))
      .expect(200);

    const subjAnswer = await raw.answer.findFirstOrThrow({
      where: { attemptId: BigInt(attemptId), questionId: BigInt(qSubjId) },
    });
    qSubjAnswerId = Number(subjAnswer.id);

    // 2. 复核前详情无 errorCause
    const beforeDetail = (
      await request(http)
        .get(`/api/v1/grading/answers/${qSubjAnswerId}`)
        .set(auth(teacher1Token))
        .expect(200)
    ).body.data as GradingItemDto;
    expect(beforeDetail.errorCause).toBeUndefined();

    // 3. 教师复核并标注错因 concept，随后 finalize
    await request(http)
      .put(`/api/v1/grading/answers/${qSubjAnswerId}/review`)
      .set(auth(teacher1Token))
      .send({ finalScore: 4, comment: '绝对值性质混淆', errorCause: 'concept' })
      .expect(200);

    await request(http)
      .post(`/api/v1/grading/assignments/${homeworkAssignmentId}/finalize`)
      .set(auth(teacher1Token))
      .expect(200);

    // 4. 批改详情与作答列表透出 errorCause
    const afterDetail = (
      await request(http)
        .get(`/api/v1/grading/answers/${qSubjAnswerId}`)
        .set(auth(teacher1Token))
        .expect(200)
    ).body.data as GradingItemDto;
    expect(afterDetail.errorCause).toBe('concept');

    const briefList = (
      await request(http)
        .get(`/api/v1/grading/assignments/${homeworkAssignmentId}/answers`)
        .set(auth(teacher1Token))
        .expect(200)
    ).body.data as GradingAnswerBriefDto[];
    expect(briefList.find((b) => b.answerId === qSubjAnswerId)?.errorCause).toBe('concept');

    // 5. 错题本列表核验：qObj 与 qSubj 有 nextReviewAt（ReviewCard），qNoTag 安全跳过无卡片
    const wbRes = await request(http)
      .get('/api/v1/student/wrong-book')
      .set(auth(s1Token))
      .expect(200);
    const wbItems = wbRes.body.data.items as WrongBookItemDto[];
    expect(wbItems).toHaveLength(3);

    const wbObj = wbItems.find((i) => i.questionId === qObjId)!;
    const wbNoTag = wbItems.find((i) => i.questionId === qNoTagId)!;
    const wbSubj = wbItems.find((i) => i.questionId === qSubjId)!;
    expect(wbObj.nextReviewAt).toBeTruthy();
    expect(wbSubj.nextReviewAt).toBeTruthy();
    expect(wbNoTag.nextReviewAt).toBeUndefined();
    expect(wbSubj.errorCause).toBe('concept');
    expect(wbSubj.errorCauseBy).toBe('teacher');

    // 6. 教师优先权防覆盖：学生试图修改教师已标的 qSubj → 409；学生自标 qObj → 200
    await request(http)
      .put('/api/v1/student/wrong-book/cause')
      .set(auth(s1Token))
      .send({ questionId: qSubjId, cause: 'reading' })
      .expect(409);

    await request(http)
      .put('/api/v1/student/wrong-book/cause')
      .set(auth(s1Token))
      .send({ questionId: qObjId, cause: 'calculation' })
      .expect(200);

    // 非法枚举 → 400；不存在的错题 → 404
    await request(http)
      .put('/api/v1/student/wrong-book/cause')
      .set(auth(s1Token))
      .send({ questionId: qObjId, cause: 'invalid_cause' })
      .expect(400);
    await request(http)
      .put('/api/v1/student/wrong-book/cause')
      .set(auth(s1Token))
      .send({ questionId: 99999999, cause: 'method' })
      .expect(404);

    const wbAfterCause = (
      await request(http).get('/api/v1/student/wrong-book').set(auth(s1Token)).expect(200)
    ).body.data.items as WrongBookItemDto[];
    const wbObj2 = wbAfterCause.find((i) => i.questionId === qObjId)!;
    expect(wbObj2.errorCause).toBe('calculation');
    expect(wbObj2.errorCauseBy).toBe('student');

    // 7. 今日到期卡片应含 2 张 wrong_question 卡（qObj + qSubj）
    const todayRes = await request(http)
      .get('/api/v1/student/flashcards/today')
      .set(auth(s1Token))
      .expect(200);
    const wqCards = (todayRes.body.data as TodayFlashcardsDto).cards.filter(
      (c) => c.cardKind === 'wrong_question',
    );
    expect(wqCards).toHaveLength(2);
  });

  it('C-2: POST /student/flashcards/review-assignment 生成 kind=review 复考单并完成消错闭环', async () => {
    // 1. 生成复考单（仅含到期客观错题 qObj，幂等复用）
    const r1 = await request(http)
      .post('/api/v1/student/flashcards/review-assignment')
      .set(auth(s1Token))
      .send({})
      .expect(200);
    const asg1 = r1.body.data as AssignmentDto;
    expect(asg1.kind).toBe('review');
    expect(asg1.scoreCounted).toBe(false);
    expect(asg1.questionCount).toBe(1);
    expect(asg1.target).toEqual({ studentIds: [Number(s1Id)] });
    reviewAssignmentId = asg1.id;

    const r2 = await request(http)
      .post('/api/v1/student/flashcards/review-assignment')
      .set(auth(s1Token))
      .send({})
      .expect(200);
    expect((r2.body.data as AssignmentDto).id).toBe(reviewAssignmentId);

    // 2. 连续两次作对 review 复考单 → correctRedoCount 达 2 自动 cleared
    for (let round = 1; round <= 2; round++) {
      const start = await request(http)
        .post('/api/v1/student/attempts')
        .set(auth(s1Token))
        .send({ assignmentId: reviewAssignmentId })
        .expect(200);
      const atId = start.body.data.id as number;
      await request(http)
        .put(`/api/v1/student/attempts/${atId}/answers/${qObjId}`)
        .set(auth(s1Token))
        .send({ response: { choice: 'B' } })
        .expect(200);
      const sub = await request(http)
        .post(`/api/v1/student/attempts/${atId}/submit`)
        .set(auth(s1Token))
        .expect(200);
      expect(sub.body.data.status).toBe('graded');
    }

    const entry = await raw.wrongBookEntry.findFirstOrThrow({
      where: { studentId: s1Id, questionId: BigInt(qObjId) },
    });
    expect(entry.correctRedoCount).toBe(2);
    expect(entry.status).toBe('cleared');

    // 3. 已无到期可复考的客观错题卡 → 再生成返回 400
    await request(http)
      .post('/api/v1/student/flashcards/review-assignment')
      .set(auth(s1Token))
      .send({})
      .expect(400);
  });
});
