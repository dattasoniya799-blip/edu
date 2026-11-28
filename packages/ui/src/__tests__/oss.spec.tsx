/**
 * ossKey 解析(REV-front #1):
 * - resolveOssUrl(同步):已是 URL → 原样;mock → 占位 data URL;真实非直链 → null(交异步)
 * - resolveOssUrlAsync(异步两跳):mock/直链立即出;真实 → 经 fetchViewUrl 换签名直链 + 按 ossKey 缓存;失败 → null
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearViewUrlCache,
  createViewUrlResolver,
  evictViewUrlCacheKey,
  resolveOssUrl,
  resolveOssUrlAsync,
  VIEW_URL_CACHE_TTL_MS,
} from '../oss';

describe('resolveOssUrl(同步)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('已是 http(s) URL → 原样返回', () => {
    expect(resolveOssUrl('https://oss.example.com/a.png')).toBe('https://oss.example.com/a.png');
  });
  it('已是 data/blob URL → 原样返回', () => {
    expect(resolveOssUrl('data:image/png;base64,xxx')).toBe('data:image/png;base64,xxx');
    expect(resolveOssUrl('blob:http://x/y')).toBe('blob:http://x/y');
  });
  it('空 ossKey → null', () => {
    expect(resolveOssUrl('')).toBeNull();
  });
  it('mock 模式下普通 ossKey → 可加载的占位 data URL', () => {
    // mock 判定是 opt-in(仅 VITE_USE_MOCK==='true'),vitest 下两个来源都没有该变量 → 必须显式桩
    vi.stubEnv('VITE_USE_MOCK', 'true');
    const url = resolveOssUrl('k/figs/stem-1.png');
    expect(url).toMatch(/^data:image\/svg\+xml,/);
  });
});

describe('resolveOssUrlAsync(异步)', () => {
  afterEach(() => {
    clearViewUrlCache();
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('直链 → 立即原样 resolve,不调用 fetcher', async () => {
    const fetcher = vi.fn();
    await expect(resolveOssUrlAsync('https://cdn/a.png', fetcher)).resolves.toBe('https://cdn/a.png');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('mock 模式 → 占位 data URL,不调用 fetcher', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'true');
    const fetcher = vi.fn();
    const url = await resolveOssUrlAsync('k/figs/m.png', fetcher);
    expect(url).toMatch(/^data:image\/svg\+xml,/);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('真实模式 → 经 fetcher 换签名直链,且按 ossKey 缓存(只回签一次)', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false');
    const fetcher = vi.fn().mockResolvedValue('https://signed/real-1.png?sig=abc');
    const key = 'k/real-1.png';
    const a = await resolveOssUrlAsync(key, fetcher);
    const b = await resolveOssUrlAsync(key, fetcher);
    expect(a).toBe('https://signed/real-1.png?sig=abc');
    expect(b).toBe('https://signed/real-1.png?sig=abc');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('真实模式 fetcher 失败 → resolve(null),不抛;失败后可重试(不长期缓存)', async () => {
    vi.stubEnv('VITE_USE_MOCK', 'false');
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce('https://signed/real-2.png');
    const key = 'k/real-2.png';
    await expect(resolveOssUrlAsync(key, fetcher)).resolves.toBeNull();
    await expect(resolveOssUrlAsync(key, fetcher)).resolves.toBe('https://signed/real-2.png');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('8 分钟 TTL 过期或主动 evictViewUrlCacheKey 后重新请求新签名直链', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T08:00:00Z'));
    vi.stubEnv('VITE_USE_MOCK', 'false');

    expect(VIEW_URL_CACHE_TTL_MS).toBe(480_000);
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce('https://signed/fig.png?sig=1')
      .mockResolvedValueOnce('https://signed/fig.png?sig=2')
      .mockResolvedValueOnce('https://signed/fig.png?sig=3');

    const resolver = createViewUrlResolver(fetcher);
    const key = 'question_figure/1/fig.png';

    await expect(Promise.resolve(resolver(key))).resolves.toBe('https://signed/fig.png?sig=1');
    vi.advanceTimersByTime(VIEW_URL_CACHE_TTL_MS - 1_000);
    await expect(resolveOssUrlAsync(key, fetcher)).resolves.toBe('https://signed/fig.png?sig=1');
    expect(fetcher).toHaveBeenCalledTimes(1);

    // 超过 8 分钟 TTL 后自动失效重签
    vi.advanceTimersByTime(2_000);
    await expect(resolveOssUrlAsync(key, fetcher)).resolves.toBe('https://signed/fig.png?sig=2');
    expect(fetcher).toHaveBeenCalledTimes(2);

    // 主动驱逐单 key 后立即重签
    evictViewUrlCacheKey(key);
    await expect(resolveOssUrlAsync(key, fetcher)).resolves.toBe('https://signed/fig.png?sig=3');
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});
