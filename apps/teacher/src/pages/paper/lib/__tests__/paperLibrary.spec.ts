import { describe, expect, it } from 'vitest';
import type { PaperDto } from '@jingyun/contracts';
import {
  PAPER_LIBRARY_PAGE_SIZE,
  PAPER_TABS,
  PAPER_TYPE_LABEL,
  countByType,
  collectPaperPages,
  filterPapers,
  paperKpNodes,
  paperQuestions,
  paperStatusLabel,
} from '../paperLibrary';

const mk = (id: number, name: string, type: PaperDto['type'], status = 'published'): PaperDto => ({
  id, name, type, totalScore: 30, status, subject: '数学', kpNodes: [], questions: [],
});

const papers: PaperDto[] = [
  mk(1, '第4讲 · 随堂练', 'practice'),
  mk(2, '第3讲课后作业 · 待定系数法', 'homework'),
  mk(3, '期中考试卷 · 一次函数综合', 'exam'),
  mk(4, '第5讲课后作业(草稿)', 'homework', 'draft'),
];

describe('PAPER_TYPE_LABEL(中文口径)', () => {
  it('practice=随堂练 / homework=课后作业 / exam=考试', () => {
    expect(PAPER_TYPE_LABEL.practice).toBe('随堂练');
    expect(PAPER_TYPE_LABEL.homework).toBe('课后作业');
    expect(PAPER_TYPE_LABEL.exam).toBe('考试');
  });
  it('页签首项为「全部」,其后三类齐全', () => {
    expect(PAPER_TABS.map((t) => t.key)).toEqual(['all', 'practice', 'homework', 'exam']);
  });
});

describe('filterPapers(按 type 筛选)', () => {
  it('all → 全部', () => {
    expect(filterPapers(papers, 'all', '').map((p) => p.id)).toEqual([1, 2, 3, 4]);
  });
  it('practice → 仅随堂练', () => {
    expect(filterPapers(papers, 'practice', '').map((p) => p.id)).toEqual([1]);
  });
  it('homework → 仅课后作业(含草稿)', () => {
    expect(filterPapers(papers, 'homework', '').map((p) => p.id)).toEqual([2, 4]);
  });
  it('exam → 仅考试', () => {
    expect(filterPapers(papers, 'exam', '').map((p) => p.id)).toEqual([3]);
  });
});

describe('filterPapers(按试卷名搜索)', () => {
  it('关键词匹配名称,忽略首尾空白', () => {
    expect(filterPapers(papers, 'all', ' 考试 ').map((p) => p.id)).toEqual([3]);
  });
  it('大小写不敏感', () => {
    const withEn = [...papers, mk(5, 'Unit Test Paper', 'exam')];
    expect(filterPapers(withEn, 'all', 'unit').map((p) => p.id)).toEqual([5]);
  });
  it('type + 关键词联合过滤', () => {
    expect(filterPapers(papers, 'homework', '草稿').map((p) => p.id)).toEqual([4]);
  });
  it('无命中 → 空态([])', () => {
    expect(filterPapers(papers, 'all', '不存在的卷名')).toEqual([]);
    expect(filterPapers(papers, 'exam', '随堂练')).toEqual([]);
  });
});

describe('countByType(页签角标)', () => {
  it('all=总数,各类分别计数', () => {
    expect(countByType(papers)).toEqual({ all: 4, practice: 1, homework: 2, exam: 1 });
  });
  it('空列表全 0', () => {
    expect(countByType([])).toEqual({ all: 0, practice: 0, homework: 0, exam: 0 });
  });
});

describe('paperStatusLabel(状态文案)', () => {
  it('published=已发布,其余=草稿', () => {
    expect(paperStatusLabel('published')).toBe('已发布');
    expect(paperStatusLabel('draft')).toBe('草稿');
  });
});

describe('paperQuestions / paperKpNodes(走查 A · 试卷库崩溃防守)', () => {
  it('正常数组 → 原样返回', () => {
    const withQ = { ...mk(1, 'x', 'practice'), questions: [{ seq: 1, questionId: 9, score: 5, type: 'single' as const, stemLatex: 's' }] };
    expect(paperQuestions(withQ)).toHaveLength(1);
    const withKp = { ...mk(1, 'x', 'practice'), kpNodes: [{ id: 1, name: '一次函数' }] };
    expect(paperKpNodes(withKp)).toHaveLength(1);
  });

  it('字段缺失(undefined)→ 兜底空数组,不抛错', () => {
    // 故意脱离 PaperDto 的类型保证,模拟运行时真的缺字段(版本滚动升级 / 半成品对象);
    // 这正是走查 A 想防的场景 —— 类型上"必填"不等于运行时一定给到。
    const broken = { ...mk(1, 'x', 'practice') } as Record<string, unknown>;
    delete broken.questions;
    delete broken.kpNodes;
    const brokenPaper = broken as unknown as PaperDto;
    expect(() => paperQuestions(brokenPaper).length).not.toThrow();
    expect(() => paperKpNodes(brokenPaper).length).not.toThrow();
    expect(paperQuestions(brokenPaper)).toEqual([]);
    expect(paperKpNodes(brokenPaper)).toEqual([]);
  });

  it('字段为 null → 同样兜底空数组', () => {
    const nulled = { ...mk(1, 'x', 'practice'), questions: null, kpNodes: null } as unknown as PaperDto;
    expect(paperQuestions(nulled)).toEqual([]);
    expect(paperKpNodes(nulled)).toEqual([]);
  });

  it('传 null/undefined 本体也不抛错', () => {
    expect(paperQuestions(null)).toEqual([]);
    expect(paperQuestions(undefined)).toEqual([]);
    expect(paperKpNodes(null)).toEqual([]);
  });
});

describe('collectPaperPages', () => {
  it('按后端分页上限 50 拉齐全量试卷,避免请求 size=200 被真实后端拒绝', async () => {
    const pages = [
      [mk(101, '卷 101', 'practice'), mk(102, '卷 102', 'homework')],
      [mk(103, '卷 103', 'exam')],
    ];
    const calls: { page: number; size: number }[] = [];

    const items = await collectPaperPages(async (page, size) => {
      calls.push({ page, size });
      return { items: pages[page - 1] ?? [], total: 3 };
    });

    expect(PAPER_LIBRARY_PAGE_SIZE).toBe(50);
    expect(calls).toEqual([
      { page: 1, size: 50 },
      { page: 2, size: 50 },
    ]);
    expect(items.map((p) => p.id)).toEqual([101, 102, 103]);
  });
});
