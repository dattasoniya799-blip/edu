/**
 * Stage 3 · 《53》知识点自学中心 + 同源双模课 + 题目双模讲解 mock 数据
 * 覆盖：数学 / 物理 / 化学目录、阿基米德原理 & 二次函数顶点式完整 5 页八母版剧本、
 * 审题三色拆解讲题剧本（T6 → T4 → T8）
 */
import type {
  AttemptQuestionView,
  KpLessonDto,
  KpNodeDto,
  QuestionAnswer,
  QuestionExplainerDto,
  QuestionFigure,
  StudentKpCatalogItemDto,
  StudentKpHubDto,
  UnifiedLessonScriptDto,
} from '@jingyun/contracts';
import * as D from './data';

// ---------------- 5 页双模剧本：阿基米德原理（物理 · nodeId 201） ----------------
export const ARCHIMEDES_SCRIPT: UnifiedLessonScriptDto = {
  version: 1,
  kind: 'kp_lesson',
  title: '阿基米德原理与浮力计算',
  subject: '物理',
  kpCode: 'PEP-PHY-10-2',
  kpName: '阿基米德原理',
  defaultSkin: 'academic',
  slides: [
    {
      seq: 1,
      template: 'hook_prereq',
      title: '现象引入：游泳圈与排开的水',
      subtitle: '把物体按进装满水的溢水杯，水面发生了什么？',
      boardColumnTitle: '一、探究浮力的本质',
      prereqChips: [
        { nodeId: 202, code: 'PEP-PHY-10-1', name: '浮力的产生原因与影响因素' },
      ],
      blocks: [
        {
          id: 'arch-s1-b1',
          revealAtBeat: 0,
          label: '生活直觉',
          bodyLatex: '把空矿泉水瓶往下按时，瓶身浸入水中的体积 $V_{\\text{排}}$ 越大，手感受到向上的浮力 $F_{\\text{浮}}$ 也越明显，同时溢出的水越多。',
          tone: 'primary',
        },
        {
          id: 'arch-s1-b2',
          revealAtBeat: 1,
          label: '核心猜想',
          bodyLatex: '浮力的大小是否正好等于物体排开的那部分液体所受的重力 $G_{\\text{排}}$？',
          noteLatex: '先回忆前置：浮力与液体密度 $\\rho_{\\text{液}}$ 和排开液体体积 $V_{\\text{排}}$ 有关。',
          tone: 'green',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: '同学们好！先回想把矿泉水瓶按进水里的感觉：压得越深、排出水越多，手越费力。',
          focusBlockId: 'arch-s1-b1',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'arch-bc-1',
            kind: 'heading',
            label: '核心问题',
            bodyLatex: '猜想：$F_{\\text{浮}}$ 与排开液体的重力 $G_{\\text{排}}$ 有什么定量关系？',
            circleSnippet: '$G_{\\text{排}}$',
          },
        },
        {
          seq: 2,
          narration: '带着这个猜想，我们结合前置知识里的 $\\rho_{\\text{液}}$ 和 $V_{\\text{排}}$，来看完整公式！',
          focusBlockId: 'arch-s1-b2',
          guideStyle: 'circle',
          boardCard: {
            id: 'arch-bc-2',
            kind: 'points',
            label: '前置回顾',
            bodyLatex: '影响浮力两要素：液体密度 $\\rho_{\\text{液}}$、排开液体体积 $V_{\\text{排}}$。',
          },
        },
      ],
    },
    {
      seq: 2,
      template: 'formula_anatomy',
      title: '公式解剖：阿基米德原理',
      subtitle: '浸在液体中的物体受到向上的浮力，大小等于它排开液体所受的重力',
      boardColumnTitle: '二、公式逐项拆解',
      formulaHeroLatex: 'F_{\\text{浮}} = G_{\\text{排}} = m_{\\text{排}}g = \\rho_{\\text{液}} g V_{\\text{排}}',
      blocks: [
        {
          id: 'arch-s2-b1',
          revealAtBeat: 0,
          label: '核心等式',
          bodyLatex: '$F_{\\text{浮}} = G_{\\text{排}}$：实验测出弹簧测力计示数差 $F_{\\text{浮}} = G - F_{\\text{拉}}$ 恒等于小桶接住的溢出水重 $G_{\\text{排}}$。',
          tone: 'primary',
        },
        {
          id: 'arch-s2-b2',
          revealAtBeat: 1,
          label: '密度必看液体',
          bodyLatex: '$\\rho_{\\text{液}}$ 指的是**液体的密度**（不是物体的密度 $\\rho_{\\text{物}}$），单位必须换算为 $\\text{kg/m}^3$。',
          tone: 'orange',
        },
        {
          id: 'arch-s2-b3',
          revealAtBeat: 2,
          label: '体积看排开部分',
          bodyLatex: '$V_{\\text{排}}$ 指排开液体的体积（单位 $\\text{m}^3$）：漂浮时 $V_{\\text{排}} < V_{\\text{物}}$；完全浸没时 $V_{\\text{排}} = V_{\\text{物}}$。',
          tone: 'green',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: '这是力学里最核心的等式之一：浮力等于排开液体所受的重力。',
          focusBlockId: 'arch-s2-b1',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'arch-bc-3',
            kind: 'formula',
            label: '阿基米德原理',
            bodyLatex: '$$F_{\\text{浮}} = G_{\\text{排}} = \\rho_{\\text{液}} g V_{\\text{排}}$$',
            circleSnippet: '\\rho_{\\text{液}}',
          },
        },
        {
          seq: 2,
          narration: '特别注意公式里的下标：$\\rho$ 一定是液体密度，千万别代成物体密度！',
          focusBlockId: 'arch-s2-b2',
          guideStyle: 'circle',
          boardCard: {
            id: 'arch-bc-4',
            kind: 'mistake',
            label: '下标防踩坑',
            bodyLatex: '用 $\\rho_{\\text{液}}$，不是 $\\rho_{\\text{物}}$！单位用 $\\text{kg/m}^3$ 与 $\\text{m}^3$。',
            circleSnippet: '\\rho_{\\text{液}}',
          },
        },
        {
          seq: 3,
          narration: '只有物体完全浸没时，排开液体体积才等于物体自身体积。',
          focusBlockId: 'arch-s2-b3',
          guideStyle: 'laser',
          boardCard: {
            id: 'arch-bc-5',
            kind: 'points',
            label: '体积区分',
            bodyLatex: '部分浸入：$V_{\\text{排}} < V_{\\text{物}}$；完全浸没：$V_{\\text{排}} = V_{\\text{物}}$。',
          },
        },
      ],
    },
    {
      seq: 3,
      template: 'split_live_lab',
      title: '左讲右演：溢水杯探究实验',
      subtitle: '四步称重法验证 $F_{\\text{浮}} = G_{\\text{排}}$',
      boardColumnTitle: '三、实验四步数据链',
      anim: {
        templateId: 'phys-buoyancy-archimedes',
        title: '阿基米德原理浮力实验',
        params: { fluidDensity: 1000, volumeCm3: 200 },
        stepByBeat: [0, 1, 2],
      },
      blocks: [
        {
          id: 'arch-s3-b1',
          revealAtBeat: 0,
          label: '① 测物重与空桶重',
          bodyLatex: '先测空小桶重 $G_{\\text{桶}}$，再测石块在空气中重 $G$。',
          tone: 'primary',
        },
        {
          id: 'arch-s3-b2',
          revealAtBeat: 1,
          label: '② 浸入溢水杯测拉力',
          bodyLatex: '石块浸入装满水的溢水杯中，读出示数 $F_{\\text{拉}}$，得 $F_{\\text{浮}} = G - F_{\\text{拉}}$。',
          tone: 'violet',
        },
        {
          id: 'arch-s3-b3',
          revealAtBeat: 2,
          label: '③ 测桶与溢出水总重',
          bodyLatex: '测得 $G_{\\text{总}}$，算得 $G_{\\text{排}} = G_{\\text{总}} - G_{\\text{桶}}$，对比发现 $F_{\\text{浮}} = G_{\\text{排}}$。',
          tone: 'green',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: '先看右侧实验台：第一步先分别记录空桶重力 $G_{\\text{桶}}$ 和石块重力 $G$，避免后面桶壁沾水带来误差。',
          focusBlockId: 'arch-s3-b1',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'arch-bc-6',
            kind: 'points',
            label: '实验顺序',
            bodyLatex: '1. 测 $G_{\\text{桶}}$、$G$（先测空桶减小误差）',
          },
        },
        {
          seq: 2,
          narration: '接着把石块缓缓浸入满杯水中，观察测力计示数变小，差值就是浮力。',
          focusBlockId: 'arch-s3-b2',
          guideStyle: 'laser',
          boardCard: {
            id: 'arch-bc-7',
            kind: 'formula',
            label: '称重法求浮力',
            bodyLatex: '$F_{\\text{浮}} = G - F_{\\text{拉}}$',
          },
        },
        {
          seq: 3,
          narration: '最后称出小桶和溢出水的总重，减去空桶重，刚好等于刚才算出的浮力！',
          focusBlockId: 'arch-s3-b3',
          guideStyle: 'circle',
          boardCard: {
            id: 'arch-bc-8',
            kind: 'summary',
            label: '实验结论',
            bodyLatex: '$G_{\\text{排}} = G_{\\text{总}} - G_{\\text{桶}} = F_{\\text{浮}}$，溢水杯须事先装满水！',
            circleSnippet: '事先装满水',
          },
        },
      ],
    },
    {
      seq: 4,
      template: 'misconception_duel',
      title: '正误对决：常见三大易错坑',
      subtitle: '同一道题里，为什么不能只看物体重力和深度？',
      boardColumnTitle: '四、易错辨析',
      blocks: [
        {
          id: 'arch-s4-b1',
          revealAtBeat: 0,
          label: '误区 A ✗',
          bodyLatex: '「浸没在水中的铁块越深，受到的浮力越大。」——错！完全浸没后 $V_{\\text{排}} = V_{\\text{物}}$ 不再变化，$F_{\\text{浮}}$ 与深度 $h$ 无关（压强才随深度增大）。',
          tone: 'red',
        },
        {
          id: 'arch-s4-b2',
          revealAtBeat: 1,
          label: '正解 B ✓',
          bodyLatex: '同体积的实心铁块与铝块浸没在同种液体中，尽管铁块更重，但 $V_{\\text{排}}$ 相同、$\\rho_{\\text{液}}$ 相同，故 $F_{\\text{浮}}$ **完全相等**！',
          tone: 'green',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: '第一大坑：把「液体压强」和「浮力」混在一起！浸没后深度增加，压强变大，但浮力不变。',
          focusBlockId: 'arch-s4-b1',
          guideStyle: 'circle',
          boardCard: {
            id: 'arch-bc-9',
            kind: 'mistake',
            label: '易错 1：与深度无关',
            bodyLatex: '浸没后 $V_{\\text{排}}$ 不变 $\\Rightarrow F_{\\text{浮}}$ 与深度无关！',
            circleSnippet: '与深度无关',
          },
        },
        {
          seq: 2,
          narration: '第二大坑：看清公式里没有 $m_{\\text{物}}$ 也没有 $\\rho_{\\text{物}}$，只认 $\\rho_{\\text{液}}$ 和 $V_{\\text{排}}$！',
          focusBlockId: 'arch-s4-b2',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'arch-bc-10',
            kind: 'points',
            label: '比浮力只看两项',
            bodyLatex: '比浮力大小：只比 $\\rho_{\\text{液}}$ 与 $V_{\\text{排}}$（$1\\text{ cm}^3 = 10^{-6}\\text{ m}^3$）。',
          },
        },
      ],
    },
    {
      seq: 5,
      template: 'four_quadrant_summary',
      title: '四色收束卡 & 秒测过关',
      subtitle: '把阿基米德原理浓缩成一张考场速查卡',
      boardColumnTitle: '五、考场收束卡',
      blocks: [
        {
          id: 'arch-s5-b1',
          revealAtBeat: 0,
          label: '核心公式',
          bodyLatex: '$F_{\\text{浮}} = G_{\\text{排}} = \\rho_{\\text{液}} g V_{\\text{排}}$（同样适用于气体浮力）',
          tone: 'primary',
        },
        {
          id: 'arch-s5-b2',
          revealAtBeat: 0,
          label: '单位换算',
          bodyLatex: '$1\\text{ g/cm}^3 = 10^3\\text{ kg/m}^3$；$1\\text{ dm}^3(L) = 10^{-3}\\text{ m}^3$；$1\\text{ cm}^3 = 10^{-6}\\text{ m}^3$',
          tone: 'orange',
        },
        {
          id: 'arch-s5-b3',
          revealAtBeat: 1,
          label: '常见考法',
          bodyLatex: '先用称重法 $G - F_{\\text{拉}}$ 求 $F_{\\text{浮}}$，再反推 $V_{\\text{物}} = V_{\\text{排}} = \\dfrac{F_{\\text{浮}}}{\\rho_{\\text{液}} g}$ 测密度！',
          tone: 'green',
        },
        {
          id: 'arch-s5-b4',
          revealAtBeat: 1,
          label: '避坑口诀',
          bodyLatex: '浸没不看深度，浮力不看物重，溢水必须装满！',
          tone: 'red',
        },
      ],
      checkpoint: {
        stemLatex: '将体积为 $200\\text{ cm}^3$ 的金属块完全浸没在水中（$\\rho_{\\text{水}} = 1.0 \\times 10^3\\text{ kg/m}^3$，$g = 10\\text{ N/kg}$），它受到的浮力是（  ）',
        options: [
          { label: 'A', contentLatex: '$0.2\\text{ N}$' },
          { label: 'B', contentLatex: '$2\\text{ N}$' },
          { label: 'C', contentLatex: '$20\\text{ N}$' },
          { label: 'D', contentLatex: '$2000\\text{ N}$' },
        ],
        correctLabel: 'B',
        explanationLatex: '$V_{\\text{排}} = 200\\text{ cm}^3 = 2 \\times 10^{-4}\\text{ m}^3$，故 $F_{\\text{浮}} = 1.0 \\times 10^3 \\times 10 \\times 2 \\times 10^{-4} = 2\\text{ N}$。',
      },
      beats: [
        {
          seq: 1,
          narration: '记住四象限卡片的左上与右上：公式与单位换算千万别算错数量级！',
          focusBlockId: 'arch-s5-b2',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'arch-bc-11',
            kind: 'summary',
            label: '单位换算速记',
            bodyLatex: '$200\\text{ cm}^3 = 2 \\times 10^{-4}\\text{ m}^3$',
          },
        },
        {
          seq: 2,
          narration: '现在试着做右侧的随堂秒测，检验自己是否真正掌握！',
          focusBlockId: 'arch-s5-b3',
          guideStyle: 'circle',
          boardCard: {
            id: 'arch-bc-12',
            kind: 'formula',
            label: '秒测验算',
            bodyLatex: '$F_{\\text{浮}} = 10^3 \\times 10 \\times 2\\times 10^{-4} = 2\\text{ N}$',
          },
        },
      ],
    },
  ],
};

