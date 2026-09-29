/**
 * make-instance-jobs.mjs — 按 catalog.json(status=built 的种类)× 分类结果(need=yes)生成 Grok 实例任务:
 *   docs/jobs/<subj>/<zk_code>.json + docs/jobs/INDEX-<subj>.json
 * 用法:KG_DIR=<data/knowledge-graphs> node tools/make-instance-jobs.mjs [--kinds a,b] [--limit N]
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LAB = join(HERE, '..');
const KG = process.env.KG_DIR || join(LAB, '..', '..', 'data', 'knowledge-graphs');
const argv = process.argv.slice(2);
const onlyKinds = argv.includes('--kinds') ? argv[argv.indexOf('--kinds') + 1].split(',') : null;
const limit = argv.includes('--limit') ? Number(argv[argv.indexOf('--limit') + 1]) : Infinity;
const SUBJ = { math: ['数学', 'math_junior_zk53_v1.json', 'math_junior_pep_v2.json'], physics: ['物理', 'physics_junior_zk53_v1.json', 'physics_junior_pep_v2.json'], chemistry: ['化学', 'chemistry_junior_zk53_v1.json', 'chemistry_junior_kyb_v2.json'] };

const catalog = JSON.parse(readFileSync(join(LAB, 'dist', 'catalog.json'), 'utf8'));
const built = Object.fromEntries(catalog.kinds.filter((k) => k.status === 'built' && (!onlyKinds || onlyKinds.includes(k.id))).map((k) => [k.id, k]));
const mappingPath = join(KG, 'v2', 'mapping', 'zk53_to_v2.json');
const mapping = existsSync(mappingPath) ? JSON.parse(readFileSync(mappingPath, 'utf8')).map : {};

const safeName = (s) => String(s).replace(/[\\/:*?"<>|\s]+/g, '').replace(/\\\(|\\\)/g, '').slice(0, 40);

let total = 0;
for (const [key, [subject, zkFile, v2File]] of Object.entries(SUBJ)) {
  const zk = JSON.parse(readFileSync(join(KG, 'zk53', zkFile), 'utf8'));
  const v2 = JSON.parse(readFileSync(join(KG, 'v2', v2File), 'utf8'));
  const zkBy = Object.fromEntries(zk.nodes.map((n) => [n.code, n]));
  const v2By = Object.fromEntries(v2.nodes.map((n) => [n.code, n]));
  const outDir = join(LAB, 'docs', 'classify', 'out');
  const rows = readdirSync(outDir).filter((f) => f.startsWith(`${key}_ch`) && f.endsWith('.json')).sort()
    .flatMap((f) => JSON.parse(readFileSync(join(outDir, f), 'utf8')))
    .filter((r) => r.need === 'yes' && built[r.kind_id]);
  const jobDir = join(LAB, 'docs', 'jobs', key);
  mkdirSync(jobDir, { recursive: true });
  const index = [];
  for (const r of rows.slice(0, limit)) {
    const n = zkBy[r.zk_code]; if (!n) continue;
    const kind = built[r.kind_id];
    const v2codes = mapping[r.zk_code]?.v2_codes ?? [];
    const v2n = v2codes.map((c) => v2By[c]).filter(Boolean)[0];
    const name = safeName(n.name);
    const job = {
      zk_code: r.zk_code, kind: kind.id, kind_name: kind.name, cognitive: r.cognitive, notes: r.notes ?? '',
      template: `labs/anim-templates/dist/playground/${kind.id}.html`,
      out: `labs/playground/public/animations/初中/${subject}-${name}.html`,
      kp: {
        name: n.name, zk_code: r.zk_code, v2_codes: v2codes, stars: n.exam_weight, chapter: n.chapter, section: n.section,
        body: String(n.content ?? '').slice(0, 1200),
        summary: v2n?.summary ?? null, typical_tasks: v2n?.content?.typical_tasks ?? [], common_mistakes: v2n?.content?.common_mistakes ?? [],
      },
      preset: (kind.presets ?? []).find((p) => p.name && n.name.includes(p.name.split(':')[0])) ?? (kind.presets ?? [])[0] ?? null,
      actions: kind.actions ?? {}, handles: kind.handles ?? {},
    };
    writeFileSync(join(jobDir, `${r.zk_code}.json`), `${JSON.stringify(job, null, 1)}\n`);
    index.push({ zk_code: r.zk_code, name: n.name, kind: kind.id, job: `docs/jobs/${key}/${r.zk_code}.json`, out: job.out });
  }
  writeFileSync(join(LAB, 'docs', 'jobs', `INDEX-${key}.json`), `${JSON.stringify(index, null, 1)}\n`);
  total += index.length;
  console.log(`${key}: ${index.length} jobs`);
}
console.log('total', total);
