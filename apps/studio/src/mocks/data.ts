/**
 * 智学工坊（@jingyun/studio）MSW Mock 统一数据集与有状态存储
 * - 覆盖数学 / 物理 / 化学三科知识图谱节点（含跨学科先修边）、双模微课剧本、典例自测、
 *   Graph-CAT 自适应诊断、FSRS 闪卡、多学科错题本、学习报告与 Typst PDF 导出。
 * - 所有类型严格 import 自 @jingyun/contracts，零裸十六进制色值。
 */
import {
  colors,
  type AnswerDto,
  type AnswerResponse,
  type AssignmentDto,
  type AttemptDto,
  type AttemptQuestionView,
  type AttemptStatus,
  type CheckKpExampleResultDto,
  type DiagnosisNextStateDto,
  type DiagnosisNodeStateDto,
  type DiagnosisPathItemDto,
  type DiagnosisQuestionView,
  type DiagnosisReportDto,
  type DiagnosisRootGapDto,
  type DiagnosisSessionSummaryDto,
  type DiagnosisStepRecordDto,
  type ErrorCause,
  type FlashcardRating,
  type GenerateHandoutReq,
  type HandoutPdfResultDto,
  type KpEdgeDto,
  type KpGraphDto,
  type KpLessonDto,
  type KpNodeDto,
  type MasteryItemDto,
  type MeDto,
  type MyFeatureDto,
  type QuestionAnswer,
  type QuestionExplainerDto,
  type QuestionFigure,
  type RateFlashcardResultDto,
  type ReviewCardDto,
  type StudentKpCatalogItemDto,
  type StudentKpChapterSummaryDto,
  type StudentKpHubDto,
  type TodayFlashcardsDto,
  type UnifiedLessonScriptDto,
  type WrongBookItemDto,
} from '@jingyun/contracts';

// ============================================================================
// 1. 账号与功能目录
// ============================================================================
const ORG_NAME = '鲸云智学演示空间';
const ORG_SETTINGS: MeDto['orgSettings'] = {
  ai: { qaGuideOnly: true, preGrading: true, classCompanion: true, diagnosis: true },
  studentHours: { start: '06:00', end: '22:30' },
};

export const STUDENT_PASSWORD = 'Student@123';
const STUDENT_NAMES = [
  '林小满', '周子航', '吴佳怡', '郑一鸣', '许诺', '王浩然',
  '刘思琪', '陈嘉树', '赵雨桐', '孙铭', '黄子睿', '李一诺',
];

export const ME_STUDENT: MeDto = {
  id: 4,
  orgId: 1,
  role: 'student',
  name: '林小满',
  orgName: ORG_NAME,
  orgSettings: ORG_SETTINGS,
};

export const STUDENT_LOGINS: Record<string, MeDto> = Object.fromEntries(
  STUDENT_NAMES.map((name, idx) => [
    `S-${String(idx + 1).padStart(4, '0')}`,
    { id: 4 + idx, orgId: 1, role: 'student' as const, name, orgName: ORG_NAME, orgSettings: ORG_SETTINGS },
  ]),
);

export const STUDIO_FEATURES: MyFeatureDto[] = [
  {
    key: 'flashcard_fsrs',
    name: 'FSRS 记忆闪卡与复考',
    stage: 'ga',
    description: '基于科学遗忘曲线的间隔重复闪卡与到期错题复考队列。',
  },
  {
    key: 'graph_diagnosis',
    name: 'Graph-CAT 自适应诊断',
    stage: 'ga',
    description: '沿学科知识图谱先修 DAG 二分溯源，快速定位根源知识断点。',
  },
  {
    key: 'dual_classroom',
    name: '同源双模微课与讲题',
    stage: 'ga',
    description: '动态结构化课件与手写演算白板同屏对照学习。',
  },
  {
    key: 'handout_typst',
    name: 'Typst 出版级讲义导出',
    stage: 'ga',
    description: '支持 A4/B5 诊断报告、专属错题清册与自选考点速查讲义 PDF 编译导出。',
  },
];

