/**
 * build.mjs — 模板源(templates/<kind>/{meta.json,params.json,scene.js})→ dist/{lecture,playground}/<kind>.html
 * 并生成 dist/catalog.json(种类清单 + 已构建模板的动作 / 手柄 / 预设)。
 * 用法:node tools/build.mjs [kind …]     不带参数 = 全部模板
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compose } from './regions.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const LAB = join(HERE, '..');
export const SHELL = readFileSync(join(LAB, 'shell/shell.html'), 'utf8');
export const BRIDGES = {
  lecture: readFileSync(join(LAB, 'shell/bridge-lecture.js'), 'utf8').trim(),
  playground: readFileSync(join(LAB, 'shell/bridge-playground.js'), 'utf8').trim(),
};
const PRD_KEYS = ['一句话定位', '核心误区', '单一认知动作', '交互流程', '分步揭示', '概念反馈'];

export function prdComment(meta) {
  for (const k of PRD_KEYS) if (!meta.prd?.[k]) throw new Error(`${meta.id}: PRD 缺「${k}」`);
  const lines = [
    '<!--',
    `════════ PRD · ${meta.name} ════════`,
    ...PRD_KEYS.map((k) => `${k}:\n  ${String(meta.prd[k]).replace(/\n/g, '\n  ')}`),
    '════════════════════════════════',
    '-->',
  ];
  return lines.join('\n');
}

export function metaTags(meta) {
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  if ([...String(meta.desc ?? '')].length > 40) throw new Error(`${meta.id}: desc 超 40 字`);
  return [
    `<meta name="grade" content="${esc(meta.grade)}">`,
    `<meta name="topic" content="${esc(meta.topic)}">`,
    `<meta name="difficulty" content="${esc(meta.difficulty)}">`,
    `<meta name="cognitive" content="${esc(meta.cognitive)}">`,
    `<meta name="desc" content="${esc(meta.desc)}">`,
    `<meta name="kpNodeId" content="${esc((meta.kpCodes ?? [])[0] ?? '')}">`,
    `<meta name="zkNodeId" content="${esc((meta.zkCodes ?? [])[0] ?? '')}">`,
    `<meta name="templateId" content="${esc(meta.id)}">`,
    `<title>${esc(meta.name)} · ${esc(meta.grade)}</title>`,
  ].join('\n');
}

export function buildKind(kind) {
  const dir = join(LAB, 'templates', kind);
  const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
  if (meta.id !== kind) throw new Error(`${kind}: meta.id(${meta.id})与目录名不一致`);
  const params = readFileSync(join(dir, 'params.json'), 'utf8').trim();
  JSON.parse(params);
  const scene = readFileSync(join(dir, 'scene.js'), 'utf8').trim();
  const out = {};
  for (const [shell, bridge] of Object.entries(BRIDGES)) {
    out[shell] = compose(SHELL, { PRD: prdComment(meta), META: metaTags(meta), PARAMS: params, SCENE: scene, BRIDGE: bridge });
    mkdirSync(join(LAB, 'dist', shell), { recursive: true });
    writeFileSync(join(LAB, 'dist', shell, `${kind}.html`), out[shell]);
  }
  return { meta, out };
}

export function listKinds() {
  const dir = join(LAB, 'templates');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((d) => existsSync(join(dir, d, 'meta.json'))).sort();
}

export function buildAll(kinds) {
  const list = kinds.length ? kinds : listKinds();
  // 种类清单源:根 catalog.json(由 merge-kinds 生成);没有时沿用上次 dist/catalog.json,避免只构建单个模板时丢掉其他条目
  const catalogPath = existsSync(join(LAB, 'catalog.json')) ? join(LAB, 'catalog.json') : join(LAB, 'dist', 'catalog.json');
  const catalog = existsSync(catalogPath) ? JSON.parse(readFileSync(catalogPath, 'utf8')) : { kinds: [] };
  const built = list.map((k) => buildKind(k).meta);
  for (const m of built) {
    const patch = {
      name: m.name, subject: m.subject, cognitive: m.cognitive, status: 'built',
      actions: m.actions ?? {}, handles: m.handles ?? {}, presets: m.presets ?? [],
    };
    const k = catalog.kinds.find((x) => x.id === m.id);
    if (k) Object.assign(k, patch, { kpCodes: [...new Set([...(k.kpCodes ?? []), ...(m.kpCodes ?? [])])], zkCodes: [...new Set([...(k.zkCodes ?? []), ...(m.zkCodes ?? [])])] });
    else catalog.kinds.push({ id: m.id, fits: m.fits ?? [], kpCodes: m.kpCodes ?? [], zkCodes: m.zkCodes ?? [], ...patch });
  }
  catalog.generatedAt = new Date().toISOString().slice(0, 10);
  mkdirSync(join(LAB, 'dist'), { recursive: true });
  writeFileSync(join(LAB, 'dist', 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`);
  console.log(`built ${built.length} template(s) → dist/{lecture,playground}; catalog kinds=${catalog.kinds.length}`);
  return built;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) buildAll(process.argv.slice(2));
