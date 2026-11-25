import { describe, expect, it } from 'vitest'
import { formatLibraryCandidates, libraryActionKnown, libraryCandidates, loadAnimLibrary } from '../src/assets/anim-library'
import { buildBoardUserMessage } from '../src/prompt-board'
import type { Keypoints } from '../src/recognize'
import { ANIMATION_TEMPLATES } from '../src/templates'
import { normalizeBoardScript } from '../src/validate'

/**
 * 教学动画库(labs/anim-library)接入:读库、参数校验、拼卡片、挑候选,以及剧本校验里的 library 分支。
 * 读的是仓库里真实的 labs/anim-library/src(不依赖 build)。
 */
const lib = loadAnimLibrary()!
const CIRCLE = 'math-circle-angles'

describe('loadAnimLibrary', () => {
  it('读到全部模板,每个都有步骤、参数和至少一组正确示例', () => {
    expect(lib).toBeTruthy()
    expect(lib.templates.length).toBeGreaterThanOrEqual(200)
    for (const t of lib.templates) {
      expect(t.steps.length, t.id).toBeGreaterThan(0)
      expect(t.examples.length, t.id).toBeGreaterThan(0)
    }
  })
  it('正确示例全部通过 check;乱填的参数给出中文原因', () => {
    for (const t of lib.templates) for (const ex of t.examples) expect(lib.check(t.id, ex.params), `${t.id} ${ex.name}`).toBeNull()
    expect(lib.check('math-plot-functions', { functions: 'x' })).toMatch(/数组/)
    expect(lib.check('no-such', {})).toMatch(/没有模板/)
  })
  it('目录不在时返回 null', () => {
    expect(loadAnimLibrary('/nonexistent/anim-library/src')).toBeNull()
  })
})

describe('renderCard', () => {
  const t = lib.byId.get(CIRCLE)!
  const html = lib.renderCard(CIRCLE, t.examples[0].params)
  it('自包含,带 lecture 桥', () => {
    expect(html).toMatch(/^<!DOCTYPE html>/)
    expect(html).toContain('window.lecture')
    expect(html).toContain('lecture:ready')
    expect(html).not.toMatch(/<script[^>]+src=/i)
    expect(html).not.toMatch(/<link[^>]+href=/i)
  })
  it('参数里的 </script> 被转义,不会提前截断脚本', () => {
    const out = lib.renderCard(CIRCLE, { ...t.examples[0].params, note: '</script><b>x' })
    expect(out).not.toContain('</script><b>x')
  })
  it('不存在的模板直接抛错', () => {
    expect(() => lib.renderCard('no-such', {})).toThrow()
  })
})

describe('动作名', () => {
  const t = lib.byId.get(CIRCLE)!
  it('认 step1..stepN、步骤名原文、play、reset', () => {
    expect(libraryActionKnown(t, 'step1')).toBe(true)
    expect(libraryActionKnown(t, `step${t.steps.length}`)).toBe(true)
    expect(libraryActionKnown(t, `step${t.steps.length + 1}`)).toBe(false)
    expect(libraryActionKnown(t, t.steps[0])).toBe(true)
    expect(libraryActionKnown(t, 'play')).toBe(true)
    expect(libraryActionKnown(t, 'rotate')).toBe(false)
  })
})

describe('libraryCandidates', () => {
  it('按题目文字挑出对口的模板', () => {
    const ids = (q: string) => libraryCandidates(lib, q, 6).map((t) => t.id)
    expect(ids('潜艇浸没在水中受到的浮力,阿基米德原理')).toContain('phys-buoyancy-archimedes')
    expect(ids('二次函数与 x 轴的交点,判别式')).toContain('math-func-quadratic-roots')
    expect(ids('滑轮组提升重物的机械效率')).toContain('phys-pulley')
    expect(ids('')).toEqual([])
  })
  it('候选目录写清动作名、参数和示例', () => {
    const text = formatLibraryCandidates([lib.byId.get(CIRCLE)!])
    expect(text).toContain(`### ${CIRCLE}`)
    expect(text).toContain('step1=')
    expect(text).toContain('示例 params')
  })
  it('出剧本的用户消息里带「动画库候选」', () => {
    const k: Keypoints = {
      source: { problemText: '一艘潜艇模型浸没在水中,求它受到的浮力', imageCount: 0, recognizedBy: 'test' },
      analysis: { given: [], hidden: [], find: ['浮力'], ideas: ['阿基米德原理'], marks: [] },
      outline: [{ id: 'o1', title: '求浮力', idea: 'F浮 = ρ液 g V排' }],
      takeaways: { knowledge: ['阿基米德原理'], keyPoints: [], methods: [], variants: [] },
      template: { id: 'board-steps', reason: '', confidence: 'low' }
    }
    const msg = buildBoardUserMessage({ keypoints: k, imageUrls: [] })
    expect(msg).toContain('# 动画库候选')
    expect(msg).toContain('phys-buoyancy')
  })
})

/* ---------------- 剧本校验里的 library 分支 ---------------- */

const PROBLEM = '如图,△ABC 内接于 ⊙O,∠ACB = 40°,∠OAC = 15°,求 ∠ADB 的度数。'
const ANSWER = '∠ADB = 65°。'
const EXAMPLE = lib.byId.get(CIRCLE)!.examples[0].params

