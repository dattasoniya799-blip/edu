import { describe, expect, it } from 'vitest';
import type { UnifiedLessonScriptDto } from '@jingyun/contracts';
import { LIVE_LAB_REGISTRY } from '../DualModeLessonPlayer';
import {
  DEFAULT_MAX_NARRATION_CHARS,
  KNOWN_LIVE_LAB_TEMPLATE_IDS,
  inspectDualScriptIssues,
} from '../script-issues';

function createCleanScript(): UnifiedLessonScriptDto {
  return {
    version: 1,
    kind: 'kp_lesson',
    source: 'llm',
    title: '一次函数图象与性质精讲',
    subject: '数学',
    kpCode: 'MATH-KB-12-02-K01',
    kpName: '一次函数及其图象与性质',
    defaultSkin: 'academic',
    slides: [
      {
        seq: 1,
        template: 'hook_prereq',
        title: '从匀速行走认识一次函数',
        boardColumnTitle: '一、生活引入',
        blocks: [
          {
            id: 's1-b1',
            revealAtBeat: 0,
            label: '生活情境',
            bodyLatex: '路程与时间满足 $y = 2x + 3$，每增加 $1$ 秒前进 $2$ 米。',
            tone: 'primary',
          },
          {
            id: 's1-b2',
            revealAtBeat: 1,
            label: '参数含义',
            bodyLatex: '$k$ 决定倾斜方向与陡缓，$b$ 决定与 $y$ 轴交点。',
            tone: 'green',
          },
        ],
        beats: [
          {
            seq: 1,
            narration: '先观察行程表里的线性变化规律，设初始时间 $t_1$、绳子拉力 $T_1$ 均不受影响。',
            focusBlockId: 's1-b1',
            guideStyle: 'circle',
            boardCard: {
              id: 'bc-1-1',
              kind: 'heading',
              label: '情境抽象',
              bodyLatex: '$y = 2x + 3$',
            },
          },
          {
            seq: 2,
            narration: '抓住常数 $k$ 与截距 $b$ 各自控制直线图象的几何特征。',
            focusBlockId: 's1-b2',
            guideStyle: 'accent_bar',
            boardCard: {
              id: 'bc-1-2',
              kind: 'formula',
              label: '参数意义',
              bodyLatex: '$k \\neq 0$ 管增减，$b$ 管上下平移',
            },
          },
        ],
      },
      {
        seq: 2,
        template: 'split_live_lab',
        title: '参数变化动态联动',
        boardColumnTitle: '二、图像演示',
        anim: {
          templateId: 'math-linear-function',
          title: '一次函数动态实验室',
          stepByBeat: ['init'],
        },
        blocks: [
          {
            id: 's2-b1',
            revealAtBeat: 0,
            label: '观察要点',
            bodyLatex: '调节滑块改变 $k$ 与 $b$，观察直线经过的象限变化。',
            tone: 'primary',
          },
        ],
        beats: [
          {
            seq: 1,
            narration: '拖动参数滑块，直观看清直线随斜率和截距变化的走势。',
            focusBlockId: 's2-b1',
            guideStyle: 'laser',
            boardCard: {
              id: 'bc-2-1',
              kind: 'points',
              label: '象限规律',
              bodyLatex: '$k>0$ 左低右高，$k<0$ 左高右低',
            },
          },
        ],
      },
    ],
  };
}

