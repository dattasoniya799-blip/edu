/**
 * 知识图谱导入与校验(W0-1 → 2026-09-19 双轨升级)
 * 用法: npx tsx tools/import-kp.ts --org <orgId> --dir <目录> [--dir <目录>…] [--mode skip|upsert] [--report <文件名>]
 * 行为: 逐图谱校验(重复code/断链parent/断链edge/缺必填) → 全部通过才入库(事务) → 输出对账报告
 * mode=skip(缺省,v1 行为): 同 (org_id, graph.code) 已存在则跳过该图谱
 * mode=upsert: 图谱按 (org_id, code) 更新元数据;节点按 (graph_id, code) 更新/补插,源文件里消失的节点保留并在报告列出;边整表重建
 * content: 字符串原样;对象 → 渲染成 markdown 文本(教师端 TexText 直接可读;结构化原件留在 JSON)
 */
import 'dotenv/config'; // 防止脚本误写默认库(波次1事故根因修复)
import { Client } from 'pg';
import * as fs from 'fs';
import * as path from 'path';

const DB = process.env.DATABASE_URL ?? 'postgresql://jingyun:jingyun_dev@127.0.0.1:5432/jingyun_dev';

type Node = Record<string, any>;
type Edge = Record<string, any>;
interface GraphFile { metadata: any; sources: any[]; nodes: Node[]; edges: Edge[] }

const RELATION_MAP: Record<string, string> = { parent_child: 'parent_child', prerequisite: 'prerequisite', related: 'related' };
const STRENGTH_CONF: Record<string, number> = { hard: 1.0, soft: 0.6, sequence: 0.3 };

function args(name: string): string[] {
  const out: string[] = [];
  process.argv.forEach((a, i) => { if (a === `--${name}` && process.argv[i + 1]) out.push(process.argv[i + 1]); });
  return out;
}
function arg(name: string, dflt?: string): string {
  const v = args(name)[0];
  if (v) return v;
  if (dflt !== undefined) return dflt;
  console.error(`缺少参数 --${name}`); process.exit(1);
}

/** 对象 content → markdown(顺序固定,便于教师端阅读);字符串原样 */
export function renderContent(c: unknown): string | null {
  if (c === null || c === undefined) return null;
  if (typeof c === 'string') return c;
  if (typeof c !== 'object') return String(c);
  const o = c as Record<string, any>;
  const parts: string[] = [];
  const list = (title: string, xs: unknown) => {
    if (Array.isArray(xs) && xs.length) parts.push(`**${title}**\n${xs.map((x) => `- ${String(x)}`).join('\n')}`);
  };
  list('会做什么', o.typical_tasks);
  if (typeof o.body === 'string' && o.body.trim()) parts.push(`**讲解**\n${o.body.trim()}`);
  list('方法', o.methods);
  list('易错', o.common_mistakes);
  list('考点', o.exam_points);
  return parts.length ? parts.join('\n\n') : null;
}

function edgeConfidence(e: Edge): number | null {
  if (typeof e.confidence === 'number') return e.confidence;
  const k = e.edge_kind === 'sequence' ? 'sequence' : (e.strength ?? 'hard');
  return STRENGTH_CONF[k] ?? null;
}
function edgeRationale(e: Edge): string | null {
  const tag = e.edge_kind || e.strength ? `[${e.edge_kind ?? 'logic'}|${e.strength ?? 'hard'}] ` : '';
  const r = (e.rationale ?? '').toString();
  return tag || r ? `${tag}${r}`.trim() : null;
}

