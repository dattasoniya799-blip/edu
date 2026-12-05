// @vitest-environment jsdom
/**
 * 实验室页(讲解件展台)· 静态目录,不打后端。
 *   1. 侧栏挂「实验室」路由 /lab;
 *   2. 页上列出三道讲解件,「打开」链到 public/lab/*.html 且新开页;
 *   3. 生产 base=/admin/ 时 href 带前缀;
 *   4. 三份单文件 HTML 已入库(部署随管理端静态资源走)。
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { NAV_ITEMS } from '../Shell';
import { LAB_EXHIBITS, LAB_SERVICES, STUDIO_FEATURED, exhibitHref, studioUrl } from '../lab-exhibits';
import { Lab } from '../Lab';

const here = path.dirname(fileURLToPath(import.meta.url));
const publicLab = path.resolve(here, '../../../public/lab');

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

async function mountPage(): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => { root!.render(<Lab />); });
  return host;
}

describe('侧栏实验室入口', () => {
  it('NAV_ITEMS 含「实验室」且落到 /lab', () => {
    const item = NAV_ITEMS.find((n) => n.label === '实验室');
    expect(item).toBeDefined();
    expect(item?.to).toBe('/lab');
    expect(item?.group).toBe('实 验');
  });
});

describe('exhibitHref', () => {
  it('开发 base=/ 时指向 /lab/<file>', () => {
    expect(exhibitHref('circle-angle.html', '/')).toBe('/lab/circle-angle.html');
  });
  it('生产 base=/admin/ 时带管理端前缀', () => {
    expect(exhibitHref('buoyancy.html', '/admin/')).toBe('/admin/lab/buoyancy.html');
  });
});

describe('实验室页渲染', () => {
  it('列出三道讲解件:标题、学科、打开链', async () => {
    const host = await mountPage();
    const text = host.textContent ?? '';
    expect(text).toContain('实验室');
    expect(LAB_EXHIBITS).toHaveLength(3);
    for (const ex of LAB_EXHIBITS) {
      expect(text).toContain(ex.title);
      expect(text).toContain(ex.subject);
    }
    const links = [...host.querySelectorAll<HTMLAnchorElement>('a[data-exhibit]')];
    expect(links).toHaveLength(3);
    for (const a of links) {
      expect(a.target).toBe('_blank');
      expect(a.rel).toContain('noreferrer');
      const id = a.getAttribute('data-exhibit');
      const ex = LAB_EXHIBITS.find((e) => e.id === id);
      expect(ex).toBeDefined();
      expect(a.getAttribute('href')).toBe(exhibitHref(ex!.file));
      expect(a.textContent).toContain('打开');
    }
  });
});

describe('智学工坊顶部推荐入口', () => {
  it('studioUrl: 开发模式指向 http://localhost:5177，生产模式指向 /studio/，支持环境变量覆盖', () => {
    expect(studioUrl(true, undefined)).toBe('http://localhost:5177');
    expect(studioUrl(false, undefined)).toBe('/studio/');
    expect(studioUrl(false, 'https://studio.example.com/')).toBe('https://studio.example.com/');
  });

  it('开发模式(isDev=true)渲染智学工坊推荐卡并可新页打开 http://localhost:5177', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root!.render(<Lab isDev={true} />); });

    const text = host.textContent ?? '';
    expect(text).toContain('智学工坊（全量个人自学端）');
    expect(text).toContain(STUDIO_FEATURED.summary);
    expect(text).toContain('使用任意学生/个人学习账号（学号+密码）登录体验，不污染班课与管理员配置。');

    const link = host.querySelector<HTMLAnchorElement>('a[data-studio-link]');
    expect(link).not.toBeNull();
    expect(link!.getAttribute('href')).toBe('http://localhost:5177');
    expect(link!.target).toBe('_blank');
    expect(link!.rel).toContain('noreferrer');
  });

  it('生产模式(isDev=false)下智学工坊仍保持可点击并打开 /studio/（绝不拦截为仅本地可用）', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root!.render(<Lab isDev={false} />); });

    const link = host.querySelector<HTMLAnchorElement>('a[data-studio-link]');
    expect(link).not.toBeNull();
    expect(link!.getAttribute('href')).toBe('/studio/');
    expect(link!.target).toBe('_blank');
    expect(link!.rel).toContain('noreferrer');
  });

  it('knowledge-graph 本地服务说明注明为旧版调试工具且互动图谱已整合进智学工坊', () => {
    const kg = LAB_SERVICES.find((s) => s.id === 'knowledge-graph');
    expect(kg?.summary).toContain('旧版');
    expect(kg?.summary).toContain('智学工坊');
  });
});

describe('实验服务卡片 [2026-09-17 task/lab-kg-lecture]', () => {
  it('登记了知识图谱与讲题白板两项,地址有缺省值', () => {
    const ids = LAB_SERVICES.map((s) => s.id);
    expect(ids).toEqual(['knowledge-graph', 'lecture-board']);
    for (const sv of LAB_SERVICES) {
      expect(sv.url).toMatch(/^https?:\/\//);
      expect(sv.howToRun).toContain('labs/');
    }
  });
  it('页上每个服务一张卡:标题、起法、地址、新开页打开链', async () => {
    const host = await mountPage();
    const text = host.textContent ?? '';
    const links = [...host.querySelectorAll<HTMLAnchorElement>('a[data-service]')];
    expect(links).toHaveLength(LAB_SERVICES.length);
    for (const sv of LAB_SERVICES) {
      expect(text).toContain(sv.title);
      expect(text).toContain(sv.howToRun);
      const a = links.find((l) => l.getAttribute('data-service') === sv.id);
      expect(a).toBeDefined();
      expect(a!.getAttribute('href')).toBe(sv.url);
      expect(a!.target).toBe('_blank');
      expect(a!.rel).toContain('noreferrer');
    }
  });

  it('生产模式(isDev=false)下:本机地址服务标记「仅本地开发环境」且不暴露坏死 localhost 链接', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root!.render(<Lab isDev={false} />); });

    expect(host.textContent).toContain('仅本地开发环境');
    expect(host.querySelectorAll('a[data-service]')).toHaveLength(0);
    expect(host.querySelectorAll('[data-service-disabled]')).toHaveLength(LAB_SERVICES.length);
  });
});

describe('讲解件静态文件入库', () => {
  it('public/lab 下三份单文件 HTML 都在', () => {
    expect(LAB_EXHIBITS.length).toBe(3);
    for (const ex of LAB_EXHIBITS) {
      expect(existsSync(path.join(publicLab, ex.file)), ex.file).toBe(true);
    }
  });
});
