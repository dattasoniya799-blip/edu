import { describe, expect, it } from 'vitest'
import { compose, extractRegions, instanceShellDiff, REGION_NAMES, shellDiff } from '../src/assets/shell-regions'

const shell = `<!DOCTYPE html>
<!-- PRD:BEGIN -->
{{PRD}}
<!-- PRD:END -->
<html><head>
<!-- META:BEGIN -->
{{META}}
<!-- META:END -->
</head><body>
<!-- PARAMS:BEGIN -->
<script id="params">window.__params = {{PARAMS}};</script>
<!-- PARAMS:END -->
<!-- SCENE:BEGIN -->
<script>
{{SCENE}}
</script>
<!-- SCENE:END -->
<script>RUNTIME</script>
<!-- BRIDGE:BEGIN -->
<script>
{{BRIDGE}}
</script>
<!-- BRIDGE:END -->
</body></html>`
const parts = { PRD: '<!-- 一句话定位:x -->', META: '<meta name="topic" content="t">', PARAMS: '{"k":1}', SCENE: 'window.__scene={}', BRIDGE: '/*b*/' }

describe('shell-regions', () => {
  it('compose → extract 往返一致', () => {
    const html = compose(shell, parts)
    const got = extractRegions(html)
    for (const n of REGION_NAMES) expect(got[n], n).toBe(parts[n])
  })

  it('只改 SCENE/PARAMS 的实例通过壳 diff;改了壳或桥不通过', () => {
    const html = compose(shell, parts)
    const inst = html.replace('window.__scene={}', 'window.__scene={a:1}').replace('{"k":1}', '{"k":2}')
    expect(shellDiff(shell, inst, parts.BRIDGE)).toEqual([])
    const broken = html.replace('RUNTIME', 'RUNTIME;hack()')
    expect(shellDiff(shell, broken, parts.BRIDGE).length).toBe(1)
    const noBridge = html.replace('/*b*/', '/*x*/')
    expect(shellDiff(shell, noBridge, parts.BRIDGE).length).toBe(1)
  })

  it('缺区报错', () => {
    expect(() => extractRegions('<html></html>')).toThrow(/PRD/)
  })

  it('两份完整 HTML 只改四区通过 instanceShellDiff,改壳不过', () => {
    const html = compose(shell, parts)
    const inst = html.replace('window.__scene={}', 'window.__scene={a:1}')
    expect(instanceShellDiff(html, inst)).toEqual([])
    expect(instanceShellDiff(html, html.replace('RUNTIME', 'HACK'))).toEqual([
      '壳被改动:PRD/META/PARAMS/SCENE 四区之外的内容与模板不一致'
    ])
  })
})
