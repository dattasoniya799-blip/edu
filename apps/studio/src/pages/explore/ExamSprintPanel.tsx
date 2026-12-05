/**
 * 智学工坊 · 考前冲刺工作台（<ExamSprintPanel />）
 * 面向期中/期末/阶段考前的「范围圈定 → 考点逐项自检 → 三件套一键冲刺」闭环：
 * - 学科切换（数学 / 物理 / 化学）+ 多选章节范围（超 10 章自动折叠）+「自动选薄弱章 / 全选 / 清空」
 * - 考前冲刺三件套：发起本范围图谱摸底 / A4·B5 考前速查讲义 PDF / 查看本学科错题清册
 * - 考前考点掌握度勾选清单（本地按账号+学科持久记忆，联动直达知识点学习台精学）
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type {
  HandoutPaperSize,
  HandoutPdfResultDto,
  MasteryItemDto,
  StudentKpCatalogItemDto,
} from '@jingyun/contracts';
import { Button, Card, EmptyState, ProgressBar, Skeleton, Tag, useToast } from '@jingyun/ui';
import { api, errorMessage } from '../../api';
import { HandoutPdfBanner } from '../../components/HandoutPdfBanner';
import {
  buildSubjectChapters,
  computeSprintReadiness,
  getScopedSprintKps,
  isWeakMastery,
  loadSprintState,
  MAX_SPRINT_PDF_KPS,
  pickPriorityPdfNodeIds,
  pickWeakChapters,
  saveSprintState,
  SPRINT_SUBJECTS,
} from './lib/examSprint';

const CHAPTER_COLLAPSE_LIMIT = 10;

export interface ExamSprintPanelProps {
  userId?: number | null;
  catalog: StudentKpCatalogItemDto[] | null;
  catalogErr: string | null;
  onRetryCatalog: () => void;
  reportMastery?: MasteryItemDto[] | null;
}

function masteryTone(mastery: number | null): 'green' | 'primary' | 'orange' | 'red' | 'gray' {
  if (mastery == null) return 'gray';
  if (mastery >= 80) return 'green';
  if (mastery >= 60) return 'primary';
  if (mastery >= 40) return 'orange';
  return 'red';
}

export function ExamSprintPanel({
  userId,
  catalog,
  catalogErr,
  onRetryCatalog,
  reportMastery,
}: ExamSprintPanelProps) {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [subject, setSubject] = useState<string>(SPRINT_SUBJECTS[0]);
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [checkedNodeIds, setCheckedNodeIds] = useState<number[]>([]);
  const [chaptersExpanded, setChaptersExpanded] = useState(false);

  const [paperSize, setPaperSize] = useState<HandoutPaperSize>('A4');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfResult, setPdfResult] = useState<HandoutPdfResultDto | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const chapters = useMemo(
    () => (catalog ? buildSubjectChapters(catalog, subject, reportMastery) : []),
    [catalog, subject, reportMastery],
  );

  const initializedScopeRef = useRef<string | null>(null);

  // 1. 仅在账号或学科切换时重置展开态与 PDF 横幅，避免 /student/report 延迟到达后冲掉用户操作
  useEffect(() => {
    setChaptersExpanded(false);
    setPdfResult(null);
    setPdfError(null);
    initializedScopeRef.current = null;
  }, [userId, subject]);

  // 2. 目录就绪或切换学科时，按账号+学科从 localStorage 恢复或首次预选薄弱章（不覆盖已初始化后的 UI 状态）
  useEffect(() => {
    if (!catalog) {
      initializedScopeRef.current = null;
      return;
    }
    const scopeKey = `${userId ?? 'anon'}::${subject}`;
    if (initializedScopeRef.current === scopeKey) return;

    const validChapterNames = new Set(chapters.map((c) => c.chapter));
    const saved = loadSprintState(userId, subject);
    if (saved) {
      setSelectedChapters(saved.selectedChapters.filter((ch) => validChapterNames.has(ch)));
      setCheckedNodeIds(saved.checkedNodeIds);
    } else {
      const defaults =
        chapters.length <= 4
          ? chapters.map((c) => c.chapter)
          : pickWeakChapters(chapters, 4);
      setSelectedChapters(defaults);
      setCheckedNodeIds([]);
    }
    if (chapters.length > 0) {
      initializedScopeRef.current = scopeKey;
    }
  }, [userId, subject, catalog, chapters]);

  const updateSelection = (nextChapters: string[], nextChecked: number[] = checkedNodeIds) => {
    setSelectedChapters(nextChapters);
    setCheckedNodeIds(nextChecked);
    saveSprintState(userId, subject, {
      selectedChapters: nextChapters,
      checkedNodeIds: nextChecked,
    });
  };

  const toggleChapter = (chapterName: string) => {
    const exists = selectedChapters.includes(chapterName);
    const next = exists
      ? selectedChapters.filter((c) => c !== chapterName)
      : [...selectedChapters, chapterName];
    updateSelection(next);
  };

  const handleAutoPickWeak = () => {
    const weak = pickWeakChapters(chapters, 4);
    if (weak.length === 0) {
      toast('当前学科暂无可勾选章节');
      return;
    }
    updateSelection(weak);
    toast(`已为「${subject}」自动圈定 ${weak.length} 个优先冲刺章节`, { variant: 'success' });
  };

  const handleSelectAllChapters = () => {
    updateSelection(chapters.map((c) => c.chapter));
  };

  const handleClearChapters = () => {
    updateSelection([]);
  };

  const toggleKpChecked = (nodeId: number) => {
    const exists = checkedNodeIds.includes(nodeId);
    const next = exists
      ? checkedNodeIds.filter((id) => id !== nodeId)
      : [...checkedNodeIds, nodeId];
    updateSelection(selectedChapters, next);
  };

  const checkedSet = useMemo(() => new Set(checkedNodeIds), [checkedNodeIds]);

  const selectedChapterGroups = useMemo(() => {
    const picked = new Set(selectedChapters);
    return chapters.filter((c) => picked.has(c.chapter));
  }, [chapters, selectedChapters]);

  const scopedKps = useMemo(
    () => getScopedSprintKps(chapters, selectedChapters),
    [chapters, selectedChapters],
  );

  const readiness = useMemo(
    () => computeSprintReadiness(scopedKps, checkedSet),
    [scopedKps, checkedSet],
  );

  const priorityPdfIds = useMemo(
    () => pickPriorityPdfNodeIds(scopedKps, checkedSet, MAX_SPRINT_PDF_KPS),
    [scopedKps, checkedSet],
  );

  const firstSelectedChapter = selectedChapterGroups[0]?.chapter ?? selectedChapters[0] ?? '';

  const handleStartDiagnosis = () => {
    const params = new URLSearchParams({ tab: 'diagnosis', subject });
    if (firstSelectedChapter) params.set('chapter', firstSelectedChapter);
    navigate(`/review?${params.toString()}`);
  };

  const handleExportSprintPdf = async () => {
    if (exportingPdf) return;
    if (priorityPdfIds.length === 0) {
      toast('请先勾选至少 1 个考试章节范围');
      return;
    }
    setExportingPdf(true);
    setPdfError(null);
    try {
      const res = await api.post('/handouts/pdf', {
        body: {
          kind: 'lesson_student_blank',
          kpNodeIds: priorityPdfIds,
          paperSize,
        },
      });
      setPdfResult(res.data);
      toast(`考前速查讲义 PDF 已生成（收录 ${priorityPdfIds.length} 个优先考点）`, { variant: 'success' });
    } catch (e) {
      const msg = errorMessage(e, '生成考前速查讲义 PDF 失败，请稍后重试');
      setPdfError(msg);
      toast(msg, { variant: 'error' });
    } finally {
      setExportingPdf(false);
    }
  };

  const canCollapseChapters = chapters.length > CHAPTER_COLLAPSE_LIMIT;
  const visibleChapters =
    canCollapseChapters && !chaptersExpanded
      ? chapters.slice(0, CHAPTER_COLLAPSE_LIMIT)
      : chapters;

  return (
    <div className="flex flex-col gap-5" data-testid="exam-sprint-panel">
      {/* 1. 学科与考前章节范围圈定卡 */}
      <Card
        title="🎯 圈定本次考试复习范围"
        extra={
          <span className="text-xs font-semibold tabular-nums text-ink-3">
            已选 {selectedChapterGroups.length} / {chapters.length} 章 · 共 {readiness.totalCount} 个考点
          </span>
        }
      >
        <div className="flex flex-col gap-4">
          {/* 学科胶囊 */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="考前冲刺学科切换">
              <span className="text-xs font-bold text-ink-2">冲刺学科：</span>
              {SPRINT_SUBJECTS.map((s) => {
                const active = subject === s;
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSubject(s)}
                    className={`min-h-touch rounded-pill border-[1.5px] px-4 text-[13.5px] font-bold transition-all ${
                      active
                        ? 'border-primary bg-primary text-card shadow-btn-sm'
                        : 'border-line bg-card text-ink-2 hover:border-primary hover:text-primary'
                    }`}
                  >
                    {s}
                  </button>
                );
              })}
            </div>

            {chapters.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  className="min-h-touch !border-orange/45 !bg-orange-soft/70 !px-3 !text-xs !font-bold !text-orange hover:!border-orange"
                  onClick={handleAutoPickWeak}
                >
                  ⚡ 自动选薄弱章
                </Button>
                <Button className="min-h-touch !px-3 !text-xs" onClick={handleSelectAllChapters}>
                  全选
                </Button>
                <Button
                  className="min-h-touch !px-3 !text-xs"
                  disabled={selectedChapters.length === 0}
                  onClick={handleClearChapters}
                >
                  清空
                </Button>
              </div>
            )}
          </div>

          {/* 章节多选胶囊 */}
          {catalogErr ? (
            <EmptyState
              icon="⚠"
              text="考点目录加载失败"
              hint={catalogErr}
              className="py-6"
              action={
                <Button variant="primary" className="min-h-touch" onClick={onRetryCatalog}>
                  重新加载
                </Button>
              }
            />
          ) : !catalog ? (
            <Skeleton className="h-20" lines={2} />
          ) : chapters.length === 0 ? (
            <EmptyState
              icon="📚"
              text={`「${subject}」暂无可用章节数据`}
              hint="可切换其他学科继续制定考前冲刺清单"
              className="py-6"
            />
          ) : (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap gap-2" role="group" aria-label="考试章节范围多选">
                {visibleChapters.map((ch) => {
                  const active = selectedChapters.includes(ch.chapter);
                  return (
                    <button
                      key={ch.chapter}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleChapter(ch.chapter)}
                      className={`min-h-touch inline-flex items-center gap-1.5 rounded-pill border-[1.5px] px-3.5 text-xs font-semibold transition-all ${
                        active
                          ? 'border-primary bg-primary-soft text-primary'
                          : 'border-line bg-bg/50 text-ink-2 hover:border-ink-3 hover:bg-card'
                      }`}
                    >
                      <span>{active ? '✓' : '+'}</span>
                      <span>{ch.chapter}</span>
                      <span className="tabular-nums opacity-75">({ch.totalCount})</span>
                      {ch.weakCount > 0 && (
                        <span className="rounded-pill bg-red-soft px-1.5 py-0.5 text-[10.5px] font-bold tabular-nums text-red">
                          薄弱 {ch.weakCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {canCollapseChapters && (
                <div>
                  <button
                    type="button"
                    onClick={() => setChaptersExpanded((v) => !v)}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    {chaptersExpanded
                      ? '收起部分章节 ▴'
                      : `展开全部 ${chapters.length} 个章节（还有 ${chapters.length - CHAPTER_COLLAPSE_LIMIT} 章）▾`}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* 2. 考前冲刺三件套一键动作条 */}
      <section
        aria-label="考前冲刺三件套"
        className="rounded-lg border border-primary/25 bg-primary-soft/40 p-4 shadow-card"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-extrabold text-ink">🚀 考前冲刺三件套</span>
              <Tag tone="primary">{subject}</Tag>
              {priorityPdfIds.length > 0 && (
                <span className="text-xs text-ink-2">
                  速查讲义将优先汇编 <b className="tabular-nums text-ink">{priorityPdfIds.length}</b> 个未把握/薄弱核心考点
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-ink-2">
              先摸底定位断点，再打印高频速查讲义，考前最后过一遍错题清册
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              className="min-h-touch"
              onClick={handleStartDiagnosis}
            >
              🧭 发起本范围图谱摸底
            </Button>

            <div className="inline-flex items-center gap-1.5 rounded-[12px] border border-line bg-card p-1">
              <div
                role="group"
                aria-label="考前速查讲义纸张规格"
                className="inline-flex rounded-pill bg-bg p-0.5"
              >
                {(['A4', 'B5'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    aria-pressed={paperSize === sz}
                    onClick={() => setPaperSize(sz)}
                    className={`min-h-[34px] rounded-pill px-2.5 text-xs font-bold transition-all ${
                      paperSize === sz
                        ? 'bg-primary text-card shadow-btn-sm'
                        : 'text-ink-2 hover:text-ink'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
              <Button
                variant="secondary"
                className="min-h-touch !border-0 !bg-transparent hover:!bg-primary-soft/60"
                disabled={priorityPdfIds.length === 0 || exportingPdf}
                loading={exportingPdf}
                onClick={() => void handleExportSprintPdf()}
              >
                📄 生成考前速查讲义 PDF
              </Button>
            </div>

            <Button
              variant="secondary"
              className="min-h-touch"
              onClick={() => navigate('/wrong')}
            >
              📓 查看本学科错题清册
            </Button>
          </div>
        </div>

        {pdfError && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-red/35 bg-red-soft px-3.5 py-2 text-xs font-medium text-red"
          >
            <span>生成失败：{pdfError}</span>
            <button
              type="button"
              className="font-bold underline"
              onClick={() => void handleExportSprintPdf()}
            >
              重试生成
            </button>
          </div>
        )}
      </section>

      {/* PDF 生成结果横幅 */}
      {pdfResult && (
        <HandoutPdfBanner
          result={pdfResult}
          regenerating={exportingPdf}
          onRegenerate={() => void handleExportSprintPdf()}
          onClose={() => setPdfResult(null)}
        />
      )}

      {/* 3. 考前考点掌握度勾选清单 */}
      <Card
        title="✅ 考前考点掌握度勾选清单"
        extra={
          readiness.totalCount > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {readiness.weakCount > 0 && (
                <Tag tone="red" className="tabular-nums">
                  薄弱待强化 {readiness.weakCount} 个
                </Tag>
              )}
              <Tag tone={readiness.progressPct >= 80 ? 'green' : readiness.progressPct >= 50 ? 'primary' : 'orange'} className="tabular-nums">
                已把握 {readiness.checkedCount} / {readiness.totalCount} 个考点（{readiness.progressPct}%）
              </Tag>
            </div>
          ) : null
        }
      >
        {catalogErr ? (
          <EmptyState
            icon="⚠"
            text="无法加载考点清单"
            hint={catalogErr}
            className="py-8"
            action={
              <Button variant="primary" className="min-h-touch" onClick={onRetryCatalog}>
                重新加载
              </Button>
            }
          />
        ) : !catalog ? (
          <Skeleton className="h-44" lines={5} />
        ) : selectedChapterGroups.length === 0 ? (
          <EmptyState
            icon="🎯"
            text="尚未勾选本次考试章节范围"
            hint="在上方点选本次要考的章节，或一键「自动选薄弱章」生成你的考前过关清单"
            className="py-8"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" className="min-h-touch" onClick={handleAutoPickWeak}>
                  ⚡ 自动选薄弱章
                </Button>
                <Button className="min-h-touch" onClick={handleSelectAllChapters}>
                  全选本学科章节
                </Button>
              </div>
            }
          />
        ) : (
          <div className="flex flex-col gap-5">
            {/* 把握度总进度条 */}
            <div className="rounded-md border border-line bg-bg/50 p-3.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-ink">
                  考前过关进度：已把握{' '}
                  <span className="tabular-nums text-primary">{readiness.checkedCount}</span> /{' '}
                  <span className="tabular-nums">{readiness.totalCount}</span> 个考点
                </span>
                <span className="tabular-nums font-bold text-ink-2">{readiness.progressPct}%</span>
              </div>
              <ProgressBar value={readiness.progressPct} />
            </div>

            {/* 按章节分组的考点清单 */}
            <div className="flex flex-col gap-4">
              {selectedChapterGroups.map((group) => {
                const groupChecked = group.items.filter((it) => checkedSet.has(it.nodeId)).length;
                return (
                  <div
                    key={group.chapter}
                    className="rounded-lg border border-line bg-bg/35 p-4"
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {group.grade && <Tag tone="gray">{group.grade}</Tag>}
                        <h3 className="text-[14.5px] font-extrabold text-ink">{group.chapter}</h3>
                        {group.weakCount > 0 && (
                          <Tag tone="red" className="tabular-nums">
                            {group.weakCount} 个薄弱
                          </Tag>
                        )}
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-ink-3">
                        本章已把握 {groupChecked} / {group.totalCount}
                      </span>
                    </div>

                    <div className="flex flex-col gap-2">
                      {group.items.map((kp) => {
                        const checked = checkedSet.has(kp.nodeId);
                        const weak = isWeakMastery(kp.mastery);
                        return (
                          <div
                            key={kp.nodeId}
                            className={`flex flex-wrap items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 transition-all ${
                              checked
                                ? 'border-green/40 bg-green-soft/35'
                                : weak
                                  ? 'border-red/30 bg-card'
                                  : 'border-line bg-card'
                            }`}
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <button
                                type="button"
                                aria-pressed={checked}
                                onClick={() => toggleKpChecked(kp.nodeId)}
                                className={`min-h-touch shrink-0 rounded-pill border-[1.5px] px-3.5 text-xs font-bold transition-all ${
                                  checked
                                    ? 'border-green bg-green-soft text-green'
                                    : 'border-line bg-bg/60 text-ink-2 hover:border-primary hover:text-primary'
                                }`}
                              >
                                {checked ? '✓ 已把握' : '○ 待强化'}
                              </button>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`truncate text-[13.5px] font-bold ${
                                      checked ? 'text-ink-2' : 'text-ink'
                                    }`}
                                  >
                                    {kp.name}
                                  </span>
                                  {kp.hasPublishedLesson && <Tag tone="violet">双模微课</Tag>}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-ink-3">
                                  <span>{kp.code}</span>
                                  {kp.section && <span>· {kp.section}</span>}
                                  {kp.stars ? (
                                    <span className="text-orange">
                                      {'★'.repeat(Math.min(5, Math.max(1, kp.stars)))}
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2.5">
                              <Tag tone={masteryTone(kp.mastery)} className="tabular-nums">
                                {kp.mastery != null ? `掌握 ${kp.mastery}%` : '暂未测评'}
                              </Tag>
                              <Link
                                to={`/kp/${kp.nodeId}`}
                                className="min-h-touch inline-flex items-center rounded-[10px] border border-primary/35 bg-primary-soft/60 px-3 text-xs font-bold text-primary transition-all hover:border-primary hover:bg-primary hover:text-card"
                              >
                                去精学 →
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
