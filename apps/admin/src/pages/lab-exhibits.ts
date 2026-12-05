export interface LabExhibit {
  id: string;
  file: string;
  title: string;
  subject: '数学' | '物理';
  summary: string;
}

export const LAB_EXHIBITS: LabExhibit[] = [
  {
    id: 'circle-angle',
    file: 'circle-angle.html',
    title: '圆内接三角形求角与垂直判定',
    subject: '数学',
    summary: '圆周角与圆心角、等腰加外角求角,再判定 OB 与 BE 垂直。',
  },
  {
    id: 'buoyancy',
    file: 'buoyancy.html',
    title: '潜艇模型的浮沉与做功',
    subject: '物理',
    summary: '桌面压强、浸没浮力与排水上浮做功,讲完可拖注水滑杆验证浮沉。',
  },
  {
    id: 'parallelogram-angle',
    file: 'parallelogram-angle.html',
    title: '平行四边形作高求边与垂直证明',
    subject: '数学',
    summary: '作高拆直角三角形求 BC,再看 AF 与 BD、DE 与 BF 的关系。',
  },
];

export function exhibitHref(file: string, baseUrl = import.meta.env.BASE_URL): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${base}lab/${file}`;
}

/**
 * [2026-09-17 task/lab-kg-lecture] 实验服务:不是单文件 HTML,而是要单独起的本地/内网服务
 * (代码在仓库 `labs/<dir>/`,不进主线门禁、不部署)。管理端只放入口卡片,地址可用 VITE_LAB_* 覆盖。
 */
export interface LabService {
  id: string;
  title: string;
  subject: '数学' | '物理' | '化学' | '数理化';
  summary: string;
  /** 仓库内代码位置与起法(卡片上直接展示,免翻文档) */
  howToRun: string;
  url: string;
}

const env = import.meta.env as Record<string, string | undefined>;

export function studioUrl(
  isDev = import.meta.env.DEV,
  envOverride: string | undefined = env.VITE_STUDIO_URL,
): string {
  const configured = envOverride?.trim();
  return configured || (isDev ? 'http://localhost:5177' : '/studio/');
}

export interface StudioFeaturedEntry {
  id: 'studio';
  title: string;
  subject: '数理化';
  summary: string;
  tip: string;
}

export const STUDIO_FEATURED: StudioFeaturedEntry = {
  id: 'studio',
  title: '智学工坊（全量个人自学端）',
  subject: '数理化',
  summary:
    '面向纯个人自学的全量能力空间：打通学科知识图谱、232 参数化交互动画、双模微课/讲题、典例自测、图谱自适应诊断、记忆闪卡、错题本、AI 学伴小启与出版级速查讲义。新学习功能先在此验证，成熟后再放行至学生端。',
  tip: '使用任意学生/个人学习账号（学号+密码）登录体验，不污染班课与管理员配置。',
};

export function isLocalServiceUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url.trim());
}

export const LAB_SERVICES: LabService[] = [
  {
    id: 'knowledge-graph',
    title: '初中数理化知识图谱(动态)',
    subject: '数理化',
    summary:
      '旧版独立本地图谱调试工具（交互式学科知识图谱现已统一整合进上方「智学工坊」）。直读 data/knowledge-graphs/v2 实时构图，供本地数据校对使用。',
    howToRun: 'labs/knowledge-graph · node server.mjs(:8787)',
    url: env.VITE_LAB_KG_URL ?? 'http://127.0.0.1:8787',
  },
  {
    id: 'lecture-board',
    title: '讲题白板(AI 自动讲题)',
    subject: '数理化',
    summary: '上传题目截图 + 答案,Qwen 自动审题、规划、出剧本,在 HyperKnow 式白板上边讲边写:公式、配图、动画、语音。',
    howToRun: 'labs/lecture-board · npm run dev(server :4310 + web :4311)',
    url: env.VITE_LAB_LECTURE_URL ?? 'http://localhost:4311',
  },
];
