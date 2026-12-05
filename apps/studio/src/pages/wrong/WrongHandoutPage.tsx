/**
 * 智学工坊 · 个人错题本与速查讲义工坊（/wrong）
 * 双模式工作台（支持 ?mode=wrong|cheatsheet）：
 * 1. 错题复盘区：待巩固/已消灭切换、学科与四类错因筛选、行内错因标记（PUT /student/wrong-book/cause）、
 *    解析展开、<QuestionFigures />、「🎬 看双模讲题」、「✨ 问小启」、一键导出 A4/B5 专属错题清册 PDF；
 * 2. 速查讲义 / 复习册工坊（Cheatsheet）：从知识目录自选 1–10 个核心考点 + A4/B5 规格，
 *    一键生成出版级纸质速查讲义 PDF（POST /handouts/pdf kind='lesson_student_blank'）。
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type {
  ErrorCause,
  HandoutPaperSize,
  HandoutPdfResultDto,
  QuestionFigure,
  StudentKpCatalogItemDto,
  WrongBookItemDto,
  WrongStatus,
} from '@jingyun/contracts';
import {
  AnalysisView,
  Button,
  Card,
  EmptyState,
  QuestionFigures,
  Skeleton,
  Tag,
  TexText,
  useToast,
} from '@jingyun/ui';
import { api, errorMessage, resolveFigureSrc } from '../../api';
import { AiTutorDrawer, type AiTutorContext } from '../../components/AiTutorDrawer';
import { HandoutPdfBanner } from '../../components/HandoutPdfBanner';
import { QuestionExplainerModal } from '../../components/QuestionExplainerModal';
import { TextSelectionPopover } from '../../components/TextSelectionPopover';
import { loadFullStudioCatalog, resetFullStudioCatalogCache } from '../../lib/kpCatalog';

type WorkbenchMode = 'wrong' | 'cheatsheet';
type WrongItemWithFigures = WrongBookItemDto & { figures?: QuestionFigure[] };

const PAGE_SIZE = 20;
const MAX_CHEATSHEET_KPS = 10;

const ERROR_CAUSES: { key: ErrorCause; label: string }[] = [
  { key: 'reading', label: '审题失误' },
  { key: 'concept', label: '概念不清' },
  { key: 'calculation', label: '计算粗心' },
  { key: 'method', label: '方法卡壳' },
];

const ERROR_CAUSE_LABEL: Record<ErrorCause, string> = {
  reading: '审题失误',
  concept: '概念不清',
  calculation: '计算粗心',
  method: '方法卡壳',
};

const TYPE_LABEL: Record<string, string> = {
  single: '单选题',
  multi: '多选题',
  blank: '填空题',
  solution: '解答题',
};

function formatNextReviewLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return '今天';
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

function FilterChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-touch rounded-pill border-[1.5px] px-4 text-[13px] font-semibold transition-all ${
        active
          ? 'border-primary bg-primary text-card shadow-btn-sm'
          : 'border-line bg-card text-ink-2 hover:border-ink-3'
      }`}
    >
      {label}
    </button>
  );
}

function PaperSizeSwitch({
  value,
  onChange,
  ariaLabel,
}: {
  value: HandoutPaperSize;
  onChange: (next: HandoutPaperSize) => void;
  ariaLabel: string;
}) {
  return (
    <div
      className="inline-flex items-center gap-1 rounded-pill border border-line bg-card p-0.5"
      role="group"
      aria-label={ariaLabel}
    >
      {(['A4', 'B5'] as const).map((sz) => (
        <button
          key={sz}
          type="button"
          aria-pressed={value === sz}
          onClick={() => onChange(sz)}
          className={`min-h-touch rounded-pill px-3 text-xs font-semibold transition-all ${
            value === sz
              ? 'bg-primary text-card shadow-btn-sm'
              : 'text-ink-2 hover:text-ink'
          }`}
        >
          {sz}
        </button>
      ))}
    </div>
  );
}

interface StudioWrongItemCardProps {
  item: WrongItemWithFigures;
  subjectLabel?: string;
  onSelectCause?: (questionId: number, cause: ErrorCause) => void;
  savingCause?: boolean;
  onRedoItem?: (item: WrongItemWithFigures) => void;
  redoing?: boolean;
  onOpenExplainer: (questionId: number) => void;
  onAskTutor: (item: WrongItemWithFigures) => void;
  onAskSelection: (item: WrongItemWithFigures, selectedText: string) => void;
}

function StudioWrongItemCard({
  item,
  subjectLabel,
  onSelectCause,
  savingCause,
  onRedoItem,
  redoing,
  onOpenExplainer,
  onAskTutor,
  onAskSelection,
}: StudioWrongItemCardProps) {
  const [expanded, setExpanded] = useState(false);
  const cleared = item.status === 'cleared';
  const teacherLocked = item.errorCauseBy === 'teacher';
  const hasAnalysis = !!(item.analysisLatex || item.analysisBriefLatex || item.analysisDetailLatex);
  const canRedo = !cleared && item.type !== 'solution' && Boolean(onRedoItem);

  return (
    <div className={`rounded-lg border border-line bg-card p-5 shadow-card ${cleared ? 'opacity-75' : ''}`}>
      {/* 元信息标签行 */}
      <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
        <Tag tone={item.type === 'solution' ? 'green' : 'primary'}>
          {TYPE_LABEL[item.type] ?? item.type}
        </Tag>
        {subjectLabel && <Tag tone="violet">{subjectLabel}</Tag>}
        <Tag tone="red">错 {item.wrongCount} 次</Tag>
        {item.errorTags.map((t) => (
          <Tag key={t} tone="orange">{t}</Tag>
        ))}
        {item.nextReviewAt && (
          <Tag tone="primary">🧠 下次记忆复考：{formatNextReviewLabel(item.nextReviewAt)}</Tag>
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

      {/* 题干与题干插图（支持划词问小启） */}
      <TextSelectionPopover onAskSelection={(text) => onAskSelection(item, text)}>
        <div className="text-[14.5px] leading-7 text-ink">
          <TexText src={item.stemLatex} />
        </div>
        <QuestionFigures figures={item.figures} target="stem" resolveSrc={resolveFigureSrc} />
      </TextSelectionPopover>

      {/* 四类错因内联标注 */}
      {!cleared ? (
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-ink-2">错因归类：</span>
          {ERROR_CAUSES.map((c) => {
            const active = item.errorCause === c.key;
            return (
              <button
                key={c.key}
                type="button"
                aria-pressed={active}
                disabled={teacherLocked || savingCause}
                title={teacherLocked ? '已有教研定因，暂不可覆盖' : undefined}
                onClick={() => onSelectCause?.(item.questionId, c.key)}
                className={`min-h-touch rounded-pill border px-3 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60 ${
                  active
                    ? 'border-orange bg-orange-soft text-orange'
                    : 'border-line bg-bg/60 text-ink-2 hover:border-ink-3'
                }`}
              >
                {c.label}
              </button>
            );
          })}
          {teacherLocked && (
            <>
              <Tag tone="violet">已锁定归因</Tag>
              <span className="text-xs text-ink-3">该题归因已锁定，暂不可修改</span>
            </>
          )}
        </div>
      ) : item.errorCause ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Tag tone="orange">错因：{ERROR_CAUSE_LABEL[item.errorCause]}</Tag>
          {teacherLocked && <Tag tone="violet">已锁定归因</Tag>}
        </div>
      ) : null}

      {/* 操作栏 */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3.5">
        {canRedo && onRedoItem && (
          <Button
            variant="primary"
            className="min-h-touch"
            loading={redoing}
            disabled={redoing}
            onClick={() => onRedoItem(item)}
          >
            🔄 重做本题
          </Button>
        )}
        <Button
          variant={canRedo ? undefined : 'primary'}
          className={
            canRedo
              ? 'min-h-touch !border-primary/45 !bg-primary-soft !text-primary hover:!border-primary'
              : 'min-h-touch'
          }
          onClick={() => onOpenExplainer(item.questionId)}
        >
          🎬 看双模讲题
        </Button>
        <Button
          className="min-h-touch !border-violet/45 !bg-violet-soft !text-violet hover:!border-violet"
          onClick={() => onAskTutor(item)}
        >
          ✨ 问小启
        </Button>
        {hasAnalysis && (
          <Button
            className="min-h-touch"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? '收起解析' : '展开文字解析'}
          </Button>
        )}
      </div>

      {/* 折叠三档解析（支持划词问小启） */}
      {expanded && hasAnalysis && (
        <TextSelectionPopover onAskSelection={(text) => onAskSelection(item, text)}>
          <AnalysisView
            className="mt-3"
            brief={item.analysisBriefLatex}
            normal={item.analysisLatex}
            detail={item.analysisDetailLatex}
            extra={<QuestionFigures figures={item.figures} target="analysis" resolveSrc={resolveFigureSrc} />}
          />
        </TextSelectionPopover>
      )}
    </div>
  );
}

