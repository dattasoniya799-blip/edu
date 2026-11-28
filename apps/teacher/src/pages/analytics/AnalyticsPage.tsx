/**
 * 学情分析(B4:知识点掌握热力 + 全班在册名单/需关注标注 + 单生下钻 + AI 诊断)
 * 数据端点(真实后端已实现,mock 亦补齐):
 *   GET  /analytics/courses/{id}/mastery    课程知识点掌握热力 [{nodeId,nodeName,avgMastery,studentCount}]
 *   GET  /analytics/courses/{id}/attention  待关注学生名单     [{studentId,name,reason}]
 *   GET  /admin/courses/{id}/roster         全班在册名单(@Roles('admin','teacher'))
 *   GET  /analytics/students/{id}           单生 30 天报告     {mastery[],wrongOpenCount,attempts30d}
 *   POST /analytics/students/{id}/diagnose  AI 学情诊断        AiDiagnosisDto {summary,weakPoints[]}
 * 结构:选课程 → 掌握度热力图 + 全班学生名单(需关注置顶打标) → 点任意在册学生下钻看详情 + Graph-CAT 诊断 + 错题周清册 PDF。
 */
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { DiagnosisSessionSummaryDto, HandoutPdfResultDto } from '@jingyun/contracts';
import { Button, Card, EmptyState, Skeleton, StatCard, Tag, useToast } from '@jingyun/ui';
import { api, type GetData, type PostData } from '../../api';
import { useAuth } from '../../auth/AuthProvider';
import { PageHead } from '../Shell';
import { fmtDateTime } from '../course/lib/format';
import { HandoutResultBanner, StudentDiagnosisPanel } from './components/StudentDiagnosisPanel';

/** 报文形状一律从客户端签名推导,不本地重声明(契约一改这里立刻编译报错) */
type AttentionItem = GetData<'/analytics/courses/{id}/attention'>[number];
type RosterRow = GetData<'/admin/courses/{id}/roster'>[number];
type StudentReport = GetData<'/analytics/students/{id}'>;
type Diagnosis = PostData<'/analytics/students/{id}/diagnose'>;

interface SelectableStudent {
  studentId: number;
  name: string;
  attentionReason?: string;
  attendance?: string;
  homeworkAvg?: number | null;
}

/** 掌握度分档配色(与全局 soft 色板一致;bar 用字面类名,避免 Tailwind 扫描不到) */
function masteryTone(pct: number): { bg: string; text: string; bar: string; label: string } {
  if (pct >= 80) return { bg: 'bg-green-soft', text: 'text-green', bar: 'bg-green', label: '掌握好' };
  if (pct >= 60) return { bg: 'bg-primary-soft', text: 'text-primary', bar: 'bg-primary', label: '一般' };
  if (pct >= 40) return { bg: 'bg-orange-soft', text: 'text-orange', bar: 'bg-orange', label: '偏弱' };
  return { bg: 'bg-red-soft', text: 'text-red', bar: 'bg-red', label: '薄弱' };
}

