/**
 * 错题卡(展示组件,原型 s-wrong 段):题型/错次/错因标签 + 题干 + 重做/看解析(折叠)
 * 数学内容 TexText;可点目标 ≥44px
 */
import { useState } from 'react';
import type { ErrorCause, WrongBookItemDto } from '@jingyun/contracts';
import { AnalysisView, Button, Tag, TexText } from '@jingyun/ui';
import { QuestionExplainerModal } from '../../components/QuestionExplainerModal';
import { ERROR_CAUSES, ERROR_CAUSE_LABEL, formatNextReviewLabel } from './causes';

const TYPE_LABEL: Record<string, string> = { single: '单选题', multi: '多选题', blank: '填空题', solution: '解答题' };

export interface WrongItemCardProps {
  /**
   * 契约 WrongBookItemDto 现已含 analysisLatex(正常解析)与 analysisBriefLatex/analysisDetailLatex
   * (简单/详细解析,交卷/判定后由后端可选下发);有则出简单/详细切换,无则仅显示正常解析。
   */
  item: WrongBookItemDto;
  onRedo: (id: number) => void;
  redoing?: boolean;
  /** 点击四分类错因胶囊回调 */
  onSelectCause?: (questionId: number, cause: ErrorCause) => void;
  savingCause?: boolean;
  /** FIX3 问题5:多学科时显示学科标(单科退化为不传 → 不显示) */
  subjectLabel?: string;
}

export function WrongItemCard({ item, onRedo, redoing, onSelectCause, savingCause, subjectLabel }: WrongItemCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [explainerOpen, setExplainerOpen] = useState(false);
  const cleared = item.status === 'cleared';
  const teacherLocked = item.errorCauseBy === 'teacher';
  const hasAnalysis = !!(item.analysisLatex || item.analysisBriefLatex || item.analysisDetailLatex);

  return (
    <div className={`rounded-lg border border-line bg-card p-5 shadow-card ${cleared ? 'opacity-70' : ''}`}>
      <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
        <Tag tone={item.type === 'solution' ? 'green' : 'primary'}>{TYPE_LABEL[item.type] ?? item.type}</Tag>
        {subjectLabel && <Tag tone="violet">{subjectLabel}</Tag>}
        <Tag tone="red">错 {item.wrongCount} 次</Tag>
        {item.errorTags.map((t) => <Tag key={t} tone="orange">{t}</Tag>)}
        {item.nextReviewAt && (
          <Tag tone="violet">🧠 下次记忆复考：{formatNextReviewLabel(item.nextReviewAt)}</Tag>
        )}
        {cleared ? (
          <Tag tone="green">已消灭 ✓</Tag>
        ) : item.correctRedoCount > 0 ? (
          <Tag tone="green">已订正 {item.correctRedoCount}/2 次</Tag>
        ) : null}
        <span className="ml-auto text-xs text-ink-3">
          {item.sourceName} · {new Date(item.createdAt).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}
        </span>
      </div>

      <div className="text-sm leading-7 text-ink"><TexText src={item.stemLatex} /></div>

      {!cleared ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-ink-2">错因</span>
          {ERROR_CAUSES.map((c) => {
            const active = item.errorCause === c.key;
            return (
              <button
                key={c.key}
                type="button"
                className={`min-h-touch rounded-pill border px-3 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                  active
                    ? 'border-orange bg-orange-soft text-orange'
                    : 'border-line bg-bg/60 text-ink-2 hover:border-ink-3'
                }`}
                aria-pressed={active}
                disabled={teacherLocked || savingCause}
                title={teacherLocked ? '教师已定因，不可覆盖' : undefined}
                onClick={() => onSelectCause?.(item.questionId, c.key)}
              >
                {c.label}
              </button>
            );
          })}
          {teacherLocked && (
            <>
              <Tag tone="violet">教师定因</Tag>
              <span className="text-xs text-ink-3">老师已归因，暂不可修改</span>
            </>
          )}
        </div>
      ) : item.errorCause ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <Tag tone="orange">错因：{ERROR_CAUSE_LABEL[item.errorCause]}</Tag>
          {teacherLocked && <Tag tone="violet">教师定因</Tag>}
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        {!cleared && (
          // 解答题(主观题)后端不支持在线重做:置灰并说明,不发无效请求
          item.type === 'solution' ? (
            <Button className="min-h-touch" disabled title="主观题暂不支持在线重做">主观题暂不支持重做</Button>
          ) : (
            <Button variant="primary" className="min-h-touch" disabled={redoing} onClick={() => onRedo(item.id)}>
              重做本题
            </Button>
          )
        )}
        {hasAnalysis && (
          <Button className="min-h-touch" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
            {expanded ? '收起解析' : '看解析'}
          </Button>
        )}
        <Button className="min-h-touch" onClick={() => setExplainerOpen(true)}>
          🎬 看讲解
        </Button>
      </div>

      {expanded && hasAnalysis && (
        <AnalysisView
          className="mt-3"
          brief={item.analysisBriefLatex}
          normal={item.analysisLatex}
          detail={item.analysisDetailLatex}
        />
      )}
      {explainerOpen && (
        <QuestionExplainerModal
          questionId={item.questionId}
          onClose={() => setExplainerOpen(false)}
        />
      )}
    </div>
  );
}
