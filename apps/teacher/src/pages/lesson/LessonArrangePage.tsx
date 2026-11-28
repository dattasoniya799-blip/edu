/**
 * 编排课堂 · 知识点单元(C2 #5,原型 v0.4 id=t-lesson 的结构化重构)
 *
 * 整页 = 开场白(可选,编辑 lesson.openingConfig)+ 多个「知识点单元」。
 * 每个知识点单元 = 选一个知识点(kpNode)+ 三段固定内容槽:
 *   讲解(挂 PPT/PDF resource)/ 随堂练(挂题目卷 paper)/ 小结巩固(config)。
 * 可增删单元、排序。保存转成 lesson_segments PUT(每单元三段,同 unitSeq+kpNodeId);
 * 开场白存 lesson.openingConfig。软提示三段建议齐全;发布 4201 弹缺失项。
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ERROR_CODES } from '@jingyun/contracts';
import type { KpGraphDto, KpNodeDto, PaperDto } from '@jingyun/contracts';
import { Button, Card, EmptyState, Modal, Skeleton, Tag, useToast } from '@jingyun/ui';
import { api, type GetData } from '../../api';
import { useFeatures } from '../../features/FeaturesProvider';
import { FEATURE_AI_COURSEWARE } from '../../features/lib/features';
import { GroupedPicker, type GroupedItem } from '../../components/GroupedPicker';
import { PageHead } from '../Shell';
import { PAPER_TYPE_LABEL, collectPaperPages, paperQuestions } from '../paper/lib/paperLibrary';
import { TYPE_META, collectResourcePages } from '../resources/lib/resource';
import { CHECKLIST_LABEL, bizError, missingMessages, newSegment, pendingPaperKeys } from './lib/segments';
import { arrangeKpGraphId, homeworkPaperChoices } from './lib/pickers';
import { buildKpDirectory, curriculumGraphs, paperGrade, paperGroupPath, resourceGroupPath } from './lib/kpDirectory';
import {
  UNIT_SLOT_LABEL, mergeSegments, newUnit, openingFromLesson, openingToConfig, outsideSegments,
  segmentsToUnits, unitWarnings, unitsDuration, unitsToSegments,
  type KpUnit, type OpeningConfig, type SegmentLike, type UnitSlotType,
} from './lib/units';

/** B/C:资源类型筛选下拉的中文展示(复用资源库既有口径,勿另造) */
const RESOURCE_KIND_LABEL: Record<string, string> = Object.fromEntries(
  Object.entries(TYPE_META).map(([k, v]) => [k, v.label]),
);

const LINK_CLS = 'text-[13px] font-semibold text-primary hover:underline';
const SLOT_ICON: Record<UnitSlotType, { glyph: string; cls: string }> = {
  lecture: { glyph: '▶', cls: 'bg-primary-soft text-primary' },
  practice: { glyph: '✎', cls: 'bg-violet-soft text-violet' },
  summary: { glyph: '◎', cls: 'bg-green-soft text-green' },
};
const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨'];

