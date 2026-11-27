import { useEffect, useMemo, useState } from 'react';
import type {
  DiagnosisReportDto,
  DiagnosisSessionSummaryDto,
  HandoutPdfResultDto,
  MasteryBand,
} from '@jingyun/contracts';
import {
  Button,
  Card,
  EmptyState,
  Modal,
  Skeleton,
  Tag,
  TexText,
  useToast,
  type TagTone,
} from '@jingyun/ui';
import { api } from '../../../api';
import { fmtDateTime } from '../../course/lib/format';

const BAND_META: Record<
  MasteryBand,
  { label: string; tone: TagTone; cardCls: string; textCls: string }
> = {
  mastered: {
    label: '已掌握',
    tone: 'green',
    cardCls: 'border-green bg-green-soft',
    textCls: 'text-green',
  },
  partial: {
    label: '待巩固',
    tone: 'primary',
    cardCls: 'border-primary bg-primary-soft',
    textCls: 'text-primary',
  },
  weak: {
    label: '偏弱',
    tone: 'orange',
    cardCls: 'border-orange bg-orange-soft',
    textCls: 'text-orange',
  },
  gap: {
    label: '前置断点',
    tone: 'red',
    cardCls: 'border-red bg-red-soft',
    textCls: 'text-red',
  },
  untested: {
    label: '未抽测',
    tone: 'gray',
    cardCls: 'border-line bg-bg',
    textCls: 'text-ink-3',
  },
};

const BAND_ORDER: MasteryBand[] = ['mastered', 'partial', 'weak', 'gap'];

