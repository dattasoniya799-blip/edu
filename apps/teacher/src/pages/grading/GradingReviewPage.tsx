/**
 * 解答题复核(原型 v0.4 id=t-grade)
 * 名单经真实端点 GET /grading/assignments/{id}/answers(GradingAnswerBriefDto[])驱动学生切换条;
 * 点一项 → GET /grading/answers/{answerId} 看详情复核;review 后该项 pending→graded 刷新;支持只看 pending。
 * 流程:学生切换条 → 作答原稿(照片/文字)→ 解答题人工判分 / 公式填空看 AI 预批 → 改分+评语 → 确认下一份 → 出分
 * 判分口径:解答题(拍照手写,photoUrl 有)由老师人工判分、隐藏 AI 预批卡,评语引导写"哪些知识点掌握不好";
 *          公式填空(文字 LaTeX)仍走 AI 预批,保留预批卡供老师参考。
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, ERROR_CODES } from '@jingyun/contracts';
import type { ErrorCause, GradingAnswerBriefDto, GradingItemDto } from '@jingyun/contracts';
import { Button, Card, EmptyState, Skeleton, Tag, TexText, useToast } from '@jingyun/ui';
import { api } from '../../api';
import { PageHead } from '../Shell';
import { bizError, pendingAnswerIds } from '../lesson/lib/segments';
import { collectPaperPages, paperQuestions } from '../paper/lib/paperLibrary';

const ERROR_CAUSES: { key: ErrorCause; label: string }[] = [
  { key: 'reading', label: '审题失误' },
  { key: 'concept', label: '概念不清' },
  { key: 'calculation', label: '计算粗心' },
  { key: 'method', label: '方法卡壳' },
];
const ERROR_CAUSE_LABEL: Record<ErrorCause, string> = {
  reading: '审题失误',
  concept: '概念不清',
  calculation: '计算粗心',
  method: '方法卡壳',
};

/**
 * 判分满分解析:
 * 1) 若拿到了本作业试卷中该题的卷面分值 pqScore(>0),优先取 pqScore(避免组卷改分后与题库默认 rubric 之和不一致);
 * 2) 否则取 rubricSum = Σ r.score;
 * 3) 若 rubricSum === 0(如公式填空未配 rubric 的防御性兜底),回退 pqScore ?? 5,绝不锁死在 0–0。
 */
export function resolveFullScore(g: GradingItemDto, pqScore?: number): number {
  if (pqScore != null && pqScore > 0) return pqScore;
  const rubricSum = (g.rubric ?? []).reduce((s, r) => s + r.score, 0);
  if (rubricSum > 0) return rubricSum;
  return pqScore ?? 5;
}

