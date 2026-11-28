/**
 * Stage 4 · Graph-CAT 图谱二分自适应诊断 & Typst 纸质讲义 PDF mock 数据
 * 与 kp-dual-data.ts 中的知识点编号（102/104/105/201/202/301）对齐，点击「立即学双模课」可直达 /kp/:nodeId
 */
import type {
  DiagnosisNodeStateDto,
  DiagnosisPathItemDto,
  DiagnosisQuestionView,
  DiagnosisReportDto,
  DiagnosisRootGapDto,
  DiagnosisSessionSummaryDto,
  DiagnosisStepRecordDto,
  QuestionAnswer,
} from '@jingyun/contracts';

export interface MockDiagQuestion extends DiagnosisQuestionView {
  expectedAnswer: QuestionAnswer;
  explainLatex: string;
}

export interface SubjectDiagnosisBank {
  subject: string;
  grade: string;
  chapter: string;
  candidateNodeCount: number;
  questions: MockDiagQuestion[];
  baseNodes: Omit<DiagnosisNodeStateDto, 'prob' | 'band' | 'testedDirect'>[];
  hasDualLessonIds: number[];
}

export const DIAGNOSIS_BANKS: Record<string, SubjectDiagnosisBank> = {
  数学: {
    subject: '数学',
    grade: '初二/初三',
    chapter: '函数专题（一次函数 → 二次函数）',
    candidateNodeCount: 14,
    hasDualLessonIds: [102, 104, 105],
    questions: [
      {
        seq: 1,
        questionId: 8101,
        score: 10,
        type: 'single',
        kpNodeId: 104,
        kpCode: 'PEP-19-4',
        kpName: '图象的平移',
        stemLatex: '将直线 $y = 2x + 1$ 向下平移 $3$ 个单位长度后，所得直线的解析式为（  ）',
        figures: [],
        options: [
          { label: 'A', contentLatex: '$y = 2x + 4$' },
          { label: 'B', contentLatex: '$y = 2x - 2$' },
          { label: 'C', contentLatex: '$y = 5x + 1$' },
          { label: 'D', contentLatex: '$y = -x + 1$' },
        ],
        correctAnswer: null,
        analysisLatex: null,
        expectedAnswer: { choice: 'B' },
        explainLatex: '直线上下平移遵循「上加下减」规律，只改变常数项 $b$：$y = 2x + 1 - 3 = 2x - 2$。',
      },
      {
        seq: 2,
        questionId: 8102,
        score: 10,
        type: 'multi',
        kpNodeId: 102,
        kpCode: 'PEP-19-2',
        kpName: '一次函数的图象',
        stemLatex: '关于一次函数 $y = -2x + 4$ 的图象与性质，下列说法正确的有（  ）（多选）',
        figures: [],
        options: [
          { label: 'A', contentLatex: '图象经过第一、二、四象限' },
          { label: 'B', contentLatex: '与 $y$ 轴交于点 $(0, 4)$' },
          { label: 'C', contentLatex: '$y$ 随 $x$ 的增大而增大' },
          { label: 'D', contentLatex: '与 $x$ 轴交于点 $(2, 0)$' },
        ],
        correctAnswer: null,
        analysisLatex: null,
        expectedAnswer: { choices: ['A', 'B', 'D'] },
        explainLatex: '因为 $k = -2 < 0$，$b = 4 > 0$，所以直线过一、二、四象限，且 $y$ 随 $x$ 增大而减小；令 $x=0$ 得 $(0,4)$，令 $y=0$ 得 $(2,0)$。',
      },
      {
        seq: 3,
        questionId: 8103,
        score: 10,
        type: 'blank',
        kpNodeId: 105,
        kpCode: 'PEP-22-1',
        kpName: '二次函数顶点式',
        stemLatex: '抛物线 $y = 2(x - 3)^2 + 1$ 的顶点坐标为 ________。',
        figures: [],
        options: [],
        correctAnswer: null,
        analysisLatex: null,
        expectedAnswer: { texts: ['(3,1)'] },
        explainLatex: '对照顶点式 $y = a(x-h)^2 + k$，得 $h = 3,\\ k = 1$，故顶点坐标为 $(3,1)$。',
      },
    ],
    baseNodes: [
      { nodeId: 101, code: 'PEP-19-1', name: '一次函数的概念', chapter: '第十九章 一次函数' },
      { nodeId: 102, code: 'PEP-19-2', name: '一次函数的图象', chapter: '第十九章 一次函数' },
      { nodeId: 103, code: 'PEP-19-3', name: '待定系数法', chapter: '第十九章 一次函数' },
      { nodeId: 104, code: 'PEP-19-4', name: '图象的平移', chapter: '第十九章 一次函数' },
      { nodeId: 105, code: 'PEP-22-1', name: '二次函数顶点式', chapter: '第二十二章 二次函数' },
      { nodeId: 106, code: 'PEP-19-6', name: '函数增减性与最值', chapter: '第十九章 一次函数' },
      { nodeId: 107, code: 'PEP-21-2', name: '一元二次方程求根公式', chapter: '第二十一章 一元二次方程' },
    ],
  },
  物理: {
    subject: '物理',
    grade: '初二',
    chapter: '第十章 浮力',
    candidateNodeCount: 10,
    hasDualLessonIds: [201],
    questions: [
      {
        seq: 1,
        questionId: 8201,
        score: 10,
        type: 'single',
        kpNodeId: 201,
        kpCode: 'PEP-PHY-10-2',
        kpName: '阿基米德原理',
        stemLatex: '将重 $6\\text{ N}$ 的物体浸没在装满水的溢水杯中，溢出水重 $4\\text{ N}$，则物体受到的浮力为（  ）',
        figures: [],
        options: [
          { label: 'A', contentLatex: '$2\\text{ N}$' },
          { label: 'B', contentLatex: '$4\\text{ N}$' },
          { label: 'C', contentLatex: '$6\\text{ N}$' },
          { label: 'D', contentLatex: '$10\\text{ N}$' },
        ],
        correctAnswer: null,
        analysisLatex: null,
        expectedAnswer: { choice: 'B' },
        explainLatex: '由阿基米德原理 $F_{\\text{浮}} = G_{\\text{排}}$，溢出水重即排开液体的重力 $4\\text{ N}$。',
      },
      {
        seq: 2,
        questionId: 8202,
        score: 10,
        type: 'multi',
        kpNodeId: 202,
        kpCode: 'PEP-PHY-10-1',
        kpName: '浮力的产生原因与影响因素',
        stemLatex: '关于浮力的产生与影响因素，下列说法正确的是（  ）（多选）',
        figures: [],
        options: [
          { label: 'A', contentLatex: '浮力方向总是竖直向上' },
          { label: 'B', contentLatex: '浮力大小与液体密度 $\\rho_{\\text{液}}$ 有关' },
          { label: 'C', contentLatex: '完全浸没后，浮力随浸没深度增大而增大' },
          { label: 'D', contentLatex: '浮力来源于液体对物体上下表面的压力差' },
        ],
        correctAnswer: null,
        analysisLatex: null,
        expectedAnswer: { choices: ['A', 'B', 'D'] },
        explainLatex: '物体完全浸没后 $V_{\\text{排}} = V_{\\text{物}}$ 不变，浮力大小与浸没深度无关，故 C 错误。',
      },
      {
        seq: 3,
        questionId: 8203,
        score: 10,
        type: 'blank',
        kpNodeId: 203,
        kpCode: 'PEP-PHY-10-3',
        kpName: '物体的浮沉条件及应用',
        stemLatex: '将密度为 $0.6 \\times 10^3\\text{ kg/m}^3$、体积为 $5 \\times 10^{-4}\\text{ m}^3$ 的木块放入水中静止后漂浮，此时木块受到的浮力为 ________ $\\text{N}$（$g=10\\text{ N/kg}$）。',
        figures: [],
        options: [],
        correctAnswer: null,
        analysisLatex: null,
        expectedAnswer: { texts: ['3'] },
        explainLatex: '木块漂浮时 $F_{\\text{浮}} = G_{\\text{木}} = \\rho_{\\text{木}} V_{\\text{木}} g = 0.6 \\times 10^3 \\times 5 \\times 10^{-4} \\times 10 = 3\\text{ N}$。',
      },
    ],
    baseNodes: [
      { nodeId: 202, code: 'PEP-PHY-10-1', name: '浮力的产生原因与影响因素', chapter: '第十章 浮力' },
      { nodeId: 201, code: 'PEP-PHY-10-2', name: '阿基米德原理', chapter: '第十章 浮力' },
      { nodeId: 203, code: 'PEP-PHY-10-3', name: '物体的浮沉条件及应用', chapter: '第十章 浮力' },
      { nodeId: 204, code: 'PEP-PHY-09-1', name: '液体压强公式 p=ρgh', chapter: '第九章 压强' },
    ],
  },
  化学: {
    subject: '化学',
    grade: '初三',
    chapter: '第二单元 我们周围的空气',
    candidateNodeCount: 8,
    hasDualLessonIds: [],
    questions: [
      {
        seq: 1,
        questionId: 8301,
        score: 10,
        type: 'single',
        kpNodeId: 301,
        kpCode: 'PEP-CHEM-2-3',
        kpName: '实验室制取氧气',
        stemLatex: '实验室用高锰酸钾制取氧气结束时，正确的收尾操作是（  ）',
        figures: [],
        options: [
          { label: 'A', contentLatex: '先熄灭酒精灯，再将导管移出水面' },
          { label: 'B', contentLatex: '先将导管移出水面，再熄灭酒精灯' },
          { label: 'C', contentLatex: '立即向热试管中倒入冷水降温' },
          { label: 'D', contentLatex: '打开橡皮塞再熄灭酒精灯' },
        ],
        correctAnswer: null,
        analysisLatex: null,
        expectedAnswer: { choice: 'B' },
        explainLatex: '先移导管再熄灯，防止水槽中的水倒吸进入热的试管造成炸裂。',
      },
      {
        seq: 2,
        questionId: 8302,
        score: 10,
        type: 'multi',
        kpNodeId: 302,
        kpCode: 'PEP-CHEM-2-1',
        kpName: '空气的组成与氧气含量测定',
        stemLatex: '用红磷测定空气中氧气含量实验中，若测得结果偏小，可能的原因有（  ）（多选）',
        figures: [],
        options: [
          { label: 'A', contentLatex: '红磷的量不足' },
          { label: 'B', contentLatex: '装置气密性不好（漏气）' },
          { label: 'C', contentLatex: '未冷却到室温就打开止水夹' },
          { label: 'D', contentLatex: '弹簧夹未夹紧导致气体逸出' },
        ],
        correctAnswer: null,
        analysisLatex: null,
        expectedAnswer: { choices: ['A', 'B', 'C'] },
        explainLatex: '红磷不足、漏气、未冷却均使进入集气瓶的水偏少（结果偏小）；D 项会使集气瓶内气体跑出，导致水进入偏多（结果偏大）。',
      },
      {
        seq: 3,
        questionId: 8303,
        score: 10,
        type: 'blank',
        kpNodeId: 301,
        kpCode: 'PEP-CHEM-2-3',
        kpName: '实验室制取氧气',
        stemLatex: '实验室用过氧化氢溶液制取氧气时，常加入二氧化锰作 ________。',
        figures: [],
        options: [],
        correctAnswer: null,
        analysisLatex: null,
        expectedAnswer: { texts: ['催化剂'] },
        explainLatex: '二氧化锰（$\\text{MnO}_2$）在过氧化氢分解反应中起催化作用，称为催化剂。',
      },
    ],
    baseNodes: [
      { nodeId: 302, code: 'PEP-CHEM-2-1', name: '空气的组成与氧气含量测定', chapter: '第二单元 我们周围的空气' },
      { nodeId: 303, code: 'PEP-CHEM-2-2', name: '氧气的化学性质', chapter: '第二单元 我们周围的空气' },
      { nodeId: 301, code: 'PEP-CHEM-2-3', name: '实验室制取氧气', chapter: '第二单元 我们周围的空气' },
      { nodeId: 304, code: 'PEP-CHEM-3-1', name: '分子与原子的基本性质', chapter: '第三单元 物质构成的奥秘' },
    ],
  },
};

