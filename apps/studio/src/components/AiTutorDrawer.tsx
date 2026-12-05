/**
 * 智学工坊「小启 AI 伴学」全局流式抽屉
 * 支持自由提问、带知识点上下文提问、以及双模微课指定节拍举手追问。
 */
import { useEffect, useRef, useState } from 'react';
import { Button, TexText } from '@jingyun/ui';
import { errorMessage, streamAiQa } from '../api';

export interface AiTutorContext {
  kpNodeId?: number;
  questionId?: number | null;
  slideSeq?: number;
  beatSeq?: number;
  title: string;
  subtitle?: string;
  quotedSelection?: string;
  initialPrompt?: string;
}

export interface AiTutorDrawerProps {
  open: boolean;
  context: AiTutorContext | null;
  onClose: () => void;
}

interface DrawerMsg {
  role: 'user' | 'assistant';
  text: string;
  streaming?: boolean;
}

const DEFAULT_CHIPS = ['用生活例子直观讲一遍', '核心公式和易错点是什么？', '出一道巩固练习考考我'];
const FORMULA_RE = /\$\$|\$|公式|推导|变形|证明|配方法|代入|方程|等式|计算|判别式|定律|关系式|守恒/;
const QUESTION_TITLE_RE = /错题|典例|题目|自测|复盘/;

/**
 * 纯函数：根据当前学习上下文与小启最新回复，返回 3 条适合学生一键点击的「cue_user」快捷引导回复。
 */
export function buildFollowUpChips(context: AiTutorContext, lastReplyText: string): string[] {
  const reply = lastReplyText.trim();
  const combined = `${context.title} ${context.quotedSelection ?? ''} ${reply}`;
  const isQuestionContext = context.questionId != null || QUESTION_TITLE_RE.test(context.title);
  const hasFormulaOrDerivation = FORMULA_RE.test(combined);

  if (isQuestionContext) {
    if (hasFormulaOrDerivation) {
      return [
        '我试着按公式代入算一步',
        '这一步为什么成立？再拆细一点',
        '给我出一道同类变式小测',
      ];
    }
    return [
      '我先说说我的第一步思路',
      '这一步为什么成立？再拆细一点',
      '给我出一道同类变式小测',
    ];
  }

  if (hasFormulaOrDerivation) {
    return [
      '我试着按公式代入算一步',
      '这一步为什么成立？再拆细一点',
      '换个生活例子讲讲',
    ];
  }

  if (context.quotedSelection?.trim()) {
    return [
      '这一步为什么成立？再拆细一点',
      '换个生活例子讲讲',
      '给我出一道同类变式小测',
    ];
  }

  return [
    '换个生活例子讲讲',
    '核心易错点有哪些？再提醒我一下',
    '给我出一道同类变式小测',
  ];
}