// ---------------- 5 页双模剧本：二次函数顶点式（数学 · nodeId 105） ----------------
export const QUADRATIC_VERTEX_SCRIPT: UnifiedLessonScriptDto = {
  version: 1,
  kind: 'kp_lesson',
  title: '二次函数的图象与性质（顶点式）',
  subject: '数学',
  kpCode: 'PEP-22-1',
  kpName: '二次函数顶点式',
  defaultSkin: 'academic',
  slides: [
    {
      seq: 1,
      template: 'hook_prereq',
      title: '从一次函数平移到抛物线平移',
      subtitle: '为什么顶点式一眼就能看出最高点/最低点？',
      boardColumnTitle: '一、平移思路迁移',
      prereqChips: [
        { nodeId: 104, code: 'PEP-19-4', name: '图象的平移' },
      ],
      blocks: [
        {
          id: 'quad-s1-b1',
          revealAtBeat: 0,
          label: '知识迁移',
          bodyLatex: '在一次函数里我们学过「**上加下减，左加右减**」。抛物线 $y = ax^2$ 做同样平移，就得到了 $y = a(x-h)^2 + k$！',
          tone: 'primary',
        },
        {
          id: 'quad-s1-b2',
          revealAtBeat: 1,
          label: '核心直觉',
          bodyLatex: '当 $x = h$ 时，平方项 $(x-h)^2 = 0$ 最小，于是 $(h, k)$ 就是抛物线的**顶点**！',
          tone: 'green',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: '我们先从最熟悉的直线平移出发：把「左加右减、上加下减」直接搬到抛物线上！',
          focusBlockId: 'quad-s1-b1',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'quad-bc-1',
            kind: 'heading',
            label: '平移迁移',
            bodyLatex: '$y=ax^2 \\xrightarrow{\\text{右移 }h\\text{，上移 }k} y=a(x-h)^2+k$',
          },
        },
        {
          seq: 2,
          narration: '因为平方非负，所以当 $x=h$ 时得到最值，顶点自然就是 $(h, k)$。',
          focusBlockId: 'quad-s1-b2',
          guideStyle: 'circle',
          boardCard: {
            id: 'quad-bc-2',
            kind: 'points',
            label: '顶点由来',
            bodyLatex: '令 $x-h=0 \\Rightarrow x=h,\\ y=k$，顶点 $(h, k)$。',
            circleSnippet: '(h, k)',
          },
        },
      ],
    },
    {
      seq: 2,
      template: 'formula_anatomy',
      title: '公式解剖：顶点式三要素',
      subtitle: '看懂参数 $a$、$h$、$k$ 各自管什么',
      boardColumnTitle: '二、参数分工表',
      formulaHeroLatex: 'y = a(x - h)^2 + k \\quad (a \\neq 0)',
      blocks: [
        {
          id: 'quad-s2-b1',
          revealAtBeat: 0,
          label: '参数 a（形状与开口）',
          bodyLatex: '$a > 0$ 开口向上（有最小值 $k$）；$a < 0$ 开口向下（有最大值 $k$）；$|a|$ 越大，开口越**窄**。',
          tone: 'primary',
        },
        {
          id: 'quad-s2-b2',
          revealAtBeat: 1,
          label: '参数 h（对称轴，符号反转！）',
          bodyLatex: '对称轴是直线 **$x = h$**。注意括号内是「$-h$」，所以 $y = 2(x+3)^2 - 1$ 的 $h = -3$！',
          tone: 'red',
        },
        {
          id: 'quad-s2-b3',
          revealAtBeat: 2,
          label: '参数 k（最值高度）',
          bodyLatex: '顶点的纵坐标就是 $k$（符号不变），决定顶点在上下方向的位置。',
          tone: 'green',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: '看参数 $a$：它唯一决定抛物线的开口方向与胖瘦，平移时 $a$ 永远不变。',
          focusBlockId: 'quad-s2-b1',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'quad-bc-3',
            kind: 'formula',
            label: '顶点式三要素',
            bodyLatex: '开口看 $a$，对称轴看 $x=h$，最值看 $k$',
          },
        },
        {
          seq: 2,
          narration: '最容易错的就是括号里的符号：$x+3$ 要改写成 $x-(-3)$，所以顶点横坐标是 $-3$！',
          focusBlockId: 'quad-s2-b2',
          guideStyle: 'circle',
          boardCard: {
            id: 'quad-bc-4',
            kind: 'mistake',
            label: '符号陷阱',
            bodyLatex: '$y=2(x+3)^2-1$ 的顶点是 $(-3, -1)$，不是 $(3, -1)$！',
            circleSnippet: '(-3, -1)',
          },
        },
        {
          seq: 3,
          narration: '而常数项 $k$ 是括号外面的，正负号直接保留。',
          focusBlockId: 'quad-s2-b3',
          guideStyle: 'laser',
          boardCard: {
            id: 'quad-bc-5',
            kind: 'points',
            label: '口诀',
            bodyLatex: '「括内反号取 $h$，括外原号取 $k$」',
          },
        },
      ],
    },
    {
      seq: 3,
      template: 'derivation_chain',
      title: '逐行推导：配方法化一般式为顶点式',
      subtitle: '以 $y = 2x^2 - 8x + 5$ 为例，四步稳稳配方',
      boardColumnTitle: '三、配方法四步链',
      blocks: [
        {
          id: 'quad-s3-b1',
          revealAtBeat: 0,
          label: '第 1 步 · 提二次项系数',
          bodyLatex: '把前两项提取 $a=2$（常数项留在外面）：$$y = 2(x^2 - 4x) + 5$$',
          tone: 'primary',
        },
        {
          id: 'quad-s3-b2',
          revealAtBeat: 1,
          label: '第 2 步 · 括内配一次项一半的平方',
          bodyLatex: '$-4$ 的一半是 $-2$，平方是 $4$：括内加 $4$ 再减 $4$：$$y = 2(x^2 - 4x + 4 - 4) + 5$$',
          tone: 'violet',
        },
        {
          id: 'quad-s3-b3',
          revealAtBeat: 2,
          label: '第 3 步 · 拆括化简得顶点式',
          bodyLatex: '把 $-4$ 乘上外面的 $2$ 移出括号：$$y = 2(x - 2)^2 - 8 + 5 = 2(x - 2)^2 - 3$$ 顶点为 $(2, -3)$！',
          tone: 'green',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: '遇到一般式别慌，第一步只给前两项提 $a$，千万别把常数项也除歪了。',
          focusBlockId: 'quad-s3-b1',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'quad-bc-6',
            kind: 'formula',
            label: 'Step 1：提系数',
            bodyLatex: '$y = 2(x^2 - 4x) + 5$',
          },
        },
        {
          seq: 2,
          narration: '第二步括号内「加半方再减半方」，保持恒等变形。',
          focusBlockId: 'quad-s3-b2',
          guideStyle: 'laser',
          boardCard: {
            id: 'quad-bc-7',
            kind: 'formula',
            label: 'Step 2：配半方',
            bodyLatex: '$y = 2[(x-2)^2 - 4] + 5$',
          },
        },
        {
          seq: 3,
          narration: '最后一步最关键：$-4$ 出括号一定要乘以系数 $2$ 变成 $-8$！',
          focusBlockId: 'quad-s3-b3',
          guideStyle: 'circle',
          boardCard: {
            id: 'quad-bc-8',
            kind: 'summary',
            label: 'Step 3：出括乘 a',
            bodyLatex: '$y = 2(x-2)^2 - 3$，顶点 $(2, -3)$。',
            circleSnippet: '- 3',
          },
        },
      ],
    },
    {
      seq: 4,
      template: 'active_checkpoint',
      title: '随堂预测秒测：先想再点',
      subtitle: '检验顶点识别与平移口诀是否真过关',
      boardColumnTitle: '四、随堂过关练',
      blocks: [
        {
          id: 'quad-s4-b1',
          revealAtBeat: 0,
          label: '审题提示',
          bodyLatex: '先确定原抛物线顶点坐标，再按「左加右减、上加下减」写出新顶点，最后代回顶点式！',
          tone: 'primary',
        },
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
        explanationLatex: '原顶点 $(1, 3)$ 左移 $2$、下移 $4$ 得新顶点 $(-1, -1)$，或直接用口诀 $y = -2(x-1+2)^2 + 3 - 4 = -2(x+1)^2 - 1$。',
      },
      beats: [
        {
          seq: 1,
          narration: '试试用「盯住顶点平移」的方法，3 秒算出新抛物线的解析式！',
          focusBlockId: 'quad-s4-b1',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'quad-bc-9',
            kind: 'points',
            label: '盯顶点法',
            bodyLatex: '原顶点 $(1, 3) \\xrightarrow{\\text{左2下4}} (-1, -1)$',
          },
        },
        {
          seq: 2,
          narration: '顶点 $(-1, -1)$ 代回 $y = -2(x-h)^2+k$，即得 $y = -2(x+1)^2 - 1$，选 A！',
          focusBlockId: 'quad-s4-b1',
          guideStyle: 'circle',
          boardCard: {
            id: 'quad-bc-10',
            kind: 'formula',
            label: '秒测解析',
            bodyLatex: '$y = -2(x+1)^2 - 1$',
          },
        },
      ],
    },
    {
      seq: 5,
      template: 'four_quadrant_summary',
      title: '四色收束卡：二次函数顶点式',
      subtitle: '考前 30 秒扫一遍这四个核心模块',
      boardColumnTitle: '五、收束总结',
      blocks: [
        {
          id: 'quad-s5-b1',
          revealAtBeat: 0,
          label: '标准形式',
          bodyLatex: '$y = a(x-h)^2 + k$，顶点 $(h, k)$，对称轴 $x = h$',
          tone: 'primary',
        },
        {
          id: 'quad-s5-b2',
          revealAtBeat: 0,
          label: '增减性分界',
          bodyLatex: '以对称轴 $x = h$ 为界：$a>0$ 时左减右增；$a<0$ 时左增右减',
          tone: 'green',
        },
        {
          id: 'quad-s5-b3',
          revealAtBeat: 1,
          label: '配方法口诀',
          bodyLatex: '前两项提 $a$，括内加减半方，负半方出括乘 $a$',
          tone: 'orange',
        },
        {
          id: 'quad-s5-b4',
          revealAtBeat: 1,
          label: '高频陷阱',
          bodyLatex: '顶点横坐标 $h$ 符号与括号内相反；求最值必须先看自变量范围是否包含对称轴！',
          tone: 'red',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: '增减性一定先看对称轴 $x=h$ 和开口方向 $a$ 的正负。',
          focusBlockId: 'quad-s5-b2',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'quad-bc-11',
            kind: 'summary',
            label: '增减性',
            bodyLatex: '$a>0$：左降右升；$a<0$：左升右降（分界线 $x=h$）',
          },
        },
        {
          seq: 2,
          narration: '最后记住：带区间求最值，一定要先判断对称轴 $x=h$ 落不落在区间里！',
          focusBlockId: 'quad-s5-b4',
          guideStyle: 'circle',
          boardCard: {
            id: 'quad-bc-12',
            kind: 'mistake',
            label: '区间最值提醒',
            bodyLatex: '先判 $h \\in [m, n]$ 否，再比顶点与端点！',
            circleSnippet: 'h \\in [m, n]',
          },
        },
      ],
    },
  ],
};

