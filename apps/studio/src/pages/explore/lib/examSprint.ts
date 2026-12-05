/**
 * 智学工坊「考前冲刺」纯函数与本地持久化模块
 * - 按学科构建章节汇总与范围考点
 * - 计算考前把握度统计（已把握 / 总计 / 百分比 / 薄弱数）
 * - 智能挑选考前速查讲义 PDF 优先考点（<= 10 个：优先未把握 + 低掌握度/未测评考点）
 * - 按 userId + subject 安全读写 localStorage（jingyun.studio.sprint.v1）
 */
import type { MasteryItemDto, StudentKpCatalogItemDto } from '@jingyun/contracts';

export const SPRINT_STORAGE_KEY = 'jingyun.studio.sprint.v1';
export const SPRINT_SUBJECTS = ['数学', '物理', '化学'] as const;
export const WEAK_MASTERY_THRESHOLD = 70;
export const MAX_SPRINT_PDF_KPS = 10;

export interface SprintKpItem {
  nodeId: number;
  code: string;
  name: string;
  subject: string;
  grade: string | null;
  chapter: string;
  section: string | null;
  stars: number | null;
  hasPublishedLesson: boolean;
  mastery: number | null;
}

export interface SprintChapterSummary {
  chapter: string;
  grade: string | null;
  totalCount: number;
  weakCount: number;
  unassessedCount: number;
  avgMastery: number | null;
  items: SprintKpItem[];
}

export interface SprintReadinessStats {
  checkedCount: number;
  totalCount: number;
  progressPct: number;
  weakCount: number;
}

export interface SprintSubjectState {
  selectedChapters: string[];
  checkedNodeIds: number[];
}

type StorageReader = Pick<Storage, 'getItem'>;
type StorageReadWriter = Pick<Storage, 'getItem' | 'setItem'>;

function normalizeChapterName(chapter: string | null | undefined): string {
  const clean = chapter?.trim();
  return clean && clean.length > 0 ? clean : '未分章节';
}

export function isWeakMastery(mastery: number | null | undefined): boolean {
  return typeof mastery === 'number' && Number.isFinite(mastery) && mastery < WEAK_MASTERY_THRESHOLD;
}

/**
 * 合并目录与学习报告中的掌握度（优先使用报告中更实时的掌握度）
 */
export function buildMasteryMap(
  catalog: readonly StudentKpCatalogItemDto[],
  reportMastery?: readonly MasteryItemDto[] | null,
): Map<number, number | null> {
  const map = new Map<number, number | null>();
  for (const item of catalog) {
    map.set(item.nodeId, item.mastery ?? null);
  }
  for (const m of reportMastery ?? []) {
    if (Number.isFinite(m.mastery)) {
      map.set(m.nodeId, m.mastery);
    }
  }
  return map;
}

/**
 * 构建指定学科下的章节列表与对应考点（保持目录自然章节顺序）
 */
export function buildSubjectChapters(
  catalog: readonly StudentKpCatalogItemDto[],
  subject: string,
  reportMastery?: readonly MasteryItemDto[] | null,
): SprintChapterSummary[] {
  const masteryMap = buildMasteryMap(catalog, reportMastery);
  const grouped = new Map<string, { grade: string | null; items: SprintKpItem[] }>();

  for (const raw of catalog) {
    if (raw.subject !== subject) continue;
    const chapter = normalizeChapterName(raw.chapter);
    const mastery = masteryMap.get(raw.nodeId) ?? raw.mastery ?? null;
    const item: SprintKpItem = {
      nodeId: raw.nodeId,
      code: raw.code,
      name: raw.name,
      subject: raw.subject,
      grade: raw.grade,
      chapter,
      section: raw.section,
      stars: raw.stars,
      hasPublishedLesson: raw.hasPublishedLesson,
      mastery,
    };
    const bucket = grouped.get(chapter);
    if (bucket) {
      bucket.items.push(item);
      if (!bucket.grade && raw.grade) bucket.grade = raw.grade;
    } else {
      grouped.set(chapter, { grade: raw.grade, items: [item] });
    }
  }

  const summaries: SprintChapterSummary[] = [];
  for (const [chapter, { grade, items }] of grouped.entries()) {
    let weakCount = 0;
    let unassessedCount = 0;
    let sumMastery = 0;
    let assessedCount = 0;
    for (const it of items) {
      if (it.mastery == null) {
        unassessedCount += 1;
      } else {
        sumMastery += it.mastery;
        assessedCount += 1;
        if (isWeakMastery(it.mastery)) weakCount += 1;
      }
    }
    summaries.push({
      chapter,
      grade,
      totalCount: items.length,
      weakCount,
      unassessedCount,
      avgMastery: assessedCount > 0 ? Math.round(sumMastery / assessedCount) : null,
      items,
    });
  }
  return summaries;
}

