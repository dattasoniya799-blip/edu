import test from 'node:test';
import assert from 'node:assert/strict';
import { extractRegions, compose, shellDiff, REGION_NAMES } from './regions.mjs';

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
</body></html>`;
const parts = { PRD: '<!-- 一句话定位:x -->', META: '<meta name="topic" content="t">', PARAMS: '{"k":1}', SCENE: 'window.__scene={}', BRIDGE: '/*b*/' };

test('compose → extract 往返一致', () => {
  const html = compose(shell, parts);
  const got = extractRegions(html);
  for (const n of REGION_NAMES) assert.equal(got[n], parts[n], n);
});

test('只改 SCENE/PARAMS 的实例通过壳 diff;改了壳或桥不通过', () => {
  const html = compose(shell, parts);
  const inst = html.replace('window.__scene={}', 'window.__scene={a:1}').replace('{"k":1}', '{"k":2}');
  assert.deepEqual(shellDiff(shell, inst, parts.BRIDGE), []);
  const broken = html.replace('RUNTIME', 'RUNTIME;hack()');
  assert.equal(shellDiff(shell, broken, parts.BRIDGE).length, 1);
  const noBridge = html.replace('/*b*/', '/*x*/');
  assert.equal(shellDiff(shell, noBridge, parts.BRIDGE).length, 1);
});

test('缺区报错', () => {
  assert.throws(() => extractRegions('<html></html>'), /PRD/);
});