function validate(file: string, g: GraphFile): string[] {
  const errs: string[] = [];
  if (!g.metadata?.code) errs.push('metadata.code 缺失');
  if (!g.metadata?.graph_type) errs.push('metadata.graph_type 缺失');
  const codes = new Set<string>();
  for (const n of g.nodes) {
    if (!n.code) { errs.push(`存在缺 code 的节点: ${JSON.stringify(n).slice(0, 80)}`); continue; }
    if (codes.has(n.code)) errs.push(`重复 code: ${n.code}`);
    codes.add(n.code);
    if (!n.name && !n.title) errs.push(`节点 ${n.code} 缺 name`);
    if (n.section && String(n.section).length > 16) errs.push(`节点 ${n.code} section 超 16 字`);
  }
  for (const n of g.nodes) if (n.parent_code && !codes.has(n.parent_code)) errs.push(`节点 ${n.code} 的 parent_code 断链: ${n.parent_code}`);
  for (const e of g.edges) {
    if (!codes.has(e.from_code)) errs.push(`边 from 断链: ${e.from_code}`);
    if (!codes.has(e.to_code)) errs.push(`边 to 断链: ${e.to_code}`);
    if (!RELATION_MAP[e.relation]) errs.push(`未知 relation: ${e.relation}(${e.from_code}→${e.to_code})`);
  }
  return errs.map((e) => `[${file}] ${e}`);
}

const NODE_COLS = `org_id, graph_id, code, name, parent_code, level, category, grade, chapter, section, difficulty, exam_weight, ability_tags, summary, content, source_refs, version`;
function nodeValues(orgId: number, graphId: string, n: Node): unknown[] {
  return [orgId, graphId, n.code, (n.name ?? n.title ?? '').slice(0, 128), n.parent_code || null, n.level ?? null, n.category ?? null,
    n.grade ?? null, n.chapter ?? null, n.section ?? null, n.difficulty ?? null, n.exam_weight ?? null,
    JSON.stringify(n.ability_tags ?? []), n.summary ?? null, renderContent(n.content), JSON.stringify(n.source_refs ?? []), n.version ?? 1];
}

