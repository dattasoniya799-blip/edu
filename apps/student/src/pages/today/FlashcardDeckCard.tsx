/**
 * 每日 3 分钟速刷闪卡 (FSRS):
 * 拉取今日待刷闪卡队列 → 正面展示学科/知识点/自测题 → 翻看背面答案 → 四档记忆反馈
 * 若队列含到期错题复考卡，支持一键生成今日错题复考单 (kind = 'review')。
 */
import { useEffect, useState } from 'react';
import type { AssignmentDto, FlashcardRating, TodayFlashcardsDto } from '@jingyun/contracts';
import { Button, Card, EmptyState, ProgressBar, Skeleton, Tag, TexText, useToast } from '@jingyun/ui';
import { api, errorMessage } from '../../api';

export interface FlashcardDeckCardProps {
  /** 生成今日错题复考单成功后的回调 */
  onReviewCreated?: (assignment: AssignmentDto) => void;
}

const RATING_OPTIONS: { rating: FlashcardRating; label: string; cls: string }[] = [
  { rating: 'again', label: '重来 (Again)', cls: '!border-red/40 !bg-red-soft !text-red hover:!border-red' },
  { rating: 'hard', label: '吃力 (Hard)', cls: '!border-orange/40 !bg-orange-soft !text-orange hover:!border-orange' },
  { rating: 'good', label: '掌握 (Good)', cls: '!border-primary/40 !bg-primary-soft !text-primary hover:!border-primary' },
  { rating: 'easy', label: '秒答 (Easy)', cls: '!border-green/40 !bg-green-soft !text-green hover:!border-green' },
];

export function FlashcardDeckCard({ onReviewCreated }: FlashcardDeckCardProps) {
  const { toast } = useToast();
  const [deck, setDeck] = useState<TodayFlashcardsDto | null>(null);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [creatingReview, setCreatingReview] = useState(false);

  useEffect(() => {
    let active = true;
    setDeck(null);
    setError(false);
    api.get('/student/flashcards/today')
      .then((r) => {
        if (!active) return;
        setDeck(r.data);
        setIndex(0);
        setFlipped(false);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => { active = false; };
  }, [reload]);

  const cards = deck?.cards ?? [];
  const total = cards.length;
  const done = deck != null && index >= total;
  const current = !done ? cards[index] : null;
  const hasWrongCard = cards.some((c) => c.cardKind === 'wrong_question');
  const reviewedCount = Math.min(index, total);

  const onRate = async (rating: FlashcardRating) => {
    if (!current || submitting) return;
    setSubmitting(true);
    try {
      const res = await api.post('/student/flashcards/{id}/rate', {
        params: { id: current.id },
        body: { rating },
      });
      const days = res.data.scheduledDays;
      toast(days > 0 ? `已记录，约 ${days} 天后复考` : '已记录，稍后将继续巩固');
      setFlipped(false);
      setIndex((n) => n + 1);
    } catch (e) {
      toast(errorMessage(e, '提交反馈失败，请重试'));
    } finally {
      setSubmitting(false);
    }
  };

  const onCreateReview = async () => {
    if (creatingReview) return;
    setCreatingReview(true);
    try {
      const res = await api.post('/student/flashcards/review-assignment', { body: {} });
      toast('已生成今日错题复考单');
      onReviewCreated?.(res.data);
    } catch (e) {
      toast(errorMessage(e, '生成复考单失败，请重试'));
    } finally {
      setCreatingReview(false);
    }
  };

  const extra = deck && total > 0 ? (
    <span className="text-xs font-semibold tabular-nums text-ink-2">
      已刷 {reviewedCount} / {total}
    </span>
  ) : undefined;

  return (
    <Card title="每日 3 分钟速刷闪卡" extra={extra}>
      {error ? (
        <EmptyState
          icon="⚠"
          text="闪卡加载失败"
          hint="可能是网络波动，请重试"
          action={
            <Button variant="primary" className="min-h-touch" onClick={() => setReload((n) => n + 1)}>
              重新加载
            </Button>
          }
        />
      ) : !deck ? (
        <Skeleton className="h-24" lines={3} />
      ) : total === 0 ? (
        <EmptyState
          icon="✓"
          text="今日记忆打卡已完成"
          hint="今天没有待复习的到期闪卡了，明天再来巩固吧"
        />
      ) : done ? (
        <div className="flex flex-col items-center gap-3 py-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-pill bg-green-soft text-2xl text-green" aria-hidden>
            🎉
          </div>
          <div>
            <b className="block text-[15px] text-ink">今日记忆打卡完成！</b>
            <p className="mt-1 text-xs text-ink-2">
              已完成今日全部 {total} 张闪卡复习，FSRS 已为你安排最佳复考节奏
            </p>
          </div>
          <div className="w-full max-w-[360px]">
            <ProgressBar value={100} tone="green" />
          </div>
          <div className="mt-1 flex flex-wrap justify-center gap-2.5">
            {hasWrongCard && (
              <Button variant="primary" className="min-h-touch" loading={creatingReview} onClick={onCreateReview}>
                生成今日错题复考单
              </Button>
            )}
            <Button className="min-h-touch" onClick={() => setReload((n) => n + 1)}>
              刷新闪卡队列
            </Button>
          </div>
        </div>
      ) : current ? (
        <div className="flex flex-col gap-3.5">
          <div className="flex items-center gap-3">
            <ProgressBar className="flex-1" value={(reviewedCount / Math.max(total, 1)) * 100} tone="primary" />
            <span className="shrink-0 text-xs tabular-nums text-ink-3">
              剩余 {total - reviewedCount} 张
            </span>
          </div>

          <div className="rounded-md border border-line bg-bg/50 p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <Tag tone="violet">{current.subject}</Tag>
              <Tag tone="primary">{current.kpName}</Tag>
              <Tag tone={current.cardKind === 'wrong_question' ? 'orange' : 'green'}>
                {current.cardKind === 'wrong_question' ? '错题复考' : '知识速记'}
              </Tag>
            </div>
            <div className="mt-3 text-[15px] font-semibold leading-7 text-ink">
              <TexText src={current.frontText} />
            </div>
          </div>

          {!flipped ? (
            <Button variant="primary" block className="min-h-touch" onClick={() => setFlipped(true)}>
              翻看答案
            </Button>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="rounded-md border border-primary/30 bg-primary-soft/60 p-4">
                <div className="mb-1 text-xs font-bold text-primary">参考答案与记忆要点</div>
                <div className="text-sm leading-7 text-ink">
                  <TexText src={current.backText} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {RATING_OPTIONS.map((opt) => (
                  <Button
                    key={opt.rating}
                    className={`min-h-touch ${opt.cls}`}
                    disabled={submitting}
                    onClick={() => onRate(opt.rating)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {hasWrongCard && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <span className="text-xs text-ink-2">
                队列含到期的错题复考卡，可一键生成复考练习卷巩固
              </span>
              <Button
                className="min-h-touch shrink-0 !border-violet !text-violet"
                loading={creatingReview}
                onClick={onCreateReview}
              >
                生成今日错题复考单
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </Card>
  );
}
