/**
 * Stage 4 · C-5 Typst + MiTeX 出版级纸质讲义与二维码错题本 PDF 引擎验收套件：
 * 1. 教师导出 lesson_student_blank（A4）与 lesson_teacher_key（B5，含嵌套 \frac、\sqrt、\ce 化学式）
 *    → 校验 downloadUrl / ossKey / pageCount >= 1 / qrAnchorCode，并真实 GET /storage/* 下载流校验 %PDF- 与 MIME
 * 2. 学生导出本人的 diagnosis_report 与 student_wrong_booklet
 *    → 均成功返回可下载的真实 %PDF- 文件（错题本含订正页+答案页 pageCount >= 2）
 * 3. 角色与越权门禁：
 *    - 未登录 → 401
 *    - 学生导出 lesson_student_blank / lesson_teacher_key → 403
 *    - 学生 B 导出学生 A 的 diagnosisSessionId 或 studentId 错题本 → 404
 *    - 跨租户机构 2 教师导出机构 1 的 kpNodeIds / paperId / diagnosisSessionId / studentId → 全部 404
 *    - 跨租户机构 2 学生导出机构 1 的 diagnosisSessionId / studentId → 404
 *    - 参数校验边界 → 400
 * 4. 无未消错题学生导出 student_wrong_booklet 优雅降级输出清零纪念页（pageCount >= 2）
 */
import { INestApplication } from '@nestjs/common';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import request from 'supertest';
import type { HandoutPdfResultDto } from '@jingyun/contracts';

// 在 import AppModule(createApp) 前固定上传根目录到临时目录，避免污染仓库
const UPLOAD_ROOT = mkdtempSync(join(tmpdir(), 'jingyun-s4-handout-'));
process.env.UPLOAD_ROOT = UPLOAD_ROOT;

import { hashPassword } from '../src/auth/password.util';
import { createApp, loginStudentById, raw } from './fixtures/setup';

const TEST_PASS = 'Stage4@Pass123';

