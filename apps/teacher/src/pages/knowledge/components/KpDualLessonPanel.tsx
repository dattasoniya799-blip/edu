import { useEffect, useMemo, useState } from 'react';
import type {
  AttemptQuestionView,
  KpLessonDto,
  KpNodeDto,
  QuestionAnswer,
  SlideSkin,
  StudentKpHubDto,
  UnifiedLessonScriptDto,
} from '@jingyun/contracts';
import {
  Button,
  Card,
  DualModeLessonPlayer,
  EmptyState,
  Modal,
  SLIDE_SKIN_LABELS,
  SLIDE_TEMPLATE_LABELS,
  Skeleton,
  Tag,
  TexText,
  inspectDualScriptIssues,
  useToast,
} from '@jingyun/ui';
import { api } from '../../../api';

const SKIN_KEYS = Object.keys(SLIDE_SKIN_LABELS) as SlideSkin[];

function cloneScript(script: UnifiedLessonScriptDto): UnifiedLessonScriptDto {
  return {
    ...script,
    slides: script.slides.map((s) => ({
      ...s,
      prereqChips: s.prereqChips ? s.prereqChips.map((c) => ({ ...c })) : undefined,
      blocks: s.blocks.map((b) => ({
        ...b,
        marks: b.marks ? b.marks.map((m) => ({ ...m })) : undefined,
      })),
      anim: s.anim
        ? {
            ...s.anim,
            params: s.anim.params ? { ...s.anim.params } : undefined,
            stepByBeat: s.anim.stepByBeat ? [...s.anim.stepByBeat] : undefined,
          }
        : s.anim,
      checkpoint: s.checkpoint
        ? {
            ...s.checkpoint,
            options: s.checkpoint.options.map((o) => ({ ...o })),
          }
        : s.checkpoint,
      beats: s.beats.map((bt) => ({
        ...bt,
        boardCard: { ...bt.boardCard },
      })),
    })),
  };
}

function formatAnswerText(ans: QuestionAnswer | null): string {
  if (!ans) return '暂无标准答案';
  if ('choice' in ans) return `选项 ${ans.choice}`;
  if ('choices' in ans) return `选项 ${ans.choices.join('、')}`;
  if ('texts' in ans) return ans.texts.join('；');
  if ('referenceLatex' in ans) return ans.referenceLatex;
  return '暂无标准答案';
}