export function GradingReviewPage() {
  const { assignmentId: idParam } = useParams();
  const assignmentId = Number(idParam);
  const navigate = useNavigate();
  const { toast } = useToast();

  const [paperName, setPaperName] = useState('');
  const [pqScoreMap, setPqScoreMap] = useState<Map<number, number>>(new Map());
  const [briefs, setBriefs] = useState<GradingAnswerBriefDto[]>([]);
  const [currentId, setCurrentId] = useState<number | null>(null);
  const [detail, setDetail] = useState<GradingItemDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [pendingOnly, setPendingOnly] = useState(false);
  const [score, setScore] = useState('');
  const [comment, setComment] = useState('');
  const [errorCause, setErrorCause] = useState<ErrorCause | null>(null);
  const [loading, setLoading] = useState(true);
  /** 名单加载失败:必须与「真没有主观题」分开 —— 后者会渲染「可直接出分」的主按钮 */
  const [loadError, setLoadError] = useState(false);
  /** 重试用计数器:setCurrentId(currentId) 是同值 setState,React 会直接跳过 */
  const [reload, setReload] = useState(0);
  const [detailReload, setDetailReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loadErrorStatus, setLoadErrorStatus] = useState<number | null>(null);
  /** 作答照片加载失败(seed 的 demo key 无文件 / 直链过期)→ 占位而不是破图 */
  const [photoBroken, setPhotoBroken] = useState(false);

  /** 名单:GET /grading/assignments/{id}/answers(替换原 source.ts 适配层枚举) */
  const loadBriefs = async () => {
    const r = await api.get('/grading/assignments/{id}/answers', { params: { id: assignmentId } });
    return r.data;
  };

  const init = async () => {
    // 名单是本页的命脉:它失败而被当成空态,页面会渲染「✓ 没有需要人工复核的题目,可直接出分」,
    // 教师照着点就会撞服务端 4501 且没有重试入口。所以只有 paperName / 试卷题目分值允许静默失败。
    const [pending, allAssignments, list] = await Promise.all([
      api.get('/grading/pending').catch(() => null),
      api.get('/assignments').catch(() => null),
      loadBriefs(),
    ]);
    const matchedBrief = allAssignments?.data.find((x) => x.id === assignmentId);
    const resolvedPaperName =
      pending?.data.find((x) => x.assignmentId === assignmentId)?.paperName ??
      matchedBrief?.paperName ??
      '';
    if (resolvedPaperName) setPaperName(resolvedPaperName);

    const resolvedPaperId = (matchedBrief as { paperId?: number } | undefined)?.paperId;
    if (resolvedPaperId != null) {
      api.get('/papers/{id}', { params: { id: resolvedPaperId } })
        .then((pr) => setPqScoreMap(new Map(paperQuestions(pr.data).map((pq) => [pq.questionId, pq.score]))))
        .catch(() => undefined);
    } else if (resolvedPaperName) {
      collectPaperPages((page, size) => api.get('/papers', { query: { page, size } }).then((r) => r.data))
        .then((allPapers) => {
          const matchedPaper = allPapers.find((p) => p.name === resolvedPaperName);
          if (matchedPaper) {
            setPqScoreMap(new Map(paperQuestions(matchedPaper).map((pq) => [pq.questionId, pq.score])));
          }
        })
        .catch(() => undefined);
    }

    setBriefs(list);
    const first = list.find((x) => x.status === 'pending') ?? list[0];
    setCurrentId(first ? first.answerId : null);
  };

  useEffect(() => {
    setLoading(true);
    setLoadError(false);
    init()
      .catch((e) => { setBriefs([]); setCurrentId(null); setLoadError(true); setLoadErrorStatus(e instanceof ApiError ? (e.httpStatus ?? null) : null); })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId, reload]);

  // 选中项 → GET /grading/answers/{answerId} 拉详情(原稿 + AI 预批 + rubric)
  useEffect(() => {
    if (currentId == null) { setDetail(null); return; }
    let alive = true;
    setDetailLoading(true);
    api.get('/grading/answers/{id}', { params: { id: currentId } })
      .then((r) => { if (alive) setDetail(r.data); })
      .catch(() => { if (alive) setDetail(null); })
      .finally(() => { if (alive) setDetailLoading(false); });
    return () => { alive = false; };
  }, [currentId, detailReload]);

  // 详情就绪 → 回填得分/评语/错因:已复核回填 finalScore;
  // 解答题(人工判分)留空由老师填,公式填空回填 AI 建议分作参考
  useEffect(() => {
    if (!detail) return;
    setPhotoBroken(false); // 切换学生后重新尝试加载原稿
    if (detail.finalScore != null) setScore(String(detail.finalScore));
    else setScore(detail.photoUrl != null ? '' : String(detail.aiScore ?? 0));
    setComment(detail.comment ?? '');
    setErrorCause(detail.errorCause ?? null);
  }, [detail]);

  const pendingCount = briefs.filter((b) => b.status === 'pending').length;
  // 「只看 pending」客户端过滤(端点亦支持 ?status=pending);保留全量以维持准确计数
  const visible = pendingOnly ? briefs.filter((b) => b.status === 'pending') : briefs;
  const full = detail ? resolveFullScore(detail, pqScoreMap.get(detail.questionId)) : 10;
  // 解答题 = 拍照/手写(photoUrl 有)→ 人工判分、隐藏 AI 预批卡;公式填空 = 文字作答 → 保留 AI 预批
  const isSolution = detail?.photoUrl != null;

  const confirmAndNext = async () => {
    if (!detail) return;
    if (score.trim() === '') { toast('请先填写得分'); return; }
    const value = Number(score);
    if (!Number.isFinite(value) || value < 0 || value > full) {
      toast(`得分需在 0–${full} 之间`);
      return;
    }
    setBusy(true);
    try {
      await api.put('/grading/answers/{id}/review', {
        params: { id: detail.answerId },
        body: {
          finalScore: value,
          ...(comment.trim() ? { comment: comment.trim() } : {}),
          errorCause,
        },
      });
      // 复核后用端点重新拉名单:该项 pending→graded(与服务端口径一致)
      const list = await loadBriefs();
      setBriefs(list);
      const nextPending = list.find((b) => b.status === 'pending');
      if (nextPending && nextPending.answerId !== detail.answerId) {
        setCurrentId(nextPending.answerId);
        toast(`已确认 ${detail.studentName} 得分 ${value}/${full},切换到下一份:${nextPending.studentName}`);
      } else {
        // 无下一份:就地把当前详情刷新为已复核
        setDetail({ ...detail, finalScore: value, comment: comment.trim() || null, errorCause: errorCause ?? null });
        toast(nextPending ? `已确认 ${detail.studentName} 得分 ${value}/${full}` : '全部复核完成,可以出分');
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : '提交失败');
    } finally {
      setBusy(false);
    }
  };

  const finalize = async () => {
    setBusy(true);
    try {
      await api.post('/grading/assignments/{id}/finalize', { params: { id: assignmentId } });
      toast('成绩单已生成,成绩与评语对学生可见');
      navigate('/grading');
    } catch (e) {
      const biz = bizError(e);
      if (biz?.code === ERROR_CODES.GRADING_PENDING) {
        // 4501 detail 为对象 {pendingAnswerIds}(亦兼容裸数组);取 ids 计数(C3 #P2)
        const ids = pendingAnswerIds(biz.detail);
        toast(`仍有 ${ids.length || pendingCount} 份未复核,复核完成后才能出分`, {
          variant: 'error',
          ...(ids.length ? { detail: `待复核答卷号:${ids.join('、')}` } : {}),
        });
      } else {
        toast(e instanceof Error ? e.message : '出分失败', { variant: 'error' });
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div>
        <Skeleton className="mb-5 h-9 w-2/3" />
        <Skeleton className="mb-3.5 h-10 w-full" />
        <div className="grid gap-4" style={{ gridTemplateColumns: 'minmax(0,1fr) 360px' }}>
          <Skeleton className="h-72 w-full" />
          <Skeleton lines={2} className="h-32 w-full" />
        </div>
      </div>
    );
  }
  if (loadError) {
    // 加载失败 ≠ 没有主观题:这里绝不能给「可直接出分」,只给重试。
    // 404/403 是「不是你的作业 / 作业不存在」,不是网络波动(走查 D-3:此前一律说网络波动)
    const notMine = loadErrorStatus === 404 || loadErrorStatus === 403;
    return (
      <div>
        <PageHead
          title={(
            <span>
              <Link className="text-[15px] font-semibold text-primary hover:underline" to="/grading">← 批改</Link>
              <span className="text-ink-3"> / </span>{paperName || '课后作业'} · 主观题复核
            </span>
          )}
          sub={notMine ? '这份作业不在你的批改范围内' : '待复核名单未能加载,暂时无法判断本次作业是否还有主观题待判分'}
        />
        <div className="rounded-lg border border-line bg-card shadow-card">
          <EmptyState
            icon={notMine ? '⊘' : '⚠'}
            text={notMine ? '无权批改或作业不存在' : '待复核名单加载失败'}
            hint={notMine ? '只有布置该作业的教师(或课程授课教师)能批改;请从「作业批改」列表进入自己的作业' : '可能是网络波动。名单没拿到之前不要出分——未复核的主观题会被服务端拦下(4501)'}
            action={(
              <div className="flex gap-2.5">
                <Button onClick={() => navigate('/grading')}>返回批改列表</Button>
                <Button variant="primary" onClick={() => setReload((n) => n + 1)}>重新加载</Button>
              </div>
            )}
          />
        </div>
      </div>
    );
  }
  if (briefs.length === 0) {
    // 空态不做死路:没有主观题的作业(纯客观题/学生跳过主观题)也要能从这里出分(finalize)
    return (
      <div>
        <PageHead
          title={(
            <span>
              <Link className="text-[15px] font-semibold text-primary hover:underline" to="/grading">← 批改</Link>
              <span className="text-ink-3"> / </span>{paperName || '课后作业'} · 主观题复核
            </span>
          )}
          sub="客观题已自动批改完成 · 本次作业没有需要人工复核的主观题作答"
          actions={<Button variant="primary" onClick={finalize} disabled={busy}>完成复核,出分</Button>}
        />
        <div className="rounded-lg border border-line bg-card shadow-card">
          <EmptyState
            icon="✓"
            text="没有需要人工复核的题目,可直接出分"
            hint="出分后成绩单生成,成绩与解析对学生可见"
            action={(
              <div className="flex gap-2.5">
                <Button onClick={() => navigate('/grading')}>返回批改列表</Button>
                <Button variant="primary" onClick={finalize} disabled={busy}>{busy ? '出分中…' : '完成复核,出分'}</Button>
              </div>
            )}
          />
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHead
        title={(
          <span>
            <Link className="text-[15px] font-semibold text-primary hover:underline" to="/grading">← 批改</Link>
            <span className="text-ink-3"> / </span>{paperName || '课后作业'} · 主观题复核
          </span>
        )}
        sub={pendingCount > 0
          ? `客观题已自动批改完成 · 共 ${briefs.length} 份主观题作答,还有 ${pendingCount} 份待人工判分,逐份处理后出分`
          : `客观题已自动批改完成 · ${briefs.length} 份主观题作答已全部复核,可出分`}
        actions={(
          <Button variant="primary" onClick={finalize} disabled={busy}>完成复核,出分</Button>
        )}
      />

      {/* 名单工具条:只看 pending 切换 */}
      <div className="mb-2.5 flex items-center gap-3 text-[12.5px] text-ink-2">
        <label className="flex cursor-pointer items-center gap-1.5">
          <input type="checkbox" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} aria-label="只看待复核" />
          只看待复核
        </label>
        <span className="tabular-nums">共 {briefs.length} 份 · 待复核 {pendingCount} 份</span>
      </div>

      {/* 学生切换条(GradingAnswerBriefDto 驱动) */}
      <div className="mb-4 flex flex-wrap gap-2">
        {visible.length === 0 ? (
          <span className="text-[13px] text-ink-3">已全部复核 ✓(已隐藏已复核,取消「只看待复核」可查看)</span>
        ) : visible.map((b) => {
          const reviewed = b.status === 'graded';
          const active = b.answerId === currentId;
          return (
            <button
              key={b.answerId}
              type="button"
              onClick={() => setCurrentId(b.answerId)}
              className={`rounded-pill border-[1.5px] px-3.5 py-1.5 text-[13px] font-semibold tabular-nums transition-colors ${
                active
                  ? 'border-primary bg-primary text-card'
                  : reviewed
                    ? 'border-green bg-green-soft text-green'
                    : 'border-line bg-card text-ink-2 hover:border-ink-3'
              }`}
            >
              {reviewed
                ? `✓ ${b.studentName} · ${b.finalScore != null ? `${b.finalScore} 分` : '未判分'}${b.errorCause ? ` · ${ERROR_CAUSE_LABEL[b.errorCause]}` : ''} 已复核`
                : `${b.studentName} · 待判分`}
            </button>
          );
        })}
      </div>

      {detailLoading ? (
        <div className="grid items-start gap-4" style={{ gridTemplateColumns: 'minmax(0,1fr) 360px' }}>
          <Skeleton className="h-72 w-full" />
          <Skeleton lines={2} className="h-32 w-full" />
        </div>
      ) : detail ? (
        <div className="grid items-start gap-4" style={{ gridTemplateColumns: 'minmax(0,1fr) 360px' }}>
          {/* 左:原稿(解答题=拍照/手写;公式填空=文字 LaTeX) */}
          <Card title={`${detail.studentName} 的作答 · ${detail.photoUrl ? '手写板原稿' : '文字 / 公式作答'}`}>
            <div className="mb-3 rounded-md border border-line bg-bg px-4 py-3 text-sm leading-[1.9]">
              <TexText src={`${detail.stemLatex}(${full} 分)`} />
            </div>
            {detail.photoUrl ? (
              photoBroken ? (
                <EmptyState icon="🖼" text="作答照片无法加载" hint="文件可能已不存在或直链已过期;刷新页面重取直链" className="py-6" />
              ) : (
                <img
                  src={detail.photoUrl}
                  alt={`${detail.studentName} 的作答照片`}
                  className="w-full rounded-md border border-line bg-card"
                  onError={() => setPhotoBroken(true)}
                />
              )
            ) : detail.textResponse ? (
              <div className="whitespace-pre-wrap rounded-md border border-line px-5 py-4 text-[14.5px] leading-[2.1] text-ink">
                <TexText src={detail.textResponse} />
              </div>
            ) : (
              <EmptyState icon="✎" text="未找到作答原稿" />
            )}
          </Card>

          {/* 右:AI 预批(仅公式填空)+ 教师复核 */}
          <div className="flex flex-col gap-3.5">
            {/* 解答题(拍照手写)由老师人工判分,隐藏 AI 预批卡;公式填空仍走预批,保留供参考 */}
            {!isSolution && (
              <Card title={<span className="inline-flex items-center gap-2">AI 预批 <span className="rounded-[6px] bg-violet-soft px-1.5 py-px text-[11px] font-bold text-violet">AI</span></span>}>
                <div className="flex flex-col gap-2 text-[13px] leading-relaxed">
                  {detail.aiSteps.map((st) => {
                    const rubricStep = detail.rubric.find((r) => r.step === st.step);
                    return (
                      <div key={st.step} className={st.ok ? 'text-green' : 'text-red'}>
                        {st.ok ? '✓' : '✕'} 步骤 {st.step}:{rubricStep?.desc ?? ''}
                        ({st.ok ? rubricStep?.score ?? 0 : 0} / {rubricStep?.score ?? 0} 分)
                        {st.comment && <div className="mt-0.5 pl-4 text-[12.5px] text-ink-2"><TexText src={st.comment} /></div>}
                      </div>
                    );
                  })}
                  <div className="mt-1 border-t border-line pt-2 text-[12.5px] text-ink-2">
                    AI 建议得分 <b className="tabular-nums text-ink">{detail.aiScore ?? '—'} / {full}</b>
                    {detail.aiErrorTags.length > 0 && <> · 错因标签:{detail.aiErrorTags.join('、')}</>}
                  </div>
                </div>
              </Card>
            )}

            <Card title={isSolution ? '人工判分' : '教师复核'}>
              <div className="flex items-center gap-2.5">
                <span className="text-[13px] font-semibold">最终得分</span>
                <input
                  type="number" min={0} max={full}
                  className="w-20 rounded-[10px] border-[1.5px] border-line px-3 py-2 text-center text-[15px] font-bold tabular-nums focus:border-primary focus:outline-none"
                  value={score}
                  onChange={(e) => setScore(e.target.value)}
                  aria-label="最终得分"
                />
                <span className="text-[13px] text-ink-3">/ {full}</span>
                {detail.finalScore != null && <Tag tone="green" className="ml-auto">已复核</Tag>}
              </div>
              <div className="mt-3.5">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-ink-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>错因定性(可选)</span>
                    {detail.studentErrorCause && (
                      <span
                        data-testid="student-error-cause-badge"
                        className="rounded-pill border border-line bg-bg px-2 py-0.5 text-[11px] font-normal text-ink-2"
                      >
                        学生自评：{ERROR_CAUSE_LABEL[detail.studentErrorCause]}
                      </span>
                    )}
                  </div>
                  {errorCause && (
                    <button
                      type="button"
                      className="text-[11.5px] font-medium text-ink-3 hover:text-ink"
                      onClick={() => setErrorCause(null)}
                    >
                      清除错因
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="错因定性">
                  {ERROR_CAUSES.map((c) => {
                    const active = errorCause === c.key;
                    return (
                      <button
                        key={c.key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setErrorCause(active ? null : c.key)}
                        className={`rounded-pill border-[1.5px] px-3 py-1 text-[12px] font-semibold transition-colors ${
                          active
                            ? 'border-orange bg-orange-soft text-orange'
                            : 'border-line bg-card text-ink-2 hover:border-ink-3'
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="mt-3.5 flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-ink-2">点评(将随解析推送给学生)</span>
                <textarea
                  rows={3}
                  className="resize-y rounded-[10px] border-[1.5px] border-line px-3 py-2 text-[13px] leading-relaxed focus:border-primary focus:outline-none"
                  placeholder="点评:该生哪些知识点掌握不好、错在哪一步、下一步怎么补…"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
              </label>
              <Button variant="primary" block className="mt-3.5" onClick={confirmAndNext} disabled={busy}>
                {pendingCount > (detail.finalScore == null ? 1 : 0) ? '确认,下一份 →' : '确认本份'}
              </Button>
            </Card>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-line bg-card shadow-card">
          <EmptyState
            icon="⚠"
            text="未能加载该份作答详情"
            hint="可能是网络波动,请重试"
            action={<Button variant="primary" onClick={() => setDetailReload((n) => n + 1)}>重新加载</Button>}
          />
        </div>
      )}
    </div>
  );
}
