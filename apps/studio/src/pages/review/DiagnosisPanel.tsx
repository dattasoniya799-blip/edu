/**
 * 智学工坊 · Graph-CAT 图谱二分自适应诊断面板
 * - 发起面板：学科（数学 / 物理 / 化学）+ 摸底范围（全学科 / 年级·章节）+ 题量档位 + 历史诊断记录
 * - 自适应答题面板：进度条、当前探测知识点胶囊、实时掌握度评估、防泄题简洁反馈条、「这道题我不会（跳过）」与提交作答
 * - 完卷或查看历史报告跳转到 `/review/diagnosis/:sessionId/report`
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import type {
  AnswerResponse,
  DiagnosisNextStateDto,
  DiagnosisQuestionView,
  DiagnosisSessionSummaryDto,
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
import { api, errorMessage, resolveFigureSrc, type GetData } from '../../api';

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

type CatalogChapterOption = NonNullable<GetData<'/student/kp/catalog'>['chapters']>[number];

interface SelectedChapterScope {
  grade: string | null;
  chapter: string;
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

function isSupportedSubject(val: string | null): val is (typeof SUBJECTS)[number] {
  return val != null && (SUBJECTS as readonly string[]).includes(val);
}

function resolveChapterScope(
  targetChapter: string,
  list: CatalogChapterOption[],
): SelectedChapterScope {
  const exact = list.find(
    (c) => c.chapter === targetChapter || c.chapter.trim() === targetChapter,
  );
  return exact
    ? { grade: exact.grade ?? null, chapter: exact.chapter }
    : { grade: null, chapter: targetChapter };
}

export function DiagnosisPanel() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();

  const urlSubjectParam = searchParams.get('subject');
  const urlChapterParam = searchParams.get('chapter')?.trim() || null;

  // 发起与历史列表状态
  const [subject, setSubject] = useState<string>(() =>
    isSupportedSubject(urlSubjectParam) ? urlSubjectParam : '数学',
  );
  const [chapters, setChapters] = useState<CatalogChapterOption[]>([]);
  const [gradeFilter, setGradeFilter] = useState<string>('');
  const [selectedScope, setSelectedScope] = useState<SelectedChapterScope | null>(null);
  const [maxQuestions, setMaxQuestions] = useState<number>(8);
  const [sessions, setSessions] = useState<DiagnosisSessionSummaryDto[] | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyReload, setHistoryReload] = useState(0);
  const [starting, setStarting] = useState(false);
  const [resumingId, setResumingId] = useState<number | null>(null);
  const pendingChapterRef = useRef<string | null>(urlChapterParam);
  const lastQuerySigRef = useRef<string>(`${urlSubjectParam ?? ''}||${urlChapterParam ?? ''}`);
  const chaptersLoadedSubjectRef = useRef<string | null>(null);

  // 响应 URL 查询参数变化（如从考前冲刺页直达指定学科与章节摸底）
  useEffect(() => {
    const sig = `${urlSubjectParam ?? ''}||${urlChapterParam ?? ''}`;
    if (sig === lastQuerySigRef.current) return;
    lastQuerySigRef.current = sig;

    const targetSubject = isSupportedSubject(urlSubjectParam) ? urlSubjectParam : subject;
    if (targetSubject !== subject) {
      setSubject(targetSubject);
      setGradeFilter('');
      setSelectedScope(null);
      pendingChapterRef.current = urlChapterParam;
      return;
    }

    // 同学科下仅 chapter 查询参数变化：若当前学科章节列表已就绪，立即基于已加载章节解析选中态
    setGradeFilter('');
    if (chaptersLoadedSubjectRef.current === subject) {
      pendingChapterRef.current = null;
      setSelectedScope(
        urlChapterParam ? resolveChapterScope(urlChapterParam, chapters) : null,
      );
    } else {
      setSelectedScope(null);
      pendingChapterRef.current = urlChapterParam;
    }
  }, [urlSubjectParam, urlChapterParam, subject, chapters]);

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
        if (alive) setSessions(r?.data ?? []);
      })
      .catch((e) => {
        if (alive) setHistoryError(errorMessage(e, '历史诊断记录加载失败，请重试'));
      });
    return () => { alive = false; };
  }, [activeState, historyReload]);

  // 切换学科时拉取该学科章节目录元数据，并在存在 URL 预设章节时自动回填选中
  useEffect(() => {
    if (activeState) return;
    let alive = true;
    chaptersLoadedSubjectRef.current = null;
    setChapters([]);
    api.get('/student/kp/catalog', { query: { subject, limit: 1 } })
      .then((r) => {
        if (!alive) return;
        const list = Array.isArray(r?.data?.chapters) ? r.data.chapters : [];
        chaptersLoadedSubjectRef.current = subject;
        setChapters(list);

        const targetChapter = pendingChapterRef.current;
        if (targetChapter) {
          pendingChapterRef.current = null;
          setSelectedScope(resolveChapterScope(targetChapter, list));
        }
      })
      .catch(() => {
        if (!alive) return;
        chaptersLoadedSubjectRef.current = subject;
        setChapters([]);
        const targetChapter = pendingChapterRef.current;
        if (targetChapter) {
          pendingChapterRef.current = null;
          setSelectedScope({ grade: null, chapter: targetChapter });
        }
      });
    return () => { alive = false; };
  }, [subject, activeState]);

  const scopeGrades = useMemo(
    () => [...new Set(chapters.map((c) => c.grade).filter((g): g is string => !!g))],
    [chapters],
  );

  const visibleChapters = useMemo(
    () => (gradeFilter ? chapters.filter((c) => c.grade === gradeFilter) : chapters),
    [chapters, gradeFilter],
  );

  const selectSubject = (nextSubject: string) => {
    pendingChapterRef.current = null;
    setSubject(nextSubject);
    setGradeFilter('');
    setSelectedScope(null);
  };

  const handleStart = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const r = await api.post('/student/diagnosis/sessions', {
        body: {
          subject,
          ...(selectedScope?.grade ? { grade: selectedScope.grade } : {}),
          ...(selectedScope?.chapter ? { chapter: selectedScope.chapter } : {}),
          maxQuestions,
        },
      });
      if (r.data.status === 'completed' || !r.data.currentQuestion) {
        navigate(`/review/diagnosis/${r.data.sessionId}/report`);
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
        navigate(`/review/diagnosis/${r.data.sessionId}/report`);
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

  const advanceDiagnosis = (next: DiagnosisNextStateDto) => {
    if (next.status === 'completed' || !next.currentQuestion) {
      toast('Graph-CAT 自适应诊断已收敛，正在生成断点星图报告', { variant: 'success' });
      navigate(`/review/diagnosis/${next.sessionId}/report`);
      return;
    }
    setActiveState(next);
    setDraft(null);
    questionStartRef.current = Date.now();
  };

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
      advanceDiagnosis(r.data);
    } catch (e) {
      toast(errorMessage(e, '提交本题失败，请重试'), { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkipQuestion = async () => {
    if (!activeState || !currentQ || submitting) return;
    setSubmitting(true);
    const timeSpentSec = Math.max(1, Math.round((Date.now() - questionStartRef.current) / 1000));
    try {
      const r = await api.post('/student/diagnosis/sessions/{id}/answer', {
        params: { id: activeState.sessionId },
        body: {
          questionId: currentQ.questionId,
          skipped: true,
          timeSpentSec,
        },
      });
      advanceDiagnosis(r.data);
    } catch (e) {
      toast(errorMessage(e, '跳过本题失败，请重试'), { variant: 'error' });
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
      <div className="flex flex-col gap-4">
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
              <Tag tone="primary">🧭 当前探测：{currentQ.kpCode} · {currentQ.kpName}</Tag>
              <Tag tone="green">实时掌握度评估 {activeState.estimatedMasteryAvg}%</Tag>
            </div>
          </div>
          <ProgressBar value={pct} />
        </div>

        {/* 上一题状态反馈横幅（防泄题：诊断作答中不展示标准答案与解析） */}
        {fb && (
          <div
            role="status"
            className={`rounded-lg border px-4 py-3 text-[13px] font-bold leading-6 ${
              fb.isCorrect
                ? 'border-green/40 bg-green-soft text-green'
                : fb.skipped
                  ? 'border-orange/40 bg-orange-soft text-orange'
                  : 'border-red/40 bg-red-soft text-red'
            }`}
          >
            {fb.isCorrect
              ? '✓ 作答正确，继续探测进阶节点'
              : fb.skipped
                ? '已记为待巩固，正在回溯前置基础'
                : '✗ 已记录薄弱信号，系统正在追踪前置基础'}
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

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <span className="text-xs text-ink-3">
              不确定答案时请直接点「这道题我不会」，避免盲猜掩盖真实薄弱点
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                className="min-h-touch shrink-0"
                disabled={submitting}
                onClick={() => void handleSkipQuestion()}
              >
                这道题我不会（跳过）
              </Button>
              <Button
                variant="primary"
                className="min-h-touch shrink-0"
                disabled={!canSubmit || submitting}
                loading={submitting}
                onClick={() => void handleSubmitAnswer()}
              >
                提交本题并继续
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- 发起面板 + 历史记录 ----------------
  const selectedScopeText = selectedScope
    ? `${selectedScope.grade ? `${selectedScope.grade}·` : ''}${selectedScope.chapter}`
    : '全学科综合摸底';

  return (
    <div className="flex flex-col gap-5">
      {/* 发起配置卡 */}
      <Card title="发起新的知识图谱摸底">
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
                    onClick={() => selectSubject(s)}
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

          {/* 年级与章节范围选择器 */}
          <div>
            <div className="mb-2 text-xs font-bold text-ink-2">选择摸底范围（全学科或指定年级·章节）</div>

            {scopeGrades.length > 1 && (
              <div className="mb-2.5 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-ink-3">年级筛选：</span>
                <button
                  type="button"
                  aria-pressed={gradeFilter === ''}
                  onClick={() => setGradeFilter('')}
                  className={`min-h-touch rounded-pill border-[1.5px] px-3.5 text-xs font-semibold transition-all ${
                    gradeFilter === ''
                      ? 'border-primary bg-primary text-card shadow-btn-sm'
                      : 'border-line bg-card text-ink-2 hover:border-ink-3'
                  }`}
                >
                  全部年级
                </button>
                {scopeGrades.map((g) => {
                  const active = gradeFilter === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setGradeFilter(active ? '' : g)}
                      className={`min-h-touch rounded-pill border-[1.5px] px-3.5 text-xs font-semibold transition-all ${
                        active
                          ? 'border-primary bg-primary text-card shadow-btn-sm'
                          : 'border-line bg-card text-ink-2 hover:border-ink-3'
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={selectedScope === null}
                onClick={() => setSelectedScope(null)}
                className={`min-h-touch rounded-pill border-[1.5px] px-4 text-xs font-semibold transition-all ${
                  selectedScope === null
                    ? 'border-primary bg-primary text-card shadow-btn-sm'
                    : 'border-line bg-card text-ink-2 hover:border-ink-3'
                }`}
              >
                全学科综合摸底
              </button>
              {visibleChapters.map((c) => {
                const key = `${c.grade ?? ''}||${c.chapter}`;
                const active =
                  selectedScope?.chapter === c.chapter
                  && (selectedScope.grade ?? null) === (c.grade ?? null);
                const label = c.grade ? `${c.grade}·${c.chapter}` : c.chapter;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    className={`min-h-touch rounded-pill border-[1.5px] px-3.5 text-xs font-semibold transition-all ${
                      active
                        ? 'border-primary bg-primary text-card shadow-btn-sm'
                        : 'border-line bg-card text-ink-2 hover:border-ink-3'
                    }`}
                    onClick={() =>
                      setSelectedScope(active ? null : { grade: c.grade ?? null, chapter: c.chapter })
                    }
                  >
                    {label} ({c.count})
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
              当前已选：<b className="text-ink">{subject}</b> · <b className="text-ink">{selectedScopeText}</b> · <b className="text-ink">最多 {maxQuestions} 题</b>（若提前收敛将自动出报告）
            </span>
            <Button
              variant="primary"
              className="min-h-touch shrink-0"
              loading={starting}
              onClick={() => void handleStart()}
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
            hint="选择上方的学科、范围与题量档位，点击「开始图谱二分摸底」即可生成你的首份知识星图报告"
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
                    <span className="text-[13.5px] font-bold tabular-nums text-ink">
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
                    onClick={() => void handleResume(s.id)}
                  >
                    继续摸底
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    className="min-h-touch shrink-0"
                    onClick={() => navigate(`/review/diagnosis/${s.id}/report`)}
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
