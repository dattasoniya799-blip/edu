/**
 * Graph-CAT 诊断星图与根源断点报告页（/diagnosis/:sessionId/report）
 * - 综合诊断概览（学科、答题数、正确率、综合掌握评分）
 * - 🚨 根源前置断点溯源链（rootGaps）
 * - 🧭 优先提分学习处方（recommendedPath，hasDualLesson 直跳 /kp/:nodeId）
 * - 🌟 全范围知识点四级掌握星图（掌握 green / 熟悉 primary / 薄弱 orange / 断点 red）
 * - 右上角一键导出诊断报告 PDF（POST /handouts/pdf）
 */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type {
  DiagnosisReportDto,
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

const BAND_META: Record<MasteryBand, {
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

const BAND_ORDER: MasteryBand[] = ['gap', 'weak', 'partial', 'mastered'];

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
  const [bandFilter, setBandFilter] = useState<MasteryBand | 'all'>('all');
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

  const bandCounts = useMemo(() => {
    const counts: Record<MasteryBand, number> = { mastered: 0, partial: 0, weak: 0, gap: 0 };
    for (const n of report?.nodes ?? []) {
      counts[n.band] += 1;
    }
    return counts;
  }, [report]);

  const visibleNodes = useMemo(() => {
    const list = report?.nodes ?? [];
    if (bandFilter === 'all') return list;
    return list.filter((n) => n.band === bandFilter);
  }, [report, bandFilter]);

  const handleExportPdf = async () => {
    if (!report || exporting) return;
    setExporting(true);
    try {
      const r = await api.post('/handouts/pdf', {
        body: {
          kind: 'diagnosis_report',
          diagnosisSessionId: report.sessionId,
          paperSize: 'A4',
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
          <Button className="min-h-touch" onClick={() => navigate('/diagnosis')}>← 返回知识摸底</Button>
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
            <Button className="min-h-touch !px-3" onClick={() => navigate('/diagnosis')}>
              ← 返回知识摸底
            </Button>
            <Tag tone="primary">{report.subject}</Tag>
            {report.scope.grade && <Tag tone="gray">{report.scope.grade}</Tag>}
            {report.scope.chapter && <Tag tone="gray">{report.scope.chapter}</Tag>}
          </div>
          <h2 className="text-[22px] font-extrabold text-ink">
            {report.subject} · Graph-CAT 知识断点星图报告
          </h2>
          <p className="mt-1 text-[13px] text-ink-2">
            学生：{report.studentName} · 覆盖 {report.scope.candidateNodeCount} 个图谱节点 · 摸底用时 {formatDuration(report.totalDurationSec)}
          </p>
        </div>

        <Button
          variant="primary"
          className="min-h-touch shrink-0"
          loading={exporting}
          onClick={handleExportPdf}
        >
          🖨 导出诊断报告 PDF
        </Button>
      </div>

      {/* PDF 导出结果条 */}
      {pdfResult && (
        <HandoutPdfBanner result={pdfResult} onClose={() => setPdfResult(null)} />
      )}

      {/* 核心看板 1：综合诊断概览 */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard ribbon="primary" label="诊断学科" value={report.subject} delta={`范围：${report.scope.candidateNodeCount} 节点`} />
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
          label="综合掌握评分"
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
            ✓ 本次图谱二分摸底未发现根源前置断点，各基础知识点支撑良好！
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
                    <span className="text-[15px] font-extrabold text-ink">
                      {gap.rootCode} · {gap.rootName}
                    </span>
                  </div>
                  <Tag tone="red">后验掌握概率 {gap.prob}%</Tag>
                </div>

                {gap.affectedNodes.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-ink-2">受其牵连的下游节点：</span>
                    {gap.affectedNodes.map((an, idx) => (
                      <span key={an.nodeId} className="inline-flex items-center gap-1.5">
                        {idx > 0 && <span className="text-ink-3" aria-hidden>→</span>}
                        <span className="rounded-pill border border-orange/40 bg-orange-soft px-2.5 py-0.5 font-semibold text-orange">
                          {an.code} · {an.name}
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 rounded-md bg-card/80 px-3.5 py-2.5 text-[13px] leading-6 text-ink-2">
                  <span className="font-bold text-ink">溯源归因：</span>
                  <TexText src={gap.reason} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* 核心看板 3：🧭 优先提分学习处方 */}
      <Card
        title="🧭 优先提分学习处方（按拓扑先修顺序）"
        extra={report.recommendedPath.length > 0 ? `共 ${report.recommendedPath.length} 个推荐补强节点` : undefined}
      >
        {report.recommendedPath.length === 0 ? (
          <EmptyState icon="🎉" text="当前无需额外补强处方" hint="继续保持日常练习与 FSRS 记忆复考即可" />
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
                    <span className="text-[14.5px] font-extrabold text-ink">
                      {item.code} · {item.name}
                    </span>
                    <Tag tone={item.prob < 40 ? 'red' : item.prob < 60 ? 'orange' : 'primary'}>
                      当前掌握 {item.prob}%
                    </Tag>
                  </div>
                  <div className="mt-2 max-w-[360px]">
                    <ProgressBar value={item.prob} />
                  </div>
                </div>

                {item.hasDualLesson ? (
                  <Button
                    variant="primary"
                    className="min-h-touch shrink-0"
                    onClick={() => navigate(`/kp/${item.nodeId}`)}
                  >
                    🎬 立即学双模课
                  </Button>
                ) : (
                  <Tag tone="gray">双模精讲备课中</Tag>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* 核心看板 4：🌟 全范围知识点四级掌握星图 */}
      <Card title="🌟 全范围知识点四级掌握星图" extra={`共 ${report.nodes.length} 个节点`}>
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
            全部 ({report.nodes.length})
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

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {visibleNodes.map((node) => {
            const meta = BAND_META[node.band];
            return (
              <div
                key={node.nodeId}
                className={`flex flex-col justify-between gap-2.5 rounded-md border p-4 ${meta.boxClass}`}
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
                      {node.testedDirect ? '🎯 直接实测' : '🔗 图谱传播推算'}
                    </span>
                    <span className="font-extrabold tabular-nums text-ink">{node.prob}%</span>
                  </div>
                  <ProgressBar value={node.prob} tone={meta.barTone} />
                </div>
              </div>
            );
          })}
        </div>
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
                  <span className="font-semibold text-ink">{h.kpCode} · {h.kpName}</span>
                </div>
                <div className="flex items-center gap-2">
                  {h.timeSpentSec != null && (
                    <span className="text-xs tabular-nums text-ink-3">{h.timeSpentSec}s</span>
                  )}
                  <Tag tone={h.isCorrect ? 'green' : 'red'}>
                    {h.isCorrect ? '✓ 回答正确' : '✕ 回答错误'}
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
