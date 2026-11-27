import { useEffect, useState } from 'react';
import type {
  AttemptQuestionView,
  KpLessonDto,
  KpNodeDto,
  QuestionAnswer,
  SlideSkin,
  StudentKpHubDto,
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
  useToast,
} from '@jingyun/ui';
import { api } from '../../../api';

const SKIN_KEYS = Object.keys(SLIDE_SKIN_LABELS) as SlideSkin[];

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
  const [publishing, setPublishing] = useState(false);

  // 学生视角预览弹窗
  const [previewOpen, setPreviewOpen] = useState(false);
  const [hub, setHub] = useState<StudentKpHubDto | null>(null);
  const [hubLoading, setHubLoading] = useState(false);
  const [hubError, setHubError] = useState(false);
  const [hubReload, setHubReload] = useState(0);
  const [previewQuickAns, setPreviewQuickAns] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(false);
    setFocusNote('');
    api.get('/lecture/kp-nodes/{nodeId}', { params: { nodeId: node.id } })
      .then((res) => {
        if (!alive) return;
        const found = res.data.lesson as KpLessonDto | null;
        setLesson(found);
        setSkin(found?.defaultSkin ?? 'academic');
      })
      .catch(() => {
        if (alive) {
          setLesson(null);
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
        if (alive) setHub(res.data as StudentKpHubDto);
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
      const created = res.data as KpLessonDto;
      setLesson(created);
      setSkin(created.defaultSkin);
      toast('已生成八母版同源双模课草稿，可即时切换视图核查并发布');
    } catch (e) {
      toast(e instanceof Error ? e.message : '双模课生成失败', { variant: 'error' });
    } finally {
      setGenerating(false);
    }
  };

  const handlePublish = async () => {
    if (!lesson) return;
    setPublishing(true);
    try {
      const res = await api.put('/lecture/kp-lessons/{id}/publish', {
        params: { id: lesson.id },
        body: { defaultSkin: skin },
      });
      const published = res.data as KpLessonDto;
      setLesson(published);
      toast('同源双模课已发布至课堂与学生端', { variant: 'success' });
    } catch (e) {
      toast(e instanceof Error ? e.message : '发布失败', { variant: 'error' });
    } finally {
      setPublishing(false);
    }
  };

  const busy = generating || publishing;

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
                    onChange={(e) => setSkin(e.target.value as SlideSkin)}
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
                  <Button variant="secondary" loading={publishing} disabled={busy} onClick={handlePublish}>
                    🚀 发布至课堂与学生端
                  </Button>
                )}
              </div>
            </div>

            {/* 预览与核查区 */}
            {lesson == null ? (
              <EmptyState
                icon="🎬"
                text="该知识点尚未生成双模课"
                hint="选择视觉皮肤并点击「✨ 生成八母版双模课」，生成后即可在「动态 PPT / 双模分屏 / AI 白板」间核查"
                className="py-6"
              />
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[12px] font-semibold text-ink-2">剧本母版 ({lesson.script.slides.length} 页):</span>
                  {lesson.script.slides.map((s) => (
                    <Tag key={s.seq} tone="primary">
                      {s.seq}. {SLIDE_TEMPLATE_LABELS[s.template]}
                    </Tag>
                  ))}
                </div>
                <DualModeLessonPlayer
                  script={lesson.script}
                  initialSkin={skin}
                  onSkinChange={setSkin}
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

            {/* 《53》直观导读与侧栏 */}
            <div className="grid gap-3 md:grid-cols-2">
              <div className="flex flex-col gap-2.5 rounded-md border border-line bg-card p-3.5">
                <b className="text-[13.5px] text-ink">💡 《53》直观导读与教材精要</b>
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