// ============================================================================
// 2. 学科知识图谱（数学 graphId=1 / 物理 graphId=2 / 化学 graphId=3）
// ============================================================================
export const kpNodes: KpNodeDto[] = [
  // ---------- 数学（graphId: 1） ----------
  {
    id: 101, graphId: 1, code: 'MATH-19-1', name: '一次函数的概念', parentCode: 'MATH-19', level: 3,
    category: '核心概念', grade: '初二', chapter: '第十九章 一次函数', section: '19.1',
    difficulty: 1, examWeight: 0.78,
    summary: '形如 $y = kx + b\\ (k,b\\text{ 为常数，}k \\neq 0)$ 的函数叫做一次函数；当 $b=0$ 时退化为正比例函数。',
    content: '1. **一般形式**：$y = kx + b$（$k \\neq 0$，自变量次数为 $1$）。\n2. **特例**：当 $b = 0$ 时，$y = kx$ 为正比例函数，图象必过原点 $(0, 0)$。\n3. **判断要点**：先化简再看 $k \\neq 0$ 且 $x$ 的指数为 $1$。',
    meta: {
      stars: 4, freq: '基础必考', tags: ['函数定义', '参数范围'],
      aiIntuition: '一次函数描述的是「匀速变化」：每走一步 $x$ 增 $1$，$y$ 就稳稳增加 $k$，起跑点高度是 $b$。',
      imageSummary: '数轴与变量对应关系图：标注比例系数 $k$ 与初始截距 $b$。',
      quickCheck: {
        q: '若函数 $y = (m-2)x^{|m|-1} + 3$ 是一次函数，求 $m$ 的值。',
        a: '由 $|m|-1 = 1$ 且 $m-2 \\neq 0$，解得 $m = -2$。',
      },
      sides: [
        { no: 1, kind: '易错提醒', title: '切勿遗漏 k ≠ 0', body: '根据指数求得多个解后，务必代回检验一次项系数 $k \\neq 0$。' },
      ],
    },
  },
  {
    id: 102, graphId: 1, code: 'MATH-19-2', name: '一次函数的图象与性质', parentCode: 'MATH-19', level: 3,
    category: '核心概念', grade: '初二', chapter: '第十九章 一次函数', section: '19.2',
    difficulty: 2, examWeight: 0.88,
    summary: '一次函数 $y=kx+b\\ (k\\neq 0)$ 的图象是一条直线，$k$ 决定增减性与倾斜方向，$b$ 决定与 $y$ 轴交点 $(0,b)$。',
    content: '1. **两点画图**：常取 $(0, b)$ 与 $(-\\dfrac{b}{k}, 0)$。\n2. **增减性**：$k > 0$ 时 $y$ 随 $x$ 增大而增大；$k < 0$ 时 $y$ 随 $x$ 增大而减小。\n3. **象限口诀**：由 $k$ 定走势（撇/捺），由 $b$ 定交 $y$ 轴正半轴或负半轴。',
    meta: {
      stars: 5, freq: '高频考点', tags: ['数形结合', '象限分布', '增减性'],
      aiIntuition: '$k$ 决定直线是「上坡」还是「下坡」，$b$ 决定直线在 $y$ 轴上的「起跑高度」。',
      imageSummary: '四象限组合示意：$k>0, b>0$ 过一二三象限；$k<0, b>0$ 过一二四象限。',
      quickCheck: {
        q: '直线 $y = -2x + 4$ 经过哪几个象限？与 $y$ 轴交点坐标是什么？',
        a: '$k=-2<0, b=4>0$，过第一、二、四象限；与 $y$ 轴交点为 $(0, 4)$。',
      },
      sides: [
        { no: 1, kind: '易错提醒', title: '交点坐标需写有序数对', body: '问「与 $y$ 轴交点坐标」必须写 $(0, b)$，不能只写单个数字 $b$。' },
      ],
    },
  },
  {
    id: 103, graphId: 1, code: 'MATH-19-3', name: '待定系数法求一次函数解析式', parentCode: 'MATH-19', level: 3,
    category: '经典方法', grade: '初二', chapter: '第十九章 一次函数', section: '19.3',
    difficulty: 2, examWeight: 0.86,
    summary: '先设解析式 $y=kx+b$，代入已知两点坐标列二元一次方程组，解出 $k,b$ 并回写解析式。',
    content: '1. **四步法**：一设（$y=kx+b$）、二代（代入两点坐标）、三解（解方程组求 $k,b$）、四写（还原解析式）。\n2. **延伸**：求两条直线交点即联立两个解析式求解方程组。',
    meta: {
      stars: 4, freq: '常考方法', tags: ['待定系数法', '方程思想'],
      aiIntuition: '两点确定一条直线，每给一个点就能列一条关于 $k, b$ 的线索方程，两条线索就能锁定唯一直线。',
      quickCheck: {
        q: '一次函数图象过 $(0, 2)$ 和 $(1, 5)$，求解析式。',
        a: '由 $(0,2)$ 得 $b=2$，代入 $(1,5)$ 得 $k=3$，故 $y = 3x + 2$。',
      },
      sides: [
        { no: 1, kind: '方法锦囊', title: '看到 (0, b) 直接读出 b', body: '若已知直线与 $y$ 轴交点，可直接确定 $b$，少解一个未知数。' },
      ],
    },
  },
  {
    id: 104, graphId: 1, code: 'MATH-19-4', name: '一次函数图象的平移', parentCode: 'MATH-19', level: 3,
    category: '常考规律', grade: '初二', chapter: '第十九章 一次函数', section: '19.4',
    difficulty: 2, examWeight: 0.9,
    summary: '直线平移不改变斜率 $k$：上下平移「上加下减」改 $b$，左右平移「左加右减」改 $x$。',
    content: '1. **上下平移**：$y = kx + b$ 上移 $m$ 得 $y = kx + b + m$，下移 $m$ 得 $y = kx + b - m$。\n2. **左右平移**：右移 $n$ 得 $y = k(x - n) + b$，左移 $n$ 得 $y = k(x + n) + b$。\n3. **平行判定**：两直线平行 $\\Leftrightarrow k_1 = k_2$ 且 $b_1 \\neq b_2$。',
    meta: {
      stars: 5, freq: '高频常考', tags: ['平移口诀', '平行直线', '逆向还原'],
      aiIntuition: '上下推只动高度 $b$，左右推要把 $x$ 整个装进括号里再加减，倾斜度 $k$ 从头到尾不变！',
      quickCheck: {
        q: '将直线 $y = 3x - 2$ 向上平移 $5$ 个单位后的解析式是？',
        a: '$y = 3x - 2 + 5 = 3x + 3$。',
      },
      sides: [
        { no: 1, kind: '易错提醒', title: '左右平移别漏括号', body: '向右平移 $2$ 个单位是 $y = k(x-2)+b$，不是 $kx-2+b$！' },
      ],
    },
  },
  {
    id: 105, graphId: 1, code: 'MATH-22-1', name: '二次函数的平移与顶点式', parentCode: 'MATH-22', level: 3,
    category: '重难点', grade: '初三', chapter: '第二十二章 二次函数', section: '22.1',
    difficulty: 3, examWeight: 0.96,
    summary: '顶点式 $y = a(x-h)^2 + k\\ (a\\neq 0)$ 直接揭示开口方向 $a$、对称轴 $x=h$ 与顶点 $(h,k)$。',
    content: '1. **标准形式**：$y = a(x-h)^2 + k\\ (a \\neq 0)$，顶点 $(h, k)$，对称轴 $x = h$。\n2. **平移规则**：从 $y = ax^2$ 出发，「左加右减（改 $x$），上加下减（改 $k$）」。\n3. **配方法**：$y = ax^2+bx+c = a\\left(x+\\dfrac{b}{2a}\\right)^2 + \\dfrac{4ac-b^2}{4a}$。',
    meta: {
      stars: 5, freq: '压轴核心', tags: ['配方法', '数形结合', '最值'],
      aiIntuition: '顶点式就像把抛物线的「山顶或谷底坐标 $(h, k)$」直接贴在解析式脑门上，不用算就能看出来！',
      imageSummary: '抛物线平移坐标系图：以顶点 $(h,k)$ 为核心锚点，开口向上 $k$ 为最小值，开口向下 $k$ 为最大值。',
      quickCheck: {
        q: '抛物线 $y = -3(x+2)^2 + 5$ 的顶点坐标和最大值分别是多少？',
        a: '顶点坐标 $(-2, 5)$；因为 $a=-3<0$ 开口向下，最大值为 $5$。',
      },
      sides: [
        { no: 1, kind: '易错提醒', title: '括号内符号要取反', body: '$y = a(x+2)^2 + 5 = a[x-(-2)]^2 + 5$，因此 $h = -2$，对称轴是 $x = -2$。' },
        { no: 2, kind: '方法锦囊', title: '已知顶点优先设顶点式', body: '题目给出顶点、对称轴或最值时，设顶点式只需再代 1 个点即可求出 $a$。' },
      ],
    },
  },
  {
    id: 106, graphId: 1, code: 'MATH-21-2', name: '一元二次方程求根公式与判别式', parentCode: 'MATH-21', level: 3,
    category: '核心公式', grade: '初三', chapter: '第二十一章 一元二次方程', section: '21.2',
    difficulty: 2, examWeight: 0.92,
    summary: '方程 $ax^2+bx+c=0\\ (a\\neq 0)$ 的判别式 $\\Delta = b^2 - 4ac$ 决定实根个数，求根公式 $x = \\dfrac{-b \\pm \\sqrt{\\Delta}}{2a}$。',
    content: '1. **判别式**：$\\Delta > 0$ 有两个不等实根；$\\Delta = 0$ 有两个相等实根；$\\Delta < 0$ 无实数根。\n2. **韦达定理**：$x_1 + x_2 = -\\dfrac{b}{a}$，$x_1 x_2 = \\dfrac{c}{a}$。',
    meta: {
      stars: 5, freq: '核心必考', tags: ['判别式', '求根公式', '韦达定理'],
      aiIntuition: '根号里的 $\\Delta = b^2-4ac$ 就是「开关」：大于零开两路，等于零合一路，小于零关门无实根。',
      quickCheck: {
        q: '方程 $x^2 - 4x + 4 = 0$ 的判别式与根的情况是？',
        a: '$\\Delta = (-4)^2 - 16 = 0$，有两个相等的实数根 $x_1 = x_2 = 2$。',
      },
      sides: [
        { no: 1, kind: '易错提醒', title: '先化一般式再算 Δ', body: '务必先移项整理为 $ax^2+bx+c=0$，特别留意 $b, c$ 前面的负号。' },
      ],
    },
  },
  {
    id: 107, graphId: 1, code: 'MATH-26-1', name: '反比例函数的图象与性质', parentCode: 'MATH-26', level: 3,
    category: '核心概念', grade: '初三', chapter: '第二十六章 反比例函数', section: '26.1',
    difficulty: 2, examWeight: 0.89,
    summary: '反比例函数 $y = \\dfrac{k}{x}\\ (k\\neq 0)$ 的图象是双曲线，任意一点向两坐标轴作垂线围成矩形面积恒为 $|k|$。',
    content: '1. **象限与增减性**：$k>0$ 在一三象限，在每一象限内 $y$ 随 $x$ 增大而减小；$k<0$ 在二四象限。\n2. **几何意义**：$S_{\\text{矩形}} = |x|\\cdot|y| = |k|$，$S_{\\triangle} = \\dfrac{1}{2}|k|$。',
    meta: {
      stars: 5, freq: '综合高频', tags: ['双曲线', 'k的几何意义', '数形结合'],
      aiIntuition: '反比例就是「乘积守恒 $xy=k$」：横向拉长一倍，纵向就得缩成一半，矩形面积永远等于 $|k|$。',
      quickCheck: {
        q: '反比例函数 $y = \\dfrac{6}{x}$ 上一点 $P$ 向两轴作垂线，所得矩形面积是多少？',
        a: '面积恒为 $|k| = 6$。',
      },
      sides: [
        { no: 1, kind: '易错提醒', title: '增减性须强调「在每一象限内」', body: '跨象限比较大小时，不能直接说 $y$ 随 $x$ 增大而减小！' },
      ],
    },
  },
  {
    id: 108, graphId: 1, code: 'MATH-17-1', name: '勾股定理与应用', parentCode: 'MATH-17', level: 3,
    category: '核心定理', grade: '初二', chapter: '第十七章 勾股定理', section: '17.1',
    difficulty: 2, examWeight: 0.91,
    summary: '直角三角形两直角边平方和等于斜边平方：$a^2 + b^2 = c^2$，广泛用于几何计算与折叠最值。',
    content: '1. **定理**：$\\text{Rt}\\triangle ABC$ 中，$\\angle C = 90^\\circ \\Rightarrow a^2 + b^2 = c^2$。\n2. **逆定理**：若 $a^2 + b^2 = c^2$，则三角形为直角三角形。\n3. **常用勾股数**：$(3,4,5)$、$(5,12,13)$、$(6,8,10)$、$(8,15,17)$。',
    meta: {
      stars: 5, freq: '几何基石', tags: ['直角三角形', '折叠问题', '数形结合'],
      aiIntuition: '两条直角边各自盖起的正方形面积之和，恰好严丝合缝拼出斜边上的大正方形。',
      quickCheck: {
        q: '直角三角形两直角边为 $6$ 和 $8$，斜边长是多少？',
        a: '$c = \\sqrt{6^2 + 8^2} = 10$。',
      },
    },
  },
  {
    id: 109, graphId: 1, code: 'MATH-12-2', name: '全等三角形的判定', parentCode: 'MATH-12', level: 3,
    category: '几何推理', grade: '初二', chapter: '第十二章 全等三角形', section: '12.2',
    difficulty: 2, examWeight: 0.9,
    summary: '掌握 SSS、SAS、ASA、AAS 及直角三角形特有的 HL 五种判定方法，注意 SSA 与 AAA 不能判定全等。',
    content: '1. **一般判定**：SSS、SAS（夹角）、ASA、AAS。\n2. **直角三角形**：HL（斜边和一条直角边对应相等）。\n3. **性质**：全等三角形对应边相等、对应角相等。',
    meta: {
      stars: 5, freq: '证明主干', tags: ['几何证明', '辅助线', '全等模型'],
      aiIntuition: '全等判定就是在找「最少需要锁定哪三个条件，就能把三角形形状和大小完全钉死」。',
      quickCheck: {
        q: '为什么 SSA 不能用来判定一般三角形全等？',
        a: '已知两边及其中一边的对角时，另一边可能摆出锐角与钝角两种不同三角形。',
      },
    },
  },

  // ---------- 物理（graphId: 2） ----------
  {
    id: 204, graphId: 2, code: 'PHY-09-1', name: '液体压强', parentCode: 'PHY-09', level: 3,
    category: '核心规律', grade: '初二', chapter: '第九章 压强', section: '9.2',
    difficulty: 2, examWeight: 0.89,
    summary: '液体内部压强公式 $p = \\rho_{\\text{液}} g h$，只与液体密度和竖直深度 $h$ 有关，与容器形状无关。',
    content: '1. **公式**：$p = \\rho_{\\text{液}} g h$。\n2. **特点**：同种液体同一深度向各个方向压强相等。\n3. **易错**：$h$ 是该点到**自由液面**的竖直距离，不是到容器底部的高度。',
    meta: {
      stars: 5, freq: '力学重点', tags: ['压强计算', '连通器', '深度定义'],
      aiIntuition: '潜水越深耳朵越胀，是因为头顶压着的水柱越高，液体压强只认头顶上方液柱的竖直高度 $h$！',
      quickCheck: {
        q: '水下 $0.5\\text{ m}$ 处的液体压强是多少？（$g=10\\text{ N/kg}$）',
        a: '$p = 1.0\\times 10^3 \\times 10 \\times 0.5 = 5000\\text{ Pa}$。',
      },
    },
  },
  {
    id: 202, graphId: 2, code: 'PHY-10-1', name: '浮力产生的原因与影响因素', parentCode: 'PHY-10', level: 3,
    category: '基础概念', grade: '初二', chapter: '第十章 浮力', section: '10.1',
    difficulty: 2, examWeight: 0.84,
    summary: '液体对物体上下表面的压力差是浮力产生的根本原因：$F_{\\text{浮}} = F_{\\text{向上}} - F_{\\text{向下}}$。',
    content: '1. **产生原因**：浸在液体中的物体下表面深度更大、压强更大，产生向上的压力差。\n2. **方向**：总是竖直向上。\n3. **控制变量**：只与 $\\rho_{\\text{液}}$ 和 $V_{\\text{排}}$ 有关，完全浸没后与深度无关。',
    meta: {
      stars: 4, freq: '概念高频', tags: ['压力差法', '控制变量'],
      aiIntuition: '水越深压强越大，物体底面受到的向上托力一定大于顶面受到的向下压力，这个差值就是浮力！',
      quickCheck: {
        q: '打入河底淤泥里的桥墩受到河水的浮力吗？',
        a: '不受浮力。桥墩下表面没有与水接触，$F_{\\text{向上}} = 0$，没有向上的压力差。',
      },
    },
  },
  {
    id: 201, graphId: 2, code: 'PHY-10-2', name: '阿基米德原理', parentCode: 'PHY-10', level: 3,
    category: '核心实验定律', grade: '初二', chapter: '第十章 浮力', section: '10.2',
    difficulty: 3, examWeight: 0.96,
    summary: '浸在液体中的物体受到向上的浮力，浮力的大小等于它排开的液体所受的重力：$F_{\\text{浮}} = G_{\\text{排}} = \\rho_{\\text{液}} g V_{\\text{排}}$。',
    content: '1. **原理**：$F_{\\text{浮}} = G_{\\text{排}} = m_{\\text{排}}g = \\rho_{\\text{液}} g V_{\\text{排}}$。\n2. **实验验证**：先测空桶重 $G_{\\text{桶}}$ 与物重 $G$，浸入满溢水杯读 $F_{\\text{拉}}$，对比 $G-F_{\\text{拉}}$ 与 $G_{\\text{总}}-G_{\\text{桶}}$。\n3. **适用范围**：同时适用于液体与气体。',
    meta: {
      stars: 5, freq: '核心必考', tags: ['实验探究', '公式计算', '溢水杯'],
      aiIntuition: '把浮力想象成「被物体挤走的那份液体在喊：把我的位置还给我」——挤走多重的水，液体就托你多重！',
      imageSummary: '溢水杯实验四步图：称重法求 $F_{\\text{浮}} = G - F_{\\text{拉}}$ 与排开水重 $G_{\\text{排}}$ 等值验证。',
      quickCheck: {
        q: '同体积铜球分别浸没在清水和浓盐水中，在哪种液体里受到的浮力更大？',
        a: '浓盐水。因为 $V_{\\text{排}}$ 相同且浓盐水密度 $\\rho_{\\text{液}}$ 更大。',
      },
      sides: [
        { no: 1, kind: '易错提醒', title: '切勿把物体密度当液体密度', body: '公式中的 $\\rho_{\\text{液}}$ 永远是液体密度，单位换算注意 $1\\text{ cm}^3 = 10^{-6}\\text{ m}^3$。' },
        { no: 2, kind: '实验细节', title: '溢水杯须事先装满', body: '未装满会导致排出的水偏少，测得 $G_{\\text{排}} < F_{\\text{浮}}$。' },
      ],
    },
  },
  {
    id: 203, graphId: 2, code: 'PHY-10-3', name: '物体的浮沉条件及应用', parentCode: 'PHY-10', level: 3,
    category: '综合应用', grade: '初二', chapter: '第十章 浮力', section: '10.3',
    difficulty: 3, examWeight: 0.92,
    summary: '比较 $F_{\\text{浮}}$ 与 $G_{\\text{物}}$（或实心物体 $\\rho_{\\text{物}}$ 与 $\\rho_{\\text{液}}$）判断上浮、悬浮与下沉；漂浮与悬浮均满足 $F_{\\text{浮}} = G_{\\text{物}}$。',
    content: '1. **漂浮**：$F_{\\text{浮}} = G_{\\text{物}}$，$V_{\\text{排}} < V_{\\text{物}}$，$\\rho_{\\text{物}} < \\rho_{\\text{液}}$。\n2. **悬浮**：$F_{\\text{浮}} = G_{\\text{物}}$，$V_{\\text{排}} = V_{\\text{物}}$，$\\rho_{\\text{物}} = \\rho_{\\text{液}}$。\n3. **应用**：轮船（排水量）、潜水艇（改自身重力）、密度计（恒漂浮）。',
    meta: {
      stars: 5, freq: '综合压轴', tags: ['浮沉判定', '密度计', '轮船潜水艇'],
      aiIntuition: '漂浮的密度计无论放在哪种液体里，重力不变所以浮力永远不变，液体越稠吃水越浅！',
      quickCheck: {
        q: '轮船从淡水河驶入海水时，受到的浮力如何变化？吃水深度如何变化？',
        a: '始终漂浮，浮力等于船重保持不变；海水密度大，故 $V_{\\text{排}}$ 变小，船体上浮一些。',
      },
    },
  },
  {
    id: 205, graphId: 2, code: 'PHY-17-1', name: '欧姆定律与 I-U 图象', parentCode: 'PHY-17', level: 3,
    category: '核心定律', grade: '初三', chapter: '第十七章 欧姆定律', section: '17.2',
    difficulty: 3, examWeight: 0.95,
    summary: '导体中的电流跟导体两端的电压成正比，跟导体的电阻成反比：$I = \\dfrac{U}{R}$。',
    content: '1. **核心公式**：$I = \\dfrac{U}{R}$，变形式 $U = IR$、$R = \\dfrac{U}{I}$（仅用于计算，电阻本身由材料/长度/横截面积决定）。\n2. **图象理解**：定值电阻的 $I\\text{-}U$ 图象是过原点的正比例直线，斜率 $k = \\dfrac{1}{R}$。',
    meta: {
      stars: 5, freq: '电学核心', tags: ['欧姆定律', 'I-U图象', '控制变量'],
      aiIntuition: '电压 $U$ 是「推力」，电阻 $R$ 是「阻碍」，电流 $I$ 是「车流量」——推力越大车流越快，路越堵车流越慢。',
      quickCheck: {
        q: '电阻两端电压增大为原来的 2 倍时，该定值电阻的阻值如何变化？',
        a: '阻值不变！电阻是导体本身的性质，与电压、电流无关。',
      },
      sides: [
        { no: 1, kind: '跨学科桥梁', title: '与数学正/反比例函数同源', body: '$R$ 一定时 $I = \\frac{1}{R} U$ 是正比例函数；$U$ 一定时 $I = \\frac{U}{R}$ 是反比例函数。' },
      ],
    },
  },
  {
    id: 206, graphId: 2, code: 'PHY-17-3', name: '动态电路分析', parentCode: 'PHY-17', level: 3,
    category: '重难点', grade: '初三', chapter: '第十七章 欧姆定律', section: '17.4',
    difficulty: 3, examWeight: 0.93,
    summary: '滑动变阻器滑片移动或开关闭合时，按「串并联识别 → 局部电阻变化 → 总电阻与总电流 → 各表电压分配」四步推理。',
    content: '1. **串联分压**：$\\dfrac{U_1}{U_2} = \\dfrac{R_1}{R_2}$，电阻越大分得电压越多。\n2. **并联分流**：各支路互不影响，电压恒等于电源电压。\n3. **口诀**：串同并反，先定总电流，再算定值电阻电压，最后求变阻器电压。',
    meta: {
      stars: 5, freq: '电学高频', tags: ['动态电路', '滑动变阻器', '电表示数'],
      aiIntuition: '串联电路里两个电阻一起分电源的总电压，谁阻值变大，谁就能「抢走」更多电压份额。',
      quickCheck: {
        q: '串联电路中滑动变阻器接入阻值变大，电路总电流和定值电阻两端电压怎样变？',
        a: '总电阻变大 $\\Rightarrow$ 总电流变小 $\\Rightarrow$ 定值电阻电压 $U=IR$ 变小，变阻器分压变大。',
      },
    },
  },

  // ---------- 化学（graphId: 3） ----------
  {
    id: 302, graphId: 3, code: 'CHEM-02-1', name: '空气的组成与氧气含量测定', parentCode: 'CHEM-02', level: 3,
    category: '经典实验', grade: '初三', chapter: '第二单元 我们周围的空气', section: '课题1',
    difficulty: 2, examWeight: 0.88,
    summary: '空气按体积计氮气约占 $78\\%$、氧气约占 $21\\%$；红磷燃烧消耗氧气造成集气瓶压强减小，水倒吸入约 $1/5$ 体积。',
    content: '1. **实验原理**：$4\\text{P} + 5\\text{O}_2 \\xrightarrow{\\text{点燃}} 2\\text{P}_2\\text{O}_5$（产物为固体，不占气体体积）。\n2. **偏小原因**：红磷不足、装置漏气、未冷却到室温就打开止水夹。\n3. **偏大原因**：弹簧夹未夹紧或燃烧匙伸入过慢导致瓶内热空气逸出。',
    meta: {
      stars: 4, freq: '实验常考', tags: ['红磷实验', '压强差', '误差分析'],
      aiIntuition: '红磷把瓶里的氧气「吃成固体烟」，瓶内气压变小，外面的大气压就把水推进来补位！',
      quickCheck: {
        q: '能否用木炭代替红磷测定空气中氧气含量？',
        a: '不能。木炭燃烧生成气体 $\\text{CO}_2$，集气瓶内压强几乎不变，水无法正常进入。',
      },
    },
  },
  {
    id: 301, graphId: 3, code: 'CHEM-02-3', name: '实验室制取氧气', parentCode: 'CHEM-02', level: 3,
    category: '必考实验', grade: '初三', chapter: '第二单元 我们周围的空气', section: '课题3',
    difficulty: 2, examWeight: 0.94,
    summary: '掌握高锰酸钾加热与过氧化氢催化分解制取氧气的反应原理、装置选择、收集与验满方法。',
    content: '1. **高锰酸钾**：$2\\text{KMnO}_4 \\xrightarrow{\\Delta} \\text{K}_2\\text{MnO}_4 + \\text{MnO}_2 + \\text{O}_2\\uparrow$（试管口放棉花）。\n2. **过氧化氢**：$2\\text{H}_2\\text{O}_2 \\xrightarrow{\\text{MnO}_2} 2\\text{H}_2\\text{O} + \\text{O}_2\\uparrow$（固液常温型）。\n3. **验满**：将带火星木条放在集气瓶**瓶口**，复燃即满。',
    meta: {
      stars: 5, freq: '实验必考', tags: ['气体制备', '催化剂', '装置选择'],
      aiIntuition: '记住「茶庄定点收利息」七步流程，最后结束时一定先撤导管再熄灯，防止冷水倒吸炸裂试管！',
      quickCheck: {
        q: '用高锰酸钾制取氧气结束时，为什么要先移出导管再熄灭酒精灯？',
        a: '防止水槽中的冷水倒吸进入炽热试管，导致试管骤冷炸裂。',
      },
      sides: [
        { no: 1, kind: '操作红线', title: '试管口放一团棉花', body: '加热高锰酸钾时在试管口放棉花，防止粉末随气流进入导管堵塞。' },
      ],
    },
  },
  {
    id: 303, graphId: 3, code: 'CHEM-05-1', name: '质量守恒定律与化学方程式配平', parentCode: 'CHEM-05', level: 3,
    category: '核心定律', grade: '初三', chapter: '第五单元 化学方程式', section: '课题1',
    difficulty: 3, examWeight: 0.96,
    summary: '参加化学反应的各物质质量总和等于反应后生成的各物质质量总和；微观本质是原子的种类、数目与质量三不变。',
    content: '1. **微观三不变**：原子种类、原子数目、原子质量不变；元素种类与质量不变。\n2. **配平方法**：最小公倍数法、奇数配偶法、观察法与定一法。\n3. **比例计算**：利用化学方程式中相对分子质量之比列一元一次方程求解。',
    meta: {
      stars: 5, freq: '化学基石', tags: ['质量守恒', '配平技巧', '微观实质'],
      aiIntuition: '化学反应就像把乐高积木拆开重拼：分子变了样式，但每一块原子积木既没多也没少，总重量当然守恒！',
      quickCheck: {
        q: '配平铁在氧气中燃烧的化学方程式：$\\text{Fe} + \\text{O}_2 \\to \\text{Fe}_3\\text{O}_4$。',
        a: '$3\\text{Fe} + 2\\text{O}_2 \\xrightarrow{\\text{点燃}} \\text{Fe}_3\\text{O}_4$。',
      },
    },
  },
  {
    id: 304, graphId: 3, code: 'CHEM-10-2', name: '酸碱盐的性质与中和反应', parentCode: 'CHEM-10', level: 3,
    category: '综合重难点', grade: '初三', chapter: '第十单元 酸和碱', section: '课题2',
    difficulty: 3, examWeight: 0.95,
    summary: '酸与碱作用生成盐和水的反应叫做中和反应，微观实质是 $\\text{H}^+ + \\text{OH}^- = \\text{H}_2\\text{O}$，伴随 pH 曲线突变。',
    content: '1. **中和反应**：$\\text{HCl} + \\text{NaOH} = \\text{NaCl} + \\text{H}_2\\text{O}$。\n2. **pH 图象**：向碱中滴酸时 pH 从 $>7$ 逐渐下降经过 $7$ 降至 $<7$。\n3. **复分解条件**：生成沉淀、气体或水三者至少满足其一。',
    meta: {
      stars: 5, freq: '压轴专题', tags: ['酸碱盐', '中和反应', 'pH图象'],
      aiIntuition: '酸的 $\\text{H}^+$ 和碱的 $\\text{OH}^-$ 见面牵手变成中性的水分子，用酚酞试液由红刚好褪成无色就能抓到终点！',
      quickCheck: {
        q: '向滴有酚酞的氢氧化钠溶液中逐滴加入稀盐酸，溶液颜色如何变化？',
        a: '溶液由红色逐渐变为无色，说明碱性消失、发生了中和反应。',
      },
    },
  },
  {
    id: 305, graphId: 3, code: 'CHEM-06-2', name: '实验室制取二氧化碳', parentCode: 'CHEM-06', level: 3,
    category: '必考实验', grade: '初三', chapter: '第六单元 碳和碳的氧化物', section: '课题2',
    difficulty: 2, examWeight: 0.9,
    summary: '用大理石（或石灰石）与稀盐酸在常温下反应制取 $\\text{CO}_2$，只能用向上排空气法收集。',
    content: '1. **反应原理**：$\\text{CaCO}_3 + 2\\text{HCl} = \\text{CaCl}_2 + \\text{H}_2\\text{O} + \\text{CO}_2\\uparrow$。\n2. **收集方法**：密度比空气大且能溶于水 $\\Rightarrow$ 向上排空气法。\n3. **检验与验满**：澄清石灰水变浑浊为检验；燃着木条放瓶口熄灭为验满。',
    meta: {
      stars: 4, freq: '高频实验', tags: ['二氧化碳', '气体收集', '验满'],
      aiIntuition: '常温固液反应不用酒精灯，像倒重气体一样把 $\\text{CO}_2$ 沉在集气瓶底，把轻的空气顶出去！',
      quickCheck: {
        q: '为什么不能用稀硫酸代替稀盐酸与大理石反应制取二氧化碳？',
        a: '生成的硫酸钙微溶于水，覆盖在大理石表面会阻止反应继续进行。',
      },
    },
  },
];

export const kpGraphs: KpGraphDto[] = [
  { id: 1, code: 'studio-math-junior', graphType: 'curriculum_knowledge', subject: '数学', nodeCount: kpNodes.filter((n) => n.graphId === 1).length },
  { id: 2, code: 'studio-physics-junior', graphType: 'curriculum_knowledge', subject: '物理', nodeCount: kpNodes.filter((n) => n.graphId === 2).length },
  { id: 3, code: 'studio-chemistry-junior', graphType: 'curriculum_knowledge', subject: '化学', nodeCount: kpNodes.filter((n) => n.graphId === 3).length },
];

const nodeById = new Map<number, KpNodeDto>(kpNodes.map((n) => [n.id, n]));
const subjectByGraphId = new Map<number, string>(kpGraphs.map((g) => [g.id, g.subject]));

function makeEdge(
  id: number,
  fromNodeId: number,
  toNodeId: number,
  relation: KpEdgeDto['relation'],
  rationale: string,
): KpEdgeDto {
  const from = nodeById.get(fromNodeId)!;
  const to = nodeById.get(toNodeId)!;
  const fromSubject = subjectByGraphId.get(from.graphId) ?? '数学';
  const toSubject = subjectByGraphId.get(to.graphId) ?? '数学';
  return {
    id,
    graphId: to.graphId,
    fromNodeId: from.id,
    fromCode: from.code,
    fromName: from.name,
    fromSubject,
    toNodeId: to.id,
    toCode: to.code,
    toName: to.name,
    toSubject,
    relation,
    confidence: 0.94,
    rationale,
    crossSubject: fromSubject !== toSubject,
  };
}

/** 先修依赖边 + 跨学科先修边（数学 → 物理 / 化学） */
export const kpEdges: KpEdgeDto[] = [
  // 数学内部先修链
  makeEdge(1, 101, 102, 'prerequisite', '理解一次函数定义是绘制直线图象与分析 k、b 性质的前提'),
  makeEdge(2, 102, 103, 'prerequisite', '由图象上的点反求解析式需先理解直线与坐标对应关系'),
  makeEdge(3, 102, 104, 'prerequisite', '斜率 k 与截距 b 的几何意义是掌握直线平移规律的基础'),
  makeEdge(4, 104, 105, 'prerequisite', '一次函数「左加右减、上加下减」直接迁移到二次函数顶点式平移'),
  makeEdge(5, 106, 105, 'prerequisite', '一元二次方程配方法与判别式支撑二次函数配方与交点分析'),
  makeEdge(6, 102, 107, 'related', '一次函数与反比例函数交点常结合数形结合与面积问题综合考查'),
  makeEdge(7, 109, 108, 'related', '全等三角形构造与勾股定理计算常在几何压轴中联用'),
  // 物理内部先修链
  makeEdge(8, 204, 202, 'prerequisite', '液体压强随深度增大是物体上下表面产生浮力压力差的根源'),
  makeEdge(9, 202, 201, 'prerequisite', '明确浮力影响因素后，通过溢水杯实验建立阿基米德定量公式'),
  makeEdge(10, 201, 203, 'prerequisite', '结合阿基米德原理与二力平衡即可推导物体的浮沉条件'),
  makeEdge(11, 205, 206, 'prerequisite', '动态电路的电流与分压变化均以欧姆定律为基础逐步推理'),
  // 化学内部先修链
  makeEdge(12, 302, 301, 'prerequisite', '认识空气组成与氧气性质后，进一步掌握实验室制取氧气的方法'),
  makeEdge(13, 301, 305, 'prerequisite', '气体发生装置与收集装置的选择思路可从制氧直接迁移到制二氧化碳'),
  makeEdge(14, 301, 303, 'prerequisite', '制氧分解反应是理解质量守恒与化学方程式配平的典型实例'),
  makeEdge(15, 303, 304, 'prerequisite', '书写并配平中和反应方程式是分析酸碱盐定量关系的前提'),
  // 跨学科先修桥（数学 → 物理 / 化学，物理 → 化学）
  makeEdge(16, 102, 205, 'prerequisite', '物理定值电阻的 I-U 图象本质是过原点的一次（正比例）函数图象'),
  makeEdge(17, 107, 205, 'prerequisite', '电压恒定时电流 I 与电阻 R 成反比例函数关系'),
  makeEdge(18, 204, 302, 'prerequisite', '红磷测氧实验中水倒吸入集气瓶的核心驱动力是瓶内外压强差'),
  makeEdge(19, 103, 303, 'prerequisite', '根据化学方程式列比例式与待定系数解方程同属线性代数求解思想'),
];