// ---------------- 5 页双模剧本：一次函数的图象与平移（数学 · nodeId 102，兼作课堂第 4 讲双模课件） ----------------
export const LINEAR_IMAGE_SCRIPT: UnifiedLessonScriptDto = {
  version: 1,
  kind: 'kp_lesson',
  title: '一次函数的图象与平移规律',
  subject: '数学',
  kpCode: 'PEP-19-2',
  kpName: '一次函数的图象',
  defaultSkin: 'academic',
  slides: [
    {
      seq: 1,
      template: 'hook_prereq',
      title: '什么是直线的平移？',
      subtitle: '把直线 $y=2x+1$ 沿 $y$ 轴方向整体「滑动」',
      boardColumnTitle: '一、直线平移直观',
      prereqChips: [{ nodeId: 104, code: 'PEP-19-4', name: '图象的平移' }],
      blocks: [
        {
          id: 'lin-s1-b1',
          revealAtBeat: 0,
          label: '几何现象',
          bodyLatex: '直线沿 $y$ 轴整体向上或向下平移时，所有点的移动距离相等，直线的倾斜程度（斜率 $k$）完全不变。',
          tone: 'primary',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: '看课件里的直线整体向下滑动：它只是位置变低了，倾斜程度变了吗？',
          focusBlockId: 'lin-s1-b1',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'lin-bc-1',
            kind: 'heading',
            label: '几何特征',
            bodyLatex: '平移不改变倾斜程度 $\\Rightarrow k$ 不变！',
            circleSnippet: 'k 不变',
          },
        },
      ],
    },
    {
      seq: 2,
      template: 'formula_anatomy',
      title: '公式解剖：$y = kx + b$ 的平移口诀',
      subtitle: '上下平移只改 $b$，左右平移改 $x$',
      boardColumnTitle: '二、平移参数变化',
      formulaHeroLatex: 'y = kx + b \\xrightarrow{\\text{上下 }m} y = kx + (b \\pm m)',
      blocks: [
        {
          id: 'lin-s2-b1',
          revealAtBeat: 0,
          label: '上加下减（改 b）',
          bodyLatex: '将 $y=2x+1$ 向下平移 $3$ 个单位，$k=2$ 不变，$b$ 从 $+1$ 减 $3$ 变成 $-2$，得 $y=2x-2$。',
          tone: 'green',
        },
        {
          id: 'lin-s2-b2',
          revealAtBeat: 1,
          label: '左加右减（改 x）',
          bodyLatex: '向右平移 $2$ 个单位时，把 $x$ 整体替换为 $(x-2)$：$y=2(x-2)+1=2x-3$。',
          tone: 'orange',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: '向下平移 $3$ 个单位，$k$ 保持 $2$ 不变，只需要把 $b$ 减去 $3$。',
          focusBlockId: 'lin-s2-b1',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'lin-bc-2',
            kind: 'formula',
            label: '上加下减',
            bodyLatex: '$y=2x+1 \\xrightarrow{\\text{下移 }3} y=2x+1-3=2x-2$',
          },
        },
        {
          seq: 2,
          narration: '如果是左右平移，要记住括号包住 $x$：「左加右减」是对自变量 $x$ 而言！',
          focusBlockId: 'lin-s2-b2',
          guideStyle: 'circle',
          boardCard: {
            id: 'lin-bc-3',
            kind: 'points',
            label: '左加右减',
            bodyLatex: '右移 $2$：$x \\to (x-2)$，注意加括号再乘 $k$！',
            circleSnippet: '(x-2)',
          },
        },
      ],
    },
    {
      seq: 3,
      template: 'derivation_chain',
      title: '逆向还原：由平移后直线反求原直线',
      subtitle: '方向一定要反过来想！',
      boardColumnTitle: '三、逆向还原步骤',
      blocks: [
        {
          id: 'lin-s3-b1',
          revealAtBeat: 0,
          label: '第 1 步 · 先求平移后直线',
          bodyLatex: '设平移后直线为 $y = kx + b\'$，把已知两点坐标代入，联立方程组求得 $k$ 和 $b\'$。',
          tone: 'primary',
        },
        {
          id: 'lin-s3-b2',
          revealAtBeat: 1,
          label: '第 2 步 · 逆推原截距',
          bodyLatex: '若原直线「向下平移 $d$」得到新直线，则原直线在上方，还原时要**向上加回 $d$**：$b = b\' + d$。',
          tone: 'red',
        },
      ],
      beats: [
        {
          seq: 1,
          narration: '很多大题考「逆向还原」：先用待定系数法求出平移后的直线。',
          focusBlockId: 'lin-s3-b1',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'lin-bc-4',
            kind: 'points',
            label: '先正求',
            bodyLatex: '两点 $\\Rightarrow$ 设 $y=kx+b\'$ 解出新解析式',
          },
        },
        {
          seq: 2,
          narration: '还原时千万别再减一次！向下移才到新直线，说明原直线比它高，要加回去！',
          focusBlockId: 'lin-s3-b2',
          guideStyle: 'circle',
          boardCard: {
            id: 'lin-bc-5',
            kind: 'mistake',
            label: '逆推加回',
            bodyLatex: '原直线 $\\xrightarrow{\\text{下移 }d}$ 新直线 $\\Rightarrow b = b\' + d$',
            circleSnippet: '+ d',
          },
        },
      ],
    },
    {
      seq: 4,
      template: 'active_checkpoint',
      title: '随堂秒测：检验一下再进随堂练',
      subtitle: '答对即可胸有成竹进练习',
      boardColumnTitle: '四、随堂小测',
      blocks: [
        {
          id: 'lin-s4-b1',
          revealAtBeat: 0,
          label: '快问快答',
          bodyLatex: '判断平移变化时，先问自己：两条互相平行的直线，它们的斜率 $k$ 有什么关系？',
          tone: 'primary',
        },
      ],
      checkpoint: {
        stemLatex: '直线 $y = 2x + 1$ 向下平移后，$k$ 和 $b$ 谁会变？',
        options: [
          { label: 'A', contentLatex: '只有 $b$ 变' },
          { label: 'B', contentLatex: '只有 $k$ 变' },
          { label: 'C', contentLatex: '都会变' },
        ],
        correctLabel: 'A',
        explanationLatex: '平移不改变直线倾斜程度（$k$ 不变），只改变与 $y$ 轴交点纵坐标 $b$。',
      },
      beats: [
        {
          seq: 1,
          narration: '做一下右侧的小测题，确认自己掌握了 $k$ 与 $b$ 的分工！',
          focusBlockId: 'lin-s4-b1',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'lin-bc-6',
            kind: 'summary',
            label: '核心口诀',
            bodyLatex: '平行 $k$ 等，上下移改 $b$。',
          },
        },
      ],
    },
    {
      seq: 5,
      template: 'four_quadrant_summary',
      title: '四色收束卡：一次函数平移',
      subtitle: '进入随堂练前的四句总结',
      boardColumnTitle: '五、收束总结',
      blocks: [
        { id: 'lin-s5-b1', revealAtBeat: 0, label: '不变量', bodyLatex: '平移只改位置不改倾斜，$k$ 保持不变', tone: 'primary' },
        { id: 'lin-s5-b2', revealAtBeat: 0, label: '上下平移', bodyLatex: '上加下减：直接加减在常数项 $b$ 上', tone: 'green' },
        { id: 'lin-s5-b3', revealAtBeat: 1, label: '左右平移', bodyLatex: '左加右减：括号包住 $x$ 再乘 $k$', tone: 'orange' },
        { id: 'lin-s5-b4', revealAtBeat: 1, label: '逆向还原', bodyLatex: '由结果反推原直线，平移方向取反', tone: 'red' },
      ],
      beats: [
        {
          seq: 1,
          narration: '记住这四张卡片，随堂练的 5 道题就能又快又准拿下！',
          focusBlockId: 'lin-s5-b4',
          guideStyle: 'accent_bar',
          boardCard: {
            id: 'lin-bc-7',
            kind: 'summary',
            label: '准备随堂练',
            bodyLatex: '上加下减改 $b$，左加右减改 $x$，逆推方向取反。',
          },
        },
      ],
    },
  ],
};

