/**
 * Stage 2 C-1 & C-2 验收套件（《53知识清单》图谱扩展 + ts-fsrs 记忆调度与错因四分类 + 审计修复闭环）:
 * - C-1: GET /kp/graphs、/kp/nodes（含 meta 透出）、/kp/edges（同图谱 + includeCrossSubject 跨科边 + 学生本机构 200 + 跨租户 404）
 * - C-2 & 审计修复:
 *   1. POST /assignments 禁止手动布置 kind=review（400）
 *   2. GET /student/flashcards/today 冷启动从《53》quickCheck 与知识点/方法摘要播种，按学科/年级优先且幂等
 *   3. POST /student/flashcards/:id/rate 四档评分 + 连续两次 /rate 幂等不翻倍推进（D-6）
 *   4. 跨租户（org2 学生）与同机构他生（s2）访问 POST /student/flashcards/:id/rate → 404
 *   5. 批改复核错因在 finalize 前仅暂存不进错题本、finalize 后才入账、改满分清除、errorCause:null 可清除、学生自评错因不被误升级为 teacher（S-3 & C-5）
 *   6. 先刷完今日全部闪卡再调 /student/flashcards/review-assignment 仍 200 成功组卷（C-1）；同张复考单交两次不消错，不同两张复考单答对才 cleared（D-7）
 */
