/**
 * 智学工坊 · FSRS 每日科学记忆闪卡面板
 * - 调用 GET /student/flashcards/today（支持按学科筛选）、POST /student/flashcards/:id/rate、POST /student/flashcards/review-assignment
 * - 卡片正面/背面切换（含错题复考卡配图与预选选项）、四档 FSRS 熟练度反馈、「忘了」当场追加末尾二次巩固
 * - 每张卡支持直达 `/kp/:nodeId` 知识点学习台与「✨ 问小启」追问
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type {
  AssignmentDto,
  FlashcardRating,
  ReviewCardDto,
  TodayFlashcardsDto,
} from '@jingyun/contracts';
import {
  Button,
  Card,
  EmptyState,
  ProgressBar,
  QuestionFigures,
  Skeleton,
  StatCard,
  Tag,
  TexText,
  useToast,
} from '@jingyun/ui';
import { api, errorMessage, resolveFigureSrc } from '../../api';
import { AiTutorDrawer, type AiTutorContext } from '../../components/AiTutorDrawer';

interface DeckQueueEntry {
  card: ReviewCardDto;
  isRequeue: boolean;
}

const SUBJECT_FILTERS = ['全部', '数学', '物理', '化学'] as const;

const RATING_OPTIONS: { rating: FlashcardRating; label: string; hint: string; cls: string }[] = [
  { rating: 'again', label: '忘了 · 重来', hint: '本轮重现', cls: '!border-red/40 !bg-red-soft !text-red hover:!border-red' },
  { rating: 'hard', label: '吃力', hint: '短期复考', cls: '!border-orange/40 !bg-orange-soft !text-orange hover:!border-orange' },
  { rating: 'good', label: '掌握', hint: '常规间隔', cls: '!border-primary/40 !bg-primary-soft !text-primary hover:!border-primary' },
  { rating: 'easy', label: '秒答', hint: '拉长间隔', cls: '!border-green/40 !bg-green-soft !text-green hover:!border-green' },
];

export function FlashcardPanel() {
  const { toast } = useToast();
  const [subject, setSubject] = useState<string>('全部');
  const [deck, setDeck] = useState<TodayFlashcardsDto | null>(null);
  const [queue, setQueue] = useState<DeckQueueEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [pickedLabels, setPickedLabels] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [creatingReview, setCreatingReview] = useState(false);
  const [createdReview, setCreatedReview] = useState<AssignmentDto | null>(null);
  const [tutorCtx, setTutorCtx] = useState<AiTutorContext | null>(null);

  useEffect(() => {
    let alive = true;
    setDeck(null);
    setQueue([]);
    setError(null);
    api.get('/student/flashcards/today', {
      query: subject === '全部' ? undefined : { subject },
    })
      .then((r) => {
        if (!alive) return;
        setDeck(r.data);
        setQueue(r.data.cards.map((card) => ({ card, isRequeue: false })));
        setIndex(0);
        setFlipped(false);
        setPickedLabels([]);
      })
      .catch((e) => {
        if (alive) setError(errorMessage(e, '今日闪卡队列加载失败，请重试'));
      });
    return () => { alive = false; };
  }, [subject, reload]);

  const initialCount = deck?.cards.length ?? 0;
  const total = queue.length;
  const done = deck != null && initialCount > 0 && index >= total;
  const currentEntry = !done && index < total ? queue[index] : null;
  const current = currentEntry?.card ?? null;
  const hasWrongCard = (deck?.cards ?? []).some((c) => c.cardKind === 'wrong_question');
  const reviewedCount = Math.min(index, total);
  const remainingCount = Math.max(0, total - reviewedCount);
  const progressPct = total > 0 ? Math.round((reviewedCount / total) * 100) : 0;

  const toggleOption = (label: string) => {
    if (!current) return;
    if (current.questionType === 'multi') {
      setPickedLabels((prev) =>
        prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label].sort(),
      );
    } else {
      setPickedLabels((prev) => (prev[0] === label ? [] : [label]));
    }
  };

  const onRate = async (rating: FlashcardRating) => {
    if (!current || !currentEntry || submitting) return;
    if (currentEntry.isRequeue) {
      setFlipped(false);
      setPickedLabels([]);
      setIndex((n) => n + 1);
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/student/flashcards/{id}/rate', {
        params: { id: current.id },
        body: { rating },
      });
      if (rating === 'again') {
        setQueue((prev) => [...prev, { card: current, isRequeue: true }]);
        toast('已记录，本卡将在本轮末尾重现巩固一次');
      } else {
        const days = res.data.scheduledDays;
        toast(days > 0 ? `已记录，约 ${days} 天后再次复习` : '已记录，稍后将继续巩固', { variant: 'success' });
      }
      setFlipped(false);
      setPickedLabels([]);
      setIndex((n) => n + 1);
    } catch (e) {
      toast(errorMessage(e, '提交记忆反馈失败，请重试'), { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const onConfirmRequeue = () => {
    if (!currentEntry?.isRequeue) return;
    toast('已完成当场二次巩固', { variant: 'success' });
    setFlipped(false);
    setPickedLabels([]);
    setIndex((n) => n + 1);
  };

  const onCreateReview = async () => {
    if (creatingReview) return;
    setCreatingReview(true);
    try {
      const res = await api.post('/student/flashcards/review-assignment', {
        body: subject === '全部' ? {} : { subject },
      });
      setCreatedReview(res.data);
      toast(`已生成「${res.data.paperName}」（共 ${res.data.questionCount} 题）`, { variant: 'success' });
    } catch (e) {
      toast(errorMessage(e, '生成今日错题复考单失败，请重试'), { variant: 'error' });
    } finally {
      setCreatingReview(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 概览 + 学科筛选 */}
      <div className="grid grid-cols-3 gap-4">
        <StatCard
          ribbon="primary"
          label="今日到期闪卡"
          value={deck ? `${deck.dueCount} 张` : '—'}
          delta={subject === '全部' ? '数理化全学科' : `当前筛选：${subject}`}
        />
        <StatCard
          ribbon="green"
          label="本轮已复习"
          value={`${reviewedCount} / ${total}`}
          delta={`完成度 ${progressPct}%`}
          deltaTone={progressPct === 100 ? 'up' : undefined}
        />
        <StatCard
          ribbon="orange"
          label="当前待刷"
          value={`${remainingCount} 张`}
          delta={hasWrongCard ? '含到期错题复考卡' : '知识速记巩固中'}
        />
      </div>

      {/* 学科筛选条 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="闪卡学科筛选">
          {SUBJECT_FILTERS.map((s) => {
            const active = subject === s;
            return (
              <button
                key={s}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setSubject(s);
                  setCreatedReview(null);
                }}
                className={`min-h-touch rounded-pill border-[1.5px] px-4 text-xs font-semibold transition-all ${
                  active
                    ? 'border-primary bg-primary text-card shadow-btn-sm'
                    : 'border-line bg-card text-ink-2 hover:border-ink-3'
                }`}
              >
                {s}
              </button>
            );
          })}
        </div>

        <Button className="min-h-touch" onClick={() => setReload((n) => n + 1)}>
          刷新队列 ↻
        </Button>
      </div>

      {/* 生成今日错题复考单成功反馈横幅 */}
      {createdReview && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-[1.5px] border-green/40 bg-green-soft/60 p-4"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-extrabold text-ink">✓ 已物化复考练习单：{createdReview.paperName}</span>
              <Tag tone="green">共 {createdReview.questionCount} 题</Tag>
              <Tag tone="primary">总分 {createdReview.totalScore}</Tag>
            </div>
            <p className="mt-1 text-xs text-ink-2">
              系统已将今日到期的错题复考卡汇总入复考清单，可前往错题与讲义工坊进一步复盘或导出纸质清册。
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/wrong"
              className="min-h-touch inline-flex items-center rounded-[10px] border-[1.5px] border-primary bg-primary px-4 text-xs font-semibold text-card shadow-btn-sm hover:bg-primary-deep"
            >
              前往错题复盘 →
            </Link>
            <Button className="min-h-touch !text-xs" onClick={() => setCreatedReview(null)}>
              收起
            </Button>
          </div>
        </div>
      )}

      {/* 闪卡主体 */}
      <Card
        title="⚡ FSRS 间隔重复记忆卡"
        extra={
          deck && initialCount > 0 ? (
            <span className="text-xs font-semibold tabular-nums text-ink-2">
              进度 {reviewedCount} / {total}
            </span>
          ) : undefined
        }
      >
        {error ? (
          <EmptyState
            icon="⚠"
            text="闪卡加载失败"
            hint={error}
            action={
              <Button variant="primary" className="min-h-touch" onClick={() => setReload((n) => n + 1)}>
                重新加载
              </Button>
            }
          />
        ) : !deck ? (
          <Skeleton className="h-44" lines={4} />
        ) : initialCount === 0 ? (
          <EmptyState
            icon="✓"
            text={subject === '全部' ? '今日记忆打卡已完成' : `「${subject}」今日暂无到期闪卡`}
            hint="今天没有待复习的到期闪卡了，可以切换其他学科或去知识图谱拓展新考点"
            action={
              <Link
                to="/knowledge"
                className="min-h-touch inline-flex items-center rounded-[10px] border-[1.5px] border-primary bg-primary px-4 text-xs font-semibold text-card shadow-btn-sm hover:bg-primary-deep"
              >
                探索学科知识图谱 →
              </Link>
            }
          />
        ) : done ? (
          <div className="flex flex-col items-center gap-3.5 py-5 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-pill bg-green-soft text-2xl text-green" aria-hidden>
              🎉
            </div>
            <div>
              <b className="block text-[16px] text-ink">本轮科学记忆打卡完成！</b>
              <p className="mt-1 text-xs text-ink-2">
                已完成全部 {initialCount} 张到期闪卡复习，FSRS 算法已自动为你排定最佳下次复考日期
              </p>
            </div>
            <div className="w-full max-w-[380px]">
              <ProgressBar value={100} tone="green" />
            </div>
            <div className="mt-1 flex flex-wrap justify-center gap-2.5">
              {hasWrongCard && (
                <Button variant="primary" className="min-h-touch" loading={creatingReview} onClick={() => void onCreateReview()}>
                  生成今日错题复考单
                </Button>
              )}
              <Button className="min-h-touch" onClick={() => setReload((n) => n + 1)}>
                检查新到期卡片
              </Button>
            </div>
          </div>
        ) : current && currentEntry ? (
          <div className="flex flex-col gap-4">
            {/* 进度条 */}
            <div className="flex items-center gap-3">
              <ProgressBar className="flex-1" value={(reviewedCount / Math.max(total, 1)) * 100} tone="primary" />
              <span className="shrink-0 text-xs font-semibold tabular-nums text-ink-3">
                剩余 {remainingCount} 张
              </span>
            </div>

            {/* 翻转卡片容器 */}
            <div className="rounded-lg border-[1.5px] border-line bg-bg/50 p-5 transition-all">
              {/* 顶部元信息 + 知识点学习台直达 */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag tone="primary">{current.subject}</Tag>
                  <Tag tone="gray">{current.kpCode} · {current.kpName}</Tag>
                  <Tag tone={current.cardKind === 'wrong_question' ? 'orange' : 'green'}>
                    {current.cardKind === 'wrong_question' ? '错题复考卡' : '核心考点速记'}
                  </Tag>
                  {currentEntry.isRequeue && <Tag tone="red">当场二次巩固</Tag>}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setTutorCtx({
                        kpNodeId: current.kpNodeId,
                        questionId: current.questionId,
                        title: current.kpName,
                        subtitle: current.frontText,
                      })
                    }
                    className="min-h-touch inline-flex items-center rounded-pill border border-violet/40 bg-violet-soft px-3 text-xs font-semibold text-violet transition-colors hover:border-violet hover:bg-violet hover:text-card"
                  >
                    ✨ 问小启
                  </button>
                  <Link
                    to={`/kp/${current.kpNodeId}`}
                    className="min-h-touch inline-flex items-center rounded-pill border border-primary/35 bg-primary-soft px-3 text-xs font-semibold text-primary transition-colors hover:border-primary hover:bg-primary hover:text-card"
                  >
                    去学该知识点 →
                  </Link>
                </div>
              </div>

              {/* 卡片正面 */}
              <div className="mt-4 rounded-md border border-line bg-card p-5 shadow-card">
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-ink-3">
                  <span>{flipped ? '卡片正面（题干 / 提问）' : '请先在脑海回忆答案，再点击翻面核对'}</span>
                  <span className="tabular-nums">已复习 {current.reps} 次</span>
                </div>
                <div className="text-[15.5px] font-semibold leading-8 text-ink">
                  <TexText src={current.frontText} />
                </div>

                {current.cardKind === 'wrong_question' && (
                  <>
                    {current.figures && current.figures.length > 0 && (
                      <QuestionFigures
                        figures={current.figures}
                        target="stem"
                        resolveSrc={resolveFigureSrc}
                      />
                    )}

                    {current.options && current.options.length > 0 && (
                      <div
                        className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2"
                        role="group"
                        aria-label="错题复考选项"
                      >
                        {current.options.map((opt) => {
                          const isPicked = pickedLabels.includes(opt.label);
                          return (
                            <button
                              key={opt.label}
                              type="button"
                              aria-pressed={isPicked}
                              onClick={() => toggleOption(opt.label)}
                              className={`min-h-touch flex items-center gap-2.5 rounded-[10px] border-[1.5px] px-3.5 py-2 text-left text-[13.5px] transition-all ${
                                isPicked
                                  ? 'border-primary bg-primary-soft text-ink'
                                  : 'border-line bg-card text-ink hover:border-ink-3'
                              }`}
                            >
                              <span
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-pill border text-xs font-bold ${
                                  isPicked
                                    ? 'border-primary bg-primary text-card'
                                    : 'border-line bg-bg text-ink-2'
                                }`}
                              >
                                {opt.label}
                              </span>
                              <span className="min-w-0 flex-1">
                                <TexText src={opt.contentLatex} />
                                {current.figures && current.figures.length > 0 && (
                                  <QuestionFigures
                                    figures={current.figures}
                                    target="option"
                                    anchorRef={opt.label}
                                    compact
                                    resolveSrc={resolveFigureSrc}
                                  />
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* 卡片背面（翻转展开） */}
              {flipped && (
                <div className="mt-3.5 rounded-md border-[1.5px] border-primary/35 bg-primary-soft/60 p-5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-primary">卡片背面 · 参考答案与记忆要点</span>
                    <div className="flex items-center gap-2">
                      {pickedLabels.length > 0 && (
                        <Tag tone="primary">你的预选：{pickedLabels.join(', ')}</Tag>
                      )}
                      <button
                        type="button"
                        onClick={() => setFlipped(false)}
                        className="text-xs font-semibold text-ink-2 hover:text-primary"
                      >
                        合上答案 ↺
                      </button>
                    </div>
                  </div>
                  <div className="text-[14.5px] leading-7 text-ink">
                    <TexText src={current.backText} />
                  </div>
                  {current.cardKind === 'wrong_question' && current.figures && current.figures.length > 0 && (
                    <QuestionFigures
                      figures={current.figures}
                      target="analysis"
                      resolveSrc={resolveFigureSrc}
                    />
                  )}
                </div>
              )}
            </div>

            {/* 翻卡 / 4 档评分按钮 */}
            {!flipped ? (
              <Button variant="primary" block className="min-h-touch" onClick={() => setFlipped(true)}>
                翻看背面答案 ↻
              </Button>
            ) : currentEntry.isRequeue ? (
              <Button
                variant="primary"
                block
                className="min-h-touch"
                onClick={onConfirmRequeue}
              >
                ✓ 已巩固，继续下一张
              </Button>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {RATING_OPTIONS.map((opt) => (
                  <Button
                    key={opt.rating}
                    className={`min-h-touch flex-col !py-2.5 ${opt.cls}`}
                    disabled={submitting}
                    onClick={() => void onRate(opt.rating)}
                  >
                    <span className="font-bold">{opt.label}</span>
                    <span className="text-[11px] opacity-80">{opt.hint}</span>
                  </Button>
                ))}
              </div>
            )}

            {/* 底部错题复考单生成栏 */}
            {hasWrongCard && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3.5">
                <span className="text-xs text-ink-2">
                  本轮队列包含到期错题复考卡，可一键生成今日错题复考练习单
                </span>
                <Button
                  variant="secondary"
                  className="min-h-touch shrink-0"
                  loading={creatingReview}
                  onClick={() => void onCreateReview()}
                >
                  生成今日错题复考单
                </Button>
              </div>
            )}
          </div>
        ) : null}
      </Card>

      <AiTutorDrawer
        open={tutorCtx != null}
        context={tutorCtx}
        onClose={() => setTutorCtx(null)}
      />
    </div>
  );
}