function script(anim: Record<string, unknown>, names = ['step1', 'step2']): Record<string, unknown> {
  return {
    version: 2,
    title: '圆与圆周角',
    subject: 'math',
    summary: '用半径构造等腰三角形求角。',
    problem: { text: PROBLEM, images: [], answer: ANSWER },
    analysis: { given: ['∠ACB = 40°'], hidden: ['OA=OC → 等腰'], find: ['∠ADB'], ideas: ['先求 ∠OCB'], marks: [] },
    columns: [
      { id: 'c0', title: '审题', phase: 'analysis' },
      { id: 'c1', title: '第(1)问 · 求角', phase: 'solve', subq: 1 },
      { id: 'c9', title: '总结', phase: 'summary' }
    ],
    cards: [
      { id: 'k_problem', col: 'c0', kind: 'problem' },
      { id: 'k_analysis', col: 'c0', kind: 'analysis' },
      { id: 'k_anim', col: 'c1', kind: 'animation', animationId: 'a1' },
      { id: 'k_board', col: 'c1', kind: 'board', lines: [{ id: 'l1', kind: 'conclusion', text: '∠ADB = 65°' }] },
      { id: 'k_take', col: 'c9', kind: 'takeaways' }
    ],
    figures: [],
    animations: [{ id: 'a1', kind: 'html', purpose: '演示圆心角与圆周角的关系', ...anim }],
    steps: [
      {
        id: 's0', title: '审题', col: 'c0',
        flow: [
          { say: '这道题在圆里求一个圆周角。', ref: 'k_problem' },
          { do: 'reveal', target: 'analysis:given' },
          { say: '已知圆周角 ACB 是 40 度。', ref: 'analysis:given' },
          { do: 'reveal', target: 'analysis:hidden' },
          { say: '半径相等,能构造出等腰三角形。', ref: 'analysis:hidden' },
          { do: 'reveal', target: 'analysis:find' },
          { say: '要求的是角 ADB。', ref: 'analysis:find' },
          { do: 'reveal', target: 'analysis:ideas' },
          { say: '思路是先求角 OCB,再往下推。', ref: 'analysis:ideas' }
        ]
      },
      {
        id: 's1', title: '求角', col: 'c1',
        flow: [
          { do: 'reveal', target: 'k_anim' },
          { say: '看动画里这个圆周角。' },
          ...names.map((name) => ({ do: 'anim', target: 'a1', action: { type: 'do', name } })),
          { do: 'reveal', target: 'l1' },
          { say: '所以角 ADB 是 65 度。', ref: 'l1' }
        ]
      }
    ],
    takeaways: { knowledge: ['同弧的【圆周角】相等'], pitfalls: ['别漏了【等腰】'], methods: ['连【半径】造等腰'], variants: ['改问【切线】'] }
  }
}
const ctx = { problemText: PROBLEM, answerText: ANSWER, templates: ANIMATION_TEMPLATES }

describe('normalizeBoardScript · html 动画的 library', () => {
  it('模板存在、参数合法 → 保留 library 与 params', () => {
    const r = normalizeBoardScript(script({ library: CIRCLE, params: EXAMPLE }), ctx)
    expect(r.errors).toEqual([])
    expect(r.script.animations[0].library).toBe(CIRCLE)
    expect(r.script.animations[0].params).toEqual(EXAMPLE)
  })
  it('不存在的模板 → 报错进修复轮;salvage 时清掉 library 改现场生成', () => {
    const first = normalizeBoardScript(script({ library: 'no-such', params: {} }), ctx)
    expect(first.errors.some((e) => e.includes('no-such'))).toBe(true)
    const salvaged = normalizeBoardScript(script({ library: 'no-such', params: {} }), { ...ctx, salvage: true })
    expect(salvaged.script.animations[0].library).toBeUndefined()
    expect(salvaged.script.animations[0].kind).toBe('html')
    expect(salvaged.warnings.some((w) => w.includes('现场生成'))).toBe(true)
  })
  it('参数不合法 → 错误里带模板给的中文原因', () => {
    const r = normalizeBoardScript(script({ library: 'math-plot-functions', params: { functions: 'x' } }), ctx)
    expect(r.errors.some((e) => e.includes('math-plot-functions') && e.includes('数组'))).toBe(true)
  })
  it('动作名不是 stepN / 步骤名 / play → 报错;salvage 时删掉那一项', () => {
    const r = normalizeBoardScript(script({ library: CIRCLE, params: EXAMPLE }, ['step1', 'rotate']), ctx)
    expect(r.errors.some((e) => e.includes('rotate') && e.includes('step1'))).toBe(true)
    const s = normalizeBoardScript(script({ library: CIRCLE, params: EXAMPLE }, ['step1', 'step2', 'rotate']), { ...ctx, salvage: true })
    const names = s.script.steps.flatMap((st) => st.flow).filter((f: any) => f.do === 'anim').map((f: any) => f.action.name)
    expect(names).not.toContain('rotate')
  })
  it('没填 library 的 html 动画照旧现场生成,动作名随意', () => {
    const r = normalizeBoardScript(script({}, ['rotate', 'showProof']), ctx)
    expect(r.errors).toEqual([])
    expect(r.script.animations[0].library).toBeUndefined()
  })
})
