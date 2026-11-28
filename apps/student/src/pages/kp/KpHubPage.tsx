/**
 * 知识点双模自学中心（/kp/:nodeId）
 * - 顶部：若 hub.lesson 存在，挂载 <DualModeLessonPlayer />，支持三模切换、三套皮肤与「✋ 举手问小启」SSE 流式追问
 * - 下方：《53》精华导读（aiIntuition / imageSummary / sides / quickCheck）、前置与后续胶囊、原书典例真实自测卡片
 * - 防作弊：学生端 hub.examples 默认不下发标准答案与解析；提交自测后调用 POST /student/kp/{nodeId}/examples/{questionId}/check 揭晓
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ApiError,
  type AnswerResponse,
  type AttemptQuestionView,
  type QuestionAnswer,
  type StudentKpHubDto,
} from '@jingyun/contracts';
import {
  AnalysisView,
  Button,
  Card,
  DualModeLessonPlayer,
  EmptyState,
  QuestionFigures,
  Skeleton,
  Tag,
  TexText,
} from '@jingyun/ui';
import { api, errorMessage, resolveFigureSrc, type PostData } from '../../api';
import { AiHandUpDrawer, type AiHandUpContext } from '../../components/AiHandUpDrawer';

type ExampleCheckResult = PostData<'/student/kp/{nodeId}/examples/{questionId}/check'>;

const TYPE_LABEL: Record<string, string> = {
  single: '单选题',
  multi: '多选题',
  blank: '填空题',
  solution: '解答题',
};

function formatCorrectAnswer(a: QuestionAnswer): string {
  if ('choice' in a) return a.choice;
  if ('choices' in a) return [...a.choices].sort().join(', ');
  if ('texts' in a) return a.texts.join('; ');
  return a.referenceLatex;
}

function ExampleSelfCheckCard({ nodeId, q }: { nodeId: number; q: AttemptQuestionView }) {
  const blankCount = useMemo(
    () => Math.max(1, (q.stemLatex.match(/_{3,}|＿{2,}/g) ?? []).length),
    [q.stemLatex],
  );

  const [pickedSingle, setPickedSingle] = useState<string | null>(null);
  const [pickedMulti, setPickedMulti] = useState<string[]>([]);
  const [blankTexts, setBlankTexts] = useState<string[]>(() => Array.from({ length: blankCount }, () => ''));
  const [solutionText, setSolutionText] = useState('');

  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<ExampleCheckResult | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [dirtyAfterCheck, setDirtyAfterCheck] = useState(false);

  const buildResponse = (): AnswerResponse | undefined => {
    if (q.type === 'single') return pickedSingle ? { choice: pickedSingle } : undefined;
    if (q.type === 'multi') return pickedMulti.length > 0 ? { choices: pickedMulti } : undefined;
    if (q.type === 'blank') {
      return blankTexts.some((t) => t.trim() !== '') ? { texts: blankTexts } : undefined;
    }
    return solutionText.trim() !== '' ? { text: solutionText.trim() } : undefined;
  };

  const markDirty = () => {
    if (checkResult != null) setDirtyAfterCheck(true);
    setCheckError(null);
  };

  const handleSubmitOrToggle = async () => {
    if (checking) return;
    if (checkResult != null && !dirtyAfterCheck) {
      setExpanded((v) => !v);
      return;
    }
    setChecking(true);
    setCheckError(null);
    try {
      const response = buildResponse();
      const res = await api.post('/student/kp/{nodeId}/examples/{questionId}/check', {
        params: { nodeId, questionId: q.questionId },
        body: response ? { response } : {},
      });
      setCheckResult(res.data);
      setDirtyAfterCheck(false);
      setExpanded(true);
    } catch (e) {
      if (e instanceof ApiError && e.httpStatus === 403) {
        setCheckError('该题在当前待交作业中，交卷出分后可查看解析');
      } else {
        setCheckError(errorMessage(e, '核对答案与解析失败，请稍后重试'));
      }
    } finally {
      setChecking(false);
    }
  };

  const revealedAnswer = checkResult?.correctAnswer ?? q.correctAnswer ?? null;
  const rightChoices: string[] = useMemo(() => {
    if (!expanded || !revealedAnswer || dirtyAfterCheck) return [];
    if ('choice' in revealedAnswer) return [revealedAnswer.choice];
    if ('choices' in revealedAnswer) return revealedAnswer.choices;
    return [];
  }, [expanded, revealedAnswer, dirtyAfterCheck]);

  const chosenLabels = q.type === 'multi' ? pickedMulti : pickedSingle ? [pickedSingle] : [];
  const analysisFigures = useMemo(() => {
    const extra = checkResult?.analysisFigures ?? [];
    if (extra.length > 0) return extra;
    return q.figures;
  }, [checkResult, q.figures]);

  const buttonLabel = (() => {
    if (checkResult != null && !dirtyAfterCheck) {
      return expanded ? '收起答案与解析' : '查看答案与解析';
    }
    if (dirtyAfterCheck) return '重新提交自测';
    if (q.type === 'solution') return '核对思路与解析';
    return '提交自测 / 查看解析';
  })();

  return (
    <div className="rounded-lg border border-line bg-card p-4 shadow-card">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Tag tone="primary">典例 {q.seq}</Tag>
        <Tag tone="gray">{TYPE_LABEL[q.type] ?? q.type}</Tag>
        <span className="text-xs text-ink-3">原书经典例题自测</span>
      </div>

      <div className="text-[14px] leading-7 text-ink">
        <TexText src={q.stemLatex} />
      </div>
      <QuestionFigures figures={q.figures} target="stem" resolveSrc={resolveFigureSrc} />

      {/* 单选 / 多选作答区 */}
      {(q.type === 'single' || q.type === 'multi') && q.options.length > 0 && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {q.options.map((o) => {
            const isPicked = chosenLabels.includes(o.label);
            const showJudgedStyle = expanded && rightChoices.length > 0 && !dirtyAfterCheck;
            const isRight = showJudgedStyle && rightChoices.includes(o.label);
            const isWrongPicked = showJudgedStyle && isPicked && !rightChoices.includes(o.label);
            const cls = isRight
              ? 'border-green bg-green-soft'
              : isWrongPicked
                ? 'border-red bg-red-soft'
                : isPicked
                  ? 'border-primary bg-primary-soft'
                  : 'border-line bg-bg/50 hover:border-ink-3';
            return (
              <button
                key={o.label}
                type="button"
                aria-pressed={isPicked}
                className={`min-h-touch flex items-center gap-2.5 rounded-[10px] border-[1.5px] px-3.5 py-2 text-left text-[13.5px] transition-all ${cls}`}
                onClick={() => {
                  markDirty();
                  if (q.type === 'single') {
                    setPickedSingle(o.label);
                  } else {
                    setPickedMulti((prev) =>
                      prev.includes(o.label)
                        ? prev.filter((x) => x !== o.label)
                        : [...prev, o.label].sort(),
                    );
                  }
                }}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-pill border border-line bg-card text-xs font-bold">
                  {o.label}
                </span>
                <span className="min-w-0 flex-1">
                  <TexText src={o.contentLatex} />
                  <QuestionFigures
                    figures={q.figures}
                    target="option"
                    anchorRef={o.label}
                    compact
                    resolveSrc={resolveFigureSrc}
                  />
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 填空题作答区 */}
      {q.type === 'blank' && (
        <div className="mt-3 flex flex-col gap-2.5">
          {Array.from({ length: blankCount }, (_, i) => (
            <div key={i} className="flex items-center gap-2.5">
              {blankCount > 1 && (
                <span className="shrink-0 text-xs font-semibold text-ink-3">第 {i + 1} 空</span>
              )}
              <input
                type="text"
                aria-label={blankCount > 1 ? `典例 ${q.seq} 第 ${i + 1} 空` : `典例 ${q.seq} 填空答案`}
                value={blankTexts[i] ?? ''}
                placeholder="输入你的自测答案…"
                onChange={(e) => {
                  markDirty();
                  const val = e.target.value;
                  setBlankTexts((prev) =>
                    Array.from({ length: blankCount }, (_, j) => (j === i ? val : prev[j] ?? '')),
                  );
                }}
                className="min-h-touch w-full max-w-[360px] rounded-[10px] border-[1.5px] border-line bg-card px-3.5 text-[13.5px] text-ink outline-none transition-all focus:border-primary"
              />
            </div>
          ))}
        </div>
      )}

      {/* 解答题独立思考区 */}
      {q.type === 'solution' && (
        <div className="mt-3 flex flex-col gap-2">
          <p className="text-xs text-ink-2">
            建议先在草稿本独立推演关键步骤，或写下简要切入思路后再点击「核对思路与解析」对照评分要点：
          </p>
          <input
            type="text"
            aria-label={`典例 ${q.seq} 思路自测`}
            value={solutionText}
            placeholder="写下你的核心思路或最终结论（选填）…"
            onChange={(e) => {
              markDirty();
              setSolutionText(e.target.value);
            }}
            className="min-h-touch w-full rounded-[10px] border-[1.5px] border-line bg-card px-3.5 text-[13.5px] text-ink outline-none transition-all focus:border-primary"
          />
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          variant={checkResult != null && !dirtyAfterCheck && expanded ? 'secondary' : 'primary'}
          className="min-h-touch"
          loading={checking}
          aria-expanded={expanded}
          onClick={() => void handleSubmitOrToggle()}
        >
          {buttonLabel}
        </Button>
      </div>

      {checkError && (
        <div
          role="alert"
          className="mt-3 rounded-md border border-orange/40 bg-orange-soft/70 px-3.5 py-2.5 text-[13px] font-medium text-orange"
        >
          {checkError}
        </div>
      )}

      {expanded && checkResult && !dirtyAfterCheck && (
        <div className="mt-3 flex flex-col gap-2.5 border-t border-line pt-3">
          {checkResult.judged && checkResult.isCorrect === true && (
            <div className="rounded-md border border-green/40 bg-green-soft px-3.5 py-2 text-[13px] font-bold text-green">
              ✓ 自测回答正确！
            </div>
          )}
          {checkResult.judged && checkResult.isCorrect === false && (
            <div className="rounded-md border border-red/40 bg-red-soft px-3.5 py-2 text-[13px] font-bold text-red">
              ✗ 自测回答有误，请对照下方标准答案与解析订正
            </div>
          )}
          {!checkResult.judged && (
            <div className="rounded-md border border-primary/30 bg-primary-soft/60 px-3.5 py-2 text-[13px] font-semibold text-primary">
              请对照下方标准答案与步骤解析进行自评
            </div>
          )}

          {revealedAnswer != null && (
            <div className="rounded-md bg-green-soft px-3.5 py-2 text-[13px] font-semibold text-green">
              标准答案：<TexText src={formatCorrectAnswer(revealedAnswer)} />
            </div>
          )}

          <QuestionFigures figures={analysisFigures} target="reference" resolveSrc={resolveFigureSrc} />

          {((checkResult.analysisLatex ?? q.analysisLatex)
            || (checkResult.analysisBriefLatex ?? q.analysisBriefLatex)
            || (checkResult.analysisDetailLatex ?? q.analysisDetailLatex)) && (
            <AnalysisView
              brief={checkResult.analysisBriefLatex ?? q.analysisBriefLatex}
              normal={checkResult.analysisLatex ?? q.analysisLatex}
              detail={checkResult.analysisDetailLatex ?? q.analysisDetailLatex}
            />
          )}

          <QuestionFigures figures={analysisFigures} target="analysis" resolveSrc={resolveFigureSrc} />
        </div>
      )}
    </div>
  );
}

export function KpHubPage() {
  const { nodeId: nodeIdStr } = useParams();
  const navigate = useNavigate();
  const nodeId = Number(nodeIdStr);

  const [hub, setHub] = useState<StudentKpHubDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [quickOpen, setQuickOpen] = useState(false);
  const [handUpCtx, setHandUpCtx] = useState<AiHandUpContext | null>(null);

  useEffect(() => {
    if (!Number.isFinite(nodeId) || nodeId <= 0) {
      setError('无效的知识点编号');
      return;
    }
    let alive = true;
    setHub(null);
    setError(null);
    setQuickOpen(false);
    setHandUpCtx(null);

    api.get('/student/kp/{nodeId}/hub', { params: { nodeId } })
      .then((r) => {
        if (!alive) return;
        setHub(r.data);
      })
      .catch((e) => {
        if (!alive) return;
        setError(errorMessage(e, '加载知识点详情失败，请重试'));
      });
    return () => { alive = false; };
  }, [nodeId, reload]);

  if (error) {
    return (
      <div className="mx-auto max-w-[1040px]">
        <div className="mb-4">
          <Button className="min-h-touch" onClick={() => navigate('/kp')}>← 返回知识库</Button>
        </div>
        <Card>
          <EmptyState
            icon="⚠"
            text="知识点加载失败"
            hint={error}
            action={
              <Button variant="primary" className="min-h-touch" onClick={() => setReload((n) => n + 1)}>
                重新加载
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  if (!hub) {
    return (
      <div className="mx-auto flex max-w-[1040px] flex-col gap-4">
        <Skeleton className="h-24" lines={2} />
        <Skeleton className="h-80" lines={4} />
      </div>
    );
  }

  const { node, lesson, prereqs, nextNodes, examples, mastery } = hub;
  const meta = node.meta;
  const stars = meta?.stars ? '★'.repeat(Math.min(5, Math.max(1, Math.round(meta.stars)))) : null;

  const openDefaultHandUp = () => {
    const firstSlide = lesson?.script.slides[0];
    const firstBeat = firstSlide?.beats[0];
    setHandUpCtx({
      kpNodeId: node.id,
      slideSeq: firstSlide?.seq ?? 1,
      beatSeq: firstBeat?.seq ?? 1,
      slideTitle: firstSlide?.title ?? node.name,
      narration: firstBeat?.narration ?? node.summary ?? '',
    });
  };

  return (
    <div className="mx-auto flex max-w-[1080px] flex-col gap-5">
      {/* 顶部信息卡 */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-lg border border-line bg-card p-5 shadow-card">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Button className="min-h-touch !px-3" onClick={() => navigate('/kp')}>
              ← 返回知识库
            </Button>
            {node.grade && <Tag tone="gray">{node.grade}</Tag>}
            {node.chapter && <Tag tone="primary">{node.chapter}</Tag>}
            {node.section && <span className="text-xs font-semibold text-ink-3">{node.section}</span>}
            {stars && <span className="text-xs font-bold text-orange">{stars}</span>}
            {meta?.freq && <Tag tone="orange">{meta.freq}</Tag>}
          </div>
          <h2 className="text-[22px] font-extrabold text-ink">{node.name}</h2>
          {node.summary && (
            <div className="mt-1.5 text-[13.5px] leading-6 text-ink-2">
              <TexText src={node.summary} />
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          <Tag tone={mastery == null ? 'gray' : mastery >= 80 ? 'green' : mastery >= 60 ? 'primary' : 'orange'}>
            {mastery != null ? `当前掌握度 ${mastery}%` : '暂未测评'}
          </Tag>
          {lesson && (
            <Button
              variant="primary"
              className="min-h-touch !border-violet !bg-violet"
              onClick={openDefaultHandUp}
            >
              ✋ 举手问小启
            </Button>
          )}
        </div>
      </div>

      {/* 双模精讲播放器 */}
      {lesson ? (
        <section aria-label="双模精讲课堂">
          <DualModeLessonPlayer
            script={lesson.script}
            initialSkin={lesson.defaultSkin}
            onSelectPrereq={(p) => p.nodeId && navigate(`/kp/${p.nodeId}`)}
            onAskAi={(ctx) =>
              setHandUpCtx({
                kpNodeId: node.id,
                slideSeq: ctx.slideSeq,
                beatSeq: ctx.beatSeq,
                slideTitle: ctx.slideTitle,
                narration: ctx.narration,
              })
            }
          />
        </section>
      ) : (
        <Card>
          <EmptyState
            icon="🎬"
            text="本知识点暂未发布双模精讲课"
            hint="你可以先阅读下方《53》知识清单精华导读并完成秒测与典例练习"
          />
        </Card>
      )}

      {/* 《53》精华导读与侧栏 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card title="《53》精华导读">
            <div className="flex flex-col gap-3.5">
              {meta?.aiIntuition && (
                <div className="rounded-md border border-violet/30 bg-violet-soft/60 p-3.5">
                  <div className="mb-1 text-xs font-bold text-violet">💡 一句话直观理解</div>
                  <div className="text-[13.5px] leading-7 text-ink">
                    <TexText src={meta.aiIntuition} />
                  </div>
                </div>
              )}

              {meta?.imageSummary && (
                <div className="rounded-md border border-primary/30 bg-primary-soft/60 p-3.5">
                  <div className="mb-1 text-xs font-bold text-primary">🖼 图解核心要点</div>
                  <div className="text-[13.5px] leading-7 text-ink">
                    <TexText src={meta.imageSummary} />
                  </div>
                </div>
              )}

              {node.content && (
                <div className="rounded-md border border-line bg-bg/50 p-3.5">
                  <div className="mb-1 text-xs font-bold text-ink-2">📖 知识清单核心条目</div>
                  <div className="whitespace-pre-line text-[13.5px] leading-7 text-ink">
                    <TexText src={node.content} />
                  </div>
                </div>
              )}

              {meta?.quickCheck && (
                <div className="rounded-md border border-green/30 bg-green-soft/50 p-3.5">
                  <div className="mb-1 text-xs font-bold text-green">⚡ 5 秒快问快答</div>
                  <div className="text-[13.5px] leading-7 text-ink">
                    <TexText src={meta.quickCheck.q} />
                  </div>
                  <div className="mt-2">
                    <Button
                      className="min-h-touch"
                      aria-expanded={quickOpen}
                      onClick={() => setQuickOpen((v) => !v)}
                    >
                      {quickOpen ? '收起秒测答案' : '查看秒测答案'}
                    </Button>
                  </div>
                  {quickOpen && (
                    <div className="mt-2.5 rounded-md bg-card p-3 text-[13px] leading-6 text-ink">
                      <TexText src={meta.quickCheck.a} />
                    </div>
                  )}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* 右栏：易错侧栏 + 前置/后续知识链路 */}
        <div className="flex flex-col gap-4">
          {meta?.sides && meta.sides.length > 0 && (
            <Card title="⚠ 易错与拓展侧栏">
              <div className="flex flex-col gap-3">
                {meta.sides.map((s, idx) => (
                  <div key={idx} className="rounded-md border border-orange/30 bg-orange-soft/60 p-3">
                    <div className="mb-1 flex items-center gap-1.5">
                      <Tag tone="orange">{s.kind}</Tag>
                      {s.title && <span className="text-xs font-bold text-ink">{s.title}</span>}
                    </div>
                    <div className="text-[12.5px] leading-6 text-ink-2">
                      <TexText src={s.body} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {(prereqs.length > 0 || nextNodes.length > 0) && (
            <Card title="知识图谱上下游链路">
              {prereqs.length > 0 && (
                <div className="mb-3">
                  <div className="mb-1.5 text-xs font-semibold text-ink-3">前置基础（点击补牢）</div>
                  <div className="flex flex-wrap gap-2">
                    {prereqs.map((p) => (
                      <button
                        key={p.nodeId}
                        type="button"
                        onClick={() => navigate(`/kp/${p.nodeId}`)}
                        className="min-h-touch inline-flex items-center gap-1.5 rounded-pill border border-line bg-bg px-3 text-xs font-semibold text-ink transition-all hover:border-primary hover:text-primary"
                      >
                        <span>← {p.name}</span>
                        {p.crossSubject && <Tag tone="orange">{p.subject}</Tag>}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {nextNodes.length > 0 && (
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-ink-3">后续延伸（进阶学习）</div>
                  <div className="flex flex-wrap gap-2">
                    {nextNodes.map((n) => (
                      <button
                        key={n.nodeId}
                        type="button"
                        onClick={() => navigate(`/kp/${n.nodeId}`)}
                        className="min-h-touch inline-flex items-center gap-1.5 rounded-pill border border-primary/40 bg-primary-soft px-3 text-xs font-semibold text-primary transition-all hover:border-primary"
                      >
                        <span>{n.name} →</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>

      {/* 《53》原书典例自测卡片 */}
      {examples.length > 0 && (
        <section>
          <h3 className="mb-3 text-[16px] font-extrabold text-ink">《53》原书典例自测</h3>
          <div className="flex flex-col gap-3.5">
            {examples.map((ex) => (
              <ExampleSelfCheckCard key={ex.questionId} nodeId={node.id} q={ex} />
            ))}
          </div>
        </section>
      )}

      {/* 课中举手问小启抽屉 */}
      <AiHandUpDrawer
        open={handUpCtx != null}
        context={handUpCtx}
        onClose={() => setHandUpCtx(null)}
      />
    </div>
  );
}
