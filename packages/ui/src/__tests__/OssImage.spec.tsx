// @vitest-environment jsdom
/**
 * OssImage(REV-front #1)三分支(SSR 可观测,不依赖 effect) + onError 过期自动重签单次重试:
 * - 同步 resolveSrc 返回直链 → 立即出 <img>(SSR 友好)
 * - 同步返回 null → 占位框(⛶ + alt)
 * - 返回 Promise → loading 占位(脉冲框,data-figure-loading),先不出 <img>
 * - <img> 触发 onError → 驱逐缓存重签一次;若二次仍失败则降级占位框
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { clearViewUrlCache, resolveOssUrlAsync } from '../oss';
import { OssImage } from '../OssImage';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('OssImage · 渲染分支', () => {
  afterEach(() => {
    clearViewUrlCache();
    vi.unstubAllEnvs();
  });

  it('同步直链 → 出 <img>', () => {
    const html = renderToStaticMarkup(
      <OssImage ossKey="x" alt="图 1" resolveSrc={() => 'https://cdn/x.png'} />,
    );
    expect(html).toContain('<img');
    expect(html).toContain('https://cdn/x.png');
  });

  it('同步 null → 占位框(⛶ + alt,title=ossKey)', () => {
    const html = renderToStaticMarkup(
      <OssImage ossKey="k/none.png" alt="图 2" resolveSrc={() => null} />,
    );
    expect(html).not.toContain('<img');
    expect(html).toContain('⛶');
    expect(html).toContain('图 2');
    expect(html).toContain('k/none.png');
  });

  it('异步(Promise) → 先 loading 占位,不出 <img>', () => {
    const html = renderToStaticMarkup(
      <OssImage ossKey="k/async.png" alt="图 3" resolveSrc={() => Promise.resolve('https://cdn/late.png')} />,
    );
    expect(html).toContain('data-figure-loading');
    expect(html).not.toContain('<img');
  });

  it('签名 URL 过期触发 onError 时驱逐缓存并自动重签一次,二次失败则降级占位框', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false');
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce('https://signed/fig.png?sig=expired')
      .mockResolvedValueOnce('https://signed/fig.png?sig=refreshed');
    const resolveSrc = (k: string) => resolveOssUrlAsync(k, fetcher);

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    try {
      await act(async () => {
        root.render(<OssImage ossKey="question_figure/1/fig.png" alt="电路图" resolveSrc={resolveSrc} />);
      });
      const img1 = host.querySelector('img');
      expect(img1?.getAttribute('src')).toBe('https://signed/fig.png?sig=expired');
      expect(fetcher).toHaveBeenCalledTimes(1);

      // 第一次加载失败 → 驱逐 ossKey 缓存并自动重签换新 URL
      await act(async () => {
        img1!.dispatchEvent(new Event('error'));
      });
      const img2 = host.querySelector('img');
      expect(img2?.getAttribute('src')).toBe('https://signed/fig.png?sig=refreshed');
      expect(fetcher).toHaveBeenCalledTimes(2);

      // 若重签后仍加载失败 → 不再死循环重试,安全降级占位框
      await act(async () => {
        img2!.dispatchEvent(new Event('error'));
      });
      expect(host.querySelector('img')).toBeNull();
      expect(host.textContent).toContain('⛶');
      expect(host.textContent).toContain('电路图');
      expect(fetcher).toHaveBeenCalledTimes(2);
    } finally {
      act(() => {
        root.unmount();
      });
      host.remove();
    }
  });
});
