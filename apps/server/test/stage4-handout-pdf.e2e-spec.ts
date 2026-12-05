/**
 * Stage 4 · C-5 Typst 出版级纸质讲义与二维码错题本 PDF 引擎验收套件：
 * 1. 教师导出 lesson_student_blank（A4）与 lesson_teacher_key（B5，含嵌套 \frac、\sqrt、\ce、<table>、\xlongequal{点燃}、AB//CD、m$^2$、\mathrm{kg/m^3} 与题图）
 *    → 校验 degraded: false / downloadUrl / ossKey / pageCount >= 1 / qrAnchorCode，并真实 GET /storage/* 下载流校验 %PDF- 与 MIME
 * 2. S-6 教师红字详案 ossKey (handout_teacher/...) 防学生续签：
 *    → 教师换签 /uploads/view-url 返回 200；同机构学生换签返回 403
 * 3. 学生导出本人的 diagnosis_report、student_wrong_booklet 与自选 kpNodeIds 的 lesson_student_blank 速查讲义
 *    → 均成功返回 degraded: false 的可下载真实 %PDF- 文件（错题本含订正页+答案页 pageCount >= 2；自选知识点速查讲义自动排除该生在途作业题防泄露）
 * 4. S-4 师生授课关系与角色越权门禁：
 *    - 未登录 → 401；学生导出试卷讲义（paperId）、无 kpNodeIds 讲义或教师详案（lesson_teacher_key）→ 403；教师参数缺失 → 400
 *    - 非本班同机构教师导出学生 diagnosis_report / student_wrong_booklet → 404
 *    - 本机构 admin 导出任意学生报告/错题本 → 200
 *    - 跨生 / 跨租户访问（含跨租户学生查 org1 kpNodeIds）→ 全部 404
 * 5. D-8 单题级局部降级：极端非法 LaTeX 题目仅单题局部切换为安全文本块，返回 degraded: true 与 degradedQuestionIds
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

  let admin1Token: string;
  let teacher1Token: string;
  let teacher1OtherToken: string;
  let teacher2Token: string;
  let s1Token: string;
  let s2Token: string;
  let sOrg2Token: string;

  let t1Id: bigint;
  let s1Id: bigint;
  let s2Id: bigint;
  let mathGraphId: bigint;
  let kpNode1Id: number;
  let kpNode2Id: number;
  let q1Id: number;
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
    await raw.featureAccess.deleteMany({ where: { orgId: oid } });
    await raw.featureFlag.deleteMany({ where: { orgId: oid } });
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

    const [admin1, t1, t1Other, s1, s2, t2, sOrg2] = await Promise.all([
      raw.user.create({
        data: {
          orgId: org1Id,
          role: 'admin',
          name: 'S4机构1管理员',
          phone: '13985000000',
          passwordHash: hash,
        },
      }),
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
          role: 'teacher',
          name: 'S4非本班李老师',
          phone: '13985000002',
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
    t1Id = t1.id;
    s1Id = s1.id;
    s2Id = s2.id;

    // 图谱与知识点（含嵌套分数、根号、HTML <table>、\xlongequal{点燃}、AB//CD、m$^2$、\mathrm{kg/m^3}）
    const mathGraph = await raw.kpGraph.create({
      data: {
        orgId: org1Id,
        code: 's4_math_graph',
        graphType: 'curriculum_knowledge',
        subject: '数学',
      },
    });
    mathGraphId = mathGraph.id;

    const node1 = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: mathGraph.id,
        code: 'S4-MATH-01',
        name: '一元二次方程与几何平行综合',
        level: 3,
        category: '知识点',
        grade: '九上',
        chapter: '一元二次方程',
        summary: '求根公式：$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$，平行判定：$AB//CD$',
        content:
          '判别式定义：$\\Delta = b^2 - 4ac$，面积单位 20 m$^2$，水密度 $\\rho = 1.0 \\times 10^3\\ \\mathrm{kg/m^3}$。\n' +
          '几何平行记法：已知直线 $AB//CD$ 且 $l_1//l_2$，圆弧记作 $\\overset{\\frown}{AB}$。\n' +
          '[图:math_p182_g1]\n' +
          '<table><tr><th colspan="2">根的判别式对比</th><th>实数根情况</th></tr>' +
          '<tr><td rowspan="2">有实根</td><td>$\\Delta > 0$</td><td>两个不相等实根 $-a\\sqrt{a}$</td></tr>' +
          '<tr><td>$\\Delta = 0$</td><td>两个相等实根 $x_1 = x_2 = -\\frac{b}{2a}$</td></tr></table>',
        meta: {
          stars: 5,
          freq: '高频',
          tags: ['中考必考', '公式应用'],
          aiIntuition: '配方法把二次三项式配方后开平方即可得到通用求根公式。',
          sides: [
            {
              no: 1,
              kind: '易错',
              title: '忽视二次项系数非零与空根号符号',
              body: '应用求根公式前务必确认 $a \\neq 0$，二次根号写作 $\\sqrt{\\ }$。',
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

    // 题目 1：含嵌套分数、根号、平行符号 AB//CD、混合上下标 cm$^2$ 及 kb53 真实题图回退
    const q1 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'single',
        stage: '初中',
        subject: '数学',
        stemLatex:
          '[1] 如图，$AB//CD$，面积为 12 cm$^2$，已知方程 $x^2 - 4x + 1 = 0$，则嵌套分式 $\\frac{\\frac{1}{x_1} + \\frac{1}{x_2}}{\\sqrt{x_1^2 + x_2^2}}$ 与根号 $\\sqrt[3]{8}$ 的对应求解正确的是（  ）',
        figures: [
          {
            ossKey: `question_figure/${Number(org1Id)}/kb53/math_p182_g1.jpg`,
            position: 0,
            anchor: { target: 'stem' },
          },
          {
            ossKey: `question_figure/${Number(org1Id)}/kb53/chem_p011_g1.jpg`,
            position: 1,
            anchor: { target: 'analysis' },
          },
        ],
        answer: { choice: 'A' },
        rubric: [{ step: 1, desc: '先求 $x_1+x_2=4, x_1 x_2=1$ 再代入化简', score: 5 }],
        analysisLatex: '由韦达定理得 $x_1 + x_2 = 4$，$x_1 x_2 = 1$，故 $x_1^2 + x_2^2 = 14$。',
        analysisDetailLatex:
          '详细点拨：先算 $\\frac{1}{x_1} + \\frac{1}{x_2} = \\frac{x_1+x_2}{x_1 x_2} = 4$，再由完全平方公式得 $\\sqrt{14}$。',
        difficulty: 3,
        status: 'published',
      },
    });
    q1Id = Number(q1.id);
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

    // 题目 2：含 \xlongequal{点燃}、\xrightarrow{\triangle}、\mathrm{A_mB_n}、\mathrm{kg/m^3}、\ce 化学式
    const q2 = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1.id,
        type: 'solution',
        stage: '初中',
        subject: '化学',
        stemLatex:
          '已知镁燃烧 $2\\mathrm{Mg} + \\mathrm{O_2} \\xlongequal{点燃} 2\\mathrm{MgO}$，高锰酸钾受热 $2\\mathrm{KMnO_4} \\xrightarrow{\\triangle} \\mathrm{K_2MnO_4} + \\mathrm{MnO_2} + \\mathrm{O_2}\\uparrow$，化合物通式 $\\mathrm{A_mB_n}$，气体密度 $1.43\\ \\mathrm{kg/m^3}$。写出大理石与稀盐酸制取气体的方程式 $\\ce{CaCO3 + 2HCl -> ?}$。（含 #特殊符号 *测试*）',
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

    // 试卷、课程（仅 s1 属于 t1 执教的活跃班级，s2 未入班，t1Other 未执教 s1）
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

    // 自适应诊断会话（含已测节点 + 未测中立先验节点 0.50，验证未测节点过滤）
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
            kpName: '一元二次方程与几何平行综合',
            isCorrect: false,
            timeSpentSec: 45,
          },
        ],
        posterior: {
          [String(kpNode1Id)]: 0.32,
          [String(kpNode2Id)]: 0.58,
          '999901': 0.5,
          '999902': 0.5,
        },
        rootGaps: [
          {
            rootNodeId: kpNode1Id,
            rootCode: 'S4-MATH-01',
            rootName: '一元二次方程与几何平行综合',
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
            name: '一元二次方程与几何平行综合',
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

    admin1Token = await login(admin1.phone!, TEST_PASS);
    teacher1Token = await login(t1.phone!, TEST_PASS);
    teacher1OtherToken = await login(t1Other.phone!, TEST_PASS);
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

  // ================= 1. 教师导出讲义（含 <table> / \xlongequal / AB//CD / m$^2$ / \mathrm{kg/m^3} / 题图）与 S-6 详案续签防护 =================

  it('教师导出 lesson_student_blank（A4）与 lesson_teacher_key（B5）编译 0 降级，且学生对详案 ossKey 调 /uploads/view-url 返回 403', async () => {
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
    expect(blank.degraded).toBe(false);
    expect(blank.degradedQuestionIds).toEqual([]);
    expect(blank.pageCount).toBeGreaterThanOrEqual(1);
    expect(blank.ossKey).toMatch(
      new RegExp(`^resource/${Number(org1Id)}/handouts/[a-f0-9]+\\.pdf$`),
    );
    expect(blank.qrAnchorCode).toMatch(/^JY-H1-KP-/);
    expect(blank.filename).toContain('.pdf');
    const blankBuf = await downloadAndAssertPdf(blank.downloadUrl);
    // 确认题干题图已被真实内联印入 PDF（含 /Subtype /Image XObject）
    expect(blankBuf.toString('latin1')).toContain('/Image');

    // 学生挖空版 resource/* ossKey：教师与同机构学生均可正常换签
    const blankViewRes = await request(http)
      .get('/api/v1/uploads/view-url')
      .query({ ossKey: blank.ossKey })
      .set(auth(s1Token))
      .expect(200);
    await downloadAndAssertPdf(blankViewRes.body.data.url);

    // 教师红字详案 B5（同时传 kpNodeIds 与 paperId，覆盖 <table>、\xlongequal{点燃}、AB//CD、m$^2$、\mathrm{kg/m^3} 与解析图）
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
    expect(key.degraded).toBe(false);
    expect(key.degradedQuestionIds).toEqual([]);
    expect(key.pageCount).toBeGreaterThanOrEqual(1);
    expect(key.ossKey).toMatch(
      new RegExp(`^handout_teacher/${Number(org1Id)}/handouts/[a-f0-9]+\\.pdf$`),
    );
    expect(key.qrAnchorCode).toMatch(/^JY-H2-/);
    await downloadAndAssertPdf(key.downloadUrl);

    // S-6：教师与管理员对 handout_teacher/* 调 /uploads/view-url 返回 200
    const teacherKeyView = await request(http)
      .get('/api/v1/uploads/view-url')
      .query({ ossKey: key.ossKey })
      .set(auth(teacher1Token))
      .expect(200);
    await downloadAndAssertPdf(teacherKeyView.body.data.url);

    // S-6：同机构学生对 lesson_teacher_key 的 ossKey 调 /uploads/view-url 严禁换签 → 403
    await request(http)
      .get('/api/v1/uploads/view-url')
      .query({ ossKey: key.ossKey })
      .set(auth(s1Token))
      .expect(403);
  });

  // ================= 2. 学生/本班教师/管理员导出诊断报告与专属二维码错题本 =================

  it('学生、本班教师与本机构管理员导出 diagnosis_report / student_wrong_booklet → degraded: false 且真实可下载 %PDF-', async () => {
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
    expect(diag.degraded).toBe(false);
    expect(diag.pageCount).toBeGreaterThanOrEqual(1);
    expect(diag.pageCount).toBeLessThanOrEqual(3);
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
    expect(wb.degraded).toBe(false);
    expect(wb.pageCount).toBeGreaterThanOrEqual(2);
    expect(wb.qrAnchorCode).toMatch(new RegExp(`^JY-WB-${Number(org1Id)}-${Number(s1Id)}-`));
    await downloadAndAssertPdf(wb.downloadUrl);

    // 本班教师导出本班学生 s1 的化学错题本（验证 C-6 学科下推过滤与 S-4 授课关系放行）
    const tWbRes = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher1Token))
      .send({
        kind: 'student_wrong_booklet',
        studentId: Number(s1Id),
        subject: '化学',
      })
      .expect(200);
    expect((tWbRes.body.data as HandoutPdfResultDto).degraded).toBe(false);
    expect((tWbRes.body.data as HandoutPdfResultDto).pageCount).toBeGreaterThanOrEqual(2);
    await downloadAndAssertPdf(tWbRes.body.data.downloadUrl);

    // 本机构管理员可导出未入班学生 s2 的错题本
    const adminWbRes = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(admin1Token))
      .send({
        kind: 'student_wrong_booklet',
        studentId: Number(s2Id),
      })
      .expect(200);
    expect((adminWbRes.body.data as HandoutPdfResultDto).degraded).toBe(false);
    expect((adminWbRes.body.data as HandoutPdfResultDto).pageCount).toBeGreaterThanOrEqual(2);

    // 无错题学生 s2 本人导出错题本生成清零纪念页 + 附录页 (>= 2 页)
    const emptyWbRes = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s2Token))
      .send({ kind: 'student_wrong_booklet' })
      .expect(200);
    expect((emptyWbRes.body.data as HandoutPdfResultDto).degraded).toBe(false);
    expect((emptyWbRes.body.data as HandoutPdfResultDto).pageCount).toBeGreaterThanOrEqual(2);
    await downloadAndAssertPdf(emptyWbRes.body.data.downloadUrl);
  });

  // ================= 3. D-8 单题级局部降级验证 =================

  it('单题级局部降级：极端未闭合非法公式仅降级故障单题并返回 degraded: true 与 degradedQuestionIds', async () => {
    const brokenQ = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1Id,
        type: 'single',
        stage: '初中',
        subject: '数学',
        // 故意构造根号函数内未闭合括号极端非法公式触发 Typst 语法报错
        stemLatex: '极端损坏测试题：$\\sqrt{(}$',
        answer: { choice: 'A' },
        options: {
          create: [
            { orgId: org1Id, label: 'A', contentLatex: '$1$', isCorrect: true },
            { orgId: org1Id, label: 'B', contentLatex: '$2$', isCorrect: false },
          ],
        },
        status: 'published',
      },
    });
    const mixedPaper = await raw.paper.create({
      data: {
        orgId: org1Id,
        creatorId: t1Id,
        name: 'Stage4 · 单题局部降级验证卷',
        type: 'practice',
        totalScore: 10,
        status: 'published',
      },
    });
    await raw.paperQuestion.createMany({
      data: [
        { orgId: org1Id, paperId: mixedPaper.id, questionId: BigInt(q1Id), seq: 1, score: 5 },
        { orgId: org1Id, paperId: mixedPaper.id, questionId: brokenQ.id, seq: 2, score: 5 },
      ],
    });

    const res = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher1Token))
      .send({
        kind: 'lesson_student_blank',
        paperId: Number(mixedPaper.id),
      })
      .expect(200);

    const data = res.body.data as HandoutPdfResultDto;
    expect(data.degraded).toBe(true);
    expect(data.degradedQuestionIds).toEqual([Number(brokenQ.id)]);
    await downloadAndAssertPdf(data.downloadUrl);
  });

  // ================= 4. 学生自选知识点速查讲义（含在途作业防作弊）与角色/跨生/跨租户门禁 =================

  it('学生自选本机构 kpNodeIds 导出 lesson_student_blank → 200 可下载 %PDF-，且自动排除在途未完结作业题', async () => {
    const res = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s1Token))
      .send({
        kind: 'lesson_student_blank',
        kpNodeIds: [kpNode1Id, kpNode2Id],
        paperSize: 'A4',
      })
      .expect(200);
    const data = res.body.data as HandoutPdfResultDto;
    expect(data.kind).toBe('lesson_student_blank');
    expect(data.paperSize).toBe('A4');
    expect(data.degraded).toBe(false);
    expect(data.degradedQuestionIds).toEqual([]);
    expect(data.pageCount).toBeGreaterThanOrEqual(1);
    expect(data.ossKey).toMatch(
      new RegExp(`^resource/${Number(org1Id)}/handouts/[a-f0-9]+\\.pdf$`),
    );
    expect(data.qrAnchorCode).toMatch(/^JY-H1-KP-/);
    await downloadAndAssertPdf(data.downloadUrl);

    // 构造专属知识点 + 带题干图片的例题，并将其挂入 s1 的在途未完结 homework 作业中
    const inFlightNode = await raw.kpNode.create({
      data: {
        orgId: org1Id,
        graphId: mathGraphId,
        code: 'S4-MATH-INFLIGHT',
        name: '二次函数顶点式速查专题',
        level: 3,
        category: '知识点',
        grade: '九上',
        chapter: '二次函数',
        summary: '顶点式：$y = a(x-h)^2 + k$，顶点坐标为 $(h, k)$。',
        content: '对称轴：$x = h$\n开口方向：由 $a$ 的正负决定。',
      },
    });
    const inFlightQ = await raw.question.create({
      data: {
        orgId: org1Id,
        ownerId: t1Id,
        type: 'single',
        stage: '初中',
        subject: '数学',
        stemLatex: '在途作业防泄露测试题：抛物线 $y = (x-2)^2 + 3$ 的顶点坐标为（  ）',
        figures: [
          {
            ossKey: `question_figure/${Number(org1Id)}/kb53/math_p182_g1.jpg`,
            position: 0,
            anchor: { target: 'stem' },
          },
        ],
        answer: { choice: 'A' },
        options: {
          create: [
            { orgId: org1Id, label: 'A', contentLatex: '$(2, 3)$', isCorrect: true },
            { orgId: org1Id, label: 'B', contentLatex: '$(-2, 3)$', isCorrect: false },
          ],
        },
        status: 'published',
      },
    });
    await raw.questionTag.create({
      data: { orgId: org1Id, questionId: inFlightQ.id, nodeId: inFlightNode.id },
    });
    const inFlightPaper = await raw.paper.create({
      data: {
        orgId: org1Id,
        creatorId: t1Id,
        name: 'Stage4 · 在途作业防泄露校验卷',
        type: 'homework',
        totalScore: 5,
        status: 'published',
      },
    });
    await raw.paperQuestion.create({
      data: { orgId: org1Id, paperId: inFlightPaper.id, questionId: inFlightQ.id, seq: 1, score: 5 },
    });
    await raw.assignment.create({
      data: {
        orgId: org1Id,
        paperId: inFlightPaper.id,
        teacherId: t1Id,
        kind: 'homework',
        target: { studentIds: [Number(s1Id)] },
      },
    });

    // s1 处于该作业在途未完结态：导出该 KP 速查讲义成功，但 inFlightQ 及其配图已被排除，PDF 不含 /Subtype /Image
    const s1InFlightRes = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s1Token))
      .send({
        kind: 'lesson_student_blank',
        kpNodeIds: [Number(inFlightNode.id)],
        paperSize: 'A4',
      })
      .expect(200);
    const s1InFlightData = s1InFlightRes.body.data as HandoutPdfResultDto;
    expect(s1InFlightData.kind).toBe('lesson_student_blank');
    expect(s1InFlightData.degraded).toBe(false);
    expect(s1InFlightData.pageCount).toBeGreaterThanOrEqual(1);
    const s1InFlightBuf = await downloadAndAssertPdf(s1InFlightData.downloadUrl);
    expect(s1InFlightBuf.toString('latin1')).not.toContain('/Subtype /Image');

    // 同机构未布置该作业的 s2 导出同一 KP 速查讲义：inFlightQ 正常保留，PDF 内联含 /Subtype /Image
    const s2InFlightRes = await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s2Token))
      .send({
        kind: 'lesson_student_blank',
        kpNodeIds: [Number(inFlightNode.id)],
        paperSize: 'A4',
      })
      .expect(200);
    const s2InFlightData = s2InFlightRes.body.data as HandoutPdfResultDto;
    expect(s2InFlightData.kind).toBe('lesson_student_blank');
    expect(s2InFlightData.degraded).toBe(false);
    const s2InFlightBuf = await downloadAndAssertPdf(s2InFlightData.downloadUrl);
    expect(s2InFlightBuf.toString('latin1')).toContain('/Subtype /Image');
  });

  it('角色越权门禁：未登录 → 401；学生导出试卷讲义/无知识点讲义/教师详案 → 403；教师参数缺失 → 400', async () => {
    await request(http)
      .post('/api/v1/handouts/pdf')
      .send({ kind: 'student_wrong_booklet' })
      .expect(401);

    // 学生不可用 paperId 导出 lesson_student_blank（单传或与 kpNodeIds 混传均 403）
    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s1Token))
      .send({ kind: 'lesson_student_blank', paperId: paper1Id })
      .expect(403);

    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s1Token))
      .send({ kind: 'lesson_student_blank', kpNodeIds: [kpNode1Id], paperId: paper1Id })
      .expect(403);

    // 学生不传 kpNodeIds 导出 lesson_student_blank → 403
    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s1Token))
      .send({ kind: 'lesson_student_blank' })
      .expect(403);

    // 学生严禁导出 lesson_teacher_key（无论传 paperId 还是 kpNodeIds 均 403）
    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s1Token))
      .send({ kind: 'lesson_teacher_key', paperId: paper1Id })
      .expect(403);

    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(s1Token))
      .send({ kind: 'lesson_teacher_key', kpNodeIds: [kpNode1Id] })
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

  it('S-4 非本班教师与跨生/跨租户隔离：非本班教师查同机构学生报告/错题本 → 404；跨生与跨租户 → 404', async () => {
    // S-4: 同机构非本班教师 t1Other 试图导出 s1 的诊断报告与错题本 → 404
    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher1OtherToken))
      .send({ kind: 'diagnosis_report', diagnosisSessionId: diagnosisSession1Id })
      .expect(404);

    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher1OtherToken))
      .send({ kind: 'student_wrong_booklet', studentId: Number(s1Id) })
      .expect(404);

    // S-4: t1 试图导出未选修本人课程的同机构学生 s2 错题本 → 404
    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(teacher1Token))
      .send({ kind: 'student_wrong_booklet', studentId: Number(s2Id) })
      .expect(404);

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

    // 机构 2 学生跨租户访问机构 1 知识点速查讲义、诊断会话与学生错题本 → 404
    await request(http)
      .post('/api/v1/handouts/pdf')
      .set(auth(sOrg2Token))
      .send({ kind: 'lesson_student_blank', kpNodeIds: [kpNode1Id] })
      .expect(404);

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