// ============================================================================
// 3. 双模微课剧本（阿基米德原理 / 二次函数顶点式 / 一次函数图象 / 欧姆定律 / 制取氧气）
// ============================================================================
const ARCHIMEDES_SCRIPT: UnifiedLessonScriptDto = {
  version: 1,
  kind: 'kp_lesson',
  source: 'template',
  title: '阿基米德原理与浮力计算',
  subject: '物理',
  kpCode: 'PHY-10-2',
  kpName: '阿基米德原理',
  defaultSkin: 'academic',
  slides: [
    {
      seq: 1,
      template: 'hook_prereq',
      title: '现象引入：按压矿泉水瓶与排开的水',
      subtitle: '把物体浸入装满水的溢水杯，排开的水重与浮力有什么关系？',
      boardColumnTitle: '一、探究浮力本质',
      prereqChips: [{ nodeId: 202, code: 'PHY-10-1', name: '浮力产生的原因与影响因素' }],
      blocks: [
        {
          id: 'st-arch-s1-b1', revealAtBeat: 0, label: '生活直觉', tone: 'primary',
          bodyLatex: '将空矿泉水瓶按入水中，浸入体积 $V_{\\text{排}}$ 越大，手感受到向上的托力 $F_{\\text{浮}}$ 越强，同时溢出的水也越多。',
        },
        {
          id: 'st-arch-s1-b2', revealAtBeat: 1, label: '定量猜想', tone: 'green',
          bodyLatex: '浮力大小是否恰好等于排开那部分液体所受的重力 $G_{\\text{排}}$？',
          noteLatex: '先回顾前置：浮力只与 $\\rho_{\\text{液}}$ 和 $V_{\\text{排}}$ 有关。',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: '先从生活直觉出发：瓶子按得越深，排出的水越多，手感受到的托力也越大。',
          focusBlockId: 'st-arch-s1-b1', guideStyle: 'accent_bar',
          boardCard: { id: 'st-arch-bc1', kind: 'heading', label: '核心问题', bodyLatex: '探究 $F_{\\text{浮}}$ 与 $G_{\\text{排}}$ 的定量关系', circleSnippet: '$G_{\\text{排}}$' },
        },
        {
          seq: 2,
          narration: '结合前置知识里的 $\\rho_{\\text{液}}$ 和 $V_{\\text{排}}$，我们马上展开核心公式。',
          focusBlockId: 'st-arch-s1-b2', guideStyle: 'circle',
          boardCard: { id: 'st-arch-bc2', kind: 'points', label: '影响因素', bodyLatex: '两要素：液体密度 $\\rho_{\\text{液}}$、排开液体体积 $V_{\\text{排}}$' },
        },
      ],
    },
    {
      seq: 2,
      template: 'formula_anatomy',
      title: '公式解剖：阿基米德原理',
      subtitle: '浸在液体中的物体所受浮力等于它排开液体所受的重力',
      boardColumnTitle: '二、公式逐项拆解',
      formulaHeroLatex: 'F_{\\text{浮}} = G_{\\text{排}} = \\rho_{\\text{液}} g V_{\\text{排}}',
      blocks: [
        {
          id: 'st-arch-s2-b1', revealAtBeat: 0, label: '核心等式', tone: 'primary',
          bodyLatex: '称重法测得 $F_{\\text{浮}} = G - F_{\\text{拉}}$，实验对比发现恒等于溢出水重 $G_{\\text{排}}$。',
        },
        {
          id: 'st-arch-s2-b2', revealAtBeat: 1, label: '密度必看液体', tone: 'orange',
          bodyLatex: '$\\rho_{\\text{液}}$ 永远指**液体密度**（不是物体密度），单位用 $\\text{kg/m}^3$。',
        },
        {
          id: 'st-arch-s2-b3', revealAtBeat: 2, label: '体积看排开部分', tone: 'green',
          bodyLatex: '漂浮时 $V_{\\text{排}} < V_{\\text{物}}$；完全浸没时 $V_{\\text{排}} = V_{\\text{物}}$，单位用 $\\text{m}^3$。',
        },
      ],
      beats: [
        {
          seq: 1, narration: '牢记核心等式：浮力等于排开液体所受的重力。',
          focusBlockId: 'st-arch-s2-b1', guideStyle: 'accent_bar',
          boardCard: { id: 'st-arch-bc3', kind: 'formula', label: '核心公式', bodyLatex: '$$F_{\\text{浮}} = G_{\\text{排}} = \\rho_{\\text{液}} g V_{\\text{排}}$$' },
        },
        {
          seq: 2, narration: '特别留意下标：$\\rho$ 是液体密度，千万不要代入物体密度！',
          focusBlockId: 'st-arch-s2-b2', guideStyle: 'circle',
          boardCard: { id: 'st-arch-bc4', kind: 'mistake', label: '避坑提醒', bodyLatex: '用 $\\rho_{\\text{液}}$，不是 $\\rho_{\\text{物}}$！', circleSnippet: '\\rho_{\\text{液}}' },
        },
        {
          seq: 3, narration: '完全浸没后排开体积等于物体体积，此后浮力与深度无关。',
          focusBlockId: 'st-arch-s2-b3', guideStyle: 'laser',
          boardCard: { id: 'st-arch-bc5', kind: 'points', label: '体积换算', bodyLatex: '$1\\text{ cm}^3 = 10^{-6}\\text{ m}^3$；完全浸没 $V_{\\text{排}} = V_{\\text{物}}$' },
        },
      ],
    },
    {
      seq: 3,
      template: 'split_live_lab',
      title: '左讲右演：溢水杯探究实验',
      subtitle: '交互观察石块浸入溢水杯与测力计示数变化',
      boardColumnTitle: '三、溢水杯实验',
      anim: {
        templateId: 'phys-buoyancy-archimedes',
        title: '阿基米德原理',
        stepByBeat: [0, 1, 2],
      },
      blocks: [
        { id: 'st-arch-s3-b1', revealAtBeat: 0, label: '① 先测空桶与物重', bodyLatex: '记录空桶重 $G_{\\text{桶}}$ 与物体空气中重力 $G$。', tone: 'primary' },
        { id: 'st-arch-s3-b2', revealAtBeat: 1, label: '② 浸没读拉力', bodyLatex: '浸入满水溢水杯，得 $F_{\\text{浮}} = G - F_{\\text{拉}}$。', tone: 'violet' },
        { id: 'st-arch-s3-b3', revealAtBeat: 2, label: '③ 对比排开水重', bodyLatex: '算得 $G_{\\text{排}} = G_{\\text{总}} - G_{\\text{桶}}$，验证 $F_{\\text{浮}} = G_{\\text{排}}$。', tone: 'green' },
      ],
      beats: [
        { seq: 1, narration: '先测空桶重力再接水，可避免桶壁沾水导致误差。', focusBlockId: 'st-arch-s3-b1', guideStyle: 'accent_bar', boardCard: { id: 'st-arch-bc6', kind: 'points', label: '步骤 1', bodyLatex: '先测 $G_{\\text{桶}}$ 和 $G$' } },
        { seq: 2, narration: '石块浸入满杯水中，示数减小量即为浮力。', focusBlockId: 'st-arch-s3-b2', guideStyle: 'laser', boardCard: { id: 'st-arch-bc7', kind: 'formula', label: '步骤 2', bodyLatex: '$F_{\\text{浮}} = G - F_{\\text{拉}}$' } },
        { seq: 3, narration: '对比发现两者数值相等，注意溢水杯必须事先装满！', focusBlockId: 'st-arch-s3-b3', guideStyle: 'circle', boardCard: { id: 'st-arch-bc8', kind: 'summary', label: '实验结论', bodyLatex: '$F_{\\text{浮}} = G_{\\text{排}}$，溢水杯须事先装满' } },
      ],
    },
    {
      seq: 4,
      template: 'four_quadrant_summary',
      title: '四色收束卡 & 随堂秒测',
      subtitle: '考前 30 秒速览公式、单位与避坑口诀',
      boardColumnTitle: '四、考场收束',
      blocks: [
        { id: 'st-arch-s4-b1', revealAtBeat: 0, label: '核心公式', bodyLatex: '$F_{\\text{浮}} = G_{\\text{排}} = \\rho_{\\text{液}} g V_{\\text{排}}$', tone: 'primary' },
        { id: 'st-arch-s4-b2', revealAtBeat: 0, label: '单位换算', bodyLatex: '$1\\text{ cm}^3 = 10^{-6}\\text{ m}^3$，$1\\text{ g/cm}^3 = 10^3\\text{ kg/m}^3$', tone: 'orange' },
        { id: 'st-arch-s4-b3', revealAtBeat: 1, label: '反推密度', bodyLatex: '由 $V_{\\text{物}} = V_{\\text{排}} = \\dfrac{F_{\\text{浮}}}{\\rho_{\\text{液}} g}$ 结合 $G$ 求密度', tone: 'green' },
        { id: 'st-arch-s4-b4', revealAtBeat: 1, label: '避坑口诀', bodyLatex: '浸没不看深度，浮力不看物重，溢水必须装满！', tone: 'red' },
      ],
      checkpoint: {
        stemLatex: '将体积为 $200\\text{ cm}^3$ 的金属块完全浸没在水中（$g=10\\text{ N/kg}$），它受到的浮力是（  ）',
        options: [
          { label: 'A', contentLatex: '$0.2\\text{ N}$' },
          { label: 'B', contentLatex: '$2\\text{ N}$' },
          { label: 'C', contentLatex: '$20\\text{ N}$' },
          { label: 'D', contentLatex: '$2000\\text{ N}$' },
        ],
        correctLabel: 'B',
        explanationLatex: '$V_{\\text{排}} = 2\\times 10^{-4}\\text{ m}^3$，故 $F_{\\text{浮}} = 10^3 \\times 10 \\times 2\\times 10^{-4} = 2\\text{ N}$。',
      },
      beats: [
        { seq: 1, narration: '重点核对体积单位换算，别少乘 $10^{-6}$。', focusBlockId: 'st-arch-s4-b2', guideStyle: 'accent_bar', boardCard: { id: 'st-arch-bc9', kind: 'summary', label: '单位换算', bodyLatex: '$200\\text{ cm}^3 = 2\\times 10^{-4}\\text{ m}^3$' } },
        { seq: 2, narration: '完成下方随堂秒测，检验自己是否真正掌握！', focusBlockId: 'st-arch-s4-b3', guideStyle: 'circle', boardCard: { id: 'st-arch-bc10', kind: 'formula', label: '验算结果', bodyLatex: '$F_{\\text{浮}} = 2\\text{ N}$' } },
      ],
    },
  ],
};

const QUADRATIC_VERTEX_SCRIPT: UnifiedLessonScriptDto = {
  version: 1,
  kind: 'kp_lesson',
  source: 'template',
  title: '二次函数的平移与顶点式',
  subject: '数学',
  kpCode: 'MATH-22-1',
  kpName: '二次函数的平移与顶点式',
  defaultSkin: 'academic',
  slides: [
    {
      seq: 1,
      template: 'hook_prereq',
      title: '从直线平移迁移到抛物线平移',
      subtitle: '为什么顶点式一眼就能读出顶点与最值？',
      boardColumnTitle: '一、平移规律迁移',
      prereqChips: [{ nodeId: 104, code: 'MATH-19-4', name: '一次函数图象的平移' }],
      blocks: [
        { id: 'st-quad-s1-b1', revealAtBeat: 0, label: '知识迁移', bodyLatex: '把「左加右减、上加下减」搬到 $y=ax^2$ 上，就得到 $y = a(x-h)^2 + k$。', tone: 'primary' },
        { id: 'st-quad-s1-b2', revealAtBeat: 1, label: '顶点本质', bodyLatex: '因为 $(x-h)^2 \\ge 0$，当 $x=h$ 时平方项归零，此时 $(h, k)$ 就是抛物线顶点！', tone: 'green' },
      ],
      beats: [
        { seq: 1, narration: '直线平移口诀同样适用于抛物线平移。', focusBlockId: 'st-quad-s1-b1', guideStyle: 'accent_bar', boardCard: { id: 'st-quad-bc1', kind: 'heading', label: '平移迁移', bodyLatex: '$y=ax^2 \\to y=a(x-h)^2+k$' } },
        { seq: 2, narration: '令平方项括号内等于 0，就立刻锁定顶点坐标 $(h, k)$。', focusBlockId: 'st-quad-s1-b2', guideStyle: 'circle', boardCard: { id: 'st-quad-bc2', kind: 'points', label: '顶点坐标', bodyLatex: '顶点 $(h, k)$，对称轴 $x = h$', circleSnippet: '(h, k)' } },
      ],
    },
    {
      seq: 2,
      template: 'formula_anatomy',
      title: '公式解剖：参数 a、h、k 分工',
      subtitle: '括内反号取 $h$，括外原号取 $k$',
      boardColumnTitle: '二、三要素分工',
      formulaHeroLatex: 'y = a(x - h)^2 + k \\quad (a \\neq 0)',
      blocks: [
        { id: 'st-quad-s2-b1', revealAtBeat: 0, label: 'a 定开口与胖瘦', bodyLatex: '$a>0$ 开口向上有最小值；$a<0$ 开口向下有最大值；平移时 $a$ 不变。', tone: 'primary' },
        { id: 'st-quad-s2-b2', revealAtBeat: 1, label: 'h 定对称轴（反号！）', bodyLatex: '$y=2(x+3)^2-1$ 中 $x+3 = x-(-3)$，故 $h=-3$，对称轴 $x=-3$。', tone: 'red' },
        { id: 'st-quad-s2-b3', revealAtBeat: 2, label: 'k 定最值高度', bodyLatex: '顶点纵坐标直接保留符号取 $k$。', tone: 'green' },
      ],
      beats: [
        { seq: 1, narration: '先看 $a$：决定抛物线开口方向与宽窄。', focusBlockId: 'st-quad-s2-b1', guideStyle: 'accent_bar', boardCard: { id: 'st-quad-bc3', kind: 'formula', label: '三要素', bodyLatex: '开口看 $a$，对称轴看 $x=h$，最值看 $k$' } },
        { seq: 2, narration: '最常踩的坑是括号内符号：$x+3$ 对应 $h=-3$！', focusBlockId: 'st-quad-s2-b2', guideStyle: 'circle', boardCard: { id: 'st-quad-bc4', kind: 'mistake', label: '符号陷阱', bodyLatex: '$y=2(x+3)^2-1$ 顶点是 $(-3, -1)$', circleSnippet: '(-3, -1)' } },
        { seq: 3, narration: '记住口诀：括内反号取 $h$，括外原号取 $k$。', focusBlockId: 'st-quad-s2-b3', guideStyle: 'laser', boardCard: { id: 'st-quad-bc5', kind: 'summary', label: '速记口诀', bodyLatex: '括内反号取 $h$，括外原号取 $k$' } },
      ],
    },
    {
      seq: 3,
      template: 'split_live_lab',
      title: '左讲右演：抛物线平移交互观察',
      subtitle: '拖动观察顶点 $(h, k)$ 移动如何改变解析式',
      boardColumnTitle: '三、动态平移演练',
      anim: {
        templateId: 'math-func-quadratic-vertex',
        title: '二次函数的平移与顶点式',
        stepByBeat: [0, 1],
      },
      blocks: [
        { id: 'st-quad-s3-b1', revealAtBeat: 0, label: '配方法三步', bodyLatex: '$y=2x^2-8x+5 = 2(x^2-4x)+5 = 2(x-2)^2 - 3$，负半方出括号必乘 $a$！', tone: 'primary' },
        { id: 'st-quad-s3-b2', revealAtBeat: 1, label: '盯顶点平移法', bodyLatex: '平移抛物线时直接平移顶点坐标，再代回顶点式最不容易算反符号。', tone: 'green' },
      ],
      beats: [
        { seq: 1, narration: '配方法最后一步切记把负半方乘以系数 $a$ 再移出括号。', focusBlockId: 'st-quad-s3-b1', guideStyle: 'accent_bar', boardCard: { id: 'st-quad-bc6', kind: 'formula', label: '配方法示例', bodyLatex: '$y=2(x-2)^2 - 3$' } },
        { seq: 2, narration: '遇到平移题，先平移顶点再代回顶点式，又快又稳！', focusBlockId: 'st-quad-s3-b2', guideStyle: 'circle', boardCard: { id: 'st-quad-bc7', kind: 'points', label: '盯顶点法', bodyLatex: '原顶点 $(h,k) \\to$ 新顶点 $\\to$ 代回顶点式' } },
      ],
    },
    {
      seq: 4,
      template: 'active_checkpoint',
      title: '随堂秒测过关',
      subtitle: '用盯顶点法 3 秒解出平移后解析式',
      boardColumnTitle: '四、随堂检测',
      blocks: [
        { id: 'st-quad-s4-b1', revealAtBeat: 0, label: '思路提示', bodyLatex: '先读出原抛物线顶点，再按左减右加横坐标、上加下减纵坐标写出新顶点。', tone: 'primary' },
      ],
      checkpoint: {
        stemLatex: '将抛物线 $y = -2(x-1)^2 + 3$ 先向左平移 $2$ 个单位，再向下平移 $4$ 个单位，所得抛物线的解析式为（  ）',
        options: [
          { label: 'A', contentLatex: '$y = -2(x+1)^2 - 1$' },
          { label: 'B', contentLatex: '$y = -2(x-3)^2 - 1$' },
          { label: 'C', contentLatex: '$y = -2(x+1)^2 + 7$' },
          { label: 'D', contentLatex: '$y = -2(x-3)^2 + 7$' },
        ],
        correctLabel: 'A',
        explanationLatex: '原顶点 $(1,3)$ 左移 2、下移 4 得 $(-1,-1)$，代回得 $y = -2(x+1)^2 - 1$。',
      },
      beats: [
        { seq: 1, narration: '试着先心算新顶点，再选出正确选项！', focusBlockId: 'st-quad-s4-b1', guideStyle: 'accent_bar', boardCard: { id: 'st-quad-bc8', kind: 'summary', label: '验算', bodyLatex: '$(1,3) \\xrightarrow{\\text{左2下4}} (-1,-1)$，选 A' } },
      ],
    },
  ],
};