import { INestApplication } from '@nestjs/common';
import Redis from 'ioredis';
import request from 'supertest';
import type {
  AssignmentDto,
  AttemptDto,
  GradingAnswerBriefDto,
  GradingItemDto,
  KpEdgeDto,
  KpGraphDto,
  KpNodeDto,
  RateFlashcardResultDto,
  TodayFlashcardsDto,
  WrongBookItemDto,
} from '@jingyun/contracts';
import { qaTailKey } from '../src/ai/features/qa.service';
import { hashPassword } from '../src/auth/password.util';
import { isFormulaText } from '../src/grading/formula-blank.util';
import { normalizeBlankAnswerPart, renderItemContent } from '../tools/import-kb53';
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
  let mathNode3Id: bigint;
  let phyNode1Id: bigint;

  let qObjId: number;
  let qNoTagId: number;
  let qSubjId: number;
  let qSubj2Id: number;
  let objPaperId: number;
  let homeworkAssignmentId: number;
  let qSubjAnswerId: number;
  let qSubj2AnswerId: number;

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
          profile: { grade: '初一' },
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

    // D-7: 无 quickCheck 但有 summary 的方法节点，亦可作为闪卡种子
    const mathNode3 = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: mathGraph.id,
        code: 'MATH-KB-01-01-F01',
        name: '数形结合求距离',
        level: 3,
        category: '方法',
        grade: '七上',
        chapter: '有理数',
        summary: '数轴上两点 A(a)、B(b) 之间的距离等于 |a-b|。',
        meta: { stars: 3, bookPages: [28] },
      },
    });
    mathNode3Id = mathNode3.id;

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

    // ---- 题目：带图带标签客观题 + 无标签客观题 + 两道带标签解答题 ----
    const qObj = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'single',
        stage: '初中',
        subject: '数学',
        stemLatex: '$-3$ 的相反数是（  ）',
        figures: [
          {
            ossKey: `question_figure/${org1Id}/kb53/math_stem_01.jpg`,
            position: 0,
            anchor: { target: 'stem' },
          },
          {
            ossKey: `question_figure/${org1Id}/kb53/math_analysis_01.jpg`,
            position: 1,
            anchor: { target: 'analysis' },
          },
        ],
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

    const qSubj2 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'solution',
        stage: '初中',
        subject: '数学',
        stemLatex: '数轴上点 $A(-1)$ 与点 $B(4)$ 之间的距离是多少？',
        answer: { referenceLatex: '$5$' },
        rubric: [{ step: 1, desc: '列式 |4-(-1)|=5', score: 10 }],
        analysisLatex: '两点距离 $|4-(-1)|=5$。',
        difficulty: 2,
        status: 'published',
      },
    });
    qSubj2Id = Number(qSubj2.id);
    await raw.questionTag.create({
      data: { orgId: org1Id, questionId: qSubj2.id, nodeId: mathNode3Id },
    });

    // 预置一次历史错题记录供验证「学生自评错因不被教师复核分数静默升级为 teacher」
    const priorPaper = await raw.paper.create({
      data: {
        orgId: org1Id,
        creatorId: t1.id,
        name: 'Stage2 · 历史随堂测',
        type: 'practice',
        totalScore: 10,
        status: 'published',
      },
    });
    await raw.paperQuestion.create({
      data: { orgId: org1Id, paperId: priorPaper.id, questionId: qSubj2.id, seq: 1, score: 10 },
    });
    const priorAsg = await raw.assignment.create({
      data: {
        orgId: org1Id,
        paperId: priorPaper.id,
        teacherId: t1.id,
        kind: 'in_class',
        target: { courseId: Number(course.id) },
        scoreCounted: true,
      },
    });
    const priorAttempt = await raw.attempt.create({
      data: {
        orgId: org1Id,
        assignmentId: priorAsg.id,
        studentId: s1.id,
        attemptNo: 1,
        status: 'graded',
        submittedAt: new Date(),
        score: 2,
        objectiveScore: 0,
        subjectiveScore: 2,
      },
    });
    const priorAns = await raw.answer.create({
      data: {
        orgId: org1Id,
        attemptId: priorAttempt.id,
        questionId: qSubj2.id,
        response: { text: '4-1=3' },
        score: 2,
      },
    });
    await raw.wrongBookEntry.create({
      data: {
        orgId: org1Id,
        studentId: s1.id,
        questionId: qSubj2.id,
        sourceAnswerId: priorAns.id,
        wrongCount: 1,
        errorTags: [],
        errorCause: 'reading',
        errorCauseBy: 'student',
        errorCauseAt: new Date(),
        status: 'open',
      },
    });

    // ---- 试卷与课后作业 ----
    const paper = await raw.paper.create({
      data: {
        orgId: org1Id,
        creatorId: t1.id,
        name: 'Stage2 · 有理数作业卷',
        type: 'homework',
        totalScore: 30,
        status: 'published',
      },
    });
    objPaperId = Number(paper.id);
    await raw.paperQuestion.createMany({
      data: [
        { orgId: org1Id, paperId: paper.id, questionId: qObj.id, seq: 1, score: 5 },
        { orgId: org1Id, paperId: paper.id, questionId: qNoTag.id, seq: 2, score: 5 },
        { orgId: org1Id, paperId: paper.id, questionId: qSubj.id, seq: 3, score: 10 },
        { orgId: org1Id, paperId: paper.id, questionId: qSubj2.id, seq: 4, score: 10 },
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

  // ================= 工具纯函数回归（D-5 / P1-13 / P1-20 / S-6） =================

  it('D-5 / P1-13 / P1-20 / S-6: 填空公式判定、《53》清洗与答疑 tailKey 隔离符合预期', () => {
    expect(isFormulaText('3.5')).toBe(false);
    expect(isFormulaText('-0.8')).toBe(false);
    expect(isFormulaText('$-0.8$')).toBe(true);
    expect(isFormulaText('\\frac{1}{2}')).toBe(true);
    expect(isFormulaText('见解析')).toBe(true);
    expect(isFormulaText('24:71（或 48:142）')).toBe(true);
    expect(isFormulaText('这是一段长度明显超过三十个有效字符的实验现象叙述性标准答案文本内容')).toBe(true);

    expect(normalizeBlankAnswerPart('$-0.8$')).toBe('-0.8');
    expect(normalizeBlankAnswerPart('$3.5$')).toBe('3.5');
    expect(normalizeBlankAnswerPart('$12$')).toBe('12');
    expect(normalizeBlankAnswerPart('$\\frac{1}{2}$')).toBe('$\\frac{1}{2}$');

    expect(
      renderItemContent({ body: '[图:p026_fig01]', image_summary: '数轴三要素：原点、正方向、单位长度' }),
    ).toBe('数轴三要素：原点、正方向、单位长度');
    expect(renderItemContent({ body: '电路如图 [图:p010_fig02] 所示' })).toBe(
      '电路如图 （见附图） 所示',
    );

    expect(qaTailKey(1, 9, null, 42)).toBe('a7:ai:qa:tail:1:9:kp42');
    expect(qaTailKey(1, 9, undefined, 43)).toBe('a7:ai:qa:tail:1:9:kp43');
    expect(qaTailKey(1, 9, 100, 43)).toBe('a7:ai:qa:tail:1:9:100');
    expect(qaTailKey(1, 9)).toBe('a7:ai:qa:tail:1:9:general');
  });

  // ================= C-1: 《53》图谱元信息与关系边 =================

  it('C-1: GET /kp/graphs 与 /kp/nodes 正确透出《53》meta 扩展字段', async () => {
    const graphsRes = await request(http)
      .get('/api/v1/kp/graphs')
      .set(auth(teacher1Token))
      .expect(200);
    const graphs = graphsRes.body.data as KpGraphDto[];
    expect(graphs.some((g) => g.code === 'math_junior_kb53_v2' && g.nodeCount === 3)).toBe(true);
    expect(graphs.some((g) => g.code === 'physics_junior_kb53_v2' && g.nodeCount === 1)).toBe(true);

    const nodesRes = await request(http)
      .get('/api/v1/kp/nodes')
      .query({ graphId: mathGraphId })
      .set(auth(teacher1Token))
      .expect(200);
    const nodes = nodesRes.body.data as KpNodeDto[];
    expect(nodes).toHaveLength(3);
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

  it('C-1: 学生可只读本机构 /kp/* → 200；跨租户（教师与学生）访问 /kp/nodes & /kp/edges → 404', async () => {
    // 跨租户教师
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

    // 本机构学生只读放行（智学工坊交互式图谱）
    const stuGraphs = (
      await request(http).get('/api/v1/kp/graphs').set(auth(s1Token)).expect(200)
    ).body.data as KpGraphDto[];
    expect(stuGraphs.some((g) => g.code === 'math_junior_kb53_v2')).toBe(true);
    expect(stuGraphs.some((g) => g.code === 'physics_junior_kb53_v2')).toBe(true);

    const stuNodes = (
      await request(http)
        .get('/api/v1/kp/nodes')
        .query({ graphId: mathGraphId })
        .set(auth(s1Token))
        .expect(200)
    ).body.data as KpNodeDto[];
    expect(stuNodes).toHaveLength(3);

    const stuEdges = (
      await request(http)
        .get('/api/v1/kp/edges')
        .query({ graphId: phyGraphId })
        .set(auth(s1Token))
        .expect(200)
    ).body.data as KpEdgeDto[];
    expect(stuEdges).toHaveLength(1);
    expect(stuEdges[0]).toMatchObject({
      fromNodeId: Number(mathNode1Id),
      toNodeId: Number(phyNode1Id),
      crossSubject: true,
    });

    // 跨租户学生：/kp/graphs 不泄露他机构图谱，查他机构 graphId 均 404
    const org2Graphs = (
      await request(http).get('/api/v1/kp/graphs').set(auth(sOrg2Token)).expect(200)
    ).body.data as KpGraphDto[];
    expect(org2Graphs).toEqual([]);

    await request(http)
      .get('/api/v1/kp/nodes')
      .query({ graphId: mathGraphId })
      .set(auth(sOrg2Token))
      .expect(404);
    await request(http)
      .get('/api/v1/kp/edges')
      .query({ graphId: phyGraphId })
      .set(auth(sOrg2Token))
      .expect(404);
  });

  // ================= C-2 & D-6 & D-7: 闪卡冷启动扩展、CAS 幂等与防刷 =================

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

  it('C-2 & D-7: GET /student/flashcards/today 覆盖 quickCheck 与方法摘要播种、按学科年级优先且幂等', async () => {
    const res1 = await request(http)
      .get('/api/v1/student/flashcards/today')
      .query({ limit: 10 })
      .set(auth(s1Token))
      .expect(200);
    const data1 = res1.body.data as TodayFlashcardsDto;
    expect(data1.dueCount).toBe(4);
    expect(data1.cards).toHaveLength(4);
    // 已报读初一数学课优先（前 3 张均为数学，其中 quickCheck 高星级排第一，第 3 张为方法摘要卡）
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
    expect(data1.cards.slice(0, 3).every((c) => c.subject === '数学')).toBe(true);
    expect(data1.cards.some((c) => c.kpCode === 'MATH-KB-01-01-F01')).toBe(true);
    seededCardIds = data1.cards.map((c) => c.id);

    // 再次请求幂等，不重复建卡
    const res2 = await request(http)
      .get('/api/v1/student/flashcards/today')
      .query({ subject: '数学' })
      .set(auth(s1Token))
      .expect(200);
    const data2 = res2.body.data as TodayFlashcardsDto;
    expect(data2.cards).toHaveLength(3);
    expect(data2.cards.every((c) => c.subject === '数学')).toBe(true);
  });

  it('C-2 & D-6: POST /student/flashcards/:id/rate 四档评分更新 FSRS，且同一张卡连续 /rate 两次幂等不翻倍推进', async () => {
    const beforeMs = Date.now();
    // 首张卡评 good → reps=1
    const firstRate = await request(http)
      .post(`/api/v1/student/flashcards/${seededCardIds[0]}/rate`)
      .set(auth(s1Token))
      .send({ rating: 'good' })
      .expect(200);
    const firstBody = firstRate.body.data as RateFlashcardResultDto;
    expect(firstBody.card.reps).toBe(1);
    expect(firstBody.card.stability).toBeGreaterThan(0);
    expect(new Date(firstBody.nextDue).getTime()).toBeGreaterThan(beforeMs + 60_000);

    // ③ 同一张尚未到期的闪卡连续第 2 次 /rate（含并发双发）幂等返回，reps 不翻倍为 2
    const [dup1, dup2] = await Promise.all([
      request(http)
        .post(`/api/v1/student/flashcards/${seededCardIds[0]}/rate`)
        .set(auth(s1Token))
        .send({ rating: 'easy' })
        .expect(200),
      request(http)
        .post(`/api/v1/student/flashcards/${seededCardIds[0]}/rate`)
        .set(auth(s1Token))
        .send({ rating: 'good' })
        .expect(200),
    ]);
    expect((dup1.body.data as RateFlashcardResultDto).card.reps).toBe(1);
    expect((dup2.body.data as RateFlashcardResultDto).card.reps).toBe(1);
    expect((dup1.body.data as RateFlashcardResultDto).nextDue).toBe(firstBody.nextDue);

    // 刷完其余 3 张种子卡
    const restRatings: Array<'easy' | 'hard' | 'good'> = ['easy', 'hard', 'good'];
    for (let i = 1; i < seededCardIds.length; i++) {
      const r = await request(http)
        .post(`/api/v1/student/flashcards/${seededCardIds[i]}/rate`)
        .set(auth(s1Token))
        .send({ rating: restRatings[i - 1] ?? 'good' })
        .expect(200);
      expect((r.body.data as RateFlashcardResultDto).card.reps).toBe(1);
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
    await request(http)
      .post(`/api/v1/student/flashcards/${targetCardId}/rate`)
      .set(auth(sOrg2Token))
      .send({ rating: 'again' })
      .expect(404);
    await request(http)
      .post(`/api/v1/student/flashcards/${targetCardId}/rate`)
      .set(auth(s2Token))
      .send({ rating: 'again' })
      .expect(404);
    await request(http).get('/api/v1/student/flashcards/today').set(auth(teacher1Token)).expect(403);
    await request(http)
      .post('/api/v1/student/flashcards/review-assignment')
      .set(auth(teacher1Token))
      .send({})
      .expect(403);
  });

  // ================= S-3 / C-5 / S-6 / P1-14: 复核错因暂存、防吞学生错因与题面解析图门禁 =================

  it('S-3 & C-5 & S-6: finalize 前复核错因不进错题本、finalize 后入账、改满分与 null 可清除、学生错因不误升级为 teacher', async () => {
    // 1. 开始作答：in_progress 期间题面 figures 必须过滤掉 anchor.target='analysis' 解析图
    const startRes = await request(http)
      .post('/api/v1/student/attempts')
      .set(auth(s1Token))
      .send({ assignmentId: homeworkAssignmentId })
      .expect(200);
    const startDto = startRes.body.data as AttemptDto;
    const attemptId = startDto.id;
    const inProgQObj = startDto.questions.find((q) => q.questionId === qObjId)!;
    expect(inProgQObj.figures).toHaveLength(1);
    expect(inProgQObj.figures[0].anchor?.target).toBe('stem');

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
      .put(`/api/v1/student/attempts/${attemptId}/answers/${qSubj2Id}`)
      .set(auth(s1Token))
      .send({ response: { text: '4-1=3' } })
      .expect(200);

    const submitRes = await request(http)
      .post(`/api/v1/student/attempts/${attemptId}/submit`)
      .set(auth(s1Token))
      .expect(200);
    const submitDto = submitRes.body.data as AttemptDto;
    // 交卷后解析附图才允许下发
    expect(submitDto.questions.find((q) => q.questionId === qObjId)?.figures).toHaveLength(2);

    const [subjAns, subj2Ans] = await Promise.all([
      raw.answer.findFirstOrThrow({
        where: { attemptId: BigInt(attemptId), questionId: BigInt(qSubjId) },
      }),
      raw.answer.findFirstOrThrow({
        where: { attemptId: BigInt(attemptId), questionId: BigInt(qSubj2Id) },
      }),
    ]);
    qSubjAnswerId = Number(subjAns.id);
    qSubj2AnswerId = Number(subj2Ans.id);

    // 2. ① finalize 前教师标错因仅存 GradingRecord，严禁提前写入学生错题本
    await request(http)
      .put(`/api/v1/grading/answers/${qSubjAnswerId}/review`)
      .set(auth(teacher1Token))
      .send({ finalScore: 4, comment: '初审', errorCause: 'concept' })
      .expect(200);

    const stagedDetail = (
      await request(http)
        .get(`/api/v1/grading/answers/${qSubjAnswerId}`)
        .set(auth(teacher1Token))
        .expect(200)
    ).body.data as GradingItemDto;
    expect(stagedDetail.errorCause).toBe('concept');

    const wbBeforeFinalize = (
      await request(http).get('/api/v1/student/wrong-book').set(auth(s1Token)).expect(200)
    ).body.data.items as WrongBookItemDto[];
    expect(wbBeforeFinalize.some((i) => i.questionId === qSubjId)).toBe(false);

    // finalize 前改满分自动清除暂存错因；传 null 亦可显式清除
    await request(http)
      .put(`/api/v1/grading/answers/${qSubjAnswerId}/review`)
      .set(auth(teacher1Token))
      .send({ finalScore: 10, comment: '改满分' })
      .expect(200);
    expect(
      (
        await request(http)
          .get(`/api/v1/grading/answers/${qSubjAnswerId}`)
          .set(auth(teacher1Token))
          .expect(200)
      ).body.data.errorCause,
    ).toBeUndefined();

    await request(http)
      .put(`/api/v1/grading/answers/${qSubjAnswerId}/review`)
      .set(auth(teacher1Token))
      .send({ finalScore: 4, comment: '暂标计算', errorCause: 'calculation' })
      .expect(200);
    await request(http)
      .put(`/api/v1/grading/answers/${qSubjAnswerId}/review`)
      .set(auth(teacher1Token))
      .send({ finalScore: 4, comment: '清空重选', errorCause: null })
      .expect(200);
    expect(
      (
        await request(http)
          .get(`/api/v1/grading/answers/${qSubjAnswerId}`)
          .set(auth(teacher1Token))
          .expect(200)
      ).body.data.errorCause,
    ).toBeUndefined();

    // 最终定稿 qSubj 为 concept
    await request(http)
      .put(`/api/v1/grading/answers/${qSubjAnswerId}/review`)
      .set(auth(teacher1Token))
      .send({ finalScore: 4, comment: '绝对值性质混淆', errorCause: 'concept' })
      .expect(200);

    // 3. ① qSubj2 已有学生自评错因 reading：批改详情放到 studentErrorCause，errorCause 为空；教师仅打分不误升级为 teacher
    const subj2Detail = (
      await request(http)
        .get(`/api/v1/grading/answers/${qSubj2AnswerId}`)
        .set(auth(teacher1Token))
        .expect(200)
    ).body.data as GradingItemDto;
    expect(subj2Detail.errorCause).toBeUndefined();
    expect(subj2Detail.studentErrorCause).toBe('reading');

    const briefBeforeFinalize = (
      await request(http)
        .get(`/api/v1/grading/assignments/${homeworkAssignmentId}/answers`)
        .set(auth(teacher1Token))
        .expect(200)
    ).body.data as GradingAnswerBriefDto[];
    expect(briefBeforeFinalize.find((b) => b.answerId === qSubj2AnswerId)?.errorCause).toBeUndefined();

    await request(http)
      .put(`/api/v1/grading/answers/${qSubj2AnswerId}/review`)
      .set(auth(teacher1Token))
      .send({ finalScore: 5, comment: '距离公式符号错了' })
      .expect(200);

    // 4. finalize 出分后，qSubj 才正式进入学生错题本且带 teacher 错因；qSubj2 仍保持 student 错因
    await request(http)
      .post(`/api/v1/grading/assignments/${homeworkAssignmentId}/finalize`)
      .set(auth(teacher1Token))
      .expect(200);

    const wbAfterFinalize = (
      await request(http).get('/api/v1/student/wrong-book').set(auth(s1Token)).expect(200)
    ).body.data.items as WrongBookItemDto[];
    expect(wbAfterFinalize).toHaveLength(4);

    const wbObj = wbAfterFinalize.find((i) => i.questionId === qObjId)!;
    const wbNoTag = wbAfterFinalize.find((i) => i.questionId === qNoTagId)!;
    const wbSubj = wbAfterFinalize.find((i) => i.questionId === qSubjId)!;
    const wbSubj2 = wbAfterFinalize.find((i) => i.questionId === qSubj2Id)!;

    expect(wbObj.nextReviewAt).toBeTruthy();
    expect(wbSubj.nextReviewAt).toBeTruthy();
    expect(wbSubj2.nextReviewAt).toBeTruthy();
    expect(wbNoTag.nextReviewAt).toBeUndefined();

    expect(wbSubj.errorCause).toBe('concept');
    expect(wbSubj.errorCauseBy).toBe('teacher');
    expect(wbSubj2.errorCause).toBe('reading');
    expect(wbSubj2.errorCauseBy).toBe('student');

    // 学生不可覆盖教师定因的 qSubj（409），但仍可修改自己标注的 qSubj2 与 qObj（200）
    await request(http)
      .put('/api/v1/student/wrong-book/cause')
      .set(auth(s1Token))
      .send({ questionId: qSubjId, cause: 'reading' })
      .expect(409);
    await request(http)
      .put('/api/v1/student/wrong-book/cause')
      .set(auth(s1Token))
      .send({ questionId: qSubj2Id, cause: 'method' })
      .expect(200);
    await request(http)
      .put('/api/v1/student/wrong-book/cause')
      .set(auth(s1Token))
      .send({ questionId: qObjId, cause: 'calculation' })
      .expect(200);

    // 5. ① 已出分(graded)后重审：传 errorCause: null 可清空教师错因；改满分同样清除教师错因
    await request(http)
      .put(`/api/v1/grading/answers/${qSubjAnswerId}/review`)
      .set(auth(teacher1Token))
      .send({ finalScore: 4, comment: '清除错因', errorCause: null })
      .expect(200);
    const wbClearedNull = (
      await request(http).get('/api/v1/student/wrong-book').set(auth(s1Token)).expect(200)
    ).body.data.items as WrongBookItemDto[];
    expect(wbClearedNull.find((i) => i.questionId === qSubjId)?.errorCause).toBeUndefined();
    expect(wbClearedNull.find((i) => i.questionId === qSubjId)?.errorCauseBy).toBeUndefined();

    // 重新标上 concept，再测试已出分改满分清除
    await request(http)
      .put(`/api/v1/grading/answers/${qSubjAnswerId}/review`)
      .set(auth(teacher1Token))
      .send({ finalScore: 4, comment: '重标', errorCause: 'concept' })
      .expect(200);
    await request(http)
      .put(`/api/v1/grading/answers/${qSubjAnswerId}/review`)
      .set(auth(teacher1Token))
      .send({ finalScore: 10, comment: '复核无误改满分' })
      .expect(200);
    const wbClearedFull = (
      await request(http).get('/api/v1/student/wrong-book').set(auth(s1Token)).expect(200)
    ).body.data.items as WrongBookItemDto[];
    expect(wbClearedFull.find((i) => i.questionId === qSubjId)?.errorCause).toBeUndefined();
    expect(
      (
        await request(http)
          .get(`/api/v1/grading/answers/${qSubjAnswerId}`)
          .set(auth(teacher1Token))
          .expect(200)
      ).body.data.errorCause,
    ).toBeUndefined();
  });

  // ================= C-1 & D-7 & P1-14: 先刷完闪卡再生成复考单 + 防同卷连交消错 =================

  it('C-1 & D-7 & P1-14: 错题卡透出选项与题干图；先刷完今日全部闪卡仍能 200 组复考单；同卷交两次不消错、不同两卷答对才 cleared', async () => {
    // 1. P1-14: 今日到期卡片含 3 张 wrong_question 卡，其中客观题卡带 options 且过滤了 analysis 图
    const todayRes = await request(http)
      .get('/api/v1/student/flashcards/today')
      .set(auth(s1Token))
      .expect(200);
    const todayCards = (todayRes.body.data as TodayFlashcardsDto).cards;
    const wqCards = todayCards.filter((c) => c.cardKind === 'wrong_question');
    expect(wqCards).toHaveLength(3);

    const objCard = wqCards.find((c) => c.questionId === qObjId)!;
    expect(objCard.questionType).toBe('single');
    expect(objCard.options?.map((o) => o.label)).toEqual(['A', 'B', 'C', 'D']);
    expect(objCard.figures).toHaveLength(1);
    expect(objCard.figures?.[0].anchor?.target).toBe('stem');

    // 2. ② 先把今日全部到期闪卡逐一 /rate 刷完（此时 due 全部推迟到未来）
    for (const card of todayCards) {
      await request(http)
        .post(`/api/v1/student/flashcards/${card.id}/rate`)
        .set(auth(s1Token))
        .send({ rating: 'good' })
        .expect(200);
    }
    const afterAllRated = await request(http)
      .get('/api/v1/student/flashcards/today')
      .set(auth(s1Token))
      .expect(200);
    expect(afterAllRated.body.data.dueCount).toBe(0);

    // 刷完今日闪卡后立即点「生成今日错题复考单」依然 200 成功组卷，且并发双发幂等复用同张未交卷
    const [r1, r2] = await Promise.all([
      request(http)
        .post('/api/v1/student/flashcards/review-assignment')
        .set(auth(s1Token))
        .send({})
        .expect(200),
      request(http)
        .post('/api/v1/student/flashcards/review-assignment')
        .set(auth(s1Token))
        .send({})
        .expect(200),
    ]);
    const asg1 = r1.body.data as AssignmentDto;
    expect(asg1.kind).toBe('review');
    expect(asg1.scoreCounted).toBe(false);
    expect(asg1.questionCount).toBe(1);
    expect((r2.body.data as AssignmentDto).id).toBe(asg1.id);
    reviewAssignmentId = asg1.id;

    // 3. ④ 同一张复考单连续交两次答对 → correctRedoCount 仅记 1 次，不直接 cleared
    for (let attemptRound = 1; attemptRound <= 2; attemptRound++) {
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

    const entryAfterSameAsg = await raw.wrongBookEntry.findFirstOrThrow({
      where: { studentId: s1Id, questionId: BigInt(qObjId) },
    });
    expect(entryAfterSameAsg.correctRedoCount).toBe(1);
    expect(entryAfterSameAsg.status).toBe('open');

    // 4. ④ 生成第二张不同的复考单并答对交卷 → correctRedoCount 达 2 正式 cleared
    const rSecond = await request(http)
      .post('/api/v1/student/flashcards/review-assignment')
      .set(auth(s1Token))
      .send({})
      .expect(200);
    const asg2 = rSecond.body.data as AssignmentDto;
    expect(asg2.id).not.toBe(reviewAssignmentId);

    const start2 = await request(http)
      .post('/api/v1/student/attempts')
      .set(auth(s1Token))
      .send({ assignmentId: asg2.id })
      .expect(200);
    const atId2 = start2.body.data.id as number;
    await request(http)
      .put(`/api/v1/student/attempts/${atId2}/answers/${qObjId}`)
      .set(auth(s1Token))
      .send({ response: { choice: 'B' } })
      .expect(200);
    await request(http)
      .post(`/api/v1/student/attempts/${atId2}/submit`)
      .set(auth(s1Token))
      .expect(200);

    const entryCleared = await raw.wrongBookEntry.findFirstOrThrow({
      where: { studentId: s1Id, questionId: BigInt(qObjId) },
    });
    expect(entryCleared.correctRedoCount).toBe(2);
    expect(entryCleared.status).toBe('cleared');

    // 5. 客观错题已全部 cleared → 再次生成复考单返回 400
    await request(http)
      .post('/api/v1/student/flashcards/review-assignment')
      .set(auth(s1Token))
      .send({})
      .expect(400);
  });
});