export function WrongHandoutPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeMode: WorkbenchMode = searchParams.get('mode') === 'cheatsheet' ? 'cheatsheet' : 'wrong';

  // ---------------- 错题复盘区状态 ----------------
  const [statusTab, setStatusTab] = useState<WrongStatus>('open');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<WrongItemWithFigures[] | null>(null);
  const [wrongError, setWrongError] = useState<string | null>(null);
  const [wrongReload, setWrongReload] = useState(0);

  const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
  const [causeFilter, setCauseFilter] = useState<ErrorCause | null>(null);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [savingCauseQid, setSavingCauseQid] = useState<number | null>(null);
  const [redoingAll, setRedoingAll] = useState(false);
  const [redoingItemId, setRedoingItemId] = useState<number | null>(null);

  const [wrongPaperSize, setWrongPaperSize] = useState<HandoutPaperSize>('A4');
  const [exportingWrongPdf, setExportingWrongPdf] = useState(false);
  const [wrongPdfResult, setWrongPdfResult] = useState<HandoutPdfResultDto | null>(null);

  const [explainerQid, setExplainerQid] = useState<number | null>(null);
  const [tutorCtx, setTutorCtx] = useState<AiTutorContext | null>(null);

  // ---------------- 速查讲义 / 复习册工坊状态 ----------------
  const [kpItems, setKpItems] = useState<StudentKpCatalogItemDto[] | null>(null);
  const [kpCatalogSubjects, setKpCatalogSubjects] = useState<string[]>(['数学', '物理', '化学']);
  const [kpError, setKpError] = useState<string | null>(null);
  const [kpReload, setKpReload] = useState(0);
  const [kpSubject, setKpSubject] = useState<string>('全部');
  const [kpKeyword, setKpKeyword] = useState('');
  const [kpVisibleLimit, setKpVisibleLimit] = useState(60);
  const [selectedKpIds, setSelectedKpIds] = useState<number[]>([]);
  const [cheatsheetPaperSize, setCheatsheetPaperSize] = useState<HandoutPaperSize>('A4');
  const [exportingCheatsheet, setExportingCheatsheet] = useState(false);
  const [cheatsheetPdfResult, setCheatsheetPdfResult] = useState<HandoutPdfResultDto | null>(null);

  const switchMode = (next: WorkbenchMode) => {
    if (next === activeMode) return;
    setSearchParams((prev) => {
      const updated = new URLSearchParams(prev);
      updated.set('mode', next);
      return updated;
    }, { replace: true });
  };

  // 拉取错题本分页
  useEffect(() => {
    let alive = true;
    setItems(null);
    setWrongError(null);
    api.get('/student/wrong-book', { query: { page, size: PAGE_SIZE, status: statusTab } })
      .then((r) => {
        if (!alive) return;
        const list = (r.data.items ?? []) as WrongItemWithFigures[];
        setItems(list);
        setTotal(typeof r.data.total === 'number' ? r.data.total : list.length);
      })
      .catch((e) => {
        if (alive) setWrongError(errorMessage(e, '错题本加载失败，请重试'));
      });
    return () => { alive = false; };
  }, [page, statusTab, wrongReload]);

  // 拉取数理化全量无截断叶子知识目录（并融合个人掌握度），供速查讲义工坊选点
  useEffect(() => {
    let alive = true;
    setKpItems(null);
    setKpError(null);
    if (kpReload > 0) resetFullStudioCatalogCache();
    (async () => {
      try {
        const reportRes = await api.get('/student/report').catch(() => null);
        const masteryMap = new Map<number, number>();
        for (const m of reportRes?.data?.mastery ?? []) {
          masteryMap.set(m.nodeId, m.mastery);
        }
        const full = await loadFullStudioCatalog(masteryMap);
        if (!alive) return;
        setKpCatalogSubjects(full.subjects.length > 0 ? full.subjects : ['数学', '物理', '化学']);
        setKpItems(full.items);
      } catch (e) {
        if (alive) setKpError(errorMessage(e, '知识点目录加载失败，请重试'));
      }
    })();
    return () => { alive = false; };
  }, [kpReload]);

  useEffect(() => {
    setKpVisibleLimit(60);
  }, [kpSubject, kpKeyword]);

  // ---------------- 错题本派生计算 ----------------
  const currentItems = useMemo(
    () => (items ?? []).filter((w) => !w.status || w.status === statusTab),
    [items, statusTab],
  );

  const wrongSubjects = useMemo(() => {
    const seen: string[] = [];
    for (const w of currentItems) {
      const s = w.subject?.trim();
      if (s && !seen.includes(s)) seen.push(s);
    }
    return seen;
  }, [currentItems]);

  const bySubject = useMemo(() => {
    const activeSub = wrongSubjects.length > 1 ? subjectFilter : null;
    if (!activeSub) return currentItems;
    return currentItems.filter((w) => (w.subject ?? '') === activeSub);
  }, [currentItems, wrongSubjects, subjectFilter]);

  const causeCounts = useMemo(() => {
    const counts: Record<ErrorCause, number> = { reading: 0, concept: 0, calculation: 0, method: 0 };
    for (const w of bySubject) {
      if (w.errorCause && w.errorCause in counts) counts[w.errorCause] += 1;
    }
    return counts;
  }, [bySubject]);

  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of bySubject) {
      for (const t of w.errorTags) map.set(t, (map.get(t) ?? 0) + 1);
    }
    return [...map.entries()];
  }, [bySubject]);

  const visibleWrongItems = useMemo(
    () =>
      bySubject.filter((w) => {
        if (causeFilter && w.errorCause !== causeFilter) return false;
        if (tagFilter && !w.errorTags.includes(tagFilter)) return false;
        return true;
      }),
    [bySubject, causeFilter, tagFilter],
  );

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const allOpenAreSolution = useMemo(
    () => currentItems.length > 0 && currentItems.every((w) => w.type === 'solution'),
    [currentItems],
  );

  const handleRedoAll = async () => {
    if (redoingAll || allOpenAreSolution) return;
    setRedoingAll(true);
    try {
      const r = await api.post('/student/wrong-book/redo-all');
      navigate(`/practice/${r.data.id}`);
    } catch (e) {
      toast(errorMessage(e, '发起一键重练失败，请重试'), { variant: 'error' });
    } finally {
      setRedoingAll(false);
    }
  };

  const handleRedoSingle = async (item: WrongItemWithFigures) => {
    if (redoingItemId != null) return;
    setRedoingItemId(item.id);
    try {
      const r = await api.post('/student/wrong-book/{id}/redo', { params: { id: item.id } });
      navigate(`/practice/${r.data.id}`);
    } catch (e) {
      toast(errorMessage(e, '发起单题重做失败，请重试'), { variant: 'error' });
    } finally {
      setRedoingItemId(null);
    }
  };

  const switchStatusTab = (next: WrongStatus) => {
    if (next === statusTab) return;
    setStatusTab(next);
    setPage(1);
    setSubjectFilter(null);
    setCauseFilter(null);
    setTagFilter(null);
  };

  const handleSelectCause = async (questionId: number, cause: ErrorCause) => {
    const prev = items;
    if (!prev) return;
    const target = prev.find((w) => w.questionId === questionId);
    if (target?.errorCauseBy === 'teacher') {
      toast('该题归因已锁定，暂不可修改');
      return;
    }
    setItems((cur) =>
      cur?.map((w) =>
        w.questionId === questionId ? { ...w, errorCause: cause, errorCauseBy: 'student' } : w,
      ) ?? null,
    );
    setSavingCauseQid(questionId);
    try {
      await api.put('/student/wrong-book/cause', { body: { questionId, cause } });
      toast(`已标记错因：${ERROR_CAUSE_LABEL[cause]}`, { variant: 'success' });
    } catch (e) {
      setItems(prev);
      toast(errorMessage(e, '保存错因失败，请重试'), { variant: 'error' });
    } finally {
      setSavingCauseQid(null);
    }
  };

  const handleExportWrongBooklet = async () => {
    if (exportingWrongPdf) return;
    setExportingWrongPdf(true);
    try {
      const selectedSub = wrongSubjects.length > 1 ? subjectFilter : null;
      const r = await api.post('/handouts/pdf', {
        body: {
          kind: 'student_wrong_booklet',
          subject: selectedSub || undefined,
          paperSize: wrongPaperSize,
        },
      });
      setWrongPdfResult(r.data);
      toast(`专属错题清册 PDF 已生成（共 ${r.data.pageCount} 页）`, { variant: 'success' });
    } catch (e) {
      toast(errorMessage(e, '导出专属错题清册 PDF 失败，请重试'), { variant: 'error' });
    } finally {
      setExportingWrongPdf(false);
    }
  };

  // ---------------- 速查讲义工坊派生计算 ----------------
  const kpSubjects = useMemo(() => {
    const set = new Set<string>(kpCatalogSubjects);
    for (const it of kpItems ?? []) {
      if (it.subject) set.add(it.subject);
    }
    return ['全部', ...set];
  }, [kpCatalogSubjects, kpItems]);

  const filteredKpItems = useMemo(() => {
    const kw = kpKeyword.trim().toLowerCase();
    return (kpItems ?? []).filter((it) => {
      if (kpSubject !== '全部' && it.subject !== kpSubject) return false;
      if (!kw) return true;
      return (
        it.name.toLowerCase().includes(kw)
        || it.code.toLowerCase().includes(kw)
        || (it.chapter ?? '').toLowerCase().includes(kw)
        || (it.grade ?? '').toLowerCase().includes(kw)
      );
    });
  }, [kpItems, kpSubject, kpKeyword]);

  const selectedKpObjects = useMemo(() => {
    const byId = new Map((kpItems ?? []).map((it) => [it.nodeId, it]));
    return selectedKpIds
      .map((id) => byId.get(id))
      .filter((x): x is StudentKpCatalogItemDto => !!x);
  }, [kpItems, selectedKpIds]);

  const toggleKpSelection = (nodeId: number) => {
    setSelectedKpIds((prev) => {
      if (prev.includes(nodeId)) return prev.filter((id) => id !== nodeId);
      if (prev.length >= MAX_CHEATSHEET_KPS) {
        toast(`单份速查讲义最多选择 ${MAX_CHEATSHEET_KPS} 个核心考点，请先取消部分再添加`);
        return prev;
      }
      return [...prev, nodeId];
    });
  };

  const handlePickWeakKps = () => {
    const weak = (kpItems ?? [])
      .filter((it) => it.mastery != null && it.mastery < 75)
      .sort((a, b) => (a.mastery ?? 100) - (b.mastery ?? 100))
      .slice(0, MAX_CHEATSHEET_KPS)
      .map((it) => it.nodeId);
    if (weak.length === 0) {
      toast('当前暂无掌握度低于 75% 的薄弱考点，可手动勾选想复习的专题');
      return;
    }
    setSelectedKpIds(weak);
    toast(`已自动选入 ${weak.length} 个薄弱核心考点`, { variant: 'success' });
  };

  const handleExportCheatsheet = async () => {
    if (exportingCheatsheet) return;
    if (selectedKpIds.length === 0) {
      toast('请先至少选择 1 个核心考点');
      return;
    }
    setExportingCheatsheet(true);
    try {
      const r = await api.post('/handouts/pdf', {
        body: {
          kind: 'lesson_student_blank',
          kpNodeIds: selectedKpIds,
          paperSize: cheatsheetPaperSize,
        },
      });
      setCheatsheetPdfResult(r.data);
      toast(`速查讲义 PDF 已生成（共 ${r.data.pageCount} 页）`, { variant: 'success' });
    } catch (e) {
      toast(errorMessage(e, '生成速查讲义 PDF 失败，请重试'), { variant: 'error' });
    } finally {
      setExportingCheatsheet(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-[1180px] flex-col gap-5">
      {/* 顶部双模式切换头 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[21px] font-extrabold text-ink">错题复盘与讲义工坊</h2>
          <p className="mt-1 text-[13px] text-ink-2">
            {activeMode === 'wrong'
              ? '按学科与错因深度复盘个人错题，支持双模动态讲题、小启追问及 A4/B5 纸质错题清册导出'
              : '自选 1–10 个核心考点，一键排版生成专属可打印速查讲义与考前复习手册（Typst PDF）'}
          </p>
        </div>

        <div
          className="inline-flex flex-wrap rounded-pill border border-line bg-card p-1 shadow-card"
          role="tablist"
          aria-label="错题与讲义工坊模式切换"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'wrong'}
            onClick={() => switchMode('wrong')}
            className={`min-h-touch rounded-pill px-4 text-[13px] font-semibold transition-all ${
              activeMode === 'wrong'
                ? 'bg-primary text-card shadow-btn-sm'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            📝 错题复盘区
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'cheatsheet'}
            onClick={() => switchMode('cheatsheet')}
            className={`min-h-touch rounded-pill px-4 text-[13px] font-semibold transition-all ${
              activeMode === 'cheatsheet'
                ? 'bg-primary text-card shadow-btn-sm'
                : 'text-ink-2 hover:text-ink'
            }`}
          >
            📄 速查讲义工坊
            {selectedKpIds.length > 0 ? ` (${selectedKpIds.length})` : ''}
          </button>
        </div>
      </div>

      {/* ===================== 模式一：错题复盘区 ===================== */}
      {activeMode === 'wrong' && (
        <div className="flex flex-col gap-4">
          {/* 状态 Tab + 专属错题清册 PDF 导出栏 */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div
                className="inline-flex rounded-pill border border-line bg-card p-1 shadow-card"
                role="tablist"
                aria-label="错题状态筛选"
              >
                {([
                  { key: 'open' as const, label: '待巩固' },
                  { key: 'cleared' as const, label: '已消灭' },
                ]).map((tab) => {
                  const active = statusTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => switchStatusTab(tab.key)}
                      className={`min-h-touch rounded-pill px-4 text-[13px] font-semibold transition-all ${
                        active ? 'bg-primary text-card shadow-btn-sm' : 'text-ink-2 hover:text-ink'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <span className="text-xs font-medium tabular-nums text-ink-2">
                {wrongError
                  ? '加载失败'
                  : items
                    ? statusTab === 'open'
                      ? `共 ${total} 道待巩固 · 复考连续掌握 2 次自动移出`
                      : `共 ${total} 道已消灭错题`
                    : '加载中…'}
              </span>
            </div>

            {statusTab === 'open' && items && currentItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {visibleWrongItems.length > 0 && (
                  <Button
                    variant="primary"
                    className="min-h-touch shrink-0"
                    disabled={allOpenAreSolution || redoingAll}
                    loading={redoingAll}
                    title={allOpenAreSolution ? '解答题暂不支持自动判分重练，请展开解析或查看双模讲题' : undefined}
                    onClick={() => void handleRedoAll()}
                  >
                    ⚡ 一键重练全部
                  </Button>
                )}
                <PaperSizeSwitch
                  value={wrongPaperSize}
                  onChange={setWrongPaperSize}
                  ariaLabel="错题清册纸张规格"
                />
                <Button
                  variant="secondary"
                  className="min-h-touch shrink-0"
                  loading={exportingWrongPdf}
                  onClick={() => void handleExportWrongBooklet()}
                >
                  🖨 导出专属错题清册 PDF
                </Button>
              </div>
            )}
          </div>

          {wrongPdfResult && (
            <HandoutPdfBanner
              result={wrongPdfResult}
              onRegenerate={() => void handleExportWrongBooklet()}
              regenerating={exportingWrongPdf}
              onClose={() => setWrongPdfResult(null)}
            />
          )}

          {wrongError ? (
            <Card>
              <EmptyState
                icon="⚠"
                text="错题本加载失败"
                hint={wrongError}
                action={
                  <Button
                    variant="primary"
                    className="min-h-touch"
                    onClick={() => setWrongReload((n) => n + 1)}
                  >
                    重新加载
                  </Button>
                }
              />
            </Card>
          ) : !items ? (
            <Card><Skeleton className="h-36" lines={4} /></Card>
          ) : currentItems.length === 0 ? (
            <Card>
              {statusTab === 'open' ? (
                <EmptyState
                  icon="✓"
                  text="当前没有待巩固错题"
                  hint="在自适应诊断或典例自测中遇到的薄弱题会自动收录到这里，也可以前往「速查讲义工坊」定制专题复习册"
                  action={
                    <Button variant="primary" className="min-h-touch" onClick={() => switchMode('cheatsheet')}>
                      前往速查讲义工坊 →
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon="🎉"
                  text="还没有已消灭的错题"
                  hint="在待巩固列表持续复盘并在复考中连续做对 2 次，错题将自动归入已消灭档案"
                />
              )}
            </Card>
          ) : (
            <>
              {/* 筛选栏：学科 + 四类错因 + 标签 */}
              <Card>
                <div className="flex flex-col gap-3">
                  {wrongSubjects.length > 1 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-ink-3">学科</span>
                      <FilterChip
                        active={subjectFilter == null}
                        label={`全部 (${currentItems.length})`}
                        onClick={() => {
                          setSubjectFilter(null);
                          setCauseFilter(null);
                          setTagFilter(null);
                        }}
                      />
                      {wrongSubjects.map((s) => (
                        <FilterChip
                          key={s}
                          active={subjectFilter === s}
                          label={`${s} (${currentItems.filter((w) => (w.subject ?? '') === s).length})`}
                          onClick={() => {
                            setSubjectFilter(subjectFilter === s ? null : s);
                            setCauseFilter(null);
                            setTagFilter(null);
                          }}
                        />
                      ))}
                    </div>
                  )}

                  {statusTab === 'open' && (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-ink-3">错因</span>
                        <FilterChip
                          active={causeFilter == null}
                          label={`全部 (${bySubject.length})`}
                          onClick={() => setCauseFilter(null)}
                        />
                        {ERROR_CAUSES.map((c) => (
                          <FilterChip
                            key={c.key}
                            active={causeFilter === c.key}
                            label={`${c.label} (${causeCounts[c.key]})`}
                            onClick={() => setCauseFilter(causeFilter === c.key ? null : c.key)}
                          />
                        ))}
                      </div>

                      {tagCounts.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-ink-3">标签</span>
                          <FilterChip
                            active={tagFilter == null}
                            label={`全部 (${bySubject.length})`}
                            onClick={() => setTagFilter(null)}
                          />
                          {tagCounts.map(([tag, cnt]) => (
                            <FilterChip
                              key={tag}
                              active={tagFilter === tag}
                              label={`${tag} (${cnt})`}
                              onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
                            />
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </Card>

              {/* 错题列表 */}
              <div className="flex flex-col gap-3.5">
                {visibleWrongItems.length === 0 ? (
                  <Card>
                    <EmptyState
                      icon="🔍"
                      text="当前筛选条件下没有错题"
                      hint="点击下方按钮清空错因或标签筛选查看全部"
                      action={
                        <Button
                          className="min-h-touch"
                          onClick={() => {
                            setSubjectFilter(null);
                            setCauseFilter(null);
                            setTagFilter(null);
                          }}
                        >
                          重置筛选
                        </Button>
                      }
                    />
                  </Card>
                ) : (
                  visibleWrongItems.map((item) => (
                    <StudioWrongItemCard
                      key={item.id}
                      item={item}
                      subjectLabel={wrongSubjects.length > 1 ? item.subject : undefined}
                      onSelectCause={statusTab === 'open' ? handleSelectCause : undefined}
                      savingCause={savingCauseQid === item.questionId}
                      onRedoItem={statusTab === 'open' ? (w) => void handleRedoSingle(w) : undefined}
                      redoing={redoingItemId === item.id}
                      onOpenExplainer={(qid) => setExplainerQid(qid)}
                      onAskTutor={(w) =>
                        setTutorCtx({
                          questionId: w.questionId,
                          title: `错题答疑 · ${w.errorTags[0] ?? w.subject}`,
                          subtitle: w.stemLatex,
                        })
                      }
                      onAskSelection={(w, text) =>
                        setTutorCtx({
                          questionId: w.questionId,
                          title: `错题答疑 · ${w.errorTags[0] ?? w.subject}`,
                          subtitle: w.stemLatex,
                          quotedSelection: text,
                          initialPrompt: `请针对这道错题里的这段内容给我思路提示（先不给最终答案）：「${text}」`,
                        })
                      }
                    />
                  ))
                )}
              </div>

              {/* 分页条 */}
              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card px-4 py-2.5 shadow-card">
                  <span className="text-xs tabular-nums text-ink-2">
                    第 {page} / {totalPages} 页 · 共 {total} 道
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      className="min-h-touch"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      ← 上一页
                    </Button>
                    <Button
                      className="min-h-touch"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      下一页 →
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ===================== 模式二：速查讲义 / 复习册工坊 ===================== */}
      {activeMode === 'cheatsheet' && (
        <div className="flex flex-col gap-4">
          {cheatsheetPdfResult && (
            <HandoutPdfBanner
              result={cheatsheetPdfResult}
              onRegenerate={() => void handleExportCheatsheet()}
              regenerating={exportingCheatsheet}
              onClose={() => setCheatsheetPdfResult(null)}
            />
          )}

          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            {/* 左侧：考点挑选区 */}
            <Card
              title="1. 挑选核心考点（1–10 个）"
              extra={
                <Button
                  className="!min-h-0 !px-3 !py-1.5 !text-xs"
                  disabled={!kpItems || kpItems.length === 0}
                  onClick={handlePickWeakKps}
                >
                  ⚡ 一键选入薄弱考点
                </Button>
              }
            >
              {/* 学科 + 搜索 */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {kpSubjects.map((s) => (
                    <FilterChip
                      key={s}
                      active={kpSubject === s}
                      label={s}
                      onClick={() => setKpSubject(s)}
                    />
                  ))}
                </div>
                <input
                  type="search"
                  value={kpKeyword}
                  aria-label="筛选速查讲义知识点"
                  placeholder="搜考点名称、编码或章节…"
                  onChange={(e) => setKpKeyword(e.target.value)}
                  className="min-h-touch w-full rounded-[10px] border-[1.5px] border-line bg-bg/50 px-3.5 text-[13px] text-ink outline-none transition-all focus:border-primary focus:bg-card sm:w-[240px]"
                />
              </div>

              {kpError ? (
                <EmptyState
                  icon="⚠"
                  text="知识点目录加载失败"
                  hint={kpError}
                  action={
                    <Button
                      variant="primary"
                      className="min-h-touch"
                      onClick={() => setKpReload((n) => n + 1)}
                    >
                      重新加载
                    </Button>
                  }
                />
              ) : !kpItems ? (
                <Skeleton className="h-48" lines={5} />
              ) : filteredKpItems.length === 0 ? (
                <EmptyState
                  icon="📚"
                  text="没有找到匹配的知识点"
                  hint="尝试切换学科或清空关键词检索"
                />
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
                    <span className="tabular-nums">
                      共匹配 <b className="text-ink">{filteredKpItems.length}</b> 个叶子考点
                      {filteredKpItems.length > kpVisibleLimit ? `（当前展示前 ${kpVisibleLimit} 个）` : ''}
                    </span>
                    {kpKeyword.trim() !== '' && (
                      <button
                        type="button"
                        onClick={() => setKpKeyword('')}
                        className="font-semibold text-primary hover:underline"
                      >
                        清空关键词
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {filteredKpItems.slice(0, kpVisibleLimit).map((kp) => {
                      const checked = selectedKpIds.includes(kp.nodeId);
                      const disabled = !checked && selectedKpIds.length >= MAX_CHEATSHEET_KPS;
                      return (
                        <div
                          key={kp.nodeId}
                          className={`flex flex-col justify-between gap-2.5 rounded-md border-[1.5px] p-3.5 transition-all ${
                            checked
                              ? 'border-primary bg-primary-soft/60 shadow-card'
                              : 'border-line bg-bg/40 hover:border-ink-3 hover:bg-card'
                          }`}
                        >
                          <button
                            type="button"
                            aria-pressed={checked}
                            disabled={disabled}
                            onClick={() => toggleKpSelection(kp.nodeId)}
                            className="flex w-full items-start gap-2.5 text-left disabled:cursor-not-allowed disabled:opacity-55"
                          >
                            <span
                              aria-hidden
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border text-xs font-bold ${
                                checked
                                  ? 'border-primary bg-primary text-card'
                                  : 'border-line bg-card text-transparent'
                              }`}
                            >
                              ✓
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Tag tone={kp.subject === '数学' ? 'primary' : kp.subject === '物理' ? 'violet' : 'green'}>
                                  {kp.subject}
                                </Tag>
                                {kp.grade && <Tag tone="gray">{kp.grade}</Tag>}
                                {kp.mastery != null && (
                                  <Tag tone={kp.mastery < 60 ? 'red' : kp.mastery < 80 ? 'orange' : 'green'}>
                                    掌握 {kp.mastery}%
                                  </Tag>
                                )}
                              </div>
                              <div className="mt-1.5 text-[14px] font-extrabold text-ink">{kp.name}</div>
                              <div className="mt-0.5 truncate text-xs text-ink-3">
                                {kp.code}{kp.chapter ? ` · ${kp.chapter}` : ''}
                              </div>
                            </div>
                          </button>

                          <div className="flex items-center justify-between border-t border-line/70 pt-2 text-xs">
                            <span className="text-ink-3">
                              {kp.stars ? '★'.repeat(Math.min(5, kp.stars)) : '核心考点'}
                            </span>
                            <Link
                              to={`/kp/${kp.nodeId}`}
                              className="font-semibold text-primary hover:underline"
                            >
                              预览考点 →
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {filteredKpItems.length > kpVisibleLimit && (
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      <Button
                        className="min-h-touch"
                        onClick={() => setKpVisibleLimit((n) => n + 60)}
                      >
                        加载更多（剩余 {filteredKpItems.length - kpVisibleLimit} 个）
                      </Button>
                      <Button
                        className="min-h-touch"
                        onClick={() => setKpVisibleLimit(filteredKpItems.length)}
                      >
                        显示全部
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </Card>

            {/* 右侧：排版与一键生成栏 */}
            <Card
              title="2. 速查讲义配置与导出"
              extra={
                <span className="tabular-nums font-bold text-primary">
                  {selectedKpIds.length} / {MAX_CHEATSHEET_KPS}
                </span>
              }
            >
              <div className="flex flex-col gap-4">
                <p className="text-xs leading-5 text-ink-2">
                  将选中的核心考点自动汇编为「公式定义 + 易错对比 + 留白自测母题」出版级纸质速查讲义，打印即可考前速览。
                </p>

                {/* 已选考点清单 */}
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-bold text-ink-2">
                    <span>已选核心考点</span>
                    {selectedKpIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedKpIds([])}
                        className="text-xs font-semibold text-red hover:underline"
                      >
                        清空已选
                      </button>
                    )}
                  </div>

                  {selectedKpObjects.length === 0 ? (
                    <div className="rounded-md border border-dashed border-line bg-bg/50 px-3 py-5 text-center text-xs text-ink-3">
                      请从左侧勾选 1–{MAX_CHEATSHEET_KPS} 个核心考点
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedKpObjects.map((kp) => (
                        <span
                          key={kp.nodeId}
                          className="inline-flex items-center gap-1.5 rounded-pill border border-primary/35 bg-primary-soft px-3 py-1 text-xs font-semibold text-primary"
                        >
                          <span className="max-w-[180px] truncate">{kp.name}</span>
                          <button
                            type="button"
                            aria-label={`移除 ${kp.name}`}
                            onClick={() => toggleKpSelection(kp.nodeId)}
                            className="text-primary/70 hover:text-red"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* 纸张规格 */}
                <div className="border-t border-line pt-3.5">
                  <div className="mb-2 text-xs font-bold text-ink-2">打印纸张规格</div>
                  <div className="flex items-center justify-between gap-2">
                    <PaperSizeSwitch
                      value={cheatsheetPaperSize}
                      onChange={setCheatsheetPaperSize}
                      ariaLabel="速查讲义纸张规格"
                    />
                    <span className="text-xs text-ink-3">
                      {cheatsheetPaperSize === 'A4' ? '桌面精读 / 活页装订' : '便携速查手册'}
                    </span>
                  </div>
                </div>

                {/* 生成按钮 */}
                <Button
                  variant="primary"
                  block
                  className="min-h-touch"
                  disabled={selectedKpIds.length === 0 || exportingCheatsheet}
                  loading={exportingCheatsheet}
                  onClick={() => void handleExportCheatsheet()}
                >
                  🖨 生成专属速查讲义 PDF
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* 双模动态讲题弹窗 & 小启 AI 伴学抽屉 */}
      <QuestionExplainerModal
        questionId={explainerQid}
        onClose={() => setExplainerQid(null)}
      />
      <AiTutorDrawer
        open={tutorCtx != null}
        context={tutorCtx}
        onClose={() => setTutorCtx(null)}
      />
    </div>
  );
}