const LINEAR_IMAGE_SCRIPT: UnifiedLessonScriptDto = {
  version: 1,
  kind: 'kp_lesson',
  source: 'template',
  title: '一次函数的图象与平移规律',
  subject: '数学',
  kpCode: 'MATH-19-2',
  kpName: '一次函数的图象与性质',
  defaultSkin: 'academic',
  slides: [
    {
      seq: 1,
      template: 'formula_anatomy',
      title: '公式解剖：$y = kx + b$ 的图象与平移',
      subtitle: '斜率 $k$ 管走势，截距 $b$ 管上下',
      boardColumnTitle: '一、k 与 b 的几何意义',
      formulaHeroLatex: 'y = kx + b \\xrightarrow{\\text{上下 }m} y = kx + (b \\pm m)',
      blocks: [
        { id: 'st-lin-s1-b1', revealAtBeat: 0, label: '上下平移改 b', bodyLatex: '$y=2x+1$ 向下平移 $3$ 个单位，$k=2$ 不变，得 $y=2x-2$。', tone: 'primary' },
        { id: 'st-lin-s1-b2', revealAtBeat: 1, label: '左右平移改 x', bodyLatex: '向右平移 $2$ 个单位需括住 $x$：$y=2(x-2)+1 = 2x-3$。', tone: 'orange' },
      ],
      beats: [
        { seq: 1, narration: '上下平移只改常数项 $b$，口诀「上加下减」。', focusBlockId: 'st-lin-s1-b1', guideStyle: 'accent_bar', boardCard: { id: 'st-lin-bc1', kind: 'formula', label: '上加下减', bodyLatex: '$y=2x+1 \\xrightarrow{\\text{下移}3} y=2x-2$' } },
        { seq: 2, narration: '左右平移一定要给 $x$ 加括号再乘 $k$。', focusBlockId: 'st-lin-s1-b2', guideStyle: 'circle', boardCard: { id: 'st-lin-bc2', kind: 'mistake', label: '左加右减', bodyLatex: '右移 $2$：$x \\to (x-2)$', circleSnippet: '(x-2)' } },
      ],
    },
    {
      seq: 2,
      template: 'split_live_lab',
      title: '互动观察：调节 k、b 看直线象限变化',
      subtitle: '直观体会增减性与坐标轴交点',
      boardColumnTitle: '二、互动演练',
      anim: {
        templateId: 'math-func-linear-kb',
        title: '一次函数的图象与性质',
        stepByBeat: [0, 1],
      },
      blocks: [
        { id: 'st-lin-s2-b1', revealAtBeat: 0, label: '平行条件', bodyLatex: '两直线互相平行 $\\Leftrightarrow k_1 = k_2$ 且 $b_1 \\neq b_2$。', tone: 'green' },
      ],
      beats: [
        { seq: 1, narration: '观察右侧动画：当 $k$ 不变只改 $b$ 时，直线族始终互相平行。', focusBlockId: 'st-lin-s2-b1', guideStyle: 'accent_bar', boardCard: { id: 'st-lin-bc3', kind: 'summary', label: '平行结论', bodyLatex: '平行 $k$ 相等，平移只改位置' } },
      ],
    },
  ],
};

const OHM_LAW_SCRIPT: UnifiedLessonScriptDto = {
  version: 1,
  kind: 'kp_lesson',
  source: 'template',
  title: '欧姆定律与 I-U 图象精讲',
  subject: '物理',
  kpCode: 'PHY-17-1',
  kpName: '欧姆定律与 I-U 图象',
  defaultSkin: 'academic',
  slides: [
    {
      seq: 1,
      template: 'hook_prereq',
      title: '跨学科视角：用函数眼光看欧姆定律',
      subtitle: '为什么定值电阻的 $I\\text{-}U$ 图象是一条过原点的直线？',
      boardColumnTitle: '一、数理跨学科联动',
      prereqChips: [
        { nodeId: 102, code: 'MATH-19-2', name: '一次函数的图象与性质', crossSubject: true },
        { nodeId: 107, code: 'MATH-26-1', name: '反比例函数的图象与性质', crossSubject: true },
      ],
      blocks: [
        { id: 'st-ohm-s1-b1', revealAtBeat: 0, label: '正比例关系', bodyLatex: '电阻 $R$ 不变时，$I = \\dfrac{1}{R} U$，正好对应数学正比例函数 $y=kx$，斜率越大电阻越小！', tone: 'primary' },
        { id: 'st-ohm-s1-b2', revealAtBeat: 1, label: '反比例关系', bodyLatex: '电压 $U$ 不变时，$I = \\dfrac{U}{R}$，电流与电阻成反比例关系。', tone: 'green' },
      ],
      beats: [
        { seq: 1, narration: '把数学里的正比例函数直接搬进电学：$I$-$U$ 图象斜率等于 $1/R$。', focusBlockId: 'st-ohm-s1-b1', guideStyle: 'accent_bar', boardCard: { id: 'st-ohm-bc1', kind: 'formula', label: '斜率意义', bodyLatex: '$I\\text{-}U$ 斜率 $k = \\dfrac{1}{R}$' } },
        { seq: 2, narration: '控制电压不变时，$I$ 与 $R$ 乘积恒定为 $U$，正是反比例函数！', focusBlockId: 'st-ohm-s1-b2', guideStyle: 'circle', boardCard: { id: 'st-ohm-bc2', kind: 'points', label: '控制变量', bodyLatex: '定 $R$ 看 $I \\propto U$；定 $U$ 看 $I \\propto \\frac{1}{R}$' } },
      ],
    },
    {
      seq: 2,
      template: 'split_live_lab',
      title: '左讲右演：欧姆定律与 I-U 图象实验',
      subtitle: '观察变阻器调节如何控制定值电阻两端电压',
      boardColumnTitle: '二、交互实验验证',
      anim: {
        templateId: 'phys-elec-ohm-law',
        title: '欧姆定律与 I-U 图象',
        stepByBeat: [0, 1],
      },
      blocks: [
        { id: 'st-ohm-s2-b1', revealAtBeat: 0, label: '概念防坑', bodyLatex: '只能说「电流与电压成正比」，绝不能说「电阻与电压成正比」！', tone: 'red' },
      ],
      beats: [
        { seq: 1, narration: '记住因果关系：电压是因、电流是果，电阻是导体自身固有属性。', focusBlockId: 'st-ohm-s2-b1', guideStyle: 'circle', boardCard: { id: 'st-ohm-bc3', kind: 'mistake', label: '因果辨析', bodyLatex: '电阻 $R$ 不随 $U, I$ 改变！', circleSnippet: '不随 U, I 改变' } },
      ],
    },
  ],
};

const OXYGEN_LAB_SCRIPT: UnifiedLessonScriptDto = {
  version: 1,
  kind: 'kp_lesson',
  source: 'template',
  title: '实验室制取氧气全流程精讲',
  subject: '化学',
  kpCode: 'CHEM-02-3',
  kpName: '实验室制取氧气',
  defaultSkin: 'paper',
  slides: [
    {
      seq: 1,
      template: 'split_live_lab',
      title: '左讲右演：高锰酸钾制取氧气七步操作',
      subtitle: '查、装、定、点、收、离、熄（茶庄定点收利息）',
      boardColumnTitle: '一、制氧装置与步骤',
      anim: {
        templateId: 'chem-o2-prepare',
        title: '实验室制取氧气的步骤',
        stepByBeat: [0, 1],
      },
      blocks: [
        { id: 'st-o2-s1-b1', revealAtBeat: 0, label: '发生装置要点', bodyLatex: '试管口略向下倾斜（防冷凝水回流炸裂），且高锰酸钾制氧须在管口塞一团棉花。', tone: 'primary' },
        { id: 'st-o2-s1-b2', revealAtBeat: 1, label: '收尾防倒吸', bodyLatex: '排水法收集完毕后，务必**先将导管移出水面，再熄灭酒精灯**！', tone: 'red' },
      ],
      beats: [
        { seq: 1, narration: '加热固体时试管口略向下倾斜，是避免冷凝水倒流引起试管炸裂。', focusBlockId: 'st-o2-s1-b1', guideStyle: 'accent_bar', boardCard: { id: 'st-o2-bc1', kind: 'points', label: '装置细节', bodyLatex: '管口略向下倾 + 高锰酸钾塞棉花' } },
        { seq: 2, narration: '结束收尾牢记「先撤导管后熄灯」，彻底杜绝倒吸炸裂。', focusBlockId: 'st-o2-s1-b2', guideStyle: 'circle', boardCard: { id: 'st-o2-bc2', kind: 'mistake', label: '操作红线', bodyLatex: '先离导管，再熄酒精灯！', circleSnippet: '先离导管' } },
      ],
    },
  ],
};

const PUBLISHED_LESSONS = new Map<number, KpLessonDto>([
  [201, {
    id: 1, kpNodeId: 201, version: 1, status: 'published',
    title: ARCHIMEDES_SCRIPT.title, defaultSkin: 'academic', script: ARCHIMEDES_SCRIPT,
    publishedAt: '2026-11-20T08:00:00.000Z', updatedAt: '2026-11-20T08:00:00.000Z',
  }],
  [105, {
    id: 2, kpNodeId: 105, version: 1, status: 'published',
    title: QUADRATIC_VERTEX_SCRIPT.title, defaultSkin: 'academic', script: QUADRATIC_VERTEX_SCRIPT,
    publishedAt: '2026-11-20T08:00:00.000Z', updatedAt: '2026-11-20T08:00:00.000Z',
  }],
  [102, {
    id: 3, kpNodeId: 102, version: 1, status: 'published',
    title: LINEAR_IMAGE_SCRIPT.title, defaultSkin: 'academic', script: LINEAR_IMAGE_SCRIPT,
    publishedAt: '2026-11-20T08:00:00.000Z', updatedAt: '2026-11-20T08:00:00.000Z',
  }],
  [104, {
    id: 4, kpNodeId: 104, version: 1, status: 'published',
    title: LINEAR_IMAGE_SCRIPT.title, defaultSkin: 'paper',
    script: { ...LINEAR_IMAGE_SCRIPT, kpCode: 'MATH-19-4', kpName: '一次函数图象的平移' },
    publishedAt: '2026-11-20T08:00:00.000Z', updatedAt: '2026-11-20T08:00:00.000Z',
  }],
  [205, {
    id: 5, kpNodeId: 205, version: 1, status: 'published',
    title: OHM_LAW_SCRIPT.title, defaultSkin: 'academic', script: OHM_LAW_SCRIPT,
    publishedAt: '2026-11-21T08:00:00.000Z', updatedAt: '2026-11-21T08:00:00.000Z',
  }],
  [301, {
    id: 6, kpNodeId: 301, version: 1, status: 'published',
    title: OXYGEN_LAB_SCRIPT.title, defaultSkin: 'paper', script: OXYGEN_LAB_SCRIPT,
    publishedAt: '2026-11-21T08:00:00.000Z', updatedAt: '2026-11-21T08:00:00.000Z',
  }],
]);

// ============================================================================
// 4. 掌握度与知识点目录
// ============================================================================
const NODE_MASTERY: Record<number, number> = {
  101: 88, 102: 72, 103: 64, 104: 48, 105: 62, 106: 84, 107: 56, 108: 80, 109: 75,
  204: 74, 202: 82, 201: 58, 203: 52, 205: 68, 206: 46,
  302: 79, 301: 76, 303: 61, 304: 54, 305: 85,
};

export const kpCatalogItems: StudentKpCatalogItemDto[] = kpNodes.map((n) => ({
  nodeId: n.id,
  code: n.code,
  name: n.name,
  subject: subjectByGraphId.get(n.graphId) ?? '数学',
  grade: n.grade,
  chapter: n.chapter,
  section: n.section,
  category: n.category,
  stars: n.meta?.stars ?? 4,
  hasPublishedLesson: PUBLISHED_LESSONS.has(n.id),
  mastery: NODE_MASTERY[n.id] ?? 70,
}));

export const masteryItems: MasteryItemDto[] = kpNodes.slice(0, 12).map((n, idx) => ({
  nodeId: n.id,
  nodeName: n.name,
  graphType: 'curriculum_knowledge',
  mastery: NODE_MASTERY[n.id] ?? 70,
  sampleCount: 5 + (idx % 6),
}));

// ============================================================================
// 5. 典例与自测题（支持任意 nodeId 的经典母题自测 + 题目双模讲题）
// ============================================================================
interface RawExample {
  seq: number;
  questionId: number;
  nodeId: number;
  subject: string;
  kpCode: string;
  kpName: string;
  score: number;
  type: AttemptQuestionView['type'];
  stemLatex: string;
  allFigures: QuestionFigure[];
  options: { label: string; contentLatex: string }[];
  expectedAnswer: QuestionAnswer;
  analysisBriefLatex: string;
  analysisLatex: string;
  analysisDetailLatex: string;
}

const CURATED_EXAMPLES: RawExample[] = [
  {
    seq: 1, questionId: 13, nodeId: 104, subject: '数学', kpCode: 'MATH-19-4', kpName: '一次函数图象的平移',
    score: 5, type: 'single',
    stemLatex: '将直线 $y = 2x - 1$ 向下平移 $2$ 个单位长度后，所得直线的解析式为（  ）',
    allFigures: [
      { ossKey: 'demo/figures/math-q13-stem.svg', position: 1, anchor: { target: 'stem' } },
      { ossKey: 'demo/figures/math-q13-analysis.svg', position: 2, anchor: { target: 'analysis' } },
    ],
    options: [
      { label: 'A', contentLatex: '$y = 2x + 1$' },
      { label: 'B', contentLatex: '$y = 2x - 3$' },
      { label: 'C', contentLatex: '$y = 4x - 1$' },
      { label: 'D', contentLatex: '$y = -2x - 1$' },
    ],
    expectedAnswer: { choice: 'B' },
    analysisBriefLatex: '口诀「上加下减」：平移只改 $b$，$b = -1 - 2 = -3$。',
    analysisLatex: '直线上下平移时斜率 $k$ 不变，向下平移 $2$ 个单位得 $y = 2x - 1 - 2 = 2x - 3$，故选 B。',
    analysisDetailLatex: '**详细步骤**\n1. 平移不改变倾斜程度，故 $k = 2$ 不变。\n2. 向下平移 $2$ 个单位，截距 $b$ 减 $2$：$-1 - 2 = -3$。\n3. 所得解析式为 $y = 2x - 3$。',
  },
  {
    seq: 1, questionId: 902, nodeId: 105, subject: '数学', kpCode: 'MATH-22-1', kpName: '二次函数的平移与顶点式',
    score: 5, type: 'single',
    stemLatex: '【经典母题】抛物线 $y = 2(x - 3)^2 + 1$ 的顶点坐标是（  ）',
    allFigures: [],
    options: [
      { label: 'A', contentLatex: '$(-3, 1)$' },
      { label: 'B', contentLatex: '$(3, 1)$' },
      { label: 'C', contentLatex: '$(3, -1)$' },
      { label: 'D', contentLatex: '$(-3, -1)$' },
    ],
    expectedAnswer: { choice: 'B' },
    analysisBriefLatex: '对照 $y=a(x-h)^2+k$，得 $h=3,\\ k=1$。',
    analysisLatex: '由顶点式 $y=a(x-h)^2+k$ 的顶点为 $(h,k)$，可知 $y=2(x-3)^2+1$ 的顶点坐标为 $(3, 1)$。',
    analysisDetailLatex: '**详细解析**\n1. 令括号内 $x - 3 = 0$ 得顶点横坐标 $h = 3$。\n2. 括号外常数项即为顶点纵坐标 $k = 1$。\n3. 故顶点为 $(3, 1)$，选 B。',
  },
  {
    seq: 1, questionId: 901, nodeId: 201, subject: '物理', kpCode: 'PHY-10-2', kpName: '阿基米德原理',
    score: 5, type: 'single',
    stemLatex: '【经典母题】将重 $6\\text{ N}$ 的物体浸没在装满水的溢水杯中，溢出水重 $4\\text{ N}$，则物体受到的浮力为（  ）',
    allFigures: [
      { ossKey: 'demo/figures/phy-q901-stem.svg', position: 1, anchor: { target: 'stem' } },
      { ossKey: 'demo/figures/phy-q901-analysis.svg', position: 2, anchor: { target: 'analysis' } },
    ],
    options: [
      { label: 'A', contentLatex: '$2\\text{ N}$' },
      { label: 'B', contentLatex: '$4\\text{ N}$' },
      { label: 'C', contentLatex: '$6\\text{ N}$' },
      { label: 'D', contentLatex: '$10\\text{ N}$' },
    ],
    expectedAnswer: { choice: 'B' },
    analysisBriefLatex: '由阿基米德原理 $F_{\\text{浮}} = G_{\\text{排}} = 4\\text{ N}$。',
    analysisLatex: '物体浸入装满水的溢水杯中，溢出水重即为排开水重 $G_{\\text{排}} = 4\\text{ N}$，由阿基米德原理得 $F_{\\text{浮}} = 4\\text{ N}$。',
    analysisDetailLatex: '**详细解析**\n1. 溢水杯事先装满水，故溢出水重等于 $G_{\\text{排}} = 4\\text{ N}$。\n2. 根据阿基米德原理 $F_{\\text{浮}} = G_{\\text{排}} = 4\\text{ N}$，与物重 $6\\text{ N}$ 无关。',
  },
  {
    seq: 2, questionId: 903, nodeId: 201, subject: '物理', kpCode: 'PHY-10-2', kpName: '阿基米德原理',
    score: 5, type: 'blank',
    stemLatex: '【变式填空】体积为 $2\\times 10^{-4}\\text{ m}^3$ 的实心铁块完全浸没在水中（$g=10\\text{ N/kg}$），受到的浮力为 ________ $\\text{N}$。',
    allFigures: [],
    options: [],
    expectedAnswer: { texts: ['2'] },
    analysisBriefLatex: '代入 $F_{\\text{浮}} = \\rho_{\\text{水}} g V_{\\text{排}}$ 得 $2\\text{ N}$。',
    analysisLatex: '完全浸没时 $V_{\\text{排}} = 2\\times 10^{-4}\\text{ m}^3$，故 $F_{\\text{浮}} = 1.0\\times 10^3 \\times 10 \\times 2\\times 10^{-4} = 2\\text{ N}$。',
    analysisDetailLatex: '**详细解析**\n1. 识别已知：$\\rho_{\\text{水}} = 1.0\\times 10^3\\text{ kg/m}^3$，$V_{\\text{排}} = 2\\times 10^{-4}\\text{ m}^3$。\n2. 代入公式得 $F_{\\text{浮}} = 2\\text{ N}$。',
  },
  {
    seq: 1, questionId: 905, nodeId: 205, subject: '物理', kpCode: 'PHY-17-1', kpName: '欧姆定律与 I-U 图象',
    score: 5, type: 'single',
    stemLatex: '【经典母题】某定值电阻两端加 $6\\text{ V}$ 电压时通过的电流为 $0.3\\text{ A}$；若改加 $12\\text{ V}$ 电压，则该电阻阻值和通过电流分别为（  ）',
    allFigures: [],
    options: [
      { label: 'A', contentLatex: '$20\\ \\Omega$，$0.6\\text{ A}$' },
      { label: 'B', contentLatex: '$40\\ \\Omega$，$0.3\\text{ A}$' },
      { label: 'C', contentLatex: '$20\\ \\Omega$，$0.3\\text{ A}$' },
      { label: 'D', contentLatex: '$10\\ \\Omega$，$1.2\\text{ A}$' },
    ],
    expectedAnswer: { choice: 'A' },
    analysisBriefLatex: '阻值 $R = U/I = 20\\ \\Omega$ 保持不变，故 $I\' = 12/20 = 0.6\\text{ A}$。',
    analysisLatex: '电阻是导体固有属性不随电压改变：$R = \\dfrac{6\\text{ V}}{0.3\\text{ A}} = 20\\ \\Omega$，当 $U\'=12\\text{ V}$ 时 $I\' = \\dfrac{12}{20} = 0.6\\text{ A}$。',
    analysisDetailLatex: '**详细解析**\n1. 先由第一组数据算阻值：$R = 6 / 0.3 = 20\\ \\Omega$。\n2. 电压加倍阻值不变，由欧姆定律 $I\' = 12 / 20 = 0.6\\text{ A}$，选 A。',
  },
  {
    seq: 1, questionId: 904, nodeId: 301, subject: '化学', kpCode: 'CHEM-02-3', kpName: '实验室制取氧气',
    score: 6, type: 'single',
    stemLatex: '【经典母题】实验室用高锰酸钾加热制取氧气并用排水法收集结束时，正确的操作顺序是（  ）',
    allFigures: [],
    options: [
      { label: 'A', contentLatex: '先熄灭酒精灯，再移出导管' },
      { label: 'B', contentLatex: '先将导管移出水面，再熄灭酒精灯' },
      { label: 'C', contentLatex: '立刻向热试管中倒冷水冷却' },
      { label: 'D', contentLatex: '拔掉橡皮塞后再熄灭酒精灯' },
    ],
    expectedAnswer: { choice: 'B' },
    analysisBriefLatex: '口诀「先移导管后熄灯」，防止冷水倒吸炸裂试管。',
    analysisLatex: '若先熄灭酒精灯，试管内气压骤降会导致水槽中的冷水倒吸入热试管引起炸裂，故应先移导管再熄灯。',
    analysisDetailLatex: '**详细解析**\n1. 撤离导管可切断水倒吸通路。\n2. 再熄灭酒精灯，确保试管安全冷却，选 B。',
  },
  {
    seq: 1, questionId: 906, nodeId: 304, subject: '化学', kpCode: 'CHEM-10-2', kpName: '酸碱盐的性质与中和反应',
    score: 5, type: 'single',
    stemLatex: '【经典母题】下列关于酸与碱中和反应的说法，正确的是（  ）',
    allFigures: [],
    options: [
      { label: 'A', contentLatex: '生成盐和水的反应一定是中和反应' },
      { label: 'B', contentLatex: '中和反应的微观实质是 $\\text{H}^+$ 与 $\\text{OH}^-$ 结合生成 $\\text{H}_2\\text{O}$' },
      { label: 'C', contentLatex: '中和反应一定伴随着剧烈气泡产生' },
      { label: 'D', contentLatex: '中和反应一定吸收热量' },
    ],
    expectedAnswer: { choice: 'B' },
    analysisBriefLatex: '中和反应微观实质为 $\\text{H}^+ + \\text{OH}^- = \\text{H}_2\\text{O}$，且放出热量。',
    analysisLatex: '金属氧化物与酸反应也生成盐和水但不属于中和反应（排除 A）；中和反应放热且无必然气泡，微观实质为 $\\text{H}^+$ 与 $\\text{OH}^-$ 结合成水。',
    analysisDetailLatex: '**详细解析**\n1. 概念辨析：中和反应必须是酸和碱反应。\n2. 微观实质：$\\text{H}^+ + \\text{OH}^- = \\text{H}_2\\text{O}$，故选 B。',
  },
];

