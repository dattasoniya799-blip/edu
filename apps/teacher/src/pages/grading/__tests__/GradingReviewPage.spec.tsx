// @vitest-environment jsdom
/**
 * 批改复核页 · 教师错因定性(errorCause)单测:
 * 1. 展示「错因定性(可选)」四分类胶囊(审题失误 / 概念不清 / 计算粗心 / 方法卡壳);
 * 2. 回显已有 errorCause;
 * 3. 选择错因并提交复核时将 errorCause 一并传给 PUT /grading/answers/{id}/review。
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setupServer } from 'msw/node';
import { ToastProvider } from '@jingyun/ui';
import { handlers } from '../../../mocks/handlers';
import * as D from '../../../mocks/data';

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

import { GradingReviewPage } from '../GradingReviewPage';

const server = setupServer(...handlers);
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

let root: Root | null = null;
beforeEach(() => {
  for (const g of D.gradingAnswers) {
    g.finalScore = null;
    g.comment = null;
    g.errorCause = null;
  }
  D.gradingState.finalized = false;
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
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
        <MemoryRouter initialEntries={['/grading/1']}>
          <Routes>
            <Route path="/grading/:assignmentId" element={<GradingReviewPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
  });
  await settle();
  return host;
}

describe('GradingReviewPage · 教师定错因(errorCause)', () => {
  it('展示四分类胶囊、回显已有 errorCause 并随复核提交', async () => {
    // 预置 41 号作答已有 errorCause='concept' 供回显验证
    D.gradingAnswers[0].errorCause = 'concept';
    const host = await mountPage();

    const group = host.querySelector('[role="group"][aria-label="错因定性"]')!;
    expect(group).toBeTruthy();
    const pills = [...group.querySelectorAll('button')];
    expect(pills.map((p) => p.textContent)).toEqual(['审题失误', '概念不清', '计算粗心', '方法卡壳']);

    // 回显「概念不清」为选中态
    const conceptBtn = pills.find((p) => p.textContent === '概念不清')!;
    expect(conceptBtn.getAttribute('aria-pressed')).toBe('true');

    // 改选「计算粗心」并填分提交
    const calcBtn = pills.find((p) => p.textContent === '计算粗心')!;
    await act(async () => { calcBtn.click(); });
    expect(calcBtn.getAttribute('aria-pressed')).toBe('true');
    expect(conceptBtn.getAttribute('aria-pressed')).toBe('false');

    const scoreInput = host.querySelector<HTMLInputElement>('input[aria-label="最终得分"]')!;
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      nativeSetter.call(scoreInput, '7');
      scoreInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle();

    const submitBtn = [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').includes('确认,下一份'))!;
    await act(async () => { submitBtn.click(); });
    await settle();

    // 41 号已提交,errorCause 被锁定为 'calculation'
    expect(D.gradingAnswers[0].finalScore).toBe(7);
    expect(D.gradingAnswers[0].errorCause).toBe('calculation');
  });
});
