/**
 * merge-kinds.mjs — 汇总 Sonnet 的分类产出 docs/classify/out/<subj>_chNN.json → catalog.json(kinds[])+ docs/种类清单-<学科>.md。
 * 校验:zk_code 存在;need / cognitive 取值合法;need=yes 必有 kind_id。已构建模板(dist/catalog.json status=built)的信息保留。
 * 用法:KG_DIR=<data/knowledge-graphs> node tools/merge-kinds.mjs
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LAB = join(HERE, '..');
const KG = process.env.KG_DIR || join(LAB, '..', '..', 'data', 'knowledge-graphs');
const OUT = join(LAB, 'docs', 'classify', 'out');
const SUBJ = { math: ['数学', 'math_junior_zk53_v1.json'], physics: ['物理', 'physics_junior_zk53_v1.json'], chemistry: ['化学', 'chemistry_junior_zk53_v1.json'] };
const NEED = new Set(['yes', 'no']);
const COG = new Set(['比较', '分解', '变换', '逼近', '守恒', '累积', '模拟']);
const REASON = new Set(['纯记忆', '纯计算', '静态图足够', '操作规范用图更好', '已被同节其他点覆盖', '需要']);

const mappingPath = join(KG, 'v2', 'mapping', 'zk53_to_v2.json');
const mapping = existsSync(mappingPath) ? JSON.parse(readFileSync(mappingPath, 'utf8')).map : {};
const prevPath = existsSync(join(LAB, 'dist', 'catalog.json')) ? join(LAB, 'dist', 'catalog.json') : null;
const prev = prevPath ? JSON.parse(readFileSync(prevPath, 'utf8')) : { kinds: [] };
const prevById = Object.fromEntries(prev.kinds.map((k) => [k.id, k]));

const kinds = new Map();
const problems = [];
const rowsBySubj = {};
let totalYes = 0, totalNo = 0;

for (const [key, [subject, file]] of Object.entries(SUBJ)) {
  const g = JSON.parse(readFileSync(join(KG, 'zk53', file), 'utf8'));
  const byCode = Object.fromEntries(g.nodes.filter((n) => n.level === 3).map((n) => [n.code, n]));
  const rows = [];
  const files = existsSync(OUT) ? readdirSync(OUT).filter((f) => f.startsWith(`${key}_ch`) && f.endsWith('.json')).sort() : [];
  for (const f of files) {
    let arr;
    try { arr = JSON.parse(readFileSync(join(OUT, f), 'utf8')); } catch (e) { problems.push(`${f}: JSON 解析失败 ${e.message}`); continue; }
    for (const r of arr) {
      const n = byCode[r.zk_code];
      if (!n) { problems.push(`${f}: 未知 zk_code ${r.zk_code}`); continue; }
      if (!NEED.has(r.need)) { problems.push(`${f}: ${r.zk_code} need 非法 ${r.need}`); continue; }
      if (r.need === 'yes') {
        if (!COG.has(r.cognitive)) problems.push(`${f}: ${r.zk_code} cognitive 非法 ${r.cognitive}`);
        if (!r.kind_id) { problems.push(`${f}: ${r.zk_code} need=yes 但缺 kind_id`); continue; }
      }
      if (r.reason_type && !REASON.has(r.reason_type)) problems.push(`${f}: ${r.zk_code} reason_type 非法 ${r.reason_type}`);
      const row = { ...r, name: n.name, chapter: n.chapter, section: n.section, v2_codes: mapping[r.zk_code]?.v2_codes ?? [] };
      rows.push(row);
      if (r.need === 'yes') {
        totalYes++;
        const id = String(r.kind_id).trim();
        if (!kinds.has(id)) kinds.set(id, { id, name: r.kind_name || prevById[id]?.name || id, subject, cognitives: {}, fits: [], kpCodes: [], zkCodes: [] });
        const k = kinds.get(id);
        k.cognitives[r.cognitive] = (k.cognitives[r.cognitive] ?? 0) + 1;
        if (!k.fits.includes(n.name)) k.fits.push(n.name);
        k.zkCodes.push(r.zk_code);
        for (const c of row.v2_codes) if (!k.kpCodes.includes(c)) k.kpCodes.push(c);
        if (k.subject !== subject) k.subject = '通用';
      } else totalNo++;
    }
  }
  rowsBySubj[key] = { subject, rows };
}

const catalog = {
  note: '动画种类清单:kinds[].status planned=待做模板 built=已有模板;kpCodes 为教材轨 v2 code,zkCodes 为中考轨 zk53 code。由 tools/merge-kinds.mjs 生成,tools/build.mjs 回填 built 信息',
  generatedAt: new Date().toISOString().slice(0, 10),
  kinds: [...kinds.values()]
    .map((k) => {
      const cog = Object.entries(k.cognitives).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      const p = prevById[k.id];
      return {
        id: k.id, name: k.name, subject: k.subject, cognitive: cog, fits: k.fits.slice(0, 40), kpCodes: k.kpCodes, zkCodes: k.zkCodes,
        status: p?.status === 'built' ? 'built' : 'planned',
        ...(p?.status === 'built' ? { actions: p.actions, handles: p.handles, presets: p.presets } : {}),
      };
    })
    .sort((a, b) => b.zkCodes.length - a.zkCodes.length),
};
// 已构建但分类里没人归入的模板也保留
for (const p of prev.kinds) if (p.status === 'built' && !kinds.has(p.id)) catalog.kinds.push({ ...p, zkCodes: p.zkCodes ?? [], kpCodes: p.kpCodes ?? [] });
writeFileSync(join(LAB, 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`);

mkdirSync(join(LAB, 'docs'), { recursive: true });
for (const [key, { subject, rows }] of Object.entries(rowsBySubj)) {
  const yes = rows.filter((r) => r.need === 'yes'), no = rows.filter((r) => r.need === 'no');
  const L = [`# 动画种类清单 · ${subject}`, '', `> 生成:${catalog.generatedAt};来源 docs/classify/out/${key}_ch*.json(Sonnet 分类)+ 主控合并。要动画 ${yes.length} / 不要 ${no.length} / 共 ${rows.length}。`, '', '## 一、要做动画的知识点(按种类)', ''];
  const byKind = new Map();
  for (const r of yes) { if (!byKind.has(r.kind_id)) byKind.set(r.kind_id, []); byKind.get(r.kind_id).push(r); }
  for (const [id, rs] of [...byKind.entries()].sort((a, b) => b[1].length - a[1].length)) {
    const k = catalog.kinds.find((x) => x.id === id);
    L.push(`### ${k?.name ?? id}(\`${id}\`)· ${rs.length} 个 · ${k?.status === 'built' ? '已有模板' : '待做模板'}`, '', '| zk code | 知识点 | 章节 | 认知动作 | 动的是什么 |', '|---|---|---|---|---|');
    for (const r of rs) L.push(`| ${r.zk_code} | ${r.name} | ${r.chapter} ${r.section ?? ''} | ${r.cognitive} | ${String(r.notes ?? '').replace(/\|/g, '/')} |`);
    L.push('');
  }
  L.push('## 二、不做动画的知识点(按原因)', '');
  const byReason = new Map();
  for (const r of no) { const t = r.reason_type || '未注明'; if (!byReason.has(t)) byReason.set(t, []); byReason.get(t).push(r); }
  for (const [t, rs] of [...byReason.entries()].sort((a, b) => b[1].length - a[1].length)) {
    L.push(`### ${t} · ${rs.length} 个`, '', '| zk code | 知识点 | 章节 | 说明 |', '|---|---|---|---|');
    for (const r of rs) L.push(`| ${r.zk_code} | ${r.name} | ${r.chapter} ${r.section ?? ''} | ${String(r.notes ?? '').replace(/\|/g, '/')} |`);
    L.push('');
  }
  writeFileSync(join(LAB, 'docs', `种类清单-${subject}.md`), `${L.join('\n')}\n`);
}

console.log(`yes=${totalYes} no=${totalNo} kinds=${catalog.kinds.length} problems=${problems.length}`);
for (const k of catalog.kinds) console.log(`  ${String(k.zkCodes.length).padStart(3)}  ${k.status.padEnd(7)} ${k.id.padEnd(28)} ${k.name}  (${k.subject} · ${k.cognitive ?? '-'})`);
if (problems.length) { console.log('\n问题:'); for (const p of problems.slice(0, 40)) console.log('  - ' + p); }
