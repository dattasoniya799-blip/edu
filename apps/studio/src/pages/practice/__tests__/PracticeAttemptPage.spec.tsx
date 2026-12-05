// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, type AssignmentDto, type AttemptDto } from '@jingyun/contracts';
import { ToastProvider } from '@jingyun/ui';
import { api } from '../../../api';
import { PracticeAttemptPage } from '../PracticeAttemptPage';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const SAMPLE_ASSIGNMENT: AssignmentDto = {
  id: 801,
  paperId: 801,
  paperName: '错题单题重练 · 图象平移符号',
  lessonId: null,
  kind: 'wrong_redo',
  target: { studentIds: [4] },
  publishAt: '2026-12-01T10:00:00.000Z',
  dueAt: null,
  scoreCounted: false,
  questionCount: 1,
  totalScore: 5,
  myAttempt: { attemptId: 9001, status: 'graded', score: 5 },
};

const IN_PROGRESS_ATTEMPT: AttemptDto = {
  id: 9001,
  assignmentId: 801,
  status: 'in_progress',
  attemptNo: 1,
  startedAt: '2026-12-01T10:01:00.000Z',
  submittedAt: null,
  score: null,
  objectiveScore: null,
  subjectiveScore: null,
  answers: [{ questionId: 13, response: null, isCorrect: null, score: null, flagged: false }],
  questions: [
    {
      seq: 1,
      questionId: 13,
      score: 5,
      type: 'single',
      stemLatex: '将直线 $y = 2x - 1$ 向下平移 $2$ 个单位后解析式为（  ）',
      figures: [],
      options: [
        { label: 'A', contentLatex: '$y = 2x + 1$' },
        { label: 'B', contentLatex: '$y = 2x - 3$' },
      ],
      correctAnswer: null,
      analysisLatex: null,
    },
  ],
};

const GRADED_ATTEMPT: AttemptDto = {
  ...IN_PROGRESS_ATTEMPT,
  status: 'graded',
  submittedAt: '2026-12-01T10:02:00.000Z',
  score: 5,
  objectiveScore: 5,
  subjectiveScore: 0,
  answers: [{ questionId: 13, response: { choice: 'B' }, isCorrect: true, score: 5, flagged: false }],
  questions: [
    {
      ...IN_PROGRESS_ATTEMPT.questions[0],
      correctAnswer: { choice: 'B' },
      analysisBriefLatex: '口诀上加下减，选 B。',
      analysisLatex: '向下平移 2 个单位得 y = 2x - 3，故选 B。',
    },
  ],
};

describe('PracticeAttemptPage', () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    host.remove();
    vi.restoreAllMocks();
  });

  it('starts attempt, saves answer with instant feedback, submits, and shows graded analysis view', async () => {
    vi.spyOn(api, 'get').mockImplementation((async (path: string) => {
      if (path === '/student/assignments') return { code: 0, message: 'ok', data: [SAMPLE_ASSIGNMENT] };
      if (path === '/student/attempts/{id}') return { code: 0, message: 'ok', data: GRADED_ATTEMPT };
      throw new Error(`Unexpected GET ${path}`);
    }) as never);

    vi.spyOn(api, 'post').mockImplementation((async (path: string) => {
      if (path === '/student/attempts') return { code: 0, message: 'ok', data: IN_PROGRESS_ATTEMPT };
      if (path === '/student/attempts/{id}/submit') return { code: 0, message: 'ok', data: GRADED_ATTEMPT };
      throw new Error(`Unexpected POST ${path}`);
    }) as never);

    const putSpy = vi.spyOn(api, 'put').mockResolvedValue({
      code: 0,
      message: 'ok',
      data: { judged: true, isCorrect: true, correctAnswer: null, analysisLatex: null },
    } as never);

    await act(async () => {
      root.render(
        <ToastProvider>
          <MemoryRouter initialEntries={['/practice/801']}>
            <Routes>
              <Route path="/practice/:assignmentId" element={<PracticeAttemptPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>,
      );
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(host.textContent).toContain('错题单题重练');
    expect(host.textContent).toContain('第 1 题');

    // 选择选项 B 并点击确认本题
    const buttons = [...host.querySelectorAll('button')];
    const optB = buttons.find((b) => b.textContent?.includes('B') && b.getAttribute('aria-pressed') != null);
    expect(optB).toBeDefined();
    await act(async () => {
      optB!.click();
    });

    const saveBtn = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('确认本题答案'));
    expect(saveBtn).toBeDefined();
    await act(async () => {
      saveBtn!.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(putSpy).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('回答正确');

    // 点击交卷
    const submitBtn = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('交卷并查看解析'));
    expect(submitBtn).toBeDefined();
    await act(async () => {
      submitBtn!.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(host.textContent).toContain('练习已完成并自动出分');
    expect(host.textContent).toContain('🎬 看双模讲题');
    expect(host.textContent).toContain('✨ 问小启');
    expect(host.textContent).toContain('返回错题本');
    expect(host.textContent).toContain('前往诊断与记忆');
  });

  it('falls back cleanly on 409 conflict by resolving myAttempt.attemptId from GET /student/assignments', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(
      new ApiError(4502, '该作业已完成,不可重复作答', undefined, 409),
    );
    const getSpy = vi.spyOn(api, 'get').mockImplementation((async (path: string) => {
      if (path === '/student/assignments') return { code: 0, message: 'ok', data: [SAMPLE_ASSIGNMENT] };
      if (path === '/student/attempts/{id}') return { code: 0, message: 'ok', data: GRADED_ATTEMPT };
      throw new Error(`Unexpected GET ${path}`);
    }) as never);

    await act(async () => {
      root.render(
        <ToastProvider>
          <MemoryRouter initialEntries={['/practice/801']}>
            <Routes>
              <Route path="/practice/:assignmentId" element={<PracticeAttemptPage />} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>,
      );
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(getSpy).toHaveBeenCalledWith('/student/attempts/{id}', { params: { id: 9001 } });
    expect(host.textContent).toContain('练习已完成并自动出分');
  });
});