export function AiTutorDrawer({ open, context, onClose }: AiTutorDrawerProps) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<DrawerMsg[]>([]);
  const [sending, setSending] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const sendingRef = useRef(false);
  const lastInitialPromptRef = useRef<string | undefined>(undefined);

  const contextKey = context
    ? `${context.kpNodeId ?? ''}|${context.questionId ?? ''}|${context.title ?? ''}`
    : '';
  const prevContextKeyRef = useRef<string>(contextKey);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
      sendingRef.current = false;
      lastInitialPromptRef.current = undefined;
    };
  }, []);

  // 切换知识点/题目上下文时清空旧会话，防止跨题串话
  useEffect(() => {
    if (!contextKey) return;
    if (prevContextKeyRef.current && prevContextKeyRef.current !== contextKey) {
      abortRef.current?.abort();
      abortRef.current = null;
      sendingRef.current = false;
      setSending(false);
      setMessages([]);
      setErrMsg(null);
      setInput('');
      lastInitialPromptRef.current = undefined;
    }
    prevContextKeyRef.current = contextKey;
  }, [contextKey]);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      sendingRef.current = false;
      setSending(false);
      lastInitialPromptRef.current = undefined;
      setMessages((prev) =>
        prev
          .filter((m) => !(m.role === 'assistant' && m.streaming && !m.text))
          .map((m) => (m.streaming ? { ...m, streaming: false } : m)),
      );
      return;
    }
    setErrMsg(null);
  }, [open]);

  useEffect(() => {
    bodyRef.current?.scrollTo?.({ top: bodyRef.current.scrollHeight });
  }, [messages]);

  const ask = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sendingRef.current || !context) return;
    setInput('');
    setErrMsg(null);
    sendingRef.current = true;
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
        setErrMsg(errorMessage(e, '小启暂时开小差了，请稍后再试'));
        setMessages((prev) => prev.filter((m, i) => !(i === prev.length - 1 && m.role === 'assistant' && !m.text)));
      }
    } finally {
      if (abortRef.current === ctrl) {
        abortRef.current = null;
        sendingRef.current = false;
        if (mountedRef.current) setSending(false);
      }
    }
  };

  useEffect(() => {
    const prompt = context?.initialPrompt?.trim();
    if (open && prompt && prompt !== lastInitialPromptRef.current) {
      lastInitialPromptRef.current = prompt;
      void ask(prompt);
    }
    if (!open) {
      lastInitialPromptRef.current = undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contextKey, context?.initialPrompt]);

  if (!open || !context) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/35" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="小启 AI 伴学"
        className="flex h-full w-full max-w-[440px] flex-col border-l border-line bg-card shadow-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 bg-gradient-to-r from-violet to-primary px-5 py-3.5 text-card">
          <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-pill bg-card/25 text-xs">✨</span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-bold">小启 · AI 伴学助手</div>
            <div className="truncate text-[11px] opacity-85">引导式讲解 · 结合知识图谱上下文</div>
          </div>
          {messages.length > 0 && (
            <Button
              className="min-h-touch !border-0 !bg-card/15 !px-2.5 !text-xs !text-card hover:!bg-card/25"
              onClick={() => setMessages([])}
            >
              清空
            </Button>
          )}
          <Button
            className="min-h-touch !border-0 !bg-card/20 !px-3 !text-xs !text-card hover:!bg-card/30"
            onClick={onClose}
          >
            收起
          </Button>
        </div>

        <div className="border-b border-line bg-violet-soft/60 px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-violet">
            <span>当前主题：{context.title}</span>
            {context.slideSeq != null && context.beatSeq != null && (
              <span className="text-ink-2">· 第 {context.slideSeq} 页第 {context.beatSeq} 拍</span>
            )}
          </div>
          {context.subtitle && (
            <div className="mt-1 line-clamp-2 text-xs leading-5 text-ink-2">
              <TexText src={context.subtitle} />
            </div>
          )}
          {context.quotedSelection?.trim() && (
            <div
              data-testid="ai-tutor-quoted-selection"
              className="mt-2 rounded-md border border-violet/30 bg-card/90 px-3 py-1.5 text-xs leading-5 text-ink"
            >
              <span className="font-semibold text-violet">选中片段：</span>
              <span className="line-clamp-2 break-words">「{context.quotedSelection.trim()}」</span>
            </div>
          )}
        </div>

        <div ref={bodyRef} className="flex flex-1 flex-col gap-2.5 overflow-auto p-4" data-testid="ai-tutor-body">
          {messages.length === 0 && (
            <div className="self-start rounded-[12px] rounded-bl-[4px] bg-violet-soft px-3.5 py-2.5 text-[13px] leading-6 text-ink">
              你好！我已加载「{context.title}」的学习上下文。哪里卡住了，直接点下方快捷提问或输入你的疑问吧~
            </div>
          )}
          {messages.map((m, i) => {
            const showFollowUps =
              m.role === 'assistant'
              && i === messages.length - 1
              && !m.streaming
              && !sending
              && m.text.trim().length > 0;
            const followUpChips = showFollowUps ? buildFollowUpChips(context, m.text) : [];
            return (
              <div
                key={i}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  data-role={m.role}
                  className={`max-w-[90%] rounded-[12px] px-3.5 py-2.5 text-[13px] leading-6 ${
                    m.role === 'user'
                      ? 'rounded-br-[4px] bg-primary text-card'
                      : 'rounded-bl-[4px] bg-violet-soft text-ink'
                  }`}
                >
                  <TexText src={m.text} />
                  {m.streaming && (
                    <span aria-hidden className="ml-0.5 inline-block w-[7px] animate-pulse border-b-2 border-violet">&nbsp;</span>
                  )}
                </div>
                {followUpChips.length > 0 && (
                  <div
                    data-testid="ai-tutor-followup-chips"
                    className="mt-2 flex max-w-[95%] flex-wrap gap-1.5"
                  >
                    {followUpChips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={sending}
                        onClick={() => void ask(chip)}
                        className="min-h-[36px] rounded-pill border border-violet/35 bg-card px-3 py-1 text-left text-xs font-semibold text-violet transition-all hover:border-violet hover:bg-violet hover:text-card disabled:opacity-50"
                      >
                        ↪ {chip}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {errMsg && (
            <div role="alert" className="rounded-md bg-red-soft px-3 py-2 text-xs text-red">
              {errMsg}
            </div>
          )}
        </div>

        <div className="border-t border-line bg-bg/50 px-4 py-3">
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {DEFAULT_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                disabled={sending}
                onClick={() => void ask(c)}
                className="min-h-touch rounded-pill border border-line bg-card px-3 text-xs font-medium text-ink-2 transition-all hover:border-violet hover:text-violet disabled:opacity-50"
              >
                {c}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={input}
              placeholder="输入你想追问的概念、公式或解题思路…"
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