export function HandoutResultBanner({
  result,
  label,
}: {
  result: HandoutPdfResultDto;
  label: string;
}) {
  return (
    <div
      data-testid={`pdf-result-${result.kind}`}
      className="flex flex-col gap-2.5 rounded-md border border-green bg-green-soft px-4 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Tag tone="green">{label}</Tag>
          <span className="text-[13px] font-bold text-ink">{result.filename}</span>
        </div>
        <span className="text-[12px] font-semibold tabular-nums text-ink-2">
          共 {result.pageCount} 页 · {result.paperSize}
        </span>
      </div>
      {result.degraded && (
        <div
          role="status"
          data-testid="handout-degraded-notice"
          className="rounded-md border border-orange bg-orange-soft px-3 py-2 text-[12px] leading-relaxed text-ink"
        >
          <span className="font-semibold text-orange">温和提示：</span>
          个别复杂公式已自动采用安全降级排版，不影响整体讲义打印与作答
          {result.degradedQuestionIds && result.degradedQuestionIds.length > 0
            ? `（涉及题号：#${result.degradedQuestionIds.join('、#')}）`
            : ''}
          。
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-card px-3 py-2">
        <div className="flex flex-col gap-0.5 text-[12px] text-ink-2">
          <div>
            四角定位二维码锚点号：
            <code className="ml-1 rounded bg-bg px-1.5 py-0.5 font-mono text-[12px] font-bold text-ink">
              {result.qrAnchorCode}
            </code>
          </div>
          <span className="text-[11px] text-ink-3">下载链接有效期 10 分钟，过期后可重新点击生成</span>
        </div>
        <a
          href={result.downloadUrl}
          target="_blank"
          rel="noopener noreferrer"
          download={result.filename}
          className="inline-flex items-center gap-1.5 rounded-[10px] border-[1.5px] border-primary bg-primary px-3 py-1.5 text-[12.5px] font-semibold text-card shadow-btn-sm transition-colors hover:bg-primary-deep"
        >
          📥 打开 / 下载 PDF
        </a>
      </div>
    </div>
  );
}

export interface StudentDiagnosisPanelProps {
  studentId: number;
  studentName: string;
  sessions: DiagnosisSessionSummaryDto[];
  sessionsLoading: boolean;
  sessionsError: boolean;
  onRetrySessions: () => void;
}

export function StudentDiagnosisPanel({
  studentId,
  studentName,
  sessions,
  sessionsLoading,
  sessionsError,
  onRetrySessions,
}: StudentDiagnosisPanelProps) {
  const { toast } = useToast();
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [report, setReport] = useState<DiagnosisReportDto | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState(false);
  const [reportReload, setReportReload] = useState(0);

  const [exportingReport, setExportingReport] = useState(false);
  const [reportPdf, setReportPdf] = useState<HandoutPdfResultDto | null>(null);

  // 切换学生时重置弹窗与缓存
  useEffect(() => {
    setActiveSessionId(null);
    setReport(null);
    setReportError(false);
    setReportPdf(null);
  }, [studentId]);

  useEffect(() => {
    if (activeSessionId == null) return;
    let alive = true;
    setReportLoading(true);
    setReportError(false);
    setReportPdf(null);
    api
      .get('/student/diagnosis/sessions/{id}/report', { params: { id: activeSessionId } })
      .then((res) => {
        if (alive) setReport(res.data);
      })
      .catch(() => {
        if (alive) {
          setReport(null);
          setReportError(true);
        }
      })
      .finally(() => {
        if (alive) setReportLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [activeSessionId, reportReload]);

  const bandCounts = useMemo(() => {
    const counts: Record<MasteryBand, number> = {
      mastered: 0,
      partial: 0,
      weak: 0,
      gap: 0,
      untested: 0,
    };
    if (!report) return counts;
    for (const n of report.nodes) counts[n.band] += 1;
    return counts;
  }, [report]);

  const evaluatedNodeCount = useMemo(() => {
    if (!report) return 0;
    return report.nodes.filter((n) => n.band !== 'untested').length;
  }, [report]);

  const handleExportDiagnosisPdf = async () => {
    if (!report) return;
    setExportingReport(true);
    try {
      const res = await api.post('/handouts/pdf', {
        body: {
          kind: 'diagnosis_report',
          diagnosisSessionId: report.sessionId,
          studentId: report.studentId,
          subject: report.subject,
          paperSize: 'A4',
        },
      });
      setReportPdf(res.data);
      toast('Graph-CAT 诊断报告 PDF 已生成', { variant: 'success' });
    } catch (e) {
      toast(e instanceof Error && e.message ? e.message : '诊断报告 PDF 导出失败', { variant: 'error' });
    } finally {
      setExportingReport(false);
    }
  };

  return (
    <>
      <Card
        title={
          <span className="inline-flex items-center gap-2">
            🧭 Graph-CAT 自适应知识诊断记录
            {!sessionsLoading && !sessionsError && (
              <span className="text-[12px] font-normal tabular-nums text-ink-3">
                共 {sessions.length} 次
              </span>
            )}
          </span>
        }
      >
        {sessionsLoading ? (
          <Skeleton lines={3} className="h-24 w-full" />
        ) : sessionsError ? (
          <EmptyState
            icon="⚠"
            text="诊断记录加载失败"
            hint="请检查网络后重试"
            className="py-6"
            action={<Button variant="primary" onClick={onRetrySessions}>重新加载</Button>}
          />
        ) : sessions.length === 0 ? (
          <EmptyState
            icon="🧭"
            text={`${studentName} 暂无 Graph-CAT 自适应诊断记录`}
            hint="学生在自学中心完成自适应知识诊断后，这里会展示其根源前置断点链与四级掌握星图"
            className="py-6"
          />
        ) : (
          <div className="flex flex-col gap-2.5">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-bg px-3.5 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag tone="primary">{s.subject}</Tag>
                    <Tag tone={s.status === 'completed' ? 'green' : 'orange'}>
                      {s.status === 'completed' ? '已完成' : '进行中'}
                    </Tag>
                    {s.rootGapCount > 0 ? (
                      <Tag tone="red">根源断点 {s.rootGapCount} 处</Tag>
                    ) : (
                      <Tag tone="green">无根源断点</Tag>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[12.5px] tabular-nums text-ink-2">
                    <span>
                      作答 {s.answeredCount}/{s.maxQuestions} 题 · 答对 {s.correctCount} 题
                    </span>
                    <span className="text-ink-3">
                      {fmtDateTime(s.completedAt ?? s.startedAt)}
                    </span>
                  </div>
                </div>
                <Button
                  variant="secondary"
                  onClick={() => setActiveSessionId(s.id)}
                >
                  查看断点报告
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={activeSessionId != null}
        title={`🧭 Graph-CAT 诊断报告 · ${studentName}`}
        width={880}
        onClose={() => setActiveSessionId(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setActiveSessionId(null)}>关闭</Button>
            {report && (
              <Button
                variant="primary"
                loading={exportingReport}
                disabled={exportingReport}
                onClick={() => void handleExportDiagnosisPdf()}
              >
                {exportingReport ? '生成 PDF 中…' : '🖨 导出诊断报告 PDF'}
              </Button>
            )}
          </>
        }
      >
        {reportLoading ? (
          <Skeleton lines={6} className="h-56 w-full" />
        ) : reportError || !report ? (
          <EmptyState
            icon="⚠"
            text="诊断报告加载失败"
            hint="可能是网络波动或该报告不存在"
            className="py-8"
            action={
              <Button variant="primary" onClick={() => setReportReload((n) => n + 1)}>
                重新加载
              </Button>
            }
          />
        ) : (
          <div className="flex flex-col gap-4">
            {/* 报告顶部概览 */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-bg px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-[15px] text-ink">{report.studentName}</b>
                <Tag tone="primary">{report.subject}</Tag>
                {report.scope.grade && <Tag tone="gray">{report.scope.grade}</Tag>}
                {report.scope.chapter && <Tag tone="gray">{report.scope.chapter}</Tag>}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[13px] tabular-nums text-ink-2">
                <span>
                  综合评估：<b className="text-[16px] text-primary">{report.overallScore}%</b>
                </span>
                <span>
                  答对 <b>{report.correctCount}/{report.answeredCount}</b> 题
                </span>
                <span>用时 {Math.max(1, Math.round(report.totalDurationSec / 60))} 分钟</span>
              </div>
            </div>

            {reportPdf && (
              <HandoutResultBanner result={reportPdf} label="诊断报告 PDF 已就绪" />
            )}

            {/* 1. 根源前置断点链 */}
            <div className="rounded-md border border-line bg-card p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <b className="text-[14px] text-ink">
                  🔍 根源前置断点链 ({report.rootGaps.length})
                </b>
                <span className="text-[12px] text-ink-3">沿《53》前置先修边反向定位最深失分源头</span>
              </div>
              {report.rootGaps.length === 0 ? (
                <div className="rounded-md border border-green bg-green-soft px-3.5 py-2.5 text-[13px] text-green">
                  本次自适应诊断未发现根源前置断点，核心前置知识衔接稳固。
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {report.rootGaps.map((gap) => (
                    <div
                      key={gap.rootNodeId}
                      className="rounded-md border border-red bg-red-soft/50 px-3.5 py-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Tag tone="red">根源断点</Tag>
                          <b className="text-[13.5px] text-ink">
                            <TexText src={gap.rootName} />
                          </b>
                          <span className="font-mono text-[11.5px] text-ink-3">{gap.rootCode}</span>
                        </div>
                        <span className="text-[12.5px] font-bold tabular-nums text-red">
                          后验掌握度 {gap.prob}%
                        </span>
                      </div>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">{gap.reason}</p>
                      {gap.affectedNodes.length > 0 && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
                          <span className="font-semibold text-ink-2">受影响后续知识链：</span>
                          {gap.affectedNodes.map((an, idx) => (
                            <span key={an.nodeId} className="inline-flex items-center gap-1">
                              {idx > 0 && <span className="text-ink-3">→</span>}
                              <span className="rounded-pill border border-line bg-card px-2 py-0.5 font-medium text-ink">
                                <TexText src={an.name} />
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 2. 四级掌握分布(未测节点不计入薄弱统计) */}
            <div className="rounded-md border border-line bg-card p-4">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <b className="text-[14px] text-ink">
                  📊 四级掌握分布 ({evaluatedNodeCount} 个已评估节点)
                </b>
                {bandCounts.untested > 0 && (
                  <Tag tone="gray">另有 {bandCounts.untested} 个节点未抽测（不计入薄弱）</Tag>
                )}
              </div>
              <div className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {BAND_ORDER.map((band) => {
                  const meta = BAND_META[band];
                  const cnt = bandCounts[band];
                  const pct = evaluatedNodeCount > 0
                    ? Math.round((cnt / evaluatedNodeCount) * 100)
                    : 0;
                  return (
                    <div key={band} className={`rounded-md border px-3 py-2.5 ${meta.cardCls}`}>
                      <div className={`text-[12px] font-bold ${meta.textCls}`}>{meta.label}</div>
                      <div className={`mt-1 text-[20px] font-extrabold tabular-nums ${meta.textCls}`}>
                        {cnt}
                        <span className="ml-1 text-[12px] font-medium">({pct}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {report.nodes.map((node) => {
                  const meta = BAND_META[node.band];
                  return (
                    <div
                      key={node.nodeId}
                      className="flex items-center justify-between gap-2 rounded-md border border-line bg-bg px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-semibold text-ink">
                          <TexText src={node.name} />
                        </div>
                        <div className="text-[11.5px] text-ink-3">
                          {node.band === 'untested'
                            ? '本轮未覆盖抽测'
                            : node.testedDirect
                              ? '直接抽测'
                              : '图谱拓扑推断'}
                          {node.chapter ? ` · ${node.chapter}` : ''}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {node.band !== 'untested' && (
                          <span className={`text-[12.5px] font-bold tabular-nums ${meta.textCls}`}>
                            {node.prob}%
                          </span>
                        )}
                        <Tag tone={meta.tone}>{meta.label}</Tag>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. 推荐补弱路径 */}
            <div className="rounded-md border border-line bg-card p-4">
              <b className="mb-2.5 block text-[14px] text-ink">
                🛤 推荐补弱路径 ({report.recommendedPath.length} 步)
              </b>
              {report.recommendedPath.length === 0 ? (
                <p className="text-[12.5px] text-ink-3">当前范围内无需额外前置补弱。</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {report.recommendedPath.map((step) => (
                    <div
                      key={step.nodeId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-bg px-3.5 py-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-pill bg-primary-soft text-[12px] font-bold tabular-nums text-primary">
                          {step.seq}
                        </span>
                        <b className="text-[13px] text-ink">
                          <TexText src={step.name} />
                        </b>
                        <span className="font-mono text-[11.5px] text-ink-3">{step.code}</span>
                        {step.hasDualLesson && <Tag tone="violet">含双模微课</Tag>}
                      </div>
                      <span className="text-[12.5px] font-bold tabular-nums text-orange">
                        当前掌握 {step.prob}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
