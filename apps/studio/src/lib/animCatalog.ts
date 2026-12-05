/**
 * 数理化参数化交互动画库（labs/anim-library · 232 模板）类型、嵌入地址构造与知识点智能匹配。
 */

export interface AnimParamSpec {
  key: string;
  label: string;
  type: string;
  desc?: string;
  optional?: boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  values?: Array<string | number>;
  names?: string[];
  options?: string[];
  default?: unknown;
}

/** 格式化动画参数取值范围 / 枚举说明文案（支持 values + names 配对与 unit 单位显示） */
export function formatAnimParamConstraint(p: AnimParamSpec): string | null {
  const parts: string[] = [];
  if (p.min != null || p.max != null) {
    const unitSuffix = p.unit ? ` ${p.unit}` : '';
    const stepSuffix = p.step != null ? `（步长 ${p.step}）` : '';
    parts.push(`范围：${p.min ?? '-∞'} ~ ${p.max ?? '+∞'}${unitSuffix}${stepSuffix}`);
  } else if (p.unit) {
    parts.push(`单位：${p.unit}`);
  }

  const enumValues = p.values?.length ? p.values : p.options;
  if (enumValues && enumValues.length > 0) {
    const formatted = enumValues.map((val, idx) => {
      const s = String(val);
      const name = p.names?.[idx]?.trim();
      return name && name !== s ? `${s}（${name}）` : s;
    });
    parts.push(`可选值：${formatted.join(' / ')}`);
  }

  return parts.length > 0 ? parts.join(' · ') : null;
}

export interface AnimExampleSpec {
  name: string;
  params: Record<string, unknown>;
}

export interface AnimTemplateMeta {
  id: string;
  subject: string;
  module: string;
  title: string;
  desc?: string;
  kps: string[];
  steps: string[];
  params: AnimParamSpec[];
  examples: AnimExampleSpec[];
}

export interface AnimCatalog {
  version: string;
  count: number;
  usage?: string;
  templates: AnimTemplateMeta[];
}

export interface AnimEmbedOptions {
  templateId: string;
  preset?: number;
  params?: Record<string, unknown>;
  skin?: 'paper' | 'board';
  theme?: 'light' | 'dark';
  play?: boolean;
  step?: number | 'last';
  bar?: boolean;
  cap?: boolean;
  basePath?: string;
}

/** 构造 /anim/embed.html 嵌入地址 */
export function buildAnimEmbedUrl(opts: AnimEmbedOptions): string {
  const base = opts.basePath ?? '/anim/embed.html';
  const qs = new URLSearchParams();
  qs.set('t', opts.templateId);
  if (opts.params) {
    qs.set('p', JSON.stringify(opts.params));
  } else if (opts.preset != null) {
    qs.set('preset', String(opts.preset));
  }
  if (opts.skin) qs.set('skin', opts.skin);
  if (opts.theme) qs.set('theme', opts.theme);
  if (opts.play) qs.set('play', '1');
  if (opts.step != null) qs.set('step', String(opts.step));
  if (opts.bar === false) qs.set('bar', '0');
  if (opts.cap === false) qs.set('cap', '0');
  return `${base}?${qs.toString()}`;
}

