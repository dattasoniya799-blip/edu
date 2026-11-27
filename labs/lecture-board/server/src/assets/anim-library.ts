/**
 * 教学动画库(labs/anim-library)接入讲题白板。
 *
 * 动画库是 232 个参数化模板:画法、布局、计算、分步都写在模板里,用的时候只填参数。
 * 白板里的用法:剧本给 html 动画填 `library`(模板 id)+ `params`,服务端不再让模型现写 HTML,
 * 而是把「公共库 + 这一个模板 + 参数 + lecture 桥」拼成一张自包含卡片,web 端按普通 html 卡播放。
 *  - 动作名:step1 … stepN(第几步,1 起,带动画画到该步)、play(从头连播)、reset(回到第 1 步);
 *    也接受模板自己的步骤名原文。不认识的名字静默忽略(html 卡的约定)。
 *  - 参数校验用的是模板自己的 check(与浏览器里同一段代码,在 vm 里跑),错误是一句中文说明,
 *    直接进校验报告 / 修复轮。
 *
 * 只读 labs/anim-library/src,不依赖它的 dist(不用先 build)。目录不在时一切退化为「没有动画库」。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

export const ANIM_LIBRARY_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../../../anim-library/src')

export interface LibraryParam {
  key: string
  label: string
  type: 'number' | 'enum' | 'bool' | 'json'
  desc?: string
  optional?: boolean
  min?: number
  max?: number
  step?: number
  unit?: string
  values?: unknown[]
  names?: string[]
}

export interface LibraryTemplate {
  id: string
  subject: string
  module: string
  title: string
  desc: string
  kps: string[]
  steps: string[]
  params: LibraryParam[]
  /** 模板自带的正确示例(不含故意填错的那几组) */
  examples: { name: string; params: Record<string, unknown> }[]
}

export interface AnimLibrary {
  templates: LibraryTemplate[]
  byId: Map<string, LibraryTemplate>
  /** 参数校验:null 表示合法,否则是一句中文说明 */
  check(id: string, params: unknown): string | null
  /** 拼一张自包含的白板动画卡(lecture 桥) */
  renderCard(id: string, params: Record<string, unknown>): string
}

interface RawTemplate {
  id: string
  subject: string
  module: string
  title: string
  desc?: string
  kps: string[]
  stepNames: string[]
  params: LibraryParam[]
  presets: { name: string; p: Record<string, unknown>; bad?: boolean }[]
}
interface JyGlobal {
  templates: RawTemplate[]
  byId: Record<string, RawTemplate>
  check(t: RawTemplate, P: unknown): string | null
}

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

let cached: { dir: string; lib: AnimLibrary | null } | null = null

/** 读动画库(按目录缓存);目录不在或读坏了返回 null */
export function loadAnimLibrary(dir: string = ANIM_LIBRARY_DIR): AnimLibrary | null {
  if (cached && cached.dir === dir) return cached.lib
  let lib: AnimLibrary | null = null
  try {
    lib = readLibrary(dir)
  } catch (error) {
    console.warn(`[anim-library] 读取失败,当作没有动画库:${(error as Error).message}`)
  }
  cached = { dir, lib }
  return lib
}