// ---------------- 目录与《53》Hub 数据 ----------------
export const kpCatalogItems: StudentKpCatalogItemDto[] = [
  {
    nodeId: 102, code: 'PEP-19-2', name: '一次函数的图象', subject: '数学',
    grade: '初二', chapter: '第十九章 一次函数', section: '19.2', category: '核心概念',
    stars: 4, hasPublishedLesson: true, mastery: 72,
  },
  {
    nodeId: 104, code: 'PEP-19-4', name: '图象的平移', subject: '数学',
    grade: '初二', chapter: '第十九章 一次函数', section: '19.4', category: '常考规律',
    stars: 5, hasPublishedLesson: true, mastery: 48,
  },
  {
    nodeId: 105, code: 'PEP-22-1', name: '二次函数顶点式', subject: '数学',
    grade: '初三', chapter: '第二十二章 二次函数', section: '22.1', category: '重难点',
    stars: 5, hasPublishedLesson: true, mastery: 65,
  },
  {
    nodeId: 201, code: 'PEP-PHY-10-2', name: '阿基米德原理', subject: '物理',
    grade: '初二', chapter: '第十章 浮力', section: '10.2', category: '核心实验定律',
    stars: 5, hasPublishedLesson: true, mastery: 58,
  },
  {
    nodeId: 202, code: 'PEP-PHY-10-1', name: '浮力的产生原因与影响因素', subject: '物理',
    grade: '初二', chapter: '第十章 浮力', section: '10.1', category: '基础概念',
    stars: 4, hasPublishedLesson: false, mastery: 82,
  },
  {
    nodeId: 301, code: 'PEP-CHEM-2-3', name: '实验室制取氧气', subject: '化学',
    grade: '初三', chapter: '第二单元 我们周围的空气', section: '课题3', category: '必考实验',
    stars: 4, hasPublishedLesson: false, mastery: 76,
  },
];

