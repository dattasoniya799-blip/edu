/**
 * make-classify-batches.mjs — 为 Sonnet「动画种类清单」作业生成输入:
 * 读 data/knowledge-graphs/zk53/*.json(仅 category=知识点)+ v2/mapping/zk53_to_v2.json(存在则附 v2_codes),
 * 按学科 × 章写 docs/classify/<subj>/chNN.json。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LAB = join(HERE, '..');
const KG = process.env.KG_DIR || join(LAB, '..', '..', 'data', 'knowledge-graphs');
const SUBJ = { math: 'math_junior_zk53_v1.json', physics: 'physics_junior_zk53_v1.json', chemistry: 'chemistry_junior_zk53_v1.json' };
const mappingPath = join(KG, 'v2', 'mapping', 'zk53_to_v2.json');
const mapping = existsSync(mappingPath) ? JSON.parse(readFileSync(mappingPath, 'utf8')).map : {};

for (const [key, file] of Object.entries(SUBJ)) {
  const g = JSON.parse(readFileSync(join(KG, 'zk53', file), 'utf8'));
  const chapters = g.nodes.filter((n) => n.level === 1);
  const outDir = join(LAB, 'docs', 'classify', key);
  mkdirSync(outDir, { recursive: true });
  let total = 0;
  chapters.forEach((ch, i) => {
    const rows = g.nodes
      .filter((n) => n.level === 3 && n.category === '知识点' && n.code.startsWith(`${ch.code}-`))
      .map((n) => ({
        zk_code: n.code,
        name: n.name,
        section: n.section,
        stars: n.exam_weight == null ? null : Math.round(n.exam_weight * 10) / 10,
        body: String(n.content ?? '').slice(0, 600),
        v2_codes: mapping[n.code]?.v2_codes ?? [],
      }));
    total += rows.length;
    writeFileSync(join(outDir, `ch${String(i + 1).padStart(2, '0')}.json`), `${JSON.stringify({ chapter: ch.name, subject: g.metadata.subject, items: rows }, null, 1)}\n`);
  });
  console.log(key, chapters.length, 'batches', total, 'knowledge points');
}
