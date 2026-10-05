import { describe, expect, it } from 'vitest';
import { ApiError, ERROR_CODES } from '@jingyun/contracts';
import type { LessonSegmentDto } from '@jingyun/contracts';
import {
  CHECKLIST_KEYS, bizError, computeChecklist, missingLabels, missingMessages, pendingAnswerIds,
  moveSegment, newSegment, pendingPaperKeys, removeSegment, reseq, totalDuration,
} from '../segments';

const seg = (type: LessonSegmentDto['type'], seq: number, paperId: number | null = null): LessonSegmentDto =>
  ({ seq, type, durationMin: 10, config: {}, resourceId: null, paperId, kpNodeId: null, kpNodeName: null, unitSeq: null });

const FULL: LessonSegmentDto[] = [
  seg('warmup', 1), seg('lecture', 2), seg('practice', 3, 1), seg('summary', 4), seg('homework', 5, 2),
];
const PUBLISHED = new Map([[1, 'published'], [2, 'published']]);

describe('moveSegment(上下移按钮)', () => {
  it('下移交换相邻环节并重排 seq', () => {
    const next = moveSegment(FULL, 0, 1);
    expect(next.map((s) => s.type)).toEqual(['lecture', 'warmup', 'practice', 'summary', 'homework']);
    expect(next.map((s) => s.seq)).toEqual([1, 2, 3, 4, 5]);
  });
  it('上移第 2 个等价于下移第 1 个', () => {
    expect(moveSegment(FULL, 1, -1).map((s) => s.type)).toEqual(moveSegment(FULL, 0, 1).map((s) => s.type));
  });
  it('越界不动并返回原引用(首个上移/末个下移)', () => {
    expect(moveSegment(FULL, 0, -1)).toBe(FULL);
    expect(moveSegment(FULL, FULL.length - 1, 1)).toBe(FULL);
  });
  it('removeSegment 删除并重排 seq', () => {
    const next = removeSegment(FULL, 1);
    expect(next.map((s) => s.type)).toEqual(['warmup', 'practice', 'summary', 'homework']);
    expect(next.map((s) => s.seq)).toEqual([1, 2, 3, 4]);
  });
});

describe('computeChecklist(放宽口径:仅 practice/homework 挂卷门槛)', () => {
  it('practice/homework 挂 published 卷 → 全绿', () => {
    expect(computeChecklist(FULL, PUBLISHED)).toEqual({ practice: true, homework: true });
  });
  it('缺 homework 环节 → homework=true(放宽:不存在不拦截)', () => {
    const noHw = FULL.filter((s) => s.type !== 'homework');
    expect(computeChecklist(noHw, PUBLISHED).homework).toBe(true);
  });
  it('缺 warmup/lecture/summary 不影响门槛(自由编排)', () => {
    const onlyPractice = [seg('practice', 1, 1)];
    expect(computeChecklist(onlyPractice, PUBLISHED)).toEqual({ practice: true, homework: true });
  });
  it('homework 环节存在但未挂卷 → false;挂 draft 卷 → false', () => {
    const noPaper = FULL.map((s) => (s.type === 'homework' ? { ...s, paperId: null } : s));
    expect(computeChecklist(noPaper, PUBLISHED).homework).toBe(false);
    const draftPaper = new Map([[1, 'published'], [2, 'draft']]);
    expect(computeChecklist(FULL, draftPaper).homework).toBe(false);
  });
  it('空编排可直接发布(全绿)', () => {
    expect(computeChecklist([], new Map())).toEqual({ practice: true, homework: true });
  });
});

describe('pendingPaperKeys(发布门槛中待补项)', () => {
  it('全部就绪 → 空', () => {
    expect(pendingPaperKeys(FULL, PUBLISHED)).toEqual([]);
  });
  it('practice 未挂卷 → 仅 practice', () => {
    const noPractice = FULL.map((s) => (s.type === 'practice' ? { ...s, paperId: null } : s));
    expect(pendingPaperKeys(noPractice, PUBLISHED)).toEqual(['practice']);
  });
  it('不含 practice/homework 环节 → 空(不拦截)', () => {
    expect(pendingPaperKeys([seg('warmup', 1), seg('lecture', 2)], new Map())).toEqual([]);
  });
});