async function main() {
  const orgId = Number(arg('org'));
  const dirs = args('dir');
  const mode = arg('mode', 'skip');
  if (!dirs.length) { console.error('缺少参数 --dir'); process.exit(1); }
  if (!['skip', 'upsert'].includes(mode)) { console.error('--mode 只能是 skip|upsert'); process.exit(1); }
  const graphs = dirs.flatMap((dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    .map((f) => ({ file: f, dir, g: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as GraphFile })));
  if (graphs.length === 0) { console.error(`目录 ${dirs.join(',')} 下没有 JSON 文件`); process.exit(1); }

  // ---------- 校验(全部通过才入库) ----------
  const allErrs = graphs.flatMap(({ file, g }) => validate(file, g));
  if (allErrs.length) { console.error('校验失败,未入库:\n' + allErrs.join('\n')); process.exit(2); }

  const client = new Client({ connectionString: DB });
  await client.connect();
  const report: string[] = [`# 知识图谱导入对账报告`, ``, `- 目标机构 org_id: ${orgId}`, `- 模式: ${mode}`, `- 导入时间: ${new Date().toISOString()}`, ``];

  try {
    await client.query('BEGIN');
    const org = await client.query('SELECT id FROM orgs WHERE id=$1', [orgId]);
    if (org.rowCount === 0) throw new Error(`org_id=${orgId} 不存在,请先建机构(seed)`);

    for (const { file, g } of graphs) {
      const code = g.metadata.code;
      const exist = await client.query('SELECT id FROM kp_graphs WHERE org_id=$1 AND code=$2', [orgId, code]);
      const metadata = JSON.stringify({ ...g.metadata, sources: g.sources ?? [] });
      let graphId: string;
      let action: string;
      if (exist.rowCount! > 0 && mode === 'skip') { report.push(`## ${file}\n- 跳过:图谱 ${code} 已存在(幂等)`); continue; }
      if (exist.rowCount! > 0) {
        graphId = exist.rows[0].id; action = '更新';
        await client.query(`UPDATE kp_graphs SET subject=$3, grade_range=$4, metadata=$5, version=$6 WHERE id=$1 AND org_id=$2`,
          [graphId, orgId, g.metadata.subject ?? '数学', JSON.stringify(g.metadata.grade_range ?? []), metadata, g.metadata.version ?? 1]);
      } else {
        action = '新建';
        const gr = await client.query(
          `INSERT INTO kp_graphs(org_id, code, graph_type, subject, grade_range, metadata, version)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
          [orgId, code, g.metadata.graph_type, g.metadata.subject ?? '数学', JSON.stringify(g.metadata.grade_range ?? []), metadata, g.metadata.version ?? 1]);
        graphId = gr.rows[0].id;
      }

      // 节点 upsert(归一化: title→name, content 对象→markdown)
      const before = await client.query('SELECT code FROM kp_nodes WHERE graph_id=$1', [graphId]);
      const existing = new Set<string>(before.rows.map((r: any) => r.code));
      const codeToId = new Map<string, string>();
      let inserted = 0, updated = 0;
      for (const n of g.nodes) {
        const r = await client.query(
          `INSERT INTO kp_nodes(${NODE_COLS}) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
           ON CONFLICT (graph_id, code) DO UPDATE SET name=EXCLUDED.name, parent_code=EXCLUDED.parent_code, level=EXCLUDED.level,
             category=EXCLUDED.category, grade=EXCLUDED.grade, chapter=EXCLUDED.chapter, section=EXCLUDED.section, difficulty=EXCLUDED.difficulty,
             exam_weight=EXCLUDED.exam_weight, ability_tags=EXCLUDED.ability_tags, summary=EXCLUDED.summary, content=EXCLUDED.content,
             source_refs=EXCLUDED.source_refs, version=EXCLUDED.version
           RETURNING id`, nodeValues(orgId, graphId, n));
        codeToId.set(n.code, r.rows[0].id);
        if (existing.has(n.code)) updated++; else inserted++;
      }
      const orphan = [...existing].filter((c) => !codeToId.has(c));

      // 边整表重建(kp_edges 无其他表引用)
      await client.query('DELETE FROM kp_edges WHERE graph_id=$1', [graphId]);
      for (const e of g.edges) {
        await client.query(
          `INSERT INTO kp_edges(org_id, graph_id, from_node_id, to_node_id, relation, confidence, rationale)
           VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (graph_id, from_node_id, to_node_id, relation) DO NOTHING`,
          [orgId, graphId, codeToId.get(e.from_code), codeToId.get(e.to_code), RELATION_MAP[e.relation], edgeConfidence(e), edgeRationale(e)]);
      }

      // 对账统计
      const total = await client.query('SELECT count(*)::int c FROM kp_nodes WHERE graph_id=$1', [graphId]);
      const edges = await client.query('SELECT count(*)::int c FROM kp_edges WHERE graph_id=$1', [graphId]);
      const byGrade = await client.query(`SELECT coalesce(grade,'(无)') g, count(*) c FROM kp_nodes WHERE graph_id=$1 GROUP BY 1 ORDER BY 1`, [graphId]);
      const byCat = await client.query(`SELECT coalesce(category,'(无)') g, count(*) c FROM kp_nodes WHERE graph_id=$1 AND level=3 GROUP BY 1 ORDER BY 1`, [graphId]);
      report.push(`## ${file}`, `- 图谱: ${code}(${g.metadata.graph_type})· ${action}`,
        `- 节点: 源文件 ${g.nodes.length} → 入库 ${codeToId.size} ${g.nodes.length === codeToId.size ? '✓ 一致' : '✗ 不一致!'}(新增 ${inserted} / 更新 ${updated} / 库内多出 ${orphan.length})`,
        `- 边:   源文件 ${g.edges.length} → 入库 ${edges.rows[0].c} ${g.edges.length === edges.rows[0].c ? '✓' : '(去重后)'}`,
        `- 年级分布: ${byGrade.rows.map((r: any) => `${r.g}:${r.c}`).join('  ')}`,
        `- 三级类别分布: ${byCat.rows.map((r: any) => `${r.g}:${r.c}`).join('  ')}`,
        `- 库内节点总数: ${total.rows[0].c}`,
        ...(orphan.length ? [`- 源文件中已消失但库内保留: ${orphan.slice(0, 20).join(', ')}${orphan.length > 20 ? ' …' : ''}`] : []), ``);
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('导入失败,已回滚:', err);
    process.exit(3);
  } finally { await client.end(); }

  const out = path.join(dirs[0], arg('report', 'IMPORT_REPORT.md'));
  fs.writeFileSync(out, report.join('\n'));
  console.log(report.join('\n'));
  console.log(`\n报告已写入 ${out}`);
}

if (process.argv[1] && /import-kp/.test(process.argv[1])) main();
