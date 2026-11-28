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
import { http, HttpResponse } from 'msw';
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

  it('C-5 / P1-12：只读展示学生自评绝不误交为教师错因，且支持再次点击或清除错因传 null 清空', async () => {
    D.gradingAnswers[0].errorCause = null;
    D.gradingAnswers[0].studentErrorCause = 'reading';
    const host = await mountPage();

    // 只读展示「学生自评：审题失误」，但教师错因胶囊均未选中
    expect(host.querySelector('[data-testid="student-error-cause-badge"]')?.textContent).toContain(
      '学生自评：审题失误',
    );
    const group = host.querySelector('[role="group"][aria-label="错因定性"]')!;
    const pills = [...group.querySelectorAll('button')];
    expect(pills.every((p) => p.getAttribute('aria-pressed') === 'false')).toBe(true);

    // 不选教师错因直接确认打分 → 提交 errorCause: null，绝不把学生自评升级为教师定因
    const scoreInput = host.querySelector<HTMLInputElement>('input[aria-label="最终得分"]')!;
    const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      nativeSetter.call(scoreInput, '7');
      scoreInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const submitBtn = [...host.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes('确认,下一份'),
    )!;
    await act(async () => {
      submitBtn.click();
    });
    await settle();
    expect(D.gradingAnswers[0].errorCause).toBeNull();

    // 预置已标过 errorCause='method'，切回 41 号点击「清除错因」并再次提交 → 显式清空为 null
    D.gradingAnswers[0].errorCause = 'method';
    const stu41Tab = [...host.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes('许诺'),
    )!;
    await act(async () => {
      stu41Tab.click();
    });
    await settle();

    const clearBtn = [...host.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes('清除错因'),
    )!;
    expect(clearBtn).toBeTruthy();
    await act(async () => {
      clearBtn.click();
    });
    const confirmSelfBtn = [...host.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes('确认'),
    )!;
    await act(async () => {
      confirmSelfBtn.click();
    });
    await settle();
    expect(D.gradingAnswers[0].errorCause).toBeNull();
  });

  it('P0-2：公式填空空 rubric 兜底满分(绝不锁死 0–0)，且优先采用本卷自定义题分 pqScore', async () => {
    // 1) 模拟服务端返回 rubric=[] 的极端公式填空作答(且不在卷内题单)→ 兜底 5 分而非 0 分
    server.use(
      http.get('*/api/v1/grading/answers/44', () =>
        HttpResponse.json({
          code: 0,
          message: 'ok',
          data: {
            ...D.gradingAnswers[3],
            questionId: 999,
            rubric: [],
            aiScore: 5,
            aiSteps: [],
          },
        }),
      ),
    );
    const host = await mountPage();

    // 切到郑一鸣(answerId=44,公式填空)
    const blankTab = [...host.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes('郑一鸣'),
    )!;
    await act(async () => {
      blankTab.click();
    });
    await settle();

    const scoreInput = host.querySelector<HTMLInputElement>('input[aria-label="最终得分"]')!;
    expect(scoreInput.max).toBe('5');
    expect(host.textContent).toContain('/ 5');

    // 提交 5 分成功,不被「得分需在 0–0 之间」拦截
    const confirmBtn = [...host.querySelectorAll('button')].find((b) =>
      (b.textContent ?? '').includes('确认'),
    )!;
    await act(async () => {
      confirmBtn.click();
    });
    await settle();
    expect(D.gradingAnswers[3].finalScore).toBe(5);

    // 2) 验证 mock handler 对 rubric=[] 的填空题自动合成单步 rubric(不为 0)
    server.resetHandlers();
    const savedRubric = D.gradingAnswers[3].rubric;
    D.gradingAnswers[3].rubric = [];
    D.gradingAnswers[3].finalScore = null;
    try {
      await act(async () => {
        blankTab.click();
      });
      await settle();
      const res = await fetch('http://localhost/api/v1/grading/answers/44', {
        headers: { Authorization: 'Bearer mock-token-teacher' },
      });
      const json = (await res.json()) as { data: { rubric: { score: number }[] } };
      expect(json.data.rubric.length).toBe(1);
      expect(json.data.rubric[0].score).toBeGreaterThan(0);
    } finally {
      D.gradingAnswers[3].rubric = savedRubric;
    }

    // 3) 自定义卷面题分(pqScore=15 ≠ 题库默认 rubric 之和 10)→ 优先取 pqScore=15
    const origScore = D.papers[1].questions.find((q) => q.questionId === 4)!.score;
    D.papers[1].questions.find((q) => q.questionId === 4)!.score = 15;
    try {
      act(() => root?.unmount());
      document.body.innerHTML = '';
      const host2 = await mountPage();
      await settle();
      const input2 = host2.querySelector<HTMLInputElement>('input[aria-label="最终得分"]')!;
      expect(input2.max).toBe('15');
      expect(host2.textContent).toContain('/ 15');
    } finally {
      D.papers[1].questions.find((q) => q.questionId === 4)!.score = origScore;
    }
  });
});
