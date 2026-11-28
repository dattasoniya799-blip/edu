/**
 * 单张题目插图渲染(REV-front #1):把 ossKey 经 resolveSrc 解析为可加载 URL 后出 <img>。
 *
 * resolveSrc 可同步(已是直链 / mock 占位)也可异步(真实模式两跳换签名直链):
 * - 同步返回 string → 直接出图(SSR 友好,renderToStaticMarkup 即可见,占位测试不破);
 * - 返回 Promise → 先 loading 占位(脉冲框),解析完成再换 <img>,失败/为 null → 占位框。
 * 解析按 resolveSrc 自身的缓存语义复用(见 oss.ts resolveOssUrlAsync 的 ossKey 缓存)。
 */
import { useEffect, useRef, useState } from 'react';
import { defaultResolveSrc } from './QuestionFigure';
import { evictViewUrlCacheKey, type FigureSrcResolver } from './oss';

function isThenable(v: unknown): v is Promise<string | null> {
  return !!v && typeof (v as { then?: unknown }).then === 'function';
}

export interface OssImageProps {
  ossKey: string;
  alt: string;
  /** ossKey → 可加载 URL;默认仅识别 http/data/blob(同步) */
  resolveSrc?: FigureSrcResolver;
  /** <img> 的 className(尺寸/边框) */
  className?: string;
  /** loading / 占位框的 className(尺寸);省略时按 compact 取默认 */
  boxClassName?: string;
  /** 紧凑模式:更小的默认占位框 */
  compact?: boolean;
}

interface InitialEvalRecord {
  ossKey: string;
  resolveSrc: FigureSrcResolver;
  result: string | null | Promise<string | null>;
}

export function OssImage({ ossKey, alt, resolveSrc = defaultResolveSrc, className, boxClassName, compact }: OssImageProps) {
  // 仅在首次挂载惰性求值一次:同步结果立即出图(兼容 SSR renderToStaticMarkup),异步则交由 useEffect 消费同一 Promise
  const initialEvalRef = useRef<InitialEvalRecord | null>(null);
  const [state, setState] = useState<{ src: string | null; loading: boolean }>(() => {
    const res = resolveSrc(ossKey);
    if (isThenable(res)) {
      res.catch(() => undefined);
    }
    initialEvalRef.current = { ossKey, resolveSrc, result: res };
    return isThenable(res) ? { src: null, loading: true } : { src: res, loading: false };
  });

  const [retryCount, setRetryCount] = useState(0);
  const failedSrcRef = useRef<string | null>(null);
  const prevTargetRef = useRef<{ ossKey: string; resolveSrc: FigureSrcResolver }>({
    ossKey,
    resolveSrc,
  });

  useEffect(() => {
    let alive = true;
    const targetChanged =
      prevTargetRef.current.ossKey !== ossKey || prevTargetRef.current.resolveSrc !== resolveSrc;
    if (targetChanged) {
      prevTargetRef.current = { ossKey, resolveSrc };
      failedSrcRef.current = null;
      if (retryCount !== 0) {
        setRetryCount(0);
        return () => {
          alive = false;
        };
      }
    }

    const pendingInit = initialEvalRef.current;
    initialEvalRef.current = null;

    const r =
      pendingInit &&
      pendingInit.ossKey === ossKey &&
      pendingInit.resolveSrc === resolveSrc &&
      retryCount === 0
        ? pendingInit.result
        : resolveSrc(ossKey);

    if (isThenable(r)) {
      setState((prev) => (prev.loading && prev.src === null ? prev : { src: null, loading: true }));
      r.then((u) => {
        if (!alive) return;
        if (!u || (retryCount > 0 && u === failedSrcRef.current)) {
          setState({ src: null, loading: false });
        } else {
          setState({ src: u, loading: false });
        }
      }).catch(() => {
        if (alive) setState({ src: null, loading: false });
      });
    } else if (!r || (retryCount > 0 && r === failedSrcRef.current)) {
      setState((prev) => (!prev.loading && prev.src === null ? prev : { src: null, loading: false }));
    } else {
      setState((prev) => (!prev.loading && prev.src === r ? prev : { src: r, loading: false }));
    }

    return () => {
      alive = false;
    };
  }, [ossKey, resolveSrc, retryCount]);

  const handleImgError = () => {
    if (retryCount === 0 && ossKey) {
      failedSrcRef.current = state.src;
      evictViewUrlCacheKey(ossKey);
      setRetryCount(1);
      return;
    }
    setState({ src: null, loading: false });
  };

  const box = boxClassName ?? (compact ? 'h-12 w-16' : 'h-[120px] w-[160px]');

  if (state.loading) {
    return (
      <span
        className={`inline-flex animate-pulse items-center justify-center rounded-md border border-line bg-bg text-ink-3 ${box}`}
        aria-label="插图加载中"
        data-figure-loading
      >
        <span aria-hidden>…</span>
      </span>
    );
  }
  if (!state.src) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-[7px] bg-primary-soft px-2 py-1 text-primary ${compact ? 'text-[11px]' : 'text-xs'}`}
        title={ossKey}
      >
        <span aria-hidden>⛶</span> {alt}
      </span>
    );
  }
  return <img src={state.src} alt={alt} className={className} onError={handleImgError} />;
}