describe('missingLabels(4201 发布校验提示)', () => {
  it('detail=键数组(服务端形状)→ 中文清单', () => {
    expect(missingLabels(['homework'])).toEqual(['课后作业']);
    expect(missingLabels(['practice', 'homework'])).toEqual(['随堂练', '课后作业']);
  });
  it('兼容 {missing:[…]} 包装;未知/已不拦截键被忽略', () => {
    expect(missingLabels({ missing: ['homework', 'bogus', 'warmup'] })).toEqual(['课后作业']);
  });
  it('非法 detail → 空数组', () => {
    expect(missingLabels(undefined)).toEqual([]);
    expect(missingLabels('homework')).toEqual([]);
  });
  it('CHECKLIST_KEYS 全键可映射', () => {
    expect(missingLabels([...CHECKLIST_KEYS])).toHaveLength(CHECKLIST_KEYS.length);
  });
});

describe('missingMessages(C3 #P2:含空讲次 empty)', () => {
  it('empty → 空讲次整句;practice/homework → 挂卷整句', () => {
    expect(missingMessages(['empty'])).toEqual(['讲次为空,请先添加环节']);
    expect(missingMessages(['practice', 'homework'])).toEqual(['随堂练需挂一份「已发布」试卷', '课后作业需挂一份「已发布」试卷']);
  });
  it('兼容 {missing:[…]} 包装;未知键忽略;非法 → 空', () => {
    expect(missingMessages({ missing: ['empty', 'bogus'] })).toEqual(['讲次为空,请先添加环节']);
    expect(missingMessages(undefined)).toEqual([]);
    expect(missingMessages('empty')).toEqual([]);
  });
});

describe('pendingAnswerIds(C3 #P2:4501 detail 兼容对象/数组)', () => {
  it('对象 {pendingAnswerIds} → ids(服务端口径)', () => {
    expect(pendingAnswerIds({ pendingAnswerIds: [41, 42, 43] })).toEqual([41, 42, 43]);
  });
  it('裸数组 → ids(历史形状兼容)', () => {
    expect(pendingAnswerIds([41, 42])).toEqual([41, 42]);
  });
  it('非法 detail → 空数组', () => {
    expect(pendingAnswerIds(undefined)).toEqual([]);
    expect(pendingAnswerIds({ foo: 1 })).toEqual([]);
    expect(pendingAnswerIds({ pendingAnswerIds: 'x' })).toEqual([]);
  });
});

describe('bizError / totalDuration / reseq / newSegment', () => {
  it('bizError 提取 ApiError 的 code/detail', () => {
    const e = new ApiError(ERROR_CODES.LESSON_CHECKLIST, '备课检查未通过', ['homework'], 409);
    expect(bizError(e)).toEqual({ code: 4201, message: '备课检查未通过', detail: ['homework'] });
    expect(bizError(new Error('普通错误'))).toBeNull();
    // 形状像但不是 ApiError:改用 instanceof 后不再误认
    expect(bizError(Object.assign(new Error('x'), { code: 4201 }))).toBeNull();
    expect(bizError('not-an-error')).toBeNull();
  });
  it('totalDuration 求和(非法值按 0)', () => {
    expect(totalDuration(FULL)).toBe(50);
    expect(totalDuration([{ ...FULL[0], durationMin: Number.NaN }])).toBe(0);
  });
  it('reseq 已有序时保持元素引用', () => {
    expect(reseq(FULL)[0]).toBe(FULL[0]);
  });
  it('newSegment 给 practice 带 AI 缺省配置,知识点默认空', () => {
    const s = newSegment('practice', 3);
    expect(s.config).toEqual({ ai_guide: true, stuck_alert_min: 3 });
    expect(s.seq).toBe(3);
    expect(s.kpNodeId).toBeNull();
    expect(s.kpNodeName).toBeNull();
  });
});