const lessonsByNodeId = new Map<number, KpLessonDto>([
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
    title: LINEAR_IMAGE_SCRIPT.title, defaultSkin: 'paper', script: { ...LINEAR_IMAGE_SCRIPT, kpCode: 'PEP-19-4', kpName: '图象的平移' },
    publishedAt: '2026-11-20T08:00:00.000Z', updatedAt: '2026-11-20T08:00:00.000Z',
  }],
]);

const hubNodes: Record<number, KpNodeDto> = {
  201: {
    id: 201, graphId: 1, code: 'PEP-PHY-10-2', name: '阿基米德原理', parentCode: 'PEP-PHY-10', level: 3,
    category: '核心实验定律', grade: '初二', chapter: '第十章 浮力', section: '10.2', difficulty: 3, examWeight: 0.95,
    summary: '浸在液体中的物体受到向上的浮力，浮力的大小等于它排开的液体所受的重力。',
    content: '1. **内容**：浸在液体中的物体受到向上的浮力，浮力的大小等于它排开的液体所受的重力。\n2. **公式**：$$F_{\\text{浮}} = G_{\\text{排}} = \\rho_{\\text{液}} g V_{\\text{排}}$$\n3. **适用范围**：不仅适用于液体，也适用于气体。',
    meta: {
      stars: 5, freq: '中考高频 · 近5年考42次', tags: ['实验探究', '公式计算'],
      aiIntuition: '把浮力想象成「被物体挤走的那份液体在喊：把我的位置还给我，于是往上托住物体」——挤走多少重量的液体，托力就恰好有多大！',
      imageSummary: '溢水杯实验四步图：①测空桶重 $G_{\\text{桶}}$ → ②测物重 $G$ → ③浸没读示数 $F_{\\text{拉}}$ 并接水 → ④测桶水总重 $G_{\\text{总}}$，对比 $G - F_{\\text{拉}}$ 与 $G_{\\text{总}} - G_{\\text{桶}}$。',
      quickCheck: {
        q: '同一实心铜球分别浸没在清水和浓盐水中，在哪种液体里受到的浮力更大？',
        a: '浓盐水。因为 $V_{\\text{排}} = V_{\\text{球}}$ 相同，浓盐水密度 $\\rho_{\\text{液}}$ 更大，由 $F_{\\text{浮}} = \\rho_{\\text{液}} g V_{\\text{排}}$ 可知浮力更大。',
      },
      sides: [
        { no: 1, kind: '易错提醒', title: '切勿把物体密度当液体密度', body: '公式 $F_{\\text{浮}} = \\rho_{\\text{液}} g V_{\\text{排}}$ 中的 $\\rho_{\\text{液}}$ 始终指液体密度，浮力与物体自身密度、重力均无直接关系。' },
        { no: 2, kind: '实验细节', title: '溢水杯没装满会怎样？', body: '若溢水杯事先未装满水，物体浸入后先填补未满空隙，测得的 $G_{\\text{排}}$ 会偏小，导致 $G_{\\text{排}} < F_{\\text{浮}}$。' },
      ],
      bookPages: [88, 89],
    },
  },
  202: {
    id: 202, graphId: 1, code: 'PEP-PHY-10-1', name: '浮力的产生原因与影响因素', parentCode: 'PEP-PHY-10', level: 3,
    category: '基础概念', grade: '初二', chapter: '第十章 浮力', section: '10.1', difficulty: 2, examWeight: 0.8,
    summary: '液体对物体上下表面的压力差是浮力产生的根本原因：$F_{\\text{浮}} = F_{\\text{向上}} - F_{\\text{向下}}$。',
    content: '1. **产生原因**：浸在液体中的物体受到液体对它向上和向下的压力差。\n2. **方向**：总是竖直向上。\n3. **控制变量法**：浮力大小只与 $\\rho_{\\text{液}}$ 和 $V_{\\text{排}}$ 有关，与浸没深度无关。',
    meta: {
      stars: 4, freq: '中考常考', tags: ['压力差法', '控制变量'],
      aiIntuition: '水越深压强越大，所以物体下表面挨的「向上推力」一定比上表面挨的「向下压力」大，多出来的合力就是浮力！',
      imageSummary: '长方体上下表面受力箭头图：下表面箭头长（$F_{\\text{向上}}$），上表面箭头短（$F_{\\text{向下}}$），桥墩底部无水则不受浮力。',
      quickCheck: {
        q: '打入河底淤泥里的桥墩受到河水的浮力吗？',
        a: '不受浮力。桥墩下表面没有与水接触，$F_{\\text{向上}} = 0$，没有向上的压力差。',
      },
      sides: [
        { no: 1, kind: '易错提醒', title: '方向永远是竖直向上', body: '即使容器倾斜放置，物体所受浮力方向仍是竖直向上，而不是垂直于容器底面。' },
      ],
      bookPages: [86, 87],
    },
  },
  105: {
    id: 105, graphId: 1, code: 'PEP-22-1', name: '二次函数顶点式', parentCode: 'PEP-22', level: 3,
    category: '重难点', grade: '初三', chapter: '第二十二章 二次函数', section: '22.1', difficulty: 3, examWeight: 0.96,
    summary: '顶点式 $y = a(x-h)^2 + k\\ (a\\neq 0)$ 直接给出顶点 $(h,k)$ 与对称轴 $x=h$。',
    content: '1. **结构**：$y = a(x-h)^2 + k\\ (a \\neq 0)$，顶点 $(h, k)$，对称轴 $x = h$。\n2. **平移**：从 $y = ax^2$ 出发，「左加右减（改 $x$），上加下减（改 $k$）」。\n3. **配方法**：$y = ax^2+bx+c = a\\left(x+\\dfrac{b}{2a}\\right)^2 + \\dfrac{4ac-b^2}{4a}$。',
    meta: {
      stars: 5, freq: '中考必考 · 压轴核心', tags: ['配方法', '数形结合', '最值'],
      aiIntuition: '顶点式就像把抛物线的「山顶或谷底坐标 $(h, k)$」直接贴在解析式脑门上，不用算就能直接看出来！',
      imageSummary: '抛物线平移坐标系图：以顶点 $(h,k)$ 为核心锚点，开口向上时 $k$ 为最小值，开口向下时 $k$ 为最大值。',
      quickCheck: {
        q: '抛物线 $y = -3(x+2)^2 + 5$ 的顶点坐标和最大值分别是多少？',
        a: '顶点坐标为 $(-2, 5)$；因为 $a = -3 < 0$ 开口向下，最大值为 $5$。',
      },
      sides: [
        { no: 1, kind: '易错提醒', title: '括号内符号要取反', body: '$y = a(x+2)^2 + 5 = a[x-(-2)]^2 + 5$，因此 $h = -2$，对称轴是 $x = -2$ 而非 $x = 2$。' },
        { no: 2, kind: '方法锦囊', title: '待定系数法选式技巧', body: '已知顶点坐标或对称轴、最值时，优先设顶点式 $y = a(x-h)^2 + k$，只需再代 1 个点即可求出 $a$。' },
      ],
      bookPages: [34, 35],
    },
  },
  102: {
    id: 102, graphId: 1, code: 'PEP-19-2', name: '一次函数的图象', parentCode: 'PEP-19', level: 3,
    category: '核心概念', grade: '初二', chapter: '第十九章 一次函数', section: '19.2', difficulty: 2, examWeight: 0.85,
    summary: '一次函数 $y=kx+b\\ (k\\neq 0)$ 的图象是一条直线，可由两点确定。',
    content: '1. **画法**：两点法——常取与坐标轴交点 $(0, b)$ 与 $(-\\frac{b}{k}, 0)$。\n2. **$k$ 的意义**：决定直线倾斜方向与增减性。\n3. **$b$ 的意义**：决定直线与 $y$ 轴交点 $(0, b)$ 的位置。',
    meta: {
      stars: 4, freq: '基础高频', tags: ['两点法', '象限分布'],
      aiIntuition: '$k$ 决定直线是「上坡」还是「下坡」，$b$ 决定直线在 $y$ 轴上的「起跑高度」。',
      imageSummary: '四象限组合示意：$k>0, b>0$ 过一二三象限；$k<0, b>0$ 过一二四象限。',
      quickCheck: {
        q: '直线 $y = -2x + 4$ 与 $y$ 轴的交点坐标是什么？',
        a: '令 $x = 0$ 得 $y = 4$，故交点为 $(0, 4)$。',
      },
      sides: [
        { no: 1, kind: '易错提醒', title: '交点坐标要写有序数对', body: '问「与 $y$ 轴交点坐标」必须写 $(0, b)$，不能只写一个数字 $b$。' },
      ],
      bookPages: [91],
    },
  },
  104: {
    id: 104, graphId: 1, code: 'PEP-19-4', name: '图象的平移', parentCode: 'PEP-19', level: 3,
    category: '常考规律', grade: '初二', chapter: '第十九章 一次函数', section: '19.4', difficulty: 2, examWeight: 0.88,
    summary: '直线上下平移「上加下减」改 $b$，左右平移「左加右减」改 $x$，斜率 $k$ 不变。',
    content: '1. **上下平移**：$y = kx + b$ 向上移 $m$ 个单位得 $y = kx + b + m$。\n2. **左右平移**：向右移 $n$ 个单位得 $y = k(x - n) + b$。',
    meta: {
      stars: 5, freq: '中考常考', tags: ['平移口诀', '逆向还原'],
      aiIntuition: '上下推只动高度 $b$，左右推要把 $x$ 整个装进括号再加减，倾斜度 $k$ 从始至终不动！',
      imageSummary: '平行线族图：平移前后直线互相平行，斜率 $k$ 相等。',
      quickCheck: {
        q: '将直线 $y = 3x - 2$ 向上平移 $5$ 个单位后的解析式是？',
        a: '$y = 3x - 2 + 5 = 3x + 3$。',
      },
      sides: [
        { no: 1, kind: '易错提醒', title: '左右平移别漏括号', body: '向右平移 2 个单位是 $y = k(x-2)+b$，不是 $kx-2+b$！' },
      ],
      bookPages: [93],
    },
  },
  301: {
    id: 301, graphId: 1, code: 'PEP-CHEM-2-3', name: '实验室制取氧气', parentCode: 'PEP-CHEM-2', level: 3,
    category: '必考实验', grade: '初三', chapter: '第二单元 我们周围的空气', section: '课题3', difficulty: 2, examWeight: 0.92,
    summary: '掌握高锰酸钾、氯酸钾与过氧化氢制取氧气的原理、装置、收集与验满方法。',
    content: '1. **高锰酸钾制氧**：$2\\text{KMnO}_4 \\xrightarrow{\\Delta} \\text{K}_2\\text{MnO}_4 + \\text{MnO}_2 + \\text{O}_2\\uparrow$\n2. **过氧化氢制氧**：$2\\text{H}_2\\text{O}_2 \\xrightarrow{\\text{MnO}_2} 2\\text{H}_2\\text{O} + \\text{O}_2\\uparrow$',
    meta: {
      stars: 4, freq: '中考实验必考', tags: ['气体制备', '实验操作'],
      aiIntuition: '制取氧气分「加热固体」和「常温固液」两套锅灶，记住「茶庄定点收利息」七步操作顺序就不会忘！',
      imageSummary: '发生装置（试管口略向下倾斜 + 棉花）与收集装置（排水法 / 向上排空气法）对比图。',
      quickCheck: {
        q: '用高锰酸钾制取氧气实验结束时，为什么要先移出导管再熄灭酒精灯？',
        a: '防止水槽中的水倒吸进入热的试管，使试管因骤冷而炸裂。',
      },
      sides: [
        { no: 1, kind: '操作红线', title: '试管口放一团棉花', body: '只有高锰酸钾制氧需要在试管口放棉花，防止加热时高锰酸钾粉末随气流进入导管。' },
      ],
      bookPages: [37, 38],
    },
  },
};

