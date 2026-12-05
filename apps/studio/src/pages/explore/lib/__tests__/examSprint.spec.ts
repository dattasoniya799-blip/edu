import { describe, expect, it } from 'vitest';
import type { MasteryItemDto, StudentKpCatalogItemDto } from '@jingyun/contracts';
import {
  buildSubjectChapters,
  computeSprintReadiness,
  getScopedSprintKps,
  loadSprintState,
  MAX_SPRINT_PDF_KPS,
  pickPriorityPdfNodeIds,
  pickWeakChapters,
  saveSprintState,
  SPRINT_STORAGE_KEY,
} from '../examSprint';

function makeKp(
  nodeId: number,
  overrides: Partial<StudentKpCatalogItemDto> = {},
): StudentKpCatalogItemDto {
  return {
    nodeId,
    code: `KP-${nodeId}`,
    name: `考点 ${nodeId}`,
    subject: '物理',
    grade: '初二',
    chapter: '第十章 浮力',
    section: '10.1',
    category: '核心概念',
    stars: 4,
    hasPublishedLesson: false,
    mastery: null,
    ...overrides,
  };
}

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    raw: map,
  };
}

describe('buildSubjectChapters & getScopedSprintKps', () => {
  const catalog: StudentKpCatalogItemDto[] = [
    makeKp(1, { subject: '物理', chapter: '第九章 压强', mastery: 55 }),
    makeKp(2, { subject: '物理', chapter: '第九章 压强', mastery: 85 }),
    makeKp(3, { subject: '物理', chapter: '第十章 浮力', mastery: 42 }),
    makeKp(4, { subject: '物理', chapter: '第十章 浮力', mastery: null }),
    makeKp(5, { subject: '数学', chapter: '第十九章 一次函数', mastery: 60 }),
  ];

  const reportMastery: MasteryItemDto[] = [
    { nodeId: 1, nodeName: '考点 1', graphType: 'curriculum_knowledge', mastery: 48, sampleCount: 4 },
  ];

  it('groups subject KPs by chapter and overrides mastery with fresher report data', () => {
    const chapters = buildSubjectChapters(catalog, '物理', reportMastery);
    expect(chapters.map((c) => c.chapter)).toEqual(['第九章 压强', '第十章 浮力']);
    expect(chapters[0]!.items[0]!.mastery).toBe(48);
    expect(chapters[0]!.weakCount).toBe(1);
    expect(chapters[0]!.avgMastery).toBe(67);
    expect(chapters[1]!.weakCount).toBe(1);
    expect(chapters[1]!.unassessedCount).toBe(1);

    const scoped = getScopedSprintKps(chapters, ['第十章 浮力']);
    expect(scoped.map((k) => k.nodeId)).toEqual([3, 4]);
  });

  it('picks weak chapters prioritized by weak count and lowest avg mastery', () => {
    const chapters = buildSubjectChapters(
      [
        makeKp(1, { chapter: '第一章 机械运动', mastery: 92 }),
        makeKp(2, { chapter: '第九章 压强', mastery: 62 }),
        makeKp(3, { chapter: '第十章 浮力', mastery: 45 }),
        makeKp(4, { chapter: '第十章 浮力', mastery: 55 }),
      ],
      '物理',
    );
    expect(pickWeakChapters(chapters, 2)).toEqual(['第十章 浮力', '第九章 压强']);
  });
});

describe('computeSprintReadiness', () => {
  it('computes checkedCount, totalCount, progressPct and weakCount scoped strictly to selected KPs', () => {
    const chapters = buildSubjectChapters(
      [
        makeKp(10, { chapter: '浮力', mastery: 45 }),
        makeKp(11, { chapter: '浮力', mastery: 85 }),
        makeKp(12, { chapter: '浮力', mastery: null }),
        makeKp(13, { chapter: '浮力', mastery: 65 }),
      ],
      '物理',
    );
    const scoped = getScopedSprintKps(chapters, ['浮力']);
    // 999 is outside scope and must not inflate checkedCount
    const stats = computeSprintReadiness(scoped, [10, 11, 999]);
    expect(stats).toEqual({
      checkedCount: 2,
      totalCount: 4,
      progressPct: 50,
      weakCount: 2,
    });
  });

  it('handles empty scope safely without NaN', () => {
    expect(computeSprintReadiness([], [1, 2])).toEqual({
      checkedCount: 0,
      totalCount: 0,
      progressPct: 0,
      weakCount: 0,
    });
  });
});