/** 规范化中文教学术语用于轻量相似度打分 */
function normalizeTerm(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .replace(/第[一二三四五六七八九十百0-9]+[章单元节讲课专题]/g, '')
    .replace(/[\s·、，。；：！？（）()【】\[\]《》<>“”"'\-_/]/g, '');
}

/** 提取中文/字母数字 2-gram 集合 */
function bigrams(s: string): Set<string> {
  const out = new Set<string>();
  if (s.length < 2) {
    if (s) out.add(s);
    return out;
  }
  for (let i = 0; i < s.length - 1; i++) {
    out.add(s.slice(i, i + 2));
  }
  return out;
}

function diceOverlap(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) {
    const shorter = Math.min(a.length, b.length);
    return shorter >= 2 ? 0.85 : 0.4;
  }
  const ba = bigrams(a);
  const bb = bigrams(b);
  let hit = 0;
  for (const g of ba) if (bb.has(g)) hit += 1;
  return (2 * hit) / (ba.size + bb.size);
}

export interface NodeAnimMatchInput {
  subject?: string | null;
  name: string;
  chapter?: string | null;
  section?: string | null;
}

export interface MatchedAnimation {
  template: AnimTemplateMeta;
  score: number;
  matchedBy: string;
}

/**
 * 按「同学科优先 + 知识点名/章节名与模板 kps/title/module 重叠度」匹配相关交互动画。
 * 纯函数，无副作用，供知识点超级学习台和画廊反向定位复用。
 */
export function matchAnimationsForNode(
  templates: readonly AnimTemplateMeta[],
  node: NodeAnimMatchInput,
  limit = 6,
): MatchedAnimation[] {
  const normName = normalizeTerm(node.name);
  const normChapter = normalizeTerm(node.chapter);
  const normSection = normalizeTerm(node.section);
  const subj = node.subject?.trim();

  const scored: MatchedAnimation[] = [];
  for (const tpl of templates) {
    if (subj && tpl.subject && tpl.subject !== subj) continue;

    let bestScore = 0;
    let matchedBy = tpl.module;

    const normTitle = normalizeTerm(tpl.title);
    const normModule = normalizeTerm(tpl.module);

    const nameTitleScore = diceOverlap(normName, normTitle) * 1.1;
    if (nameTitleScore > bestScore) {
      bestScore = nameTitleScore;
      matchedBy = tpl.title;
    }

    for (const kp of tpl.kps) {
      const normKp = normalizeTerm(kp);
      const s1 = diceOverlap(normName, normKp) * 1.15;
      if (s1 > bestScore) {
        bestScore = s1;
        matchedBy = kp;
      }
      if (normSection) {
        const s2 = diceOverlap(normSection, normKp) * 0.85;
        if (s2 > bestScore) {
          bestScore = s2;
          matchedBy = kp;
        }
      }
    }

    if (normChapter) {
      const chapModScore = diceOverlap(normChapter, normModule) * 0.72;
      if (chapModScore > bestScore) {
        bestScore = chapModScore;
        matchedBy = `模块 · ${tpl.module}`;
      }
      const chapTitleScore = diceOverlap(normChapter, normTitle) * 0.7;
      if (chapTitleScore > bestScore) {
        bestScore = chapTitleScore;
        matchedBy = tpl.title;
      }
    }

    if (bestScore >= 0.34) {
      scored.push({ template: tpl, score: Number(bestScore.toFixed(3)), matchedBy });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.template.id.localeCompare(b.template.id));
  return scored.slice(0, limit);
}

/** 根据动画模板元数据反查最相关的知识点节点（供画廊「去学对应知识点」使用） */
export function matchNodesForAnimation<T extends { id: number; name: string; chapter?: string | null; subject?: string | null }>(
  tpl: AnimTemplateMeta,
  nodes: readonly T[],
  limit = 4,
): T[] {
  const normTitle = normalizeTerm(tpl.title);
  const normModule = normalizeTerm(tpl.module);
  const normKps = tpl.kps.map(normalizeTerm).filter(Boolean);

  const scored: { node: T; score: number }[] = [];
  for (const n of nodes) {
    if (tpl.subject && n.subject && n.subject !== tpl.subject) continue;
    const nn = normalizeTerm(n.name);
    const nc = normalizeTerm(n.chapter);
    let score = diceOverlap(nn, normTitle);
    for (const k of normKps) {
      score = Math.max(score, diceOverlap(nn, k) * 1.1);
    }
    if (nc) {
      score = Math.max(score, diceOverlap(nc, normModule) * 0.65);
    }
    if (score >= 0.36) scored.push({ node: n, score });
  }
  scored.sort((a, b) => b.score - a.score || a.node.id - b.node.id);
  return scored.slice(0, limit).map((x) => x.node);
}