export interface MockRawKpExample {
  seq: number;
  questionId: number;
  score: number;
  type: AttemptQuestionView['type'];
  stemLatex: string;
  allFigures: QuestionFigure[];
  options: { label: string; contentLatex: string }[];
  expectedAnswer: QuestionAnswer;
  analysisBriefLatex?: string;
  analysisLatex: string | null;
  analysisDetailLatex?: string;
}

const RAW_EXAMPLES_MAP: Record<number, MockRawKpExample[]> = {
  201: [
    {
      seq: 1,
      questionId: 901,
      score: 5,
      type: 'single',
      stemLatex: '【《53》典例】将重 $6\\text{ N}$ 的物体浸没在装满水的溢水杯中，溢出水重 $4\\text{ N}$，则物体受到的浮力为（  ）',
      allFigures: [
        { ossKey: 'demo/figures/kp201-ex1-analysis.png', position: 1, anchor: { target: 'analysis' } },
      ],
      options: [
        { label: 'A', contentLatex: '$2\\text{ N}$' },
        { label: 'B', contentLatex: '$4\\text{ N}$' },
        { label: 'C', contentLatex: '$6\\text{ N}$' },
        { label: 'D', contentLatex: '$10\\text{ N}$' },
      ],
      expectedAnswer: { choice: 'B' },
      analysisBriefLatex: '由阿基米德原理 $F_{\\text{浮}} = G_{\\text{排}}$ 直接得 $4\\text{ N}$。',
      analysisLatex: '物体浸没在装满水的溢水杯中，溢出水的重力即排开水的重力 $G_{\\text{排}} = 4\\text{ N}$，由阿基米德原理 $F_{\\text{浮}} = G_{\\text{排}} = 4\\text{ N}$。',
    },
    {
      seq: 2,
      questionId: 903,
      score: 5,
      type: 'blank',
      stemLatex: '【《53》变式填空】体积为 $2 \\times 10^{-4}\\text{ m}^3$ 的实心铁块完全浸没在水中（$g=10\\text{ N/kg}$），受到的浮力为 ________ $\\text{N}$。',
      allFigures: [],
      options: [],
      expectedAnswer: { texts: ['2'] },
      analysisBriefLatex: '直接代入 $F_{\\text{浮}} = \\rho_{\\text{水}} g V_{\\text{排}}$。',
      analysisLatex: '完全浸没时 $V_{\\text{排}} = 2 \\times 10^{-4}\\text{ m}^3$，故 $F_{\\text{浮}} = 1.0 \\times 10^3 \\times 10 \\times 2 \\times 10^{-4} = 2\\text{ N}$。',
    },
  ],
  105: [
    {
      seq: 1,
      questionId: 902,
      score: 5,
      type: 'single',
      stemLatex: '【《53》典例】抛物线 $y = 2(x - 3)^2 + 1$ 的顶点坐标是（  ）',
      allFigures: [],
      options: [
        { label: 'A', contentLatex: '$(-3, 1)$' },
        { label: 'B', contentLatex: '$(3, 1)$' },
        { label: 'C', contentLatex: '$(3, -1)$' },
        { label: 'D', contentLatex: '$(-3, -1)$' },
      ],
      expectedAnswer: { choice: 'B' },
      analysisBriefLatex: '对照 $y=a(x-h)^2+k$，得 $h=3, k=1$。',
      analysisLatex: '由顶点式 $y=a(x-h)^2+k$ 的顶点坐标为 $(h,k)$，可知 $y=2(x-3)^2+1$ 的顶点为 $(3, 1)$。',
    },
  ],
  102: [
    {
      seq: 1,
      questionId: 13,
      score: 5,
      type: 'single',
      stemLatex: D.questions[12].stemLatex,
      allFigures: D.questions[12].figures,
      options: D.questions[12].options.map((o) => ({ label: o.label, contentLatex: o.contentLatex })),
      expectedAnswer: D.questions[12].answer!,
      analysisBriefLatex: D.questions[12].analysisBriefLatex ?? undefined,
      analysisLatex: D.questions[12].analysisLatex,
      analysisDetailLatex: D.questions[12].analysisDetailLatex ?? undefined,
    },
  ],
  104: [
    {
      seq: 1,
      questionId: 13,
      score: 5,
      type: 'single',
      stemLatex: D.questions[12].stemLatex,
      allFigures: D.questions[12].figures,
      options: D.questions[12].options.map((o) => ({ label: o.label, contentLatex: o.contentLatex })),
      expectedAnswer: D.questions[12].answer!,
      analysisBriefLatex: D.questions[12].analysisBriefLatex ?? undefined,
      analysisLatex: D.questions[12].analysisLatex,
      analysisDetailLatex: D.questions[12].analysisDetailLatex ?? undefined,
    },
  ],
  301: [
    {
      seq: 1,
      questionId: 904,
      score: 6,
      type: 'solution',
      stemLatex: '【《53》实验简答】用高锰酸钾制取氧气并用排水法收集氧气结束时，正确的收尾操作顺序是什么？请说明原因。',
      allFigures: [],
      options: [],
      expectedAnswer: {
        referenceLatex: '先将导管移出水面，再熄灭酒精灯；防止水槽中的冷水倒吸进入热试管引起试管炸裂。',
      },
      analysisBriefLatex: '口诀「先移导管后熄灯」，防倒吸炸裂。',
      analysisLatex: '若先熄灭酒精灯，试管内温度骤降、气压减小，水槽中的水会在大气压作用下倒吸入热试管，造成试管炸裂。',
    },
  ],
};

