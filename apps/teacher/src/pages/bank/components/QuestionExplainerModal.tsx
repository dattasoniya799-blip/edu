import { useEffect, useState } from 'react';
import type { QuestionDto, QuestionExplainerDto, SlideSkin } from '@jingyun/contracts';
import {
  Button,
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

export interface QuestionExplainerModalProps {
  question: QuestionDto | null;
  open: boolean;
  onClose: () => void;
}

export function QuestionExplainerModal({ question, open, onClose }: QuestionExplainerModalProps) {
  const { toast } = useToast();
  const [explainer, setExplainer] = useState<QuestionExplainerDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [skin, setSkin] = useState<SlideSkin>('academic');
  const [generating, setGenerating] = useState(false);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (!open || !question) return;
    let alive = true;
    setLoading(true);
    setLoadError(false);
    api.get('/lecture/questions/{questionId}', { params: { questionId: question.id } })
      .then((res) => {
        if (!alive) return;
        const found = res.data.explainer as QuestionExplainerDto | null;
        setExplainer(found);
        setSkin(found?.script.defaultSkin ?? 'academic');
      })
      .catch(() => {
        if (alive) {
          setExplainer(null);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => { alive = false; };
  }, [open, question?.id, reloadTick]);

  const handleGenerate = async () => {
    if (!question) return;
    setGenerating(true);
    try {
      const res = await api.post('/lecture/questions/{questionId}/generate', {
        params: { questionId: question.id },
        body: { defaultSkin: skin },
      });
      const created = res.data as QuestionExplainerDto;
      setExplainer(created);
      setSkin(created.script.defaultSkin);
      toast('已生成「审题三色拆解 → 推导 → 收束」双模讲解草稿');
    } catch (e) {
      toast(e instanceof Error ? e.message : '双模讲解生成失败', { variant: 'error' });
    } finally {
      setGenerating(false);
    }
  };

  const handlePublish = async () => {
    if (!explainer) return;
    setPublishing(true);
    try {
      const res = await api.put('/lecture/question-explainers/{id}/publish', {
        params: { id: explainer.id },
        body: { script: { ...explainer.script, defaultSkin: skin } },
      });
      const published = res.data as QuestionExplainerDto;
      setExplainer(published);
      toast('题目双模讲解已发布，学生交卷后与错题本内可查看', { variant: 'success' });
    } catch (e) {
      toast(e instanceof Error ? e.message : '发布讲解失败', { variant: 'error' });
    } finally {
      setPublishing(false);
    }
  };

  const busy = generating || publishing;

  return (
    <Modal
      open={open && question != null}
      title={(
        <span className="inline-flex flex-wrap items-center gap-2">
          🎬 题目双模讲解工坊
          {question && <Tag tone="primary">题 #{question.id}</Tag>}
          {!loading && !loadError && (
            explainer == null
              ? <Tag tone="gray">未生成</Tag>
              : explainer.status === 'published'
                ? <Tag tone="green">已发布 · v{explainer.version}</Tag>
                : <Tag tone="orange">草稿 · v{explainer.version}</Tag>
          )}
        </span>
      )}
      width={880}
      onClose={onClose}
    >
      {question && (
        <div className="flex flex-col gap-3.5">
          {/* 原题题干摘要 */}
          <div className="rounded-md border border-line bg-bg px-4 py-3">
            <div className="mb-1 text-[11.5px] font-semibold text-ink-3">原题题干</div>
            <div className="text-[13.5px] leading-[1.8] text-ink">
              <TexText src={question.stemLatex} />
            </div>
          </div>

          {loading ? (
            <Skeleton lines={4} className="h-44 w-full" />
          ) : loadError ? (
            <EmptyState
              icon="⚠"
              text="讲解剧本加载失败"
              hint="可能是网络波动，请重试"
              className="py-6"
              action={<Button variant="primary" onClick={() => setReloadTick((n) => n + 1)}>重新加载</Button>}
            />
          ) : (
            <>
              {/* 控制栏 */}
              <div className="flex flex-wrap items-center gap-2.5 rounded-md border border-line bg-bg p-3">
                <label className="flex items-center gap-2 text-[12.5px] font-semibold text-ink-2">
                  讲解皮肤
                  <select
                    value={skin}
                    disabled={busy}
                    onChange={(e) => setSkin(e.target.value as SlideSkin)}
                    aria-label="题目讲解皮肤"
                    className="rounded-[10px] border-[1.5px] border-line bg-card px-2.5 py-1.5 text-[13px] font-medium text-ink outline-none focus:border-primary"
                  >
                    {SKIN_KEYS.map((k) => (
                      <option key={k} value={k}>{SLIDE_SKIN_LABELS[k]}</option>
                    ))}
                  </select>
                </label>

                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <Button variant="primary" loading={generating} disabled={busy} onClick={handleGenerate}>
                    {explainer ? '✨ 重新生成三色审题双模讲解' : '✨ 生成三色审题双模讲解'}
                  </Button>
                  {explainer != null && (
                    <Button variant="secondary" loading={publishing} disabled={busy} onClick={handlePublish}>
                      🚀 发布讲解
                    </Button>
                  )}
                </div>
              </div>

              {/* 播放器预览 */}
              {explainer == null ? (
                <EmptyState
                  icon="🎬"
                  text="暂未生成双模讲解"
                  hint="点击「✨ 生成三色审题双模讲解」，自动构建「T6 审题三色拆解 → 推导 → 收束」全流程"
                  className="py-8"
                />
              ) : (
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[12px] font-semibold text-ink-2">讲解流程:</span>
                    {explainer.script.slides.map((s) => (
                      <Tag key={s.seq} tone="violet">
                        {s.seq}. {SLIDE_TEMPLATE_LABELS[s.template]}
                      </Tag>
                    ))}
                  </div>
                  <DualModeLessonPlayer
                    script={explainer.script}
                    initialSkin={skin}
                    onSkinChange={setSkin}
                    compact
                  />
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
