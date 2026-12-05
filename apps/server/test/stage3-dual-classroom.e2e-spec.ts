/**
 * Stage 3 C-3 验收套件（后端同源双模课、讲题剧本、自学中心防作弊门禁与课堂 WS 控场）：
 * 1. 教师生成知识点双模课 → 校验 8 母版字段、真实实验模板 ID、真题秒测、草稿微调保存与创建者归属门禁
 * 2. 教师发布双模课（已发布修改派生新版本）→ 学生 catalog(total/chapters) & hub（排除在途作业题 + 置空答案/解析图）
 *    → 单题自测 /check：非在途典例返 200 判分与解析，在途未结作业题返 403 防作弊
 * 3. 学生 /ai/qa 携带 kpNodeId/slideSeq/beatSeq 举手追问 → SSE 流式返回 + ai_calls 记账
 * 4. 教师生成并发布讲题剧本（首张必为 problem_3color）→ 学生交卷前调 explainer 返 403 → 交卷出分后返 200
 * 5. 实时课堂 WS：class:join 快照下发 dualLessons → 教师 view_mode 广播与重连保留 → 教师断线超时自动释放 student_free
 * 6. 跨租户 404 全覆盖
 */
import { INestApplication } from '@nestjs/common';
import Redis from 'ioredis';
import type { AddressInfo } from 'net';
import { io as ioc, Socket } from 'socket.io-client';
import request from 'supertest';
import type {
  CheckKpExampleResultDto,
  ClassSnapshot,
  KpLessonDto,
  QuestionExplainerDto,
  SlideGuideStyle,
  SlideTemplateCode,
  StudentKpCatalogItemDto,
  StudentKpChapterSummaryDto,
  StudentKpHubDto,
} from '@jingyun/contracts';
import { hashPassword } from '../src/auth/password.util';
import { createApp, loginStudentById, raw } from './fixtures/setup';

const TEST_PASS = 'Stage3@Pass123';
const ORG1_NAME = 'Stage3同源双模测试机构1';
const ORG2_NAME = 'Stage3跨租户测试机构2';

const VALID_TEMPLATES = new Set<SlideTemplateCode>([
  'hook_prereq',
  'formula_anatomy',
  'split_live_lab',
  'derivation_chain',
  'misconception_duel',
  'problem_3color',
  'active_checkpoint',
  'four_quadrant_summary',
]);
const VALID_GUIDES = new Set<SlideGuideStyle>(['circle', 'laser', 'accent_bar']);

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