const EXTRA_PRACTICE_QUESTIONS: RawExample[] = [
  {
    seq: 1,
    questionId: 17,
    nodeId: 105,
    subject: '数学',
    kpCode: 'MATH-22-1',
    kpName: '二次函数的平移与顶点式',
    score: 5,
    type: 'blank',
    stemLatex: '抛物线 $y = -2(x + 1)^2 + 4$ 的对称轴是直线 ________，最大值为 ________。',
    allFigures: [],
    options: [],
    expectedAnswer: { texts: ['x=-1', '4'] },
    analysisBriefLatex: '括内反号取 $h=-1$，开口向下最大值为 $k=4$。',
    analysisLatex: '由顶点式得 $h = -1, k = 4$，故对称轴为 $x = -1$，最大值为 $4$。',
    analysisDetailLatex: '**详细解析**\n1. 将 $(x+1)$ 写作 $[x-(-1)]$，得 $h=-1$。\n2. $a=-2<0$ 开口向下，顶点纵坐标 $4$ 即最大值。',
  },
];

function examplesForNode(nodeId: number): RawExample[] {
  const direct = CURATED_EXAMPLES.filter((e) => e.nodeId === nodeId);
  if (direct.length > 0) return direct;
  const node = nodeById.get(nodeId);
  if (!node) return [];
  const subj = subjectByGraphId.get(node.graphId) ?? '数学';
  return [
    {
      seq: 1,
      questionId: 1000 + node.id,
      nodeId: node.id,
      subject: subj,
      kpCode: node.code,
      kpName: node.name,
      score: 5,
      type: 'single',
      stemLatex: `【经典母题】围绕「${node.name}」的核心规律，下列理解最准确的一项是（  ）`,
      allFigures: [],
      options: [
        { label: 'A', contentLatex: '只需死记结论，无需关注适用条件与范围' },
        { label: 'B', contentLatex: node.summary ?? `准确掌握「${node.name}」的定义、公式与边界条件` },
        { label: 'C', contentLatex: '不同物理量或参数的单位可以直接混用代入' },
        { label: 'D', contentLatex: '题目出现变式时原公式完全失效' },
      ],
      expectedAnswer: { choice: 'B' },
      analysisBriefLatex: `紧扣「${node.name}」的核心定义与适用前提，选 B。`,
      analysisLatex: node.summary ?? `理解「${node.name}」的本质规律与前提条件是解同类题的关键，故选 B。`,
      analysisDetailLatex: `**详细解析**\n1. 回归核心考点：${node.summary ?? node.name}\n2. 排除忽略前提条件或单位换算的干扰项，故选 B。`,
    },
  ];
}

// ============================================================================
// 6. 错题本初始种子（覆盖 数学 / 物理 / 化学，含待巩固 open 与已消灭 cleared）
// ============================================================================
export type StudioWrongBookItem = WrongBookItemDto & { figures?: QuestionFigure[] };

const INITIAL_WRONG_BOOK: StudioWrongBookItem[] = [
  {
    id: 1, questionId: 13, type: 'single', subject: '数学',
    stemLatex: '将直线 $y = 2x - 1$ 向下平移 $2$ 个单位长度后，所得直线的解析式为（  ）',
    figures: [
      { ossKey: 'demo/figures/math-q13-stem.svg', position: 1, anchor: { target: 'stem' } },
      { ossKey: 'demo/figures/math-q13-analysis.svg', position: 2, anchor: { target: 'analysis' } },
    ],
    analysisBriefLatex: '**上加下减**：平移只改 $b$，$b = -1 - 2 = -3$。',
    analysisLatex: '直线上下平移不改变斜率 $k$，向下平移 $2$ 个单位得 $y = 2x - 3$，选 B。',
    analysisDetailLatex: '**详细解析**\n1. 平移不改变直线倾斜程度，故 $k=2$。\n2. 向下平移 $2$ 个单位，截距 $b$ 减 $2$ 得 $-3$。\n3. 最终解析式 $y = 2x - 3$。',
    wrongCount: 2, correctRedoCount: 1, errorTags: ['图象平移符号'], status: 'open',
    sourceName: '一次函数专项自测', createdAt: '2026-11-28T10:30:00.000Z',
    errorCause: null, errorCauseBy: null,
    nextReviewAt: new Date().toISOString(),
  },
  {
    id: 2, questionId: 901, type: 'single', subject: '物理',
    stemLatex: '将重 $6\\text{ N}$ 的物体浸没在装满水的溢水杯中，溢出水重 $4\\text{ N}$，则物体受到的浮力为（  ）',
    figures: [
      { ossKey: 'demo/figures/phy-q901-stem.svg', position: 1, anchor: { target: 'stem' } },
      { ossKey: 'demo/figures/phy-q901-analysis.svg', position: 2, anchor: { target: 'analysis' } },
    ],
    analysisBriefLatex: '由阿基米德原理 $F_{\\text{浮}} = G_{\\text{排}} = 4\\text{ N}$。',
    analysisLatex: '溢出水的重力即排开水的重力 $G_{\\text{排}} = 4\\text{ N}$，与物体自身重力 $6\\text{ N}$ 无关。',
    analysisDetailLatex: '**详细解析**\n1. 审清「装满水的溢水杯」，溢出水重即 $G_{\\text{排}}$。\n2. 直接用 $F_{\\text{浮}} = G_{\\text{排}} = 4\\text{ N}$。',
    wrongCount: 1, correctRedoCount: 0, errorTags: ['浮力概念混淆'], status: 'open',
    sourceName: '浮力核心定律自测', createdAt: '2026-11-29T14:20:00.000Z',
    errorCause: 'concept', errorCauseBy: 'student',
    nextReviewAt: new Date(Date.now() + 86400_000).toISOString(),
  },
  {
    id: 3, questionId: 905, type: 'single', subject: '物理',
    stemLatex: '某定值电阻两端加 $6\\text{ V}$ 电压时通过的电流为 $0.3\\text{ A}$；若改加 $12\\text{ V}$ 电压，则该电阻阻值和通过电流分别为（  ）',
    figures: [],
    analysisBriefLatex: '阻值 $R = 20\\ \\Omega$ 不变，电流加倍为 $0.6\\text{ A}$。',
    analysisLatex: '电阻是导体固有属性，不随电压电流变化；$R = 6/0.3 = 20\\ \\Omega$，$I\' = 12/20 = 0.6\\text{ A}$。',
    analysisDetailLatex: '**详细解析**\n1. 切勿误认为电压加倍阻值也加倍。\n2. 由 $R = U/I = 20\\ \\Omega$ 得 $I\' = 12/20 = 0.6\\text{ A}$。',
    wrongCount: 1, correctRedoCount: 0, errorTags: ['欧姆定律因果'], status: 'open',
    sourceName: '电学动态电路专题', createdAt: '2026-11-30T09:10:00.000Z',
    errorCause: 'reading', errorCauseBy: 'student',
    nextReviewAt: new Date(Date.now() + 2 * 86400_000).toISOString(),
  },
  {
    id: 4, questionId: 906, type: 'single', subject: '化学',
    stemLatex: '下列关于酸与碱中和反应的说法，正确的是（  ）',
    figures: [],
    analysisBriefLatex: '中和反应微观实质为 $\\text{H}^+ + \\text{OH}^- = \\text{H}_2\\text{O}$。',
    analysisLatex: '中和反应特指酸与碱反应生成盐和水，微观实质为氢离子与氢氧根离子结合成水分子。',
    analysisDetailLatex: '**详细解析**\n1. 生成盐和水的反应不一定是中和反应（如金属氧化物与酸）。\n2. 中和反应伴随放热，微观实质为 $\\text{H}^+ + \\text{OH}^- = \\text{H}_2\\text{O}$。',
    wrongCount: 2, correctRedoCount: 0, errorTags: ['酸碱盐概念'], status: 'open',
    sourceName: '酸碱盐综合演练', createdAt: '2026-12-01T16:40:00.000Z',
    errorCause: 'method', errorCauseBy: 'teacher',
    nextReviewAt: new Date().toISOString(),
  },
  {
    id: 5, questionId: 17, type: 'blank', subject: '数学',
    stemLatex: '抛物线 $y = -2(x + 1)^2 + 4$ 的对称轴是直线 ________，最大值为 ________。',
    figures: [],
    analysisBriefLatex: '括内反号取 $h=-1$，开口向下最大值为 $k=4$。',
    analysisLatex: '由顶点式得 $h = -1, k = 4$，故对称轴为 $x = -1$，最大值为 $4$。',
    analysisDetailLatex: '**详细解析**\n1. 将 $(x+1)$ 写作 $[x-(-1)]$，得 $h=-1$。\n2. $a=-2<0$ 开口向下，顶点纵坐标 $4$ 即最大值。',
    wrongCount: 1, correctRedoCount: 0, errorTags: ['顶点符号易错'], status: 'open',
    sourceName: '二次函数顶点式自测', createdAt: '2026-12-02T11:00:00.000Z',
    errorCause: 'calculation', errorCauseBy: 'student',
    nextReviewAt: null,
  },
  {
    id: 6, questionId: 904, type: 'single', subject: '化学',
    stemLatex: '实验室用高锰酸钾加热制取氧气并用排水法收集结束时，正确的操作顺序是（  ）',
    figures: [],
    analysisBriefLatex: '先移导管后熄灯，防止水倒吸炸裂试管。',
    analysisLatex: '排水法制氧收尾时务必先将导管移出水面，再熄灭酒精灯，防止试管骤冷产生倒吸。',
    wrongCount: 1, correctRedoCount: 2, errorTags: ['实验操作顺序'], status: 'cleared',
    sourceName: '气体制备实验自测', createdAt: '2026-11-22T08:30:00.000Z',
    errorCause: 'reading', errorCauseBy: 'student',
    nextReviewAt: null,
  },
];

// ============================================================================
// 7. FSRS 每日科学记忆闪卡种子
// ============================================================================
interface StoredReviewCard extends ReviewCardDto {
  lastReview?: string | null;
}

const INITIAL_REVIEW_CARDS: StoredReviewCard[] = [
  {
    id: 1, cardKey: 'kp:106', cardKind: 'kp_flashcard',
    kpNodeId: 106, kpCode: 'MATH-21-2', kpName: '一元二次方程求根公式与判别式', subject: '数学',
    questionId: null,
    frontText: '一元二次方程 $ax^2+bx+c=0\\ (a\\neq 0)$ 的求根公式及判别式条件是什么？',
    backText: '当 $\\Delta = b^2 - 4ac \\ge 0$ 时，求根公式为 $$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$ 当 $\\Delta < 0$ 时方程无实数根。',
    state: 2, due: '2026-06-01T00:00:00.000Z', stability: 4.2, difficulty: 5.1, reps: 2, lapses: 0, scheduledDays: 3,
  },
  {
    id: 2, cardKey: 'kp:201', cardKind: 'kp_flashcard',
    kpNodeId: 201, kpCode: 'PHY-10-2', kpName: '阿基米德原理', subject: '物理',
    questionId: null,
    frontText: '浸在液体中的物体所受浮力大小与哪些物理量有关？写出阿基米德原理完整表达式。',
    backText: '浮力等于排开液体所受的重力：$$F_{\\text{浮}} = G_{\\text{排}} = \\rho_{\\text{液}} g V_{\\text{排}}$$ 注意 $\\rho_{\\text{液}}$ 为液体密度，完全浸没后浮力与深度无关。',
    state: 1, due: '2026-06-01T00:00:00.000Z', stability: 2.5, difficulty: 4.8, reps: 1, lapses: 0, scheduledDays: 1,
  },
  {
    id: 3, cardKey: 'kp:301', cardKind: 'kp_flashcard',
    kpNodeId: 301, kpCode: 'CHEM-02-3', kpName: '实验室制取氧气', subject: '化学',
    questionId: null,
    frontText: '写出高锰酸钾受热分解制取氧气的化学方程式，并说明试管口放棉花的作用。',
    backText: '化学方程式：$$2\\text{KMnO}_4 \\xrightarrow{\\Delta} \\text{K}_2\\text{MnO}_4 + \\text{MnO}_2 + \\text{O}_2\\uparrow$$ 试管口放一团棉花可防止加热时高锰酸钾粉末随气流进入导管。',
    state: 1, due: '2026-06-01T00:00:00.000Z', stability: 1.8, difficulty: 5.4, reps: 1, lapses: 0, scheduledDays: 1,
  },
  {
    id: 4, cardKey: 'wrong:13', cardKind: 'wrong_question',
    kpNodeId: 104, kpCode: 'MATH-19-4', kpName: '一次函数图象的平移', subject: '数学',
    questionId: 13, questionType: 'single',
    frontText: '【错题复考】将直线 $y=2x-1$ 向下平移 $2$ 个单位长度后，所得直线的解析式为（  ）',
    backText: '口诀「**上加下减**（只改截距 $b$）」：$$y = 2x - 1 - 2 = 2x - 3$$ 正确答案选 B。',
    options: [
      { label: 'A', contentLatex: '$y = 2x + 1$' },
      { label: 'B', contentLatex: '$y = 2x - 3$' },
      { label: 'C', contentLatex: '$y = 4x - 1$' },
      { label: 'D', contentLatex: '$y = -2x - 1$' },
    ],
    figures: [{ ossKey: 'demo/figures/math-q13-stem.svg', position: 1, anchor: { target: 'stem' } }],
    state: 3, due: '2026-06-01T00:00:00.000Z', stability: 1.2, difficulty: 6.2, reps: 2, lapses: 1, scheduledDays: 1,
  },
  {
    id: 5, cardKey: 'wrong:901', cardKind: 'wrong_question',
    kpNodeId: 201, kpCode: 'PHY-10-2', kpName: '阿基米德原理', subject: '物理',
    questionId: 901, questionType: 'single',
    frontText: '【错题复考】将重 $6\\text{ N}$ 的物体浸没在装满水的溢水杯中，溢出水重 $4\\text{ N}$，则物体受到的浮力为（  ）',
    backText: '由阿基米德原理 $F_{\\text{浮}} = G_{\\text{排}} = 4\\text{ N}$，与物体自身重力 $6\\text{ N}$ 无关，正确答案选 B。',
    options: [
      { label: 'A', contentLatex: '$2\\text{ N}$' },
      { label: 'B', contentLatex: '$4\\text{ N}$' },
      { label: 'C', contentLatex: '$6\\text{ N}$' },
      { label: 'D', contentLatex: '$10\\text{ N}$' },
    ],
    figures: [{ ossKey: 'demo/figures/phy-q901-stem.svg', position: 1, anchor: { target: 'stem' } }],
    state: 2, due: '2026-06-01T00:00:00.000Z', stability: 2.0, difficulty: 5.5, reps: 1, lapses: 0, scheduledDays: 2,
  },
];

// ============================================================================
// 8. Graph-CAT 自适应诊断题库与报告构造器
// ============================================================================
interface MockDiagQuestion extends DiagnosisQuestionView {
  expectedAnswer: QuestionAnswer;
}

interface SubjectDiagnosisBank {
  subject: string;
  grade: string;
  chapter: string;
  candidateNodeCount: number;
  questions: MockDiagQuestion[];
  baseNodes: Omit<DiagnosisNodeStateDto, 'prob' | 'band' | 'testedDirect'>[];
}

