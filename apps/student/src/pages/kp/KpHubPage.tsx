/**
 * 知识点双模自学中心（/kp/:nodeId）
 * - 顶部：若 hub.lesson 存在，挂载 <DualModeLessonPlayer />，支持三模切换、三套皮肤与「✋ 举手问小启」SSE 流式追问
 * - 下方：《53》精华导读（aiIntuition / imageSummary / sides / quickCheck）、前置与后续胶囊、原书典例自测卡片
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { AttemptQuestionView, QuestionAnswer, StudentKpHubDto } from '@jingyun/contracts';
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
import { api, errorMessage, resolveFigureSrc } from '../../api';
import { AiHandUpDrawer, type AiHandUpContext } from '../../components/AiHandUpDrawer';

function formatCorrectAnswer(a: QuestionAnswer): string {
  if ('choice' in a) return a.choice;
  if ('choices' in a) return [...a.choices].sort().join(', ');
  if ('texts' in a) return a.texts.join('; ');
  return a.referenceLatex;
}

function ExampleSelfCheckCard({ q }: { q: AttemptQuestionView }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);

  return (
    <div className="rounded-lg border border-line bg-card p-4 shadow-card">
      <div className="mb-2 flex items-center gap-2">
        <Tag tone="primary">典例 {q.seq}</Tag>
        <span className="text-xs text-ink-3">原书经典例题自测</span>
      </div>

      <div className="text-[14px] leading-7 text-ink">
        <TexText src={q.stemLatex} />
      </div>
      <QuestionFigures figures={q.figures} target="stem" resolveSrc={resolveFigureSrc} />

      {q.options.length > 0 && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {q.options.map((o) => {
            const isPicked = picked === o.label;
            const correctChoice = q.correctAnswer && 'choice' in q.correctAnswer ? q.correctAnswer.choice : null;
            const isRight = showAnswer && correctChoice === o.label;
            const isWrongPicked = showAnswer && isPicked && correctChoice != null && correctChoice !== o.label;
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
                onClick={() => setPicked(o.label)}
                className={`min-h-touch flex items-center gap-2.5 rounded-[10px] border-[1.5px] px-3.5 py-2 text-left text-[13.5px] transition-all ${cls}`}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-pill border border-line bg-card text-xs font-bold">
                  {o.label}
                </span>
                <TexText src={o.contentLatex} />
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          variant={showAnswer ? 'secondary' : 'primary'}
          className="min-h-touch"
          aria-expanded={showAnswer}
          onClick={() => setShowAnswer((v) => !v)}
        >
          {showAnswer ? '收起答案与解析' : '核对答案与解析'}
        </Button>
      </div>

      {showAnswer && (
        <div className="mt-3 flex flex-col gap-2.5 border-t border-line pt-3">
          {q.correctAnswer != null && (
            <div className="rounded-md bg-green-soft px-3.5 py-2 text-[13px] font-semibold text-green">
              标准答案：<TexText src={formatCorrectAnswer(q.correctAnswer)} />
            </div>
          )}
          {(q.analysisLatex || q.analysisBriefLatex || q.analysisDetailLatex) && (
            <AnalysisView
              brief={q.analysisBriefLatex}
              normal={q.analysisLatex}
              detail={q.analysisDetailLatex}
            />
          )}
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
      <div className="mx-auto max-w-[1040px] flex flex-col gap-4">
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
              <ExampleSelfCheckCard key={ex.questionId} q={ex} />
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