/**
 * 依据已选章节名列表，按章节顺序提取考前冲刺范围内的全部考点
 */
export function getScopedSprintKps(
  chapters: readonly SprintChapterSummary[],
  selectedChapters: readonly string[],
): SprintKpItem[] {
  if (selectedChapters.length === 0) return [];
  const picked = new Set(selectedChapters);
  const out: SprintKpItem[] = [];
  for (const ch of chapters) {
    if (!picked.has(ch.chapter)) continue;
    out.push(...ch.items);
  }
  return out;
}

/**
 * 计算考前冲刺把握度进度统计（仅统计当前范围内的已勾选节点）
 */
export function computeSprintReadiness(
  scopedKps: readonly SprintKpItem[],
  checkedNodeIds: Iterable<number>,
): SprintReadinessStats {
  const checkedSet = checkedNodeIds instanceof Set ? checkedNodeIds : new Set(checkedNodeIds);
  const totalCount = scopedKps.length;
  let checkedCount = 0;
  let weakCount = 0;
  for (const kp of scopedKps) {
    if (checkedSet.has(kp.nodeId)) checkedCount += 1;
    if (isWeakMastery(kp.mastery)) weakCount += 1;
  }
  const progressPct = totalCount === 0 ? 0 : Math.round((checkedCount / totalCount) * 100);
  return { checkedCount, totalCount, progressPct, weakCount };
}

/**
 * 自动挑选薄弱章节：优先包含低掌握度考点的章节（按薄弱数降序、平均掌握度升序）；
 * 若尚无已测薄弱章节，则回退挑选含未测评考点的章节（或前 maxCount 章）。
 */
export function pickWeakChapters(
  chapters: readonly SprintChapterSummary[],
  maxCount = 4,
): string[] {
  if (chapters.length === 0 || maxCount <= 0) return [];

  const weakChapters = chapters
    .filter((c) => c.weakCount > 0)
    .sort((a, b) =>
      b.weakCount - a.weakCount
      || (a.avgMastery ?? 100) - (b.avgMastery ?? 100)
      || b.unassessedCount - a.unassessedCount,
    );
  if (weakChapters.length > 0) {
    return weakChapters.slice(0, maxCount).map((c) => c.chapter);
  }

  const unassessedChapters = chapters
    .filter((c) => c.unassessedCount > 0)
    .sort((a, b) => b.unassessedCount - a.unassessedCount);
  if (unassessedChapters.length > 0) {
    return unassessedChapters.slice(0, maxCount).map((c) => c.chapter);
  }

  return [...chapters]
    .sort((a, b) => (a.avgMastery ?? 100) - (b.avgMastery ?? 100))
    .slice(0, maxCount)
    .map((c) => c.chapter);
}

function masteryPriorityTier(mastery: number | null): number {
  if (mastery != null && mastery < WEAK_MASTERY_THRESHOLD) return 0; // 薄弱优先
  if (mastery == null) return 1; // 未测评次优先
  return 2; // 已基本掌握靠后
}

