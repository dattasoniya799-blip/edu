/**
 * 环节③ 随堂练 + ③b 大题(原型 s-class / s-bigq):
 * 复用 B5 答题组件(QuestionPanel/AnswerCard,不改其行为)+ AI 助教侧栏;
 * 作答走 WS class:answer;大题(解答题)拍照上传 → AI 预批结果卡(AnswerResult.narration 按行渲染)。
 * 题面缺失(契约 B6-1 未落地)→ 降级占位。
 * E1:预批结果卡按 photo_pregrade 门禁显示(当前 off = 对所有人隐藏);拍照上传本身不受影响。
 */
import { useState } from 'react';
import type { AnswerResponse } from '@jingyun/contracts';
import { Button, EmptyState, ProgressBar, Tag, TexText, useToast } from '@jingyun/ui';
import { uploadAnswerPhoto } from '../../api';
import { AnswerCard } from '../homework/AnswerCard';
import { TutorPanel } from './TutorPanel';
import { answeredCount } from '../homework/machine';
import { QuestionPanel } from '../homework/QuestionPanel';
import type { ClassState } from './machine';

export interface PracticeSegmentProps {
  state: ClassState;
  onAnswer(questionId: number, response: AnswerResponse): Promise<void>;
  onGoto(index: number): void;
  onFlag(questionId: number): void;
  onAsk(text: string): void;
  onTouch(questionId?: number | null): void;
  /** 完成随堂练 → 小结 */
  onDone(): void;
  /** E1 photo_pregrade 门禁(页面从 /features/my 注入,缺省关) */
  preGrade?: boolean;
  /** 教师开启课堂环节同步时隐藏手动进入小结按钮 */
  syncSegments?: boolean;
}

/** AI 预批结果卡(原型 .ai-grade):narration 按行渲染,✓ 绿 / ✕ 红 */
export function PreGradeCard({ narration, onDone, syncSegments = false }: { narration: string; onDone(): void; syncSegments?: boolean }) {
  const lines = narration.split('\n').filter(Boolean);
  return (
    <div className="mt-3.5 rounded-md border-[1.5px] border-green bg-green-soft/60 p-4 text-[13px] leading-7">
      {lines.map((line, i) => (
        <div key={i} className={i === 0 ? 'mb-1 font-extrabold text-green' : line.startsWith('✕') ? 'text-red' : line.startsWith('✓') ? 'text-green' : 'text-ink-2'}>
          <TexText src={line} />
        </div>
      ))}
      <div className="mt-2 flex justify-end">
        {syncSegments ? (
          <span className="text-xs font-semibold text-ink-3">等待老师统一推进下一环节</span>
        ) : (
          <Button variant="primary" className="min-h-touch" onClick={onDone}>完成随堂练,进入小结 →</Button>
        )}
      </div>
    </div>
  );
}