export function bandForProb(prob: number): DiagnosisNodeStateDto['band'] {
  if (prob >= 80) return 'mastered';
  if (prob >= 60) return 'partial';
  if (prob >= 40) return 'weak';
  return 'gap';
}

export function buildDiagnosisReportFromHistory(params: {
  sessionId: number;
  studentId: number;
  studentName: string;
  subject: string;
  grade?: string | null;
  chapter?: string | null;
  maxQuestions: number;
  startedAt: string;
  completedAt: string | null;
  status: 'in_progress' | 'completed';
  history: DiagnosisStepRecordDto[];
}): DiagnosisReportDto {
  const bank = DIAGNOSIS_BANKS[params.subject] ?? DIAGNOSIS_BANKS['数学'];
  const testedNodeIds = new Set(params.history.map((h) => h.kpNodeId));
  const testedChapters = new Set(
    bank.baseNodes
      .filter((n) => testedNodeIds.has(n.nodeId) && n.chapter)
      .map((n) => n.chapter!),
  );
  const statsByNode = new Map<number, { ok: number; total: number }>();
  for (const h of params.history) {
    const prev = statsByNode.get(h.kpNodeId) ?? { ok: 0, total: 0 };
    statsByNode.set(h.kpNodeId, {
      ok: prev.ok + (h.isCorrect ? 1 : 0),
      total: prev.total + 1,
    });
  }

  const nodes: DiagnosisNodeStateDto[] = bank.baseNodes.map((n, idx) => {
    const testedDirect = testedNodeIds.has(n.nodeId);
    if (!testedDirect && testedChapters.size > 0 && n.chapter && !testedChapters.has(n.chapter)) {
      return {
        ...n,
        prob: 50,
        band: 'untested',
        testedDirect: false,
      };
    }

    let prob: number;
    if (testedDirect) {
      const st = statsByNode.get(n.nodeId)!;
      if (st.ok === st.total) prob = 88 - (idx % 2) * 4;
      else if (st.ok === 0) prob = 34 + (idx % 2) * 5;
      else prob = 46;
    } else {
      // 未直接实测但处于同一先修子图的关联节点：受上下游对错牵引推算
      const anyWrong = params.history.some((h) => !h.isCorrect);
      prob = anyWrong ? (idx === 0 ? 46 : 64 + (idx % 3) * 8) : 82 + (idx % 3) * 4;
    }
    return {
      ...n,
      prob,
      band: bandForProb(prob),
      testedDirect,
    };
  });

  const evaluatedNodes = nodes.filter((n) => n.band !== 'untested');
  const weakOrGap = evaluatedNodes.filter((n) => n.band === 'gap' || n.band === 'weak');
  const rootGaps: DiagnosisRootGapDto[] = [];
  if (weakOrGap.length > 0) {
    const root = weakOrGap[0];
    const affected = evaluatedNodes
      .filter((n) => n.nodeId !== root.nodeId)
      .slice(0, 2)
      .map((n) => ({ nodeId: n.nodeId, code: n.code, name: n.name }));
    rootGaps.push({
      rootNodeId: root.nodeId,
      rootCode: root.code,
      rootName: root.name,
      prob: root.prob,
      affectedNodes: affected,
      reason: `图谱溯源显示「${root.name}」为最上游前置薄弱点（掌握度评估 ${root.prob}%），直接影响后续${affected.map((a) => `「${a.name}」`).join('、')}的公式迁移与综合应用。`,
    });
  }

  const pathCandidates = weakOrGap.length > 0
    ? weakOrGap
    : evaluatedNodes.filter((n) => n.prob < 90).slice(0, 2);
  const recommendedPath: DiagnosisPathItemDto[] = pathCandidates.map((n, idx) => ({
    seq: idx + 1,
    nodeId: n.nodeId,
    code: n.code,
    name: n.name,
    prob: n.prob,
    hasDualLesson: bank.hasDualLessonIds.includes(n.nodeId),
  }));

  const correctCount = params.history.filter((h) => h.isCorrect).length;
  const totalDurationSec = params.history.reduce((s, h) => s + (h.timeSpentSec ?? 18), 0);
  const overallScore = evaluatedNodes.length > 0
    ? Math.round(evaluatedNodes.reduce((s, n) => s + n.prob, 0) / evaluatedNodes.length)
    : 0;

  return {
    sessionId: params.sessionId,
    studentId: params.studentId,
    studentName: params.studentName,
    subject: bank.subject,
    status: params.status,
    scope: {
      subject: bank.subject,
      grade: params.grade ?? bank.grade,
      chapter: params.chapter ?? bank.chapter,
      maxQuestions: params.maxQuestions,
      candidateNodeCount: bank.candidateNodeCount,
    },
    answeredCount: params.history.length,
    correctCount,
    totalDurationSec,
    overallScore,
    startedAt: params.startedAt,
    completedAt: params.completedAt,
    nodes,
    rootGaps,
    recommendedPath,
    history: params.history,
  };
}

