/**
 * 课中「✋ 举手问小启」SSE 流式答疑抽屉
 * 携带 { kpNodeId / questionId, slideSeq, beatSeq, message } 调用 POST /ai/qa
 */
import { useEffect, useRef, useState } from 'react';
import { Button, TexText } from '@jingyun/ui';
import { errorMessage, streamAiQa } from '../api';

export interface AiHandUpContext {
  kpNodeId?: number;
  questionId?: number | null;
  slideSeq: number;
  beatSeq: number;
  slideTitle: string;
  narration: string;
}

export interface AiHandUpDrawerProps {
  open: boolean;
  context: AiHandUpContext | null;
  onClose: () => void;
}

interface DrawerMsg {
  role: 'user' | 'assistant';
  text: string;
  streaming?: boolean;
}

const QUICK_CHIPS = ['这一步没听懂', '为什么这样推导？', '再举个类似例子'];

export function AiHandUpDrawer({ open, context, onClose }: AiHandUpDrawerProps) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<DrawerMsg[]>([]);
  const [sending, setSending] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      return;
    }
    setErrMsg(null);
  }, [open]);

  useEffect(() => {
    bodyRef.current?.scrollTo?.({ top: bodyRef.current.scrollHeight });
  }, [messages]);

  if (!open || !context) return null;

  const ask = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;
    setInput('');
    setErrMsg(null);
    setSending(true);
    setMessages((prev) => [...prev, { role: 'user', text }, { role: 'assistant', text: '', streaming: true }]);

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      await streamAiQa(
        {
          kpNodeId: context.kpNodeId,
          questionId: context.questionId ?? undefined,
          slideSeq: context.slideSeq,
          beatSeq: context.beatSeq,
          message: text,
        },
        {
          signal: ctrl.signal,
          onDelta: (delta) => {
            if (!mountedRef.current || ctrl.signal.aborted) return;
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last && last.role === 'assistant') {
                next[next.length - 1] = { ...last, text: last.text + delta };
              }
              return next;
            });
          },
          onDone: () => {
            if (!mountedRef.current || ctrl.signal.aborted) return;
            setMessages((prev) => {
              const next = [...prev];
              const last = next[next.length - 1];
              if (last && last.role === 'assistant') {
                next[next.length - 1] = { ...last, streaming: false };
              }
              return next;
            });
          },
        },
      );
      if (mountedRef.current && !ctrl.signal.aborted) {
        setMessages((prev) =>
          prev.map((m, i) => (i === prev.length - 1 && m.role === 'assistant' ? { ...m, streaming: false } : m)),
        );
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError' && !ctrl.signal.aborted && mountedRef.current) {
        const msg = errorMessage(e, '小启暂时开小差了，请稍后再试');
        setErrMsg(msg);
        setMessages((prev) => prev.filter((m, i) => !(i === prev.length - 1 && m.role === 'assistant' && !m.text)));
      }
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
      if (mountedRef.current) setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/35" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="举手问小启"
        className="flex h-full w-full max-w-[420px] flex-col border-l border-line bg-card shadow-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 bg-gradient-to-r from-violet to-primary px-5 py-3.5 text-card">
          <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-pill bg-card/25 text-xs">✋</span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-bold">举手问小启</div>
            <div className="truncate text-[11px] opacity-85">引导式追问 · 紧扣当前讲解画面</div>
          </div>
          <Button
            className="min-h-touch !border-0 !bg-card/20 !px-3 !text-xs !text-card hover:!bg-card/30"
            onClick={onClose}
          >
            收起
          </Button>
        </div>

        <div className="border-b border-line bg-violet-soft/60 px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-violet">
            <span>当前定位：第 {context.slideSeq} 页 · 第 {context.beatSeq} 拍</span>
            <span className="text-ink-2">· {context.slideTitle}</span>
          </div>
          {context.narration && (
            <div className="mt-1 line-clamp-2 text-xs leading-5 text-ink-2">
              <TexText src={context.narration} />
            </div>
          )}
        </div>

        <div ref={bodyRef} className="flex flex-1 flex-col gap-2.5 overflow-auto p-4" data-testid="ai-handup-body">
          {messages.length === 0 && (
            <div className="self-start rounded-[12px] rounded-bl-[4px] bg-violet-soft px-3.5 py-2.5 text-[13px] leading-6 text-ink">
              我已经看到你在看「第 {context.slideSeq} 页 · 第 {context.beatSeq} 拍」啦！卡在哪一步了？点下方快捷提问或直接打字告诉我吧~
            </div>
          )}
          {messages.map((m, i) => (
            <div
              key={i}
              data-role={m.role}
              className={`max-w-[90%] rounded-[12px] px-3.5 py-2.5 text-[13px] leading-6 ${
                m.role === 'user'
                  ? 'self-end rounded-br-[4px] bg-primary text-card'
                  : 'self-start rounded-bl-[4px] bg-violet-soft text-ink'
              }`}
            >
              <TexText src={m.text} />
              {m.streaming && (
                <span aria-hidden className="ml-0.5 inline-block w-[7px] animate-pulse border-b-2 border-violet">&nbsp;</span>
              )}
            </div>
          ))}
          {errMsg && (
            <div role="alert" className="rounded-md bg-red-soft px-3 py-2 text-xs text-red">
              {errMsg}
            </div>
          )}
        </div>

        <div className="border-t border-line bg-bg/50 px-4 py-3">
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {QUICK_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                disabled={sending}
                onClick={() => ask(c)}
                className="min-h-touch rounded-pill border border-line bg-card px-3 text-xs font-medium text-ink-2 transition-all hover:border-violet hover:text-violet disabled:opacity-50"
              >
                {c}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={input}
              placeholder={`针对第 ${context.slideSeq} 页第 ${context.beatSeq} 拍提问…`}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void ask(input); }}
              className="min-h-touch min-w-0 flex-1 rounded-[10px] border-[1.5px] border-line bg-card px-3 text-[13px] outline-none transition-all focus:border-violet"
            />
            <Button
              variant="primary"
              className="min-h-touch shrink-0 !border-violet !bg-violet"
              disabled={!input.trim() || sending}
              loading={sending}
              onClick={() => void ask(input)}
            >
              发送
            </Button>
          </div>
        </div>
      </aside>
    </div>
  );
}