/** 本课程学科的卷置顶(稳定排序,组内保持原序);subject 未知则原序 */
function bySubjectFirst<T extends { subject: string | null }>(list: T[], subject?: string): T[] {
  if (!subject) return list;
  return [...list.filter((p) => p.subject === subject), ...list.filter((p) => p.subject !== subject)];
}
export function LessonArrangePage() {
  const { id } = useParams();
  const lessonId = Number(id);
  const navigate = useNavigate();
  const { toast } = useToast();
  // E1:AI 生成课件是内测功能,挂载课件弹窗里的向导入口按 /features/my 门禁显示
  const { has } = useFeatures();
  const coursewareOn = has(FEATURE_AI_COURSEWARE);

  const [lesson, setLesson] = useState<GetData<'/lessons/{id}'> | null>(null);
  const [units, setUnits] = useState<KpUnit[] | null>(null);
  /** 单元外段(开场回顾/课后作业/休息)—— 不入单元模型,但保存时一并写回(C3 #P0-2 不丢段) */
  const [extras, setExtras] = useState<SegmentLike[]>([]);
  const [opening, setOpening] = useState<OpeningConfig>({ enabled: false, text: '', resourceId: null });
  const [papers, setPapers] = useState<GetData<'/papers'>['items']>([]);
  const [resources, setResources] = useState<GetData<'/resources'>['items']>([]);
  const [kpNodes, setKpNodes] = useState<GetData<'/kp/nodes'>>([]);
  const [loading, setLoading] = useState(true);
  /** 初始加载失败 ≠ 讲次不存在:后者会把教师引去讲次列表,前者只需重试 */
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [missing, setMissing] = useState<string[] | null>(null);
  /** 挂载弹窗:{unitIdx, slot} 或 opening 资源 或 homework 作业卷 */
  const [mount, setMount] = useState<{ unitIdx: number; slot: 'lecture' | 'practice' } | 'opening' | 'homework' | null>(null);
  /**
   * [B/C 挂载课件 / 选卷弹窗的目录分组] 知识点目录(学科/年级/章节),懒加载:
   * 只在两个挂载弹窗第一次打开时才拉 /kp/graphs + 每张教材知识点图谱的 /kp/nodes,
   * 避免编排页一进来就多打一批与「知识点选择」弹窗重复的请求。
   */
  const [kpGraphsAll, setKpGraphsAll] = useState<KpGraphDto[] | null>(null);
  const [nodesByGraph, setNodesByGraph] = useState<Record<number, KpNodeDto[]>>({});
  useEffect(() => {
    if (mount == null || kpGraphsAll != null) return;
    api.get('/kp/graphs')
      .then((r) => {
        setKpGraphsAll(r.data);
        const graphs = curriculumGraphs(r.data);
        return Promise.all(graphs.map((g) => api.get('/kp/nodes', { query: { graphId: g.id } })
          .then((n) => setNodesByGraph((m) => ({ ...m, [g.id]: n.data })))
          .catch(() => undefined)));
      })
      .catch(() => setKpGraphsAll([])); // 目录拉取失败不阻断弹窗,退化为「全部未归类/未标年级」
  }, [mount, kpGraphsAll]);
  const kpDir = useMemo(() => buildKpDirectory(kpGraphsAll ?? [], nodesByGraph), [kpGraphsAll, nodesByGraph]);
  /** 知识点选择弹窗目标单元 */
  const [kpIdx, setKpIdx] = useState<number | null>(null);
  const [kpKeyword, setKpKeyword] = useState('');

  useEffect(() => {
    setLoading(true);
    setLoadError(false);
    Promise.all([
      api.get('/lessons/{id}', { params: { id: lessonId } }),
      api.get('/lessons/{id}/segments', { params: { id: lessonId } }),
      collectPaperPages((page, size) => api.get('/papers', { query: { page, size } }).then((r) => r.data)),
      collectResourcePages((page, size) => api.get('/resources', { query: { page, size } }).then((r) => r.data)),
    ])
      .then(([l, s, paperItems, resourceItems]) => {
        const lessonDto = l.data;
        setLesson(lessonDto);
        setOpening(openingFromLesson(lessonDto));
        setUnits(segmentsToUnits(s.data));
        setExtras(outsideSegments(s.data));
        setPapers(paperItems);
        setResources(resourceItems);
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, [lessonId, reload]);

  // 「选择知识点」弹窗的图谱按课程学科取(此前恒取第一张 curriculum 图谱 → 非数学课也列数学知识点);
  // 课程学科经 lesson.courseId ↔ GET /teacher/courses 解析(讲次本身不带 subject)。
  const courseId = lesson?.courseId ?? null;
  /** 本讲所属课程(在 /teacher/courses 里 → 归属本人);不在 → 同机构他人的课,只读浏览(走查 D-3,用户拍板可读) */
  const [myCourse, setMyCourse] = useState<{ id: number; subject: string } | null | undefined>(undefined);
  useEffect(() => {
    if (courseId == null) return;
    Promise.all([api.get('/kp/graphs'), api.get('/teacher/courses')])
      .then(([g, c]) => {
        const mine = c.data.find((x) => x.id === courseId);
        setMyCourse(mine ? { id: mine.id, subject: mine.subject } : null);
        const graphId = arrangeKpGraphId(g.data, c.data, courseId);
        if (graphId == null) return;
        return api.get('/kp/nodes', { query: { graphId } }).then((n) => setKpNodes(n.data));
      })
      .catch(() => undefined);
  }, [courseId]);
  const readOnly = myCourse === null;

  // [2026-09-02 F-2] 课后作业「立即布置」:此前「选择已有卷」只挂在环节上,要等下课才自动推送;
  // 不开在线课堂(线下课)就永不推送。这里给一个直接 POST /assignments 的入口,与「去组卷」路径一致。
  const [assigned, setAssigned] = useState<Set<number>>(new Set()); // 本讲已布置的 paperId
  useEffect(() => {
    api.get('/assignments', { query: { lessonId } })
      .then((r) => setAssigned(new Set(
        r.data
          .filter((a) => a.kind === 'homework')
          .map((a) => (a as { paperId?: number }).paperId ?? papers.find((p) => p.name === a.paperName)?.id)
          .filter((x): x is number => x != null),
      )))
      .catch(() => undefined);
  }, [lessonId, papers]);
  const [assigning, setAssigning] = useState(false);
  const assignNow = async () => {
    const pid = homeworkSeg?.paperId;
    if (pid == null || !lesson) return;
    if (dirty && !(await save({ silent: true }))) return;
    setAssigning(true);
    try {
      await api.post('/assignments', { body: { paperId: pid, lessonId, kind: 'homework', target: { courseId: lesson.courseId } } });
      setAssigned((prev) => new Set(prev).add(pid));
      toast('作业已布置,学生端立即可见;下课时不会重复推送', { variant: 'success' });
    } catch (e) {
      toast(e instanceof Error ? e.message : '布置失败', { variant: 'error' });
    } finally {
      setAssigning(false);
    }
  };

  const paperById = useMemo(() => new Map(papers.map((p) => [p.id, p])), [papers]);
  const resourceById = useMemo(() => new Map(resources.map((r) => [r.id, r])), [resources]);
  const paperStatus = useMemo(() => new Map(papers.map((p) => [p.id, p.status])), [papers]);
  // 整页 segments = 单元段 + 单元外段(含 homework),门槛预览据此算,homework 未挂卷亦能提示
  const segmentsPreview = useMemo(() => (units ? mergeSegments(unitsToSegments(units), extras) : []), [units, extras]);
  const pendingPaper = useMemo(() => pendingPaperKeys(segmentsPreview, paperStatus), [segmentsPreview, paperStatus]);
  const homeworkSeg = useMemo(() => extras.find((s) => s.type === 'homework') ?? null, [extras]);

  const update = (next: KpUnit[]) => { setUnits(next); setDirty(true); };
  const patchSlot = (unitIdx: number, slot: UnitSlotType, patch: Partial<KpUnit['lecture']>) =>
    update((units ?? []).map((u, i) => (i === unitIdx ? { ...u, [slot]: { ...u[slot], ...patch } } : u)));
  const patchOpening = (patch: Partial<OpeningConfig>) => { setOpening((o) => ({ ...o, ...patch })); setDirty(true); };

  /** 课后作业卷:挂/换/移除(讲次级 homework 段,独立于知识点单元;存于 extras) */
  const setHomeworkPaper = (paperId: number | null) => {
    setExtras((prev) => {
      if (paperId == null) return prev.filter((s) => s.type !== 'homework');
      if (prev.some((s) => s.type === 'homework')) return prev.map((s) => (s.type === 'homework' ? { ...s, paperId } : s));
      return [...prev, { ...newSegment('homework', prev.length + 1), paperId }];
    });
    setDirty(true);
  };

  /** 选知识点 → 即时落 kpNode,再按内容包预填讲解/随堂练/小结(可覆盖,C3 #5 编排复用) */
  const selectKp = async (idx: number, node: KpNodeDto) => {
    update((units ?? []).map((u, j) => (j === idx ? { ...u, kpNodeId: node.id, kpNodeName: node.name } : u)));
    setKpIdx(null);
    try {
      const r = await api.get('/knowledge/content-packs/{kpNodeId}', { params: { kpNodeId: node.id } });
      const pack = r.data;
      const hasPrefill = pack.lectureResourceId != null || pack.practicePaperId != null || Object.keys(pack.summaryConfig ?? {}).length > 0;
      if (!hasPrefill) return;
      setUnits((prev) => prev?.map((u, j) => (j === idx ? {
        ...u,
        lecture: pack.lectureResourceId != null ? { ...u.lecture, resourceId: pack.lectureResourceId } : u.lecture,
        practice: pack.practicePaperId != null ? { ...u.practice, paperId: pack.practicePaperId } : u.practice,
        summary: Object.keys(pack.summaryConfig ?? {}).length ? { ...u.summary, config: pack.summaryConfig } : u.summary,
      } : u)) ?? prev);
      setDirty(true);
      toast('已按知识点内容包预填讲解/随堂练/小结(可覆盖)');
    } catch {
      /* 内容包拉取失败不阻断知识点选择 */
    }
  };

  const moveUnit = (idx: number, dir: -1 | 1) => {
    if (!units) return;
    const t = idx + dir;
    if (t < 0 || t >= units.length) return;
    const next = [...units];
    [next[idx], next[t]] = [next[t], next[idx]];
    update(next.map((u, i) => ({ ...u, unitSeq: i + 1 })));
  };

  const save = async (opts: { silent?: boolean } = {}): Promise<boolean> => {
    if (!units) return false;
    try {
      // 开场白经 PUT /lessons/{id} 持久化(契约 body 已含 openingConfig,2026-06-13 整合补齐)
      await api.put('/lessons/{id}', {
        params: { id: lessonId },
        body: { openingConfig: openingToConfig(opening) },
      });
      // 合并单元段 + 单元外段(homework/warmup/break)一并写回,避免丢段(C3 #P0-2)
      await api.put('/lessons/{id}/segments', { params: { id: lessonId }, body: mergeSegments(unitsToSegments(units), extras) });
      setDirty(false);
      const l = await api.get('/lessons/{id}', { params: { id: lessonId } });
      setLesson(l.data);
      if (!opts.silent) toast('编排已保存', { variant: 'success' }); // 走查 E-6:此前保存成功无任何提示
      return true;
    } catch (e) {
      toast(e instanceof Error ? e.message : '保存失败', { variant: 'error' });
      return false;
    }
  };

  const publish = async () => {
    setBusy(true);
    try {
      if (!(await save({ silent: true }))) return;
      await api.post('/lessons/{id}/publish', { params: { id: lessonId } });
      toast('课堂已发布,讲次已就绪', { variant: 'success' });
      setLesson((prev) => (prev ? { ...prev, status: 'ready' } : prev));
      const l = await api.get('/lessons/{id}', { params: { id: lessonId } });
      setLesson(l.data.status === 'draft' ? { ...l.data, status: 'ready' } : l.data);
    } catch (e) {
      const biz = bizError(e);
      if (biz?.code === ERROR_CODES.LESSON_CHECKLIST) {
        // 4201 detail:['empty'](空讲次)或挂卷键 → 完整中文提示(C3 #P2)
        setMissing(missingMessages(biz.detail));
      } else {
        toast(e instanceof Error ? e.message : '发布失败', { variant: 'error' });
      }
    } finally {
      setBusy(false);
    }
  };

  /** 去组卷:有未保存改动先保存(组卷页读/写同一份 segments),避免编排丢失 */
  const goToPaper = async () => {
    if (dirty && !(await save())) return;
    navigate(`/lessons/${lessonId}/paper${homeworkSeg?.paperId ? `?paperId=${homeworkSeg.paperId}` : ''}`);
  };

  /** 资源库没有合适课件时:去 AI 生成课件向导(带讲次 + 当前单元知识点上下文);同去组卷,先保存避免编排丢失 */
  const goToCoursewareWizard = async (kpNodeId: number | null) => {
    if (dirty && !(await save())) return;
    navigate(`/courseware/new?lessonId=${lessonId}${kpNodeId != null ? `&kpNodeId=${kpNodeId}` : ''}`);
  };

  if (loading) {
    return (
      <div>
        <Skeleton className="mb-5 h-9 w-2/3" />
        <Skeleton lines={5} className="h-20 w-full" />
      </div>
    );
  }
  if (loadError) {
    return (
      <EmptyState
        icon="⚠"
        text="编排数据加载失败"
        hint="可能是网络波动,请重试"
        action={(
          <div className="flex gap-2.5">
            <Button onClick={() => navigate('/courses')}>返回讲次列表</Button>
            <Button variant="primary" onClick={() => setReload((n) => n + 1)}>重新加载</Button>
          </div>
        )}
      />
    );
  }
  if (!lesson || !units) {
    return <EmptyState icon="▦" text="讲次不存在" action={<Button onClick={() => navigate('/courses')}>返回讲次列表</Button>} />;
  }

  // 挂载弹窗候选
  const mountIsOpening = mount === 'opening';
  const mountIsHomework = mount === 'homework';
  const mountSlot: 'lecture' | 'practice' | 'homework' | null =
    mountIsOpening ? 'lecture' : mountIsHomework ? 'homework' : mount ? mount.slot : null;
  // 讲解挂课件时,按当前单元 kpNode 过滤/置顶资源(ResourceDto.kpNodeId,C3 #5)
  const mountUnitKp = mount && mount !== 'opening' && mount !== 'homework' ? units[mount.unitIdx]?.kpNodeId ?? null : null;
  const lectureResources = mountUnitKp == null
    ? resources
    : [...resources.filter((r) => r.kpNodeId === mountUnitKp), ...resources.filter((r) => r.kpNodeId !== mountUnitKp)];
  /**
   * [B/C 走查] 两个弹窗此前都是一张平铺列表,东西一多找不到。改成 GroupedPicker 分组:
   *   - 挂载课件:学科 › 年级 › 章节(资源 kpNodeId 经知识点目录推,未挂/查不到 → 未归类)
   *     + 类型(ppt/video/pdf/image/interactive)筛选;
   *   - 选随堂练 / 课后作业试卷:学科 › 类型(随堂练/课后作业/考试)
   *     + 年级(卷内 kpNodes 命中知识点的年级推,一个都没命中 → 未标年级)筛选。
   * 保留原「本学科优先」排序(不改变候选集,只影响同组内呈现顺序,过滤后顺序不变)。
   */
  const mountGroupedItems: GroupedItem[] =
    mountSlot === 'lecture'
      ? lectureResources.map((r) => ({
        id: r.id,
        name: r.name,
        meta: mountUnitKp != null && r.kpNodeId === mountUnitKp ? '本知识点' : undefined,
        path: resourceGroupPath(r, kpDir),
        kind: r.type,
      }))
      : mountSlot === 'practice'
        // [2026-09-02 A-2] 本课程学科的卷置顶(PaperDto.subject 聚合值);其他学科的卷仍可选但排后
        ? bySubjectFirst(papers.filter((p) => p.type === 'practice'), myCourse?.subject).map((p) => ({
          id: p.id,
          name: p.name,
          meta: `${paperQuestions(p).length} 题 · ${p.totalScore} 分${p.status !== 'published' ? ' · 未发布' : ''}`,
          path: paperGroupPath(p, PAPER_TYPE_LABEL),
          kind: paperGrade(p, kpDir),
        }))
        : mountSlot === 'homework'
          // 任意已发布卷都能布置为课后作业(此前只列 type=homework,练习卷被静默排除;2026-07 用户批准)。
          ? bySubjectFirst(homeworkPaperChoices(papers), myCourse?.subject).map((p) => ({
            id: p.id,
            name: p.name,
            meta: `${paperQuestions(p).length} 题 · ${p.totalScore} 分${p.status !== 'published' ? ' · 未发布' : ''}`,
            path: paperGroupPath(p, PAPER_TYPE_LABEL),
            kind: paperGrade(p, kpDir),
          }))
          : [];
  const mountSelectedId = mountIsOpening
    ? opening.resourceId
    : mountIsHomework
      ? (homeworkSeg?.paperId ?? null)
      : mount
        ? (mount.slot === 'lecture' ? units[mount.unitIdx]?.lecture.resourceId : units[mount.unitIdx]?.practice.paperId)
        : null;

  return (
    <div>
      <PageHead
        title={(
          <span>
            <Link className="text-[15px] font-semibold text-primary hover:underline" to={`/courses?courseId=${lesson.courseId}`}>← 讲次</Link>
            <span className="text-ink-3"> / </span>{lesson.title} · 编排课堂
          </span>
        )}
        sub={(
          <span className="inline-flex items-center gap-2">
            按「知识点单元」编排:开场白 + 若干单元(讲解 · 随堂练 · 小结)· 共 {units.length} 个单元 · 约 {unitsDuration(units)} 分钟
            {lesson.status === 'ready' && <Tag tone="green">已就绪</Tag>}
            {lesson.status === 'in_progress' && <Tag tone="orange">上课中</Tag>}
            {dirty && <Tag tone="orange">有未保存修改</Tag>}
            {readOnly && <Tag tone="gray">他人课程 · 只读</Tag>}
          </span>
        )}
        actions={(
          <>
            <Button onClick={() => void save()} disabled={busy || !dirty || readOnly || lesson.status === 'in_progress'}>保存编排</Button>
            {lesson.status !== 'in_progress' && (
              <Button variant={lesson.status === 'ready' ? 'secondary' : 'primary'} onClick={publish} disabled={busy || readOnly}>发布课堂</Button>
            )}
            {(lesson.status === 'ready' || lesson.status === 'in_progress') && (
              <Button variant="primary" onClick={() => navigate(`/lessons/${lesson.id}/monitor`)}>
                进入课堂监控 →
              </Button>
            )}
          </>
        )}
      />

      <div className="grid items-start gap-4" style={{ gridTemplateColumns: 'minmax(0,1fr) 320px' }}>
        <div className="flex flex-col gap-3">
          {/* 开场白 */}
          <div className="rounded-lg border border-line bg-card p-4 shadow-card">
            <div className="flex items-center justify-between">
              <b className="text-sm">开场白 <span className="text-[12px] font-normal text-ink-3">(可选 · 上课先做引入)</span></b>
              <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-ink-2">
                <input
                  type="checkbox" checked={opening.enabled}
                  onChange={(e) => patchOpening({ enabled: e.target.checked })}
                  aria-label="启用开场白"
                />
                启用开场白
              </label>
            </div>
            {opening.enabled && (
              <div className="mt-3 flex flex-col gap-2.5">
                <textarea
                  value={opening.text}
                  onChange={(e) => patchOpening({ text: e.target.value })}
                  placeholder="开场引导语,如:上节课我们学了……今天我们来研究图象平移。"
                  aria-label="开场白文本"
                  className="min-h-[64px] resize-y rounded-[10px] border-[1.5px] border-line px-3 py-2 text-[13px] outline-none focus:border-primary"
                />
                <div className="flex items-center gap-3 text-[12.5px] text-ink-2">
                  {opening.resourceId != null
                    ? <Tag tone="primary">📎 {resourceById.get(opening.resourceId)?.name ?? `资源 #${opening.resourceId}`}</Tag>
                    : <span className="text-ink-3">未挂课件</span>}
                  <button type="button" className={LINK_CLS} onClick={() => setMount('opening')}>
                    {opening.resourceId != null ? '更换课件' : '挂载课件(可选)'}
                  </button>
                  {opening.resourceId != null && (
                    <button type="button" className="text-[13px] font-medium text-red hover:underline" onClick={() => patchOpening({ resourceId: null })}>移除</button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 知识点单元卡 */}
          {units.length === 0 && (
            <div className="rounded-lg border border-line bg-card shadow-card">
              <EmptyState icon="▦" text="还没有知识点单元" hint="点击下方「添加知识点单元」开始编排" />
            </div>
          )}
          {units.map((u, i) => {
            const warnings = unitWarnings(u);
            return (
              <div key={`unit-${i}`} className="rounded-lg border border-line bg-card shadow-card">
                {/* 单元头:序号 + 知识点 + 排序/删除 */}
                <div className="flex items-center gap-3 border-b border-line px-4 py-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-pill bg-primary text-[13px] font-bold text-card">{CIRCLED[i] ?? i + 1}</span>
                  <button
                    type="button"
                    onClick={() => { setKpKeyword(''); setKpIdx(i); }}
                    className="inline-flex items-center gap-1 text-[13.5px]"
                    aria-label={`单元 ${i + 1} 知识点`}
                  >
                    {u.kpNodeName
                      ? <Tag tone="primary">📘 {u.kpNodeName}</Tag>
                      : <span className="font-semibold text-red hover:underline">＋ 选择知识点</span>}
                  </button>
                  {warnings.length > 0 && <Tag tone="orange" className="ml-1">建议补全:{warnings.join(' · ')}</Tag>}
                  <div className="ml-auto flex items-center gap-1.5">
                    <button type="button" aria-label={`上移单元 ${i + 1}`} disabled={i === 0} onClick={() => moveUnit(i, -1)}
                      className="flex h-6 w-6 items-center justify-center rounded-[7px] border border-line text-[11px] text-ink-2 hover:border-primary hover:text-primary disabled:opacity-40">▲</button>
                    <button type="button" aria-label={`下移单元 ${i + 1}`} disabled={i === units.length - 1} onClick={() => moveUnit(i, 1)}
                      className="flex h-6 w-6 items-center justify-center rounded-[7px] border border-line text-[11px] text-ink-2 hover:border-primary hover:text-primary disabled:opacity-40">▼</button>
                    <button type="button" className="ml-1 text-[13px] font-medium text-red hover:underline"
                      onClick={() => update(units.filter((_, j) => j !== i).map((x, j) => ({ ...x, unitSeq: j + 1 })))}>删除单元</button>
                  </div>
                </div>
                {/* 三段槽 */}
                <div className="flex flex-col divide-y divide-dashed divide-line">
                  {(['lecture', 'practice', 'summary'] as UnitSlotType[]).map((slot) => (
                    <SlotRow
                      key={slot}
                      slot={slot}
                      unit={u}
                      resourceName={u.lecture.resourceId != null ? resourceById.get(u.lecture.resourceId)?.name : undefined}
                      paper={u.practice.paperId != null ? paperById.get(u.practice.paperId) : undefined}
                      onMount={() => setMount({ unitIdx: i, slot: slot === 'summary' ? 'practice' : slot })}
                      onDuration={(v) => patchSlot(i, slot, { durationMin: v })}
                      onToggleGuide={slot === 'practice' ? (v) => patchSlot(i, 'practice', { config: { ...u.practice.config, ai_guide: v } }) : undefined}
                    />
                  ))}
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => update([...(units ?? []), newUnit((units?.length ?? 0) + 1)])}
            className="w-full rounded-lg border-[1.5px] border-dashed border-line bg-card py-3 text-[13.5px] font-semibold text-ink-2 hover:border-primary hover:text-primary"
          >
            + 添加知识点单元
          </button>

          {/* 课后作业(讲次级,独立于知识点单元;C3 #P0/#P0-1) */}
          <div className="rounded-lg border border-line bg-card shadow-card">
            <div className="flex items-center gap-3 border-b border-line px-4 py-3">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-orange-soft text-[15px] text-orange">✦</span>
              <b className="text-sm">课后作业 <span className="text-[12px] font-normal text-ink-3">(挂一份卷 · 独立于知识点单元 · 可立即布置,或等在线课堂下课自动推送)</span></b>
              <div className="ml-auto flex items-center gap-3">
                <button type="button" className={LINK_CLS} onClick={() => setMount('homework')}>
                  {homeworkSeg?.paperId != null ? '更换已有卷' : '选择已有卷'}
                </button>
                <button type="button" className={LINK_CLS} onClick={goToPaper}>
                  {homeworkSeg?.paperId != null ? '去组卷编辑 →' : '新建试卷 / 去组卷 →'}
                </button>
              </div>
            </div>
            <div className="flex items-center gap-3.5 px-4 py-3">
              <div className="min-w-0 flex-1 text-[12.5px] text-ink-2">
                {homeworkSeg?.paperId != null ? (() => {
                  const p = paperById.get(homeworkSeg.paperId!);
                  return p
                    ? <>《{p.name}》 · {paperQuestions(p).length} 题 · 共 {p.totalScore} 分{p.status !== 'published' && <span className="text-red"> · 未发布(发布会被拦截)</span>}</>
                    : <span className="text-ink-3">已挂作业卷 #{homeworkSeg.paperId}</span>;
                })() : (
                  <span className="text-ink-3">未布置课后作业 —— 「去组卷」从题库选题发布作业,或「选择已有卷」挂一份现成卷</span>
                )}
              </div>
              {homeworkSeg?.paperId != null && !readOnly && (
                assigned.has(homeworkSeg.paperId) ? (
                  <Tag tone="green">已布置给学生</Tag>
                ) : (
                  <Button
                    variant="primary"
                    className="!px-3 !py-[6px] !text-[12.5px]"
                    disabled={assigning || paperStatus.get(homeworkSeg.paperId) !== 'published'}
                    title={paperStatus.get(homeworkSeg.paperId) !== 'published' ? '草稿卷需先在试卷库发布' : '现在就推送给本课程全体学生(不必等下课)'}
                    onClick={() => void assignNow()}
                  >
                    {assigning ? '布置中…' : '立即布置'}
                  </Button>
                )
              )}
              {homeworkSeg?.paperId != null && !readOnly && (
                <button type="button" className="shrink-0 text-[13px] font-medium text-red hover:underline" onClick={() => setHomeworkPaper(null)}>移除作业</button>
              )}
            </div>
          </div>
        </div>

        {/* 右:发布门槛 */}
        <div className="flex flex-col gap-3.5">
          <Card title="编排说明">
            <div className="text-[13px] leading-relaxed text-ink-2">
              每个知识点单元产出「讲解 / 随堂练 / 小结」三段,带同一知识点;上课时学生按单元顺序逐段完成,随堂练即时判分,课中可向 AI 助教提问。三段建议齐全,缺失会提示但不强制保存。
            </div>
          </Card>
          <Card title="发布门槛">
            <div className="flex flex-col gap-2 text-[13px] leading-relaxed">
              <div className="text-ink-2">单元可自由增删、调序;发布无需三段全齐。</div>
              {pendingPaper.length === 0 ? (
                <div className="text-green">✅ 暂无待补项,本讲可随时发布</div>
              ) : (
                pendingPaper.map((k) => (
                  <div key={k} className="font-semibold text-red">❌ 有{CHECKLIST_LABEL[k]}需挂一份「已发布」试卷</div>
                ))
              )}
              <div className="mt-1.5 text-xs text-ink-3">仅随堂练 / 课后作业未挂已发布试卷会拦截发布{dirty && ';当前修改未保存,发布时会自动保存'}</div>
            </div>
          </Card>
        </div>
      </div>

      {/* 4201 缺失项 */}
      <Modal
        open={missing != null}
        title="备课检查未通过"
        onClose={() => setMissing(null)}
        footer={<Button onClick={() => setMissing(null)}>继续编排</Button>}
      >
        <div className="text-[13.5px] text-ink-2">以下问题需先解决,才能发布课堂:</div>
        <div className="mt-3 flex flex-col gap-2">
          {(missing ?? []).map((m) => (
            <div key={m} className="rounded-md bg-red-soft px-3.5 py-2.5 text-[13.5px] font-semibold text-red">✕ {m}</div>
          ))}
        </div>
      </Modal>

      {/* 挂载课件 / 选择试卷 */}
      <Modal
        open={mount != null}
        title={mountSlot === 'lecture' ? '挂载课件' : mountSlot === 'homework' ? '选择课后作业试卷' : '选择随堂练试卷'}
        onClose={() => setMount(null)}
      >
        {mountSlot === 'lecture' && coursewareOn && (
          <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-md bg-primary-soft px-3.5 py-2.5 text-[12.5px] text-primary">
            没有合适的课件?
            <button type="button" className="font-bold hover:underline" onClick={() => void goToCoursewareWizard(mountUnitKp)}>
              ✦ AI 生成课件 →
            </button>
          </div>
        )}
        {mountGroupedItems.length === 0 ? (
          <EmptyState icon="▣" text={mountSlot === 'lecture' ? '资源库暂无课件' : mountSlot === 'homework' ? '暂无可用课后作业试卷,可「去组卷」新建' : '暂无可用随堂练试卷'} />
        ) : (
          <GroupedPicker
            items={mountGroupedItems}
            levelLabels={mountSlot === 'lecture' ? ['学科', '年级', '章节'] : ['学科', '类型']}
            kindLabel={mountSlot === 'lecture' ? '课件类型' : '年级'}
            kindOptionLabels={mountSlot === 'lecture' ? RESOURCE_KIND_LABEL : undefined}
            keywordPlaceholder={mountSlot === 'lecture' ? '按课件名搜索…' : '按试卷名搜索…'}
            selectedId={mountSelectedId}
            emptyText="没有符合筛选条件的候选,换个筛选试试"
            onSelect={(itemId) => {
              if (mount == null) return;
              if (mount === 'opening') patchOpening({ resourceId: itemId });
              else if (mount === 'homework') setHomeworkPaper(itemId);
              else if (mount.slot === 'lecture') patchSlot(mount.unitIdx, 'lecture', { resourceId: itemId });
              else patchSlot(mount.unitIdx, 'practice', { paperId: itemId });
              setMount(null);
            }}
          />
        )}
      </Modal>

      {/* 知识点选择 */}
      <Modal open={kpIdx != null} title="选择知识点" onClose={() => setKpIdx(null)}>
        <div className="mb-3">
          <input
            value={kpKeyword}
            onChange={(e) => setKpKeyword(e.target.value)}
            placeholder="搜索知识点名称"
            className="w-full rounded-[10px] border-[1.5px] border-line px-3 py-2 text-[13px] outline-none focus:border-primary"
          />
        </div>
        <button
          type="button"
          className="mb-2 w-full rounded-md border-[1.5px] border-line px-3.5 py-2.5 text-left text-[13px] text-ink-2 hover:border-ink-3"
          onClick={() => { if (kpIdx != null) update(units.map((u, j) => (j === kpIdx ? { ...u, kpNodeId: null, kpNodeName: null } : u))); setKpIdx(null); }}
        >
          不选知识点(清除)
        </button>
        {kpNodes.length === 0 ? (
          <EmptyState icon="▦" text="暂无可选知识点" hint="教材知识图谱未加载或为空" />
        ) : (
          <div className="flex max-h-[46vh] flex-col gap-1.5 overflow-auto">
            {kpNodes
              .filter((n) => !kpKeyword.trim() || n.name.includes(kpKeyword.trim()))
              .map((n) => {
                const selected = kpIdx != null && units[kpIdx]?.kpNodeId === n.id;
                return (
                  <button
                    key={n.id} type="button"
                    className={`flex items-center justify-between rounded-md border-[1.5px] px-3.5 py-2.5 text-left text-[13.5px] ${
                      selected ? 'border-primary bg-primary-soft font-bold text-primary' : 'border-line hover:border-ink-3'
                    }`}
                    onClick={() => { if (kpIdx != null) void selectKp(kpIdx, n); else setKpIdx(null); }}
                  >
                    <span>{n.name}</span>
                    {n.chapter && <small className="text-xs text-ink-3">{n.chapter}</small>}
                  </button>
                );
              })}
          </div>
        )}
      </Modal>
    </div>
  );
}

/** 单元内一段内容槽行(讲解/随堂练/小结) */
function SlotRow({
  slot, unit, resourceName, paper, onMount, onDuration, onToggleGuide,
}: {
  slot: UnitSlotType;
  unit: KpUnit;
  resourceName?: string;
  paper?: PaperDto;
  onMount: () => void;
  onDuration: (v: number) => void;
  onToggleGuide?: (v: boolean) => void;
}) {
  const data = unit[slot];
  const missingPaper = slot === 'practice' && (unit.practice.paperId == null || paper?.status !== 'published');
  let desc: React.ReactNode;
  if (slot === 'lecture') {
    desc = resourceName
      ? <>《{resourceName}》</>
      : <span className="text-ink-3">未挂课件 —— 点右侧「挂载课件」</span>;
  } else if (slot === 'practice') {
    desc = paper
      ? <>《{paper.name}》 · {paperQuestions(paper).length} 题 · 共 {paper.totalScore} 分{paper.status !== 'published' && <span className="text-red"> · 未发布</span>}</>
      : <span className="text-ink-3">未挂题目/卷 —— 点右侧「选择试卷」</span>;
  } else {
    // 2026-09-02 走查 C-1:此前写「AI 按每位学生本单元错题生成 2–4 道巩固题」,服务端并无该能力,改为如实描述
    desc = <>课堂小结:回顾本单元随堂练的对错与错题(错题自动收进错题本)</>;
  }
  return (
    <div className={`flex items-center gap-3.5 px-4 py-3 ${missingPaper ? 'bg-red-soft/30' : ''}`}>
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[15px] ${SLOT_ICON[slot].cls}`}>{SLOT_ICON[slot].glyph}</div>
      <div className="min-w-0 flex-1">
        <b className="text-[13.5px]">{UNIT_SLOT_LABEL[slot]}</b>
        <div className="mt-0.5 truncate text-[12.5px] text-ink-2">{desc}</div>
        {slot === 'practice' && onToggleGuide && (
          <label className="mt-1 inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-ink-2">
            <input type="checkbox" checked={unit.practice.config.ai_guide !== false} onChange={(e) => onToggleGuide(e.target.checked)} aria-label="随堂练引导模式" />
            引导模式(只引导思路,不直接报答案)
          </label>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5 text-[12.5px] text-ink-2">
        <input
          type="number" min={0} max={180}
          className="w-14 rounded-[8px] border-[1.5px] border-line px-2 py-1 text-center text-[13px] tabular-nums focus:border-primary focus:outline-none"
          value={data.durationMin}
          onChange={(e) => onDuration(Math.max(0, Number(e.target.value) || 0))}
          aria-label={`${UNIT_SLOT_LABEL[slot]}时长(分钟)`}
        />
        分钟
      </div>
      {slot !== 'summary' && (
        <button type="button" className={`${LINK_CLS} shrink-0`} onClick={onMount}>
          {slot === 'lecture' ? (resourceName ? '更换课件' : '挂载课件') : (paper ? '更换试卷' : '选择试卷')}
        </button>
      )}
    </div>
  );
}