describe('Stage 3 · C-3 同源双模课堂、讲题剧本与实时 WS 控场', () => {
  let app: INestApplication;
  let http: any;
  let port: number;
  let redis: Redis;

  let org1Id: bigint;
  let org2Id: bigint;
  let teacher1Token: string;
  let teacher1OtherToken: string;
  let teacher2Token: string;
  let student1Token: string;
  let student2Token: string;

  let mathPrereqNodeId: number;
  let phyNodeId: number;
  let phyNextNodeId: number;
  let lessonId: number;
  let freeExampleQuestionId: number;
  let questionId: number;
  let explainerId: number;
  let homeworkAssignmentId: number;
  let sessionId: number;

  const sockets: Socket[] = [];
  const CLS_PREFIX = process.env.CLS_REDIS_PREFIX ?? 'a6:';
  const prevGraceEnv = process.env.CLS_TEACHER_DISCONNECT_GRACE_MS;

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  const loginTeacher = async (phone: string) => {
    const res = await request(http)
      .post('/api/v1/auth/login')
      .send({ phone, password: TEST_PASS })
      .expect(200);
    return res.body.data.accessToken as string;
  };

  const connectWs = (token: string): Promise<Socket> =>
    new Promise((resolve, reject) => {
      const s = ioc(`http://127.0.0.1:${port}/classroom`, {
        auth: { token },
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
        timeout: 5000,
      });
      s.on('connect', () => {
        sockets.push(s);
        resolve(s);
      });
      s.on('connect_error', (e) => reject(e));
    });

  const emitAck = <T>(s: Socket, event: string, payload: unknown, timeout = 8000): Promise<T> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`ack 超时:${event}`)), timeout);
      s.emit(event, payload, (resp: T) => {
        clearTimeout(timer);
        resolve(resp);
      });
    });

  const waitEvent = <T>(
    s: Socket,
    event: string,
    opts?: { timeout?: number; filter?: (p: T) => boolean },
  ): Promise<T> =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        s.off(event, handler);
        reject(new Error(`等待事件超时:${event}`));
      }, opts?.timeout ?? 8000);
      const handler = (p: T) => {
        if (opts?.filter && !opts.filter(p)) return;
        clearTimeout(timer);
        s.off(event, handler);
        resolve(p);
      };
      s.on(event, handler);
    });

  beforeAll(async () => {
    process.env.CLS_TEACHER_DISCONNECT_GRACE_MS = '350';

    const stale = await raw.org.findMany({
      where: { name: { in: [ORG1_NAME, ORG2_NAME] } },
      select: { id: true },
    });
    for (const o of stale) await cascadeDeleteOrg(o.id);

    app = await createApp();
    await app.listen(0);
    http = app.getHttpServer();
    port = (http.address() as AddressInfo).port;
    redis = new Redis(process.env.REDIS_URL ?? 'redis://127.0.0.1:6379');

    const hash = await hashPassword(TEST_PASS);
    const org1 = await raw.org.create({
      data: {
        name: ORG1_NAME,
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
        name: ORG2_NAME,
        settings: {
          ai: { qaGuideOnly: true, preGrading: false },
          studentHours: { start: '00:00', end: '23:59' },
          deviceBinding: false,
        },
      },
    });
    org2Id = org2.id;

    const [t1, t1Other, s1, t2, s2] = await Promise.all([
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'teacher',
          name: 'S3教师1',
          phone: '13983000001',
          passwordHash: hash,
        },
      }),
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'teacher',
          name: 'S3同机构教师B',
          phone: '13983000002',
          passwordHash: hash,
        },
      }),
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'student',
          name: 'S3学生1',
          phone: '13983000011',
          studentNo: 'S3-S001',
        },
      }),
      raw.user.create({
        data: {
          orgId: org2Id,
          role: 'teacher',
          name: 'S3教师2',
          phone: '13983000021',
          passwordHash: hash,
        },
      }),
      raw.user.create({
        data: {
          orgId: org2Id,
          role: 'student',
          name: 'S3学生2',
          phone: '13983000022',
          studentNo: 'S3-B001',
        },
      }),
    ]);

    const [mathGraph, phyGraph] = await Promise.all([
      raw.kpGraph.create({
        data: {
          orgId: org1Id,
          code: 'math_kb53_v1',
          graphType: 'curriculum_knowledge',
          subject: '数学',
        },
      }),
      raw.kpGraph.create({
        data: {
          orgId: org1Id,
          code: 'physics_kb53_v1',
          graphType: 'curriculum_knowledge',
          subject: '物理',
        },
      }),
    ]);

    const mathPrereq = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: mathGraph.id,
        code: 'MATH-PROP-01',
        name: '正比例关系与体积换算',
        level: 3,
        grade: '初一',
        chapter: '比例与几何',
        summary: '掌握正比例表达与立方厘米到立方米换算。',
      },
    });
    mathPrereqNodeId = Number(mathPrereq.id);

    const phyNode = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: phyGraph.id,
        code: 'PHY-BUOY-02',
        name: '阿基米德原理与浮力计算',
        level: 3,
        grade: '初二',
        chapter: '第十章 浮力',
        section: '10.2',
        summary:
          '浸在液体中的物体所受浮力大小等于它排开液体的重力，公式为 $F_{\\text{浮}}=\\rho_{\\text{液}}gV_{\\text{排}}$。',
        content:
          '1. 阿基米德原理：$F_{\\text{浮}}=G_{\\text{排}}=\\rho_{\\text{液}}gV_{\\text{排}}$。\n2. $V_{\\text{排}}$ 是排开液体的体积，不一定等于物体总体积。\n3. 同样适用于气体中的浮力计算。',
        meta: {
          stars: 5,
          freq: '高频必考',
          aiIntuition: '把物体按进水里时，水面上升挤出去的那部分水的重量，就是水往上托你的浮力大小。',
          imageSummary: '弹簧测力计示数差法与溢水杯实验同屏对比',
          quickCheck: {
            q: '同一物体分别浸没在清水和浓盐水中，哪次受到的浮力更大？',
            a: '浓盐水中浮力更大（因为液体密度更大且排开体积相同）',
          },
          sides: [
            {
              no: 1,
              kind: '误区',
              title: '错把物重当排开液重',
              body: '浮力只与液体密度 $\\rho_{\\text{液}}$ 和排开液体体积 $V_{\\text{排}}$ 有关，与物体自身密度和浸没深度无关。',
            },
            {
              no: 2,
              kind: '点拨',
              title: '区分浸没与漂浮',
              body: '浸没时 $V_{\\text{排}}=V_{\\text{物}}$；漂浮时 $V_{\\text{排}}<V_{\\text{物}}$ 且 $F_{\\text{浮}}=G_{\\text{物}}$。',
            },
          ],
        },
      },
    });
    phyNodeId = Number(phyNode.id);

    const phyNext = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: phyGraph.id,
        code: 'PHY-FLOAT-03',
        name: '物体的浮沉条件及应用',
        level: 3,
        grade: '初二',
        chapter: '第十章 浮力',
        section: '10.3',
        summary: '比较浮力与重力判断物体上浮、悬浮、下沉。',
      },
    });
    phyNextNodeId = Number(phyNext.id);

    await raw.kpEdge.createMany({
      data: [
        {
          orgId: org1Id,
          graphId: phyGraph.id,
          fromNodeId: mathPrereq.id,
          toNodeId: phyNode.id,
          relation: 'prerequisite',
          confidence: 0.92,
          rationale: '体积单位换算与正比例关系是浮力计算的基础',
        },
        {
          orgId: org1Id,
          graphId: phyGraph.id,
          fromNodeId: phyNode.id,
          toNodeId: phyNext.id,
          relation: 'prerequisite',
          confidence: 0.95,
          rationale: '先会算浮力再判浮沉',
        },
      ],
    });

    await raw.masterySnapshot.createMany({
      data: [
        { orgId: org1Id, studentId: s1.id, nodeId: mathPrereq.id, mastery: 85, sampleCount: 6 },
        { orgId: org1Id, studentId: s1.id, nodeId: phyNode.id, mastery: 78, sampleCount: 4 },
      ],
    });

    // 1) 非在途《53》基础典例题（带题干图与解析图，不在任何未结作业中）
    const qFree = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'single',
        stage: '初中',
        subject: '物理',
        chapter: '浮力',
        stemLatex: '同一铁球先后浸没在清水和浓盐水中，在哪种液体中所受浮力更大？（ ）',
        figures: [
          {
            ossKey: `question_figure/${Number(org1Id)}/kb53/phy_stem_demo.jpg`,
            position: 0,
            anchor: { target: 'stem' },
          },
          {
            ossKey: `question_figure/${Number(org1Id)}/kb53/phy_ana_demo.jpg`,
            position: 1,
            anchor: { target: 'analysis' },
          },
        ],
        answer: { choice: 'C' },
        analysisLatex: '浸没时 $V_{\\text{排}}$ 相同，浓盐水密度更大，故在浓盐水中浮力更大。',
        difficulty: 1,
        status: 'published',
      },
    });
    freeExampleQuestionId = Number(qFree.id);
    await raw.questionOption.createMany({
      data: [
        { orgId: org1Id, questionId: qFree.id, label: 'A', contentLatex: '清水中更大', isCorrect: false },
        { orgId: org1Id, questionId: qFree.id, label: 'B', contentLatex: '一样大', isCorrect: false },
        { orgId: org1Id, questionId: qFree.id, label: 'C', contentLatex: '浓盐水中更大', isCorrect: true },
        { orgId: org1Id, questionId: qFree.id, label: 'D', contentLatex: '无法比较', isCorrect: false },
      ],
    });
    await raw.questionTag.create({
      data: { orgId: org1Id, questionId: qFree.id, nodeId: phyNode.id },
    });

    // 2) 在途课后作业题 + 试卷 + 作业
    const q = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'single',
        stage: '初中',
        subject: '物理',
        chapter: '浮力',
        stemLatex:
          '将体积为 $200\\text{cm}^3$ 的实心铁块浸没在水中，下列说法正确的是（$g=10\\text{N/kg}$）（ ）',
        answer: { choice: 'B' },
        analysisLatex:
          '铁块浸没在水中，$V_{\\text{排}}=V_{\\text{物}}=2\\times 10^{-4}\\text{m}^3$，故 $F_{\\text{浮}}=\\rho_{\\text{水}}gV_{\\text{排}}=2\\text{N}$。',
        rubric: [
          { step: 1, desc: '确定浸没时 V排 = V物 并换算为立方米', score: 2 },
          { step: 2, desc: '代入阿基米德公式 F浮 = ρ液 g V排 算出 2N', score: 3 },
        ],
        difficulty: 2,
        status: 'published',
      },
    });
    questionId = Number(q.id);

    await raw.questionOption.createMany({
      data: [
        { orgId: org1Id, questionId: q.id, label: 'A', contentLatex: '$F_{\\text{浮}}=20\\text{N}$', isCorrect: false },
        { orgId: org1Id, questionId: q.id, label: 'B', contentLatex: '$F_{\\text{浮}}=2\\text{N}$', isCorrect: true },
        { orgId: org1Id, questionId: q.id, label: 'C', contentLatex: '$F_{\\text{浮}}=0.2\\text{N}$', isCorrect: false },
        { orgId: org1Id, questionId: q.id, label: 'D', contentLatex: '沉底后不受浮力', isCorrect: false },
      ],
    });
    await raw.questionTag.create({
      data: { orgId: org1Id, questionId: q.id, nodeId: phyNode.id },
    });

    const paper = await raw.paper.create({
      data: {
        orgId: org1Id,
        creatorId: t1.id,
        name: 'S3 浮力课后作业',
        type: 'homework',
        totalScore: 5,
        status: 'published',
      },
    });
    await raw.paperQuestion.create({
      data: { orgId: org1Id, paperId: paper.id, questionId: q.id, seq: 1, score: 5 },
    });

    const course = await raw.course.create({
      data: {
        orgId: org1Id,
        name: 'Stage3 · 初二物理班',
        classType: 'group',
        subject: '物理',
        stage: '初中',
        teacherId: t1.id,
        totalLessons: 1,
        status: 'ongoing',
      },
    });
    await raw.courseStudent.create({
      data: { orgId: org1Id, courseId: course.id, studentId: s1.id, status: 'active' },
    });

    const lesson = await raw.lesson.create({
      data: {
        orgId: org1Id,
        courseId: course.id,
        seq: 1,
        title: 'S3 · 阿基米德原理同源双模课',
        status: 'ready',
        scheduledStart: new Date(Date.now() - 5 * 60_000),
        scheduledEnd: new Date(Date.now() + 45 * 60_000),
        prepChecklist: { lecture: true },
      },
    });
    await raw.lessonSegment.createMany({
      data: [
        {
          orgId: org1Id,
          lessonId: lesson.id,
          seq: 1,
          type: 'lecture',
          durationMin: 20,
          kpNodeId: phyNode.id,
          unitSeq: 1,
          config: {},
        },
        {
          orgId: org1Id,
          lessonId: lesson.id,
          seq: 2,
          type: 'practice',
          durationMin: 15,
          kpNodeId: phyNode.id,
          unitSeq: 1,
          paperId: paper.id,
          config: { ai_guide: true, stuck_alert_min: 3 },
        },
      ],
    });

    const asg = await raw.assignment.create({
      data: {
        orgId: org1Id,
        paperId: paper.id,
        lessonId: lesson.id,
        teacherId: t1.id,
        kind: 'homework',
        target: { courseId: Number(course.id) },
        scoreCounted: true,
      },
    });
    homeworkAssignmentId = Number(asg.id);

    const session = await raw.classSession.create({
      data: {
        orgId: org1Id,
        lessonId: lesson.id,
        status: 'scheduled',
        mode: { guide_only: true, stuck_alert_min: 3, lockdown: false, sync_segments: false },
      },
    });
    sessionId = Number(session.id);

    teacher1Token = await loginTeacher(t1.phone!);
    teacher1OtherToken = await loginTeacher(t1Other.phone!);
    teacher2Token = await loginTeacher(t2.phone!);
    student1Token = await loginStudentById(http, s1.id);
    student2Token = await loginStudentById(http, s2.id);
  }, 60000);

  afterAll(async () => {
    if (prevGraceEnv === undefined) delete process.env.CLS_TEACHER_DISCONNECT_GRACE_MS;
    else process.env.CLS_TEACHER_DISCONNECT_GRACE_MS = prevGraceEnv;

    for (const s of sockets) if (s.connected) s.disconnect();
    await app.close();
    const keys = await redis.keys(`${CLS_PREFIX}cls:${sessionId}*`);
    if (keys.length) await redis.del(...keys);
    const checkedKeys = await redis.keys(`kp:ex:checked:${Number(org1Id)}:*`);
    if (checkedKeys.length) await redis.del(...checkedKeys);
    await cascadeDeleteOrg(org1Id);
    await cascadeDeleteOrg(org2Id);
    await redis.quit();
    await raw.$disconnect();
  }, 60000);

  it('1. 教师生成双模课（8母版/真题秒测/真实实验ID/草稿微调保存与创建者归属403）+ 学生未发布不可见', async () => {
    const genRes = await request(http)
      .post(`/api/v1/lecture/kp-nodes/${phyNodeId}/generate`)
      .set(auth(teacher1Token))
      .send({ defaultSkin: 'paper', focusNote: '重点区分浸没和漂浮时的 V排' })
      .expect(200);

    const lesson = genRes.body.data as KpLessonDto;
    lessonId = lesson.id;
    expect(lesson.kpNodeId).toBe(phyNodeId);
    expect(lesson.status).toBe('draft');
    expect(lesson.version).toBe(1);
    expect(lesson.defaultSkin).toBe('paper');

    const { script } = lesson;
    expect(script.version).toBe(1);
    expect(script.kind).toBe('kp_lesson');
    expect(script.source).toBe('template');
    expect(script.subject).toBe('物理');
    expect(script.slides.length).toBeGreaterThanOrEqual(5);

    const templates = script.slides.map((s) => s.template);
    expect(templates[0]).toBe('hook_prereq');
    expect(templates).toContain('split_live_lab');
    expect(templates).toContain('misconception_duel');
    expect(templates).toContain('active_checkpoint'); // 挂载真实已发布客观例题触发秒测
    expect(templates[templates.length - 1]).toBe('four_quadrant_summary');

    const labSlide = script.slides.find((s) => s.template === 'split_live_lab')!;
    expect(labSlide.anim?.templateId).toBe('phys-buoyancy-archimedes');
    expect(labSlide.anim?.stepByBeat).toEqual([0, 4, 10]);

    const hookSlide = script.slides[0];
    expect(
      hookSlide.prereqChips?.some((c) => c.nodeId === mathPrereqNodeId && c.crossSubject),
    ).toBe(true);

    // 秒测页使用真实客观题选项，不含伪造干扰项
    const cpSlide = script.slides.find((s) => s.template === 'active_checkpoint')!;
    expect(cpSlide.checkpoint?.options).toHaveLength(4);
    expect(cpSlide.checkpoint?.correctLabel).toBe('C');
    expect(
      cpSlide.checkpoint?.options.some((o) => o.contentLatex.includes('结论相反的常见误判')),
    ).toBe(false);

    for (const s of script.slides) {
      expect(VALID_TEMPLATES.has(s.template)).toBe(true);
      expect(s.blocks.length).toBeGreaterThan(0);
      expect(s.beats.length).toBeGreaterThan(0);
      for (const bt of s.beats) {
        expect(VALID_GUIDES.has(bt.guideStyle!)).toBe(true);
        expect(bt.boardCard).toBeDefined();
        expect(bt.boardCard.bodyLatex.length).toBeGreaterThan(0);
      }
    }

    // 草稿微调保存 PUT /lecture/kp-lessons/:id：创建者 200，同机构非创建者教师 403
    const saveDraftRes = await request(http)
      .put(`/api/v1/lecture/kp-lessons/${lessonId}`)
      .set(auth(teacher1Token))
      .send({ title: '阿基米德原理 · 草稿微调版', defaultSkin: 'paper' })
      .expect(200);
    expect((saveDraftRes.body.data as KpLessonDto).status).toBe('draft');
    expect((saveDraftRes.body.data as KpLessonDto).title).toBe('阿基米德原理 · 草稿微调版');

    await request(http)
      .put(`/api/v1/lecture/kp-lessons/${lessonId}`)
      .set(auth(teacher1OtherToken))
      .send({ title: '越权修改' })
      .expect(403);

    await request(http)
      .put(`/api/v1/lecture/kp-lessons/${lessonId}/publish`)
      .set(auth(teacher1OtherToken))
      .send({})
      .expect(403);

    // ai_calls 已记账 feature='lecture'
    const lectureCalls = await raw.aiCall.count({
      where: { orgId: org1Id, feature: 'lecture' },
    });
    expect(lectureCalls).toBeGreaterThanOrEqual(1);

    // 教师 GET /lecture/kp-nodes/:nodeId 与 preview=true 可读草稿
    const tRead = await request(http)
      .get(`/api/v1/lecture/kp-nodes/${phyNodeId}`)
      .set(auth(teacher1Token))
      .expect(200);
    expect(tRead.body.data.lesson?.id).toBe(lessonId);

    const tPreview = await request(http)
      .get(`/api/v1/student/kp/${phyNodeId}/hub?preview=true`)
      .set(auth(teacher1Token))
      .expect(200);
    expect((tPreview.body.data as StudentKpHubDto).lesson?.id).toBe(lessonId);

    // 未发布前学生端 hub.lesson 为 null
    const sHubDraft = await request(http)
      .get(`/api/v1/student/kp/${phyNodeId}/hub`)
      .set(auth(student1Token))
      .expect(200);
    expect((sHubDraft.body.data as StudentKpHubDto).lesson).toBeNull();
  });

  it('2. 教师发布双模课 → 学生 catalog & hub 排除在途作业题并置空答案，/check 单题自测 200 且在途题 403', async () => {
    const pubRes = await request(http)
      .put(`/api/v1/lecture/kp-lessons/${lessonId}/publish`)
      .set(auth(teacher1Token))
      .send({ defaultSkin: 'chalk', title: '阿基米德原理 · 精品双模课' })
      .expect(200);

    const pub = pubRes.body.data as KpLessonDto;
    expect(pub.status).toBe('published');
    expect(pub.version).toBe(1);
    expect(pub.publishedAt).toBeTruthy();
    expect(pub.defaultSkin).toBe('chalk');
    expect(pub.title).toBe('阿基米德原理 · 精品双模课');

    // 对已发布双模课再次发布修改 → 新建 version=2，不原地篡改历史 v1
    const pubV2Res = await request(http)
      .put(`/api/v1/lecture/kp-lessons/${lessonId}/publish`)
      .set(auth(teacher1Token))
      .send({ defaultSkin: 'chalk', title: '阿基米德原理 · 精品双模课 v2' })
      .expect(200);
    const pubV2 = pubV2Res.body.data as KpLessonDto;
    expect(pubV2.version).toBe(2);
    expect(pubV2.id).not.toBe(lessonId);
    lessonId = pubV2.id;

    // 学生目录支持 grade/chapter/chapters/total
    const catRes = await request(http)
      .get('/api/v1/student/kp/catalog?subject=物理&grade=初二&keyword=阿基米德')
      .set(auth(student1Token))
      .expect(200);
    expect(catRes.body.data.subjects).toContain('物理');
    expect(catRes.body.data.total).toBeGreaterThanOrEqual(1);
    const chapters = catRes.body.data.chapters as StudentKpChapterSummaryDto[];
    expect(chapters.some((c) => c.chapter === '第十章 浮力' && c.count >= 2)).toBe(true);

    const items = catRes.body.data.items as StudentKpCatalogItemDto[];
    const item = items.find((i) => i.nodeId === phyNodeId);
    expect(item).toBeDefined();
    expect(item!.hasPublishedLesson).toBe(true);
    expect(item!.stars).toBe(5);
    expect(item!.mastery).toBe(78);

    // 学生 hub：排除在途作业题 questionId，仅返回非在途典例 freeExampleQuestionId，且答案/解析/解析图置空
    const hubRes = await request(http)
      .get(`/api/v1/student/kp/${phyNodeId}/hub`)
      .set(auth(student1Token))
      .expect(200);
    const hub = hubRes.body.data as StudentKpHubDto;
    expect(hub.lesson?.id).toBe(lessonId);
    expect(hub.lesson?.status).toBe('published');
    expect(hub.mastery).toBe(78);
    expect(hub.prereqs).toHaveLength(1);
    expect(hub.prereqs[0]).toMatchObject({
      nodeId: mathPrereqNodeId,
      crossSubject: true,
      mastery: 85,
    });
    expect(hub.nextNodes).toHaveLength(1);
    expect(hub.nextNodes[0].nodeId).toBe(phyNextNodeId);

    expect(hub.examples.some((ex) => ex.questionId === questionId)).toBe(false);
    expect(hub.examples).toHaveLength(1);
    expect(hub.examples[0].questionId).toBe(freeExampleQuestionId);
    expect(hub.examples[0].correctAnswer).toBeNull();
    expect(hub.examples[0].analysisLatex).toBeNull();
    expect(hub.examples[0].figures.every((f) => f.anchor?.target !== 'analysis')).toBe(true);

    // 非在途典例生成并发布讲题剧本：自测前 403 拦截 → /check 自测 200 → 自测后 200 返回已发布讲解 → 跨租户仍 404
    const freeExpGenRes = await request(http)
      .post(`/api/v1/lecture/questions/${freeExampleQuestionId}/generate`)
      .set(auth(teacher1Token))
      .send({ defaultSkin: 'academic' })
      .expect(200);
    const freeExplainerId = (freeExpGenRes.body.data as QuestionExplainerDto).id;

    await request(http)
      .put(`/api/v1/lecture/question-explainers/${freeExplainerId}/publish`)
      .set(auth(teacher1Token))
      .send({})
      .expect(200);

    await request(http)
      .get(`/api/v1/student/questions/${freeExampleQuestionId}/explainer`)
      .set(auth(student1Token))
      .expect(403);

    // 非在途典例调用 /check 自测 → 200 返回判分、标准答案、解析与解析图
    const checkOkRes = await request(http)
      .post(`/api/v1/student/kp/${phyNodeId}/examples/${freeExampleQuestionId}/check`)
      .set(auth(student1Token))
      .send({ response: { choice: 'C' } })
      .expect(200);
    const checkOk = checkOkRes.body.data as CheckKpExampleResultDto;
    expect(checkOk.questionId).toBe(freeExampleQuestionId);
    expect(checkOk.judged).toBe(true);
    expect(checkOk.isCorrect).toBe(true);
    expect(checkOk.correctAnswer).toEqual({ choice: 'C' });
    expect(checkOk.analysisLatex).toContain('浓盐水');
    expect(checkOk.analysisFigures).toHaveLength(1);

    // 自测完成后，非在途典例解锁已发布双模讲解 → 200
    const freeExpAfterRes = await request(http)
      .get(`/api/v1/student/questions/${freeExampleQuestionId}/explainer`)
      .set(auth(student1Token))
      .expect(200);
    expect(freeExpAfterRes.body.data.explainer?.id).toBe(freeExplainerId);
    expect(freeExpAfterRes.body.data.explainer?.status).toBe('published');
    expect(freeExpAfterRes.body.data.explainer?.script.slides[0].template).toBe('problem_3color');

    // 跨租户学生访问该非在途典例双模讲解 → 仍返 404
    await request(http)
      .get(`/api/v1/student/questions/${freeExampleQuestionId}/explainer`)
      .set(auth(student2Token))
      .expect(404);

    // 在途未完结作业题调用 /check → 403 防作弊拦截
    await request(http)
      .post(`/api/v1/student/kp/${phyNodeId}/examples/${questionId}/check`)
      .set(auth(student1Token))
      .send({ response: { choice: 'B' } })
      .expect(403);
  });

  it('3. 学生 /ai/qa 携带双模课上下文（kpNodeId/slideSeq/beatSeq）举手追问 SSE 正常返回', async () => {
    const res = await request(http)
      .post('/api/v1/ai/qa')
      .set(auth(student1Token))
      .send({
        kpNodeId: phyNodeId,
        slideSeq: 2,
        beatSeq: 1,
        message: '为什么排开液体体积不一定等于物体总体积？',
      })
      .expect(200);

    expect(res.headers['content-type']).toContain('text/event-stream');
    expect(res.text).toContain('event: delta');
    expect(res.text).toContain('event: done');
  });

  it('4. 讲题剧本生成/发布（首张 problem_3color）+ 学生交卷前 403 防作弊 → 交卷出分后 200', async () => {
    const genRes = await request(http)
      .post(`/api/v1/lecture/questions/${questionId}/generate`)
      .set(auth(teacher1Token))
      .send({ defaultSkin: 'academic' })
      .expect(200);
    const draftExp = genRes.body.data as QuestionExplainerDto;
    explainerId = draftExp.id;
    expect(draftExp.status).toBe('draft');
    expect(draftExp.script.kind).toBe('question_explainer');
    expect(draftExp.script.source).toBe('template');
    expect(draftExp.script.slides[0].template).toBe('problem_3color');
    expect(draftExp.script.slides[0].blocks[0].marks?.length).toBeGreaterThan(0);

    const pubRes = await request(http)
      .put(`/api/v1/lecture/question-explainers/${explainerId}/publish`)
      .set(auth(teacher1Token))
      .send({})
      .expect(200);
    expect((pubRes.body.data as QuestionExplainerDto).status).toBe('published');

    // 教师随时可预览
    const tView = await request(http)
      .get(`/api/v1/student/questions/${questionId}/explainer`)
      .set(auth(teacher1Token))
      .expect(200);
    expect(tView.body.data.explainer?.id).toBe(explainerId);

    // 学生未交卷前被防作弊拦截 → 403
    await request(http)
      .get(`/api/v1/student/questions/${questionId}/explainer`)
      .set(auth(student1Token))
      .expect(403);

    // 学生开答并交卷（客观题自动 finalize 出分为 graded）
    const startRes = await request(http)
      .post('/api/v1/student/attempts')
      .set(auth(student1Token))
      .send({ assignmentId: homeworkAssignmentId })
      .expect(200);
    const attemptId = startRes.body.data.id as number;

    await request(http)
      .put(`/api/v1/student/attempts/${attemptId}/answers/${questionId}`)
      .set(auth(student1Token))
      .send({ response: { choice: 'B' } })
      .expect(200);

    await request(http)
      .post(`/api/v1/student/attempts/${attemptId}/submit`)
      .set(auth(student1Token))
      .send({})
      .expect(200);

    // 交卷出分后再次拉取 → 200 返回完整讲题剧本
    const sView = await request(http)
      .get(`/api/v1/student/questions/${questionId}/explainer`)
      .set(auth(student1Token))
      .expect(200);
    expect(sView.body.data.explainer?.id).toBe(explainerId);
    expect(sView.body.data.explainer?.script.slides[0].template).toBe('problem_3color');
  });

  it('5. 实时课堂 WS：class:join 快照携带 dualLessons + 教师 view_mode 同步 + 教师断线超时自动释放跟随锁', async () => {
    const stuSock = await connectWs(student1Token);
    const snap1 = await emitAck<ClassSnapshot>(stuSock, 'class:join', { sessionId });

    expect(Array.isArray(snap1.dualLessons)).toBe(true);
    expect(snap1.dualLessons).toHaveLength(1);
    expect(snap1.dualLessons![0].segmentSeq).toBe(1);
    expect(snap1.dualLessons![0].kpNodeId).toBe(phyNodeId);
    expect(snap1.dualLessons![0].script.kind).toBe('kp_lesson');

    const teacherSock = await connectWs(teacher1Token);
    await emitAck<ClassSnapshot>(teacherSock, 'class:join', { sessionId });

    const modeEvtP = waitEvent<{
      action: string;
      viewMode?: string;
      viewPolicy?: string;
      slideSeq?: number;
      beatSeq?: number;
    }>(stuSock, 'class:control', { filter: (c) => c.action === 'view_mode' });

    teacherSock.emit('class:control', {
      action: 'view_mode',
      viewMode: 'board',
      viewPolicy: 'follow_teacher',
      slideSeq: 2,
      beatSeq: 1,
    });

    const evt = await modeEvtP;
    expect(evt).toEqual({
      action: 'view_mode',
      viewMode: 'board',
      viewPolicy: 'follow_teacher',
      slideSeq: 2,
      beatSeq: 1,
    });

    // 学生断线重连后 snapshot.session.mode 保留 viewMode/viewPolicy/slideSeq/beatSeq
    stuSock.disconnect();
    const stuSock2 = await connectWs(student1Token);
    const snap2 = await emitAck<ClassSnapshot>(stuSock2, 'class:join', { sessionId });
    expect(snap2.session.mode.viewMode).toBe('board');
    expect(snap2.session.mode.viewPolicy).toBe('follow_teacher');
    expect(snap2.session.mode.slideSeq).toBe(2);
    expect(snap2.session.mode.beatSeq).toBe(1);

    // 教师掉线且宽限期内未重连 → 自动降级为 student_free 并广播
    const autoUnlockP = waitEvent<{
      action: string;
      viewMode?: string;
      viewPolicy?: string;
      slideSeq?: number;
      beatSeq?: number;
    }>(stuSock2, 'class:control', {
      timeout: 3000,
      filter: (c) => c.action === 'view_mode' && c.viewPolicy === 'student_free',
    });
    teacherSock.disconnect();

    const unlockedEvt = await autoUnlockP;
    expect(unlockedEvt).toEqual({
      action: 'view_mode',
      viewMode: 'board',
      viewPolicy: 'student_free',
      slideSeq: 2,
      beatSeq: 1,
    });
  });

  it('6. 跨租户 404 全覆盖：org2 访问 org1 的 nodeId/lessonId/questionId/explainerId 全返 404', async () => {
    await request(http)
      .get(`/api/v1/lecture/kp-nodes/${phyNodeId}`)
      .set(auth(teacher2Token))
      .expect(404);

    await request(http)
      .post(`/api/v1/lecture/kp-nodes/${phyNodeId}/generate`)
      .set(auth(teacher2Token))
      .send({})
      .expect(404);

    await request(http)
      .put(`/api/v1/lecture/kp-lessons/${lessonId}`)
      .set(auth(teacher2Token))
      .send({})
      .expect(404);

    await request(http)
      .put(`/api/v1/lecture/kp-lessons/${lessonId}/publish`)
      .set(auth(teacher2Token))
      .send({})
      .expect(404);

    await request(http)
      .get(`/api/v1/lecture/questions/${questionId}`)
      .set(auth(teacher2Token))
      .expect(404);

    await request(http)
      .post(`/api/v1/lecture/questions/${questionId}/generate`)
      .set(auth(teacher2Token))
      .send({})
      .expect(404);

    await request(http)
      .put(`/api/v1/lecture/question-explainers/${explainerId}/publish`)
      .set(auth(teacher2Token))
      .send({})
      .expect(404);

    await request(http)
      .get(`/api/v1/student/kp/${phyNodeId}/hub`)
      .set(auth(student2Token))
      .expect(404);

    await request(http)
      .post(`/api/v1/student/kp/${phyNodeId}/examples/${freeExampleQuestionId}/check`)
      .set(auth(student2Token))
      .send({})
      .expect(404);

    await request(http)
      .get(`/api/v1/student/kp/${phyNodeId}/hub?preview=true`)
      .set(auth(teacher2Token))
      .expect(404);

    await request(http)
      .get(`/api/v1/student/questions/${questionId}/explainer`)
      .set(auth(student2Token))
      .expect(404);

    await request(http)
      .get(`/api/v1/student/questions/${questionId}/explainer`)
      .set(auth(teacher2Token))
      .expect(404);
  });
});