describe('inspectDualScriptIssues', () => {
  it('与 DualModeLessonPlayer 的 LIVE_LAB_REGISTRY 模板注册键完全同步', () => {
    const registryKeys = new Set(Object.keys(LIVE_LAB_REGISTRY));
    expect(KNOWN_LIVE_LAB_TEMPLATE_IDS).toEqual(registryKeys);
  });

  it('规范剧本返回 ok: true 且 0 缺陷', () => {
    const report = inspectDualScriptIssues(createCleanScript());
    expect(report).toEqual({
      ok: true,
      errorCount: 0,
      warningCount: 0,
      items: [],
    });
  });

  it('检测 empty-slides（error）：slides 为空数组', () => {
    const script = createCleanScript();
    script.slides = [];

    const report = inspectDualScriptIssues(script);
    expect(report.ok).toBe(false);
    expect(report.errorCount).toBe(1);
    expect(report.warningCount).toBe(0);
    expect(report.items[0].code).toBe('empty-slides');
    expect(report.items[0].severity).toBe('error');
  });

  it('检测 empty-narration（error）：空白或空字符串旁白', () => {
    const script = createCleanScript();
    script.slides[0].beats[0].narration = '   \n\t  ';

    const report = inspectDualScriptIssues(script);
    expect(report.ok).toBe(false);
    expect(report.errorCount).toBe(1);
    expect(report.items[0]).toMatchObject({
      code: 'empty-narration',
      severity: 'error',
      slideSeq: 1,
      beatSeq: 1,
    });
  });

  it('检测 overlong-narration（warning）：默认 180 字与自定义阈值', () => {
    const script = createCleanScript();
    // 恰好 180 字不告警
    script.slides[0].beats[0].narration = '讲'.repeat(DEFAULT_MAX_NARRATION_CHARS);
    expect(inspectDualScriptIssues(script).warningCount).toBe(0);

    // 181 字触发告警
    script.slides[0].beats[0].narration = '讲'.repeat(DEFAULT_MAX_NARRATION_CHARS + 1);
    const report = inspectDualScriptIssues(script);
    expect(report.ok).toBe(true);
    expect(report.errorCount).toBe(0);
    expect(report.warningCount).toBe(1);
    expect(report.items[0]).toMatchObject({
      code: 'overlong-narration',
      severity: 'warning',
      slideSeq: 1,
      beatSeq: 1,
    });
    expect(report.items[0].message).toContain('单拍旁白偏长，建议拆拍以守「每拍一个想法」');

    // 自定义阈值 20 字
    const custom = inspectDualScriptIssues(createCleanScript(), { maxNarrationChars: 20 });
    expect(custom.items.some((i) => i.code === 'overlong-narration')).toBe(true);
  });

  it('检测 empty-board（error）：页面无内容块或节拍板书卡片缺少标题或正文', () => {
    // 1) 页面无 blocks
    const noBlocksScript = createCleanScript();
    noBlocksScript.slides[0].blocks = [];
    noBlocksScript.slides[0].beats[0].focusBlockId = null;
    noBlocksScript.slides[0].beats[1].focusBlockId = null;

    const r1 = inspectDualScriptIssues(noBlocksScript);
    expect(r1.ok).toBe(false);
    expect(r1.errorCount).toBe(1);
    expect(r1.items[0]).toMatchObject({
      code: 'empty-board',
      severity: 'error',
      slideSeq: 1,
    });

    // 2) boardCard 的 label 和 bodyLatex 同时为空
    const emptyCardScript = createCleanScript();
    emptyCardScript.slides[0].beats[1].boardCard = {
      id: 'bc-empty',
      kind: 'points',
      label: '   ',
      bodyLatex: '',
    };

    const r2 = inspectDualScriptIssues(emptyCardScript);
    expect(r2.ok).toBe(false);
    expect(r2.errorCount).toBe(1);
    expect(r2.items[0]).toMatchObject({
      code: 'empty-board',
      severity: 'error',
      slideSeq: 1,
      beatSeq: 2,
    });

    // 3) 缺少 boardCard.bodyLatex（仅保留 label）→ error，与后端 validateUnifiedScript 保持一致
    const missingBodyScript = createCleanScript();
    missingBodyScript.slides[0].beats[1].boardCard.bodyLatex = '   ';
    const r3 = inspectDualScriptIssues(missingBodyScript);
    expect(r3.ok).toBe(false);
    expect(r3.errorCount).toBe(1);
    expect(r3.items[0]).toMatchObject({
      code: 'empty-board',
      severity: 'error',
      slideSeq: 1,
      beatSeq: 2,
    });

    // 4) 缺少 boardCard.label（仅保留 bodyLatex）→ error
    const missingLabelScript = createCleanScript();
    missingLabelScript.slides[0].beats[1].boardCard.label = '';
    const r4 = inspectDualScriptIssues(missingLabelScript);
    expect(r4.ok).toBe(false);
    expect(r4.errorCount).toBe(1);
    expect(r4.items[0]).toMatchObject({
      code: 'empty-board',
      severity: 'error',
      slideSeq: 1,
      beatSeq: 2,
    });
  });

  it('检测 dangling-focus（error）：focusBlockId 指向本页不存在的内容块', () => {
    const script = createCleanScript();
    script.slides[0].beats[1].focusBlockId = 's1-b999';

    const report = inspectDualScriptIssues(script);
    expect(report.ok).toBe(false);
    expect(report.errorCount).toBe(1);
    expect(report.items[0]).toMatchObject({
      code: 'dangling-focus',
      severity: 'error',
      slideSeq: 1,
      beatSeq: 2,
    });
    expect(report.items[0].message).toContain('s1-b999');

    // focusBlockId 为 null / undefined 不触发
    script.slides[0].beats[1].focusBlockId = null;
    expect(inspectDualScriptIssues(script).items).toHaveLength(0);
  });

  it('检测 unknown-live-lab（warning）：split_live_lab 缺少或未注册 templateId', () => {
    // 1) 未注册模板 ID
    const unknownScript = createCleanScript();
    unknownScript.slides[1].anim = {
      templateId: 'phys-quantum-teleport',
      title: '未注册微实验',
    };

    const r1 = inspectDualScriptIssues(unknownScript);
    expect(r1.ok).toBe(true);
    expect(r1.warningCount).toBe(1);
    expect(r1.items[0]).toMatchObject({
      code: 'unknown-live-lab',
      severity: 'warning',
      slideSeq: 2,
    });
    expect(r1.items[0].message).toContain('phys-quantum-teleport');

    // 2) anim 缺失
    const missingAnimScript = createCleanScript();
    missingAnimScript.slides[1].anim = null;
    const r2 = inspectDualScriptIssues(missingAnimScript);
    expect(r2.warningCount).toBe(1);
    expect(r2.items[0].code).toBe('unknown-live-lab');

    // 3) 自定义 knownLabIds 放行新模板
    const r3 = inspectDualScriptIssues(unknownScript, {
      knownLabIds: new Set(['phys-quantum-teleport']),
    });
    expect(r3.warningCount).toBe(0);
  });

  it('检测 internal-id-leak（warning）：泄漏内部字段名、母版代码或上下文模板编号，不误报理化变量', () => {
    const script = createCleanScript();
    script.slides[0].beats[0].narration = '接下来进入 T1 模板环节，核对 kpNodeId 与 focusBlockId。';
    script.slides[1].beats[0].narration = '这一页使用 SPLIT_LIVE_LAB 母版做演示。';

    const report = inspectDualScriptIssues(script);
    expect(report.ok).toBe(true);
    expect(report.errorCount).toBe(0);
    expect(report.warningCount).toBe(2);
    expect(report.items[0]).toMatchObject({
      code: 'internal-id-leak',
      severity: 'warning',
      slideSeq: 1,
      beatSeq: 1,
    });
    expect(report.items[0].message).toContain('kpNodeId');
    expect(report.items[0].message).toContain('focusBlockId');
    expect(report.items[0].message).toContain('T1');
    expect(report.items[1]).toMatchObject({
      code: 'internal-id-leak',
      severity: 'warning',
      slideSeq: 2,
      beatSeq: 1,
    });
    expect(report.items[1].message).toContain('SPLIT_LIVE_LAB');

    // 理化变量：温度T1升高到T2、拉力T1增大，以及 T9/T10/小写 t1/LaTeX 下标均不误报（0 告警）
    const physicsScript = createCleanScript();
    physicsScript.slides[0].beats[0].narration =
      '温度T1升高到T2、拉力T1增大；记录时刻 t1 与 T9、T10 号节点，绳子拉力 $T_1$ 与 $T_2$ 平衡。';
    physicsScript.slides[0].blocks[0].bodyLatex = '气体温度T1升高到T2时压强同步增大，绳子拉力T1随之变化。';
    physicsScript.slides[0].beats[0].boardCard.bodyLatex = '温度T1升高到T2，拉力T1增大';
    const physicsReport = inspectDualScriptIssues(physicsScript);
    expect(physicsReport.warningCount).toBe(0);
    expect(physicsReport.items).toHaveLength(0);

    // 上下文模板词「按 T3 模板讲」准确告警
    const tplContextScript = createCleanScript();
    tplContextScript.slides[0].beats[0].narration = '这一步按 T3 模板讲清楚受力分析。';
    const tplReport = inspectDualScriptIssues(tplContextScript);
    expect(tplReport.ok).toBe(true);
    expect(tplReport.warningCount).toBe(1);
    expect(tplReport.items[0]).toMatchObject({
      code: 'internal-id-leak',
      severity: 'warning',
      slideSeq: 1,
      beatSeq: 1,
    });
    expect(tplReport.items[0].message).toContain('T3 模板');

    // 扫描 blocks[].bodyLatex、boardCard.label 与 boardCard.bodyLatex 内部标识泄漏
    const extendedScanScript = createCleanScript();
    extendedScanScript.slides[0].blocks[0].bodyLatex = '这里误写入了 focusBlockId 与 模板: T4。';
    extendedScanScript.slides[0].beats[1].boardCard.label = 'T2 母版要点';
    extendedScanScript.slides[1].beats[0].boardCard.bodyLatex = '直接输出 boardCard 结构';
    const extendedReport = inspectDualScriptIssues(extendedScanScript);
    expect(extendedReport.ok).toBe(true);
    expect(extendedReport.errorCount).toBe(0);
    expect(extendedReport.warningCount).toBe(3);
    expect(extendedReport.items[0]).toMatchObject({
      code: 'internal-id-leak',
      severity: 'warning',
      slideSeq: 1,
    });
    expect(extendedReport.items[0].beatSeq).toBeUndefined();
    expect(extendedReport.items[0].message).toContain('focusBlockId');
    expect(extendedReport.items[0].message).toContain('模板: T4');
    expect(extendedReport.items[1]).toMatchObject({
      code: 'internal-id-leak',
      severity: 'warning',
      slideSeq: 1,
      beatSeq: 2,
    });
    expect(extendedReport.items[1].message).toContain('T2 母版');
    expect(extendedReport.items[2]).toMatchObject({
      code: 'internal-id-leak',
      severity: 'warning',
      slideSeq: 2,
      beatSeq: 1,
    });
    expect(extendedReport.items[2].message).toContain('boardCard');
  });

  it('同时汇总多项错误与建议并准确统计 errorCount / warningCount / ok', () => {
    const script = createCleanScript();
    script.slides[0].beats[0].focusBlockId = 'missing-block';
    script.slides[0].beats[1].narration = '先按 T2 模板观察：' + '要'.repeat(185);
    script.slides[1].anim = { templateId: 'unregistered-lab', title: '未知实验' };

    const report = inspectDualScriptIssues(script);
    expect(report.ok).toBe(false);
    expect(report.errorCount).toBe(1);
    expect(report.warningCount).toBe(3);
    expect(report.items.map((i) => i.code)).toEqual([
      'dangling-focus',
      'overlong-narration',
      'internal-id-leak',
      'unknown-live-lab',
    ]);
  });
});