describe('pickPriorityPdfNodeIds', () => {
  it('prioritizes unchecked + lowest mastery + unassessed before strong or checked KPs and caps at 10', () => {
    const catalog = [
      makeKp(1, { mastery: 90, stars: 5 }), // unchecked, mastered
      makeKp(2, { mastery: 35, stars: 4 }), // unchecked, weakest
      makeKp(3, { mastery: null, stars: 5 }), // unchecked, unassessed
      makeKp(4, { mastery: 55, stars: 4 }), // unchecked, weak
      makeKp(5, { mastery: 20, stars: 5 }), // CHECKED, even though low mastery -> after unchecked
      ...Array.from({ length: 10 }, (_, idx) =>
        makeKp(100 + idx, { mastery: 75 + idx, stars: 3 }),
      ),
    ];
    const chapters = buildSubjectChapters(catalog, '物理');
    const scoped = getScopedSprintKps(chapters, ['第十章 浮力']);

    const ids = pickPriorityPdfNodeIds(scoped, [5]);
    expect(ids).toHaveLength(MAX_SPRINT_PDF_KPS);
    expect(ids.slice(0, 4)).toEqual([2, 4, 3, 100]);
    // Checked node 5 should be pushed behind unchecked nodes (14 unchecked nodes > limit 10)
    expect(ids).not.toContain(5);
  });

  it('includes checked nodes if unchecked count is smaller than limit', () => {
    const chapters = buildSubjectChapters(
      [
        makeKp(10, { mastery: 50 }),
        makeKp(11, { mastery: 30 }),
        makeKp(12, { mastery: 80 }),
      ],
      '物理',
    );
    const scoped = getScopedSprintKps(chapters, ['第十章 浮力']);
    const ids = pickPriorityPdfNodeIds(scoped, [11, 12], 10);
    expect(ids).toEqual([10, 11, 12]);
  });
});

describe('localStorage persistence (jingyun.studio.sprint.v1)', () => {
  it('saves and loads state isolated per userId and subject without clobbering sibling keys', () => {
    const store = makeMemoryStorage();

    saveSprintState(4, '物理', { selectedChapters: ['第十章 浮力'], checkedNodeIds: [201, 202] }, store);
    saveSprintState(4, '数学', { selectedChapters: ['第二十二章 二次函数'], checkedNodeIds: [105] }, store);
    saveSprintState(9, '物理', { selectedChapters: ['第九章 压强'], checkedNodeIds: [204] }, store);

    expect(store.raw.has(SPRINT_STORAGE_KEY)).toBe(true);
    expect(loadSprintState(4, '物理', store)).toEqual({
      selectedChapters: ['第十章 浮力'],
      checkedNodeIds: [201, 202],
    });
    expect(loadSprintState(4, '数学', store)).toEqual({
      selectedChapters: ['第二十二章 二次函数'],
      checkedNodeIds: [105],
    });
    expect(loadSprintState(9, '物理', store)).toEqual({
      selectedChapters: ['第九章 压强'],
      checkedNodeIds: [204],
    });
    expect(loadSprintState(9, '化学', store)).toBeNull();
  });

  it('handles corrupted JSON and throwing storage safely', () => {
    const broken = makeMemoryStorage();
    broken.raw.set(SPRINT_STORAGE_KEY, '{not-valid-json');
    expect(loadSprintState(4, '物理', broken)).toBeNull();

    const throwingStore = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(loadSprintState(4, '物理', throwingStore)).toBeNull();
    expect(() =>
      saveSprintState(4, '物理', { selectedChapters: ['浮力'], checkedNodeIds: [1] }, throwingStore),
    ).not.toThrow();
  });
});
