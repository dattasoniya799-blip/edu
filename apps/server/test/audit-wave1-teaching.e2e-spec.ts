/**
 * Wave 1 · 教学闭环审计修复综合验收套件 (audit-wave1-teaching.e2e-spec.ts):
 * 1. 纯函数与引擎回归:
 *    - normalizeBlank: FormulaKeypad / LaTeX / Unicode 等价归一 (°/%/±/×/÷/:/-/π/\frac{a}{b})
 *    - isFormulaText: 开放性填空「合理即可」「答案不唯一」转人工复核
 *    - clipSafeLatex & LectureScriptBuilder: 不切断 $...$/{...}/<table>，circleSnippet 包裹 $...$，&nbsp; 不误拆行
 *    - bullConnection: 支持 decodeURIComponent(password)、username、db 与 rediss:// TLS
 *    - Graph-CAT: 0 题未测前置节点保持 untested，绝不冒充 rootGaps 或进入 recommendedPath
 * 2. 题库插图归属 & 作答未交卷解析/参考/评分图全剥离:
 *    - QuestionService.validateFigures 拦截跨租户/异用途/路径穿越 ossKey
 *    - AttemptService in_progress 剥离 analysis/reference/rubric 插图，交卷后恢复
 * 3. 学生端统一防作弊 & 诊断范围隔离:
 *    - /check 空作答拦截 400(防白嫖答案)
 *    - 活跃 DiagnosisSession 待测题纳入 inFlight 保护(/check 403、错题本置空解析、闪卡脱敏背面)
 *    - 0 答切换诊断范围自动删除空会话(不留假 completed)
 *    - 未开答 wrong_redo/correction 与缺勤 in_class 不封死诊断抽题；consolidation 二刷 in_progress 实时封锁
 * 4. 公式填空批改满分兜底 & 错题/试卷库净化 & 本地课件预览安全头:
 *    - GET /grading/answers/:id 保持 GRADING_ITEM_KEYS 严格一致，无 rubric 公式填空自动合成单步卷面满分 rubric
 *    - 同一张 correction 订正单连续提交两次仅累计 1 次 correctRedoCount，不直接 cleared
 *    - GET /papers 自动排除 wrong_redo / review / 自动「订正 · ...」卷及学生建卷，保留教师组卷
 *    - 双模课并发双击 generate 互斥复用，不双倍计费、不报 409
 *    - GET /student/resources/local/:token 对规范课件返回真实 MIME + nosniff + HTML CSP sandbox
 * 5. 实时课堂(ClassroomGateway & ClassroomService)高可靠运行:
 *    - 未 join 先发 class:heartbeat 静默忽略不抛 exception
 *    - 并发 class:join 单飞锁 + 开课(live)首答前随堂练题即纳入防作弊保护 + 48h 滚动 TTL
 *    - 多标签页同生断连不误标 offline/leaveAt
 *    - class:control {action:'end'} 先完成课后作业创建再广播 end，学生收到广播即见课后作业
 */
import { ConfigService } from '@nestjs/config';
import { INestApplication } from '@nestjs/common';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import Redis from 'ioredis';
import type { AddressInfo } from 'net';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { io as ioc, Socket } from 'socket.io-client';
import request from 'supertest';
import type {
  AssignmentDto,
  AttemptDto,
  ClassSnapshot,
  DiagnosisNextStateDto,
  GradingItemDto,
  KpLessonDto,
  PaperDto,
  TodayFlashcardsDto,
  WrongBookItemDto,
} from '@jingyun/contracts';

const UPLOAD_ROOT = mkdtempSync(join(tmpdir(), 'jingyun-audit-w1-'));
process.env.UPLOAD_ROOT = UPLOAD_ROOT;

import { stripReasoningTraces } from '../src/ai/llm/llm-gateway.service';
import { redactUpstreamError } from '../src/ai/llm/providers/openai-sse';
import { normalizeBlank } from '../src/attempt/attempt.service';
import { hashPassword } from '../src/auth/password.util';
import { maskSensitive } from '../src/common/logging/mask';
import {
  buildGraphTopology,
  buildNodeStates,
  buildRecommendedPath,
  buildRootGaps,
  initPosterior,
  updatePosterior,
} from '../src/diagnosis/graph-cat.engine';
import { isFormulaText } from '../src/grading/formula-blank.util';
import { bullConnection } from '../src/grading/queue.util';
import { clipSafeLatex } from '../src/lecture/lecture-script.builder';
import { createApp, loginStudentById, raw } from './fixtures/setup';

const TEST_PASS = 'Wave1@Pass123';
const ORG1_NAME = 'Wave1教学闭环审计机构1';
const ORG2_NAME = 'Wave1教学闭环审计机构2';

const GRADING_ITEM_KEYS = [
  'answerId',
  'studentId',
  'studentName',
  'questionId',
  'stemLatex',
  'rubric',
  'photoUrl',
  'textResponse',
  'aiScore',
  'aiSteps',
  'aiErrorTags',
  'finalScore',
  'comment',
];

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
  await raw.resource.deleteMany({ where: { orgId } });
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