const DIAGNOSIS_BANKS: Record<string, SubjectDiagnosisBank> = {
  数学: {
    subject: '数学',
    grade: '初二/初三',
    chapter: '函数专题（一次函数 → 二次函数）',
    candidateNodeCount: 9,
    questions: [
      {
        seq: 1, questionId: 8101, score: 10, type: 'single',
        kpNodeId: 104, kpCode: 'MATH-19-4', kpName: '一次函数图象的平移',
        stemLatex: '将直线 $y = 2x + 1$ 向下平移 $3$ 个单位长度后，所得直线的解析式为（  ）',
        figures: [],
        options: [
          { label: 'A', contentLatex: '$y = 2x + 4$' },
          { label: 'B', contentLatex: '$y = 2x - 2$' },
          { label: 'C', contentLatex: '$y = 5x + 1$' },
          { label: 'D', contentLatex: '$y = -x + 1$' },
        ],
        correctAnswer: null, analysisLatex: null, expectedAnswer: { choice: 'B' },
      },
      {
        seq: 2, questionId: 8102, score: 10, type: 'multi',
        kpNodeId: 102, kpCode: 'MATH-19-2', kpName: '一次函数的图象与性质',
        stemLatex: '关于一次函数 $y = -2x + 4$ 的图象与性质，下列说法正确的有（  ）（多选）',
        figures: [],
        options: [
          { label: 'A', contentLatex: '图象经过第一、二、四象限' },
          { label: 'B', contentLatex: '与 $y$ 轴交于点 $(0, 4)$' },
          { label: 'C', contentLatex: '$y$ 随 $x$ 的增大而增大' },
          { label: 'D', contentLatex: '与 $x$ 轴交于点 $(2, 0)$' },
        ],
        correctAnswer: null, analysisLatex: null, expectedAnswer: { choices: ['A', 'B', 'D'] },
      },
      {
        seq: 3, questionId: 8103, score: 10, type: 'blank',
        kpNodeId: 105, kpCode: 'MATH-22-1', kpName: '二次函数的平移与顶点式',
        stemLatex: '抛物线 $y = 2(x - 3)^2 + 1$ 的顶点坐标为 ________。',
        figures: [], options: [],
        correctAnswer: null, analysisLatex: null, expectedAnswer: { texts: ['(3,1)'] },
      },
    ],
    baseNodes: [
      { nodeId: 101, code: 'MATH-19-1', name: '一次函数的概念', chapter: '第十九章 一次函数' },
      { nodeId: 102, code: 'MATH-19-2', name: '一次函数的图象与性质', chapter: '第十九章 一次函数' },
      { nodeId: 103, code: 'MATH-19-3', name: '待定系数法求一次函数解析式', chapter: '第十九章 一次函数' },
      { nodeId: 104, code: 'MATH-19-4', name: '一次函数图象的平移', chapter: '第十九章 一次函数' },
      { nodeId: 105, code: 'MATH-22-1', name: '二次函数的平移与顶点式', chapter: '第二十二章 二次函数' },
      { nodeId: 106, code: 'MATH-21-2', name: '一元二次方程求根公式与判别式', chapter: '第二十一章 一元二次方程' },
      { nodeId: 107, code: 'MATH-26-1', name: '反比例函数的图象与性质', chapter: '第二十六章 反比例函数' },
    ],
  },
  物理: {
    subject: '物理',
    grade: '初二/初三',
    chapter: '力学与电学核心专题',
    candidateNodeCount: 6,
    questions: [
      {
        seq: 1, questionId: 8201, score: 10, type: 'single',
        kpNodeId: 201, kpCode: 'PHY-10-2', kpName: '阿基米德原理',
        stemLatex: '将重 $6\\text{ N}$ 的物体浸没在装满水的溢水杯中，溢出水重 $4\\text{ N}$，则物体受到的浮力为（  ）',
        figures: [],
        options: [
          { label: 'A', contentLatex: '$2\\text{ N}$' },
          { label: 'B', contentLatex: '$4\\text{ N}$' },
          { label: 'C', contentLatex: '$6\\text{ N}$' },
          { label: 'D', contentLatex: '$10\\text{ N}$' },
        ],
        correctAnswer: null, analysisLatex: null, expectedAnswer: { choice: 'B' },
      },
      {
        seq: 2, questionId: 8202, score: 10, type: 'multi',
        kpNodeId: 202, kpCode: 'PHY-10-1', kpName: '浮力产生的原因与影响因素',
        stemLatex: '关于浮力的产生与影响因素，下列说法正确的是（  ）（多选）',
        figures: [],
        options: [
          { label: 'A', contentLatex: '浮力方向总是竖直向上' },
          { label: 'B', contentLatex: '浮力大小与液体密度 $\\rho_{\\text{液}}$ 有关' },
          { label: 'C', contentLatex: '完全浸没后，浮力随深度增大而增大' },
          { label: 'D', contentLatex: '浮力来源于上下表面的液体压力差' },
        ],
        correctAnswer: null, analysisLatex: null, expectedAnswer: { choices: ['A', 'B', 'D'] },
      },
      {
        seq: 3, questionId: 8203, score: 10, type: 'blank',
        kpNodeId: 203, kpCode: 'PHY-10-3', kpName: '物体的浮沉条件及应用',
        stemLatex: '将重 $3\\text{ N}$ 的木块放入水中静止后漂浮，此时木块受到的浮力为 ________ $\\text{N}$。',
        figures: [], options: [],
        correctAnswer: null, analysisLatex: null, expectedAnswer: { texts: ['3'] },
      },
    ],
    baseNodes: [
      { nodeId: 204, code: 'PHY-09-1', name: '液体压强', chapter: '第九章 压强' },
      { nodeId: 202, code: 'PHY-10-1', name: '浮力产生的原因与影响因素', chapter: '第十章 浮力' },
      { nodeId: 201, code: 'PHY-10-2', name: '阿基米德原理', chapter: '第十章 浮力' },
      { nodeId: 203, code: 'PHY-10-3', name: '物体的浮沉条件及应用', chapter: '第十章 浮力' },
      { nodeId: 205, code: 'PHY-17-1', name: '欧姆定律与 I-U 图象', chapter: '第十七章 欧姆定律' },
    ],
  },
  化学: {
    subject: '化学',
    grade: '初三',
    chapter: '空气与气体制备专题',
    candidateNodeCount: 5,
    questions: [
      {
        seq: 1, questionId: 8301, score: 10, type: 'single',
        kpNodeId: 301, kpCode: 'CHEM-02-3', kpName: '实验室制取氧气',
        stemLatex: '实验室用高锰酸钾制取氧气结束时，正确的收尾操作是（  ）',
        figures: [],
        options: [
          { label: 'A', contentLatex: '先熄灭酒精灯，再将导管移出水面' },
          { label: 'B', contentLatex: '先将导管移出水面，再熄灭酒精灯' },
          { label: 'C', contentLatex: '立即向热试管中倒入冷水降温' },
          { label: 'D', contentLatex: '拔掉橡皮塞再熄灭酒精灯' },
        ],
        correctAnswer: null, analysisLatex: null, expectedAnswer: { choice: 'B' },
      },
      {
        seq: 2, questionId: 8302, score: 10, type: 'multi',
        kpNodeId: 302, kpCode: 'CHEM-02-1', kpName: '空气的组成与氧气含量测定',
        stemLatex: '用红磷测定空气中氧气含量实验中，若测得结果偏小，可能的原因有（  ）（多选）',
        figures: [],
        options: [
          { label: 'A', contentLatex: '红磷的量不足' },
          { label: 'B', contentLatex: '装置气密性不好（漏气）' },
          { label: 'C', contentLatex: '未冷却到室温就打开止水夹' },
          { label: 'D', contentLatex: '止水夹未夹紧导致气体逸出' },
        ],
        correctAnswer: null, analysisLatex: null, expectedAnswer: { choices: ['A', 'B', 'C'] },
      },
      {
        seq: 3, questionId: 8303, score: 10, type: 'blank',
        kpNodeId: 301, kpCode: 'CHEM-02-3', kpName: '实验室制取氧气',
        stemLatex: '实验室用过氧化氢溶液制取氧气时，常加入二氧化锰作 ________。',
        figures: [], options: [],
        correctAnswer: null, analysisLatex: null, expectedAnswer: { texts: ['催化剂'] },
      },
    ],
    baseNodes: [
      { nodeId: 302, code: 'CHEM-02-1', name: '空气的组成与氧气含量测定', chapter: '第二单元 我们周围的空气' },
      { nodeId: 301, code: 'CHEM-02-3', name: '实验室制取氧气', chapter: '第二单元 我们周围的空气' },
      { nodeId: 303, code: 'CHEM-05-1', name: '质量守恒定律与化学方程式配平', chapter: '第五单元 化学方程式' },
      { nodeId: 304, code: 'CHEM-10-2', name: '酸碱盐的性质与中和反应', chapter: '第十单元 酸和碱' },
    ],
  },
};

function bandForProb(prob: number): DiagnosisNodeStateDto['band'] {
  if (prob >= 80) return 'mastered';
  if (prob >= 60) return 'partial';
  if (prob >= 40) return 'weak';
  return 'gap';
}

function normalizeBlank(s: string): string {
  return s
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/(?<!\\)\$+/g, '')
    .replace(/　/g, '')
    .replace(/\s+/g, '');
}

function judgeAnswer(type: AttemptQuestionView['type'], expected: QuestionAnswer, actual: AnswerResponse): boolean {
  if (type === 'single' && 'choice' in expected && 'choice' in actual) {
    return expected.choice === actual.choice;
  }
  if (type === 'multi' && 'choices' in expected && 'choices' in actual) {
    return [...expected.choices].sort().join(',') === [...actual.choices].sort().join(',');
  }
  if (type === 'blank' && 'texts' in expected && 'texts' in actual) {
    return (
      expected.texts.length === actual.texts.length
      && expected.texts.every((t, i) => normalizeBlank(t) === normalizeBlank(actual.texts[i] ?? ''))
    );
  }
  if ('text' in actual) return actual.text.trim().length > 0;
  return false;
}

interface StoredDiagnosisSession {
  id: number;
  studentId: number;
  studentName: string;
  subject: string;
  grade: string | null;
  chapter: string | null;
  status: 'in_progress' | 'completed';
  maxQuestions: number;
  startedAt: string;
  completedAt: string | null;
  history: DiagnosisStepRecordDto[];
  lastFeedback: DiagnosisNextStateDto['lastFeedback'];
}

function buildReport(sess: StoredDiagnosisSession): DiagnosisReportDto {
  const bank = DIAGNOSIS_BANKS[sess.subject] ?? DIAGNOSIS_BANKS['数学'];
  const testedNodeIds = new Set(sess.history.map((h) => h.kpNodeId));
  const testedChapters = new Set(
    bank.baseNodes
      .filter((n) => testedNodeIds.has(n.nodeId) && n.chapter)
      .map((n) => n.chapter!),
  );
  const stats = new Map<number, { ok: number; total: number }>();
  for (const h of sess.history) {
    const prev = stats.get(h.kpNodeId) ?? { ok: 0, total: 0 };
    stats.set(h.kpNodeId, { ok: prev.ok + (h.isCorrect ? 1 : 0), total: prev.total + 1 });
  }

  const nodes: DiagnosisNodeStateDto[] = bank.baseNodes.map((n, idx) => {
    const testedDirect = testedNodeIds.has(n.nodeId);
    if (!testedDirect && testedChapters.size > 0 && n.chapter && !testedChapters.has(n.chapter)) {
      return { ...n, prob: 50, band: 'untested', testedDirect: false };
    }
    let prob: number;
    if (testedDirect) {
      const st = stats.get(n.nodeId)!;
      if (st.ok === st.total) prob = 88 - (idx % 2) * 4;
      else if (st.ok === 0) prob = 34 + (idx % 2) * 5;
      else prob = 48;
    } else {
      const anyWrong = sess.history.some((h) => !h.isCorrect);
      prob = anyWrong ? (idx === 0 ? 46 : 66 + (idx % 3) * 7) : 82 + (idx % 3) * 4;
    }
    return { ...n, prob, band: bandForProb(prob), testedDirect };
  });

  const evaluated = nodes.filter((n) => n.band !== 'untested');
  const weakOrGap = evaluated.filter((n) => n.band === 'gap' || n.band === 'weak');
  const rootGaps: DiagnosisRootGapDto[] = [];
  if (weakOrGap.length > 0) {
    const root = weakOrGap[0];
    const affected = evaluated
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

  const pathCandidates = weakOrGap.length > 0 ? weakOrGap : evaluated.filter((n) => n.prob < 90).slice(0, 2);
  const recommendedPath: DiagnosisPathItemDto[] = pathCandidates.map((n, i) => ({
    seq: i + 1,
    nodeId: n.nodeId,
    code: n.code,
    name: n.name,
    prob: n.prob,
    hasDualLesson: PUBLISHED_LESSONS.has(n.nodeId),
  }));

  const correctCount = sess.history.filter((h) => h.isCorrect).length;
  const totalDurationSec = sess.history.reduce((sum, h) => sum + (h.timeSpentSec ?? 18), 0);
  const overallScore = evaluated.length > 0
    ? Math.round(evaluated.reduce((sum, n) => sum + n.prob, 0) / evaluated.length)
    : 0;

  return {
    sessionId: sess.id,
    studentId: sess.studentId,
    studentName: sess.studentName,
    subject: bank.subject,
    status: sess.status,
    scope: {
      subject: bank.subject,
      grade: sess.grade ?? bank.grade,
      chapter: sess.chapter ?? bank.chapter,
      maxQuestions: sess.maxQuestions,
      candidateNodeCount: bank.candidateNodeCount,
    },
    answeredCount: sess.history.length,
    correctCount,
    totalDurationSec,
    overallScore,
    startedAt: sess.startedAt,
    completedAt: sess.completedAt,
    nodes,
    rootGaps,
    recommendedPath,
    history: sess.history,
  };
}

// ============================================================================
// 9. 有状态 Store（浏览器持久化至 sessionStorage，Node 冒烟纯内存）
// ============================================================================
export class StudioMockError extends Error {
  constructor(public code: number, message: string, public httpStatus = 400) {
    super(message);
  }
}

interface StoredAssignment {
  dto: AssignmentDto;
  questionIds: number[];
}

interface StoredAttempt {
  id: number;
  assignmentId: number;
  status: AttemptStatus;
  attemptNo: number;
  startedAt: string;
  submittedAt: string | null;
  score: number | null;
  objectiveScore: number | null;
  subjectiveScore: number | null;
  questionIds: number[];
  answers: AnswerDto[];
}

interface StudioMockState {
  wrongBook: StudioWrongBookItem[];
  reviewCards: StoredReviewCard[];
  diagnosisSessions: StoredDiagnosisSession[];
  checkedExampleIds: number[];
  assignments: StoredAssignment[];
  attempts: StoredAttempt[];
  nextAssignmentId: number;
  nextPaperId: number;
  nextDiagnosisId: number;
  nextAttemptId: number;
}

const STORAGE_KEY = 'jingyun-studio-mock-state-v1';

function createInitialState(): StudioMockState {
  return {
    wrongBook: INITIAL_WRONG_BOOK.map((w) => ({
      ...w,
      errorTags: [...w.errorTags],
      figures: w.figures ? w.figures.map((f) => ({ ...f })) : undefined,
    })),
    reviewCards: INITIAL_REVIEW_CARDS.map((c) => ({
      ...c,
      ...(c.options ? { options: c.options.map((o) => ({ ...o })) } : {}),
      ...(c.figures ? { figures: c.figures.map((f) => ({ ...f })) } : {}),
    })),
    diagnosisSessions: [
      {
        id: 901,
        studentId: ME_STUDENT.id,
        studentName: ME_STUDENT.name,
        subject: '数学',
        grade: '初二/初三',
        chapter: '函数专题（一次函数 → 二次函数）',
        status: 'completed',
        maxQuestions: 8,
        startedAt: '2026-11-28T10:00:00.000Z',
        completedAt: '2026-11-28T10:04:15.000Z',
        history: [
          { step: 1, questionId: 8101, kpNodeId: 104, kpCode: 'MATH-19-4', kpName: '一次函数图象的平移', isCorrect: false, timeSpentSec: 21 },
          { step: 2, questionId: 8102, kpNodeId: 102, kpCode: 'MATH-19-2', kpName: '一次函数的图象与性质', isCorrect: false, timeSpentSec: 26 },
          { step: 3, questionId: 8103, kpNodeId: 105, kpCode: 'MATH-22-1', kpName: '二次函数的平移与顶点式', isCorrect: true, timeSpentSec: 18 },
        ],
        lastFeedback: null,
      },
    ],
    checkedExampleIds: [],
    assignments: [],
    attempts: [],
    nextAssignmentId: 800,
    nextPaperId: 800,
    nextDiagnosisId: 902,
    nextAttemptId: 9000,
  };
}

function loadState(): StudioMockState {
  if (typeof sessionStorage === 'undefined') return createInitialState();
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<StudioMockState>;
    const seed = createInitialState();
    return {
      wrongBook: parsed.wrongBook ?? seed.wrongBook,
      reviewCards: parsed.reviewCards ?? seed.reviewCards,
      diagnosisSessions: parsed.diagnosisSessions ?? seed.diagnosisSessions,
      checkedExampleIds: parsed.checkedExampleIds ?? seed.checkedExampleIds,
      assignments: parsed.assignments ?? seed.assignments,
      attempts: parsed.attempts ?? seed.attempts,
      nextAssignmentId: parsed.nextAssignmentId ?? seed.nextAssignmentId,
      nextPaperId: parsed.nextPaperId ?? seed.nextPaperId,
      nextDiagnosisId: parsed.nextDiagnosisId ?? seed.nextDiagnosisId,
      nextAttemptId: parsed.nextAttemptId ?? seed.nextAttemptId,
    };
  } catch {
    return createInitialState();
  }
}

let state: StudioMockState = loadState();

function persist(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 忽略浏览器隐私模式配额限制
  }
}

export function resetStudioMockState(): void {
  state = createInitialState();
  persist();
}

// ============================================================================
// 10. 导出业务查询与操作函数（供 handlers.ts 调用）
// ============================================================================
export function queryKpNodes(params: {
  graphId: number;
  grade?: string;
  chapter?: string;
  keyword?: string;
}): KpNodeDto[] {
  const exists = kpGraphs.some((g) => g.id === params.graphId);
  if (!exists) throw new StudioMockError(4040, '知识图谱不存在', 404);
  const kw = params.keyword?.trim().toLowerCase() ?? '';
  const ch = params.chapter?.trim() ?? '';
  const gr = params.grade?.trim() ?? '';
  return kpNodes.filter((n) => {
    if (n.graphId !== params.graphId) return false;
    if (gr && n.grade !== gr) return false;
    if (ch && !(n.chapter ?? '').includes(ch)) return false;
    if (kw && !n.name.toLowerCase().includes(kw) && !n.code.toLowerCase().includes(kw)) return false;
    return true;
  });
}

export function queryKpEdges(params: {
  graphId: number;
  includeCrossSubject?: boolean;
  relation?: string;
}): KpEdgeDto[] {
  const exists = kpGraphs.some((g) => g.id === params.graphId);
  if (!exists) throw new StudioMockError(4040, '知识图谱不存在', 404);
  const includeCross = params.includeCrossSubject !== false;
  return kpEdges.filter((e) => {
    if (params.relation && e.relation !== params.relation) return false;
    const fromGraph = nodeById.get(e.fromNodeId)?.graphId;
    const toGraph = nodeById.get(e.toNodeId)?.graphId;
    if (includeCross) {
      return e.graphId === params.graphId || fromGraph === params.graphId || toGraph === params.graphId;
    }
    return fromGraph === params.graphId && toGraph === params.graphId;
  });
}