export function getRawKpExampleMock(nodeId: number, questionId: number): MockRawKpExample | null {
  const list = RAW_EXAMPLES_MAP[nodeId] ?? [];
  return list.find((ex) => ex.questionId === questionId) ?? null;
}

export function buildKpCatalogMock(query: {
  subject?: string;
  grade?: string;
  chapter?: string;
  keyword?: string;
  limit?: number;
}) {
  const subject = query.subject?.trim() ?? '';
  const grade = query.grade?.trim() ?? '';
  const chapter = query.chapter?.trim() ?? '';
  const keyword = query.keyword?.trim().toLowerCase() ?? '';
  const maxLimit = query.limit != null && query.limit > 0 ? Math.min(500, query.limit) : 200;

  const subjects = [...new Set(kpCatalogItems.map((it) => it.subject))];
  const subjectItems = subject
    ? kpCatalogItems.filter((it) => it.subject === subject)
    : kpCatalogItems;

  const chapterMap = new Map<string, { grade: string | null; chapter: string; count: number }>();
  for (const it of subjectItems) {
    const g = it.grade ?? null;
    const ch = it.chapter?.trim() || '核心专题';
    const key = `${g ?? ''}||${ch}`;
    const prev = chapterMap.get(key);
    if (prev) prev.count += 1;
    else chapterMap.set(key, { grade: g, chapter: ch, count: 1 });
  }
  const chapters = [...chapterMap.values()];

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
    chapters,
    items: matched.slice(0, maxLimit),
  };
}