describe('Audit Wave 1 · 后端防作弊、批改兜底、判分归一与实时课堂闭环', () => {
  let app: INestApplication;
  let http: any;
  let port: number;
  let redis: Redis;

  let org1Id: bigint;
  let org2Id: bigint;
  let teacher1Id: bigint;
  let student1Id: bigint;
  let student2Id: bigint;
  let teacher1Token: string;
  let student1Token: string;
  let student2Token: string;

  let courseId: bigint;
  let kpNode1Id: number;
  let kpNode2Id: number;
  let qSingle1Id: number;
  let qBlankDegId: number;
  let qFormulaBlankId: number;
  let qLivePracticeId: number;
  let teacherPaperId: number;
  let liveSessionId: number;
  let liveLessonId: bigint;
  let htmlResourceId: number;
  let pdfResourceId: number;

  const sockets: Socket[] = [];
  const CLS_PREFIX = process.env.CLS_REDIS_PREFIX ?? 'a6:';
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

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
      const timer = setTimeout(() => reject(new Error(`ack timeout: ${event}`)), timeout);
      s.emit(event, payload, (resp: T) => {
        clearTimeout(timer);
        resolve(resp);
      });
    });

  beforeAll(async () => {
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
    org1Id = org1.id;
    org2Id = org2.id;

    const t1 = await raw.user.create({
      data: {
        orgId: org1Id,
        role: 'teacher',
        name: 'W1教师',
        phone: '13989100001',
        passwordHash: hash,
      },
    });
    const s1 = await raw.user.create({
      data: {
        orgId: org1Id,
        role: 'student',
        name: 'W1学生一',
        phone: '13989100011',
        studentNo: 'W1-S001',
        profile: { grade: '初二' },
      },
    });
    const s2 = await raw.user.create({
      data: {
        orgId: org1Id,
        role: 'student',
        name: 'W1学生二',
        phone: '13989100012',
        studentNo: 'W1-S002',
        profile: { grade: '初二' },
      },
    });
    teacher1Id = t1.id;
    student1Id = s1.id;
    student2Id = s2.id;

    const course = await raw.course.create({
      data: {
        orgId: org1Id,
        name: 'W1 · 初二几何物理综合班',
        classType: 'group',
        subject: '数学',
        stage: '初中',
        teacherId: t1.id,
        totalLessons: 2,
        status: 'ongoing',
      },
    });
    courseId = course.id;
    await raw.courseStudent.createMany({
      data: [
        { orgId: org1Id, courseId, studentId: s1.id, status: 'active' },
        { orgId: org1Id, courseId, studentId: s2.id, status: 'active' },
      ],
    });

    const graph = await raw.kpGraph.create({
      data: {
        orgId: org1Id,
        code: 'math_junior_kb53_w1',
        graphType: 'curriculum_knowledge',
        subject: '数学',
      },
    });
    const n1 = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: graph.id,
        code: 'W1-M-K01',
        name: '勾股定理与特殊角',
        level: 3,
        category: 'kp',
        grade: '初二',
        chapter: '第十七章 勾股定理',
        summary: '直角三角形两直角边平方和等于斜边平方：$a^2+b^2=c^2$。',
        content: '1.&nbsp;核心公式 $a^2+b^2=c^2$；2.&nbsp;适用直角三角形。',
        meta: { stars: 5, quickCheck: { q: '直角边 3 和 4 的斜边长？', a: '5' } },
      },
    });
    const n2 = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: graph.id,
        code: 'W1-M-K02',
        name: '平行四边形性质',
        level: 3,
        category: 'kp',
        grade: '初二',
        chapter: '第十八章 平行四边形',
        summary: '平行四边形对边相等、对角相等。',
      },
    });
    kpNode1Id = Number(n1.id);
    kpNode2Id = Number(n2.id);

    // Q1: 带题干/解析/参考/评分细则 4 类插图的单选母题(挂 n1)
    const q1 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'single',
        stage: '初中',
        subject: '数学',
        chapter: '第十七章 勾股定理',
        stemLatex: '直角边为 $3$ 和 $4$ 的直角三角形斜边长为（  ）',
        figures: [
          { ossKey: `question_figure/${Number(org1Id)}/w1/stem.png`, position: 1, anchor: { target: 'stem' } },
          { ossKey: `question_figure/${Number(org1Id)}/w1/ana.png`, position: 2, anchor: { target: 'analysis' } },
          { ossKey: `question_figure/${Number(org1Id)}/w1/ref.png`, position: 3, anchor: { target: 'reference' } },
          { ossKey: `question_figure/${Number(org1Id)}/w1/rub.png`, position: 4, anchor: { target: 'rubric', ref: '1' } },
        ],
        answer: { choice: 'C' },
        analysisLatex: '由勾股定理 $\\sqrt{3^2+4^2}=5$。',
        analysisBriefLatex: '勾股数 3-4-5。',
        status: 'published',
        options: {
          create: [
            { orgId: org1Id, label: 'A', contentLatex: '$3$', isCorrect: false },
            { orgId: org1Id, label: 'B', contentLatex: '$4$', isCorrect: false },
            { orgId: org1Id, label: 'C', contentLatex: '$5$', isCorrect: true },
            { orgId: org1Id, label: 'D', contentLatex: '$7$', isCorrect: false },
          ],
        },
        tags: { create: [{ orgId: org1Id, nodeId: n1.id }] },
      },
    });
    qSingle1Id = Number(q1.id);

    // Q2: 客观角度填空题(参考答案 45°，验证学生输入 $45^{\circ}$ 即时判对，挂 n2)
    const q2 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'blank',
        stage: '初中',
        subject: '数学',
        chapter: '第十八章 平行四边形',
        stemLatex: '等腰直角三角形底角度数为 ____。',
        answer: { texts: ['45°'] },
        analysisLatex: '底角为 $45^{\\circ}$。',
        status: 'published',
        tags: { create: [{ orgId: org1Id, nodeId: n2.id }] },
      },
    });
    qBlankDegId = Number(q2.id);

    // Q3: 公式填空题(无 rubric，验证批改详情合成单步满分 rubric 且不破坏 GRADING_ITEM_KEYS)
    const q3 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'blank',
        stage: '初中',
        subject: '数学',
        chapter: '第十七章 勾股定理',
        stemLatex: '边长为 $1$ 的正方形对角线长为 ____。',
        answer: { texts: ['\\sqrt{2}'] },
        rubric: [],
        analysisLatex: '对角线为 $\\sqrt{1^2+1^2}=\\sqrt{2}$。',
        status: 'published',
        tags: { create: [{ orgId: org1Id, nodeId: n1.id }] },
      },
    });
    qFormulaBlankId = Number(q3.id);

    // Q4: 挂在课堂随堂练中的单选题(验证课堂变 live 后首答前即纳入防作弊保护)
    const q4 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'single',
        stage: '初中',
        subject: '数学',
        chapter: '第十七章 勾股定理',
        stemLatex: '下列各组数是勾股数的是（  ）',
        answer: { choice: 'B' },
        analysisLatex: '$6^2+8^2=10^2$。',
        status: 'published',
        options: {
          create: [
            { orgId: org1Id, label: 'A', contentLatex: '1, 2, 3', isCorrect: false },
            { orgId: org1Id, label: 'B', contentLatex: '6, 8, 10', isCorrect: true },
          ],
        },
        tags: { create: [{ orgId: org1Id, nodeId: n1.id }] },
      },
    });
    qLivePracticeId = Number(q4.id);

    // 教师创建的正式试卷 + 随堂练卷 + 课件资源
    const hwPaper = await raw.paper.create({
      data: {
        orgId: org1Id,
        creatorId: t1.id,
        name: 'W1 · 教师正式作业卷',
        type: 'homework',
        totalScore: 16,
        status: 'published',
      },
    });
    teacherPaperId = Number(hwPaper.id);
    await raw.paperQuestion.createMany({
      data: [
        { orgId: org1Id, paperId: hwPaper.id, questionId: q1.id, seq: 1, score: 5 },
        { orgId: org1Id, paperId: hwPaper.id, questionId: q2.id, seq: 2, score: 5 },
        { orgId: org1Id, paperId: hwPaper.id, questionId: q3.id, seq: 3, score: 6 },
      ],
    });

    const livePracticePaper = await raw.paper.create({
      data: {
        orgId: org1Id,
        creatorId: t1.id,
        name: 'W1 · 随堂练习卷',
        type: 'practice',
        totalScore: 5,
        status: 'published',
      },
    });
    await raw.paperQuestion.create({
      data: { orgId: org1Id, paperId: livePracticePaper.id, questionId: q4.id, seq: 1, score: 5 },
    });

    const htmlKey = `resource/${Number(org1Id)}/202611/lab.html`;
    const pdfKey = `resource/${Number(org1Id)}/202611/notes.pdf`;
    for (const [k, content] of [
      [htmlKey, '<!doctype html><html><body>W1 Interactive</body></html>'],
      [pdfKey, '%PDF-1.4 W1 PDF sample'],
    ] as const) {
      const target = join(UPLOAD_ROOT, k);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
    }

    const htmlRes = await raw.resource.create({
      data: { orgId: org1Id, ownerId: t1.id, type: 'interactive', name: 'W1互动实验', ossKey: htmlKey, size: 54 },
    });
    const pdfRes = await raw.resource.create({
      data: { orgId: org1Id, ownerId: t1.id, type: 'pdf', name: 'W1讲义PDF', ossKey: pdfKey, size: 22 },
    });
    htmlResourceId = Number(htmlRes.id);
    pdfResourceId = Number(pdfRes.id);

    const lesson = await raw.lesson.create({
      data: {
        orgId: org1Id,
        courseId,
        seq: 1,
        title: 'W1 · 勾股定理直播课',
        status: 'ready',
        scheduledStart: new Date(Date.now() - 5 * 60_000),
        scheduledEnd: new Date(Date.now() + 50 * 60_000),
        prepChecklist: { lecture: true, practice: true, homework: true },
      },
    });
    liveLessonId = lesson.id;
    await raw.lessonSegment.createMany({
      data: [
        { orgId: org1Id, lessonId: lesson.id, seq: 1, type: 'lecture', durationMin: 15, resourceId: htmlRes.id, config: {} },
        { orgId: org1Id, lessonId: lesson.id, seq: 2, type: 'lecture', durationMin: 10, resourceId: pdfRes.id, config: {} },
        { orgId: org1Id, lessonId: lesson.id, seq: 3, type: 'practice', durationMin: 15, paperId: livePracticePaper.id, config: {} },
        { orgId: org1Id, lessonId: lesson.id, seq: 4, type: 'homework', durationMin: 0, paperId: hwPaper.id, config: {} },
      ],
    });

    const session = await raw.classSession.create({
      data: {
        orgId: org1Id,
        lessonId: lesson.id,
        status: 'scheduled',
        mode: { guide_only: true, stuck_alert_min: 3, lockdown: false, sync_segments: false },
      },
    });
    liveSessionId = Number(session.id);

    const tLogin = await request(http)
      .post('/api/v1/auth/login')
      .send({ phone: t1.phone, password: TEST_PASS })
      .expect(200);
    teacher1Token = tLogin.body.data.accessToken;
    student1Token = await loginStudentById(http, s1.id);
    student2Token = await loginStudentById(http, s2.id);
  }, 60000);

  afterAll(async () => {
    for (const s of sockets) {
      if (s.connected) s.disconnect();
    }
    await app.close();
    const clsKeys = await redis.keys(`${CLS_PREFIX}cls:${liveSessionId}*`);
    if (clsKeys.length) await redis.del(...clsKeys);
    await cascadeDeleteOrg(org1Id);
    await cascadeDeleteOrg(org2Id);
    await redis.quit();
    await raw.$disconnect();
    rmSync(UPLOAD_ROOT, { recursive: true, force: true });
  }, 60000);

  // ==================== 1. 纯函数与图谱引擎回归 ====================

  it('1. normalizeBlank / isFormulaText / clipSafeLatex / bullConnection / Graph-CAT 0题节点防护', () => {
    // FormulaKeypad LaTeX & Unicode 等价归一
    expect(normalizeBlank('$45^{\\circ}$')).toBe('45°');
    expect(normalizeBlank('45\\circ')).toBe('45°');
    expect(normalizeBlank('50\\%')).toBe('50%');
    expect(normalizeBlank('\\pm 5')).toBe('±5');
    expect(normalizeBlank('2 \\times 3')).toBe('2×3');
    expect(normalizeBlank('6 \\div 2')).toBe('6÷2');
    expect(normalizeBlank('2∶3')).toBe('2:3');
    expect(normalizeBlank('２：３')).toBe('2:3');
    expect(normalizeBlank('−3.5')).toBe('-3.5');
    expect(normalizeBlank('2\\pi')).toBe('2π');
    expect(normalizeBlank('$\\frac{1}{2}$')).toBe('1/2');
    expect(normalizeBlank('\\frac{x+1}{2}')).toBe('(x+1)/2');
    expect(normalizeBlank('\\frac{x+1}{2}')).not.toBe(normalizeBlank('x+1/2'));

    // 开放性《53》填空路由人工复核
    expect(isFormulaText('2（合理即可）')).toBe(true);
    expect(isFormulaText('答案不唯一')).toBe(true);
    expect(isFormulaText('45°')).toBe(false);

    // 公式与表格感知安全截断
    const clippedFormula = clipSafeLatex(
      '根据阿基米德原理核心公式 $F_{\\text{浮}}=\\rho_{\\text{液}}gV_{\\text{排}}$ 可知浮力大小与排开体积成正比',
      25,
    );
    const dollarCount = (clippedFormula.match(/(?<!\\)\$/g) ?? []).length;
    expect(dollarCount % 2).toBe(0);

    const clippedTable = clipSafeLatex(
      '实验记录如下 <table><tr><td>10</td><td>20</td></tr></table> 结论成立且线性相关',
      20,
    );
    expect(clippedTable.includes('<table') ? clippedTable.includes('</table>') : true).toBe(true);

    // BullMQ URL 解析支持用户名、URL 编码密码、db 索引与 rediss TLS
    const cfgStub = {
      get: () => 'rediss://jy_user:p%40ss%3A123@redis.example.com:6380/2',
    } as unknown as ConfigService;
    expect(bullConnection(cfgStub)).toEqual({
      host: 'redis.example.com',
      port: 6380,
      username: 'jy_user',
      password: 'p@ss:123',
      db: 2,
      tls: {},
      maxRetriesPerRequest: null,
    });

    // Graph-CAT: 0 题未测前置节点在下游连错时保持 untested，绝不冒充 rootGaps
    const nodes = [
      { nodeId: 1, code: 'K0', name: '无题前置导读', chapter: 'C1', questionIds: [], priorMastery: 20 },
      { nodeId: 2, code: 'K1', name: '有题核心节点', chapter: 'C1', questionIds: [101] },
    ];
    const edges = [{ fromNodeId: 1, toNodeId: 2 }];
    const topo = buildGraphTopology([1, 2], edges);
    const initP = initPosterior(nodes);
    const postP = updatePosterior({
      nodeId: 2,
      isCorrect: false,
      posterior: initP,
      nodeIds: [1, 2],
      edges,
      guessRate: 0.25,
      testedNodeIds: new Set(),
      topology: topo,
    });
    const states = buildNodeStates({
      nodes,
      edges,
      posterior: postP,
      testedNodeIds: new Set([2]),
      initialPosterior: initP,
      topology: topo,
    });
    expect(states.find((s) => s.nodeId === 1)?.band).toBe('untested');
    const gaps = buildRootGaps({ nodeStates: states, edges, topology: topo });
    expect(gaps.map((g) => g.rootNodeId)).toEqual([2]);
    const path = buildRecommendedPath({
      nodeStates: states,
      edges,
      publishedLessonNodeIds: new Set(),
      topology: topo,
    });
    expect(path.map((p) => p.nodeId)).toEqual([2]);
  });

  // ==================== 2. 题库插图归属 & 双模课并发互斥锁 ====================

  it('2. QuestionService.validateFigures 拦截异租户/异用途 ossKey；双模课并发 generate 单次计费无 409', async () => {
    const baseQ = {
      type: 'single',
      stage: '初中',
      subject: '数学',
      stemLatex: '测试题图归属',
      options: [
        { label: 'A', contentLatex: '1', isCorrect: true },
        { label: 'B', contentLatex: '2', isCorrect: false },
      ],
      answer: { choice: 'A' },
      tagNodeIds: [kpNode1Id],
    };

    // 跨租户数字段 → 400
    await request(http)
      .post('/api/v1/questions')
      .set(auth(teacher1Token))
      .send({ ...baseQ, figures: [{ ossKey: `question_figure/${Number(org2Id)}/202611/a.png`, position: 1 }] })
      .expect(400);

    // 异用途 purpose → 400
    await request(http)
      .post('/api/v1/questions')
      .set(auth(teacher1Token))
      .send({ ...baseQ, figures: [{ ossKey: `answer_photo/${Number(org1Id)}/202611/a.png`, position: 1 }] })
      .expect(400);

    // 路径穿越 → 400
    await request(http)
      .post('/api/v1/questions')
      .set(auth(teacher1Token))
      .send({ ...baseQ, figures: [{ ossKey: `question_figure/${Number(org1Id)}/../a.png`, position: 1 }] })
      .expect(400);

    // 本机构规范 question_figure → 200
    const created = await request(http)
      .post('/api/v1/questions')
      .set(auth(teacher1Token))
      .send({ ...baseQ, figures: [{ ossKey: `question_figure/${Number(org1Id)}/202611/ok.png`, position: 1 }] })
      .expect(200);
    await request(http)
      .delete(`/api/v1/questions/${created.body.data.id}`)
      .set(auth(teacher1Token))
      .expect(200);

    // 并发双击 generateKpLesson：均返回 200，ai_calls 仅记账 1 次，且 circleSnippet 公式包裹 $...$、&nbsp; 未误拆
    const beforeCalls = await raw.aiCall.count({ where: { orgId: org1Id, feature: 'lecture' } });
    const [g1, g2] = await Promise.all([
      request(http)
        .post(`/api/v1/lecture/kp-nodes/${kpNode1Id}/generate`)
        .set(auth(teacher1Token))
        .send({ defaultSkin: 'academic' }),
      request(http)
        .post(`/api/v1/lecture/kp-nodes/${kpNode1Id}/generate`)
        .set(auth(teacher1Token))
        .send({ defaultSkin: 'academic' }),
    ]);
    expect(g1.status).toBe(200);
    expect(g2.status).toBe(200);
    const lessonDto = g1.body.data as KpLessonDto;
    expect((g2.body.data as KpLessonDto).id).toBe(lessonDto.id);
    const afterCalls = await raw.aiCall.count({ where: { orgId: org1Id, feature: 'lecture' } });
    expect(afterCalls - beforeCalls).toBe(1);

    const s2Card = lessonDto.script.slides[1]?.beats[0]?.boardCard;
    expect(s2Card?.circleSnippet).toBe('$a^2+b^2=c^2$');
    expect(JSON.stringify(lessonDto.script)).not.toContain('&nbsp');
  });

  // ==================== 3. 公式填空批改满分兜底、错题防连刷与试卷库过滤 ====================

  it('3. 未交卷剥离 3 类答案图 + $45^{\\circ}$ 判对 + 公式填空合成满分 rubric + 同订正单双交不消错 + GET /papers 过滤衍生卷', async () => {
    const asgRes = await request(http)
      .post('/api/v1/assignments')
      .set(auth(teacher1Token))
      .send({
        paperId: teacherPaperId,
        lessonId: Number(liveLessonId),
        kind: 'homework',
        target: { studentIds: [Number(student1Id)] },
      })
      .expect(200);
    const hwAsgId = (asgRes.body.data as AssignmentDto).id;

    // 开始作答：in_progress 时 analysis / reference / rubric 三类插图全部被剥离，仅剩 stem 插图
    const startRes = await request(http)
      .post('/api/v1/student/attempts')
      .set(auth(student1Token))
      .send({ assignmentId: hwAsgId })
      .expect(200);
    const startDto = startRes.body.data as AttemptDto;
    const q1View = startDto.questions.find((q) => q.questionId === qSingle1Id)!;
    expect(q1View.figures).toHaveLength(1);
    expect(q1View.figures[0].anchor?.target).toBe('stem');

    // Q1 答错(触发后续自动生成「订正 · ...」卷与错题卡)，Q2 用 FormulaKeypad 形式 $45^{\circ}$ 答对，Q3 公式填空提交待批
    await request(http)
      .put(`/api/v1/student/attempts/${startDto.id}/answers/${qSingle1Id}`)
      .set(auth(student1Token))
      .send({ response: { choice: 'A' } })
      .expect(200);
    const degRes = await request(http)
      .put(`/api/v1/student/attempts/${startDto.id}/answers/${qBlankDegId}`)
      .set(auth(student1Token))
      .send({ response: { texts: [' $45^{\\circ}$ '] } })
      .expect(200);
    expect(degRes.body.data.judged).toBe(true);
    expect(degRes.body.data.isCorrect).toBe(true);

    // 学生横向越权防护：student1 签发的 answer_photo 仅本人/教师可换 view-url，同机构 student2 必返 403
    const s1Sts = await request(http)
      .post('/api/v1/uploads/sts')
      .set(auth(student1Token))
      .send({ fileName: 'draft.jpg', purpose: 'answer_photo' })
      .expect(200);
    await request(http)
      .get(`/api/v1/uploads/view-url?ossKey=${encodeURIComponent(s1Sts.body.data.ossKey)}`)
      .set(auth(student1Token))
      .expect(200);
    await request(http)
      .get(`/api/v1/uploads/view-url?ossKey=${encodeURIComponent(s1Sts.body.data.ossKey)}`)
      .set(auth(student2Token))
      .expect(403);

    await request(http)
      .put(`/api/v1/student/attempts/${startDto.id}/answers/${qFormulaBlankId}`)
      .set(auth(student1Token))
      .send({ response: { texts: ['\\sqrt{3}'] } })
      .expect(200);

    const subRes = await request(http)
      .post(`/api/v1/student/attempts/${startDto.id}/submit`)
      .set(auth(student1Token))
      .expect(200);
    // 交卷后 4 张插图全部可见
    expect(
      (subRes.body.data as AttemptDto).questions.find((q) => q.questionId === qSingle1Id)?.figures,
    ).toHaveLength(4);

    // 教师查看公式填空批改详情：键集合严格等于 GRADING_ITEM_KEYS，且自动合成单步满分(6分) rubric
    const formulaAns = await raw.answer.findFirstOrThrow({
      where: { attemptId: BigInt(startDto.id), questionId: BigInt(qFormulaBlankId) },
    });
    const detailRes = await request(http)
      .get(`/api/v1/grading/answers/${Number(formulaAns.id)}`)
      .set(auth(teacher1Token))
      .expect(200);
    const item = detailRes.body.data as GradingItemDto;
    expect(Object.keys(item).sort()).toEqual([...GRADING_ITEM_KEYS].sort());
    expect(item.rubric).toEqual([{ step: 1, desc: '参考答案：\\sqrt{2}', score: 6 }]);

    await request(http)
      .put(`/api/v1/grading/answers/${Number(formulaAns.id)}/review`)
      .set(auth(teacher1Token))
      .send({ finalScore: 6 })
      .expect(200);
    await request(http)
      .post(`/api/v1/grading/assignments/${hwAsgId}/finalize`)
      .set(auth(teacher1Token))
      .expect(200);

    // 出分后自动生成「订正 · W1 · 教师正式作业卷」；再触发生成「错题重练卷」与「今日记忆复考卷」
    const stuAsgs = (
      await request(http)
        .get('/api/v1/student/assignments?status=pending')
        .set(auth(student1Token))
        .expect(200)
    ).body.data as AssignmentDto[];
    const corrAsg = stuAsgs.find((a) => a.kind === 'correction')!;
    expect(corrAsg).toBeDefined();

    await request(http)
      .post('/api/v1/student/wrong-book/redo-all')
      .set(auth(student1Token))
      .expect(200);
    await request(http)
      .post('/api/v1/student/flashcards/review-assignment')
      .set(auth(student1Token))
      .send({})
      .expect(200);

    // 教师 GET /papers 仅看到教师自己创建的组卷，不含错题重练卷/记忆复考卷/自动订正卷
    const paperListRes = await request(http)
      .get('/api/v1/papers?size=50')
      .set(auth(teacher1Token))
      .expect(200);
    const paperNames = (paperListRes.body.data.items as PaperDto[]).map((p) => p.name);
    expect(paperNames).toContain('W1 · 教师正式作业卷');
    expect(paperNames).toContain('W1 · 随堂练习卷');
    expect(paperNames.some((n) => n.startsWith('订正 · '))).toBe(false);
    expect(paperNames).not.toContain('错题重练卷');
    expect(paperNames).not.toContain('今日记忆复考卷');

    // 同一份 correction 订正单连续交两次答对 → correctRedoCount 仅记 1 次，保持 open 不直接消错
    for (let round = 1; round <= 2; round++) {
      const st = await request(http)
        .post('/api/v1/student/attempts')
        .set(auth(student1Token))
        .send({ assignmentId: corrAsg.id })
        .expect(200);
      await request(http)
        .put(`/api/v1/student/attempts/${st.body.data.id}/answers/${qSingle1Id}`)
        .set(auth(student1Token))
        .send({ response: { choice: 'C' } })
        .expect(200);
      await request(http)
        .post(`/api/v1/student/attempts/${st.body.data.id}/submit`)
        .set(auth(student1Token))
        .expect(200);
    }
    const wbEntry = await raw.wrongBookEntry.findFirstOrThrow({
      where: { studentId: student1Id, questionId: BigInt(qSingle1Id) },
    });
    expect(wbEntry.correctRedoCount).toBe(1);
    expect(wbEntry.status).toBe('open');
  });

  // ==================== 4. 统一防作弊门禁 & 诊断 0 答会话清理 ====================

  it('4. /check 空作答拦截 400 + 诊断在途题全链路防作弊(check/错题本/闪卡) + 0答切章自动清理', async () => {
    // 空 response 调 /check → 400(防免答白嫖标准答案)
    await request(http)
      .post(`/api/v1/student/kp/${kpNode2Id}/examples/${qBlankDegId}/check`)
      .set(auth(student1Token))
      .send({})
      .expect(400);

    // 发起第十八章诊断(0 答)，随即切换到第十七章(kpNode1: qSingle1Id 已存在未开答 wrong_redo，但不封死诊断抽题！)
    const diagCh18 = (
      await request(http)
        .post('/api/v1/student/diagnosis/sessions')
        .set(auth(student1Token))
        .send({ subject: '数学', grade: '初二', chapter: '第十八章 平行四边形' })
        .expect(200)
    ).body.data as DiagnosisNextStateDto;

    const diagCh17 = (
      await request(http)
        .post('/api/v1/student/diagnosis/sessions')
        .set(auth(student1Token))
        .send({ subject: '数学', grade: '初二', chapter: '第十七章 勾股定理' })
        .expect(200)
    ).body.data as DiagnosisNextStateDto;

    // 0 答的第十八章旧会话已被删除，不会残留在诊断历史列表冒充 completed
    const gone = await raw.diagnosisSession.findUnique({ where: { id: BigInt(diagCh18.sessionId) } });
    expect(gone).toBeNull();

    const pendingQid = diagCh17.currentQuestion!.questionId;
    expect([qSingle1Id, qLivePracticeId]).toContain(pendingQid);

    // 诊断进行中，针对当前待测题调用 /check 必返 403 防作弊！
    await request(http)
      .post(`/api/v1/student/kp/${kpNode1Id}/examples/${pendingQid}/check`)
      .set(auth(student1Token))
      .send({ response: { choice: 'C' } })
      .expect(403);

    // 若待测题恰在错题本/闪卡中，解析与闪卡背面同步脱敏；强制固定 pendingQuestionId=qSingle1Id 验证脱敏
    await raw.diagnosisSession.update({
      where: { id: BigInt(diagCh17.sessionId) },
      data: {
        scopeConfig: {
          ...(
            (await raw.diagnosisSession.findUniqueOrThrow({ where: { id: BigInt(diagCh17.sessionId) } }))
              .scopeConfig as Record<string, unknown>
          ),
          pendingQuestionId: qSingle1Id,
          pendingKpNodeId: kpNode1Id,
        },
      },
    });
    await raw.reviewCard.updateMany({
      where: { studentId: student1Id, cardKey: `wq:${qSingle1Id}` },
      data: { due: new Date(Date.now() - 60_000) },
    });

    const wbDuringDiag = (
      await request(http).get('/api/v1/student/wrong-book').set(auth(student1Token)).expect(200)
    ).body.data.items as WrongBookItemDto[];
    const wbQ1 = wbDuringDiag.find((i) => i.questionId === qSingle1Id)!;
    expect(wbQ1.analysisLatex).toBeNull();
    expect(wbQ1.analysisBriefLatex).toBeUndefined();

    const fcDuringDiag = (
      await request(http).get('/api/v1/student/flashcards/today').set(auth(student1Token)).expect(200)
    ).body.data as TodayFlashcardsDto;
    const fcQ1 = fcDuringDiag.cards.find((c) => c.questionId === qSingle1Id)!;
    expect(fcQ1.backText).toContain('提交后再查看解析');
    expect(fcQ1.figures).toHaveLength(1);

    // 清空诊断会话后恢复可见
    await raw.diagnosisSession.delete({ where: { id: BigInt(diagCh17.sessionId) } });
  });

  // ==================== 5. 本地课件安全预览 & 实时课堂高可靠闭环 ====================

  it('5. 本地规范课件 MIME/CSP + 心跳未 join 静默 + 开课首答前防作弊 + 多标签页断连保护 + end 先建作业再广播', async () => {
    // 1) 规范课件本地回看：HTML 带 text/html + CSP sandbox + nosniff；PDF 带 application/pdf + nosniff
    const htmlView = await request(http)
      .get(`/api/v1/student/resources/${htmlResourceId}/view`)
      .set(auth(student1Token))
      .expect(200);
    const htmlDl = await request(http)
      .get(new URL(htmlView.body.data.url).pathname)
      .expect(200);
    expect(htmlDl.headers['content-type']).toContain('text/html');
    expect(htmlDl.headers['content-security-policy']).toBe('sandbox allow-scripts');
    expect(htmlDl.headers['x-content-type-options']).toBe('nosniff');

    const pdfView = await request(http)
      .get(`/api/v1/student/resources/${pdfResourceId}/view`)
      .set(auth(student1Token))
      .expect(200);
    const pdfDl = await request(http)
      .get(new URL(pdfView.body.data.url).pathname)
      .expect(200);
    expect(pdfDl.headers['content-type']).toContain('application/pdf');
    expect(pdfDl.headers['x-content-type-options']).toBe('nosniff');

    // 2) scheduled 未开课时，qLivePracticeId 尚未封锁，学生课前可正常自测
    await request(http)
      .post(`/api/v1/student/kp/${kpNode1Id}/examples/${qLivePracticeId}/check`)
      .set(auth(student2Token))
      .send({ response: { choice: 'B' } })
      .expect(200);

    // 3) 未 join 先发 class:heartbeat → 静默忽略，绝不抛 exception
    const stuTab1 = await connectWs(student1Token);
    let unexpectedEx = false;
    stuTab1.on('exception', () => {
      unexpectedEx = true;
    });
    stuTab1.emit('class:heartbeat', { currentQuestion: null, idleSec: 5 });
    await new Promise((r) => setTimeout(r, 150));
    expect(unexpectedEx).toBe(false);

    // 4) 教师与学生多标签页并发 join：热状态单飞建键且带 48h TTL；开课(live)后无人作答前随堂练题即受防作弊保护！
    const teacherSock = await connectWs(teacher1Token);
    const stuTab2 = await connectWs(student1Token);
    const [tSnap, sSnap1, sSnap2] = await Promise.all([
      emitAck<ClassSnapshot>(teacherSock, 'class:join', { sessionId: liveSessionId }),
      emitAck<ClassSnapshot>(stuTab1, 'class:join', { sessionId: liveSessionId }),
      emitAck<ClassSnapshot>(stuTab2, 'class:join', { sessionId: liveSessionId }),
    ]);
    expect(tSnap.session.status).toBe('live');
    expect(sSnap1.session.status).toBe('live');
    expect(sSnap2.session.status).toBe('live');

    const metaTtl = await redis.ttl(`${CLS_PREFIX}cls:${liveSessionId}:meta`);
    expect(metaTtl).toBeGreaterThan(47 * 3600);

    // 课堂已进入 live，即便尚无任何学生提交第一题(无 in_class assignment)，随堂练题也已被防作弊拦截！
    await request(http)
      .post(`/api/v1/student/kp/${kpNode1Id}/examples/${qLivePracticeId}/check`)
      .set(auth(student2Token))
      .send({ response: { choice: 'B' } })
      .expect(403);

    // 5) 多标签页保护：关闭 stuTab1，因 stuTab2 仍在房间中，学生热状态保持 online='1' 且 leaveAt 仍为 null
    stuTab1.disconnect();
    await new Promise((r) => setTimeout(r, 200));
    expect(await redis.hget(`${CLS_PREFIX}cls:${liveSessionId}:stu:${Number(student1Id)}`, 'online')).toBe('1');
    const partMid = await raw.sessionParticipant.findFirstOrThrow({
      where: { sessionId: BigInt(liveSessionId), studentId: student1Id },
    });
    expect(partMid.leaveAt).toBeNull();

    // 6) 下课广播时序：客户端收到 class:control {action:'end'} 的同一时刻，整班课后作业必已落库可见！
    const hwReadyOnEnd = new Promise<boolean>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('end broadcast timeout')), 8000);
      stuTab2.on('class:control', async (payload: { action: string }) => {
        if (payload.action !== 'end') return;
        clearTimeout(timer);
        try {
          const listRes = await request(http)
            .get('/api/v1/student/assignments?status=pending')
            .set(auth(student2Token))
            .expect(200);
          const hasCourseHw = (listRes.body.data as AssignmentDto[]).some(
            (a) => a.kind === 'homework' && a.lessonId === Number(liveLessonId) && a.paperId === teacherPaperId,
          );
          resolve(hasCourseHw);
        } catch (e) {
          reject(e);
        }
      });
    });

    teacherSock.emit('class:control', { action: 'end' });
    expect(await hwReadyOnEnd).toBe(true);
  });

  // ==================== 6. 安全、认证轮换吊销、STS 门禁、Range 206 与日志/推理链防护 ====================

  it('6. Refresh 单次轮换 / PUT /me/password 即时吊销旧令牌 / 学生 STS 限制 / Storage Range 206 / 脱敏与 <think> 剥离', async () => {
    // 1) 日志脱敏与上游错误 Key 抹除 + 推理模型 <think> 剥离
    const masked = maskSensitive(
      'key=sk-proj-1234567890abcdef phone=13812345678 db=postgresql://app:s3cr3t@127.0.0.1:5432/jy',
    );
    expect(masked).not.toContain('1234567890abcdef');
    expect(masked).toContain('138****5678');
    expect(masked).not.toContain('s3cr3t');

    const redacted = redactUpstreamError('401 Invalid key my-raw-secret-999 Bearer sk-live-abcdef123456', 'my-raw-secret-999');
    expect(redacted).not.toContain('my-raw-secret-999');
    expect(redacted).not.toContain('abcdef123456');

    expect(stripReasoningTraces('<think>内部草稿推理...</think>最终答案：$x=2$')).toBe('最终答案：$x=2$');
    expect(stripReasoningTraces('前半句<think>未闭合尾推理')).toBe('前半句');

    // 2) 学生 STS 上传越权与危险扩展名拦截
    await request(http)
      .post('/api/v1/uploads/sts')
      .set(auth(student1Token))
      .send({ fileName: 'slide.html', purpose: 'resource' })
      .expect(403);
    await request(http)
      .post('/api/v1/uploads/sts')
      .set(auth(student1Token))
      .send({ fileName: 'xss.html', purpose: 'answer_photo' })
      .expect(400);
    await request(http)
      .get(`/api/v1/uploads/view-url?ossKey=${encodeURIComponent(`handout_teacher/${Number(org1Id)}/202611/t.pdf`)}`)
      .set(auth(student1Token))
      .expect(403);

    // 3) GET /api/v1/storage/* 支持 HTTP Range 206 Partial Content 与非法区间 416
    const pdfSigned = await request(http)
      .get(`/api/v1/uploads/view-url?ossKey=${encodeURIComponent(`resource/${Number(org1Id)}/202611/notes.pdf`)}`)
      .set(auth(teacher1Token))
      .expect(200);
    const signedPath = new URL(pdfSigned.body.data.url).pathname + new URL(pdfSigned.body.data.url).search;
    const partialRes = await request(http)
      .get(signedPath)
      .set('Range', 'bytes=0-7')
      .expect(206);
    expect(partialRes.headers['content-range']).toBe('bytes 0-7/22');
    expect(Buffer.from(partialRes.body).toString('utf8')).toBe('%PDF-1.4');

    await request(http)
      .get(signedPath)
      .set('Range', 'bytes=99-120')
      .expect(416);

    // 4) Refresh 令牌原子轮换(重放旧 refresh → 401) + PUT /me/password 即时吊销旧 access token
    const loginRes = await request(http)
      .post('/api/v1/auth/login')
      .send({ phone: '13989100001', password: TEST_PASS })
      .expect(200);
    const oldAccess = loginRes.body.data.accessToken as string;
    const oldRefresh = loginRes.body.data.refreshToken as string;

    const rotRes = await request(http)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefresh })
      .expect(200);
    const rotatedAccess = rotRes.body.data.accessToken as string;
    const rotatedRefresh = rotRes.body.data.refreshToken as string;

    // 重放已消费的 oldRefresh → 401
    await request(http)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefresh })
      .expect(401);

    // 等待 1.1s 确保 pwdReset 时间戳严格晚于旧 token iat，随后自助改密
    await new Promise((r) => setTimeout(r, 1100));
    const nextPass = 'Wave1@NewPass456';
    await request(http)
      .put('/api/v1/me/password')
      .set(auth(rotatedAccess))
      .send({ oldPassword: TEST_PASS, newPassword: nextPass })
      .expect(200);

    // 改密前的 access token 与 refresh token 均立即失效(401)
    await request(http).get('/api/v1/me').set(auth(oldAccess)).expect(401);
    await request(http).get('/api/v1/me').set(auth(rotatedAccess)).expect(401);
    await request(http).post('/api/v1/auth/refresh').send({ refreshToken: rotatedRefresh }).expect(401);

    // 新密码可正常登录
    await request(http)
      .post('/api/v1/auth/login')
      .send({ phone: '13989100001', password: nextPass })
      .expect(200);
  });
});