describe('Stage 4 · C-5 Typst 出版级讲义与二维码错题本 PDF 引擎', () => {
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
  let s2Id: bigint;
  let kpNode1Id: number;
  let kpNode2Id: number;
  let paper1Id: number;
  let diagnosisSession1Id: number;

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const pathOf = (url: string) => {
    const u = new URL(url);
    return u.pathname + u.search;
  };
  const login = async (phone: string, password: string) => {
    const res = await request(http)
      .post('/api/v1/auth/login')
      .send({ phone, password })
      .expect(200);
    return res.body.data.accessToken as string;
  };

  async function downloadAndAssertPdf(downloadUrl: string): Promise<Buffer> {
    const dl = await request(http).get(pathOf(downloadUrl)).expect(200);
    expect(dl.headers['content-type']).toBe('application/pdf');
    const buf = Buffer.isBuffer(dl.body) ? dl.body : Buffer.from(dl.text ?? '');
    expect(buf.length).toBeGreaterThan(500);
    expect(buf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    return buf;
  }

  async function cleanupHandoutOrg(oid: bigint): Promise<void> {
    await raw.diagnosisSession.deleteMany({ where: { orgId: oid } });
    await raw.reviewCard.deleteMany({ where: { orgId: oid } });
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

  beforeAll(async () => {
    const stale = await raw.org.findMany({
      where: { name: { in: ['Stage4讲义机构1', 'Stage4讲义机构2'] } },
      select: { id: true },
    });
    for (const o of stale) await cleanupHandoutOrg(o.id);

    app = await createApp();
    http = app.getHttpServer();

    const hash = await hashPassword(TEST_PASS);
    const org1 = await raw.org.create({
      data: {
        name: 'Stage4讲义机构1',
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
        name: 'Stage4讲义机构2',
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
          name: 'S4张老师',
          phone: '13985000001',
          passwordHash: hash,
        },
      }),
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'student',
          name: 'S4林同学',
          phone: '13985000011',
          studentNo: 'S4-H-S001',
        },
      }),
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'student',
          name: 'S4陈同学',
          phone: '13985000012',
          studentNo: 'S4-H-S002',
        },
      }),
      raw.user.create({
        data: {
          orgId: org2Id,
          role: 'teacher',
          name: 'S4机构2教师',
          phone: '13985000021',
          passwordHash: hash,
        },
      }),
      raw.user.create({
        data: {
          orgId: org2Id,
          role: 'student',
          name: 'S4机构2学生',
          phone: '13985000022',
          studentNo: 'S4-H-B001',
        },
      }),
    ]);
    s1Id = s1.id;
    s2Id = s2.id;

    // 图谱与知识点（含嵌套分数、根号、化学式与《53》侧栏）
    const mathGraph = await raw.kpGraph.create({
      data: {
        orgId: org1Id,
        code: 's4_math_graph',
        graphType: 'curriculum_knowledge',
        subject: '数学',
      },
    });

    const node1 = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: mathGraph.id,
        code: 'S4-MATH-01',
        name: '一元二次方程求根公式',
        level: 3,
        category: '知识点',
        grade: '九上',
        chapter: '一元二次方程',
        summary: '求根公式：$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$',
        content:
          '判别式定义：$\\Delta = b^2 - 4ac$\n当 $\\Delta \\ge 0$ 时，方程解为 $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$。\n易错提示：必须先化为标准形式 $ax^2 + bx + c = 0$（$a \\neq 0$）。',
        meta: {
          stars: 5,
          freq: '高频',
          tags: ['中考必考', '公式应用'],
          aiIntuition: '配方法把二次三项式配方后开平方即可得到通用求根公式。',
          sides: [
            {
              no: 1,
              kind: '易错',
              title: '忽视二次项系数非零',
              body: '应用求根公式前务必确认 $a \\neq 0$ 且判别式 $\\Delta \\ge 0$。',
            },
          ],
          quickCheck: {
            q: '当 $\\Delta = 0$ 时方程有几个实数根？',
            a: '两个相等的实数根 $x_1 = x_2 = -\\frac{b}{2a}$',
          },
        },
      },
    });
    kpNode1Id = Number(node1.id);

    const node2 = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: mathGraph.id,
        code: 'S4-MATH-02',
        name: '根与系数的关系（韦达定理）',
        level: 3,
        category: '知识点',
        grade: '九上',
        chapter: '一元二次方程',
        content: '两根之和：$x_1 + x_2 = -\\frac{b}{a}$\n两根之积：$x_1 x_2 = \\frac{c}{a}$',
        meta: {
          stars: 4,
          freq: '高频',
          aiIntuition: '两根对称式无需求根即可直接代入系数关系计算。',
        },
      },
    });
    kpNode2Id = Number(node2.id);

    // 题目：含嵌套分数、根号、\ce 化学式及 [1]/#/* 干扰字符
    const q1 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'single',
        stage: '初中',
        subject: '数学',
        stemLatex:
          '[1] 已知方程 $x^2 - 4x + 1 = 0$，则嵌套分式 $\\frac{\\frac{1}{x_1} + \\frac{1}{x_2}}{\\sqrt{x_1^2 + x_2^2}}$ 与根号 $\\sqrt[3]{8}$ 的对应求解正确的是（  ）',
        answer: { choice: 'A' },
        rubric: [{ step: 1, desc: '先求 $x_1+x_2=4, x_1 x_2=1$ 再代入化简', score: 5 }],
        analysisLatex: '由韦达定理得 $x_1 + x_2 = 4$，$x_1 x_2 = 1$，故 $x_1^2 + x_2^2 = 14$。',
        analysisDetailLatex:
          '详细点拨：先算 $\\frac{1}{x_1} + \\frac{1}{x_2} = \\frac{x_1+x_2}{x_1 x_2} = 4$，再由完全平方公式得 $\\sqrt{14}$。',
        difficulty: 3,
        status: 'published',
      },
    });
    await raw.questionOption.createMany({
      data: [
        { orgId: org1Id, questionId: q1.id, label: 'A', contentLatex: '$\\frac{4}{\\sqrt{14}}$', isCorrect: true },
        { orgId: org1Id, questionId: q1.id, label: 'B', contentLatex: '$\\frac{2}{\\sqrt{7}}$', isCorrect: false },
        { orgId: org1Id, questionId: q1.id, label: 'C', contentLatex: '$2\\sqrt{3}$', isCorrect: false },
        { orgId: org1Id, questionId: q1.id, label: 'D', contentLatex: '$4$', isCorrect: false },
      ],
    });
    await raw.questionTag.create({
      data: { orgId: org1Id, questionId: q1.id, nodeId: node1.id },
    });

    const q2 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'solution',
        stage: '初中',
        subject: '化学',
        stemLatex:
          '实验室用大理石与稀盐酸制取气体，写出化学方程式 $\\ce{CaCO3 + 2HCl -> ?}$，并说明离子检验 $\\ce{SO4^2- + Ba^2+ -> BaSO4 v}$。（含 #特殊符号 *测试*）',
        answer: { referenceLatex: '$\\ce{CaCO3 + 2HCl = CaCl2 + H2O + CO2 ^}$' },
        rubric: [
          { step: 1, desc: '正确书写反应物与生成物化学式', score: 3 },
          { step: 2, desc: '配平并标注气体符号 $\\uparrow$ 与沉淀符号 $\\downarrow$', score: 2 },
        ],
        analysisLatex: '碳酸钙与稀盐酸发生复分解反应生成氯化钙、水和二氧化碳气体。',
        difficulty: 2,
        status: 'published',
      },
    });
    await raw.questionTag.create({
      data: { orgId: org1Id, questionId: q2.id, nodeId: node2.id },
    });

    // 试卷、课程、作业与学生错题记录
    const paper = await raw.paper.create({
      data: {
        orgId: org1Id,
        creatorId: t1.id,
        name: 'Stage4 · 数理化综合精练卷',
        type: 'homework',
        totalScore: 10,
        status: 'published',
      },
    });
    paper1Id = Number(paper.id);
    await raw.paperQuestion.createMany({
      data: [
        { orgId: org1Id, paperId: paper.id, questionId: q1.id, seq: 1, score: 5 },
        { orgId: org1Id, paperId: paper.id, questionId: q2.id, seq: 2, score: 5 },
      ],
    });

    const course = await raw.course.create({
      data: {
        orgId: org1Id,
        name: 'Stage4 · 初三冲刺班',
        classType: 'group',
        subject: '数学',
        stage: '初中',
        teacherId: t1.id,
        totalLessons: 2,
        status: 'ongoing',
      },
    });
    await raw.courseStudent.create({
      data: { orgId: org1Id, courseId: course.id, studentId: s1.id, status: 'active' },
    });

    const asg = await raw.assignment.create({
      data: {
        orgId: org1Id,
        paperId: paper.id,
        teacherId: t1.id,
        kind: 'homework',
        target: { courseId: Number(course.id) },
      },
    });
    const attempt = await raw.attempt.create({
      data: {
        orgId: org1Id,
        assignmentId: asg.id,
        studentId: s1.id,
        status: 'graded',
        submittedAt: new Date(),
        score: 0,
      },
    });
    const ans1 = await raw.answer.create({
      data: {
        orgId: org1Id,
        attemptId: attempt.id,
        questionId: q1.id,
        response: { choice: 'B' },
        isCorrect: false,
        score: 0,
      },
    });
    const ans2 = await raw.answer.create({
      data: {
        orgId: org1Id,
        attemptId: attempt.id,
        questionId: q2.id,
        response: { text: '忘记配平和气体符号' },
        isCorrect: false,
        score: 2,
      },
    });

    await raw.wrongBookEntry.createMany({
      data: [
        {
          orgId: org1Id,
          studentId: s1.id,
          questionId: q1.id,
          sourceAnswerId: ans1.id,
          wrongCount: 2,
          errorCause: 'concept',
          errorCauseBy: 'teacher',
          status: 'open',
        },
        {
          orgId: org1Id,
          studentId: s1.id,
          questionId: q2.id,
          sourceAnswerId: ans2.id,
          wrongCount: 1,
          errorCause: 'calculation',
          errorCauseBy: 'student',
          status: 'open',
        },
      ],
    });

    await raw.reviewCard.create({
      data: {
        orgId: org1Id,
        studentId: s1.id,
        cardKey: `wq:${q1.id}`,
        cardKind: 'wrong_question',
        kpNodeId: node1.id,
        questionId: q1.id,
        frontText: q1.stemLatex,
        backText: 'A',
        due: new Date(Date.now() + 2 * 86400_000),
      },
    });

    // 自适应诊断会话（含 rootGaps、posterior、recommendedPath）
    const diagSession = await raw.diagnosisSession.create({
      data: {
        orgId: org1Id,
        studentId: s1.id,
        subject: '数学',
        status: 'completed',
        maxQuestions: 10,
        scopeConfig: { subject: '数学', maxQuestions: 10, candidateNodeCount: 2 },
        history: [
          {
            step: 1,
            questionId: Number(q1.id),
            kpNodeId: kpNode1Id,
            kpCode: 'S4-MATH-01',
            kpName: '一元二次方程求根公式',
            isCorrect: false,
            timeSpentSec: 45,
          },
        ],
        posterior: {
          [String(kpNode1Id)]: 0.32,
          [String(kpNode2Id)]: 0.58,
        },
        rootGaps: [
          {
            rootNodeId: kpNode1Id,
            rootCode: 'S4-MATH-01',
            rootName: '一元二次方程求根公式',
            prob: 32,
            affectedNodes: [
              { nodeId: kpNode2Id, code: 'S4-MATH-02', name: '根与系数的关系（韦达定理）' },
            ],
            reason: '求根公式基础薄弱，直接牵连后续韦达定理推导与综合化简。',
          },
        ],
        recommendedPath: [
          {
            seq: 1,
            nodeId: kpNode1Id,
            code: 'S4-MATH-01',
            name: '一元二次方程求根公式',
            prob: 32,
            hasDualLesson: true,
          },
          {
            seq: 2,
            nodeId: kpNode2Id,
            code: 'S4-MATH-02',
            name: '根与系数的关系（韦达定理）',
            prob: 58,
            hasDualLesson: false,
          },
        ],
        completedAt: new Date(),
      },
    });
    diagnosisSession1Id = Number(diagSession.id);

    teacher1Token = await login(t1.phone!, TEST_PASS);
    teacher2Token = await login(t2.phone!, TEST_PASS);
    s1Token = await loginStudentById(http, s1.id);
    s2Token = await loginStudentById(http, s2.id);
    sOrg2Token = await loginStudentById(http, sOrg2.id);
  });

  afterAll(async () => {
    await app.close();
    for (const oid of [org1Id, org2Id]) {
      await cleanupHandoutOrg(oid);
    }
    rmSync(UPLOAD_ROOT, { recursive: true, force: true });
  });

  // ================= 1. 教师导出讲义（学生挖空版 A4 + 教师红字详案 B5） =================

  it('教师导出 lesson_student_blank（A4）与 lesson_teacher_key（B5，含 \\frac / \\sqrt / \\ce）并真实下载校验 %PDF-', async () => {
    const blankRes = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher1Token))
      .send({
        kind: 'lesson_student_blank',
        kpNodeIds: [kpNode1Id, kpNode2Id],
        paperSize: 'A4',
      })
      .expect(200);
    const blank = blankRes.body.data as HandoutPdfResultDto;
    expect(blank.kind).toBe('lesson_student_blank');
    expect(blank.paperSize).toBe('A4');
    expect(blank.pageCount).toBeGreaterThanOrEqual(1);
    expect(blank.ossKey).toMatch(new RegExp(`^resource/${Number(org1Id)}/handouts/[a-f0-9]+\\.pdf$`));
    expect(blank.qrAnchorCode).toMatch(/^JY-H1-KP-/);
    expect(blank.filename).toContain('.pdf');
    await downloadAndAssertPdf(blank.downloadUrl);

    // 验证 ossKey 可通过 GET /uploads/view-url 合法换取签名直链
    const viewRes = await request(http)
      .get('/api/v1/uploads/view-url')
      .query({ ossKey: blank.ossKey })
      .set(auth(teacher1Token))
      .expect(200);
    await downloadAndAssertPdf(viewRes.body.data.url);

    // 教师红字详案 B5（同时传 kpNodeIds 与 paperId，含复杂嵌套分数/根号/化学方程式）
    const keyRes = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher1Token))
      .send({
        kind: 'lesson_teacher_key',
        kpNodeIds: [kpNode1Id],
        paperId: paper1Id,
        paperSize: 'B5',
      })
      .expect(200);
    const key = keyRes.body.data as HandoutPdfResultDto;
    expect(key.kind).toBe('lesson_teacher_key');
    expect(key.paperSize).toBe('B5');
    expect(key.pageCount).toBeGreaterThanOrEqual(1);
    expect(key.qrAnchorCode).toMatch(/^JY-H2-/);
    await downloadAndAssertPdf(key.downloadUrl);
  });

  // ================= 2. 学生导出诊断报告与专属二维码错题本 =================

  it('学生导出本人的 diagnosis_report 与 student_wrong_booklet → 真实可下载 %PDF-（错题本含答案附录 >= 2 页）', async () => {
    const diagRes = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s1Token))
      .send({
        kind: 'diagnosis_report',
        diagnosisSessionId: diagnosisSession1Id,
        paperSize: 'A4',
      })
      .expect(200);
    const diag = diagRes.body.data as HandoutPdfResultDto;
    expect(diag.kind).toBe('diagnosis_report');
    expect(diag.pageCount).toBeGreaterThanOrEqual(1);
    expect(diag.qrAnchorCode).toMatch(new RegExp(`^JY-DR-${diagnosisSession1Id}-`));
    await downloadAndAssertPdf(diag.downloadUrl);

    const wbRes = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s1Token))
      .send({
        kind: 'student_wrong_booklet',
        paperSize: 'A4',
      })
      .expect(200);
    const wb = wbRes.body.data as HandoutPdfResultDto;
    expect(wb.kind).toBe('student_wrong_booklet');
    expect(wb.pageCount).toBeGreaterThanOrEqual(2);
    expect(wb.qrAnchorCode).toMatch(new RegExp(`^JY-WB-${Number(org1Id)}-${Number(s1Id)}-`));
    await downloadAndAssertPdf(wb.downloadUrl);

    // 教师导出本机构学生 s1 的诊断报告与错题本同样成功
    const tWbRes = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher1Token))
      .send({
        kind: 'student_wrong_booklet',
        studentId: Number(s1Id),
        subject: '数学',
      })
      .expect(200);
    expect((tWbRes.body.data as HandoutPdfResultDto).pageCount).toBeGreaterThanOrEqual(2);
    await downloadAndAssertPdf(tWbRes.body.data.downloadUrl);

    // 无错题学生 s2 导出错题本不报错，生成清零纪念页 + 附录页 (>= 2 页)
    const emptyWbRes = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s2Token))
      .send({ kind: 'student_wrong_booklet' })
      .expect(200);
    expect((emptyWbRes.body.data as HandoutPdfResultDto).pageCount).toBeGreaterThanOrEqual(2);
    await downloadAndAssertPdf(emptyWbRes.body.data.downloadUrl);
  });

  // ================= 3. 角色与跨生/跨租户门禁 =================

  it('角色越权门禁：未登录 → 401；学生导出教师/学生讲义 → 403；参数缺失 → 400', async () => {
    await request(http)
      .post('/api/v1/handouts/pdf')
      .send({ kind: 'student_wrong_booklet' })
      .expect(401);

    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s1Token))
      .send({ kind: 'lesson_student_blank', kpNodeIds: [kpNode1Id] })
      .expect(403);

    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s1Token))
      .send({ kind: 'lesson_teacher_key', paperId: paper1Id })
      .expect(403);

    // 缺少必填条件 → 400
    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher1Token))
      .send({ kind: 'lesson_student_blank' })
      .expect(400);

    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher1Token))
      .send({ kind: 'diagnosis_report' })
      .expect(400);

    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher1Token))
      .send({ kind: 'student_wrong_booklet' })
      .expect(400);
  });

  it('跨生与跨租户隔离：学生 B 查学生 A 报告/错题本 → 404；机构 2 教师/学生查机构 1 全部资源 → 404', async () => {
    // 同机构学生 s2 试图导出 s1 的诊断报告与错题本 → 404
    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s2Token))
      .send({ kind: 'diagnosis_report', diagnosisSessionId: diagnosisSession1Id })
      .expect(404);

    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s2Token))
      .send({ kind: 'student_wrong_booklet', studentId: Number(s1Id) })
      .expect(404);

    // 机构 2 教师跨租户访问机构 1 的 kpNodeIds / paperId / diagnosisSessionId / studentId → 全部 404
    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher2Token))
      .send({ kind: 'lesson_student_blank', kpNodeIds: [kpNode1Id] })
      .expect(404);

    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher2Token))
      .send({ kind: 'lesson_teacher_key', paperId: paper1Id })
      .expect(404);

    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher2Token))
      .send({ kind: 'diagnosis_report', diagnosisSessionId: diagnosisSession1Id })
      .expect(404);

    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher2Token))
      .send({ kind: 'student_wrong_booklet', studentId: Number(s1Id) })
      .expect(404);

    // 机构 2 学生跨租户访问机构 1 诊断会话与学生错题本 → 404
    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(sOrg2Token))
      .send({ kind: 'diagnosis_report', diagnosisSessionId: diagnosisSession1Id })
      .expect(404);

    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(sOrg2Token))
      .send({ kind: 'student_wrong_booklet', studentId: Number(s1Id) })
      .expect(404);
  });
});
