/**
 * 智学工坊 · 站内交互重练与复考答题台（/practice/:assignmentId）
 * - 支持错题单题重做、一键重练全部错题、FSRS 每日记忆复考单与常规练习单的站内闭环作答
 * - 启动/断点续答：优先恢复 ?attempt= 快照，否则 POST /student/attempts（409 冲突自动回退
 *   GET /student/assignments?status=all 定位 myAttempt.attemptId 并加载 GET /student/attempts/{id}）
 * - 全题型作答：single / multi / blank（MathInput）/ solution（文本草稿），单题即时判分与交卷出分
 * - 交卷后展示成绩汇总、逐题对错标、参考答案与三档解析（AnalysisView）、双模讲题弹窗与小启追问
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ApiError,
  ERROR_CODES,
  type AnswerDto,
  type AnswerResponse,
  type AssignmentDto,
  type AssignmentKind,
  type AttemptDto,
  type AttemptQuestionView,
  type QuestionAnswer,
} from '@jingyun/contracts';
import {
  AnalysisView,
  Button,
  Card,
  EmptyState,
  MathInput,
  Modal,
  OssImage,
  ProgressBar,
  QuestionFigures,
  Skeleton,
  Tag,
  TexText,
  useToast,
} from '@jingyun/ui';
import { api, errorMessage, resolveFigureSrc } from '../../api';
import { AiTutorDrawer, type AiTutorContext } from '../../components/AiTutorDrawer';
import { QuestionExplainerModal } from '../../components/QuestionExplainerModal';
import { TextSelectionPopover } from '../../components/TextSelectionPopover';

interface InstantFeedback {
  judged: boolean;
  isCorrect: boolean | null;
  correctAnswer: string | null;
  analysisLatex: string | null;
  restored?: boolean;
}

const KIND_LABEL: Record<AssignmentKind, string> = {
  homework: '课后作业',
  in_class: '随堂练',
  correction: '订正练',
  wrong_redo: '错题重练',
  consolidation: '巩固练',
  review: '记忆复考',
};

const TYPE_LABEL: Record<string, string> = {
  single: '单选题',
  multi: '多选题',
  blank: '填空题',
  solution: '解答题',
};

function isConflictAlreadyExists(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  return e.httpStatus === 409 && (e.message.includes('已存在') || e.message.includes('唯一约束'));
}

function isAttemptConflict(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false;
  return e.httpStatus === 409 || e.code === ERROR_CODES.ATTEMPT_STATE;
}

function isDraftReady(q: AttemptQuestionView, r: AnswerResponse | null): boolean {
  if (!r) return false;
  if (q.type === 'single') return 'choice' in r && r.choice.trim() !== '';
  if (q.type === 'multi') return 'choices' in r && r.choices.length > 0;
  if (q.type === 'blank') return 'texts' in r && r.texts.some((t) => t.trim() !== '');
  return ('text' in r && r.text.trim() !== '') || ('photoOssKey' in r && r.photoOssKey.trim() !== '');
}

function formatCorrectAnswer(a: QuestionAnswer): string {
  if ('choice' in a) return a.choice;
  if ('choices' in a) return [...a.choices].sort().join(', ');
  if ('texts' in a) return a.texts.join('；');
  return a.referenceLatex;
}

function renderMyAnswer(r: AnswerResponse | null): { text: string; photoOssKey?: string } {
  if (r == null) return { text: '未作答' };
  if ('choice' in r) return { text: r.choice };
  if ('choices' in r) return { text: [...r.choices].sort().join(', ') };
  if ('texts' in r) return { text: r.texts.join('；') };
  if ('photoOssKey' in r) return { text: r.photoOssKey, photoOssKey: r.photoOssKey };
  return { text: r.text };
}

function deriveInitialMaps(at: AttemptDto): {
  answers: Record<number, AnswerDto>;
  feedbacks: Record<number, InstantFeedback>;
  flagged: Record<number, boolean>;
} {
  const answers: Record<number, AnswerDto> = {};
  const feedbacks: Record<number, InstantFeedback> = {};
  const flagged: Record<number, boolean> = {};
  for (const ans of at.answers) {
    answers[ans.questionId] = ans;
    flagged[ans.questionId] = ans.flagged;
    if (ans.response != null) {
      feedbacks[ans.questionId] = {
        judged: ans.isCorrect != null,
        isCorrect: ans.isCorrect,
        correctAnswer: null,
        analysisLatex: null,
        restored: true,
      };
    }
  }
  return { answers, feedbacks, flagged };
}

interface AnsweringQuestionCardProps {
  q: AttemptQuestionView;
  saved: AnswerDto | undefined;
  feedback: InstantFeedback | undefined;
  draft: AnswerResponse | null;
  flagged: boolean;
  saving: boolean;
  redoKind: boolean;
  onDraft: (next: AnswerResponse | null) => void;
  onToggleFlag: () => void;
  onSaveAnswer: () => void;
}

function AnsweringQuestionCard({
  q,
  saved,
  feedback,
  draft,
  flagged,
  saving,
  redoKind,
  onDraft,
  onToggleFlag,
  onSaveAnswer,
}: AnsweringQuestionCardProps) {
  // 客观题一经判定即锁定（与后端 AttemptService 判后锁题口径一致）；解答题/待复核公式填空交卷前允许修改
  const unjudged = q.type === 'solution' || (feedback != null && !feedback.judged);
  const locked = saved?.response != null && !unjudged;

  const fromResp = (r: AnswerResponse | null | undefined): string[] => {
    if (!r) return [];
    if ('choice' in r) return [r.choice];
    if ('choices' in r) return r.choices;
    return [];
  };

  const chosen = fromResp(locked ? saved?.response : draft ?? saved?.response);
  const blanks = useMemo(
    () => Math.max(1, (q.stemLatex.match(/_{3,}|＿{2,}/g) ?? []).length),
    [q.stemLatex],
  );
  const blankTexts = useMemo(() => {
    if (locked) return saved?.response && 'texts' in saved.response ? saved.response.texts : [];
    if (draft && 'texts' in draft) return draft.texts;
    if (saved?.response && 'texts' in saved.response) return saved.response.texts;
    return [];
  }, [locked, saved, draft]);

  const solutionText = useMemo(() => {
    if (draft && 'text' in draft) return draft.text;
    if (saved?.response && 'text' in saved.response) return saved.response.text;
    return '';
  }, [draft, saved]);

  const correctChoices: string[] | null = useMemo(() => {
    if (!feedback?.judged) return null;
    if (feedback.isCorrect) return chosen;
    if (feedback.correctAnswer) {
      return feedback.correctAnswer.split(',').map((s) => s.trim()).filter(Boolean);
    }
    if (q.correctAnswer) {
      if ('choice' in q.correctAnswer) return [q.correctAnswer.choice];
      if ('choices' in q.correctAnswer) return q.correctAnswer.choices;
    }
    return null;
  }, [feedback, chosen, q.correctAnswer]);

  const pickOption = (label: string) => {
    if (locked) return;
    if (q.type === 'single') {
      onDraft({ choice: label });
      return;
    }
    const next = chosen.includes(label)
      ? chosen.filter((l) => l !== label)
      : [...chosen, label].sort();
    onDraft(next.length > 0 ? { choices: next } : null);
  };

  const setBlank = (index: number, value: string) => {
    if (locked) return;
    const next = Array.from({ length: blanks }, (_, i) => (i === index ? value : blankTexts[i] ?? ''));
    onDraft(next.some((t) => t.trim() !== '') ? { texts: next } : null);
  };

  const canSave = !locked && isDraftReady(q, draft);

  return (
    <article
      id={`practice-q-${q.questionId}`}
      aria-label={`第 ${q.seq} 题`}
      className="rounded-lg border border-line bg-card p-5 shadow-card"
    >
      {/* 题号与元信息 */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-[13.5px] font-extrabold tabular-nums text-primary">第 {q.seq} 题</span>
        <Tag tone={q.type === 'solution' ? 'green' : 'primary'}>
          {TYPE_LABEL[q.type] ?? q.type}
        </Tag>
        {redoKind && <Tag tone="orange">复考巩固</Tag>}
        {flagged && <Tag tone="orange">⚑ 已标记</Tag>}
        {feedback?.judged && feedback.isCorrect === true && <Tag tone="green">✓ 回答正确</Tag>}
        {feedback?.judged && feedback.isCorrect === false && <Tag tone="red">✕ 回答错误</Tag>}
        {feedback && !feedback.judged && <Tag tone="violet">已保存 · 待复核</Tag>}
        <span className="ml-auto text-xs font-medium tabular-nums text-ink-3">本题 {q.score} 分</span>
      </div>

      {/* 题干与插图 */}
      <div className="text-[15px] leading-8 text-ink">
        <TexText src={q.stemLatex} />
      </div>
      <QuestionFigures figures={q.figures} target="stem" resolveSrc={resolveFigureSrc} />

      {/* 作答区 */}
      <div className="mt-4">
        {(q.type === 'single' || q.type === 'multi') && (
          <div className="flex flex-col gap-2.5" role="group" aria-label={`第 ${q.seq} 题选项`}>
            {q.options.map((opt) => {
              const isChosen = chosen.includes(opt.label);
              const state = correctChoices != null
                ? correctChoices.includes(opt.label)
                  ? 'correct'
                  : isChosen
                    ? 'wrong'
                    : 'idle'
                : isChosen
                  ? 'chosen'
                  : 'idle';

              const frameCls = {
                idle: 'border-line bg-card hover:border-ink-3',
                chosen: 'border-primary bg-primary-soft',
                correct: 'border-green bg-green-soft',
                wrong: 'border-red bg-red-soft',
              }[state];

              const badgeCls = {
                idle: 'border-line bg-bg text-ink-2',
                chosen: 'border-primary bg-primary text-card',
                correct: 'border-green bg-green text-card',
                wrong: 'border-red bg-red text-card',
              }[state];

              return (
                <button
                  key={opt.label}
                  type="button"
                  disabled={locked}
                  aria-pressed={isChosen}
                  onClick={() => pickOption(opt.label)}
                  className={`min-h-touch flex w-full items-center gap-3 rounded-md border-[1.5px] px-4 py-2.5 text-left text-sm transition-all disabled:cursor-default ${frameCls}`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-pill border text-xs font-bold ${badgeCls}`}
                  >
                    {opt.label}
                  </span>
                  <span className="min-w-0 flex-1">
                    <TexText src={opt.contentLatex} />
                    <QuestionFigures
                      figures={q.figures}
                      target="option"
                      anchorRef={opt.label}
                      compact
                      resolveSrc={resolveFigureSrc}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {q.type === 'blank' && (
          <div className="flex flex-col gap-3">
            {Array.from({ length: blanks }, (_, i) => (
              <div key={i} className="flex items-start gap-2.5">
                <span className="mt-2.5 shrink-0 text-xs font-semibold text-ink-3">第 {i + 1} 空</span>
                <MathInput
                  value={blankTexts[i] ?? ''}
                  disabled={locked}
                  ariaLabel={`第 ${q.seq} 题第 ${i + 1} 空`}
                  placeholder="输入答案（如 x=-1）；如需分数、根号或上下标请点击「公式」"
                  onChange={(val) => setBlank(i, val)}
                />
              </div>
            ))}
          </div>
        )}

        {q.type === 'solution' && (
          <div className="flex flex-col gap-2">
            <label
              htmlFor={`solution-input-${q.questionId}`}
              className="text-xs font-semibold text-ink-2"
            >
              解答思路与过程草稿（支持直接输入或写下关键步骤与结论）
            </label>
            <textarea
              id={`solution-input-${q.questionId}`}
              rows={4}
              value={solutionText}
              placeholder="请输入本题的解题步骤、公式推导与最终结论…"
              onChange={(e) => {
                const v = e.target.value;
                onDraft(v.trim() !== '' ? { text: v } : null);
              }}
              className="w-full rounded-[10px] border-[1.5px] border-line bg-bg/50 p-3.5 text-sm leading-6 text-ink outline-none transition-all focus:border-primary focus:bg-card"
            />
          </div>
        )}
      </div>

      {/* 即时判分反馈 */}
      {feedback && (
        <div className="mt-4">
          {!feedback.judged ? (
            <div className="rounded-md border border-violet/30 bg-violet-soft px-4 py-3 text-[13px] leading-6 text-violet">
              {q.type === 'solution'
                ? '✓ 解答草稿已保存；交卷后可对照参考答案与双模讲题复盘。'
                : '✓ 作答已保存 · 待复核：交卷前仍可修订，交卷后可查看参考答案与解析。'}
            </div>
          ) : feedback.restored ? (
            <div className="rounded-md border border-line bg-bg px-4 py-3 text-[13px] leading-6 text-ink-2">
              {feedback.isCorrect ? '✓ 本题已作答（正确）' : '✕ 本题已作答（错误）'} · 已从上次进度恢复，交卷后查看完整解析
            </div>
          ) : feedback.isCorrect ? (
            <div className="rounded-md border border-green/35 bg-green-soft px-4 py-3 text-[13px] font-semibold leading-6 text-green">
              ✓ 回答正确！继续保持，完成后点击下方「交卷并出分」同步错题与掌握度。
            </div>
          ) : (
            <div className="rounded-md border border-red/35 bg-red-soft px-4 py-3 text-[13px] leading-7">
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-red">✕ 回答错误</b>
                {feedback.correctAnswer != null && (
                  <span className="text-ink">
                    正确答案：<TexText src={feedback.correctAnswer} />
                  </span>
                )}
              </div>
              {feedback.analysisLatex && (
                <div className="mt-1.5 text-ink-2">
                  <b className="mr-1.5 text-ink">即时解析</b>
                  <TexText src={feedback.analysisLatex} />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 底部操作条 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-line pt-3.5">
        <Button
          className={`min-h-touch !text-xs ${flagged ? '!border-orange !bg-orange-soft !text-orange' : ''}`}
          onClick={onToggleFlag}
        >
          ⚑ {flagged ? '取消标记' : '标记疑难'}
        </Button>

        {!locked ? (
          <Button
            variant="primary"
            className="min-h-touch min-w-[132px]"
            disabled={!canSave || saving}
            loading={saving}
            onClick={onSaveAnswer}
          >
            {saved?.response != null ? '更新本题作答' : '确认本题答案'}
          </Button>
        ) : (
          <span className="text-xs font-semibold text-ink-3">本题已判定锁定</span>
        )}
      </div>
    </article>
  );
}

export function PracticeAttemptPage() {
  const { assignmentId: assignmentIdStr } = useParams();
  const assignmentId = Number(assignmentIdStr);
  const [searchParams, setSearchParams] = useSearchParams();
  const attemptParam = searchParams.get('attempt');
  const attemptIdInUrl = attemptParam && Number.isInteger(Number(attemptParam)) && Number(attemptParam) > 0
    ? Number(attemptParam)
    : null;
  const navigate = useNavigate();
  const { toast } = useToast();

  const [assignment, setAssignment] = useState<AssignmentDto | null>(null);
  const [attempt, setAttempt] = useState<AttemptDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadSeq, setReloadSeq] = useState(0);

  const [answersByQid, setAnswersByQid] = useState<Record<number, AnswerDto>>({});
  const [feedbackByQid, setFeedbackByQid] = useState<Record<number, InstantFeedback>>({});
  const [flaggedByQid, setFlaggedByQid] = useState<Record<number, boolean>>({});
  const [drafts, setDrafts] = useState<Record<number, AnswerResponse | null>>({});
  const [savingQid, setSavingQid] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [explainerQid, setExplainerQid] = useState<number | null>(null);
  const [tutorCtx, setTutorCtx] = useState<AiTutorContext | null>(null);
  const pageStartRef = useRef<number>(Date.now());
  const resumedNoticeRef = useRef(false);
  const loadedAttemptRef = useRef<{ assignmentId: number; attemptId: number; reloadSeq: number } | null>(null);

  // 并行加载练习单元信息（用于标题、题型来源与不计分说明）
  useEffect(() => {
    if (!Number.isInteger(assignmentId) || assignmentId <= 0) {
      setAssignment(null);
      return;
    }
    let alive = true;
    api.get('/student/assignments', { query: { status: 'all' } })
      .then((r) => {
        if (alive) setAssignment(r.data.find((a) => a.id === assignmentId) ?? null);
      })
      .catch(() => {
        if (alive) setAssignment(null);
      });
    return () => { alive = false; };
  }, [assignmentId]);

  const applyAttemptSnapshot = useCallback((at: AttemptDto) => {
    setAttempt(at);
    const derived = deriveInitialMaps(at);
    setAnswersByQid(derived.answers);
    setFeedbackByQid(derived.feedbacks);
    setFlaggedByQid(derived.flagged);
    setDrafts({});
    pageStartRef.current = Date.now();
  }, []);

  // 启动或恢复本次作答（含 409 已存在/已完成自动回退至 GET /student/assignments → GET /student/attempts/{id}）
  useEffect(() => {
    if (!Number.isInteger(assignmentId) || assignmentId <= 0) {
      setLoading(false);
      setLoadError('无效的练习单编号');
      setAttempt(null);
      return;
    }

    if (
      attemptIdInUrl != null
      && loadedAttemptRef.current?.assignmentId === assignmentId
      && loadedAttemptRef.current?.attemptId === attemptIdInUrl
      && loadedAttemptRef.current?.reloadSeq === reloadSeq
    ) {
      return;
    }

    let alive = true;
    setLoading(true);
    setLoadError(null);
    resumedNoticeRef.current = false;

    const loadFallbackFromAssignments = async (): Promise<AttemptDto | null> => {
      const listRes = await api.get('/student/assignments', { query: { status: 'all' } });
      const found = listRes.data.find((a) => a.id === assignmentId);
      if (alive && found) setAssignment(found);
      const existingAttemptId = found?.myAttempt?.attemptId;
      if (existingAttemptId != null) {
        const detailRes = await api.get('/student/attempts/{id}', { params: { id: existingAttemptId } });
        return detailRes.data;
      }
      return null;
    };

    const load = async (): Promise<AttemptDto> => {
      if (attemptIdInUrl != null) {
        const r = await api.get('/student/attempts/{id}', { params: { id: attemptIdInUrl } });
        return r.data;
      }
      const createAttempt = async () =>
        (await api.post('/student/attempts', { body: { assignmentId } })).data;
      try {
        return await createAttempt();
      } catch (e) {
        if (isConflictAlreadyExists(e)) {
          try {
            return await createAttempt();
          } catch (retryErr) {
            if (isAttemptConflict(retryErr)) {
              const fallback = await loadFallbackFromAssignments();
              if (fallback) return fallback;
            }
            throw retryErr;
          }
        }
        if (isAttemptConflict(e)) {
          const fallback = await loadFallbackFromAssignments();
          if (fallback) return fallback;
        }
        throw e;
      }
    };

    load()
      .then((at) => {
        if (!alive) return;
        loadedAttemptRef.current = { assignmentId, attemptId: at.id, reloadSeq };
        applyAttemptSnapshot(at);
        if (searchParams.get('attempt') !== String(at.id)) {
          setSearchParams({ attempt: String(at.id) }, { replace: true });
        }
        const alreadyAnswered = at.answers.filter((a) => a.response != null).length;
        if (at.status === 'in_progress' && alreadyAnswered > 0 && !resumedNoticeRef.current) {
          resumedNoticeRef.current = true;
          toast(`已从上次作答进度继续（已答 ${alreadyAnswered}/${at.questions.length} 题）`);
        }
      })
      .catch((e) => {
        if (alive) {
          setAttempt(null);
          setLoadError(errorMessage(e, '加载练习单失败，请稍后重试'));
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId, attemptIdInUrl, reloadSeq]);

  const redoKind =
    assignment?.kind === 'wrong_redo'
    || assignment?.kind === 'review'
    || assignment?.kind === 'correction';

  const questions = attempt?.questions ?? [];
  const totalScore = useMemo(
    () => assignment?.totalScore ?? questions.reduce((sum, q) => sum + q.score, 0),
    [assignment, questions],
  );

  const answeredCount = useMemo(
    () => questions.filter((q) => answersByQid[q.questionId]?.response != null).length,
    [questions, answersByQid],
  );

  const unsavedReadyQuestions = useMemo(
    () =>
      questions.filter((q) => {
        const saved = answersByQid[q.questionId];
        const fb = feedbackByQid[q.questionId];
        const unjudged = q.type === 'solution' || (fb != null && !fb.judged);
        const locked = saved?.response != null && !unjudged;
        return !locked && isDraftReady(q, drafts[q.questionId] ?? null);
      }),
    [questions, answersByQid, feedbackByQid, drafts],
  );

  const effectiveAnsweredCount = useMemo(
    () =>
      questions.filter(
        (q) =>
          answersByQid[q.questionId]?.response != null
          || isDraftReady(q, drafts[q.questionId] ?? null),
      ).length,
    [questions, answersByQid, drafts],
  );

  const unansweredCount = Math.max(0, questions.length - effectiveAnsweredCount);

  const saveSingleAnswer = async (
    q: AttemptQuestionView,
    response: AnswerResponse,
    silent = false,
  ): Promise<boolean> => {
    if (!attempt) return false;
    setSavingQid(q.questionId);
    const elapsed = Math.max(1, Math.round((Date.now() - pageStartRef.current) / 1000));
    const flagged = flaggedByQid[q.questionId] ?? false;
    try {
      const r = await api.put('/student/attempts/{id}/answers/{qid}', {
        params: { id: attempt.id, qid: q.questionId },
        body: { response: response as never, flagged, timeSpentSec: elapsed },
      });
      const fb = r.data;
      setAnswersByQid((prev) => ({
        ...prev,
        [q.questionId]: {
          questionId: q.questionId,
          response,
          isCorrect: fb.isCorrect,
          score: fb.judged ? (fb.isCorrect ? q.score : 0) : null,
          flagged,
        },
      }));
      setFeedbackByQid((prev) => ({
        ...prev,
        [q.questionId]: {
          judged: fb.judged,
          isCorrect: fb.isCorrect,
          correctAnswer: fb.correctAnswer,
          analysisLatex: fb.analysisLatex,
        },
      }));
      setDrafts((prev) => ({ ...prev, [q.questionId]: null }));
      if (!silent) {
        if (!fb.judged) toast('已保存本题作答', { variant: 'success' });
        else if (fb.isCorrect) toast(`第 ${q.seq} 题回答正确！`, { variant: 'success' });
        else toast(`第 ${q.seq} 题回答有误，可先核对下方即时解析`);
      }
      return true;
    } catch (e) {
      toast(errorMessage(e, `第 ${q.seq} 题保存作答失败，请重试`), { variant: 'error' });
      return false;
    } finally {
      setSavingQid(null);
    }
  };

  const executeSubmit = async () => {
    if (!attempt || submitting) return;
    setConfirmOpen(false);
    setSubmitting(true);
    try {
      // 交卷前自动保存所有已填写但尚未点击「确认本题」的草稿，避免丢失作答
      for (const q of unsavedReadyQuestions) {
        const draft = drafts[q.questionId];
        if (!draft) continue;
        const savedOk = await saveSingleAnswer(q, draft, true);
        if (!savedOk) {
          setSubmitting(false);
          return;
        }
      }

      const submitRes = await api.post('/student/attempts/{id}/submit', {
        params: { id: attempt.id },
      });
      // 交卷后拉取完整详情快照，确保 correctAnswer 与三档解析全部到位
      const finalAttempt = await api
        .get('/student/attempts/{id}', { params: { id: attempt.id } })
        .then((r) => r.data)
        .catch(() => submitRes.data);

      applyAttemptSnapshot(finalAttempt);
      toast(
        finalAttempt.status === 'graded'
          ? '交卷成功！已自动出分并同步错题与掌握度'
          : '交卷成功！客观题已判分，主观题待复核',
        { variant: 'success' },
      );
    } catch (e) {
      toast(errorMessage(e, '交卷失败，请稍后重试'), { variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitClick = () => {
    if (unansweredCount > 0) {
      setConfirmOpen(true);
    } else {
      void executeSubmit();
    }
  };

  const scrollToQuestion = (questionId: number) => {
    const el = document.getElementById(`practice-q-${questionId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // ---------------- 页面顶部公共头 ----------------
  const header = (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[21px] font-extrabold text-ink">
            {assignment?.paperName ?? '巩固重练与复考台'}
          </h1>
          {assignment && (
            <Tag tone={redoKind ? 'orange' : 'primary'}>
              {KIND_LABEL[assignment.kind] ?? assignment.kind}
            </Tag>
          )}
        </div>
        <p className="mt-1 text-[13px] text-ink-2">
          {assignment
            ? `共 ${questions.length || assignment.questionCount} 题 · 总分 ${totalScore} 分${
                !assignment.scoreCounted ? ' · 专项巩固不计平时分，错题连续做对 2 次自动移出' : ''
              }`
            : '在智学工坊内完成交互重练，提交后即刻解锁三档解析、双模讲题与小启追问'}
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Button className="min-h-touch" onClick={() => navigate('/wrong')}>
          ← 返回错题本
        </Button>
        <Button className="min-h-touch" onClick={() => navigate('/review?tab=flashcards')}>
          诊断与记忆
        </Button>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="mx-auto flex max-w-[1040px] flex-col gap-5">
        {header}
        <Card><Skeleton className="h-24" lines={2} /></Card>
        <Card><Skeleton className="h-64" lines={5} /></Card>
      </div>
    );
  }

  if (loadError || !attempt) {
    return (
      <div className="mx-auto flex max-w-[1040px] flex-col gap-5">
        {header}
        <Card>
          <EmptyState
            icon="⚠"
            text="暂时无法打开该练习单"
            hint={loadError ?? '练习单不存在或已失效'}
            action={
              <div className="flex flex-wrap justify-center gap-2.5">
                <Button variant="primary" className="min-h-touch" onClick={() => setReloadSeq((n) => n + 1)}>
                  重新加载
                </Button>
                <Button className="min-h-touch" onClick={() => navigate('/wrong')}>
                  前往错题本
                </Button>
                <Button className="min-h-touch" onClick={() => navigate('/review?tab=flashcards')}>
                  前往闪卡记忆
                </Button>
              </div>
            }
          />
        </Card>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="mx-auto flex max-w-[1040px] flex-col gap-5">
        {header}
        <Card>
          <EmptyState
            icon="📄"
            text="本练习单暂无题目"
            hint="返回错题本或记忆闪卡重新发起巩固重练"
            action={
              <Button variant="primary" className="min-h-touch" onClick={() => navigate('/wrong')}>
                返回错题本
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  // ===================== 交卷后结果复盘视图（submitted / graded） =====================
  if (attempt.status !== 'in_progress') {
    const graded = attempt.status === 'graded';
    const objectiveQuestions = questions.filter((q) => q.type !== 'solution');
    const rightCount = attempt.answers.filter((a) => a.isCorrect === true).length;
    const accuracyPct = objectiveQuestions.length > 0
      ? Math.round((rightCount / objectiveQuestions.length) * 100)
      : null;

    return (
      <div className="mx-auto flex max-w-[1040px] flex-col gap-5">
        {header}

        {/* 成绩与正确率汇总横幅 */}
        <div
          role="status"
          className="flex flex-wrap items-center gap-4 rounded-lg border-[1.5px] border-green/40 bg-card p-5 shadow-card"
        >
          <div
            aria-hidden
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-green-soft text-2xl text-green"
          >
            {graded ? '✓' : '✦'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-[16px] text-ink">
                {graded ? '练习已完成并自动出分' : '练习已提交，客观题已判分'}
              </b>
              {accuracyPct != null && (
                <Tag tone={accuracyPct >= 80 ? 'green' : accuracyPct >= 60 ? 'primary' : 'orange'}>
                  客观题正确率 {accuracyPct}%
                </Tag>
              )}
            </div>
            <p className="mt-1 text-xs leading-5 text-ink-2">
              客观题答对 {rightCount} / {objectiveQuestions.length} 题
              {!graded && ' · 含主观解答题的练习单待人工复核最终分'}
              {redoKind && ' · 已同步更新知识点掌握度与错题订正次数（同一错题连续做对 2 次自动移出错题本）'}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-[28px] font-extrabold tabular-nums text-primary">
              {graded ? attempt.score ?? 0 : attempt.objectiveScore ?? 0}
              <span className="text-[13px] font-semibold text-ink-3"> / {totalScore}</span>
            </div>
            <div className="text-xs text-ink-3">{graded ? '本卷得分' : '客观题得分'}</div>
          </div>
        </div>

        {/* 逐题复盘与解析 */}
        <div className="flex flex-col gap-4">
          {questions.map((q) => {
            const ans = answersByQid[q.questionId];
            const my = renderMyAnswer(ans?.response ?? null);
            const tone = ans?.isCorrect === true
              ? 'green'
              : ans?.isCorrect === false
                ? 'red'
                : !graded
                  ? 'violet'
                  : ans?.response == null
                    ? 'gray'
                    : 'primary';
            const verdict = ans?.isCorrect === true
              ? '✓ 正确'
              : ans?.isCorrect === false
                ? '✕ 错误'
                : !graded
                  ? '待批改'
                  : ans?.response == null
                    ? '未作答'
                    : '已批改';

            return (
              <article
                key={q.questionId}
                className="rounded-lg border border-line bg-card p-5 shadow-card"
              >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-[13.5px] font-extrabold tabular-nums text-ink-2">第 {q.seq} 题</span>
                  <Tag tone={q.type === 'solution' ? 'green' : 'primary'}>
                    {TYPE_LABEL[q.type] ?? q.type}
                  </Tag>
                  <Tag tone={tone}>{verdict}</Tag>
                  <span className="ml-auto text-xs font-semibold tabular-nums text-ink-3">
                    {ans?.score != null ? `${ans.score} / ${q.score} 分` : graded ? `0 / ${q.score} 分` : `${q.score} 分`}
                  </span>
                </div>

                <TextSelectionPopover
                  onAskSelection={(selectedText) =>
                    setTutorCtx({
                      questionId: q.questionId,
                      title: `复考讲评 · 第 ${q.seq} 题`,
                      subtitle: q.stemLatex,
                      quotedSelection: selectedText,
                      initialPrompt: `请结合这道复考题，给我讲解这一步的思路：「${selectedText}」`,
                    })
                  }
                >
                  <div className="text-[15px] leading-8 text-ink">
                    <TexText src={q.stemLatex} />
                  </div>
                  <QuestionFigures figures={q.figures} target="stem" resolveSrc={resolveFigureSrc} />
                </TextSelectionPopover>

                {/* 选项回显 */}
                {q.options.length > 0 && (
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {q.options.map((opt) => {
                      const stdLabels = q.correctAnswer
                        ? 'choice' in q.correctAnswer
                          ? [q.correctAnswer.choice]
                          : 'choices' in q.correctAnswer
                            ? q.correctAnswer.choices
                            : []
                        : [];
                      const myLabels = ans?.response
                        ? 'choice' in ans.response
                          ? [ans.response.choice]
                          : 'choices' in ans.response
                            ? ans.response.choices
                            : []
                        : [];
                      const isStd = stdLabels.includes(opt.label);
                      const isMyWrong = myLabels.includes(opt.label) && !isStd;
                      return (
                        <div
                          key={opt.label}
                          className={`flex items-center gap-2.5 rounded-md border px-3.5 py-2 text-[13.5px] ${
                            isStd
                              ? 'border-green bg-green-soft text-ink'
                              : isMyWrong
                                ? 'border-red bg-red-soft text-ink'
                                : 'border-line bg-bg/40 text-ink-2'
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-pill border text-xs font-bold ${
                              isStd
                                ? 'border-green bg-green text-card'
                                : isMyWrong
                                  ? 'border-red bg-red text-card'
                                  : 'border-line bg-card text-ink-2'
                            }`}
                          >
                            {opt.label}
                          </span>
                          <span className="min-w-0 flex-1">
                            <TexText src={opt.contentLatex} />
                            <QuestionFigures
                              figures={q.figures}
                              target="option"
                              anchorRef={opt.label}
                              compact
                              resolveSrc={resolveFigureSrc}
                            />
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 我的答案 vs 标准答案 */}
                <div className="mt-3.5 flex flex-wrap items-start gap-x-6 gap-y-2 rounded-md bg-bg/60 px-4 py-3 text-[13px]">
                  <span
                    className={`inline-flex flex-wrap items-center gap-2 font-semibold ${
                      ans?.isCorrect === false ? 'text-red' : 'text-ink-2'
                    }`}
                  >
                    <span>
                      我的作答：
                      {!my.photoOssKey && <TexText src={my.text} />}
                    </span>
                    {my.photoOssKey && (
                      <OssImage
                        ossKey={my.photoOssKey}
                        alt="我的作答照片"
                        resolveSrc={resolveFigureSrc}
                        className="max-h-36 rounded-md border border-line object-contain"
                        compact
                      />
                    )}
                  </span>
                  {q.correctAnswer != null && (
                    <span className="font-semibold text-green">
                      {q.type === 'solution' ? '参考答案：' : '标准答案：'}
                      <TexText src={formatCorrectAnswer(q.correctAnswer)} />
                      <QuestionFigures
                        figures={q.figures}
                        target="reference"
                        compact
                        resolveSrc={resolveFigureSrc}
                      />
                    </span>
                  )}
                </div>

                {ans?.teacherComment && (
                  <div className="mt-3 rounded-md bg-primary-soft p-3.5 text-[13px] leading-7 text-ink-2">
                    <b className="text-ink">点评说明</b>
                    <div className="mt-1"><TexText src={ans.teacherComment} /></div>
                  </div>
                )}

                {/* 三档文字解析 */}
                <TextSelectionPopover
                  onAskSelection={(selectedText) =>
                    setTutorCtx({
                      questionId: q.questionId,
                      title: `复考解析追问 · 第 ${q.seq} 题`,
                      subtitle: q.stemLatex,
                      quotedSelection: selectedText,
                      initialPrompt: `这段解析里不太明白，请再拆细讲讲：「${selectedText}」`,
                    })
                  }
                >
                  <AnalysisView
                    className="mt-3"
                    brief={q.analysisBriefLatex}
                    normal={q.analysisLatex}
                    detail={q.analysisDetailLatex}
                    extra={<QuestionFigures figures={q.figures} target="analysis" resolveSrc={resolveFigureSrc} />}
                  />
                </TextSelectionPopover>

                {/* 双模讲题 + 问小启 */}
                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3.5">
                  <Button
                    variant="primary"
                    className="min-h-touch"
                    onClick={() => setExplainerQid(q.questionId)}
                  >
                    🎬 看双模讲题
                  </Button>
                  <Button
                    className="min-h-touch !border-violet/45 !bg-violet-soft !text-violet hover:!border-violet"
                    onClick={() =>
                      setTutorCtx({
                        questionId: q.questionId,
                        title: `复考讲评 · 第 ${q.seq} 题`,
                        subtitle: q.stemLatex,
                      })
                    }
                  >
                    ✨ 问小启
                  </Button>
                </div>
              </article>
            );
          })}
        </div>

        {/* 底部回流导航 */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card p-4 shadow-card">
          <span className="text-xs text-ink-2">
            复盘完毕？可回到错题本继续消错，或返回 FSRS 记忆闪卡巩固今日任务。
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button className="min-h-touch" onClick={() => navigate('/wrong')}>
              返回错题本
            </Button>
            <Button variant="primary" className="min-h-touch" onClick={() => navigate('/review?tab=flashcards')}>
              前往诊断与记忆 →
            </Button>
          </div>
        </div>

        <QuestionExplainerModal
          questionId={explainerQid}
          onClose={() => setExplainerQid(null)}
        />
        <AiTutorDrawer
          open={tutorCtx != null}
          context={tutorCtx}
          onClose={() => setTutorCtx(null)}
        />
      </div>
    );
  }

  // ===================== 作答进行中视图（in_progress） =====================
  const progressPct = Math.round((answeredCount / Math.max(1, questions.length)) * 100);

  return (
    <div className="mx-auto flex max-w-[1040px] flex-col gap-5">
      {header}

      {/* 顶部作答进度与题号导航 */}
      <Card>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13.5px] font-extrabold tabular-nums text-ink">
              已确认 {answeredCount} / {questions.length} 题
            </span>
            <span className="text-xs text-ink-3">
              {unsavedReadyQuestions.length > 0
                ? `另有 ${unsavedReadyQuestions.length} 题已填写草稿（可直接交卷自动保存）`
                : '客观题确认后即时判分，全部完成后点击底部交卷'}
            </span>
          </div>
          <ProgressBar value={progressPct} tone="primary" />
          <div className="flex flex-wrap items-center gap-2 pt-1" role="navigation" aria-label="题目快速跳转">
            {questions.map((q) => {
              const fb = feedbackByQid[q.questionId];
              const isFlagged = flaggedByQid[q.questionId];
              const hasDraft = isDraftReady(q, drafts[q.questionId] ?? null);
              const chipCls = fb?.judged
                ? fb.isCorrect
                  ? 'border-green bg-green-soft text-green'
                  : 'border-red bg-red-soft text-red'
                : fb && !fb.judged
                  ? 'border-violet bg-violet-soft text-violet'
                  : isFlagged
                    ? 'border-orange bg-orange-soft text-orange'
                    : hasDraft
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'border-line bg-bg text-ink-2 hover:border-ink-3';
              return (
                <button
                  key={q.questionId}
                  type="button"
                  onClick={() => scrollToQuestion(q.questionId)}
                  className={`min-h-touch min-w-[44px] rounded-[10px] border-[1.5px] px-3 text-xs font-bold tabular-nums transition-all ${chipCls}`}
                >
                  {q.seq}
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      {/* 题目卡片流 */}
      <div className="flex flex-col gap-4">
        {questions.map((q) => (
          <AnsweringQuestionCard
            key={q.questionId}
            q={q}
            saved={answersByQid[q.questionId]}
            feedback={feedbackByQid[q.questionId]}
            draft={drafts[q.questionId] ?? null}
            flagged={flaggedByQid[q.questionId] ?? false}
            saving={savingQid === q.questionId}
            redoKind={redoKind}
            onDraft={(next) => setDrafts((prev) => ({ ...prev, [q.questionId]: next }))}
            onToggleFlag={() =>
              setFlaggedByQid((prev) => ({ ...prev, [q.questionId]: !prev[q.questionId] }))
            }
            onSaveAnswer={() => {
              const draft = drafts[q.questionId];
              if (draft) void saveSingleAnswer(q, draft);
            }}
          />
        ))}
      </div>

      {/* 底部交卷栏 */}
      <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border-[1.5px] border-primary/30 bg-card/95 p-4 shadow-card backdrop-blur">
        <div className="text-xs text-ink-2">
          {unansweredCount === 0 ? (
            <span className="font-semibold text-green">✓ 全部 {questions.length} 题已作答，可以交卷出分</span>
          ) : (
            <span>
              还有 <b className="text-orange">{unansweredCount}</b> 道题未作答，也可先交卷查看解析
            </span>
          )}
        </div>
        <Button
          variant="primary"
          className="min-h-touch min-w-[160px]"
          disabled={submitting || savingQid != null}
          loading={submitting}
          onClick={handleSubmitClick}
        >
          {submitting ? '正在交卷出分…' : '交卷并查看解析'}
        </Button>
      </div>

      {/* 未答完交卷二次确认 */}
      <Modal
        open={confirmOpen}
        title="确认交卷？"
        onClose={() => setConfirmOpen(false)}
        footer={
          <>
            <Button className="min-h-touch" onClick={() => setConfirmOpen(false)}>
              继续作答
            </Button>
            <Button variant="primary" className="min-h-touch" onClick={() => void executeSubmit()}>
              仍要交卷
            </Button>
          </>
        }
      >
        <p className="text-sm leading-7 text-ink-2">
          还有 <b className="text-orange">{unansweredCount}</b> 道题尚未作答，交卷后本轮将直接结算并锁定作答记录。
        </p>
      </Modal>
    </div>
  );
}