function readLibrary(dir: string): AnimLibrary | null {
  if (!existsSync(join(dir, 'jy.js'))) return null
  const jsSource = readFileSync(join(dir, 'jy.js'), 'utf8')
  const cssSource = readFileSync(join(dir, 'jy.css'), 'utf8')
  const code = new Map<string, string>()
  const tplRoot = join(dir, 'templates')
  for (const sub of readdirSync(tplRoot).sort()) {
    const subDir = join(tplRoot, sub)
    if (!statSync(subDir).isDirectory()) continue
    for (const f of readdirSync(subDir).sort()) if (f.endsWith('.js')) code.set(f.slice(0, -3), readFileSync(join(subDir, f), 'utf8'))
  }

  // 公共库和模板在 register 时只登记、不画图,不碰 document,可以在一个空的 vm 里跑
  const ctx: Record<string, unknown> = { console, matchMedia: () => ({ matches: false }) }
  ctx.window = ctx
  vm.createContext(ctx)
  vm.runInContext(jsSource, ctx, { filename: 'anim-library/jy.js' })
  for (const [id, src] of code) vm.runInContext(src, ctx, { filename: `anim-library/templates/${id}.js` })
  const JY = ctx.JY as JyGlobal

  let order: string[] = []
  try {
    order = JSON.parse(readFileSync(join(dir, 'order.json'), 'utf8')) as string[]
  } catch {
    /* 没有 order.json 就按注册顺序 */
  }
  const rank = new Map(order.map((id, i) => [id, i]))
  const raws = [...JY.templates].sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9))

  const templates: LibraryTemplate[] = raws.map((t) => ({
    id: t.id,
    subject: t.subject,
    module: t.module,
    title: t.title,
    desc: t.desc ?? '',
    kps: plain(t.kps),
    steps: plain(t.stepNames),
    params: t.params.map((p) =>
      plain(
        Object.fromEntries(
          (['key', 'label', 'type', 'desc', 'optional', 'min', 'max', 'step', 'unit', 'values', 'names'] as const)
            .filter((k) => p[k] != null)
            .map((k) => [k, p[k]])
        ) as unknown as LibraryParam
      )
    ),
    examples: t.presets.filter((p) => !p.bad).map((p) => ({ name: p.name, params: plain(p.p) }))
  }))
  const byId = new Map(templates.map((t) => [t.id, t]))

  return {
    templates,
    byId,
    check(id, params) {
      const raw = JY.byId[id]
      if (!raw) return `动画库里没有模板「${id}」`
      try {
        // 跨 realm 传对象:转成 vm 里的普通 JSON,模板里的 Array.isArray 才认
        const parse = vm.runInContext('JSON.parse', ctx) as (s: string) => unknown
        return JY.check(raw, parse(JSON.stringify(params ?? null)))
      } catch (error) {
        return `参数检查出错:${(error as Error).message}`
      }
    },
    renderCard(id, params) {
      const src = code.get(id)
      if (!src || !byId.has(id)) throw new Error(`动画库里没有模板「${id}」`)
      return cardHtml({ css: cssSource, js: jsSource, template: src, id, params })
    }
  }
}

/** 放进 <script> 的 JSON:把 < 转义掉,免得参数里出现 </script> */
const scriptJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c')

/** 卡片里只要舞台:字幕、步骤条、右栏都藏掉(讲解由白板旁白负责),舞台铺满 iframe */
const CARD_CSS = `
html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#FBFCFA}
#root{width:100%;height:100%}
#root .jy-work{display:block;height:100%}
#root .jy-left{height:100%;gap:0}
#root .jy-cap,#root .jy-bar,#root .jy-right{display:none}
#root .jy-stage{height:100%;border:0;border-radius:0}
#root .jy-stage svg{width:100%;height:100%}
`

const BRIDGE = `
(function(){
  "use strict";
  var post = function(m){ try { parent.postMessage(m, "*"); } catch (e) {} };
  try {
    var T = JY.byId[__ID], P = __PARAMS;
    if (!T) throw new Error("动画库里没有模板 " + __ID);
    var root = document.getElementById("root");
    var player = JY.createPlayer(root, { bare: true, skin: "paper" });
    player.load(T, P);
    var err = player.show(P, 0);
    if (err) throw new Error(err);
    var n = T.stepNames.length;
    var stepOf = function(name){
      name = String(name == null ? "" : name).trim();
      var m = /^step\\s*(\\d+)$/i.exec(name);
      if (m) return Math.max(0, Math.min(n - 1, +m[1] - 1));
      var i = T.stepNames.indexOf(name);
      return i >= 0 ? i : -1;
    };
    window.lecture = {
      do: function(name){
        if (name === "play"){ player.go(0, false); root.querySelector(".jy-ctrl .primary").click(); return; }
        if (name === "reset"){ player.pause(); player.go(0, false); return; }
        var s = stepOf(name); if (s < 0) return;
        player.pause(); player.go(s, true);
      },
      unlock: function(){},
      reset: function(){ player.pause(); player.go(0, false); }
    };
    addEventListener("message", function(e){
      var d = e.data || {};
      if (d.type === "lecture:do") window.lecture.do(d.name, d.params);
      if (d.type === "lecture:unlock") window.lecture.unlock(d.params);
      if (d.type === "lecture:reset") window.lecture.reset();
    });
    post({ type: "lecture:ready" });
  } catch (e) {
    post({ type: "lecture:error", message: String(e && e.message || e) });
  }
})();
`

