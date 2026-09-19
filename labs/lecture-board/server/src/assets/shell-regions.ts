/**
 * 与 labs/anim-templates/tools/regions.mjs 同逻辑的 TS 版:
 * 四个可改区(PRD / META / PARAMS / SCENE)+ 桥区(BRIDGE)的提取与组装。
 * 壳 = 去掉这些区之后剩下的一切;实例与模板的壳必须逐字节相同。
 */
export const REGION_NAMES = ['PRD', 'META', 'PARAMS', 'SCENE', 'BRIDGE'] as const
export type RegionName = (typeof REGION_NAMES)[number]
export type RegionMap = Record<RegionName, string>

const mark = (n: string, k: 'BEGIN' | 'END') => `<!-- ${n}:${k} -->`

export function extractRegions(html: string): RegionMap {
  const out = {} as RegionMap
  for (const n of REGION_NAMES) {
    const begin = mark(n, 'BEGIN')
    const a = html.indexOf(begin)
    const b = html.indexOf(mark(n, 'END'))
    if (a < 0 || b < 0 || b < a) throw new Error(`缺少 ${n} 区标记`)
    let inner = html.slice(a + begin.length, b).replace(/^\n/, '').replace(/\n$/, '')
    if (n === 'PARAMS') inner = inner.replace(/^<script id="params">window\.__params = /, '').replace(/;<\/script>$/, '')
    if (n === 'SCENE' || n === 'BRIDGE') inner = inner.replace(/^<script>\n?/, '').replace(/\n?<\/script>$/, '')
    out[n] = inner
  }
  return out
}

export function compose(shell: string, parts: Partial<RegionMap>): string {
  let html = shell
  for (const n of REGION_NAMES) html = html.replace(`{{${n}}}`, () => parts[n] ?? '')
  return html
}

/** 实例是否只改了四区:用实例的四区 + 期望的桥重新组装,应与实例逐字节相同 */
export function shellDiff(shell: string, instanceHtml: string, expectedBridge: string): string[] {
  let regions: RegionMap
  try {
    regions = extractRegions(instanceHtml)
  } catch (e) {
    return [String((e as Error).message)]
  }
  const issues: string[] = []
  if (regions.BRIDGE !== expectedBridge) issues.push('BRIDGE 区被改动(桥接代码必须与模板一致)')
  const rebuilt = compose(shell, { ...regions, BRIDGE: expectedBridge })
  if (issues.length === 0 && rebuilt !== instanceHtml) issues.push('壳被改动:PRD/META/PARAMS/SCENE 四区之外的内容与模板不一致')
  return issues
}

const EDITABLE = ['PRD', 'META', 'PARAMS', 'SCENE'] as const

/** 把四个可改区掏空,剩下的就是壳(含标记与 BRIDGE) */
export function stripEditable(html: string): string {
  let out = html
  for (const n of EDITABLE) {
    const begin = mark(n, 'BEGIN')
    const end = mark(n, 'END')
    const a = out.indexOf(begin)
    const b = out.indexOf(end)
    if (a < 0 || b < 0 || b < a) throw new Error(`缺少 ${n} 区标记`)
    out = out.slice(0, a + begin.length) + out.slice(b)
  }
  return out
}

/**
 * 两份已组装的完整 HTML(模板产物 vs 生成物)是否只差四区。
 * 讲题白板走这条:起点是 dist/lecture/<kind>.html,不是带 {{槽位}} 的源壳。
 */
export function instanceShellDiff(templateHtml: string, instanceHtml: string): string[] {
  try {
    if (stripEditable(templateHtml) !== stripEditable(instanceHtml)) {
      return ['壳被改动:PRD/META/PARAMS/SCENE 四区之外的内容与模板不一致']
    }
    return []
  } catch (e) {
    return [String((e as Error).message)]
  }
}
