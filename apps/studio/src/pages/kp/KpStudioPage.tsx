/**
 * 知识点超级学习台（/kp/:nodeId）
 * 顶部工作台头（返回知识全景、考点元标签、掌握度、📄 导出速查讲义 PDF、✨ 问小启）
 * 下方 4-Tab 一站式自主研习：
 *   1. 📖 精读清单（一句话直观理解 / 图解要点 / 概念精要 / 5秒快问快答 / 易错拓展侧栏 / 上下游与跨科链路）
 *   2. 🎓 双模微课（<DualModeLessonPlayer /> 三模三皮肤 + 小启举手追问；无微课时一键请小启一对一讲解）
 *   3. 🎬 交互动画（智能匹配 232 参数化动画内嵌播放 + 无直接匹配时学科热门动画入口）
 *   4. ✍️ 典例与讲题（全题型真实互动自测 + 🎬 双模讲题弹窗 + ✨ 小启单题答疑）
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ApiError,
  type AnswerResponse,
  type AttemptQuestionView,
  type HandoutPdfResultDto,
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
  useToast,
} from '@jingyun/ui';
import { api, errorMessage, fetchAnimCatalog, resolveFigureSrc, type PostData } from '../../api';
import { AiTutorDrawer, type AiTutorContext } from '../../components/AiTutorDrawer';
import { AnimEmbedPlayer } from '../../components/AnimEmbedPlayer';
import { HandoutPdfBanner } from '../../components/HandoutPdfBanner';
import { QuestionExplainerModal } from '../../components/QuestionExplainerModal';
import { TextSelectionPopover } from '../../components/TextSelectionPopover';
import { matchAnimationsForNode, type AnimTemplateMeta } from '../../lib/animCatalog';

type StudioTab = 'notes' | 'lesson' | 'animations' | 'examples';
type ExampleCheckResult = PostData<'/student/kp/{nodeId}/examples/{questionId}/check'>;

const VALID_STUDIO_TABS: readonly StudioTab[] = ['notes', 'lesson', 'animations', 'examples'];

function resolveStudioTab(tab: string | null): StudioTab {
  return tab && (VALID_STUDIO_TABS as readonly string[]).includes(tab)
    ? (tab as StudioTab)
    : 'notes';
}

const TYPE_LABEL: Record<string, string> = {
  single: '单选题',
  multi: '多选题',
  blank: '填空题',
  solution: '解答题',
};

function masteryTone(mastery: number | null): 'green' | 'primary' | 'orange' | 'red' | 'gray' {
  if (mastery == null) return 'gray';
  if (mastery >= 80) return 'green';
  if (mastery >= 60) return 'primary';
  if (mastery >= 40) return 'orange';
  return 'red';
}

function formatCorrectAnswer(a: QuestionAnswer): string {
  if ('choice' in a) return a.choice;
  if ('choices' in a) return [...a.choices].sort().join(', ');
  if ('texts' in a) return a.texts.join('; ');
  return a.referenceLatex;
}

function inferNodeSubject(hub: StudentKpHubDto): string | undefined {
  if (hub.lesson?.script.subject) return hub.lesson.script.subject;
  const sameSubjPrereq = hub.prereqs.find((p) => !p.crossSubject && p.subject);
  if (sameSubjPrereq) return sameSubjPrereq.subject;
  if (hub.nextNodes[0]?.subject) return hub.nextNodes[0].subject;
  const code = hub.node.code.toLowerCase();
  if (code.startsWith('phy') || code.includes('phys') || code.includes('wl')) return '物理';
  if (code.startsWith('che') || code.includes('chem') || code.includes('hx')) return '化学';
  if (code.startsWith('mat') || code.includes('math') || code.includes('sx')) return '数学';
  return undefined;
}

function ExampleSelfCheckCard({
  nodeId,
  nodeName,
  q,
  onOpenExplainer,
  onAskAi,
  onAskSelection,
}: {
  nodeId: number;
  nodeName: string;
  q: AttemptQuestionView;
  onOpenExplainer: (questionId: number) => void;
  onAskAi: (q: AttemptQuestionView) => void;
  onAskSelection: (q: AttemptQuestionView, selectedText: string) => void;
}) {
  const blankCount = useMemo(
    () => Math.max(1, (q.stemLatex.match(/_{3,}|＿{2,}/g) ?? []).length),
    [q.stemLatex],
  );

  const [pickedSingle, setPickedSingle] = useState<string | null>(null);
  const [pickedMulti, setPickedMulti] = useState<string[]>([]);
  const [blankTexts, setBlankTexts] = useState<string[]>(() =>
    Array.from({ length: blankCount }, () => ''),
  );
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
    return { text: solutionText.trim() || '已完成草稿推演，对照解析自评' };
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
    const response = buildResponse();
    if (!response) {
      setCheckError('请先作答后再提交自测');
      return;
    }
    setChecking(true);
    setCheckError(null);
    try {
      const res = await api.post('/student/kp/{nodeId}/examples/{questionId}/check', {
        params: { nodeId, questionId: q.questionId },
        body: { response },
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

  const needsAnswer = !(checkResult != null && !dirtyAfterCheck) && buildResponse() === undefined;

  const buttonLabel = (() => {
    if (checkResult != null && !dirtyAfterCheck) {
      return expanded ? '收起答案与解析' : '查看答案与解析';
    }
    if (dirtyAfterCheck) return '重新提交自测';
    if (q.type === 'solution') return '核对思路与解析';
    return '提交自测 / 查看解析';
  })();

  return (
    <article
      aria-label={`${nodeName} 典例 ${q.seq}`}
      className="rounded-lg border border-line bg-card p-5 shadow-card"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Tag tone="primary">典例 {q.seq}</Tag>
          <Tag tone="gray">{TYPE_LABEL[q.type] ?? q.type}</Tag>
          <span className="text-xs text-ink-3">经典母题即时自测</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            className="min-h-touch !border-violet/40 !bg-violet-soft/60 !px-3 !text-xs !text-violet hover:!border-violet"
            onClick={() => onAskAi(q)}
          >
            ✨ 问小启
          </Button>
        </div>
      </div>

      <TextSelectionPopover onAskSelection={(text) => onAskSelection(q, text)}>
        <div className="text-[14px] leading-7 text-ink">
          <TexText src={q.stemLatex} />
        </div>
        <QuestionFigures figures={q.figures} target="stem" resolveSrc={resolveFigureSrc} />
      </TextSelectionPopover>

      {/* 单选 / 多选作答区 */}
      {(q.type === 'single' || q.type === 'multi') && q.options.length > 0 && (
        <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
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
        <div className="mt-3.5 flex flex-col gap-2.5">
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
        <div className="mt-3.5 flex flex-col gap-2">
          <p className="text-xs text-ink-2">
            建议先在草稿本独立推演关键步骤，或写下简要思路后点击「核对思路与解析」对照要点：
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

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <Button
          variant={checkResult != null && !dirtyAfterCheck && expanded ? 'secondary' : 'primary'}
          className="min-h-touch"
          disabled={needsAnswer}
          loading={checking}
          aria-expanded={expanded}
          onClick={() => void handleSubmitOrToggle()}
        >
          {buttonLabel}
        </Button>
        {needsAnswer && (
          <span className="text-xs text-ink-3">请先作答后再提交自测</span>
        )}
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
        <div className="mt-4 flex flex-col gap-2.5 border-t border-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              {checkResult.judged && checkResult.isCorrect === true && (
                <div className="rounded-md border border-green/40 bg-green-soft px-3.5 py-2 text-[13px] font-bold text-green">
                  ✓ 自测回答正确！
                </div>
              )}
              {checkResult.judged && checkResult.isCorrect === false && (
                <div className="rounded-md border border-red/40 bg-red-soft px-3.5 py-2 text-[13px] font-bold text-red">
                  ✗ 自测回答有误，请对照下方标准答案与解析订正，或点击「🎬 看双模讲题」拆解步骤
                </div>
              )}
              {!checkResult.judged && (
                <div className="rounded-md border border-primary/30 bg-primary-soft/60 px-3.5 py-2 text-[13px] font-semibold text-primary">
                  请对照下方标准答案与步骤解析进行自评
                </div>
              )}
            </div>
            <Button
              className="min-h-touch shrink-0 !border-primary/40 !bg-primary-soft/50 !px-3 !text-xs !text-primary hover:!border-primary"
              onClick={() => onOpenExplainer(q.questionId)}
            >
              🎬 看双模讲题
            </Button>
          </div>

          <TextSelectionPopover onAskSelection={(text) => onAskSelection(q, text)}>
            <div className="flex flex-col gap-2.5">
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
          </TextSelectionPopover>
        </div>
      )}
    </article>
  );
}