export function PracticeSegment({ state, onAnswer, onGoto, onFlag, onAsk, onTouch, onDone, preGrade = false, syncSegments }: PracticeSegmentProps) {
  const { toast } = useToast();
  const [drafts, setDrafts] = useState<Record<number, AnswerResponse | null>>({});
  const [submitting, setSubmitting] = useState(false);
  const isSynced = syncSegments ?? state.session?.mode.syncSegments ?? false;

  const { quiz, questions } = state;
  if (questions.length === 0 || quiz.items.length === 0) {
    return (
      <div className="mx-auto max-w-[860px] rounded-lg border border-line bg-card p-10 shadow-card">
        <EmptyState icon="✎" text="随堂练题面暂不可用" hint={isSynced ? '本节的随堂练题目还没准备好,请等待老师统一推进下一环节' : '本节的随堂练题目还没准备好,可以先听讲解或进入小结'} />
        <div className="mt-4 flex justify-center">
          {isSynced ? (
            <span className="text-xs font-semibold text-ink-3">等待老师统一推进下一环节</span>
          ) : (
            <Button variant="primary" className="min-h-touch" onClick={onDone}>进入小结 →</Button>
          )}
        </div>
      </div>
    );
  }

  const idx = quiz.current;
  const q = questions[idx];
  const item = quiz.items[idx];
  const draft = drafts[q.questionId] ?? null;
  const confirmed = item.response != null;
  const unjudged = q.type === 'solution' || (item.feedback != null && !item.feedback.judged);
  const canSubmitDraft = !confirmed || (unjudged && draft != null);
  const answered = answeredCount(quiz);
  const allDone = answered === quiz.items.length;
  const isBigQ = q.type === 'solution';
  // 一讲多个随堂练环节时取当前环节的时长(M0-4);找不到再退回第一个随堂练环节
  const practiceMin = (state.session?.segments.find((s) => s.seq === state.seg && s.type === 'practice')
    ?? state.session?.segments.find((s) => s.type === 'practice'))?.durationMin;

  const confirm = async () => {
    if (!draft || submitting) return;
    setSubmitting(true);
    try {
      await onAnswer(q.questionId, draft);
      setDrafts((d) => ({ ...d, [q.questionId]: null }));
    } catch (e) {
      toast(e instanceof Error ? e.message : '提交失败,请重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-[1fr_300px] items-start gap-4">
      <div>
        {/* 进度条(原型 quiz-prog) */}
        <div className="mb-3.5 flex items-center gap-3.5 rounded-lg border border-line bg-card px-4 py-3 shadow-card">
          <b className="shrink-0 text-[13.5px] tabular-nums">随堂练 · 第 {idx + 1} / {quiz.items.length} 题</b>
          <ProgressBar className="flex-1" tone="primary" value={(answered / quiz.items.length) * 100} />
          <span className="shrink-0 text-xs text-ink-3">
            已答 {answered} 题{practiceMin != null && ` · 本环节约 ${practiceMin} 分钟`}
          </span>
          {isBigQ && <Tag tone="green" className="shrink-0">压轴大题</Tag>}
        </div>

        <QuestionPanel q={q} item={item} draft={draft} onUploadPhoto={uploadAnswerPhoto} preGrade={preGrade}
          onDraft={(r) => { setDrafts((d) => ({ ...d, [q.questionId]: r })); onTouch(q.questionId); }} />

        {/* 大题:提交后展示 AI 预批结果卡(photo_pregrade 关时整卡不出) */}
        {preGrade && isBigQ && confirmed && state.preGrade[q.questionId] && (
          <PreGradeCard narration={state.preGrade[q.questionId]} onDone={onDone} syncSegments={isSynced} />
        )}

        <div className="mt-3.5 flex items-center gap-2.5">
          <Button className={`min-h-touch ${item.flagged ? '!border-orange !text-orange' : ''}`} onClick={() => onFlag(q.questionId)}>
            ⚑ {item.flagged ? '取消标记' : '标记'}
          </Button>
          <Button className="min-h-touch" disabled={idx === 0} onClick={() => onGoto(idx - 1)}>← 上一题</Button>
          <div className="flex-1" />
          {canSubmitDraft ? (
            <Button variant="primary" className="min-h-touch min-w-[150px]" disabled={!draft || submitting} onClick={confirm}>
              {submitting ? '提交中…' : isBigQ ? '提交作答' : '确认答案'}
            </Button>
          ) : idx < quiz.items.length - 1 ? (
            <Button variant="primary" className="min-h-touch min-w-[150px]" onClick={() => onGoto(idx + 1)}>
              下一题 →
            </Button>
          ) : isSynced ? (
            <span className="text-xs font-semibold text-ink-3">等待老师统一推进下一环节</span>
          ) : (
            <Button variant="primary" className="min-h-touch min-w-[180px]" onClick={onDone}>
              {allDone ? '完成随堂练,进入小结 →' : '先去小结(可随时回来)→'}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <AnswerCard quiz={quiz} onGoto={onGoto} />
        <TutorPanel chat={state.chat} guideOnly={state.session?.mode.guideOnly ?? true} onAsk={onAsk} />
      </div>
    </div>
  );
}