export function queryStudentKpCatalog(params: {
  subject?: string;
  grade?: string;
  chapter?: string;
  keyword?: string;
  limit?: number;
}) {
  const subject = params.subject?.trim() ?? '';
  const grade = params.grade?.trim() ?? '';
  const chapter = params.chapter?.trim() ?? '';
  const keyword = params.keyword?.trim().toLowerCase() ?? '';
  const limit = params.limit != null && params.limit > 0 ? Math.min(500, params.limit) : 200;

  const subjects = [...new Set(kpCatalogItems.map((it) => it.subject))];
  const subjectItems = subject ? kpCatalogItems.filter((it) => it.subject === subject) : kpCatalogItems;

  const chapterMap = new Map<string, StudentKpChapterSummaryDto>();
  for (const it of subjectItems) {
    const g = it.grade ?? null;
    const ch = it.chapter?.trim() || '核心专题';
    const key = `${g ?? ''}||${ch}`;
    const prev = chapterMap.get(key);
    if (prev) prev.count += 1;
    else chapterMap.set(key, { grade: g, chapter: ch, count: 1 });
  }

  let matched = subjectItems;
  if (grade) matched = matched.filter((it) => (it.grade ?? '') === grade);
  if (chapter) matched = matched.filter((it) => (it.chapter?.trim() || '核心专题') === chapter);
  if (keyword) {
    matched = matched.filter(
      (it) =>
        it.name.toLowerCase().includes(keyword)
        || it.code.toLowerCase().includes(keyword)
        || (it.chapter ?? '').toLowerCase().includes(keyword),
    );
  }

  return {
    subjects,
    total: matched.length,
    chapters: [...chapterMap.values()],
    items: matched.slice(0, limit),
  };
}

export function getStudentKpHub(nodeId: number, preview = false): StudentKpHubDto {
  const node = nodeById.get(nodeId);
  if (!node) throw new StudioMockError(4040, '知识点不存在', 404);
  const prereqs = kpEdges
    .filter((e) => e.toNodeId === nodeId && e.relation === 'prerequisite')
    .map((e) => ({
      nodeId: e.fromNodeId,
      code: e.fromCode,
      name: e.fromName,
      subject: e.fromSubject,
      crossSubject: e.crossSubject,
      mastery: NODE_MASTERY[e.fromNodeId] ?? 70,
    }));
  const nextNodes = kpEdges
    .filter((e) => e.fromNodeId === nodeId)
    .map((e) => ({
      nodeId: e.toNodeId,
      code: e.toCode,
      name: e.toName,
      subject: e.toSubject,
    }));

  const rawExamples = examplesForNode(nodeId);
  const hideAnswers = !preview;
  const examples: AttemptQuestionView[] = rawExamples.map((ex) => ({
    seq: ex.seq,
    questionId: ex.questionId,
    score: ex.score,
    type: ex.type,
    stemLatex: ex.stemLatex,
    figures: hideAnswers
      ? ex.allFigures.filter((f) => f.anchor?.target !== 'analysis' && f.anchor?.target !== 'reference')
      : ex.allFigures,
    options: ex.options,
    correctAnswer: hideAnswers ? null : ex.expectedAnswer,
    analysisLatex: hideAnswers ? null : ex.analysisLatex,
    analysisBriefLatex: hideAnswers ? undefined : ex.analysisBriefLatex,
    analysisDetailLatex: hideAnswers ? undefined : ex.analysisDetailLatex,
  }));

  return {
    node,
    lesson: PUBLISHED_LESSONS.get(nodeId) ?? null,
    prereqs,
    nextNodes,
    examples,
    mastery: NODE_MASTERY[nodeId] ?? 70,
  };
}

function hasValidExampleResponse(resp: unknown): resp is AnswerResponse {
  if (!resp || typeof resp !== 'object' || Array.isArray(resp)) return false;
  const r = resp as Record<string, unknown>;
  if (Object.keys(r).length === 0) return false;
  if ('choice' in r) return typeof r.choice === 'string' && r.choice.trim().length > 0;
  if ('choices' in r) {
    return (
      Array.isArray(r.choices)
      && r.choices.length > 0
      && r.choices.every((c) => typeof c === 'string' && c.trim().length > 0)
    );
  }
  if ('texts' in r) {
    return (
      Array.isArray(r.texts)
      && r.texts.length > 0
      && r.texts.some((t) => typeof t === 'string' && t.trim().length > 0)
    );
  }
  if ('text' in r) return typeof r.text === 'string' && r.text.trim().length > 0;
  if ('photoOssKey' in r) return typeof r.photoOssKey === 'string' && r.photoOssKey.trim().length > 0;
  return false;
}

export function checkStudentKpExample(
  nodeId: number,
  questionId: number,
  response?: AnswerResponse,
): CheckKpExampleResultDto {
  if (!nodeById.has(nodeId)) throw new StudioMockError(4040, '知识点不存在', 404);
  const ex = examplesForNode(nodeId).find((item) => item.questionId === questionId);
  if (!ex) throw new StudioMockError(4040, '典例题目不存在', 404);

  if (!hasValidExampleResponse(response)) {
    throw new StudioMockError(4000, '请先提交作答再核对答案', 400);
  }

  let judged = false;
  let isCorrect: boolean | null = null;
  if (ex.type !== 'solution') {
    judged = true;
    isCorrect = judgeAnswer(ex.type, ex.expectedAnswer, response);
  }

  if (!state.checkedExampleIds.includes(ex.questionId)) {
    state.checkedExampleIds.push(ex.questionId);
    persist();
  }

  return {
    questionId: ex.questionId,
    judged,
    isCorrect,
    correctAnswer: ex.expectedAnswer,
    analysisLatex: ex.analysisLatex,
    analysisBriefLatex: ex.analysisBriefLatex,
    analysisDetailLatex: ex.analysisDetailLatex,
    analysisFigures: ex.allFigures.filter(
      (f) => f.anchor?.target === 'analysis' || f.anchor?.target === 'reference',
    ),
  };
}

export function getQuestionExplainer(questionId: number): QuestionExplainerDto | null {
  const inWrongBook = state.wrongBook.some((w) => w.questionId === questionId);
  const inSubmittedAttempt = state.attempts.some(
    (a) =>
      (a.status === 'submitted' || a.status === 'graded')
      && (a.questionIds.includes(questionId) || a.answers.some((ans) => ans.questionId === questionId)),
  );
  const checkedViaExample = state.checkedExampleIds.includes(questionId);
  if (!inWrongBook && !inSubmittedAttempt && !checkedViaExample) {
    throw new StudioMockError(4030, '请先完成自测或提交作业后再查看题目讲解', 403);
  }

  // qid 17 演示暂未生成双模讲解的优雅降级态
  if (questionId === 17) return null;

  const wrong = state.wrongBook.find((w) => w.questionId === questionId);
  const example = CURATED_EXAMPLES.find((e) => e.questionId === questionId);
  const stemLatex = wrong?.stemLatex ?? example?.stemLatex ?? `第 ${questionId} 题：结合核心公式分步分析求解。`;
  const subject = wrong?.subject ?? example?.subject ?? '数学';
  const kpCode = example?.kpCode ?? null;
  const kpName = example?.kpName ?? wrong?.errorTags[0] ?? '核心考点';
  const brief = wrong?.analysisBriefLatex ?? example?.analysisBriefLatex ?? '锁定守恒量与核心关系式，按步骤化简求解。';
  const normal = wrong?.analysisLatex ?? example?.analysisLatex ?? '代入已知数据逐步化简，并回代题干检验结论。';

  const script: UnifiedLessonScriptDto = {
    version: 1,
    kind: 'question_explainer',
    source: 'template',
    title: `第 ${questionId} 题 · 双模审题与分步讲题`,
    subject,
    kpCode,
    kpName,
    questionId,
    defaultSkin: 'academic',
    slides: [
      {
        seq: 1,
        template: 'problem_3color',
        title: '审题三色拆解：抓关键动作、已知与隐含条件',
        subtitle: '先读透条件再动笔，避免审题失误',
        boardColumnTitle: '一、审题三色圈画',
        blocks: [
          {
            id: `st-qe-${questionId}-s1-b1`, revealAtBeat: 0, label: '题干精读',
            bodyLatex: stemLatex,
            marks: [
              { text: kpName, kind: 'key' },
              { text: '已知条件', kind: 'data' },
              { text: '守恒量/单位', kind: 'hidden' },
            ],
            tone: 'primary',
          },
          {
            id: `st-qe-${questionId}-s1-b2`, revealAtBeat: 1, label: '核心思路切入',
            bodyLatex: brief,
            tone: 'orange',
          },
        ],
        beats: [
          {
            seq: 1, narration: '先用三色法圈出题干关键词和已知数据，明确本题考查的核心模型。',
            focusBlockId: `st-qe-${questionId}-s1-b1`, guideStyle: 'accent_bar',
            boardCard: { id: `st-qe-${questionId}-bc1`, kind: 'heading', label: '审题抓手', bodyLatex: `定位考点：${kpName}` },
          },
          {
            seq: 2, narration: '抓住最关键的一步转化，不要被干扰条件带偏。',
            focusBlockId: `st-qe-${questionId}-s1-b2`, guideStyle: 'circle',
            boardCard: { id: `st-qe-${questionId}-bc2`, kind: 'points', label: '切入点', bodyLatex: brief },
          },
        ],
      },
      {
        seq: 2,
        template: 'derivation_chain',
        title: '逐行演算：写出完整规范解答',
        subtitle: '核对符号、单位与最终结论',
        boardColumnTitle: '二、规范演算推导',
        blocks: [
          { id: `st-qe-${questionId}-s2-b1`, revealAtBeat: 0, label: '规范解答', bodyLatex: normal, tone: 'green' },
        ],
        beats: [
          {
            seq: 1, narration: '对照演算白板核对每一步推导，养成回代检验的习惯。',
            focusBlockId: `st-qe-${questionId}-s2-b1`, guideStyle: 'circle',
            boardCard: { id: `st-qe-${questionId}-bc3`, kind: 'summary', label: '核验结论', bodyLatex: normal },
          },
        ],
      },
    ],
  };

  return {
    id: 500 + questionId,
    questionId,
    version: 1,
    status: 'published',
    script,
    publishedAt: '2026-11-25T08:00:00.000Z',
    updatedAt: '2026-11-25T08:00:00.000Z',
  };
}

// ---------- Graph-CAT 诊断操作 ----------
function toNextState(sess: StoredDiagnosisSession): DiagnosisNextStateDto {
  const bank = DIAGNOSIS_BANKS[sess.subject];
  const rep = buildReport(sess);
  if (sess.status === 'completed') {
    return {
      sessionId: sess.id,
      status: 'completed',
      subject: sess.subject,
      answeredCount: sess.history.length,
      maxQuestions: sess.maxQuestions,
      estimatedMasteryAvg: rep.overallScore,
      currentQuestion: null,
      lastFeedback: sess.lastFeedback,
    };
  }
  const q = bank.questions[sess.history.length] ?? null;
  return {
    sessionId: sess.id,
    status: 'in_progress',
    subject: sess.subject,
    answeredCount: sess.history.length,
    maxQuestions: sess.maxQuestions,
    estimatedMasteryAvg: sess.history.length === 0 ? 55 : rep.overallScore,
    currentQuestion: q
      ? {
          seq: sess.history.length + 1,
          questionId: q.questionId,
          score: q.score,
          type: q.type,
          stemLatex: q.stemLatex,
          figures: q.figures,
          options: q.options.map((o) => ({ label: o.label, contentLatex: o.contentLatex })),
          correctAnswer: null,
          analysisLatex: null,
          kpNodeId: q.kpNodeId,
          kpCode: q.kpCode,
          kpName: q.kpName,
        }
      : null,
    lastFeedback: sess.lastFeedback,
  };
}

export function listDiagnosisSessions(): DiagnosisSessionSummaryDto[] {
  return [...state.diagnosisSessions]
    .sort((a, b) => b.id - a.id)
    .map((s) => {
      const rep = buildReport(s);
      return {
        id: s.id,
        studentId: s.studentId,
        subject: s.subject,
        status: s.status,
        answeredCount: s.history.length,
        correctCount: s.history.filter((h) => h.isCorrect).length,
        maxQuestions: s.maxQuestions,
        rootGapCount: s.status === 'completed' ? rep.rootGaps.length : 0,
        startedAt: s.startedAt,
        completedAt: s.completedAt,
      };
    });
}

export function startDiagnosisSession(body: {
  subject: string;
  grade?: string;
  chapter?: string;
  maxQuestions?: number;
}): DiagnosisNextStateDto {
  const subject = body.subject?.trim() ?? '';
  if (!DIAGNOSIS_BANKS[subject]) {
    throw new StudioMockError(4000, `不支持的诊断学科：${subject || '空'}`, 400);
  }
  const maxQuestions = body.maxQuestions != null && body.maxQuestions > 0 ? body.maxQuestions : 12;
  const created: StoredDiagnosisSession = {
    id: state.nextDiagnosisId++,
    studentId: ME_STUDENT.id,
    studentName: ME_STUDENT.name,
    subject,
    grade: body.grade?.trim() || null,
    chapter: body.chapter?.trim() || null,
    status: 'in_progress',
    maxQuestions,
    startedAt: new Date().toISOString(),
    completedAt: null,
    history: [],
    lastFeedback: null,
  };
  state.diagnosisSessions.push(created);
  persist();
  return toNextState(created);
}

export function getDiagnosisState(id: number): DiagnosisNextStateDto {
  const sess = state.diagnosisSessions.find((s) => s.id === id);
  if (!sess) throw new StudioMockError(4040, '诊断会话不存在', 404);
  return toNextState(sess);
}

export function submitDiagnosisAnswer(
  id: number,
  body: { questionId: number; response?: AnswerResponse | null; skipped?: boolean; timeSpentSec?: number },
): DiagnosisNextStateDto {
  const sess = state.diagnosisSessions.find((s) => s.id === id);
  if (!sess) throw new StudioMockError(4040, '诊断会话不存在', 404);
  if (sess.status !== 'in_progress') throw new StudioMockError(4502, '该诊断会话已收敛结束', 409);
  const bank = DIAGNOSIS_BANKS[sess.subject];
  const q = bank.questions[sess.history.length];
  if (!q || q.questionId !== body.questionId) {
    throw new StudioMockError(4000, '作答题目与当前诊断节点不匹配', 400);
  }
  const skipped = body.skipped === true;
  if (!skipped && !body.response) {
    throw new StudioMockError(4000, '请先填写答案或点击跳过本题', 400);
  }
  const isCorrect = skipped ? false : judgeAnswer(q.type, q.expectedAnswer, body.response!);
  sess.history.push({
    step: sess.history.length + 1,
    questionId: q.questionId,
    kpNodeId: q.kpNodeId,
    kpCode: q.kpCode,
    kpName: q.kpName,
    isCorrect,
    ...(skipped ? { skipped: true } : {}),
    timeSpentSec: body.timeSpentSec ?? 16,
  });
  sess.lastFeedback = {
    questionId: q.questionId,
    isCorrect,
    ...(skipped ? { skipped: true } : {}),
    correctAnswer: null,
    analysisLatex: null,
  };
  if (sess.history.length >= bank.questions.length || sess.history.length >= sess.maxQuestions) {
    sess.status = 'completed';
    sess.completedAt = new Date().toISOString();
  }
  persist();
  return toNextState(sess);
}

export function getDiagnosisReport(id: number): DiagnosisReportDto {
  const sess = state.diagnosisSessions.find((s) => s.id === id);
  if (!sess) throw new StudioMockError(4040, '诊断报告不存在', 404);
  return buildReport(sess);
}

// ---------- FSRS 闪卡操作 ----------
function toPublicCard(c: StoredReviewCard): ReviewCardDto {
  const { lastReview: _lastReview, ...dto } = c;
  return {
    ...dto,
    ...(dto.options ? { options: dto.options.map((o) => ({ ...o })) } : {}),
    ...(dto.figures ? { figures: dto.figures.map((f) => ({ ...f })) } : {}),
  };
}

export function getTodayFlashcards(limit?: number, subject?: string): TodayFlashcardsDto {
  const now = Date.now();
  const due = state.reviewCards.filter(
    (c) => new Date(c.due).getTime() <= now && (!subject || c.subject === subject),
  );
  const max = limit != null && limit > 0 ? Math.min(50, limit) : 15;
  return {
    dueCount: due.length,
    cards: due.slice(0, max).map(toPublicCard),
  };
}

const VALID_RATINGS: FlashcardRating[] = ['again', 'hard', 'good', 'easy'];

export function rateFlashcard(id: number, rating: FlashcardRating): RateFlashcardResultDto {
  if (!VALID_RATINGS.includes(rating)) throw new StudioMockError(4000, '无效的评分档位', 400);
  const card = state.reviewCards.find((c) => c.id === id);
  if (!card) throw new StudioMockError(4040, '闪卡不存在', 404);
  const base = Math.max(1, card.scheduledDays || 1);
  const scheduledDays =
    rating === 'again' ? 0
      : rating === 'hard' ? Math.max(1, Math.round(base * 1.2))
      : rating === 'good' ? Math.max(3, Math.round(base * 2.5))
      : Math.max(7, Math.round(base * 4));
  const nextDue =
    scheduledDays === 0
      ? new Date(Date.now() + 10 * 60_000).toISOString()
      : new Date(Date.now() + scheduledDays * 86400_000).toISOString();
  card.reps += 1;
  if (rating === 'again') {
    card.lapses += 1;
    card.state = 3;
  } else {
    card.state = 2;
  }
  card.scheduledDays = scheduledDays;
  card.due = nextDue;
  card.lastReview = new Date().toISOString();
  if (card.questionId != null) {
    for (const w of state.wrongBook) {
      if (w.questionId === card.questionId) w.nextReviewAt = nextDue;
    }
  }
  persist();
  return { card: toPublicCard(card), scheduledDays, nextDue };
}

export function createFlashcardReviewAssignment(subject?: string): AssignmentDto {
  const now = Date.now();
  const todayZero = new Date();
  todayZero.setHours(0, 0, 0, 0);
  const todayZeroMs = todayZero.getTime();

  const eligible = state.reviewCards.filter((c) => {
    if (c.cardKind !== 'wrong_question' || c.questionId == null) return false;
    if (subject && c.subject !== subject) return false;
    return new Date(c.due).getTime() <= now || (c.lastReview != null && new Date(c.lastReview).getTime() >= todayZeroMs);
  });
  const qids = [...new Set(eligible.map((c) => c.questionId!))];
  if (qids.length === 0) throw new StudioMockError(4503, '暂无今日到期或已复习的错题复考卡', 409);

  const asg: AssignmentDto = {
    id: state.nextAssignmentId++,
    paperId: state.nextPaperId++,
    paperName: `今日记忆复考单${subject ? `（${subject}）` : ''} · ${qids.length} 题`,
    lessonId: null,
    kind: 'review',
    target: { studentIds: [ME_STUDENT.id] },
    publishAt: new Date().toISOString(),
    dueAt: null,
    scoreCounted: false,
    questionCount: qids.length,
    totalScore: qids.length * 5,
  };
  state.assignments.push({ dto: asg, questionIds: qids });
  persist();
  return asg;
}

