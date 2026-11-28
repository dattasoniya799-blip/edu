// @vitest-environment jsdom
/**
 * 知识点内容库(《53知识清单》统一主干升级)页面级单测:
 * 1. 默认优先选中 math_junior_kb53_v2(下拉展示「《53知识清单》统一主干」),保留旧版图谱可切换;
 * 2. 选中带 meta 的节点 → 渲染 stars/freq、直观导读、图示精要、一句话自测(含展开答案)、易错与拓展侧栏;
 * 3. 调用 GET /kp/edges(includeCrossSubject=true)→ 展示前置先修、后续支撑(含跨科徽章)、关联方法;
 *    同图谱胶囊点击可直接跳转选中对应节点。
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { ToastProvider } from '@jingyun/ui';
import { handlers } from '../../../mocks/handlers';

vi.mock('../../../api', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../../api')>();
  const { createClient } = await import('@jingyun/contracts');
  return {
    ...orig,
    api: createClient({
      baseUrl: 'http://localhost/api/v1',
      getToken: () => 'mock-token-teacher',
      fetchImpl: (...args: Parameters<typeof fetch>) => globalThis.fetch(...args),
    }),
  };
});

import { KnowledgePage } from '../KnowledgePage';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  server.resetHandlers();
});

async function settle(): Promise<void> {
  await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });
}

async function mountPage(): Promise<HTMLElement> {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <ToastProvider>
        <MemoryRouter>
          <KnowledgePage />
        </MemoryRouter>
      </ToastProvider>,
    );
  });
  await settle();
  return host;
}

const buttonByText = (host: ParentNode, text: string): HTMLButtonElement => {
  const el = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes(text));
  if (!el) throw new Error(`按钮未找到:${text}`);
  return el;
};

describe('KnowledgePage · 《53》统一图谱 meta 与先修关系展示', () => {
  it('默认优先选中 kb53 图谱(标识「《53知识清单》统一主干」),且可切换到旧版图谱', async () => {
    const host = await mountPage();
    const graphSel = host.querySelector<HTMLSelectElement>('select[aria-label="知识图谱版本"]')!;
    expect(graphSel).toBeTruthy();
    expect(graphSel.selectedOptions[0]?.textContent).toContain('《53知识清单》统一主干');
    expect(host.textContent).toContain('一次函数及其图象与性质');

    // 切换到旧版图谱(id=1 pep-math-junior)
    const legacyOpt = [...graphSel.options].find((o) => o.textContent?.includes('pep-math-junior'))!;
    expect(legacyOpt).toBeTruthy();
    await act(async () => {
      graphSel.value = legacyOpt.value;
      graphSel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await settle();
    expect(host.textContent).toContain('一次函数的概念');
  });

  it('展示 stars / freq / 直观导读 / 图示精要 / 一句话自测(可展开答案) / 侧栏与先修关系跳转', async () => {
    const host = await mountPage();
    // 选中 node 402「一次函数及其图象与性质」
    await act(async () => {
      buttonByText(host, '一次函数及其图象与性质').click();
    });
    await settle();

    expect(host.textContent).toContain('★★★★★');
    expect(host.textContent).toContain('高频必考');
    expect(host.textContent).toContain('直观导读');
    expect(host.textContent).toContain('图示精要');
    expect(host.textContent).toContain('一句话自测');
    expect(host.textContent).toContain('易错与拓展侧栏');
    expect(host.textContent).toContain('忽略 k≠0 条件');

    // 展开自测答案
    expect(host.textContent).not.toContain('参考答案:');
    await act(async () => {
      buttonByText(host, '查看答案').click();
    });
    await settle();
    expect(host.textContent).toContain('参考答案:');

    // 先修与跨科关系
    expect(host.textContent).toContain('知识脉络与先修关系');
    expect(host.textContent).toContain('前置先修');
    expect(host.textContent).toContain('后续支撑');
    expect(host.textContent).toContain('跨科·物理');
    expect(host.textContent).toContain('关联方法/题型');
    expect(host.textContent).toContain('待定系数法求一次函数解析式');

    // 点击同图谱前置节点胶囊 → 直接跳转选中「平面直角坐标系与点的坐标」
    await act(async () => {
      const pill = [...host.querySelectorAll('button')].find(
        (b) => (b.textContent ?? '').trim() === '平面直角坐标系与点的坐标' && b.title.includes('坐标'),
      );
      if (!pill) throw new Error('前置节点跳转胶囊未找到');
      pill.click();
    });
    await settle();
    expect(host.textContent).toContain('把平面上的位置转化成一对有序实数');
  });

  it('C-4：/kp/edges 加载失败时展示可重试提示而非静默吞错，重试后恢复脉络卡片', async () => {
    let failOnce = true;
    server.use(
      http.get('*/api/v1/kp/edges', () => {
        if (failOnce) {
          failOnce = false;
          return HttpResponse.json({ code: 5000, message: '网络异常' }, { status: 500 });
        }
        return HttpResponse.json({
          code: 0,
          message: 'ok',
          data: [
            {
              id: 1,
              graphId: 4,
              fromNodeId: 401,
              fromCode: 'MATH-KB-11-01-K01',
              fromName: '平面直角坐标系与点的坐标',
              fromSubject: '数学',
              toNodeId: 402,
              toCode: 'MATH-KB-12-02-K01',
              toName: '一次函数及其图象与性质',
              toSubject: '数学',
              relation: 'prerequisite',
              confidence: 0.95,
              rationale: '描点画图前置',
              crossSubject: false,
            },
          ],
        });
      }),
    );

    const host = await mountPage();
    expect(host.querySelector('[data-testid="kp-edges-error"]')?.textContent).toContain(
      '知识脉络与先修关系加载失败',
    );

    await act(async () => {
      buttonByText(host, '重试加载脉络').click();
    });
    await settle();

    expect(host.querySelector('[data-testid="kp-edges-error"]')).toBeNull();
    expect(host.textContent).toContain('后续支撑');
  });
});