export function KpStudioPage() {
  const { nodeId: nodeIdStr } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const nodeId = Number(nodeIdStr);
  const requestedTab = searchParams.get('tab') as StudioTab | null;

  const [hub, setHub] = useState<StudentKpHubDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  const [activeTab, setActiveTab] = useState<StudioTab>(() => resolveStudioTab(requestedTab));
  const [quickOpen, setQuickOpen] = useState(false);

  // 交互动画库加载与选中状态
  const [animTemplates, setAnimTemplates] = useState<AnimTemplateMeta[] | null>(null);
  const [animError, setAnimError] = useState<string | null>(null);
  const [animReload, setAnimReload] = useState(0);
  const [selectedAnimId, setSelectedAnimId] = useState<string | null>(null);

  // 导出速查讲义 PDF 状态
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfResult, setPdfResult] = useState<HandoutPdfResultDto | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  // 小启抽屉 & 双模讲题弹窗
  const [tutorCtx, setTutorCtx] = useState<AiTutorContext | null>(null);
  const [explainerQuestionId, setExplainerQuestionId] = useState<number | null>(null);

  // 切换知识点或 URL ?tab= 变化时，重置当前激活 Tab、PDF 导出状态与动画选择
  useEffect(() => {
    setActiveTab(resolveStudioTab(requestedTab));
    setPdfResult(null);
    setPdfError(null);
    setSelectedAnimId(null);
  }, [nodeId, requestedTab]);

  useEffect(() => {
    if (!Number.isFinite(nodeId) || nodeId <= 0) {
      setError('无效的知识点编号');
      return;
    }
    let alive = true;
    setHub(null);
    setError(null);
    setQuickOpen(false);
    setPdfResult(null);
    setPdfError(null);
    setTutorCtx(null);
    setExplainerQuestionId(null);
    setSelectedAnimId(null);

    api
      .get('/student/kp/{nodeId}/hub', { params: { nodeId } })
      .then((r) => {
        if (alive) setHub(r.data);
      })
      .catch((e) => {
        if (alive) setError(errorMessage(e, '加载知识点学习台失败，请重试'));
      });
    return () => {
      alive = false;
    };
  }, [nodeId, reload]);

  useEffect(() => {
    let alive = true;
    setAnimTemplates(null);
    setAnimError(null);
    fetchAnimCatalog()
      .then((c) => {
        if (alive) setAnimTemplates(c.templates);
      })
      .catch((e) => {
        if (alive) setAnimError(errorMessage(e, '加载 232 交互动画目录失败'));
      });
    return () => {
      alive = false;
    };
  }, [animReload]);

  const inferredSubject = useMemo(() => (hub ? inferNodeSubject(hub) : undefined), [hub]);

  const matchedAnims = useMemo(() => {
    if (!hub || !animTemplates) return [];
    return matchAnimationsForNode(
      animTemplates,
      {
        subject: inferredSubject,
        name: hub.node.name,
        chapter: hub.node.chapter,
        section: hub.node.section,
      },
      8,
    );
  }, [hub, animTemplates, inferredSubject]);

  // 无直接匹配时，按同学科各模块挑出代表性热门动画供体验
  const fallbackSubjectAnims = useMemo(() => {
    if (!animTemplates || matchedAnims.length > 0) return [];
    const pool = inferredSubject
      ? animTemplates.filter((t) => t.subject === inferredSubject)
      : animTemplates;
    const byModule = new Map<string, AnimTemplateMeta>();
    for (const tpl of pool) {
      if (!byModule.has(tpl.module)) {
        byModule.set(tpl.module, tpl);
      }
      if (byModule.size >= 6) break;
    }
    return [...byModule.values()];
  }, [animTemplates, matchedAnims.length, inferredSubject]);

  const activeAnimTemplate: AnimTemplateMeta | null = useMemo(() => {
    if (matchedAnims.length > 0) {
      const picked = matchedAnims.find((m) => m.template.id === selectedAnimId);
      return picked?.template ?? matchedAnims[0]!.template;
    }
    if (selectedAnimId) {
      return fallbackSubjectAnims.find((t) => t.id === selectedAnimId) ?? null;
    }
    return null;
  }, [matchedAnims, fallbackSubjectAnims, selectedAnimId]);

  const handleExportPdf = async () => {
    if (!hub || exportingPdf) return;
    setExportingPdf(true);
    setPdfError(null);
    try {
      const res = await api.post('/handouts/pdf', {
        body: {
          kind: 'lesson_student_blank',
          kpNodeIds: [hub.node.id],
          paperSize: 'A4',
        },
      });
      setPdfResult(res.data);
      toast('速查讲义 PDF 已生成', { variant: 'success' });
    } catch (e) {
      const msg = errorMessage(e, '导出速查讲义 PDF 失败，请稍后重试');
      setPdfError(msg);
      toast(msg, { variant: 'error' });
    } finally {
      setExportingPdf(false);
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-[1120px]">
        <div className="mb-4">
          <Button className="min-h-touch" onClick={() => navigate('/knowledge')}>
            ← 返回知识全景
          </Button>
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
      <div className="mx-auto flex max-w-[1120px] flex-col gap-4">
        <Skeleton className="h-28" lines={3} />
        <Skeleton className="h-14" lines={1} />
        <Skeleton className="h-80" lines={5} />
      </div>
    );
  }

  const { node, lesson, prereqs, nextNodes, examples, mastery } = hub;
  const meta = node.meta;
  const stars = meta?.stars ? '★'.repeat(Math.min(5, Math.max(1, Math.round(meta.stars)))) : null;
  const crossPrereqs = prereqs.filter((p) => p.crossSubject);
  const sameSubjPrereqs = prereqs.filter((p) => !p.crossSubject);

  const notesBlockCount =
    Number(Boolean(meta?.aiIntuition)) +
    Number(Boolean(meta?.imageSummary)) +
    Number(Boolean(node.content)) +
    Number(Boolean(meta?.quickCheck)) +
    (meta?.sides?.length ?? 0);

  const openGeneralNodeTutor = (initialPrompt?: string) => {
    setTutorCtx({
      kpNodeId: node.id,
      title: node.name,
      subtitle: node.summary ?? meta?.aiIntuition ?? undefined,
      initialPrompt,
    });
  };

  const openSelectionTutor = (text: string, q?: AttemptQuestionView) => {
    setTutorCtx({
      kpNodeId: node.id,
      ...(q ? { questionId: q.questionId } : {}),
      title: q ? `${node.name} · 典例 ${q.seq}` : node.name,
      subtitle: q ? q.stemLatex : (node.summary ?? meta?.aiIntuition ?? undefined),
      quotedSelection: text,
      initialPrompt: `请结合当前知识点，帮我通俗讲清楚这段内容：「${text}」`,
    });
  };

  const TAB_ITEMS: { key: StudioTab; icon: string; label: string; countText: string }[] = [
    {
      key: 'notes',
      icon: '📖',
      label: '精读清单',
      countText: notesBlockCount > 0 ? `${notesBlockCount} 块` : '精要',
    },
    {
      key: 'lesson',
      icon: '🎓',
      label: '双模微课',
      countText: lesson ? `${lesson.script.slides.length} 页` : '暂无',
    },
    {
      key: 'animations',
      icon: '🎬',
      label: '交互动画',
      countText: animTemplates ? `${matchedAnims.length} 个` : '…',
    },
    {
      key: 'examples',
      icon: '✍️',
      label: '典例与讲题',
      countText: `${examples.length} 题`,
    },
  ];

  return (
    <div className="mx-auto flex max-w-[1140px] flex-col gap-5">
      {/* 顶部超级学习台工作区头 */}
      <header className="rounded-lg border border-line bg-card p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
              <Button className="min-h-touch !px-3" onClick={() => navigate('/knowledge')}>
                ← 返回知识全景
              </Button>
              {inferredSubject && <Tag tone="primary">{inferredSubject}</Tag>}
              {node.grade && <Tag tone="gray">{node.grade}</Tag>}
              {node.chapter && <Tag tone="primary">{node.chapter}</Tag>}
              {node.section && <span className="text-xs font-semibold text-ink-3">{node.section}</span>}
              {stars && <span className="text-xs font-bold text-orange">{stars}</span>}
              {meta?.freq && <Tag tone="orange">{meta.freq}</Tag>}
              <Tag tone={masteryTone(mastery)} className="tabular-nums">
                {mastery != null ? `掌握度 ${mastery}%` : '暂未测评'}
              </Tag>
            </div>

            <h1 className="text-[22px] font-extrabold text-ink">{node.name}</h1>
            {node.summary && (
              <div className="mt-1.5 text-[13.5px] leading-6 text-ink-2">
                <TexText src={node.summary} />
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              className="min-h-touch"
              loading={exportingPdf}
              onClick={() => void handleExportPdf()}
            >
              📄 导出速查讲义 PDF
            </Button>
            <Button
              variant="primary"
              className="min-h-touch !border-violet !bg-violet"
              onClick={() => openGeneralNodeTutor()}
            >
              ✨ 问小启
            </Button>
          </div>
        </div>

        {pdfError && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-red/35 bg-red-soft px-3.5 py-2 text-xs font-medium text-red"
          >
            <span>导出失败：{pdfError}</span>
            <button type="button" className="font-bold underline" onClick={() => void handleExportPdf()}>
              重试导出
            </button>
          </div>
        )}
      </header>

      {/* PDF 导出结果条 */}
      {pdfResult && (
        <HandoutPdfBanner
          result={pdfResult}
          regenerating={exportingPdf}
          onRegenerate={() => void handleExportPdf()}
          onClose={() => setPdfResult(null)}
        />
      )}

      {/* 清爽 4-Tab 导航条（带内容数量徽标） */}
      <div
        role="tablist"
        aria-label="知识点学习模块切换"
        className="flex flex-wrap gap-2 rounded-lg border border-line bg-card p-2 shadow-card"
      >
        {TAB_ITEMS.map((t) => {
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.key)}
              className={`min-h-touch flex flex-1 items-center justify-center gap-2 rounded-[10px] px-4 py-2 text-[13.5px] font-bold transition-all sm:flex-none ${
                active
                  ? 'bg-primary text-card shadow-btn-sm'
                  : 'text-ink-2 hover:bg-bg hover:text-ink'
              }`}
            >
              <span aria-hidden>{t.icon}</span>
              <span>{t.label}</span>
              <span
                className={`rounded-pill px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  active ? 'bg-card/20 text-card' : 'bg-bg text-ink-3'
                }`}
              >
                {t.countText}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab 1：📖 精读清单 */}
      {activeTab === 'notes' && (
        <section aria-label="精读清单" className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="flex flex-col gap-4 lg:col-span-2">
            <Card
              title="知识精要与核心考点"
              extra={<span className="text-xs font-medium text-ink-3">✨ 划选文字可随时问小启</span>}
            >
              {notesBlockCount === 0 && !node.summary ? (
                <EmptyState
                  icon="📖"
                  text="该节点暂未收录结构化精读讲义"
                  hint="可以让小启为你即时梳理核心概念与记忆口诀"
                  className="py-8"
                  action={
                    <Button
                      variant="primary"
                      className="min-h-touch !border-violet !bg-violet"
                      onClick={() =>
                        openGeneralNodeTutor(
                          `请帮我用精读清单的方式梳理「${node.name}」的核心概念、关键公式和常见易错点。`,
                        )
                      }
                    >
                      ✨ 让小启生成精读要点
                    </Button>
                  }
                />
              ) : (
                <TextSelectionPopover onAskSelection={(text) => openSelectionTutor(text)}>
                  <div className="flex flex-col gap-3.5">
                    {meta?.aiIntuition && (
                      <div className="rounded-md border border-violet/30 bg-violet-soft/60 p-4">
                        <div className="mb-1 text-xs font-bold text-violet">💡 一句话直观理解</div>
                        <div className="text-[13.5px] leading-7 text-ink">
                          <TexText src={meta.aiIntuition} />
                        </div>
                      </div>
                    )}

                    {meta?.imageSummary && (
                      <div className="rounded-md border border-primary/30 bg-primary-soft/60 p-4">
                        <div className="mb-1 text-xs font-bold text-primary">🖼 图解核心要点</div>
                        <div className="text-[13.5px] leading-7 text-ink">
                          <TexText src={meta.imageSummary} />
                        </div>
                      </div>
                    )}

                    {node.content && (
                      <div className="rounded-md border border-line bg-bg/50 p-4">
                        <div className="mb-1.5 text-xs font-bold text-ink-2">📖 概念与规律精要</div>
                        <div className="whitespace-pre-line text-[13.5px] leading-7 text-ink">
                          <TexText src={node.content} />
                        </div>
                      </div>
                    )}

                    {meta?.quickCheck && (
                      <div className="rounded-md border border-green/35 bg-green-soft/50 p-4">
                        <div className="mb-1 text-xs font-bold text-green">⚡ 5 秒快问快答</div>
                        <div className="text-[13.5px] leading-7 text-ink">
                          <TexText src={meta.quickCheck.q} />
                        </div>
                        <div className="mt-2.5">
                          <Button
                            className="min-h-touch"
                            aria-expanded={quickOpen}
                            onClick={() => setQuickOpen((v) => !v)}
                          >
                            {quickOpen ? '收起秒测答案' : '展开秒测答案'}
                          </Button>
                        </div>
                        {quickOpen && (
                          <div className="mt-3 rounded-md border border-green/25 bg-card p-3.5 text-[13px] leading-6 text-ink">
                            <TexText src={meta.quickCheck.a} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </TextSelectionPopover>
              )}
            </Card>
          </div>

          {/* 右侧：易错拓展侧栏 + 知识图谱关联胶囊 */}
          <div className="flex flex-col gap-4">
            {meta?.sides && meta.sides.length > 0 && (
              <Card title="⚠ 易错与拓展侧栏">
                <TextSelectionPopover onAskSelection={(text) => openSelectionTutor(text)}>
                  <div className="flex flex-col gap-3">
                    {meta.sides.map((s, idx) => (
                      <div
                        key={idx}
                        className="rounded-md border border-orange/30 bg-orange-soft/60 p-3.5"
                      >
                        <div className="mb-1 flex flex-wrap items-center gap-1.5">
                          <Tag tone="orange">{s.kind}</Tag>
                          {s.title && <span className="text-xs font-bold text-ink">{s.title}</span>}
                        </div>
                        <div className="text-[12.5px] leading-6 text-ink-2">
                          <TexText src={s.body} />
                        </div>
                      </div>
                    ))}
                  </div>
                </TextSelectionPopover>
              </Card>
            )}

            <Card title="🔗 知识图谱关联链路">
              {prereqs.length === 0 && nextNodes.length === 0 ? (
                <div className="text-xs text-ink-3">该考点暂无登记的上下游前置/延伸关系</div>
              ) : (
                <div className="flex flex-col gap-4">
                  {sameSubjPrereqs.length > 0 && (
                    <div>
                      <div className="mb-1.5 text-xs font-semibold text-ink-3">
                        前置基础（点击补牢）
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {sameSubjPrereqs.map((p) => (
                          <button
                            key={p.nodeId}
                            type="button"
                            onClick={() => navigate(`/kp/${p.nodeId}`)}
                            className="min-h-touch inline-flex items-center gap-1.5 rounded-pill border border-orange/40 bg-orange-soft/60 px-3 text-xs font-semibold text-ink transition-all hover:border-orange hover:text-orange"
                          >
                            <span>← {p.name}</span>
                            {p.mastery != null && (
                              <span className="tabular-nums text-[11px] text-ink-3">
                                {p.mastery}%
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {crossPrereqs.length > 0 && (
                    <div>
                      <div className="mb-1.5 text-xs font-semibold text-violet">
                        跨科关联先修（点击直达）
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {crossPrereqs.map((p) => (
                          <button
                            key={p.nodeId}
                            type="button"
                            onClick={() => navigate(`/kp/${p.nodeId}`)}
                            className="min-h-touch inline-flex items-center gap-1.5 rounded-pill border border-violet/40 bg-violet-soft/60 px-3 text-xs font-semibold text-violet transition-all hover:border-violet hover:bg-violet hover:text-card"
                          >
                            <span>跨科·{p.subject}</span>
                            <span>{p.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {nextNodes.length > 0 && (
                    <div>
                      <div className="mb-1.5 text-xs font-semibold text-ink-3">
                        后续延伸（进阶学习）
                      </div>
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
                </div>
              )}
            </Card>
          </div>
        </section>
      )}

      {/* Tab 2：🎓 双模微课 */}
      {activeTab === 'lesson' && (
        <section aria-label="双模微课">
          {lesson ? (
            <DualModeLessonPlayer
              script={lesson.script}
              initialSkin={lesson.defaultSkin}
              onSelectPrereq={(p) => p.nodeId && navigate(`/kp/${p.nodeId}`)}
              onAskAi={(ctx) =>
                setTutorCtx({
                  kpNodeId: node.id,
                  slideSeq: ctx.slideSeq,
                  beatSeq: ctx.beatSeq,
                  title: ctx.slideTitle || node.name,
                  subtitle: ctx.narration,
                })
              }
            />
          ) : (
            <Card>
              <EmptyState
                icon="🎓"
                text="该知识点暂无已发布的双模微课"
                hint="小启已加载本考点的知识图谱上下文，可直接为你开展一对一互动精讲"
                action={
                  <Button
                    variant="primary"
                    className="min-h-touch !border-violet !bg-violet"
                    onClick={() =>
                      openGeneralNodeTutor(
                        `请为我一对一系统讲解「${node.name}」的核心概念、推导逻辑、典型应用场景和常见易错点，并用一个直观例子帮我理解。`,
                      )
                    }
                  >
                    ✨ 让小启为我一对一讲解这个知识点
                  </Button>
                }
              />
            </Card>
          )}
        </section>
      )}

      {/* Tab 3：🎬 交互动画 */}
      {activeTab === 'animations' && (
        <section aria-label="交互动画" className="flex flex-col gap-4">
          {animError ? (
            <Card>
              <EmptyState
                icon="⚠"
                text="交互动画目录加载失败"
                hint={animError}
                action={
                  <Button
                    variant="primary"
                    className="min-h-touch"
                    onClick={() => setAnimReload((n) => n + 1)}
                  >
                    重新加载动画库
                  </Button>
                }
              />
            </Card>
          ) : animTemplates === null ? (
            <Skeleton className="h-72" lines={4} />
          ) : matchedAnims.length > 0 && activeAnimTemplate ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card p-4 shadow-card">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-ink-2">
                    为本考点匹配到 {matchedAnims.length} 个交互动画：
                  </span>
                  {matchedAnims.map((m) => {
                    const active = m.template.id === activeAnimTemplate.id;
                    return (
                      <button
                        key={m.template.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedAnimId(m.template.id)}
                        className={`min-h-touch rounded-pill border-[1.5px] px-3.5 text-xs font-semibold transition-all ${
                          active
                            ? 'border-primary bg-primary text-card shadow-btn-sm'
                            : 'border-line bg-bg/60 text-ink-2 hover:border-primary hover:text-primary'
                        }`}
                      >
                        🎬 {m.template.title}
                      </button>
                    );
                  })}
                </div>
                <Button
                  className="min-h-touch shrink-0"
                  onClick={() =>
                    navigate(`/animations?t=${encodeURIComponent(activeAnimTemplate.id)}`)
                  }
                >
                  前往 232 动画全库画廊 →
                </Button>
              </div>

              <AnimEmbedPlayer template={activeAnimTemplate} />
            </>
          ) : (
            <Card
              title="🎬 交互动画实验"
              extra={
                <button
                  type="button"
                  onClick={() => navigate('/animations')}
                  className="font-semibold text-primary hover:underline"
                >
                  前往 232 动画全库画廊 →
                </button>
              }
            >
              <div className="flex flex-col gap-4">
                <div className="rounded-md border border-line bg-bg/60 p-4 text-[13px] text-ink-2">
                  「{node.name}」暂未匹配到专属交互动画模板。你可以先体验下方
                  {inferredSubject ? `「${inferredSubject}」学科` : ''}热门模块交互动画，或前往 232 动画全库画廊按参数自由探索。
                </div>

                {fallbackSubjectAnims.length > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {fallbackSubjectAnims.map((tpl) => {
                      const previewing = activeAnimTemplate?.id === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => setSelectedAnimId(tpl.id)}
                          className={`min-h-touch flex flex-col justify-between gap-2 rounded-md border p-3.5 text-left transition-all ${
                            previewing
                              ? 'border-primary bg-primary-soft/50'
                              : 'border-line bg-card hover:border-primary'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Tag tone="primary">{tpl.subject}</Tag>
                            <Tag tone="gray">{tpl.module}</Tag>
                          </div>
                          <div className="text-[14px] font-bold text-ink">{tpl.title}</div>
                          <div className="text-xs font-semibold text-primary">
                            {previewing ? '正在下方播放中' : '点击内嵌体验 ›'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {activeAnimTemplate && <AnimEmbedPlayer template={activeAnimTemplate} />}

                <div className="flex justify-center pt-1">
                  <Button
                    variant="primary"
                    className="min-h-touch"
                    onClick={() => navigate('/animations')}
                  >
                    前往 232 动画全库画廊 →
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </section>
      )}

      {/* Tab 4：✍️ 典例与讲题 */}
      {activeTab === 'examples' && (
        <section aria-label="典例与讲题" className="flex flex-col gap-4">
          {examples.length === 0 ? (
            <Card>
              <EmptyState
                icon="✍️"
                text="该知识点暂无收录经典母题"
                hint="可以让小启为你即时出一道典型巩固题并逐步引导作答"
                action={
                  <Button
                    variant="primary"
                    className="min-h-touch !border-violet !bg-violet"
                    onClick={() =>
                      openGeneralNodeTutor(
                        `请围绕「${node.name}」为我出一道难度适中的经典母题，先别直接给答案，等我作答后再逐步讲评。`,
                      )
                    }
                  >
                    ✨ 让小启出题考考我
                  </Button>
                }
              />
            </Card>
          ) : (
            examples.map((ex) => (
              <ExampleSelfCheckCard
                key={ex.questionId}
                nodeId={node.id}
                nodeName={node.name}
                q={ex}
                onOpenExplainer={(qid) => setExplainerQuestionId(qid)}
                onAskAi={(q) =>
                  setTutorCtx({
                    kpNodeId: node.id,
                    questionId: q.questionId,
                    title: `${node.name} · 典例 ${q.seq}`,
                    subtitle: q.stemLatex,
                  })
                }
                onAskSelection={(q, text) => openSelectionTutor(text, q)}
              />
            ))
          )}
        </section>
      )}

      {/* 题目双模动态讲解弹窗 */}
      <QuestionExplainerModal
        questionId={explainerQuestionId}
        onClose={() => setExplainerQuestionId(null)}
      />

      {/* 小启 AI 伴学流式抽屉 */}
      <AiTutorDrawer
        open={tutorCtx != null}
        context={tutorCtx}
        onClose={() => setTutorCtx(null)}
      />
    </div>
  );
}