// ---------- 站内重练与复考作答（assignments / attempts） ----------
function resolvePracticeQuestion(questionId: number): RawExample {
  const curated = CURATED_EXAMPLES.find((e) => e.questionId === questionId);
  if (curated) return curated;
  const extra = EXTRA_PRACTICE_QUESTIONS.find((e) => e.questionId === questionId);
  if (extra) return extra;

  for (const bank of Object.values(DIAGNOSIS_BANKS)) {
    const dq = bank.questions.find((q) => q.questionId === questionId);
    if (dq) {
      return {
        seq: dq.seq,
        questionId: dq.questionId,
        nodeId: dq.kpNodeId,
        subject: bank.subject,
        kpCode: dq.kpCode,
        kpName: dq.kpName,
        score: dq.score,
        type: dq.type,
        stemLatex: dq.stemLatex,
        allFigures: dq.figures,
        options: dq.options.map((o) => ({ label: o.label, contentLatex: o.contentLatex })),
        expectedAnswer: dq.expectedAnswer,
        analysisBriefLatex: `围绕「${dq.kpName}」核心公式与性质核对求解。`,
        analysisLatex: `围绕「${dq.kpName}」逐步化简求解并检验边界条件。`,
        analysisDetailLatex: `**详细解析**\n1. 定位核心考点：${dq.kpName}。\n2. 按步骤代入已知条件计算并回代核验。`,
      };
    }
  }

  if (questionId > 1000 && nodeById.has(questionId - 1000)) {
    const dyn = examplesForNode(questionId - 1000).find((e) => e.questionId === questionId);
    if (dyn) return dyn;
  }

  const wrong = state.wrongBook.find((w) => w.questionId === questionId);
  if (wrong) {
    return {
      seq: 1,
      questionId: wrong.questionId,
      nodeId: 101,
      subject: wrong.subject,
      kpCode: 'STUDIO-Q',
      kpName: wrong.errorTags[0] ?? wrong.subject,
      score: 5,
      type: wrong.type,
      stemLatex: wrong.stemLatex,
      allFigures: wrong.figures ?? [],
      options: wrong.type === 'single' || wrong.type === 'multi'
        ? [
            { label: 'A', contentLatex: '选项 A' },
            { label: 'B', contentLatex: '选项 B' },
            { label: 'C', contentLatex: '选项 C' },
            { label: 'D', contentLatex: '选项 D' },
          ]
        : [],
      expectedAnswer: wrong.type === 'blank'
        ? { texts: ['答案'] }
        : wrong.type === 'solution'
          ? { referenceLatex: wrong.analysisLatex ?? '参考解答' }
          : wrong.type === 'multi'
            ? { choices: ['A', 'B'] }
            : { choice: 'B' },
      analysisBriefLatex: wrong.analysisBriefLatex ?? '紧扣核心条件化简求解。',
      analysisLatex: wrong.analysisLatex ?? '按步骤代入核心公式求解并回代验证。',
      analysisDetailLatex: wrong.analysisDetailLatex ?? (wrong.analysisLatex ?? '按步骤代入核心公式求解并回代验证。'),
    };
  }

  return CURATED_EXAMPLES[0];
}

function formatExpectedAnswerText(
  type: AttemptQuestionView['type'],
  expected: QuestionAnswer,
): string {
  if (type === 'single' && 'choice' in expected) return expected.choice;
  if (type === 'multi' && 'choices' in expected) return [...expected.choices].sort().join(',');
  if (type === 'blank' && 'texts' in expected) return expected.texts.join('; ');
  if ('referenceLatex' in expected) return expected.referenceLatex;
  return '';
}

function toAttemptDto(at: StoredAttempt): AttemptDto {
  const byQid = new Map(at.answers.map((a) => [a.questionId, a]));
  const attemptRevealed = at.status === 'submitted' || at.status === 'graded';

  const answers: AnswerDto[] = at.questionIds.map((qid) => {
    const saved = byQid.get(qid);
    if (!saved) {
      return { questionId: qid, response: null, isCorrect: null, score: null, flagged: false };
    }
    return { ...saved };
  });

  const questions: AttemptQuestionView[] = at.questionIds.map((qid, idx) => {
    const raw = resolvePracticeQuestion(qid);
    const saved = byQid.get(qid);
    const revealed = attemptRevealed || saved?.isCorrect != null;
    const figures = attemptRevealed
      ? raw.allFigures.map((f) => ({ ...f }))
      : raw.allFigures
          .filter((f) => f.anchor?.target !== 'analysis' && f.anchor?.target !== 'reference')
          .map((f) => ({ ...f }));
    return {
      seq: idx + 1,
      questionId: raw.questionId,
      score: raw.score,
      type: raw.type,
      stemLatex: raw.stemLatex,
      figures,
      options: raw.options.map((o) => ({ label: o.label, contentLatex: o.contentLatex })),
      correctAnswer: revealed ? raw.expectedAnswer : null,
      analysisLatex: revealed ? raw.analysisLatex : null,
      analysisBriefLatex: revealed ? raw.analysisBriefLatex : undefined,
      analysisDetailLatex: revealed ? raw.analysisDetailLatex : undefined,
    };
  });

  return {
    id: at.id,
    assignmentId: at.assignmentId,
    status: at.status,
    attemptNo: at.attemptNo,
    startedAt: at.startedAt,
    submittedAt: at.submittedAt,
    score: at.score,
    objectiveScore: at.objectiveScore,
    subjectiveScore: at.subjectiveScore,
    answers,
    questions,
  };
}

export function listStudentAssignments(status?: string): AssignmentDto[] {
  const filter = status === 'done' || status === 'all' ? status : 'pending';
  const result: AssignmentDto[] = [];
  for (const stored of state.assignments) {
    const related = state.attempts
      .filter((a) => a.assignmentId === stored.dto.id)
      .sort((a, b) => b.attemptNo - a.attemptNo);
    const latest = related[0] ?? null;
    const isDone = latest != null && (latest.status === 'submitted' || latest.status === 'graded');
    if (filter === 'pending' && isDone) continue;
    if (filter === 'done' && !isDone) continue;
    result.push({
      ...stored.dto,
      myAttempt: latest
        ? { attemptId: latest.id, status: latest.status, score: latest.score }
        : null,
    });
  }
  return result.sort((a, b) => b.id - a.id);
}

export function startStudentAttempt(assignmentId: number): AttemptDto {
  const stored = state.assignments.find((a) => a.dto.id === assignmentId);
  if (!stored) throw new StudioMockError(4040, '作业不存在', 404);

  const inProgress = state.attempts
    .filter((a) => a.assignmentId === assignmentId && a.status === 'in_progress')
    .sort((a, b) => b.attemptNo - a.attemptNo)[0];
  if (inProgress) return toAttemptDto(inProgress);

  if (stored.dto.kind === 'homework' || stored.dto.kind === 'in_class') {
    const done = state.attempts.find(
      (a) => a.assignmentId === assignmentId && (a.status === 'submitted' || a.status === 'graded'),
    );
    if (done) throw new StudioMockError(4502, '该作业已完成,不可重复作答', 409);
  }

  const lastNo = state.attempts
    .filter((a) => a.assignmentId === assignmentId)
    .reduce((max, a) => Math.max(max, a.attemptNo), 0);

  const created: StoredAttempt = {
    id: state.nextAttemptId++,
    assignmentId,
    status: 'in_progress',
    attemptNo: lastNo + 1,
    startedAt: new Date().toISOString(),
    submittedAt: null,
    score: null,
    objectiveScore: null,
    subjectiveScore: null,
    questionIds: [...stored.questionIds],
    answers: [],
  };
  state.attempts.push(created);
  persist();
  return toAttemptDto(created);
}

export function getStudentAttempt(attemptId: number): AttemptDto {
  const at = state.attempts.find((a) => a.id === attemptId);
  if (!at) throw new StudioMockError(4040, '作答不存在', 404);
  return toAttemptDto(at);
}

export function submitStudentAttemptAnswer(
  attemptId: number,
  questionId: number,
  body: { response?: AnswerResponse; timeSpentSec?: number; flagged?: boolean },
): { judged: boolean; isCorrect: boolean | null; correctAnswer: string | null; analysisLatex: string | null } {
  const at = state.attempts.find((a) => a.id === attemptId);
  if (!at) throw new StudioMockError(4040, '作答不存在', 404);
  if (at.status !== 'in_progress') throw new StudioMockError(4502, '已交卷,不能继续作答', 409);
  if (!at.questionIds.includes(questionId)) throw new StudioMockError(4040, '题目不在本卷中', 404);

  const priorIdx = at.answers.findIndex((a) => a.questionId === questionId);
  if (priorIdx !== -1 && at.answers[priorIdx].isCorrect != null) {
    throw new StudioMockError(4502, '该题已完成判定,不能再次作答', 409);
  }

  if (!hasValidExampleResponse(body?.response)) {
    throw new StudioMockError(4000, '请提供有效的作答内容', 400);
  }
  const response = body.response;
  const q = resolvePracticeQuestion(questionId);
  const flagged = body.flagged ?? (priorIdx !== -1 ? at.answers[priorIdx].flagged : false);

  if (q.type === 'solution') {
    const nextAns: AnswerDto = {
      questionId,
      response,
      isCorrect: null,
      score: null,
      flagged,
    };
    if (priorIdx !== -1) at.answers[priorIdx] = nextAns;
    else at.answers.push(nextAns);
    persist();
    return { judged: false, isCorrect: null, correctAnswer: null, analysisLatex: null };
  }

  const isCorrect = judgeAnswer(q.type, q.expectedAnswer, response);
  const score = isCorrect ? q.score : 0;
  const nextAns: AnswerDto = {
    questionId,
    response,
    isCorrect,
    score,
    flagged,
  };
  if (priorIdx !== -1) at.answers[priorIdx] = nextAns;
  else at.answers.push(nextAns);
  persist();
  return {
    judged: true,
    isCorrect,
    correctAnswer: isCorrect ? null : formatExpectedAnswerText(q.type, q.expectedAnswer),
    analysisLatex: isCorrect ? null : q.analysisLatex,
  };
}

export function submitStudentAttempt(attemptId: number): AttemptDto {
  const at = state.attempts.find((a) => a.id === attemptId);
  if (!at) throw new StudioMockError(4040, '作答不存在', 404);
  if (at.status !== 'in_progress') throw new StudioMockError(4502, '请勿重复交卷', 409);

  const objectiveScore = at.answers.reduce(
    (sum, a) => sum + (a.isCorrect != null ? (a.score ?? 0) : 0),
    0,
  );
  const hasSolution = at.questionIds.some((qid) => resolvePracticeQuestion(qid).type === 'solution');

  at.submittedAt = new Date().toISOString();
  at.objectiveScore = objectiveScore;
  if (hasSolution) {
    at.status = 'submitted';
    at.score = null;
    at.subjectiveScore = null;
  } else {
    at.status = 'graded';
    at.score = objectiveScore;
    at.subjectiveScore = 0;
  }

  // 错题重练/复考交卷后同步错题本订正计数（连续做对 2 次自动移出）
  const storedAsg = state.assignments.find((a) => a.dto.id === at.assignmentId);
  if (
    storedAsg
    && (storedAsg.dto.kind === 'wrong_redo'
      || storedAsg.dto.kind === 'review'
      || storedAsg.dto.kind === 'correction')
  ) {
    for (const ans of at.answers) {
      const entry = state.wrongBook.find((w) => w.questionId === ans.questionId);
      if (!entry) continue;
      if (ans.isCorrect === true && entry.status === 'open') {
        entry.correctRedoCount += 1;
        if (entry.correctRedoCount >= 2) {
          entry.status = 'cleared';
        }
      } else if (ans.isCorrect === false) {
        entry.wrongCount += 1;
        entry.status = 'open';
        entry.correctRedoCount = 0;
      }
    }
  }

  persist();
  return toAttemptDto(at);
}

// ---------- 错题本与学习报告 ----------
export function listWrongBook(status?: string): StudioWrongBookItem[] {
  return state.wrongBook
    .filter((w) => !status || w.status === status)
    .map((w) => ({ ...w, errorTags: [...w.errorTags] }));
}

const VALID_CAUSES: ErrorCause[] = ['reading', 'concept', 'calculation', 'method'];

export function updateWrongCause(questionId: number, cause: ErrorCause): void {
  if (!VALID_CAUSES.includes(cause)) throw new StudioMockError(4000, '无效的错因分类', 400);
  const matches = state.wrongBook.filter((w) => w.questionId === questionId);
  if (matches.length === 0) throw new StudioMockError(4040, '错题不存在', 404);
  if (matches.some((w) => w.errorCauseBy === 'teacher')) {
    throw new StudioMockError(4090, '该题归因已锁定，暂不可覆盖', 409);
  }
  for (const w of matches) {
    w.errorCause = cause;
    w.errorCauseBy = 'student';
  }
  persist();
}

export function redoWrongItem(wrongId: number): AssignmentDto {
  const item = state.wrongBook.find((w) => w.id === wrongId);
  if (!item) throw new StudioMockError(4040, '错题不存在', 404);
  if (item.status === 'cleared') throw new StudioMockError(4503, '该错题已消灭，无需重做', 409);
  const asg: AssignmentDto = {
    id: state.nextAssignmentId++,
    paperId: state.nextPaperId++,
    paperName: `错题单题重练 · ${item.errorTags[0] ?? item.subject}`,
    lessonId: null,
    kind: 'wrong_redo',
    target: { studentIds: [ME_STUDENT.id] },
    publishAt: new Date().toISOString(),
    dueAt: null,
    scoreCounted: false,
    questionCount: 1,
    totalScore: 5,
  };
  state.assignments.push({ dto: asg, questionIds: [item.questionId] });
  persist();
  return asg;
}

export function redoAllWrongItems(): AssignmentDto {
  const open = state.wrongBook.filter((w) => w.status === 'open' && w.type !== 'solution');
  if (open.length === 0) throw new StudioMockError(4503, '当前没有可重练的待巩固错题', 409);
  const asg: AssignmentDto = {
    id: state.nextAssignmentId++,
    paperId: state.nextPaperId++,
    paperName: `个人错题重练卷 · ${open.length} 题`,
    lessonId: null,
    kind: 'wrong_redo',
    target: { studentIds: [ME_STUDENT.id] },
    publishAt: new Date().toISOString(),
    dueAt: null,
    scoreCounted: false,
    questionCount: open.length,
    totalScore: open.length * 5,
  };
  state.assignments.push({ dto: asg, questionIds: open.map((w) => w.questionId) });
  persist();
  return asg;
}

export function getStudentReport() {
  return {
    mastery: masteryItems,
    weekStats: {
      answeredCount: 24,
      correctRate: 0.81,
      studySec: 19800,
      wrongOpenCount: state.wrongBook.filter((w) => w.status === 'open').length,
    },
  };
}

// ---------- PDF 与插图占位数据 URL ----------
function toBase64(text: string): string {
  if (typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
  }
  return Buffer.from(text, 'utf8').toString('base64');
}

function buildMockPdfDataUrl(title: string): string {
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
  return `data:application/pdf;base64,${toBase64(pdf)}`;
}

export function generateHandoutPdf(body: GenerateHandoutReq): HandoutPdfResultDto {
  const paperSize = body.paperSize === 'B5' ? 'B5' : 'A4';
  if (body.kind === 'diagnosis_report') {
    const sess = state.diagnosisSessions.find((s) => s.id === body.diagnosisSessionId);
    if (!sess) throw new StudioMockError(4040, '诊断会话不存在', 404);
    return {
      downloadUrl: buildMockPdfDataUrl(`Jingyun Studio Diagnosis Report #${sess.id}`),
      ossKey: `handouts/diagnosis/${sess.id}-${paperSize}.pdf`,
      filename: `智学工坊-断点诊断报告-${sess.subject}-${sess.id}-${paperSize}.pdf`,
      pageCount: 4,
      kind: 'diagnosis_report',
      paperSize,
      qrAnchorCode: `JY-DR-${sess.id}-${paperSize}`,
      degraded: false,
    };
  }

  if (body.kind === 'lesson_student_blank' || body.kind === 'lesson_teacher_key') {
    const ids = (body.kpNodeIds ?? []).filter((id) => nodeById.has(id));
    if (body.kpNodeIds && body.kpNodeIds.length > 0 && ids.length === 0) {
      throw new StudioMockError(4040, '所选知识点不存在', 404);
    }
    if (ids.length > 10) {
      throw new StudioMockError(4000, '单份速查讲义最多支持选择 10 个核心考点', 400);
    }
    const count = Math.max(1, ids.length);
    const firstNode = ids[0] ? nodeById.get(ids[0]) : null;
    const tag = firstNode ? firstNode.name : '综合专题';
    return {
      downloadUrl: buildMockPdfDataUrl(`Jingyun Studio Cheatsheet ${count} KPs ${paperSize}`),
      ossKey: `handouts/cheatsheet/${ids.join('-') || 'default'}-${paperSize}.pdf`,
      filename: `智学工坊-速查讲义-${tag}等${count}考点-${paperSize}.pdf`,
      pageCount: Math.max(2, count),
      kind: body.kind,
      paperSize,
      qrAnchorCode: `JY-CS-${ids[0] ?? 101}-${paperSize}`,
      degraded: false,
    };
  }

  const subj = body.subject?.trim() || '全学科';
  const openCount = state.wrongBook.filter(
    (w) => w.status === 'open' && (!body.subject || w.subject === body.subject),
  ).length;
  return {
    downloadUrl: buildMockPdfDataUrl(`Jingyun Studio Wrong Booklet ${subj} ${paperSize}`),
    ossKey: `handouts/wrong-book/${ME_STUDENT.id}-${paperSize}.pdf`,
    filename: `智学工坊-专属错题清册-${subj}-${paperSize}.pdf`,
    pageCount: Math.max(2, Math.ceil(openCount / 2)),
    kind: 'student_wrong_booklet',
    paperSize,
    qrAnchorCode: `JY-WB-${ME_STUDENT.id}-${paperSize}`,
    degraded: false,
  };
}

export function buildMockFigureUrl(ossKey: string): string {
  const safeLabel = ossKey.split('/').pop() ?? 'diagram';
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160" viewBox="0 0 320 160">`,
    `<rect width="320" height="160" rx="12" fill="${colors.bg}" stroke="${colors.line}" stroke-width="2"/>`,
    `<line x1="36" y1="126" x2="286" y2="126" stroke="${colors.text3}" stroke-width="1.5"/>`,
    `<line x1="64" y1="24" x2="64" y2="138" stroke="${colors.text3}" stroke-width="1.5"/>`,
    `<path d="M 64 114 L 244 38" stroke="${colors.primary}" stroke-width="3" fill="none"/>`,
    `<path d="M 64 134 L 244 58" stroke="${colors.orange}" stroke-width="2.5" stroke-dasharray="6 4" fill="none"/>`,
    `<circle cx="154" cy="76" r="4.5" fill="${colors.primary}"/>`,
    `<text x="160" y="148" text-anchor="middle" font-size="11" fill="${colors.text2}">Mock 示意图 · ${safeLabel}</text>`,
    `</svg>`,
  ].join('');
  return `data:image/svg+xml;base64,${toBase64(svg)}`;
}
