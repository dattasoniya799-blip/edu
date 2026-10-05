/** 知识点内容库的纯逻辑(学科 / 图谱选择、关键词过滤),便于单测 */
import type { CourseDto, KpGraphDto, KpNodeDto } from '@jingyun/contracts';

/** 有教材知识图谱的学科(按图谱顺序去重);知识点库的学科切换项来源 */
export function curriculumSubjects(graphs: readonly KpGraphDto[]): string[] {
  const out: string[] = [];
  for (const g of graphs) if (g.graphType === 'curriculum_knowledge' && !out.includes(g.subject)) out.push(g.subject);
  return out;
}

/**
 * 默认学科:优先教师在带课程的学科(第一门),其次第一张教材图谱的学科。
 * 2026-09-02 走查 A-1 之前页面直接取第一张教材图谱(导入顺序决定,演示库恰为化学),数学老师看不到数学知识点。
 */
export function defaultKnowledgeSubject(graphs: readonly KpGraphDto[], courses: readonly Pick<CourseDto, 'subject'>[]): string {
  const subjects = curriculumSubjects(graphs);
  const fromCourse = courses.map((c) => c.subject).find((s) => subjects.includes(s));
  return fromCourse ?? subjects[0] ?? '';
}

/** 知识点轨道(2026-09-19 双轨):教材同步 / 中考冲刺 */
export type KpTrack = 'textbook' | 'exam';

/** 图谱轨道:code 后缀 `_zk53_vN` 为中考轨,`_v2` 为教材轨,其余(v1)为旧教材图谱(仍供既有标签使用) */
export function graphTrack(code: string): KpTrack | 'legacy' {
  if (/_zk53_v\d+$/.test(code)) return 'exam';
  if (/_v2$/.test(code)) return 'textbook';
  return 'legacy';
}

export function graphTrackLabel(g: { code: string }): string {
  const t = graphTrack(g.code);
  return t === 'exam' ? '中考' : t === 'textbook' ? '教材' : '教材(旧)';
}

/**
 * 选教材知识图谱:同学科的 curriculum_knowledge 里按轨道排序——
 * 要教材轨时 v2 > v1(旧)> 中考轨;要中考轨时 zk53 > v2 > v1;同序按 id。
 * 该学科没有 curriculum 图谱 → 全部 curriculum 图谱同样排序;再没有 → 第一个图谱。
 * 树渲染只依赖此图谱的 /kp/nodes,不依赖内容包/资源/卷等次要数据。
 */
export function pickKnowledgeGraph(graphs: readonly KpGraphDto[], subject = '', track: KpTrack = 'textbook'): KpGraphDto | undefined {
  const cur = graphs.filter((g) => g.graphType === 'curriculum_knowledge');
  const bySubject = subject ? cur.filter((g) => g.subject === subject) : cur;
  const pool = bySubject.length ? bySubject : cur;
  const rank = (g: KpGraphDto): number => {
    const t = graphTrack(g.code);
    if (track === 'exam') return t === 'exam' ? 0 : t === 'textbook' ? 1 : 2;
    return t === 'textbook' ? 0 : t === 'legacy' ? 1 : 2;
  };
  return [...pool].sort((a, b) => rank(a) - rank(b) || a.id - b.id)[0] ?? graphs[0];
}

/** 按名称关键词过滤知识点(空关键词=全部) */
export function filterNodesByKeyword(nodes: readonly KpNodeDto[], keyword: string): KpNodeDto[] {
  const kw = keyword.trim();
  return kw ? nodes.filter((n) => n.name.includes(kw)) : [...nodes];
}
