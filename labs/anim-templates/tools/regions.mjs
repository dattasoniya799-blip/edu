/**
 * 四个可改区(PRD / META / PARAMS / SCENE)+ 桥区(BRIDGE)的提取与组装。
 * 壳 = 去掉这些区之后剩下的一切;实例与模板的壳必须逐字节相同(shellDiff)。
 */
export const REGION_NAMES = ['PRD', 'META', 'PARAMS', 'SCENE', 'BRIDGE'];
const mark = (n, k) => `<!-- ${n}:${k} -->`;

export function extractRegions(html) {
  const out = {};
  for (const n of REGION_NAMES) {
    const begin = mark(n, 'BEGIN');
    const a = html.indexOf(begin);
    const b = html.indexOf(mark(n, 'END'));
    if (a < 0 || b < 0 || b < a) throw new Error(`缺少 ${n} 区标记`);
    let inner = html.slice(a + begin.length, b).replace(/^\n/, '').replace(/\n$/, '');
    if (n === 'PARAMS') inner = inner.replace(/^<script id="params">window\.__params = /, '').replace(/;<\/script>$/, '');
    if (n === 'SCENE' || n === 'BRIDGE') inner = inner.replace(/^<script>\n?/, '').replace(/\n?<\/script>$/, '');
    out[n] = inner;
  }
  return out;
}

export function compose(shell, parts) {
  let html = shell;
  for (const n of REGION_NAMES) html = html.replace(`{{${n}}}`, () => parts[n] ?? '');
  return html;
}

/** 实例是否只改了四区:用实例的四区 + 期望的桥重新组装,应与实例逐字节相同 */
export function shellDiff(shell, instanceHtml, expectedBridge) {
  let regions;
  try {
    regions = extractRegions(instanceHtml);
  } catch (e) {
    return [String(e.message)];
  }
  const issues = [];
  if (regions.BRIDGE !== expectedBridge) issues.push('BRIDGE 区被改动(桥接代码必须与模板一致)');
  const rebuilt = compose(shell, { ...regions, BRIDGE: expectedBridge });
  if (issues.length === 0 && rebuilt !== instanceHtml) issues.push('壳被改动:PRD/META/PARAMS/SCENE 四区之外的内容与模板不一致');
  return issues;
}