/**
 * 挑选考前速查讲义 PDF 优先收录的考点 ID（<= limit，默认 10）：
 * 1. 未勾选「已把握」的考点严格优先于已勾选考点；
 * 2. 同组内优先低掌握度薄弱点，其次未测评考点，再次较高掌握度考点；
 * 3. 同掌握度按星级高优先、nodeId 升序稳定排序。
 */
export function pickPriorityPdfNodeIds(
  scopedKps: readonly SprintKpItem[],
  checkedNodeIds: Iterable<number>,
  limit = MAX_SPRINT_PDF_KPS,
): number[] {
  if (scopedKps.length === 0 || limit <= 0) return [];
  const checkedSet = checkedNodeIds instanceof Set ? checkedNodeIds : new Set(checkedNodeIds);

  return [...scopedKps]
    .sort((a, b) => {
      const aChecked = checkedSet.has(a.nodeId) ? 1 : 0;
      const bChecked = checkedSet.has(b.nodeId) ? 1 : 0;
      if (aChecked !== bChecked) return aChecked - bChecked;

      const aTier = masteryPriorityTier(a.mastery);
      const bTier = masteryPriorityTier(b.mastery);
      if (aTier !== bTier) return aTier - bTier;

      if (a.mastery != null && b.mastery != null && a.mastery !== b.mastery) {
        return a.mastery - b.mastery;
      }

      const starDiff = (b.stars ?? 0) - (a.stars ?? 0);
      if (starDiff !== 0) return starDiff;
      return a.nodeId - b.nodeId;
    })
    .slice(0, limit)
    .map((kp) => kp.nodeId);
}

export function makeSprintStorageEntryKey(
  userId: number | string | null | undefined,
  subject: string,
): string {
  const uid = userId != null && String(userId).trim() !== '' ? String(userId).trim() : 'anon';
  return `${uid}::${subject}`;
}

function resolveDefaultStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function parseAllSprintEntries(raw: string | null): Record<string, SprintSubjectState> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, SprintSubjectState> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const rec = v as Record<string, unknown>;
      const selectedChapters = Array.isArray(rec.selectedChapters)
        ? [...new Set(rec.selectedChapters.filter((s): s is string => typeof s === 'string' && s.trim().length > 0))]
        : [];
      const checkedNodeIds = Array.isArray(rec.checkedNodeIds)
        ? [...new Set(rec.checkedNodeIds.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0))]
        : [];
      out[k] = { selectedChapters, checkedNodeIds };
    }
    return out;
  } catch {
    return {};
  }
}

export function loadSprintState(
  userId: number | string | null | undefined,
  subject: string,
  storage?: StorageReader | null,
): SprintSubjectState | null {
  const store = storage === undefined ? resolveDefaultStorage() : storage;
  if (!store) return null;
  try {
    const all = parseAllSprintEntries(store.getItem(SPRINT_STORAGE_KEY));
    const entry = all[makeSprintStorageEntryKey(userId, subject)];
    return entry ? { selectedChapters: [...entry.selectedChapters], checkedNodeIds: [...entry.checkedNodeIds] } : null;
  } catch {
    return null;
  }
}

export function saveSprintState(
  userId: number | string | null | undefined,
  subject: string,
  state: SprintSubjectState,
  storage?: StorageReadWriter | null,
): void {
  const store = storage === undefined ? resolveDefaultStorage() : storage;
  if (!store) return;
  try {
    const all = parseAllSprintEntries(store.getItem(SPRINT_STORAGE_KEY));
    all[makeSprintStorageEntryKey(userId, subject)] = {
      selectedChapters: [...new Set(state.selectedChapters.filter((s) => s.trim().length > 0))],
      checkedNodeIds: [...new Set(state.checkedNodeIds.filter((n) => Number.isFinite(n) && n > 0))],
    };
    store.setItem(SPRINT_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // 忽略隐私模式或配额超限导致的写入失败
  }
}
