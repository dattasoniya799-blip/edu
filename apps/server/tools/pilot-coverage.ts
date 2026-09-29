/**
 * 试点题库缺口报表(M0-8,总计划 §五 / §九「缺口报表每周看」):只读仓库里的 JSON,不连库、不联网。
 * 用法(在 apps/server 下): npm run coverage:pilot -- [--prefix MATH-9A-26-] [--prefix PHY-8B-10-] [--min 5]
 *   缺省 prefix = 两个试点章;按 v2 教材轨 L3 知识点统计 data/exam-import/*.json 里 kpCodes 命中的题数,
 *   输出 markdown 表(可直接贴进周报 / 开工单)。
 * 口径:
 *   - 一道题挂几个试点 KP 就在几个 KP 下各计 1 次(变式抽题按 KP 抽,这样算才对得上)。
 *   - 难度按源 1–5 分档:1–2 基础、3 中档、4–5 综合;缺省难度计入中档。
 *   - `missingFigure` 的题导入时会被跳过,单列「缺图停用」,不计入可用题数。
 *   - 只认 kpCodes(v2 code 精确匹配);kpKeywords 挂的是 v1 节点,不计。
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const ROOT = resolve(__dirname, "../../..");
const argv = process.argv.slice(2);
const prefixes = argv.flatMap((a, i) =>
  a === "--prefix" && argv[i + 1] ? [argv[i + 1]] : [],
);
const PREFIXES = prefixes.length ? prefixes : ["MATH-9A-26-", "PHY-8B-10-"];
const minIdx = argv.indexOf("--min");
const MIN = minIdx >= 0 ? Number(argv[minIdx + 1]) || 5 : 5;

interface KpNode {
  code: string;
  name: string;
  level: number;
  kp_type?: string | null;
}
interface ExamQ {
  type: string;
  difficulty?: number;
  kpCodes?: string[];
  missingFigure?: boolean;
}
interface Exam {
  subject: string;
  year: number;
  region?: string;
  questions: ExamQ[];
}

const graphDir = join(ROOT, "data/knowledge-graphs/v2");
const nodes = new Map<string, KpNode>();
for (const f of readdirSync(graphDir).filter((n) => n.endsWith("_v2.json"))) {
  for (const n of (
    JSON.parse(readFileSync(join(graphDir, f), "utf8")) as { nodes: KpNode[] }
  ).nodes)
    nodes.set(n.code, n);
}

interface Cell {
  basic: number;
  mid: number;
  hard: number;
  blocked: number;
  refs: string[];
}
const cells = new Map<string, Cell>();
const cell = (code: string): Cell => {
  let c = cells.get(code);
  if (!c)
    cells.set(code, (c = { basic: 0, mid: 0, hard: 0, blocked: 0, refs: [] }));
  return c;
};
const examDir = join(ROOT, "data/exam-import");
for (const f of readdirSync(examDir)
  .filter((n) => n.endsWith(".json"))
  .sort()) {
  const exam = JSON.parse(readFileSync(join(examDir, f), "utf8")) as Exam;
  exam.questions.forEach((q, i) => {
    for (const code of new Set(q.kpCodes ?? [])) {
      if (!PREFIXES.some((p) => code.startsWith(p))) continue;
      const c = cell(code);
      const ref = `${f.replace(/\.json$/, "")}#${i + 1}`;
      if (q.missingFigure) {
        c.blocked++;
        c.refs.push(`${ref}(缺图)`);
        continue;
      }
      const d = q.difficulty ?? 3;
      if (d <= 2) c.basic++;
      else if (d === 3) c.mid++;
      else c.hard++;
      c.refs.push(ref);
    }
  });
}

let totalKp = 0,
  zeroKp = 0,
  gapMin = 0,
  gap8 = 0,
  totalHits = 0;
const unknown = [...cells.keys()].filter((c) => !nodes.has(c));
for (const prefix of PREFIXES) {
  const chapter = nodes.get(prefix.replace(/-$/, ""));
  const kps = [...nodes.values()]
    .filter((n) => n.level === 3 && n.code.startsWith(prefix))
    .sort((a, b) => a.code.localeCompare(b.code));
  console.log(
    `\n### ${prefix.replace(/-$/, "")} ${chapter?.name ?? ""}(${kps.length} 个 L3)\n`,
  );
  console.log(
    `| 知识点 | 类型 | 可用题 | 基础/中档/综合 | 缺图停用 | 距 ${MIN} 道 | 现有题 |`,
  );
  console.log("|---|---|---|---|---|---|---|");
  for (const n of kps) {
    const c = cells.get(n.code) ?? {
      basic: 0,
      mid: 0,
      hard: 0,
      blocked: 0,
      refs: [],
    };
    const have = c.basic + c.mid + c.hard;
    totalKp++;
    totalHits += have;
    if (!have) zeroKp++;
    gapMin += Math.max(0, MIN - have);
    gap8 += Math.max(0, 8 - have);
    console.log(
      `| \`${n.code.slice(prefix.length) || n.code}\` ${n.name} | ${n.kp_type ?? "—"} | ${have} | ${c.basic}/${c.mid}/${c.hard} | ${c.blocked || ""} | ${Math.max(0, MIN - have) || "✓"} | ${c.refs.join(" ") || "—"} |`,
    );
  }
}
console.log(
  `\n合计:${totalKp} 个 KP,可用题次 ${totalHits},零题 KP ${zeroKp} 个;补到每 KP ${MIN} 道还差 ${gapMin} 题次,补到 8 道还差 ${gap8} 题次。`,
);
console.log(
  "(题次 ≠ 题数:一道综合题常挂 2–3 个 KP,实际要收的题数会少于题次缺口。)",
);
if (unknown.length)
  console.log(
    `\n⚠ kpCodes 里有 v2 图谱查不到的 code(导入会失败):${unknown.join(" ")}`,
  );
