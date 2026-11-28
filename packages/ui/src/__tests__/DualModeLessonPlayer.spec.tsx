// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { slideSkins, type UnifiedLessonScriptDto } from '@jingyun/contracts';
import {
  DualModeLessonPlayer,
  LIVE_LAB_REGISTRY,
  resolveLiveLabKind,
  SLIDE_SKIN_LABELS,
  SLIDE_TEMPLATE_LABELS,
  splitCircleSnippet,
  splitTextWithMarks,
} from '../DualModeLessonPlayer';

// React 18 act() 环境标记
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

function buildSampleScript(): UnifiedLessonScriptDto {
  return {
    version: 1,
    kind: 'kp_lesson',
    title: '二次函数与阿基米德浮力同源示范课',
    subject: '数学',
    kpCode: 'M-QF-01',
    kpName: '二次函数图像与性质',
    defaultSkin: 'academic',
    slides: [
      {
        seq: 1,
        template: 'hook_prereq',
        title: 'T1 抛物线喷泉引入',
        subtitle: '从生活现象到二次函数模型',
        boardColumnTitle: '一、情境引入与前置衔接',
        prereqChips: [
          { nodeId: 101, code: 'M-LF-01', name: '一次函数平移', crossSubject: false },
          { nodeId: 205, code: 'P-G-02', name: '抛体重力轨迹', crossSubject: true },
        ],
        blocks: [
          {
            id: 's1-b1',
            revealAtBeat: 0,
            label: '生活现象',
            bodyLatex: '喷泉水柱轨迹满足 $y = -x^2 + 4x$，最高点在哪？',
            tone: 'primary',
          },
          {
            id: 's1-b2',
            revealAtBeat: 1,
            label: '模型抽象',
            bodyLatex: '配成顶点式 $y = -(x-2)^2 + 4$，即可直读顶点 $(2,4)$。',
            tone: 'green',
          },
        ],
        beats: [
          {
            seq: 1,
            narration: '先观察喷泉水柱的对称弧线。',
            focusBlockId: 's1-b1',
            guideStyle: 'laser',
            boardCard: {
              id: 'bc-1-1',
              kind: 'heading',
              label: '现象抽象',
              bodyLatex: '水柱轨迹为抛物线，重点关注顶点位置',
              circleSnippet: '顶点位置',
            },
          },
          {
            seq: 2,
            narration: '通过配方把一般式化为顶点式。',
            focusBlockId: 's1-b2',
            guideStyle: 'circle',
            boardCard: {
              id: 'bc-1-2',
              kind: 'formula',
              label: '顶点式转化',
              bodyLatex: '$y = -(x-2)^2 + 4$',
              circleSnippet: '$(2,4)$',
            },
          },
        ],
      },
      {
        seq: 2,
        template: 'formula_anatomy',
        title: 'T2 顶点式公式解剖',
        boardColumnTitle: '二、公式结构拆解',
        formulaHeroLatex: '$$y = a(x - h)^2 + k \\quad (a \\neq 0)$$',
        blocks: [
          {
            id: 's2-b1',
            revealAtBeat: 0,
            label: '[注1] 开口系数 a',
            bodyLatex: '$a > 0$ 开口向上；$|a|$ 越大开口越窄。',
            tone: 'primary',
          },
          {
            id: 's2-b2',
            revealAtBeat: 1,
            label: '[注2] 顶点坐标 (h, k)',
            bodyLatex: '对称轴 $x = h$，顶点坐标为 $(h, k)$。',
            tone: 'orange',
          },
        ],
        beats: [
          {
            seq: 1,
            narration: '先看二次项系数 a 对开口方向和宽窄的控制。',
            focusBlockId: 's2-b1',
            guideStyle: 'accent_bar',
            boardCard: {
              id: 'bc-2-1',
              kind: 'points',
              label: '系数 a',
              bodyLatex: '$a$ 决定开口方向与大小',
            },
          },
          {
            seq: 2,
            narration: '再看括号内减 h、括号外加 k 对应的顶点平移。',
            focusBlockId: 's2-b2',
            guideStyle: 'laser',
            boardCard: {
              id: 'bc-2-2',
              kind: 'points',
              label: '顶点口诀',
              bodyLatex: '左加右减看 $h$，上加下减看 $k$',
            },
          },
        ],
      },
      {
        seq: 3,
        template: 'split_live_lab',
        title: 'T3 二次函数动态作图实验',
        boardColumnTitle: '三、参数动态推演',
        blocks: [
          {
            id: 's3-b1',
            revealAtBeat: 0,
            label: '拖动参数滑块',
            bodyLatex: '调节 $a, h, k$ 观察抛物线平移与开口变化。',
          },
        ],
        anim: {
          templateId: 'math-plot-functions',
          title: '二次函数交互作图台',
          params: { a: 1, h: 0, k: 0 },
          stepByBeat: ['a=1,h=1,k=-2'],
        },
        beats: [
          {
            seq: 1,
            narration: '尝试拖动滑块改变 h 与 k，观察顶点移动。',
            focusBlockId: 's3-b1',
            guideStyle: 'laser',
            boardCard: {
              id: 'bc-3-1',
              kind: 'points',
              label: '作图规律',
              bodyLatex: '顶点始终落在 $(h, k)$ 处',
            },
          },
        ],
      },
      {
        seq: 4,
        template: 'split_live_lab',
        title: 'T3 阿基米德浮力浸深实验',
        boardColumnTitle: '四、浮力与浸深关系',
        blocks: [
          {
            id: 's4-b1',
            revealAtBeat: 0,
            label: '浸没前与浸没后',
            bodyLatex: '未完全浸没时 $F_{\\text{浮}} = \\rho_{\\text{液}} g V_{\\text{排}}$ 随深度线性增大。',
          },
        ],
        anim: {
          templateId: 'phys-buoyancy-archimedes',
          title: '阿基米德浸深实验台',
          params: { h: 2.5 },
          stepByBeat: [2.5, 7.5],
        },
        beats: [
          {
            seq: 1,
            narration: '浸入深度 2.5 cm，物体部分浸没，浮力随深度增大。',
            focusBlockId: 's4-b1',
            guideStyle: 'laser',
            boardCard: {
              id: 'bc-4-1',
              kind: 'formula',
              label: '阶段一：部分浸没',
              bodyLatex: '$F_{\\text{浮}}$ 随 $h$ 线性增大',
            },
          },
          {
            seq: 2,
            narration: '浸入深度达到 7.5 cm，物体完全浸没，排开液体体积不再变化。',
            focusBlockId: 's4-b1',
            guideStyle: 'circle',
            boardCard: {
              id: 'bc-4-2',
              kind: 'summary',
              label: '阶段二：完全浸没',
              bodyLatex: '$V_{\\text{排}} = V_{\\text{物}}$，浮力保持恒定',
            },
          },
        ],
      },
      {
        seq: 5,
        template: 'derivation_chain',
        title: 'T4 配方法逐行推导',
        boardColumnTitle: '五、逐行推导链',
        blocks: [
          {
            id: 's5-b1',
            revealAtBeat: 0,
            bodyLatex: '$y = 2x^2 - 8x + 5$',
            noteLatex: '原一般式',
          },
          {
            id: 's5-b2',
            revealAtBeat: 1,
            bodyLatex: '$y = 2(x^2 - 4x) + 5$',
            noteLatex: '提二次项系数 $2$',
          },
          {
            id: 's5-b3',
            revealAtBeat: 2,
            bodyLatex: '$y = 2(x - 2)^2 - 3$',
            noteLatex: '补全完全平方并化简',
          },
        ],
        beats: [
          {
            seq: 1,
            narration: '第一步写出一般式。',
            focusBlockId: 's5-b1',
            guideStyle: 'accent_bar',
            boardCard: { id: 'bc-5-1', kind: 'formula', label: '步骤1', bodyLatex: '$y=2x^2-8x+5$' },
          },
          {
            seq: 2,
            narration: '第二步提取二次项系数 2。',
            focusBlockId: 's5-b2',
            guideStyle: 'laser',
            boardCard: { id: 'bc-5-2', kind: 'formula', label: '步骤2', bodyLatex: '$2(x^2-4x)+5$' },
          },
          {
            seq: 3,
            narration: '第三步完成配方。',
            focusBlockId: 's5-b3',
            guideStyle: 'circle',
            boardCard: { id: 'bc-5-3', kind: 'formula', label: '步骤3', bodyLatex: '$2(x-2)^2-3$' },
          },
        ],
      },
      {
        seq: 6,
        template: 'misconception_duel',
        title: 'T5 顶点坐标符号正误对决',
        boardColumnTitle: '六、正误对决',
        blocks: [
          {
            id: 's6-b1',
            revealAtBeat: 0,
            label: '误区做法',
            bodyLatex: '看见 $y=(x+3)^2-1$ 就直接写顶点 $(3,-1)$。',
            tone: 'red',
          },
          {
            id: 's6-b2',
            revealAtBeat: 0,
            label: '正确解法',
            bodyLatex: '改写为 $y=(x-(-3))^2-1$，顶点应为 $(-3,-1)$。',
            tone: 'green',
          },
        ],
        beats: [
          {
            seq: 1,
            narration: '对比左右两张卡片，牢记括号内符号相反。',
            focusBlockId: 's6-b2',
            guideStyle: 'circle',
            boardCard: { id: 'bc-6-1', kind: 'mistake', label: '避坑提醒', bodyLatex: '括号内要变号！' },
          },
        ],
      },
      {
        seq: 7,
        template: 'problem_3color',
        title: 'T6 审题三色拆解',
        boardColumnTitle: '七、审题三色法',
        blocks: [
          {
            id: 's7-b1',
            revealAtBeat: 0,
            label: '例题题干',
            bodyLatex: '在光滑水平面上，质量为 $m=2\\text{ kg}$ 的滑块受恒力作用，求最大位移。',
            marks: [
              { text: '求最大位移', kind: 'key' },
              { text: 'm=2\\text{ kg}', kind: 'data' },
              { text: '光滑水平面', kind: 'hidden' },
            ],
          },
          {
            id: 's7-b2',
            revealAtBeat: 1,
            label: '已知数据',
            bodyLatex: '质量 $m = 2\\text{ kg}$',
            tone: 'primary',
          },
          {
            id: 's7-b3',
            revealAtBeat: 1,
            label: '隐含条件',
            bodyLatex: '光滑水平面说明摩擦力 $f = 0$',
            tone: 'green',
          },
        ],
        beats: [
          {
            seq: 1,
            narration: '通读题干。',
            focusBlockId: 's7-b1',
            guideStyle: 'accent_bar',
            boardCard: { id: 'bc-7-1', kind: 'heading', label: '审题', bodyLatex: '先标已知与限制' },
          },
          {
            seq: 2,
            narration: '点亮三色标记，提取光滑水平面隐含无摩擦条件。',
            focusBlockId: 's7-b3',
            guideStyle: 'laser',
            boardCard: { id: 'bc-7-2', kind: 'points', label: '三色拆解', bodyLatex: '光滑 → 无摩擦' },
          },
        ],
      },
      {
        seq: 8,
        template: 'active_checkpoint',
        title: 'T7 随堂预测秒测',
        boardColumnTitle: '八、随堂即时检验',
        blocks: [],
        checkpoint: {
          stemLatex: '抛物线 $y = 2(x - 1)^2 + 3$ 的顶点坐标是（  ）',
          options: [
            { label: 'A', contentLatex: '$(-1, 3)$' },
            { label: 'B', contentLatex: '$(1, 3)$' },
            { label: 'C', contentLatex: '$(1, -3)$' },
            { label: 'D', contentLatex: '$(2, 3)$' },
          ],
          correctLabel: 'B',
          explanationLatex: '对照顶点式 $y=a(x-h)^2+k$，得 $h=1, k=3$，故顶点为 $(1,3)$。',
        },
        beats: [
          {
            seq: 1,
            narration: '请快速口算并在下方选出正确答案。',
            boardCard: { id: 'bc-8-1', kind: 'points', label: '即时检测', bodyLatex: '锁定 $(h,k)$' },
          },
        ],
      },
      {
        seq: 9,
        template: 'four_quadrant_summary',
        title: 'T8 四色收束总结',
        boardColumnTitle: '九、课堂收束卡',
        blocks: [
          { id: 's9-b1', revealAtBeat: 0, bodyLatex: '顶点式 $y=a(x-h)^2+k$', tone: 'primary' },
          { id: 's9-b2', revealAtBeat: 0, bodyLatex: '牢记 $a \\neq 0$ 与 $h$ 符号反转', tone: 'red' },
          { id: 's9-b3', revealAtBeat: 0, bodyLatex: '配方法三步走', tone: 'green' },
          { id: 's9-b4', revealAtBeat: 0, bodyLatex: '联系物理抛体与浮力图象分段思想', tone: 'orange' },
        ],
        beats: [
          {
            seq: 1,
            narration: '四象限收束本节核心方法与避坑点。',
            boardCard: { id: 'bc-9-1', kind: 'summary', label: '总结', bodyLatex: '数形结合稳拿分' },
          },
        ],
      },
    ],
  };
}