function StudentExampleCard({ ex }: { ex: AttemptQuestionView }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [showAns, setShowAns] = useState(false);

  return (
    <div className="rounded-md border border-line bg-bg px-4 py-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-bold text-primary">典例 {ex.seq} · {ex.score} 分</span>
        <button
          type="button"
          onClick={() => setShowAns((v) => !v)}
          className="text-[12px] font-semibold text-primary hover:underline"
        >
          {showAns ? '收起解析' : '自测核对答案'}
        </button>
      </div>
      <div className="text-[13.5px] leading-[1.8] text-ink">
        <TexText src={ex.stemLatex} />
      </div>
      {ex.options.length > 0 && (
        <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
          {ex.options.map((opt) => {
            const active = selected === opt.label;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => setSelected(opt.label)}
                className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-left text-[13px] transition-colors ${
                  active
                    ? 'border-primary bg-primary-soft font-semibold text-primary'
                    : 'border-line bg-card text-ink-2 hover:border-ink-3'
                }`}
              >
                <span className="font-bold">{opt.label}.</span>
                <TexText src={opt.contentLatex} />
              </button>
            );
          })}
        </div>
      )}
      {showAns && (
        <div className="mt-3 rounded-md border border-green bg-green-soft px-3.5 py-2.5 text-[12.5px] leading-[1.75] text-ink">
          <div>
            <span className="mr-1.5 font-bold text-green">参考答案:</span>
            <TexText src={formatAnswerText(ex.correctAnswer)} />
          </div>
          {ex.analysisLatex && (
            <div className="mt-1 text-ink-2">
              <span className="mr-1.5 font-semibold text-ink">思路解析:</span>
              <TexText src={ex.analysisLatex} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function KpDualLessonPanel({ node }: { node: KpNodeDto }) {
  const { toast } = useToast();
  const [lesson, setLesson] = useState<KpLessonDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [skin, setSkin] = useState<SlideSkin>('academic');
  const [focusNote, setFocusNote] = useState('');
  const [generating, setGenerating] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // 逐页微调编辑状态
  const [editorOpen, setEditorOpen] = useState(false);
  const [editSlideIdx, setEditSlideIdx] = useState(0);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftScript, setDraftScript] = useState<UnifiedLessonScriptDto | null>(null);
  const [scriptDirty, setScriptDirty] = useState(false);
  const [playerSlideSeq, setPlayerSlideSeq] = useState<number | undefined>(undefined);
  const [issuesExpanded, setIssuesExpanded] = useState(false);

  // 学生视角预览弹窗
  const [previewOpen, setPreviewOpen] = useState(false);
  const [hub, setHub] = useState<StudentKpHubDto | null>(null);
  const [hubLoading, setHubLoading] = useState(false);
  const [hubError, setHubError] = useState(false);
  const [hubReload, setHubReload] = useState(0);
  const [previewQuickAns, setPreviewQuickAns] = useState(false);

  const applyLoadedLesson = (found: KpLessonDto | null) => {
    setLesson(found);
    setSkin(found?.defaultSkin ?? 'academic');
    setDraftTitle(found?.title ?? '');
    setDraftScript(found ? cloneScript(found.script) : null);
    setScriptDirty(false);
    setEditSlideIdx(0);
    setPlayerSlideSeq(undefined);
    setIssuesExpanded(false);
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(false);
    setFocusNote('');
    setEditorOpen(false);
    setIssuesExpanded(false);
    api.get('/lecture/kp-nodes/{nodeId}', { params: { nodeId: node.id } })
      .then((res) => {
        if (!alive) return;
        applyLoadedLesson(res.data.lesson);
      })
      .catch(() => {
        if (alive) {
          applyLoadedLesson(null);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, [node.id, reloadTick]);

  useEffect(() => {
    if (!previewOpen) return;
    let alive = true;
    setHubLoading(true);
    setHubError(false);
    setPreviewQuickAns(false);
    api.get('/student/kp/{nodeId}/hub', { params: { nodeId: node.id }, query: { preview: true } })
      .then((res) => {
        if (alive) setHub(res.data);
      })
      .catch(() => {
        if (alive) {
          setHub(null);
          setHubError(true);
        }
      })
      .finally(() => {
        if (alive) setHubLoading(false);
      });
    return () => { alive = false; };
  }, [previewOpen, node.id, hubReload]);

  const buildEffectivePayload = () => {
    const base = draftScript ?? lesson?.script;
    if (!base) return null;
    const cleanTitle = draftTitle.trim() || base.title;
    const nextScript: UnifiedLessonScriptDto = {
      ...base,
      title: cleanTitle,
      defaultSkin: skin,
    };
    return {
      title: cleanTitle,
      defaultSkin: skin,
      script: nextScript,
    };
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const res = await api.post('/lecture/kp-nodes/{nodeId}/generate', {
        params: { nodeId: node.id },
        body: {
          defaultSkin: skin,
          ...(focusNote.trim() ? { focusNote: focusNote.trim() } : {}),
        },
      });
      applyLoadedLesson(res.data);
      toast('已生成八母版同源双模课草稿，可即时切换视图审校微调并发布');
    } catch (e) {
      toast(e instanceof Error ? e.message : '双模课生成失败', { variant: 'error' });
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!lesson) return;
    const payload = buildEffectivePayload();
    if (!payload) return;
    setSavingDraft(true);
    try {
      const res = await api.put('/lecture/kp-lessons/{id}', {
        params: { id: lesson.id },
        body: payload,
      });
      applyLoadedLesson(res.data);
      toast('双模课剧本草稿已保存', { variant: 'success' });
    } catch (e) {
      toast(e instanceof Error ? e.message : '保存草稿失败', { variant: 'error' });
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublish = async () => {
    if (!lesson) return;
    const payload = buildEffectivePayload();
    if (!payload) return;
    setPublishing(true);
    try {
      const res = await api.put('/lecture/kp-lessons/{id}/publish', {
        params: { id: lesson.id },
        body: payload,
      });
      applyLoadedLesson(res.data);
      toast('同源双模课已发布至课堂与学生端', { variant: 'success' });
    } catch (e) {
      toast(e instanceof Error ? e.message : '发布失败', { variant: 'error' });
    } finally {
      setPublishing(false);
    }
  };

  const updateSlideField = (
    sIdx: number,
    updater: (slide: UnifiedLessonScriptDto['slides'][number]) => UnifiedLessonScriptDto['slides'][number],
  ) => {
    setDraftScript((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        slides: prev.slides.map((s, idx) => (idx === sIdx ? updater(s) : s)),
      };
    });
    setScriptDirty(true);
  };

  const busy = generating || savingDraft || publishing;
  const activeScript = draftScript ?? lesson?.script ?? null;
  const issueReport = useMemo(
    () => (activeScript ? inspectDualScriptIssues(activeScript) : null),
    [activeScript],
  );
  const scriptSource = activeScript?.source;
  const safeEditSlideIdx = activeScript
    ? Math.max(0, Math.min(editSlideIdx, Math.max(0, activeScript.slides.length - 1)))
    : 0;
  const editingSlide = activeScript?.slides[safeEditSlideIdx] ?? null;

  return (
    <>
      <Card
        title={(
          <span className="inline-flex flex-wrap items-center gap-2">
            🎬 同源双模课工坊
            {!loading && !loadError && (
              lesson == null
                ? <Tag tone="gray">未生成</Tag>
                : lesson.status === 'published'
                  ? <Tag tone="green">已发布 · v{lesson.version}</Tag>
                  : <Tag tone="orange">草稿 · v{lesson.version}</Tag>
            )}
            {!loading && !loadError && lesson != null && (
              scriptSource === 'llm' ? (
                <Tag tone="violet">🤖 AI 智能生成</Tag>
              ) : (
                <Tag tone="orange">📐 知识图谱结构化模板初稿 · 建议审校微调</Tag>
              )
            )}
            {scriptDirty && <Tag tone="orange">未保存微调</Tag>}
          </span>
        )}
        extra={(
          <Button
            variant="secondary"
            className="border-violet text-violet hover:bg-violet-soft"
            onClick={() => setPreviewOpen(true)}
          >
            👁 以学生视角预览
          </Button>
        )}
      >
        {loading ? (
          <Skeleton lines={4} className="h-36 w-full" />
        ) : loadError ? (
          <EmptyState
            icon="⚠"
            text="双模课状态加载失败"
            hint="可能是网络波动，请重试"
            className="py-6"
            action={<Button variant="primary" onClick={() => setReloadTick((n) => n + 1)}>重新加载</Button>}
          />
        ) : (
          <div className="flex flex-col gap-3.5">
            {/* 生成/皮肤/侧重控制栏 */}
            <div className="flex flex-col gap-2.5 rounded-md border border-line bg-bg p-3.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-2">
                  默认皮肤
                  <select
                    value={skin}
                    disabled={busy}
                    onChange={(e) => {
                      const nextSkin = e.target.value as SlideSkin;
                      setSkin(nextSkin);
                      if (lesson) setScriptDirty(true);
                    }}
                    aria-label="默认幻灯片皮肤"
                    className="rounded-[10px] border-[1.5px] border-line bg-card px-2.5 py-1.5 text-[13px] font-medium text-ink outline-none focus:border-primary"
                  >
                    {SKIN_KEYS.map((k) => (
                      <option key={k} value={k}>{SLIDE_SKIN_LABELS[k]}</option>
                    ))}
                  </select>
                </label>

                <input
                  value={focusNote}
                  disabled={busy}
                  maxLength={500}
                  onChange={(e) => setFocusNote(e.target.value)}
                  placeholder="可选备课侧重说明（如：重点对比易错条件、增加生活情境引入）"
                  aria-label="备课侧重说明"
                  className="min-w-[220px] flex-1 rounded-[10px] border-[1.5px] border-line bg-card px-3 py-1.5 text-[13px] text-ink outline-none focus:border-primary"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button variant="primary" loading={generating} disabled={busy} onClick={handleGenerate}>
                  {lesson ? '✨ 重新生成八母版双模课' : '✨ 生成八母版双模课'}
                </Button>
                {lesson != null && (
                  <>
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => setEditorOpen((v) => !v)}
                    >
                      {editorOpen ? '收起微调面板' : '✏️ 微调当前剧本'}
                    </Button>
                    {scriptDirty && !editorOpen && (
                      <Button
                        variant="secondary"
                        loading={savingDraft}
                        disabled={busy}
                        onClick={handleSaveDraft}
                      >
                        💾 保存草稿
                      </Button>
                    )}
                    <Button variant="secondary" loading={publishing} disabled={busy} onClick={handlePublish}>
                      🚀 发布至课堂与学生端
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* 「发布前静态体检」条 */}
            {lesson != null && activeScript && issueReport && (
              issueReport.errorCount === 0 && issueReport.warningCount === 0 ? (
                <div
                  data-testid="kp-script-lint-strip"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-green bg-green-soft/60 px-3.5 py-2 text-[12.5px]"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold text-green">
                    ✓ 发布前静态体检通过（0 缺陷）
                  </span>
                  <span className="text-[11.5px] text-ink-2">
                    已核验页面完整性、旁白字数、板书卡片、焦点引用、微实验注册与内部标识
                  </span>
                </div>
              ) : (
                <div
                  data-testid="kp-script-lint-strip"
                  className={`flex flex-col gap-2 rounded-md border px-3.5 py-2.5 text-[12.5px] ${
                    issueReport.errorCount > 0
                      ? 'border-red bg-red-soft/50'
                      : 'border-orange bg-orange-soft/55'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-ink">发布前静态体检</span>
                      <button
                        type="button"
                        data-testid="kp-script-lint-toggle"
                        aria-expanded={issuesExpanded}
                        onClick={() => setIssuesExpanded((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-0.5 text-[12px] font-semibold transition-colors ${
                          issueReport.errorCount > 0
                            ? 'border-red bg-card text-red hover:bg-red-soft'
                            : 'border-orange bg-card text-orange hover:bg-orange-soft'
                        }`}
                      >
                        <span>
                          体检发现 {issueReport.errorCount} 项错误 / {issueReport.warningCount} 项建议
                        </span>
                        <span aria-hidden="true">{issuesExpanded ? '▴' : '▾'}</span>
                      </button>
                    </div>
                    <span className="text-[11.5px] text-ink-2">
                      {issuesExpanded ? '点击徽标收起清单' : '点击徽标展开定位与修复建议'}
                    </span>
                  </div>

                  {issuesExpanded && (
                    <ul
                      data-testid="kp-script-lint-list"
                      className="flex flex-col gap-2 border-t border-line pt-2"
                    >
                      {issueReport.items.map((item, idx) => (
                        <li
                          key={`${item.code}-${item.slideSeq ?? 'all'}-${item.beatSeq ?? 'all'}-${idx}`}
                          className="flex flex-col gap-1 rounded-md border border-line bg-card px-3 py-2"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Tag tone={item.severity === 'error' ? 'red' : 'orange'}>
                              {item.severity === 'error' ? '错误' : '建议'}
                            </Tag>
                            <Tag tone="gray">
                              {item.slideSeq != null
                                ? item.beatSeq != null
                                  ? `第 ${item.slideSeq} 页 · 第 ${item.beatSeq} 拍`
                                  : `第 ${item.slideSeq} 页`
                                : '整份剧本'}
                            </Tag>
                            <span className="font-semibold text-ink">{item.message}</span>
                          </div>
                          <p className="text-[12px] leading-relaxed text-ink-2">
                            修复建议：{item.suggestion}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            )}

            {/* 「微调当前剧本」折叠编辑面板 */}
            {lesson != null && editorOpen && activeScript && editingSlide && (
              <div
                data-testid="kp-lesson-script-editor"
                className="flex flex-col gap-3 rounded-md border border-primary bg-primary-soft/35 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b className="text-[13.5px] text-ink">✏️ 逐页审校微调（修改实时同步下方双模播放器）</b>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      loading={savingDraft}
                      disabled={busy}
                      onClick={handleSaveDraft}
                    >
                      💾 保存草稿
                    </Button>
                    <Button
                      variant="primary"
                      loading={publishing}
                      disabled={busy}
                      onClick={handlePublish}
                    >
                      🚀 发布双模课
                    </Button>
                  </div>
                </div>

                {/* 课程总标题 */}
                <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-2">
                  课程总标题
                  <input
                    value={draftTitle}
                    disabled={busy}
                    aria-label="课程总标题"
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraftTitle(val);
                      setDraftScript((prev) => (prev ? { ...prev, title: val } : prev));
                      setScriptDirty(true);
                    }}
                    className="rounded-[10px] border-[1.5px] border-line bg-card px-3 py-1.5 text-[13px] font-medium text-ink outline-none focus:border-primary"
                  />
                </label>

                {/* 页码切换条 */}
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="微调页码选择">
                  {activeScript.slides.map((s, idx) => {
                    const active = idx === safeEditSlideIdx;
                    return (
                      <button
                        key={s.seq}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setEditSlideIdx(idx);
                          setPlayerSlideSeq(s.seq);
                        }}
                        className={`rounded-pill border px-2.5 py-1 text-[12px] font-semibold transition-colors ${
                          active
                            ? 'border-primary bg-primary text-card'
                            : 'border-line bg-card text-ink-2 hover:border-ink-3'
                        }`}
                      >
                        {s.seq}. {SLIDE_TEMPLATE_LABELS[s.template]}
                      </button>
                    );
                  })}
                </div>

                {/* 当前页字段编辑区 */}
                <div className="grid gap-3 rounded-md border border-line bg-card p-3.5 md:grid-cols-2">
                  <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-2">
                    本页标题（第 {editingSlide.seq} 页）
                    <input
                      value={editingSlide.title}
                      disabled={busy}
                      aria-label="本页标题"
                      onChange={(e) => {
                        const val = e.target.value;
                        updateSlideField(safeEditSlideIdx, (s) => ({ ...s, title: val }));
                      }}
                      className="rounded-[10px] border-[1.5px] border-line bg-bg px-3 py-1.5 text-[13px] font-normal text-ink outline-none focus:border-primary"
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-[12px] font-semibold text-ink-2">
                    核心主角公式 formulaHeroLatex（可选，支持 $...$ / $$...$$）
                    <input
                      value={editingSlide.formulaHeroLatex ?? ''}
                      disabled={busy}
                      aria-label="核心主角公式"
                      placeholder="如 $$y = kx + b \quad (k \neq 0)$$"
                      onChange={(e) => {
                        const val = e.target.value;
                        updateSlideField(safeEditSlideIdx, (s) => ({
                          ...s,
                          formulaHeroLatex: val ? val : null,
                        }));
                      }}
                      className="rounded-[10px] border-[1.5px] border-line bg-bg px-3 py-1.5 font-mono text-[12.5px] font-normal text-ink outline-none focus:border-primary"
                    />
                  </label>

                  {/* 内容块列表 */}
                  <div className="flex flex-col gap-2">
                    <span className="text-[12px] font-bold text-ink">
                      📄 本页内容块 ({editingSlide.blocks.length})
                    </span>
                    {editingSlide.blocks.map((blk, bIdx) => (
                      <label
                        key={blk.id}
                        className="flex flex-col gap-1 text-[11.5px] font-semibold text-ink-2"
                      >
                        <span>
                          内容块 {bIdx + 1}
                          {blk.label ? ` · ${blk.label}` : ''}（第 {blk.revealAtBeat + 1} 拍浮现）
                        </span>
                        <textarea
                          rows={2}
                          value={blk.bodyLatex}
                          disabled={busy}
                          aria-label={`内容块 ${bIdx + 1} 正文`}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateSlideField(safeEditSlideIdx, (s) => ({
                              ...s,
                              blocks: s.blocks.map((item, i) =>
                                i === bIdx ? { ...item, bodyLatex: val } : item,
                              ),
                            }));
                          }}
                          className="resize-y rounded-[8px] border-[1.5px] border-line bg-bg px-2.5 py-1.5 text-[12.5px] font-normal leading-relaxed text-ink outline-none focus:border-primary"
                        />
                      </label>
                    ))}
                  </div>

                  {/* 节拍旁白列表 */}
                  <div className="flex flex-col gap-2">
                    <span className="text-[12px] font-bold text-ink">
                      🎙 节拍同步旁白 ({editingSlide.beats.length})
                    </span>
                    {editingSlide.beats.map((bt, btIdx) => (
                      <label
                        key={bt.seq}
                        className="flex flex-col gap-1 text-[11.5px] font-semibold text-ink-2"
                      >
                        <span>第 {bt.seq} 拍旁白 narration</span>
                        <textarea
                          rows={2}
                          value={bt.narration}
                          disabled={busy}
                          aria-label={`第 ${bt.seq} 拍旁白`}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateSlideField(safeEditSlideIdx, (s) => ({
                              ...s,
                              beats: s.beats.map((item, i) =>
                                i === btIdx ? { ...item, narration: val } : item,
                              ),
                            }));
                          }}
                          className="resize-y rounded-[8px] border-[1.5px] border-line bg-bg px-2.5 py-1.5 text-[12.5px] font-normal leading-relaxed text-ink outline-none focus:border-primary"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 预览与核查区 */}
            {lesson == null || !activeScript ? (
              <EmptyState
                icon="🎬"
                text="该知识点尚未生成双模课"
                hint="选择视觉皮肤并点击「✨ 生成八母版双模课」，生成后即可在「动态 PPT / 双模分屏 / AI 白板」间核查"
                className="py-6"
              />
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[12px] font-semibold text-ink-2">剧本母版 ({activeScript.slides.length} 页):</span>
                  {activeScript.slides.map((s) => (
                    <Tag key={s.seq} tone="primary">
                      {s.seq}. {SLIDE_TEMPLATE_LABELS[s.template]}
                    </Tag>
                  ))}
                </div>
                <DualModeLessonPlayer
                  script={{ ...activeScript, title: draftTitle.trim() || activeScript.title }}
                  initialSkin={skin}
                  externalSlideSeq={playerSlideSeq}
                  onSkinChange={(next) => {
                    setSkin(next);
                    setScriptDirty(true);
                  }}
                  compact
                />
              </div>
            )}
          </div>
        )}
      </Card>

      {/* 学生视角预览全宽弹窗 */}
      <Modal
        open={previewOpen}
        title={`学生视角预览 · ${node.name}`}
        width={980}
        onClose={() => setPreviewOpen(false)}
      >
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-2 rounded-md border border-violet bg-violet-soft px-4 py-2.5 text-[13px] font-semibold text-violet"
        >
          <span>当前为教师以学生视角预览模式（含未发布草稿）</span>
          <Tag tone="violet">学生自学中心真实还原</Tag>
        </div>

        {hubLoading ? (
          <Skeleton lines={6} className="h-64 w-full" />
        ) : hubError || !hub ? (
          <EmptyState
            icon="⚠"
            text="学生视角数据加载失败"
            hint="请检查网络后重试"
            className="py-8"
            action={<Button variant="primary" onClick={() => setHubReload((n) => n + 1)}>重新加载</Button>}
          />
        ) : (
          <div className="flex flex-col gap-4">
            {/* 顶部知识点摘要与掌握度 */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-bg px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-[15px] text-ink"><TexText src={hub.node.name} /></b>
                {hub.node.chapter && <Tag tone="gray">{hub.node.chapter}</Tag>}
                {hub.node.meta?.freq && <Tag tone="violet">{hub.node.meta.freq}</Tag>}
                {hub.node.meta?.stars != null && hub.node.meta.stars > 0 && (
                  <Tag tone="orange">{'★'.repeat(hub.node.meta.stars)}</Tag>
                )}
              </div>
              <Tag tone="primary">当前掌握度 {hub.mastery != null ? `${hub.mastery}%` : '未测'}</Tag>
            </div>

            {/* 同源双模课播放器 */}
            <div className="rounded-md border border-line bg-card p-3.5">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <b className="text-[13.5px] text-ink">🎬 双模课精讲</b>
                {hub.lesson && (
                  <Tag tone={hub.lesson.status === 'published' ? 'green' : 'orange'}>
                    {hub.lesson.status === 'published' ? '已发布' : '未发布草稿（仅预览可见）'}
                  </Tag>
                )}
              </div>
              {hub.lesson ? (
                <DualModeLessonPlayer
                  script={hub.lesson.script}
                  initialSkin={hub.lesson.defaultSkin}
                  compact
                />
              ) : (
                <EmptyState
                  icon="🎬"
                  text="该知识点暂无双模课剧本"
                  hint="可关闭预览并在工坊点击「✨ 生成八母版双模课」"
                  className="py-6"
                />
              )}
            </div>

            {/* 直观导读与侧栏 */}
            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex flex-col gap-2.5 rounded-md border border-line bg-card p-3.5">
                <b className="text-[13.5px] text-ink">💡 直观导读与教材精要</b>
                {hub.node.meta?.aiIntuition && (
                  <div className="rounded-md bg-primary-soft px-3 py-2 text-[13px] leading-[1.75] text-ink">
                    <TexText src={hub.node.meta.aiIntuition} />
                  </div>
                )}
                {hub.node.meta?.imageSummary && (
                  <div className="rounded-md border border-line bg-bg px-3 py-2 text-[12.5px] leading-[1.75] text-ink-2">
                    <span className="mr-1 font-semibold text-ink">图示精要:</span>
                    <TexText src={hub.node.meta.imageSummary} />
                  </div>
                )}
                {hub.node.content && (
                  <div className="text-[13px] leading-[1.8] text-ink-2">
                    <TexText src={hub.node.content} />
                  </div>
                )}
                {hub.node.meta?.quickCheck && (
                  <div className="rounded-md border border-line bg-bg px-3 py-2.5">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-ink">⚡ 一句话自测</span>
                      <button
                        type="button"
                        onClick={() => setPreviewQuickAns((v) => !v)}
                        className="text-[12px] font-semibold text-primary hover:underline"
                      >
                        {previewQuickAns ? '收起答案' : '查看答案'}
                      </button>
                    </div>
                    <div className="text-[12.5px] text-ink"><TexText src={hub.node.meta.quickCheck.q} /></div>
                    {previewQuickAns && (
                      <div className="mt-2 rounded bg-green-soft px-2.5 py-1.5 text-[12.5px] text-ink">
                        <span className="mr-1 font-bold text-green">答案:</span>
                        <TexText src={hub.node.meta.quickCheck.a} />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2.5 rounded-md border border-line bg-card p-3.5">
                <b className="text-[13.5px] text-ink">🔗 前置知识掌握链与侧栏提示</b>
                {hub.prereqs.length > 0 ? (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-ink-2">前置掌握链</span>
                    {hub.prereqs.map((p) => (
                      <div key={p.nodeId} className="flex items-center justify-between gap-2 rounded-md border border-line bg-bg px-3 py-2 text-[12.5px]">
                        <span className="flex items-center gap-1.5 font-medium text-ink">
                          {p.crossSubject && <Tag tone="violet">跨科·{p.subject}</Tag>}
                          {p.name}
                        </span>
                        <Tag tone={p.mastery != null && p.mastery >= 80 ? 'green' : 'orange'}>
                          掌握 {p.mastery != null ? `${p.mastery}%` : '—'}
                        </Tag>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12.5px] text-ink-3">本知识点为独立起点，暂无前置依赖</p>
                )}

                {hub.nextNodes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[12px] font-semibold text-ink-2">后续支撑:</span>
                    {hub.nextNodes.map((n) => (
                      <Tag key={n.nodeId} tone="primary">{n.subject} · {n.name}</Tag>
                    ))}
                  </div>
                )}

                {hub.node.meta?.sides && hub.node.meta.sides.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-ink-2">📌 易错与拓展侧栏</span>
                    {hub.node.meta.sides.map((s, idx) => (
                      <div key={`${s.kind}-${s.no ?? idx}`} className="rounded-md border border-line bg-bg px-3 py-2 text-[12.5px] text-ink-2">
                        <Tag tone={s.kind.includes('易错') ? 'orange' : 'violet'} className="mr-1.5">{s.kind}</Tag>
                        {s.title && <b className="mr-1 text-ink">{s.title}:</b>}
                        <TexText src={s.body} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 关联典例自测 */}
            <div className="rounded-md border border-line bg-card p-3.5">
              <b className="mb-2.5 block text-[13.5px] text-ink">📝 关联典例自测 ({hub.examples.length} 题)</b>
              {hub.examples.length === 0 ? (
                <p className="text-[12.5px] text-ink-3">暂无关联典例</p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {hub.examples.map((ex) => (
                    <StudentExampleCard key={ex.questionId} ex={ex} />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
