/**
 * 题目双模动态讲解弹窗（错题本 & 交卷/已批改成绩单共用）
 * 调用 GET /student/questions/{questionId}/explainer，支持审题三色拆解 PPT 与手写演算白板切换
 */
import { useEffect, useRef, useState } from 'react';
import type { QuestionExplainerDto } from '@jingyun/contracts';
import { Button, DualModeLessonPlayer, EmptyState, Modal, Skeleton, TexText } from '@jingyun/ui';
import { api, errorMessage, streamAiQa } from '../api';

export interface QuestionExplainerModalProps {
  questionId: number | null;
  onClose: () => void;
}

export function QuestionExplainerModal({ questionId, onClose }: QuestionExplainerModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [explainer, setExplainer] = useState<QuestionExplainerDto | null>(null);
  const [reload, setReload] = useState(0);

  // 弹窗内轻量化举手追问（与讲题播放联动）
  const [askCtx, setAskCtx] = useState<{ slideSeq: number; beatSeq: number; slideTitle: string } | null>(null);
  const [askInput, setAskInput] = useState('');
  const [askReply, setAskReply] = useState('');
  const [asking, setAsking] = useState(false);
  const askAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      askAbortRef.current?.abort();
      askAbortRef.current = null;
    };
  }, []);

  useEffect(() => {
    askAbortRef.current?.abort();
    askAbortRef.current = null;
    setAsking(false);
    if (questionId == null) {
      setExplainer(null);
      setError(null);
      setAskCtx(null);
      setAskReply('');
      setAskInput('');
      return;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    setExplainer(null);
    api.get('/student/questions/{questionId}/explainer', { params: { questionId } })
      .then((r) => {
        if (!alive) return;
        setExplainer(r.data.explainer);
      })
      .catch((e) => {
        if (!alive) return;
        setError(errorMessage(e, '加载双模讲解失败，请重试'));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
      askAbortRef.current?.abort();
      askAbortRef.current = null;
    };
  }, [questionId, reload]);

  const handleClose = () => {
    askAbortRef.current?.abort();
    askAbortRef.current = null;
    onClose();
  };

  const sendAsk = async () => {
    const msg = askInput.trim();
    if (!msg || questionId == null || asking) return;
    askAbortRef.current?.abort();
    const ctrl = new AbortController();
    askAbortRef.current = ctrl;
    setAsking(true);
    setAskReply('');
    try {
      await streamAiQa(
        {
          questionId,
          slideSeq: askCtx?.slideSeq,
          beatSeq: askCtx?.beatSeq,
          message: msg,
        },
        {
          signal: ctrl.signal,
          onDelta: (delta) => {
            if (mountedRef.current && !ctrl.signal.aborted) {
              setAskReply((prev) => prev + delta);
            }
          },
        },
      );
      if (mountedRef.current && !ctrl.signal.aborted) {
        setAskInput('');
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError' && !ctrl.signal.aborted && mountedRef.current) {
        setAskReply(errorMessage(e, '提问失败，请稍后重试'));
      }
    } finally {
      if (askAbortRef.current === ctrl) askAbortRef.current = null;
      if (mountedRef.current) setAsking(false);
    }
  };

  return (
    <Modal
      open={questionId != null}
      title="🎬 看双模动态讲解"
      width={960}
      onClose={handleClose}
      footer={<Button className="min-h-touch" onClick={handleClose}>关闭</Button>}
    >
      {loading ? (
        <Skeleton className="h-64" lines={4} />
      ) : error ? (
        <EmptyState
          icon="⚠"
          text="暂时无法打开双模讲解"
          hint={error}
          action={
            <Button variant="primary" className="min-h-touch" onClick={() => setReload((n) => n + 1)}>
              重新加载
            </Button>
          }
        />
      ) : !explainer ? (
        <EmptyState
          icon="🎬"
          text="老师暂未发布本题双模动态讲解，请先参考文字解析"
          hint="已发布的题目支持「审题三色拆解 PPT」与「手写演算白板」同屏对照"
        />
      ) : (
        <div className="flex flex-col gap-3">
          <DualModeLessonPlayer
            script={explainer.script}
            initialSkin={explainer.script.defaultSkin}
            compact
            onAskAi={(ctx) => setAskCtx({ slideSeq: ctx.slideSeq, beatSeq: ctx.beatSeq, slideTitle: ctx.slideTitle })}
          />
          {askCtx && (
            <div className="rounded-md border border-violet/40 bg-violet-soft/60 p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-violet">
                <span>✋ 针对「第 {askCtx.slideSeq} 页 · 第 {askCtx.beatSeq} 拍（{askCtx.slideTitle}）」问小启</span>
                <button
                  type="button"
                  className="min-h-touch px-2 text-xs text-ink-3 hover:text-ink"
                  onClick={() => setAskCtx(null)}
                >
                  收起
                </button>
              </div>
              {askReply && (
                <div className="mb-2.5 rounded-md bg-card p-3 text-[13px] leading-6 text-ink">
                  <TexText src={askReply} />
                </div>
              )}
              <div className="flex gap-2">
                <input
                  value={askInput}
                  placeholder="这一步哪里没看懂？输入问题问小启…"
                  onChange={(e) => setAskInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void sendAsk(); }}
                  className="min-h-touch min-w-0 flex-1 rounded-[10px] border-[1.5px] border-line bg-card px-3 text-[13px] outline-none focus:border-violet"
                />
                <Button
                  variant="primary"
                  className="min-h-touch shrink-0 !border-violet !bg-violet"
                  disabled={!askInput.trim() || asking}
                  loading={asking}
                  onClick={() => void sendAsk()}
                >
                  提问
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