function cardHtml(o: { css: string; js: string; template: string; id: string; params: Record<string, unknown> }): string {
  return [
    '<!DOCTYPE html>',
    '<html lang="zh-CN"><head><meta charset="utf-8">',
    `<style>${o.css}${CARD_CSS}</style>`,
    '</head><body><div id="root"></div>',
    `<script>${o.js}</script>`,
    `<script>${o.template}</script>`,
    `<script>var __ID = ${scriptJson(o.id)}, __PARAMS = ${scriptJson(o.params)};${BRIDGE}</script>`,
    '</body></html>'
  ].join('\n')
}

/* ------------------------------------------------------------------ */
/* 给出剧本的模型挑候选:按要点卡文字与模板的标题、模块、知识点、说明的字面重合度排序 */

const bigrams = (s: string): string[] => {
  const t = String(s ?? '').replace(/[\s,，。、;；:：()（）「」【】\-—·/|]+/g, ' ')
  const out: string[] = []
  for (const w of t.split(' ')) for (let i = 0; i + 1 < w.length; i++) out.push(w.slice(i, i + 2))
  return out
}

/** 挑出与这道题最相关的 n 个模板(没有任何字面重合的不要) */
export function libraryCandidates(lib: AnimLibrary, text: string, n = 8): LibraryTemplate[] {
  const query = new Set(bigrams(text))
  if (!query.size) return []
  const scored = lib.templates.map((t) => {
    const strong = new Set(bigrams([t.title, t.module, ...t.kps].join(' ')))
    const weak = new Set(bigrams(t.desc))
    let s = 0
    for (const g of strong) if (query.has(g)) s += 2
    for (const g of weak) if (query.has(g) && !strong.has(g)) s += 0.5
    return { t, s: s / Math.sqrt(strong.size + weak.size / 4 + 4) }
  })
  return scored
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.t)
}

function paramLine(p: LibraryParam): string {
  const head = `- ${p.key}(${p.label}${p.optional ? ',可选' : ''})`
  if (p.type === 'number') return `${head}:数,${p.min}..${p.max}${p.unit ? ` ${p.unit}` : ''}${p.desc ? `;${p.desc}` : ''}`
  if (p.type === 'enum') {
    const vals = (p.values ?? []).map((v, i) => `${JSON.stringify(v)}${p.names?.[i] && p.names[i] !== String(v) ? `=${p.names[i]}` : ''}`)
    return `${head}:取 ${vals.join(' | ')}${p.desc ? `;${p.desc}` : ''}`
  }
  if (p.type === 'bool') return `${head}:true/false${p.desc ? `;${p.desc}` : ''}`
  return `${head}:${p.desc ?? 'JSON'}`
}

/** 候选目录(进出剧本的用户消息) */
export function formatLibraryCandidates(list: LibraryTemplate[]): string {
  return list
    .map((t) =>
      [
        `### ${t.id} · ${t.title}(${t.subject} · ${t.module})`,
        `演示什么:${t.desc}`,
        `动作名:${t.steps.map((s, i) => `step${i + 1}=${s}`).join(' | ')}`,
        'params:',
        ...t.params.map(paramLine),
        t.examples[0] ? `示例 params(${t.examples[0].name}):${JSON.stringify(t.examples[0].params)}` : ''
      ]
        .filter(Boolean)
        .join('\n')
    )
    .join('\n\n')
}

/** 某个动作名在这个模板里是否认得(step1..stepN / 步骤名原文 / play / reset) */
export function libraryActionKnown(t: LibraryTemplate, name: string): boolean {
  const s = String(name ?? '').trim()
  if (s === 'play' || s === 'reset') return true
  const m = /^step\s*(\d+)$/i.exec(s)
  if (m) return +m[1] >= 1 && +m[1] <= t.steps.length
  return t.steps.includes(s)
}