export function seededDiagnosisSessions(studentId: number, studentName: string): {
  summary: DiagnosisSessionSummaryDto;
  report: DiagnosisReportDto;
}[] {
  const mathHistory: DiagnosisStepRecordDto[] = [
    { step: 1, questionId: 8101, kpNodeId: 104, kpCode: 'PEP-19-4', kpName: '图象的平移', isCorrect: false, timeSpentSec: 22 },
    { step: 2, questionId: 8102, kpNodeId: 102, kpCode: 'PEP-19-2', kpName: '一次函数的图象', isCorrect: false, timeSpentSec: 28 },
    { step: 3, questionId: 8103, kpNodeId: 105, kpCode: 'PEP-22-1', kpName: '二次函数顶点式', isCorrect: true, timeSpentSec: 19 },
  ];
  const mathReport = buildDiagnosisReportFromHistory({
    sessionId: 901,
    studentId,
    studentName,
    subject: '数学',
    maxQuestions: 8,
    startedAt: '2026-11-25T10:00:00.000Z',
    completedAt: '2026-11-25T10:04:10.000Z',
    status: 'completed',
    history: mathHistory,
  });

  return [
    {
      summary: {
        id: 901,
        studentId,
        subject: '数学',
        status: 'completed',
        answeredCount: 3,
        correctCount: 1,
        maxQuestions: 8,
        rootGapCount: mathReport.rootGaps.length,
        startedAt: mathReport.startedAt,
        completedAt: mathReport.completedAt,
      },
      report: mathReport,
    },
  ];
}

/** 生成最小合法 PDF 的 data URL，确保离线/mock 环境可点击打开或下载 */
export function buildMockPdfDataUrl(title: string): string {
  const safeAscii = title.replace(/[^\x20-\x7E]/g, '-');
  const pdf = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj',
    `4 0 obj << /Length ${44 + safeAscii.length} >> stream\nBT /F1 14 Tf 50 760 Td (${safeAscii}) Tj ET\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    'xref',
    '0 6',
    '0000000000 65535 f ',
    '0000000009 00000 n ',
    '0000000058 00000 n ',
    '0000000115 00000 n ',
    '0000000241 00000 n ',
    '0000000340 00000 n ',
    'trailer << /Size 6 /Root 1 0 R >>',
    'startxref',
    '410',
    '%%EOF',
  ].join('\n');
  if (typeof btoa === 'function') {
    return `data:application/pdf;base64,${btoa(pdf)}`;
  }
  return `data:application/pdf;base64,${Buffer.from(pdf, 'utf8').toString('base64')}`;
}
