/**
 * 智学工坊 · Graph-CAT 诊断星图与根源断点报告页（/review/diagnosis/:sessionId/report）
 * - 综合诊断概览（学科、答题数、正确率、综合掌握度评估）
 * - 🚨 根源前置断点溯源链（根源节点与受牵连下游节点均可直达 `/kp/:nodeId`）
 * - 🧭 优先提分学习处方（全站直达 `/kp/:nodeId`）
 * - 🌟 已检测知识点四级掌握星图（过滤 untested 未测节点，每张卡片直达 `/kp/:nodeId`）
 * - 右上角支持 A4/B5 一键导出诊断报告 PDF（POST /handouts/pdf）并通过 <HandoutPdfBanner /> 展示
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type {
  DiagnosisNodeStateDto,
  DiagnosisReportDto,
  HandoutPaperSize,
  HandoutPdfResultDto,
  MasteryBand,
} from '@jingyun/contracts';
import {
  Button,
  Card,
  EmptyState,
  ProgressBar,
  Skeleton,
  StatCard,
  Tag,
  TexText,
  useToast,
} from '@jingyun/ui';
import { api, errorMessage } from '../../api';
import { HandoutPdfBanner } from '../../components/HandoutPdfBanner';

type TestedBand = Exclude<MasteryBand, 'untested'>;

const BAND_META: Record<TestedBand, {
  label: string;
  tone: 'green' | 'primary' | 'orange' | 'red';
  boxClass: string;
  barTone: 'green' | 'primary' | 'orange' | 'red';
}> = {
  mastered: {
    label: '掌握',
    tone: 'green',
    boxClass: 'border-green/35 bg-green-soft/40',
    barTone: 'green',
  },
  partial: {
    label: '熟悉',
    tone: 'primary',
    boxClass: 'border-primary/35 bg-primary-soft/40',
    barTone: 'primary',
  },
  weak: {
    label: '薄弱',
    tone: 'orange',
    boxClass: 'border-orange/35 bg-orange-soft/40',
    barTone: 'orange',
  },
  gap: {
    label: '断点',
    tone: 'red',
    boxClass: 'border-red/35 bg-red-soft/40',
    barTone: 'red',
  },
};

const BAND_ORDER: TestedBand[] = ['gap', 'weak', 'partial', 'mastered'];

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec} 秒`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s > 0 ? `${m} 分 ${s} 秒` : `${m} 分钟`;
}

export function DiagnosisReportPage() {
  const { sessionId: sessionIdStr } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const sessionId = Number(sessionIdStr);

  const [report, setReport] = useState<DiagnosisReportDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [bandFilter, setBandFilter] = useState<TestedBand | 'all'>('all');
  const [paperSize, setPaperSize] = useState<HandoutPaperSize>('A4');
  const [exporting, setExporting] = useState(false);
  const [pdfResult, setPdfResult] = useState<HandoutPdfResultDto | null>(null);

  useEffect(() => {
    if (!Number.isFinite(sessionId) || sessionId <= 0) {
      setError('无效的诊断报告编号');
      return;
    }
    let alive = true;
    setReport(null);
    setError(null);
    setPdfResult(null);
    api.get('/student/diagnosis/sessions/{id}/report', { params: { id: sessionId } })
      .then((r) => {
        if (alive) setReport(r.data);
      })
      .catch((e) => {
        if (alive) setError(errorMessage(e, '诊断报告加载失败，请重试'));
      });
    return () => { alive = false; };
  }, [sessionId, reload]);

  const testedNodes = useMemo(
    () =>
      (report?.nodes ?? []).filter(
        (n): n is DiagnosisNodeStateDto & { band: TestedBand } => n.band !== 'untested',
      ),
    [report],
  );

  const untestedCount = (report?.nodes.length ?? 0) - testedNodes.length;

  const bandCounts = useMemo(() => {
    const counts: Record<TestedBand, number> = { mastered: 0, partial: 0, weak: 0, gap: 0 };
    for (const n of testedNodes) {
      counts[n.band] += 1;
    }
    return counts;
  }, [testedNodes]);

  const visibleNodes = useMemo(() => {
    if (bandFilter === 'all') return testedNodes;
    return testedNodes.filter((n) => n.band === bandFilter);
  }, [testedNodes, bandFilter]);

  const handleExportPdf = async () => {
    if (!report || exporting) return;
    setExporting(true);
    try {
      const r = await api.post('/handouts/pdf', {
        body: {
          kind: 'diagnosis_report',
          diagnosisSessionId: report.sessionId,
          paperSize,
        },
      });
      setPdfResult(r.data);
      toast(`诊断报告 PDF 已生成（共 ${r.data.pageCount} 页）`, { variant: 'success' });
    } catch (e) {
      toast(errorMessage(e, '导出诊断报告 PDF 失败，请重试'), { variant: 'error' });
    } finally {
      setExporting(false);
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-[1040px]">
        <div className="mb-4">
          <Button className="min-h-touch" onClick={() => navigate('/review?tab=diagnosis')}>
            ← 返回诊断中心
          </Button>
        </div>
        <Card>
          <EmptyState
            icon="⚠"
            text="诊断报告加载失败"
            hint={error}
            action={
              <Button variant="primary" className="min-h-touch" onClick={() => setReload((n) => n + 1)}>
                重新加载
              </Button>
            }
          />
        </Card>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="mx-auto flex max-w-[1040px] flex-col gap-4">
        <Skeleton className="h-24" lines={2} />
        <Skeleton className="h-44" lines={4} />
        <Skeleton className="h-56" lines={4} />
      </div>
    );
  }

  const correctRate = report.answeredCount > 0
    ? Math.round((report.correctCount / report.answeredCount) * 100)
    : 0;

  return (
    <div className="mx-auto flex max-w-[1060px] flex-col gap-5">
      {/* 顶栏标题与 PDF 导出 */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Button className="min-h-touch !px-3" onClick={() => navigate('/review?tab=diagnosis')}>
              ← 返回诊断中心
            </Button>
            <Tag tone="primary">{report.subject}</Tag>
            {report.scope.grade && <Tag tone="gray">{report.scope.grade}</Tag>}
            {report.scope.chapter && <Tag tone="gray">{report.scope.chapter}</Tag>}
          </div>
          <h2 className="text-[22px] font-extrabold text-ink">
            {report.subject} · Graph-CAT 知识断点星图报告
          </h2>
          <p className="mt-1 text-[13px] text-ink-2">
            学习者：{report.studentName} · 本次精准检测了 {testedNodes.length} 个核心与关联先修考点
            {untestedCount > 0 ? `（其余 ${untestedCount} 个未触达节点暂不计入评估）` : ''}
            {' '}· 摸底用时 {formatDuration(report.totalDurationSec)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-pill border border-line bg-card p-0.5" role="group" aria-label="报告纸张规格">
            {(['A4', 'B5'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                aria-pressed={paperSize === sz}
                onClick={() => setPaperSize(sz)}
                className={`min-h-touch rounded-pill px-3 text-xs font-semibold transition-all ${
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
            variant="primary"
            className="min-h-touch shrink-0"
            loading={exporting}
            onClick={() => void handleExportPdf()}
          >
            🖨 导出诊断报告 PDF
          </Button>
        </div>
      </div>

      {/* PDF 导出结果条 */}
      {pdfResult && (
        <HandoutPdfBanner
          result={pdfResult}
          onRegenerate={() => void handleExportPdf()}
          regenerating={exporting}
          onClose={() => setPdfResult(null)}
        />
      )}

      {/* 核心看板 1：综合诊断概览 */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard
          ribbon="primary"
          label="诊断学科"
          value={report.subject}
          delta={`已测 ${testedNodes.length} / 范围 ${report.scope.candidateNodeCount} 节点`}
        />
        <StatCard
          ribbon="violet"
          label="探测题数"
          value={`${report.answeredCount} / ${report.scope.maxQuestions} 题`}
          delta={report.answeredCount < report.scope.maxQuestions ? '已提前二分收敛' : '完成全量探测'}
        />
        <StatCard
          ribbon="green"
          label="答题正确率"
          value={`${correctRate}%`}
          delta={`答对 ${report.correctCount} 题`}
          deltaTone="up"
        />
        <StatCard
          ribbon={report.overallScore >= 80 ? 'green' : report.overallScore >= 60 ? 'primary' : 'orange'}
          label="掌握度评估"
          value={`${report.overallScore}%`}
          delta={report.rootGaps.length > 0 ? `定位 ${report.rootGaps.length} 处根源断点` : '未发现明显断点'}
        />
      </div>

      {/* 核心看板 2：🚨 根源前置断点溯源链 */}
      <Card
        title="🚨 根源前置断点溯源链"
        extra={report.rootGaps.length > 0 ? `共锁定 ${report.rootGaps.length} 处根源断点` : '链路稳固'}
      >
        {report.rootGaps.length === 0 ? (
          <div className="rounded-md border border-green/40 bg-green-soft/60 px-4 py-3 text-[13.5px] font-semibold text-green">
            ✓ 本次图谱二分摸底未发现根源前置断点，各基础考点支撑良好！
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            {report.rootGaps.map((gap) => (
              <div
                key={gap.rootNodeId}
                className="rounded-lg border-[1.5px] border-red/40 bg-red-soft/50 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag tone="red">根源断点</Tag>
                    <Link
                      to={`/kp/${gap.rootNodeId}`}
                      className="text-[15px] font-extrabold text-ink underline-offset-4 hover:text-primary hover:underline"
                    >
                      {gap.rootCode} · {gap.rootName}
                    </Link>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag tone="red">掌握度评估 {gap.prob}%</Tag>
                    <Link
                      to={`/kp/${gap.rootNodeId}`}
                      className="min-h-touch inline-flex items-center rounded-pill border border-red/40 bg-card px-3.5 text-xs font-bold text-red transition-all hover:border-red hover:bg-red hover:text-card"
                    >
                      立即攻克该断点 →
                    </Link>
                  </div>
                </div>

                {gap.affectedNodes.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-ink-2">受其牵连的下游考点：</span>
                    {gap.affectedNodes.map((an, idx) => (
                      <span key={an.nodeId} className="inline-flex items-center gap-1.5">
                        {idx > 0 && <span className="text-ink-3" aria-hidden>→</span>}
                        <Link
                          to={`/kp/${an.nodeId}`}
                          className="rounded-pill border border-orange/40 bg-orange-soft px-2.5 py-0.5 font-semibold text-orange transition-colors hover:border-orange hover:bg-orange hover:text-card"
                        >
                          {an.code} · {an.name}
                        </Link>
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 rounded-md bg-card/85 px-3.5 py-2.5 text-[13px] leading-6 text-ink-2">
                  <span className="font-bold text-ink">溯源归因：</span>
                  <TexText src={gap.reason} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* 核心看板 3：🧭 优先提分学习处方（全部直达 /kp/:nodeId） */}
      <Card
        title="🧭 优先提分学习处方（按先修拓扑顺序）"
        extra={report.recommendedPath.length > 0 ? `共 ${report.recommendedPath.length} 个推荐补强考点` : undefined}
      >
        {report.recommendedPath.length === 0 ? (
          <EmptyState icon="🎉" text="当前无需额外补强处方" hint="继续保持日常练习与 FSRS 记忆闪卡巩固即可" />
        ) : (
          <div className="flex flex-col gap-3">
            {report.recommendedPath.map((item) => (
              <div
                key={item.nodeId}
                className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-line bg-bg/50 p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-pill bg-primary text-xs font-extrabold text-card">
                      {item.seq}
                    </span>
                    <Link
                      to={`/kp/${item.nodeId}`}
                      className="text-[14.5px] font-extrabold text-ink hover:text-primary hover:underline"
                    >
                      {item.code} · {item.name}
                    </Link>
                    <Tag tone={item.prob < 40 ? 'red' : item.prob < 60 ? 'orange' : 'primary'}>
                      掌握度评估 {item.prob}%
                    </Tag>
                  </div>
                  <div className="mt-2 max-w-[360px]">
                    <ProgressBar value={item.prob} />
                  </div>
                </div>

                {item.hasDualLesson ? (
                  <Link
                    to={`/kp/${item.nodeId}`}
                    className="min-h-touch inline-flex shrink-0 items-center justify-center rounded-[10px] border-[1.5px] border-primary bg-primary px-4 py-2 text-[13px] font-semibold text-card shadow-btn-sm transition-all hover:bg-primary-deep"
                  >
                    🎬 去学双模精讲课
                  </Link>
                ) : (
                  <Link
                    to={`/kp/${item.nodeId}`}
                    className="min-h-touch inline-flex shrink-0 items-center justify-center rounded-[10px] border-[1.5px] border-primary/40 bg-primary-soft px-4 py-2 text-[13px] font-semibold text-primary transition-all hover:border-primary"
                  >
                    📖 去学核心考点与经典母题
                  </Link>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* 核心看板 4：🌟 已检测知识点四级掌握星图 */}
      <Card
        title="🌟 知识点四级掌握度评估星图"
        extra={`已精准检测 ${testedNodes.length} 个核心考点`}
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={bandFilter === 'all'}
            onClick={() => setBandFilter('all')}
            className={`min-h-touch rounded-pill border-[1.5px] px-4 text-xs font-semibold transition-all ${
              bandFilter === 'all'
                ? 'border-primary bg-primary text-card shadow-btn-sm'
                : 'border-line bg-card text-ink-2 hover:border-ink-3'
            }`}
          >
            全部 ({testedNodes.length})
          </button>
          {BAND_ORDER.map((band) => {
            const meta = BAND_META[band];
            const active = bandFilter === band;
            return (
              <button
                key={band}
                type="button"
                aria-pressed={active}
                onClick={() => setBandFilter(active ? 'all' : band)}
                className={`min-h-touch rounded-pill border-[1.5px] px-4 text-xs font-semibold transition-all ${
                  active
                    ? 'border-primary bg-primary text-card shadow-btn-sm'
                    : 'border-line bg-card text-ink-2 hover:border-ink-3'
                }`}
              >
                {meta.label} ({bandCounts[band]})
              </button>
            );
          })}
        </div>

        {visibleNodes.length === 0 ? (
          <EmptyState icon="🌟" text="该等级下暂无知识点" hint="可点击「全部」查看本次检测的全部知识点掌握度评估" />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {visibleNodes.map((node) => {
              const meta = BAND_META[node.band];
              return (
                <Link
                  key={node.nodeId}
                  to={`/kp/${node.nodeId}`}
                  className={`flex flex-col justify-between gap-2.5 rounded-md border p-4 transition-all hover:border-primary hover:shadow-card ${meta.boxClass}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-ink-3">{node.code}</div>
                      <div className="mt-0.5 text-[14px] font-extrabold text-ink">{node.name}</div>
                      {node.chapter && (
                        <div className="mt-0.5 text-xs text-ink-2">{node.chapter}</div>
                      )}
                    </div>
                    <Tag tone={meta.tone} className="shrink-0">{meta.label}</Tag>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-ink-2">
                        {node.testedDirect ? '🎯 直接实测' : '🔗 先修链路推算'}
                      </span>
                      <span className="font-extrabold tabular-nums text-ink">掌握度 {node.prob}%</span>
                    </div>
                    <ProgressBar value={node.prob} tone={meta.barTone} />
                    <div className="mt-2 text-right text-[11px] font-semibold text-primary">
                      进入知识点学习台 →
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Card>

      {/* 探测轨迹记录 */}
      {report.history.length > 0 && (
        <Card title="本次自适应探测轨迹" extra={`${report.history.length} 步收敛`}>
          <div className="flex flex-col gap-2">
            {report.history.map((h) => (
              <div
                key={h.step}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-bg/40 px-3.5 py-2.5 text-[13px]"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Tag tone="gray">第 {h.step} 步</Tag>
                  <Link
                    to={`/kp/${h.kpNodeId}`}
                    className="font-semibold text-ink hover:text-primary hover:underline"
                  >
                    {h.kpCode} · {h.kpName}
                  </Link>
                </div>
                <div className="flex items-center gap-2">
                  {h.timeSpentSec != null && (
                    <span className="text-xs tabular-nums text-ink-3">{h.timeSpentSec}s</span>
                  )}
                  <Tag tone={h.isCorrect ? 'green' : h.skipped ? 'orange' : 'red'}>
                    {h.isCorrect ? '✓ 回答正确' : h.skipped ? '跳过（待巩固）' : '✕ 回答错误'}
                  </Tag>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
