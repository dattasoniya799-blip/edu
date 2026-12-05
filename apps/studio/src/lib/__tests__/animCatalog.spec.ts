import { describe, expect, it } from 'vitest';
import {
  buildAnimEmbedUrl,
  formatAnimParamConstraint,
  matchAnimationsForNode,
  matchNodesForAnimation,
  type AnimTemplateMeta,
} from '../animCatalog';

const SAMPLE_TEMPLATES: AnimTemplateMeta[] = [
  {
    id: 'math-quadratic-vertex',
    subject: '数学',
    module: '函数',
    title: '二次函数顶点式与图象平移',
    desc: '动态演示抛物线开口、顶点和对称轴变化',
    kps: ['二次函数的图象与性质', '二次函数顶点式', '抛物线平移'],
    steps: ['建立坐标系', '画出抛物线', '移动顶点'],
    params: [],
    examples: [{ name: '基础抛物线', params: { a: 1, h: 2, k: -1 } }],
  },
  {
    id: 'phys-buoyancy-archimedes',
    subject: '物理',
    module: '浮力',
    title: '阿基米德原理与浮力演示',
    desc: '验证浸入液体体积与排开液体重力的关系',
    kps: ['浮力的产生', '阿基米德原理', '物体浮沉条件'],
    steps: ['称重', '浸入水中', '比较排开水重'],
    params: [],
    examples: [{ name: '完全浸没', params: { rho: 1 } }],
  },
  {
    id: 'phys-ohm-circuit',
    subject: '物理',
    module: '欧姆定律',
    title: '探究电流与电压、电阻的关系',
    desc: '控制变量法动态电路实验',
    kps: ['欧姆定律', '串并联电路电流电压规律'],
    steps: ['连接电路', '调节滑动变阻器'],
    params: [],
    examples: [],
  },
  {
    id: 'chem-acid-base-ph',
    subject: '化学',
    module: '酸和碱',
    title: '酸碱中和反应与 pH 曲线',
    desc: '滴定过程微粒变化与 pH 曲线联动',
    kps: ['酸碱中和反应', '溶液的酸碱性与 pH'],
    steps: ['滴加酚酞', '逐滴滴入盐酸'],
    params: [],
    examples: [],
  },
];

describe('buildAnimEmbedUrl', () => {
  it('builds default embed URL with templateId and preset', () => {
    const url = buildAnimEmbedUrl({ templateId: 'phys-buoyancy-archimedes', preset: 2 });
    expect(url).toBe('/anim/embed.html?t=phys-buoyancy-archimedes&preset=2');
  });

  it('prefers custom params over preset and encodes all optional flags', () => {
    const url = buildAnimEmbedUrl({
      basePath: '/custom/embed.html',
      templateId: 'math-quadratic-vertex',
      preset: 1,
      params: { a: 1, h: -2 },
      skin: 'board',
      theme: 'dark',
      play: true,
      step: 'last',
      bar: false,
      cap: false,
    });
    const parsed = new URL(url, 'https://studio.local');
    expect(parsed.pathname).toBe('/custom/embed.html');
    expect(parsed.searchParams.get('t')).toBe('math-quadratic-vertex');
    expect(parsed.searchParams.get('preset')).toBeNull();
    expect(JSON.parse(parsed.searchParams.get('p') ?? '{}')).toEqual({ a: 1, h: -2 });
    expect(parsed.searchParams.get('skin')).toBe('board');
    expect(parsed.searchParams.get('theme')).toBe('dark');
    expect(parsed.searchParams.get('play')).toBe('1');
    expect(parsed.searchParams.get('step')).toBe('last');
    expect(parsed.searchParams.get('bar')).toBe('0');
    expect(parsed.searchParams.get('cap')).toBe('0');
  });

  it('omits optional flags when default or undefined', () => {
    const url = buildAnimEmbedUrl({
      templateId: 'chem-acid-base-ph',
      bar: true,
      cap: true,
      play: false,
    });
    expect(url).toBe('/anim/embed.html?t=chem-acid-base-ph');
  });
});