export function AnalyticsPage() {
  const { toast } = useToast();
  const { me } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  // [2026-08-31 假功能下线] AI 诊断默认关闭(服务端 org.settings.ai.diagnosis 门禁,当前实现为模板文案);
  // 机构显式开启时才展示入口,避免"点了报 403"或把模板文案当 AI 呈现。
  const diagnosisEnabled = me?.orgSettings?.ai?.diagnosis === true;

  const [courses, setCourses] = useState<GetData<'/teacher/courses'>>([]);
  const [coursesLoaded, setCoursesLoaded] = useState(false); // 无课教师给空态而不是空白(走查 E-2)
  const [heat, setHeat] = useState<GetData<'/analytics/courses/{id}/mastery'>>([]);
  const [attention, setAttention] = useState<AttentionItem[]>([]);
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [onlyAttention, setOnlyAttention] = useState(false);
  const [studentKeyword, setStudentKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);

  // 单生下钻
  const [selected, setSelected] = useState<SelectableStudent | null>(null);
  const [report, setReport] = useState<StudentReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  // Graph-CAT 自适应诊断记录 & 错题周清册 PDF
  const [diagSessions, setDiagSessions] = useState<DiagnosisSessionSummaryDto[]>([]);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagError, setDiagError] = useState(false);
  const [diagReload, setDiagReload] = useState(0);
  const [exportingWrongBooklet, setExportingWrongBooklet] = useState(false);
  const [wrongBookletPdf, setWrongBookletPdf] = useState<HandoutPdfResultDto | null>(null);

  // AI 诊断
  const [diagnosis, setDiagnosis] = useState<Diagnosis | null>(null);
  const [diagnosing, setDiagnosing] = useState(false);

  const courseId = Number(searchParams.get('courseId')) || courses[0]?.id || 0;
  const course = courses.find((c) => c.id === courseId);

  useEffect(() => {
    api.get('/teacher/courses').then((r) => setCourses(r.data)).catch(() => undefined).finally(() => setCoursesLoaded(true));
  }, []);

  useEffect(() => {
    if (!courseId) return;
    setLoading(true);
    setError(false);
    setSelected(null);
    setReport(null);
    setDiagnosis(null);
    setOnlyAttention(false);
    setStudentKeyword('');
    Promise.all([
      api.get('/analytics/courses/{id}/mastery', { params: { id: courseId } }),
      api.get('/analytics/courses/{id}/attention', { params: { id: courseId } }),
      api.get('/admin/courses/{id}/roster', { params: { id: courseId } }).catch(() => ({ data: [] as RosterRow[] })),
    ])
      .then(([m, a, r]) => {
        setHeat(m.data);
        setAttention(a.data);
        setRoster(r.data);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [courseId, reload]);

  const students = useMemo<SelectableStudent[]>(() => {
    const attentionMap = new Map(attention.map((a) => [a.studentId, a]));
    const activeRoster = roster.filter((r) => r.status === 'active');
    const seen = new Set<number>();
    const merged: SelectableStudent[] = [];
    for (const r of activeRoster) {
      seen.add(r.studentId);
      merged.push({
        studentId: r.studentId,
        name: r.name,
        attentionReason: attentionMap.get(r.studentId)?.reason,
        attendance: r.attendance,
        homeworkAvg: r.homeworkAvg,
      });
    }
    for (const a of attention) {
      if (!seen.has(a.studentId)) {
        merged.push({ studentId: a.studentId, name: a.name, attentionReason: a.reason });
      }
    }
    // 需关注学生置顶,其余保持班级在册顺序
    return [
      ...merged.filter((s) => s.attentionReason != null),
      ...merged.filter((s) => s.attentionReason == null),
    ];
  }, [roster, attention]);

  const visibleStudents = useMemo(() => {
    const kw = studentKeyword.trim().toLowerCase();
    return students.filter((s) =>
      (!onlyAttention || s.attentionReason != null) &&
      (!kw || s.name.toLowerCase().includes(kw)),
    );
  }, [students, onlyAttention, studentKeyword]);

  // 选中学生 → 并行拉 30 天报告 & Graph-CAT 自适应诊断记录
  useEffect(() => {
    if (!selected) {
      setReport(null);
      setDiagSessions([]);
      setWrongBookletPdf(null);
      return;
    }
    let alive = true;
    setReportLoading(true);
    setDiagLoading(true);
    setDiagError(false);
    setDiagnosis(null);
    setWrongBookletPdf(null);

    api.get('/analytics/students/{id}', { params: { id: selected.studentId } })
      .then((r) => { if (alive) setReport(r.data); })
      .catch(() => { if (alive) setReport(null); })
      .finally(() => { if (alive) setReportLoading(false); });

    api.get('/diagnosis/students/{studentId}/sessions', { params: { studentId: selected.studentId } })
      .then((r) => { if (alive) setDiagSessions(r.data); })
      .catch(() => { if (alive) { setDiagSessions([]); setDiagError(true); } })
      .finally(() => { if (alive) setDiagLoading(false); });

    return () => { alive = false; };
  }, [selected, diagReload]);

  const exportWrongBooklet = async () => {
    if (!selected) return;
    setExportingWrongBooklet(true);
    try {
      const r = await api.post('/handouts/pdf', {
        body: {
          kind: 'student_wrong_booklet',
          studentId: selected.studentId,
          ...(course?.subject ? { subject: course.subject } : {}),
          paperSize: 'A4',
        },
      });
      setWrongBookletPdf(r.data);
      toast(`已生成 ${selected.name} 的专属错题周清册 PDF`, { variant: 'success' });
    } catch (e) {
      toast(e instanceof Error && e.message ? e.message : '错题周清册 PDF 导出失败', { variant: 'error' });
    } finally {
      setExportingWrongBooklet(false);
    }
  };

  const runDiagnose = async () => {
    if (!selected) return;
    setDiagnosing(true);
    try {
      const r = await api.post('/analytics/students/{id}/diagnose', { params: { id: selected.studentId } });
      setDiagnosis(r.data);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'AI 诊断失败,请稍后重试', { variant: 'error' });
    } finally {
      setDiagnosing(false);
    }
  };

  return (
    <div>
      <PageHead
        title="学情分析"
        sub={course
          ? `${course.name} · 知识点掌握热力 + 待关注学生(近 30 天口径)`
          : `知识点掌握热力 + 待关注名单 · 点学生下钻看详情${diagnosisEnabled ? ' + AI 诊断' : ''}`}
        actions={courses.length > 0 && (
          <select
            className="cursor-pointer rounded-[10px] border-[1.5px] border-line bg-card px-3 py-2 text-[13.5px] font-semibold focus:border-primary focus:outline-none"
            value={courseId || ''}
            onChange={(e) => setSearchParams({ courseId: e.target.value })}
            aria-label="切换课程"
          >
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
      />

      {coursesLoaded && courses.length === 0 ? (
        <div className="rounded-lg border border-line bg-card shadow-card">
          <EmptyState icon="◔" text="还没有在带课程,暂无学情" hint="学情按课程统计;请联系管理员把课程分配给你,学生完成练习出分后这里按知识点显示掌握热力" />
        </div>
      ) : loading ? (
        <div className="grid gap-4">
          <Skeleton className="h-40 w-full" />
          <Skeleton lines={3} className="h-32 w-full" />
        </div>
      ) : error ? (
        <div className="rounded-lg border border-line bg-card shadow-card">
          <EmptyState icon="⚠" text="学情数据加载失败" hint="可能是网络波动,请重试"
            action={<Button variant="primary" onClick={() => setReload((n) => n + 1)}>重新加载</Button>} />
        </div>
      ) : (
        <>
          {/* 知识点掌握热力 */}
          <Card title="知识点掌握热力" className="mb-4" extra={<span className="text-[12px] text-ink-3">按班级平均掌握率分档:掌握好 ≥80 · 一般 ≥60 · 偏弱 ≥40 · 薄弱 &lt;40</span>}>
            {heat.length === 0 ? (
              <EmptyState icon="◔" text="暂无掌握度数据" hint="学生完成练习并出分后,这里按知识点显示班级平均掌握率" className="py-8" />
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                {heat.map((cell) => {
                  const tone = masteryTone(cell.avgMastery);
                  return (
                    <div key={cell.nodeId} className={`rounded-lg border border-line p-3 ${tone.bg}`}>
                      <div className="flex items-start justify-between gap-2">
                        <b className="text-[13px] leading-snug text-ink">{cell.nodeName}</b>
                        <span className={`shrink-0 text-[11px] font-bold ${tone.text}`}>{tone.label}</span>
                      </div>
                      <div className={`mt-2 text-[22px] font-extrabold tabular-nums ${tone.text}`}>{cell.avgMastery}%</div>
                      <div className="mt-0.5 text-[11.5px] tabular-nums text-ink-3">{cell.studentCount} 名学生样本</div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <div className="grid items-start gap-4" style={{ gridTemplateColumns: 'minmax(0,360px) minmax(0,1fr)' }}>
            {/* 全班在册名单(需关注学生置顶打标) */}
            <Card
              title={(
                <span>
                  班级学生 <span className="tabular-nums text-ink-3">· {students.length} 人</span>
                  {attention.length > 0 && <Tag tone="orange" className="ml-2">需关注 {attention.length}</Tag>}
                </span>
              )}
              bodyClassName="p-0"
            >
              {students.length > 0 && (
                <div className="flex flex-col gap-2 border-b border-line p-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOnlyAttention(false)}
                      className={`rounded-pill px-2.5 py-1 text-xs font-semibold transition-colors ${
                        !onlyAttention ? 'bg-primary text-card' : 'bg-bg text-ink-2 hover:text-ink'
                      }`}
                    >
                      全部在册 ({students.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlyAttention(true)}
                      className={`rounded-pill px-2.5 py-1 text-xs font-semibold transition-colors ${
                        onlyAttention ? 'bg-orange text-card' : 'bg-bg text-ink-2 hover:text-ink'
                      }`}
                    >
                      只看需关注 ({attention.length})
                    </button>
                  </div>
                  <input
                    value={studentKeyword}
                    onChange={(e) => setStudentKeyword(e.target.value)}
                    placeholder="搜索学生姓名…"
                    aria-label="搜索班级学生"
                    className="w-full rounded-[9px] border-[1.5px] border-line px-3 py-1.5 text-[12.5px] outline-none focus:border-primary"
                  />
                </div>
              )}
              {students.length === 0 ? (
                <EmptyState icon="✓" text="本班暂无在册学生" hint="管理员在「课程与班级」添加学生入班后,可在此查看任意学生的掌握明细与诊断报告" className="py-8" />
              ) : visibleStudents.length === 0 ? (
                <EmptyState
                  icon="✓"
                  text={onlyAttention && !studentKeyword.trim() ? '暂无需关注学生' : '没有匹配的学生'}
                  hint={onlyAttention && !studentKeyword.trim() ? '全班掌握情况良好,可切换到「全部在册」查看任意学生' : '请更换搜索词或筛选条件'}
                  className="py-8"
                />
              ) : (
                <div className="flex max-h-[68vh] flex-col overflow-auto">
                  {visibleStudents.map((s) => {
                    const active = selected?.studentId === s.studentId;
                    const isAttention = s.attentionReason != null;
                    return (
                      <button
                        key={s.studentId}
                        type="button"
                        onClick={() => setSelected(s)}
                        className={`flex items-start gap-3 border-b border-line px-4 py-3 text-left transition-colors last:border-b-0 ${
                          active ? 'bg-primary-soft' : 'hover:bg-bg'
                        }`}
                      >
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-pill text-[13px] font-extrabold ${
                          isAttention ? 'bg-orange-soft text-orange' : 'bg-primary-soft text-primary'
                        }`}>
                          {s.name.slice(0, 1)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <b className={`text-[13.5px] ${active ? 'text-primary' : 'text-ink'}`}>{s.name}</b>
                            {isAttention && <Tag tone="orange">需关注</Tag>}
                          </div>
                          <div className="mt-0.5 text-[12px] leading-snug text-ink-2">
                            {s.attentionReason ?? (
                              <>
                                到课 {s.attendance ?? '—'}
                                {s.homeworkAvg != null && <> · 作业均分 {s.homeworkAvg}</>}
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* 单生下钻 + AI 诊断 */}
            {!selected ? (
              <Card title="学生详情">
                <EmptyState icon="◔" text="选择左侧班级学生查看详情"
                  hint={diagnosisEnabled ? '点任意在册学生:看其近 30 天掌握度、Graph-CAT 诊断、错题周清册及 AI 诊断' : '点任意在册学生:看其近 30 天掌握度、Graph-CAT 诊断与错题周清册'} className="py-10" />
              </Card>
            ) : (
              <div className="flex flex-col gap-4">
                <Card
                  title={<span>{selected.name} · 近 30 天</span>}
                  extra={(
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        loading={exportingWrongBooklet}
                        disabled={exportingWrongBooklet}
                        onClick={() => void exportWrongBooklet()}
                        title="按该生当前未消化错题生成「一人一卷」纸质周清册"
                      >
                        🖨 导出该生专属错题周清册 PDF
                      </Button>
                      {diagnosisEnabled && (
                        <Button variant="primary" onClick={runDiagnose} disabled={diagnosing || reportLoading}>
                          {diagnosing ? 'AI 诊断中…' : '✦ AI 诊断'}
                        </Button>
                      )}
                    </div>
                  )}
                >
                  {wrongBookletPdf && (
                    <div className="mb-4">
                      <HandoutResultBanner result={wrongBookletPdf} label="专属错题周清册 PDF 已就绪" />
                    </div>
                  )}
                  {reportLoading ? (
                    <Skeleton lines={3} className="h-24 w-full" />
                  ) : !report ? (
                    <EmptyState icon="⚠" text="未能加载该生报告" className="py-6" />
                  ) : (
                    <>
                      <div className="mb-4 grid grid-cols-2 gap-3">
                        <StatCard ribbon="primary" label="近 30 天作答" value={`${report.attempts30d} 套`} delta="含课堂练/作业" />
                        <StatCard ribbon="red" label="未消化错题" value={report.wrongOpenCount} delta="错题本待订正" />
                      </div>
                      {report.mastery.length === 0 ? (
                        <EmptyState icon="◔" text="暂无掌握度明细" className="py-4" />
                      ) : (
                        <div className="flex flex-col gap-2">
                          {report.mastery.map((m) => {
                            const tone = masteryTone(m.mastery);
                            return (
                              <div key={m.nodeId} className="flex items-center gap-3">
                                <span className="w-40 shrink-0 truncate text-[13px] text-ink">{m.nodeName}</span>
                                <div className="h-2 flex-1 overflow-hidden rounded-pill bg-bg">
                                  <div className={`h-full rounded-pill ${tone.bar}`} style={{ width: `${Math.min(100, m.mastery)}%` }} />
                                </div>
                                <span className={`w-10 shrink-0 text-right text-[12.5px] font-bold tabular-nums ${tone.text}`}>{m.mastery}%</span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </Card>

                {diagnosis && (
                  <Card title={<span className="inline-flex items-center gap-2">AI 学情诊断 <Tag tone="violet">AI</Tag></span>}>
                    <p className="text-[13.5px] leading-[1.9] text-ink">{diagnosis.summary}</p>
                    {diagnosis.weakPoints && diagnosis.weakPoints.length > 0 && (
                      <div className="mt-3 flex flex-col gap-2">
                        <div className="text-[12px] font-semibold text-ink-2">薄弱知识点</div>
                        {diagnosis.weakPoints.map((w, i) => (
                          <div key={i} className="rounded-md border border-line bg-bg px-3 py-2">
                            <b className="text-[13px] text-red">{w.kpName}</b>
                            <div className="mt-0.5 text-[12.5px] leading-snug text-ink-2">{w.reason}</div>
                          </div>
                        ))}
                      </div>
                    )}
                    {diagnosis.generatedAt && (
                      <div className="mt-3 text-[11.5px] text-ink-3">生成于 {fmtDateTime(diagnosis.generatedAt)} · 结果仅供参考,请结合课堂观察判断</div>
                    )}
                  </Card>
                )}

                <StudentDiagnosisPanel
                  studentId={selected.studentId}
                  studentName={selected.name}
                  sessions={diagSessions}
                  sessionsLoading={diagLoading}
                  sessionsError={diagError}
                  onRetrySessions={() => setDiagReload((n) => n + 1)}
                />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