let mountedHosts: { host: HTMLElement; root: Root }[] = [];

function mountPlayer(node: React.ReactNode): { host: HTMLElement; root: Root } {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => {
    root.render(node);
  });
  const entry = { host, root };
  mountedHosts.push(entry);
  return entry;
}

function rerenderPlayer(entry: { host: HTMLElement; root: Root }, node: React.ReactNode) {
  act(() => {
    entry.root.render(node);
  });
}

afterEach(() => {
  for (const { host, root } of mountedHosts) {
    act(() => {
      root.unmount();
    });
    host.remove();
  }
  mountedHosts = [];
});

describe('DualModeLessonPlayer · Stage 3 同源双模播放器', () => {
  it('1. 冻结导出标签完整（8 大母版 + 3 套皮肤）', () => {
    expect(Object.keys(SLIDE_TEMPLATE_LABELS)).toHaveLength(8);
    expect(Object.keys(SLIDE_SKIN_LABELS)).toEqual(['academic', 'chalk', 'paper']);
  });

  it('2. T1 现象引入：渲染前置知识胶囊（含跨学科紫标）并触发 onSelectPrereq', () => {
    const script = buildSampleScript();
    const onSelectPrereq = vi.fn();
    const { host } = mountPlayer(
      <DualModeLessonPlayer script={script} activeSlideSeq={1} onSelectPrereq={onSelectPrereq} />,
    );
    expect(host.textContent).toContain('T1 现象引入');
    expect(host.textContent).toContain('跨学科');
    expect(host.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(1);

    const crossChip = [...host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('抛体重力轨迹'),
    );
    expect(crossChip).toBeTruthy();
    act(() => {
      crossChip!.click();
    });
    expect(onSelectPrereq).toHaveBeenCalledWith({
      nodeId: 205,
      code: 'P-G-02',
      name: '抛体重力轨迹',
    });
  });

  it('3. T2 公式解剖 + T4 逐行推导 + T5 正误对决 + T8 四色收束卡正常渲染', () => {
    const script = buildSampleScript();
    const entry = mountPlayer(<DualModeLessonPlayer script={script} activeSlideSeq={2} />);
    expect(entry.host.querySelector('[data-testid="formula-hero-card"]')).toBeTruthy();
    expect(entry.host.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(2);

    rerenderPlayer(entry, <DualModeLessonPlayer script={script} activeSlideSeq={5} activeBeatSeq={3} />);
    expect(entry.host.textContent).toContain('T4 逐行推导');
    expect(entry.host.textContent).toContain('提二次项系数');
    expect(entry.host.textContent).toContain('补全完全平方并化简');

    rerenderPlayer(entry, <DualModeLessonPlayer script={script} activeSlideSeq={6} />);
    expect(entry.host.textContent).toContain('✗ 常见误区');
    expect(entry.host.textContent).toContain('✓ 正确正解');

    rerenderPlayer(entry, <DualModeLessonPlayer script={script} activeSlideSeq={9} />);
    expect(entry.host.textContent).toContain('核心概念');
    expect(entry.host.textContent).toContain('红线避坑');
    expect(entry.host.textContent).toContain('通法通解');
    expect(entry.host.textContent).toContain('迁移拓展');
  });

  it('4. T3 数学函数与物理阿基米德浮力实验台：SVG 渲染及滑块交互实时响应', () => {
    const script = buildSampleScript();
    // 数学函数实验台
    const entry = mountPlayer(<DualModeLessonPlayer script={script} activeSlideSeq={3} />);
    expect(entry.host.querySelector('[data-testid="live-lab-panel"]')).toBeTruthy();
    expect(entry.host.querySelector('svg polyline')).toBeTruthy();
    const hSlider = entry.host.querySelector<HTMLInputElement>('input[aria-label="参数 h"]');
    expect(hSlider).toBeTruthy();
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(hSlider, '2.5');
      hSlider!.dispatchEvent(new Event('input', { bubbles: true }));
      hSlider!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(entry.host.textContent).toContain('平移 h = 2.5');

    // 物理阿基米德浮力实验台
    rerenderPlayer(entry, <DualModeLessonPlayer script={script} activeSlideSeq={4} activeBeatSeq={1} />);
    expect(entry.host.querySelector('[data-testid="buoyancy-readout"]')?.textContent).toContain('h = 2.5 cm');
    const depthSlider = entry.host.querySelector<HTMLInputElement>('input[aria-label="浸入深度 h"]');
    expect(depthSlider).toBeTruthy();
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(depthSlider, '6');
      depthSlider!.dispatchEvent(new Event('input', { bubbles: true }));
      depthSlider!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(entry.host.querySelector('[data-testid="buoyancy-readout"]')?.textContent).toContain('h = 6.0 cm');
    expect(entry.host.querySelector('[data-testid="buoyancy-readout"]')?.textContent).toContain('F浮 = 10.0 N');
  });

  it('5. T6 审题三色拆解：节拍推进后点亮 key(红)/data(蓝)/hidden(绿) 标记与四宫格块', () => {
    const script = buildSampleScript();
    const entry = mountPlayer(
      <DualModeLessonPlayer script={script} activeSlideSeq={7} activeBeatSeq={1} />,
    );
    // 第 1 拍尚未点亮三色标记，也未揭晓第 2 拍块
    expect(entry.host.querySelectorAll('mark[data-mark-kind]').length).toBe(0);
    expect(entry.host.textContent).not.toContain('摩擦力');

    rerenderPlayer(entry, <DualModeLessonPlayer script={script} activeSlideSeq={7} activeBeatSeq={2} />);
    expect(entry.host.querySelector('mark[data-mark-kind="key"]')).toBeTruthy();
    expect(entry.host.querySelector('mark[data-mark-kind="data"]')).toBeTruthy();
    expect(entry.host.querySelector('mark[data-mark-kind="hidden"]')).toBeTruthy();
    expect(entry.host.textContent).toContain('摩擦力');
  });

  it('6. T7 随堂预测秒测：点击选项即时判对错并展示 KaTeX 解析', () => {
    const script = buildSampleScript();
    const { host } = mountPlayer(<DualModeLessonPlayer script={script} activeSlideSeq={8} />);

    const optA = host.querySelector<HTMLButtonElement>('[data-checkpoint-option="A"]');
    const optB = host.querySelector<HTMLButtonElement>('[data-checkpoint-option="B"]');
    expect(optA).toBeTruthy();
    expect(optB).toBeTruthy();

    act(() => {
      optA!.click();
    });
    expect(host.querySelector('[data-testid="checkpoint-feedback"]')?.textContent).toContain('正确答案：B');
    expect(host.querySelector('[data-testid="checkpoint-feedback"]')?.textContent).toContain('对照顶点式');

    act(() => {
      optB!.click();
    });
    expect(host.querySelector('[data-testid="checkpoint-feedback"]')?.textContent).toContain('回答正确');
  });

  it('7. 三套皮肤自选切换：即时更新幻灯片配色并触发 onSkinChange', () => {
    const script = buildSampleScript();
    const onSkinChange = vi.fn();
    const { host } = mountPlayer(
      <DualModeLessonPlayer script={script} initialSkin="academic" onSkinChange={onSkinChange} />,
    );
    const stage = () => host.querySelector<HTMLElement>('[data-testid="lesson-slide-stage"]')!;
    expect(stage().dataset.skin).toBe('academic');

    const chalkBtn = host.querySelector<HTMLButtonElement>('[data-skin-btn="chalk"]')!;
    act(() => {
      chalkBtn.click();
    });
    expect(stage().dataset.skin).toBe('chalk');
    expect(onSkinChange).toHaveBeenCalledWith('chalk');

    const paperBtn = host.querySelector<HTMLButtonElement>('[data-skin-btn="paper"]')!;
    act(() => {
      paperBtn.click();
    });
    expect(stage().dataset.skin).toBe('paper');
    expect(onSkinChange).toHaveBeenCalledWith('paper');
    expect(slideSkins.paper.label).toBe('暖纸讲义风');
  });

  it('8. PPT ⇄ 双模分屏 ⇄ AI 演算白板无损切换，100% 保持当前页码与节拍', () => {
    const script = buildSampleScript();
    const onViewModeChange = vi.fn();
    const { host } = mountPlayer(
      <DualModeLessonPlayer
        script={script}
        activeSlideSeq={1}
        activeBeatSeq={2}
        onViewModeChange={onViewModeChange}
      />,
    );

    expect(host.querySelector('[data-testid="timeline-progress"]')?.textContent).toContain('节拍 2 / 2 · 第 1 / 9 页');
    expect(host.querySelector('[data-testid="lesson-narration"]')?.textContent).toContain('顶点式');

    const pptBtn = host.querySelector<HTMLButtonElement>('[data-view-btn="ppt"]')!;
    const boardBtn = host.querySelector<HTMLButtonElement>('[data-view-btn="board"]')!;
    const splitBtn = host.querySelector<HTMLButtonElement>('[data-view-btn="split"]')!;

    act(() => {
      pptBtn.click();
    });
    expect(host.querySelector('[data-testid="lesson-slide-stage"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="lesson-board-stage"]')).toBeNull();
    expect(host.querySelector('[data-testid="timeline-progress"]')?.textContent).toContain('节拍 2 / 2 · 第 1 / 9 页');

    act(() => {
      boardBtn.click();
    });
    expect(host.querySelector('[data-testid="lesson-slide-stage"]')).toBeNull();
    expect(host.querySelector('[data-testid="lesson-board-stage"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="timeline-progress"]')?.textContent).toContain('节拍 2 / 2 · 第 1 / 9 页');
    // 白板历史卡片与当前圈注同时存在
    expect(host.querySelectorAll('[data-board-card-id]').length).toBe(2);
    expect(host.querySelectorAll('[data-board-circle="true"]').length).toBeGreaterThanOrEqual(1);

    act(() => {
      splitBtn.click();
    });
    expect(host.querySelector('[data-testid="lesson-slide-stage"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="lesson-board-stage"]')).toBeTruthy();
    expect(onViewModeChange.mock.calls.map((c) => c[0])).toEqual(['ppt', 'board', 'split']);
  });

  it('9. NO DIMMING 铁律：已揭晓块与历史白板卡片绝不出现压暗类名或半透明样式', () => {
    const script = buildSampleScript();
    const { host } = mountPlayer(
      <DualModeLessonPlayer script={script} activeSlideSeq={5} activeBeatSeq={3} viewMode="split" />,
    );
    const revealedBlocks = host.querySelectorAll<HTMLElement>('[data-block-revealed="true"]');
    expect(revealedBlocks.length).toBe(3);
    for (const el of revealedBlocks) {
      expect(el.className).not.toMatch(/opacity-(10|20|30|40|50|60|70|75|80)/);
      expect(el.style.opacity === '' || el.style.opacity === '1').toBe(true);
    }

    const boardCards = host.querySelectorAll<HTMLElement>('[data-board-card-id]');
    expect(boardCards.length).toBe(3);
    for (const card of boardCards) {
      expect(card.className).not.toMatch(/opacity-(10|20|30|40|50|60|70|75|80)/);
      expect(card.style.opacity === '' || card.style.opacity === '1').toBe(true);
    }
  });

  it('10. circle / laser / accent_bar 三种引导标记正确呈现', () => {
    const script = buildSampleScript();
    // laser
    const entry = mountPlayer(<DualModeLessonPlayer script={script} activeSlideSeq={1} activeBeatSeq={1} />);
    expect(entry.host.querySelector('[data-guide-style="laser"]')?.textContent).toContain('正在讲解');

    // circle
    rerenderPlayer(entry, <DualModeLessonPlayer script={script} activeSlideSeq={1} activeBeatSeq={2} />);
    expect(entry.host.querySelector('[data-guide-style="circle"]')?.textContent).toContain('重点圈注');

    // accent_bar
    rerenderPlayer(entry, <DualModeLessonPlayer script={script} activeSlideSeq={2} activeBeatSeq={1} />);
    expect(entry.host.querySelector('[data-guide-style="accent_bar"]')?.textContent).toContain('当前精讲');
  });

  it('11. follow_teacher 策略：禁用视图切换按钮、显示跟随徽章、并随外部属性自动同步', () => {
    const script = buildSampleScript();
    const onViewModeChange = vi.fn();
    const entry = mountPlayer(
      <DualModeLessonPlayer
        script={script}
        viewPolicy="follow_teacher"
        viewMode="ppt"
        activeSlideSeq={1}
        activeBeatSeq={1}
        onViewModeChange={onViewModeChange}
      />,
    );

    expect(entry.host.querySelector('[data-testid="follow-teacher-badge"]')?.textContent).toContain('跟随老师画面中');
    const boardBtn = entry.host.querySelector<HTMLButtonElement>('[data-view-btn="board"]')!;
    expect(boardBtn.disabled).toBe(true);
    act(() => {
      boardBtn.click();
    });
    expect(onViewModeChange).not.toHaveBeenCalled();

    // 外部教师端推进视图与节拍
    rerenderPlayer(
      entry,
      <DualModeLessonPlayer
        script={script}
        viewPolicy="follow_teacher"
        viewMode="split"
        activeSlideSeq={2}
        activeBeatSeq={2}
        onViewModeChange={onViewModeChange}
      />,
    );
    expect(entry.host.querySelector('[data-testid="lesson-slide-stage"]')).toBeTruthy();
    expect(entry.host.querySelector('[data-testid="lesson-board-stage"]')).toBeTruthy();
    expect(entry.host.querySelector('[data-testid="timeline-progress"]')?.textContent).toContain('节拍 2 / 2 · 第 2 / 9 页');
  });

  it('12. 底部共享时间轴翻拍、onAskAi 举手问小启回调与纯辅助函数边界', () => {
    const script = buildSampleScript();
    const onStepChange = vi.fn();
    const onAskAi = vi.fn();
    const { host } = mountPlayer(
      <DualModeLessonPlayer
        script={script}
        activeSlideSeq={1}
        activeBeatSeq={1}
        onStepChange={onStepChange}
        onAskAi={onAskAi}
      />,
    );

    const nextBtn = [...host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('下一拍'),
    )!;
    act(() => {
      nextBtn.click();
    });
    expect(onStepChange).toHaveBeenCalledWith(1, 2);

    const askBtn = host.querySelector<HTMLButtonElement>('[data-testid="ask-ai-button"]')!;
    act(() => {
      askBtn.click();
    });
    expect(onAskAi).toHaveBeenCalledWith({
      slideSeq: 1,
      beatSeq: 2,
      slideTitle: 'T1 抛物线喷泉引入',
      narration: '通过配方把一般式化为顶点式。',
    });

    // 纯函数边界验证
    expect(splitCircleSnippet('要点：$x=1$', '$x=1$')).toEqual({ mode: 'callout', snippet: '$x=1$' });
    expect(splitCircleSnippet('核心是顶点位置变化', '顶点位置')?.mode).toBe('inline');
    expect(splitTextWithMarks('已知 $m=2$ 时求最大值', [{ text: 'm=2', kind: 'data' }])).toEqual([
      { text: '已知 ' },
      { text: '$m=2$', kind: 'data' },
      { text: ' 时求最大值' },
    ]);
  });

  it('13. 门禁规范：全部可点按钮与滑块具备 min-h-touch，且源码零裸十六进制色值', () => {
    const script = buildSampleScript();
    const { host } = mountPlayer(
      <DualModeLessonPlayer
        script={script}
        activeSlideSeq={4}
        viewMode="split"
        onAskAi={vi.fn()}
      />,
    );
    const buttons = host.querySelectorAll('button');
    expect(buttons.length).toBeGreaterThan(0);
    for (const btn of buttons) {
      expect(btn.className).toMatch(/\bmin-h-touch\b/);
    }
    const ranges = host.querySelectorAll('input[type="range"]');
    for (const r of ranges) {
      expect(r.className).toMatch(/\bmin-h-touch\b/);
    }

    const dir = path.dirname(fileURLToPath(import.meta.url));
    const playerSrc = readFileSync(path.resolve(dir, '../DualModeLessonPlayer.tsx'), 'utf8');
    const specSrc = readFileSync(path.resolve(dir, './DualModeLessonPlayer.spec.tsx'), 'utf8');
    const hexPattern = /#[0-9a-fA-F]{3,8}\b/g;
    const rgbPattern = /\brgba?\s*\(/g;
    expect(playerSrc.match(hexPattern) ?? []).toEqual([]);
    expect(specSrc.match(hexPattern) ?? []).toEqual([]);
    expect(playerSrc.match(rgbPattern) ?? []).toEqual([]);
  });

  it('14. P1-8 显式实验注册表：欧姆定律、一次函数、勾股定理、凸透镜、酸碱滴定精准渲染，未知 ID 降级步骤卡', () => {
    expect(Object.keys(LIVE_LAB_REGISTRY).length).toBeGreaterThanOrEqual(6);
    expect(resolveLiveLabKind('phys-ohm-circuit')).toBe('ohm');
    expect(resolveLiveLabKind('phys-unknown-demo')).toBeNull();
    expect(resolveLiveLabKind('math-unknown-demo')).toBeNull();

    const makeLabScript = (templateId: string, params?: Record<string, unknown>): UnifiedLessonScriptDto => ({
      version: 1,
      kind: 'kp_lesson',
      title: '多学科微实验校验',
      subject: '物理',
      defaultSkin: 'academic',
      slides: [
        {
          seq: 1,
          template: 'split_live_lab',
          title: '微实验测试页',
          boardColumnTitle: '实验推导',
          blocks: [{ id: 'b1', revealAtBeat: 0, bodyLatex: '观察实验参数联动' }],
          anim: { templateId, title: `${templateId} 实验台`, params, stepByBeat: ['阶段A', '阶段B'] },
          beats: [
            {
              seq: 1,
              narration: '调节滑块观察变化',
              boardCard: { id: 'bc1', kind: 'points', label: '记录', bodyLatex: '定量分析' },
            },
          ],
        },
      ],
    });

    // 欧姆定律绝不出浮力杯，精确展示电压/电阻/电流表读数并响应滑块
    const entry = mountPlayer(
      <DualModeLessonPlayer script={makeLabScript('phys-ohm-circuit', { u: 6, r: 10 })} viewMode="ppt" />,
    );
    expect(entry.host.querySelector('[data-testid="buoyancy-readout"]')).toBeNull();
    expect(entry.host.querySelector('[data-testid="ohm-readout"]')?.textContent).toContain(
      'U = 6.0 V · R = 10 Ω · I = 0.60 A',
    );
    const rSlider = entry.host.querySelector<HTMLInputElement>('input[aria-label="接入电阻 R"]')!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(rSlider, '12');
      rSlider.dispatchEvent(new Event('input', { bubbles: true }));
      rSlider.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(entry.host.querySelector('[data-testid="ohm-readout"]')?.textContent).toContain('I = 0.50 A');

    // 一次函数、勾股定理、凸透镜、酸碱滴定各自命中专属实验台
    rerenderPlayer(entry, <DualModeLessonPlayer script={makeLabScript('math-linear-function')} viewMode="ppt" />);
    expect(entry.host.querySelector('[data-testid="linear-readout"]')).toBeTruthy();

    rerenderPlayer(entry, <DualModeLessonPlayer script={makeLabScript('math-pythagorean')} viewMode="ppt" />);
    expect(entry.host.querySelector('[data-testid="pythagorean-readout"]')?.textContent).toContain('a² + b² = 9 + 16 = 25');

    rerenderPlayer(entry, <DualModeLessonPlayer script={makeLabScript('phys-convex-lens', { u: 25 })} viewMode="ppt" />);
    expect(entry.host.querySelector('[data-testid="lens-readout"]')?.textContent).toContain('倒立缩小实像');

    rerenderPlayer(entry, <DualModeLessonPlayer script={makeLabScript('chem-acid-base-ph', { v: 20 })} viewMode="ppt" />);
    expect(entry.host.querySelector('[data-testid="ph-readout"]')?.textContent).toContain('pH = 7.00');

    // 未知 phys-* 模板降级为节拍步骤卡，绝不张冠李戴渲染浮力杯
    rerenderPlayer(entry, <DualModeLessonPlayer script={makeLabScript('phys-motion-st-graph')} viewMode="ppt" />);
    expect(entry.host.querySelector('[data-testid="buoyancy-readout"]')).toBeNull();
    expect(entry.host.querySelector('[data-lab-kind="step-card"]')).toBeTruthy();
    expect(entry.host.textContent).toContain('步骤 1: 阶段A');
  });

  it('15. P1-9 受控同步翻页与 lockNavigation 真锁：锁定导航按钮并响应 externalSlideSeq / externalBeatSeq', () => {
    const script = buildSampleScript();
    const onStepChange = vi.fn();
    const entry = mountPlayer(
      <DualModeLessonPlayer
        script={script}
        viewMode="ppt"
        viewPolicy="follow_teacher"
        lockNavigation
        externalSlideSeq={1}
        externalBeatSeq={1}
        onStepChange={onStepChange}
      />,
    );

    expect(entry.host.querySelector('[data-testid="lock-navigation-badge"]')?.textContent).toContain(
      '跟随老师翻页中',
    );
    const nextBtn = [...entry.host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('下一拍'),
    )!;
    const autoBtn = [...entry.host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('自动连播'),
    )!;
    const page2Btn = [...entry.host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('第 2 页'),
    )!;
    expect(nextBtn.disabled).toBe(true);
    expect(autoBtn.disabled).toBe(true);
    expect(page2Btn.disabled).toBe(true);

    act(() => {
      nextBtn.click();
      page2Btn.click();
    });
    expect(onStepChange).not.toHaveBeenCalled();
    expect(entry.host.querySelector('[data-testid="timeline-progress"]')?.textContent).toContain(
      '节拍 1 / 2 · 第 1 / 9 页',
    );

    // 教师端通过 WS 更新 externalSlideSeq / externalBeatSeq 时，学生端同步跟翻
    rerenderPlayer(
      entry,
      <DualModeLessonPlayer
        script={script}
        viewMode="ppt"
        viewPolicy="follow_teacher"
        lockNavigation
        externalSlideSeq={5}
        externalBeatSeq={3}
        onStepChange={onStepChange}
      />,
    );
    expect(entry.host.querySelector('[data-testid="timeline-progress"]')?.textContent).toContain(
      '节拍 3 / 3 · 第 5 / 9 页',
    );
  });

  it('16. 切白板无损保活：在动态 PPT ⇄ AI 白板 ⇄ 双模分屏间切换时保留实验滑块参数与秒测作答', () => {
    const script = buildSampleScript();
    const { host } = mountPlayer(
      <DualModeLessonPlayer script={script} viewMode="ppt" activeSlideSeq={3} />,
    );

    // 在第 3 页调节参数 h = 2.5
    const hSlider = host.querySelector<HTMLInputElement>('input[aria-label="参数 h"]')!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(hSlider, '2.5');
      hSlider.dispatchEvent(new Event('input', { bubbles: true }));
      hSlider.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(host.textContent).toContain('平移 h = 2.5');

    // 切到 AI 白板再切回动态 PPT，滑块参数 h = 2.5 完整保留
    act(() => {
      host.querySelector<HTMLButtonElement>('[data-view-btn="board"]')!.click();
    });
    expect(host.querySelector('[data-testid="lesson-slide-stage"]')).toBeNull();
    act(() => {
      host.querySelector<HTMLButtonElement>('[data-view-btn="ppt"]')!.click();
    });
    expect(host.textContent).toContain('平移 h = 2.5');
    expect(host.querySelector<HTMLInputElement>('input[aria-label="参数 h"]')?.value).toBe('2.5');

    // 切到第 8 页（T7 秒测）作答选 B，切到白板再切回分屏，已选答案与解析完整保留
    const page8Btn = [...host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('第 8 页'),
    )!;
    act(() => {
      page8Btn.click();
    });
    act(() => {
      host.querySelector<HTMLButtonElement>('[data-checkpoint-option="B"]')!.click();
    });
    expect(host.querySelector('[data-testid="checkpoint-feedback"]')?.textContent).toContain('回答正确');

    act(() => {
      host.querySelector<HTMLButtonElement>('[data-view-btn="board"]')!.click();
    });
    act(() => {
      host.querySelector<HTMLButtonElement>('[data-view-btn="split"]')!.click();
    });
    expect(host.querySelector('[data-testid="checkpoint-feedback"]')?.textContent).toContain('回答正确');
  });

  it('17. P1-10 局部错误边界：单页剧本数据异常时展示友好降级卡片且不让整堂课白屏', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const brokenScript = buildSampleScript();
      // 模拟第 2 页剧本块数据损坏为 null
      (brokenScript.slides[1] as unknown as { blocks: null }).blocks = null;

      const { host } = mountPlayer(<DualModeLessonPlayer script={brokenScript} activeSlideSeq={2} />);
      expect(host.querySelector('[data-testid="lesson-slide-error-fallback"]')?.textContent).toContain(
        '当前页剧本数据异常，已安全降级',
      );
      // 顶栏导航仍存活，点击切到第 1 页立即恢复正常渲染
      const page1Btn = [...host.querySelectorAll('button')].find((b) =>
        b.textContent?.includes('第 1 页'),
      )!;
      act(() => {
        page1Btn.click();
      });
      expect(host.querySelector('[data-testid="lesson-slide-error-fallback"]')).toBeNull();
      expect(host.textContent).toContain('T1 现象引入');
    } finally {
      warnSpy.mockRestore();
      errSpy.mockRestore();
    }
  });

  it('18. 底部旁白栏渲染 $LaTeX$ 公式、重点圈记裸公式自动补 $ 包裹及自由模式切入 follow_teacher 自动归位首页', () => {
    const script = buildSampleScript();
    script.slides[0].beats[0].narration =
      '阿基米德原理指出浮力 $F_{\\text{浮}} = \\rho_{\\text{液}} g V_{\\text{排}}$ 与排开液体体积成正比。';
    script.slides[0].beats[0].boardCard = {
      id: 'bc-1-1',
      kind: 'formula',
      label: '对称轴公式',
      bodyLatex: '$x = -\\frac{b}{2a}$',
      circleSnippet: '-\\frac{b}{2a}',
    };

    expect(splitCircleSnippet('$x = -\\frac{b}{2a}$', '-\\frac{b}{2a}')).toEqual({
      mode: 'callout',
      snippet: '$-\\frac{b}{2a}$',
    });

    const entry = mountPlayer(<DualModeLessonPlayer script={script} viewPolicy="student_free" />);
    const narrationEl = entry.host.querySelector('[data-testid="lesson-narration"]');
    expect(narrationEl).toBeTruthy();
    expect(narrationEl?.textContent).toContain('阿基米德原理指出浮力');
    expect(narrationEl?.querySelector('.katex')).toBeTruthy();

    const circleEl = entry.host.querySelector('[data-board-circle="true"]');
    expect(circleEl).toBeTruthy();
    expect(circleEl?.textContent).toContain('重点圈记');
    expect(circleEl?.querySelector('.katex')).toBeTruthy();

    // 学生在自由模式下自行翻到第 3 页
    const page3Btn = [...entry.host.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('第 3 页'),
    )!;
    act(() => {
      page3Btn.click();
    });
    expect(entry.host.querySelector('[data-testid="timeline-progress"]')?.textContent).toContain(
      '第 3 / 9 页',
    );

    // 教师开启 follow_teacher 且尚未下发受控 slideSeq/beatSeq 时，自动同步归位至第 1 页第 1 拍
    rerenderPlayer(entry, <DualModeLessonPlayer script={script} viewPolicy="follow_teacher" lockNavigation />);
    expect(entry.host.querySelector('[data-testid="timeline-progress"]')?.textContent).toContain(
      '节拍 1 / 2 · 第 1 / 9 页',
    );
  });
});
