/**
 * 智学工坊 · 诊断与记忆中心（/review）
 * - 支持 `?tab=diagnosis|flashcards` 查询参数（默认 diagnosis）
 * - 顶部双 Tab：「🧭 图谱自适应诊断」 & 「⚡ 每日科学记忆闪卡」
 */
import { useSearchParams } from 'react-router-dom';
import { Card, EmptyState } from '@jingyun/ui';
import {
  FEATURE_FLASHCARD_FSRS,
  FEATURE_GRAPH_DIAGNOSIS,
  useFeatures,
} from '../../features/FeaturesProvider';
import { DiagnosisPanel } from './DiagnosisPanel';
import { FlashcardPanel } from './FlashcardPanel';

type ReviewTab = 'diagnosis' | 'flashcards';

const TABS: { key: ReviewTab; label: string; desc: string }[] = [
  {
    key: 'diagnosis',
    label: '🧭 图谱自适应诊断',
    desc: '沿学科先修依赖二分溯源，快速锁定根源薄弱考点并开具学习处方',
  },
  {
    key: 'flashcards',
    label: '⚡ 每日科学记忆闪卡',
    desc: '基于 FSRS 遗忘曲线安排复习节律，速记核心公式与高频易错题',
  },
];

export function ReviewHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { has } = useFeatures();

  const rawTab = searchParams.get('tab');
  const activeTab: ReviewTab = rawTab === 'flashcards' ? 'flashcards' : 'diagnosis';

  const switchTab = (next: ReviewTab) => {
    if (next === activeTab) return;
    setSearchParams((prev) => {
      const updated = new URLSearchParams(prev);
      updated.set('tab', next);
      return updated;
    }, { replace: true });
  };

  const activeMeta = TABS.find((t) => t.key === activeTab) ?? TABS[0];
  const diagnosisEnabled = has(FEATURE_GRAPH_DIAGNOSIS);
  const flashcardEnabled = has(FEATURE_FLASHCARD_FSRS);

  return (
    <div className="mx-auto flex max-w-[1020px] flex-col gap-5">
      {/* 顶栏与双 Tab 切换 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[21px] font-extrabold text-ink">诊断与记忆中心</h2>
          <p className="mt-1 text-[13px] text-ink-2">{activeMeta.desc}</p>
        </div>

        <div
          className="inline-flex flex-wrap rounded-pill border border-line bg-card p-1 shadow-card"
          role="tablist"
          aria-label="诊断与记忆模块切换"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchTab(tab.key)}
                className={`min-h-touch rounded-pill px-4 text-[13px] font-semibold transition-all ${
                  active
                    ? 'bg-primary text-card shadow-btn-sm'
                    : 'text-ink-2 hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 内容区 */}
      {activeTab === 'diagnosis' ? (
        diagnosisEnabled ? (
          <DiagnosisPanel />
        ) : (
          <Card>
            <EmptyState
              icon="🧭"
              text="图谱自适应诊断暂未对当前账号开放"
              hint="你可以先切换到「每日科学记忆闪卡」或前往知识图谱自由探索学习"
            />
          </Card>
        )
      ) : flashcardEnabled ? (
        <FlashcardPanel />
      ) : (
        <Card>
          <EmptyState
            icon="⚡"
            text="每日科学记忆闪卡暂未对当前账号开放"
            hint="你可以先使用图谱自适应诊断或错题复盘工作台进行自主巩固"
          />
        </Card>
      )}
    </div>
  );
}
