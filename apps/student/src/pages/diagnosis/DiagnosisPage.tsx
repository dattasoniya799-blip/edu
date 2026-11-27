/**
 * Graph-CAT 图谱二分自适应知识诊断页（/diagnosis）
 * - 发起面板：学科（数学 / 物理 / 化学）+ 题量档位（极速 8 题 / 标准 12 题）+ 历史诊断记录
 * - 自适应答题面板：进度条、当前探测知识点胶囊、实时预估掌握率、上一题即时反馈横幅、单选/多选/填空作答、收敛跳报告页
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type {
  AnswerResponse,
  DiagnosisNextStateDto,
  DiagnosisQuestionView,
  DiagnosisSessionSummaryDto,
  QuestionAnswer,
} from '@jingyun/contracts';
import {
  Button,
  Card,
  EmptyState,
  MathInput,
  ProgressBar,
  QuestionFigures,
  Skeleton,
  Tag,
  TexText,
  useToast,
} from '@jingyun/ui';
import { api, errorMessage, resolveFigureSrc } from '../../api';

const SUBJECTS = ['数学', '物理', '化学'] as const;

const TIERS = [
  { value: 8, label: '极速 8 题', hint: '约 8~12 分钟 · 高信息量二分收敛' },
  { value: 12, label: '标准 12 题', hint: '约 15 分钟 · 更细致定位薄弱分支' },
] as const;

const TYPE_LABEL: Record<string, string> = {
  single: '单选题',
  multi: '多选题',
  blank: '填空题',
  solution: '解答题',
};

function formatCorrectAnswer(ans: QuestionAnswer): string {
  if ('choice' in ans) return ans.choice;
  if ('choices' in ans) return [...ans.choices].sort().join(', ');
  if ('texts' in ans) return ans.texts.join('; ');
  return ans.referenceLatex;
}

function isResponseReady(q: DiagnosisQuestionView, r: AnswerResponse | null): boolean {
  if (!r) return false;
  if (q.type === 'single') return 'choice' in r && r.choice.trim() !== '';
  if (q.type === 'multi') return 'choices' in r && r.choices.length > 0;
  if (q.type === 'blank') return 'texts' in r && r.texts.some((t) => t.trim() !== '');
  return ('text' in r && r.text.trim() !== '') || ('photoOssKey' in r && r.photoOssKey.trim() !== '');
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`;
}

export function DiagnosisPage() {
  const navigate = useNavigate();
  const { toast } = useToast();

  // 发起与历史列表状态
  const [subject, setSubject] = useState<string>('数学');
  const [maxQuestions, setMaxQuestions] = useState<number>(8);
  const [sessions, setSessions] = useState<DiagnosisSessionSummaryDto[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyReload, setHistoryReload] = useState(0);
  const [starting, setStarting] = useState(false);
  const [resumingId, setResumingId] = useState<number | null>(null);

  // 进行中的自适应诊断状态
  const [activeState, setActiveState] = useState<DiagnosisNextStateDto | null>(null);
  const [draft, setDraft] = useState<AnswerResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const questionStartRef = useRef<number>(Date.now());

  useEffect(() => {
    if (activeState) return;
    let alive = true;
    setSessions(null);
    setHistoryError(null);
    api.get('/student/diagnosis/sessions')
      .then((r) => {
        if (alive) setSessions(r.data);
      })
      .catch((e) => {
        if (alive) setHistoryError(errorMessage(e, '历史诊断记录加载失败，请重试'));
      });
    return () => { alive = false; };
  }, [activeState, historyReload]);

  const handleStart = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const r = await api.post('/student/diagnosis/sessions', {
        body: { subject, maxQuestions },
      });
      if (r.data.status === 'completed' || !r.data.currentQuestion) {
        navigate(`/diagnosis/${r.data.sessionId}/report`);
        return;
      }
      setActiveState(r.data);
      setDraft(null);
      questionStartRef.current = Date.now();
    } catch (e) {
      toast(errorMessage(e, '发起知识摸底失败，请重试'), { variant: 'error' });
    } finally {
      setStarting(false);
    }
  };

  const handleResume = async (sessionId: number) => {
    if (resumingId != null) return;
    setResumingId(sessionId);
    try {
      const r = await api.get('/student/diagnosis/sessions/{id}/state', { params: { id: sessionId } });
      if (r.data.status === 'completed' || !r.data.currentQuestion) {
        navigate(`/diagnosis/${r.data.sessionId}/report`);
        return;
      }
      setActiveState(r.data);
      setDraft(null);
      questionStartRef.current = Date.now();
    } catch (e) {
      toast(errorMessage(e, '恢复摸底会话失败，请重试'), { variant: 'error' });
    } finally {
      setResumingId(null);
    }
  };

  const currentQ = activeState?.currentQuestion ?? null;
  const canSubmit = useMemo(
    () => (currentQ ? isResponseReady(currentQ, draft) : false),
    [currentQ, draft],
  );

  const handleSubmitAnswer = async () => {
    if (!activeState || !currentQ || !draft || !canSubmit || submitting) return;
    setSubmitting(true);
    const timeSpentSec = Math.max(1, Math.round((Date.now() - questionStartRef.current) / 1000));
    try {
      const r = await api.post('/student/diagnosis/sessions/{id}/answer', {
        params: { id: activeState.sessionId },
        body: {
          questionId: currentQ.questionId,
          response: draft,
          timeSpentSec,
        },
      });
      const next = r.data;
      if (next.status === 'completed' || !next.currentQuestion) {
        toast('Graph-CAT 自适应诊断已收敛，正在生成断点星图报告', { variant: 'success' });
        navigate(`/diagnosis/${next.sessionId}/report`);
        return;
      }
      setActiveState(next);
      setDraft(null);
      questionStartRef.current = Date.now();
    } catch (e) {
      toast(errorMessage(e, '提交本题失败，请重试'), { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  // ---------------- 自适应答题面板 ----------------
  if (activeState && currentQ) {
    const stepNo = Math.min(activeState.answeredCount + 1, activeState.maxQuestions);
    const pct = Math.round((activeState.answeredCount / Math.max(1, activeState.maxQuestions)) * 100);
    const fb = activeState.lastFeedback;
    const chosen = draft == null ? [] : 'choice' in draft ? [draft.choice] : 'choices' in draft ? draft.choices : [];
    const blanks = Math.max(1, (currentQ.stemLatex.match(/_{3,}|＿{2,}/g) ?? []).length);
    const blankTexts = draft && 'texts' in draft ? draft.texts : [];

    const pickOption = (label: string) => {
      if (currentQ.type === 'single') {
        setDraft({ choice: label });
      } else {
        setDraft((prev) => {
          const prevChosen = prev && 'choices' in prev ? prev.choices : [];
          const next = prevChosen.includes(label)
            ? prevChosen.filter((x) => x !== label)
            : [...prevChosen, label].sort();
          return next.length > 0 ? { choices: next } : null;
        });
      }
    };

    const setBlank = (i: number, val: string) => {
      setDraft((prev) => {
        const prevTexts = prev && 'texts' in prev ? prev.texts : [];
        const next = Array.from({ length: blanks }, (_, j) => (j === i ? val : prevTexts[j] ?? ''));
        return next.some((t) => t.trim() !== '') ? { texts: next } : null;
      });
    };

    return (
      <div className="mx-auto flex max-w-[920px] flex-col gap-4">
        {/* 顶部进度与当前探测知识点 */}
        <div className="rounded-lg border border-line bg-card p-5 shadow-card">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                className="min-h-touch !px-3"
                onClick={() => {
                  setActiveState(null);
                  setDraft(null);
                  setHistoryReload((n) => n + 1);
                }}
              >
                ← 暂存退出
              </Button>
              <Tag tone="primary">{activeState.subject}</Tag>
              <span className="text-[14px] font-extrabold tabular-nums text-ink">
                第 {stepNo} / {activeState.maxQuestions} 题
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Tag tone="violet">🧭 当前探测：{currentQ.kpCode} · {currentQ.kpName}</Tag>
              <Tag tone="green">实时预估掌握率 {activeState.estimatedMasteryAvg}%</Tag>
            </div>
          </div>
          <ProgressBar value={pct} />
        </div>

        {/* 上一题即时对错反馈横幅 */}
        {fb && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-3 text-[13px] leading-6 ${
              fb.isCorrect
                ? 'border-green/40 bg-green-soft text-green'
                : 'border-red/40 bg-red-soft text-ink'
            }`}
          >
            {fb.isCorrect ? (
              <div className="font-bold">✓ 上一题回答正确！系统已沿《53》图谱提升关联前置节点掌握度并切换高一阶探测点。</div>
            ) : (
              <div>
                <div className="font-bold text-red">
                  ✕ 上一题回答错误 · 正确答案：<TexText src={formatCorrectAnswer(fb.correctAnswer)} />
                </div>
                {fb.analysisLatex && (
                  <div className="mt-1 text-ink-2">
                    <span className="font-semibold text-ink">简析：</span>
                    <TexText src={fb.analysisLatex} />
                  </div>
                )}
                <div className="mt-1 text-xs text-red">系统已自动沿前置依赖边回溯，定位根源断点…</div>
              </div>
            )}
          </div>
        )}

        {/* 题面卡片 */}
        <div className="rounded-lg border border-line bg-card p-6 shadow-card">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Tag tone="primary">{TYPE_LABEL[currentQ.type] ?? currentQ.type}</Tag>
            <Tag tone="gray">{currentQ.kpCode} · {currentQ.kpName}</Tag>
          </div>

          <div className="text-[15.5px] leading-8 text-ink">
            <TexText src={currentQ.stemLatex} />
          </div>
          <QuestionFigures figures={currentQ.figures} target="stem" resolveSrc={resolveFigureSrc} />

          {/* 作答区 */}
          <div className="mt-5">
            {(currentQ.type === 'single' || currentQ.type === 'multi') && (
              <div className="flex flex-col gap-2.5" role="listbox" aria-label="诊断题选项">
                {currentQ.options.map((o) => {
                  const picked = chosen.includes(o.label);
                  return (
                    <button
                      key={o.label}
                      type="button"
                      aria-pressed={picked}
                      onClick={() => pickOption(o.label)}
                      className={`min-h-touch flex w-full items-center gap-3 rounded-md border-[1.5px] px-4 py-2.5 text-left text-sm transition-all ${
                        picked
                          ? 'border-primary bg-primary-soft text-ink'
                          : 'border-line bg-card text-ink hover:border-ink-3'
                      }`}
                    >
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-pill border text-xs font-bold ${
                          picked
                            ? 'border-primary bg-primary text-card'
                            : 'border-line bg-bg text-ink-2'
                        }`}
                      >
                        {o.label}
                      </span>
                      <span className="min-w-0 flex-1">
                        <TexText src={o.contentLatex} />
                        <QuestionFigures
                          figures={currentQ.figures}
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

            {currentQ.type === 'blank' && (
              <div className="flex flex-col gap-3">
                {Array.from({ length: blanks }, (_, i) => (
                  <div key={i} className="flex items-start gap-2.5">
                    <span className="mt-2.5 shrink-0 text-xs font-semibold text-ink-3">第 {i + 1} 空</span>
                    <MathInput
                      value={blankTexts[i] ?? ''}
                      ariaLabel={`第 ${i + 1} 空`}
                      placeholder="输入答案；如需分数、根号或上下标请点击「公式」"
                      onChange={(v) => setBlank(i, v)}
                    />
                  </div>
                ))}
              </div>
            )}

            {currentQ.type === 'solution' && (
              <input
                type="text"
                aria-label="简要作答"
                value={draft && 'text' in draft ? draft.text : ''}
                placeholder="请输入简要思路或结论"
                onChange={(e) => setDraft(e.target.value.trim() ? { text: e.target.value } : null)}
                className="min-h-touch w-full rounded-[10px] border-[1.5px] border-line bg-card px-3.5 text-sm text-ink outline-none focus:border-primary"
              />
            )}
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
            <span className="text-xs text-ink-3">
              图谱二分探测会根据本题正误动态收束范围，达到置信阈值即提前生成报告
            </span>
            <Button
              variant="primary"
              className="min-h-touch shrink-0"
              disabled={!canSubmit || submitting}
              loading={submitting}
              onClick={handleSubmitAnswer}
            >
              提交本题并继续
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- 发起面板 + 历史记录 ----------------
  return (
    <div className="mx-auto flex max-w-[980px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[21px] font-extrabold text-ink">🧭 Graph-CAT 图谱二分自适应摸底</h2>
          <p className="mt-1 text-[13px] text-ink-2">
            基于《53》知识点前置依赖网络与 BKT 后验传播，8~12 分钟精准溯源根源薄弱断点并开具提分学习处方
          </p>
        </div>
      </div>

      {/* 发起配置卡 */}
      <Card title="发起新的知识摸底">
        <div className="flex flex-col gap-5">
          <div>
            <div className="mb-2 text-xs font-bold text-ink-2">选择诊断学科</div>
            <div className="flex flex-wrap gap-2.5">
              {SUBJECTS.map((s) => {
                const active = subject === s;
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSubject(s)}
                    className={`min-h-touch rounded-pill border-[1.5px] px-5 text-[13.5px] font-semibold transition-all ${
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
          </div>

          <div>
            <div className="mb-2 text-xs font-bold text-ink-2">选择题量档位</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {TIERS.map((t) => {
                const active = maxQuestions === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMaxQuestions(t.value)}
                    className={`min-h-touch flex flex-col items-start rounded-md border-[1.5px] px-4 py-3 text-left transition-all ${
                      active
                        ? 'border-primary bg-primary-soft'
                        : 'border-line bg-bg/50 hover:border-ink-3'
                    }`}
                  >
                    <span className={`text-[14px] font-extrabold ${active ? 'text-primary' : 'text-ink'}`}>
                      {t.label}
                    </span>
                    <span className="mt-0.5 text-xs text-ink-2">{t.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <span className="text-xs text-ink-3">
              当前已选：<b className="text-ink">{subject}</b> · <b className="text-ink">最多 {maxQuestions} 题</b>（若提前收敛将自动出报告）
            </span>
            <Button
              variant="primary"
              className="min-h-touch shrink-0"
              loading={starting}
              onClick={handleStart}
            >
              🚀 开始图谱二分摸底
            </Button>
          </div>
        </div>
      </Card>

      {/* 历史诊断记录 */}
      <Card title="我的历史摸底记录">
        {historyError ? (
          <EmptyState
            icon="⚠"
            text="记录加载失败"
            hint={historyError}
            action={
              <Button variant="primary" className="min-h-touch" onClick={() => setHistoryReload((n) => n + 1)}>
                重新加载
              </Button>
            }
          />
        ) : !sessions ? (
          <Skeleton className="h-16" lines={3} />
        ) : sessions.length === 0 ? (
          <EmptyState
            icon="🧭"
            text="还没有摸底记录"
            hint="选择上方的学科与题量档位，点击「开始图谱二分摸底」即可生成你的首份知识星图报告"
          />
        ) : (
          <div className="flex flex-col gap-3">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-bg/50 p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag tone="primary">{s.subject}</Tag>
                    <Tag tone={s.status === 'completed' ? 'green' : 'orange'}>
                      {s.status === 'completed' ? '已完成' : '进行中'}
                    </Tag>
                    <span className="text-[13.5px] font-bold text-ink">
                      已答 {s.answeredCount} / {s.maxQuestions} 题 · 答对 {s.correctCount} 题
                    </span>
                    {s.status === 'completed' && (
                      <Tag tone={s.rootGapCount > 0 ? 'red' : 'green'}>
                        {s.rootGapCount > 0 ? `定位 ${s.rootGapCount} 个根源断点` : '基础链路稳固'}
                      </Tag>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-ink-3">
                    开始时间：{fmtTime(s.startedAt)}
                    {s.completedAt ? ` · 完成时间：${fmtTime(s.completedAt)}` : ''}
                  </div>
                </div>

                {s.status === 'in_progress' ? (
                  <Button
                    variant="primary"
                    className="min-h-touch shrink-0"
                    loading={resumingId === s.id}
                    onClick={() => handleResume(s.id)}
                  >
                    继续摸底
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    className="min-h-touch shrink-0"
                    onClick={() => navigate(`/diagnosis/${s.id}/report`)}
                  >
                    查看断点报告
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