describe('matchAnimationsForNode', () => {
  it('matches exact KP name with highest score and respects subject filter', () => {
    const hits = matchAnimationsForNode(SAMPLE_TEMPLATES, {
      subject: '物理',
      name: '阿基米德原理',
      chapter: '第十章 浮力',
    });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.template.id).toBe('phys-buoyancy-archimedes');
    expect(hits.every((h) => h.template.subject === '物理')).toBe(true);
  });

  it('matches via chapter/section even when node title uses slightly different wording', () => {
    const hits = matchAnimationsForNode(SAMPLE_TEMPLATES, {
      subject: '化学',
      name: '中和反应的微观实质',
      chapter: '第十单元 酸和碱',
      section: '酸碱中和反应',
    });
    expect(hits[0]?.template.id).toBe('chem-acid-base-ph');
  });

  it('returns empty array when no template crosses similarity threshold', () => {
    const hits = matchAnimationsForNode(SAMPLE_TEMPLATES, {
      subject: '数学',
      name: '概率与随机事件',
      chapter: '第二十五章 概率初步',
    });
    expect(hits).toEqual([]);
  });

  it('enforces the limit argument', () => {
    const many: AnimTemplateMeta[] = Array.from({ length: 10 }, (_, idx) => ({
      ...SAMPLE_TEMPLATES[0]!,
      id: `math-q-${idx}`,
    }));
    const hits = matchAnimationsForNode(many, { subject: '数学', name: '二次函数顶点式' }, 3);
    expect(hits).toHaveLength(3);
  });
});

describe('matchNodesForAnimation', () => {
  const nodes = [
    { id: 1, subject: '数学', name: '二次函数顶点式', chapter: '二次函数' },
    { id: 2, subject: '数学', name: '抛物线平移规律', chapter: '二次函数' },
    { id: 3, subject: '物理', name: '阿基米德原理', chapter: '浮力' },
    { id: 4, subject: '物理', name: '浮力的产生原因', chapter: '浮力' },
    { id: 5, subject: '化学', name: '金属活动性顺序', chapter: '金属' },
  ];

  it('reverse-matches relevant same-subject nodes for a template', () => {
    const matched = matchNodesForAnimation(SAMPLE_TEMPLATES[1]!, nodes, 4);
    expect(matched.map((n) => n.id)).toEqual([3, 4]);
  });

  it('respects limit and filters out unrelated or other-subject nodes', () => {
    const matched = matchNodesForAnimation(SAMPLE_TEMPLATES[0]!, nodes, 1);
    expect(matched).toHaveLength(1);
    expect(matched[0]?.id).toBe(1);
  });
});

describe('formatAnimParamConstraint', () => {
  it('pairs enum values with localized names and handles numeric values', () => {
    expect(
      formatAnimParamConstraint({
        key: 'type',
        label: '类型',
        type: 'enum',
        values: ['meet', 'chase'],
        names: ['相遇', '追及'],
      }),
    ).toBe('可选值：meet（相遇） / chase（追及）');

    expect(
      formatAnimParamConstraint({
        key: 'div',
        label: '分度值',
        type: 'enum',
        values: [1, 2],
        names: ['1 ℃', '2 ℃'],
      }),
    ).toBe('可选值：1（1 ℃） / 2（2 ℃）');
  });

  it('appends unit and step for numeric ranges and falls back to legacy options', () => {
    expect(
      formatAnimParamConstraint({
        key: 'L',
        label: '长 L',
        type: 'number',
        min: 12,
        max: 40,
        step: 1,
        unit: 'm',
      }),
    ).toBe('范围：12 ~ 40 m（步长 1）');

    expect(
      formatAnimParamConstraint({
        key: 'mode',
        label: '模式',
        type: 'enum',
        options: ['a', 'b'],
      }),
    ).toBe('可选值：a / b');
  });
});