export function getKpHubMock(
  nodeId: number,
  role: 'student' | 'teacher' | 'admin' = 'student',
): StudentKpHubDto | null {
  const node = hubNodes[nodeId];
  if (!node) return null;
  const item = kpCatalogItems.find((x) => x.nodeId === nodeId);
  const lesson = lessonsByNodeId.get(nodeId) ?? null;

  const prereqsMap: Record<number, StudentKpHubDto['prereqs']> = {
    201: [{ nodeId: 202, code: 'PEP-PHY-10-1', name: '浮力的产生原因与影响因素', subject: '物理', crossSubject: false, mastery: 82 }],
    105: [
      { nodeId: 104, code: 'PEP-19-4', name: '图象的平移', subject: '数学', crossSubject: false, mastery: 48 },
      { nodeId: 102, code: 'PEP-19-2', name: '一次函数的图象', subject: '数学', crossSubject: false, mastery: 72 },
    ],
    104: [{ nodeId: 102, code: 'PEP-19-2', name: '一次函数的图象', subject: '数学', crossSubject: false, mastery: 72 }],
    102: [],
    202: [],
    301: [],
  };

  const nextMap: Record<number, StudentKpHubDto['nextNodes']> = {
    202: [{ nodeId: 201, code: 'PEP-PHY-10-2', name: '阿基米德原理', subject: '物理' }],
    102: [{ nodeId: 104, code: 'PEP-19-4', name: '图象的平移', subject: '数学' }],
    104: [{ nodeId: 105, code: 'PEP-22-1', name: '二次函数顶点式', subject: '数学' }],
    201: [],
    105: [],
    301: [],
  };

  const rawExamples = RAW_EXAMPLES_MAP[nodeId] ?? [];
  const hideSolutions = role === 'student';
  const examples: StudentKpHubDto['examples'] = rawExamples.map((ex) => ({
    seq: ex.seq,
    questionId: ex.questionId,
    score: ex.score,
    type: ex.type,
    stemLatex: ex.stemLatex,
    figures: hideSolutions
      ? ex.allFigures.filter(
          (f) =>
            f.anchor?.target !== 'analysis'
            && f.anchor?.target !== 'reference'
            && f.anchor?.target !== 'rubric',
        )
      : ex.allFigures,
    options: ex.options,
    correctAnswer: hideSolutions ? null : ex.expectedAnswer,
    analysisLatex: hideSolutions ? null : ex.analysisLatex,
    analysisBriefLatex: hideSolutions ? undefined : ex.analysisBriefLatex,
    analysisDetailLatex: hideSolutions ? undefined : ex.analysisDetailLatex,
  }));

  return {
    node,
    lesson,
    prereqs: prereqsMap[nodeId] ?? [],
    nextNodes: nextMap[nodeId] ?? [],
    examples,
    mastery: item?.mastery ?? null,
  };
}

// ---------------- 题目双模讲解剧本（T6 审题三色拆解 → T4 逐行推导 → T8 四色收束） ----------------
function buildQuestionExplainer(questionId: number): QuestionExplainerDto | null {
  // qid 10、17 故意未发布双模讲解，用于验证「老师暂未发布本题双模动态讲解」降级态
  if (questionId === 10 || questionId === 17) return null;

  const q = D.questions.find((x) => x.id === questionId);
  if (!q) return null;

  const script: UnifiedLessonScriptDto = {
    version: 1,
    kind: 'question_explainer',
    title: `第 ${q.id} 题 · 双模审题与推导讲解`,
    subject: q.subject,
    kpCode: q.tags[0]?.code ?? null,
    kpName: q.tags[0]?.name ?? null,
    questionId: q.id,
    defaultSkin: 'academic',
    slides: [
      {
        seq: 1,
        template: 'problem_3color',
        title: '审题三色拆解：抓关键字、数据与隐含条件',
        subtitle: '动笔前先用三色标注读透题干',
        boardColumnTitle: '一、审题三色圈画',
        blocks: [
          {
            id: `qe-${q.id}-s1-b1`,
            revealAtBeat: 0,
            label: '原题干三色标注',
            bodyLatex: q.stemLatex,
            marks: [
              { text: '向下平移', kind: 'key' },
              { text: '经过点', kind: 'data' },
              { text: 'k 不变', kind: 'hidden' },
            ],
            tone: 'primary',
          },
          {
            id: `qe-${q.id}-s1-b2`,
            revealAtBeat: 1,
            label: '隐含条件挖掘',
            bodyLatex: q.type === 'solution'
              ? '隐含条件①：平移不改变斜率 $k$；隐含条件②：题干给的是**平移后**经过的两点，求的是**原直线**，还原时方向要取反！'
              : '隐含条件：直线平移时斜率 $k$ 保持不变，上下平移只影响常数项 $b$（上加下减）。',
            tone: 'orange',
          },
        ],
        beats: [
          {
            seq: 1,
            narration: '做题先别急着算，我们用红绿蓝三色把题干里的关键动作、已知数据标出来。',
            focusBlockId: `qe-${q.id}-s1-b1`,
            guideStyle: 'accent_bar',
            boardCard: {
              id: `qe-${q.id}-bc-1`,
              kind: 'heading',
              label: '审题抓手',
              bodyLatex: '动作关键词：平移；守恒量：斜率 $k$ 不变',
              circleSnippet: '斜率 $k$ 不变',
            },
          },
          {
            seq: 2,
            narration: '接着挖出题目没明写、但决定成败的隐含条件！',
            focusBlockId: `qe-${q.id}-s1-b2`,
            guideStyle: 'circle',
            boardCard: {
              id: `qe-${q.id}-bc-2`,
              kind: 'points',
              label: '隐含条件',
              bodyLatex: q.type === 'solution' ? '先求新直线，再逆向还原求原直线。' : '只改截距 $b$，「上加下减」。',
            },
          },
        ],
      },
      {
        seq: 2,
        template: 'derivation_chain',
        title: '逐行推导：一步步写出规范解答',
        subtitle: '看清每一步的依据，模仿演算白板书写',
        boardColumnTitle: '二、规范演算推导',
        blocks: [
          {
            id: `qe-${q.id}-s2-b1`,
            revealAtBeat: 0,
            label: '第 1 步 · 建立关系',
            bodyLatex: q.analysisBriefLatex ?? '明确参数 $k$ 与 $b$ 的变化规律，写出待求表达式。',
            tone: 'primary',
          },
          {
            id: `qe-${q.id}-s2-b2`,
            revealAtBeat: 1,
            label: '第 2 步 · 代入求解与核验',
            bodyLatex: q.analysisLatex ?? '代入已知数据化简求值，并回代原题干检验是否符合所有条件。',
            tone: 'green',
          },
        ],
        beats: [
          {
            seq: 1,
            narration: '第一步先把核心关系式立出来，确保方向与符号不错。',
            focusBlockId: `qe-${q.id}-s2-b1`,
            guideStyle: 'accent_bar',
            boardCard: {
              id: `qe-${q.id}-bc-3`,
              kind: 'formula',
              label: '列式推导',
              bodyLatex: q.analysisBriefLatex ?? '根据平移口诀确定变化量',
            },
          },
          {
            seq: 2,
            narration: '第二步算出结果后，花 3 秒回代验证，彻底杜绝符号算反！',
            focusBlockId: `qe-${q.id}-s2-b2`,
            guideStyle: 'circle',
            boardCard: {
              id: `qe-${q.id}-bc-4`,
              kind: 'summary',
              label: '结论核验',
              bodyLatex: q.analysisLatex ?? '代入核验无误。',
            },
          },
        ],
      },
      {
        seq: 3,
        template: 'four_quadrant_summary',
        title: '四色收束卡：同类题举一反三',
        subtitle: '记住考点、陷阱与通用模板',
        boardColumnTitle: '三、复盘收束卡',
        blocks: [
          { id: `qe-${q.id}-s3-b1`, revealAtBeat: 0, label: '核心考点', bodyLatex: q.tags[0]?.name ?? '一次函数平移', tone: 'primary' },
          { id: `qe-${q.id}-s3-b2`, revealAtBeat: 0, label: '解题策略', bodyLatex: '审题圈画关键词 $\\to$ 锁定守恒量 $k$ $\\to$ 计算 $b$', tone: 'green' },
          { id: `qe-${q.id}-s3-b3`, revealAtBeat: 1, label: '高频错因', bodyLatex: '把「向上/向下」加减号弄反，或逆向还原忘取反', tone: 'red' },
          { id: `qe-${q.id}-s3-b4`, revealAtBeat: 1, label: '考场口诀', bodyLatex: '上加下减改 $b$，左加右减括住 $x$', tone: 'orange' },
        ],
        beats: [
          {
            seq: 1,
            narration: '最后用四色卡片把这道题的套路收进脑海，下次遇到同类题直接套模板！',
            focusBlockId: `qe-${q.id}-s3-b3`,
            guideStyle: 'circle',
            boardCard: {
              id: `qe-${q.id}-bc-5`,
              kind: 'mistake',
              label: '防错提醒',
              bodyLatex: '务必复查平移方向与正负号！',
              circleSnippet: '正负号',
            },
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
    publishedAt: '2026-11-20T08:00:00.000Z',
    updatedAt: '2026-11-20T08:00:00.000Z',
  };
}

export function getQuestionExplainerMock(questionId: number): QuestionExplainerDto | null {
  return buildQuestionExplainer(questionId);
}
