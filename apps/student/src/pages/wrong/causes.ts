import type { ErrorCause } from '@jingyun/contracts';

export const ERROR_CAUSES: { key: ErrorCause; label: string }[] = [
  { key: 'reading', label: '审题失误' },
  { key: 'concept', label: '概念不清' },
  { key: 'calculation', label: '计算粗心' },
  { key: 'method', label: '方法卡壳' },
];

export const ERROR_CAUSE_LABEL: Record<ErrorCause, string> = {
  reading: '审题失误',
  concept: '概念不清',
  calculation: '计算粗心',
  method: '方法卡壳',
};

export function formatNextReviewLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return '今天';
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}
