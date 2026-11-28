/**
 * 课后作业组卷(原型 v0.4 id=t-paper)
 * 已选题列表(分值编辑 + 实时总分)+ 发布设置(名称/截止时间;恒发本课程全体)+ 题库选题弹窗(与 B3 题库同口径数据)
 * 发布作业 = 保存试卷(POST/PUT /papers)→ POST /assignments → 挂载到讲次 homework 环节
 * 裁剪口径(MVP 手册 1.1):AI 组卷建议、定时发布延后;截止时间保留
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ERROR_CODES } from '@jingyun/contracts';
import type { QuestionDto } from '@jingyun/contracts';
import { Button, Card, EmptyState, Skeleton, Tag, useToast } from '@jingyun/ui';
import { api, type GetData } from '../../api';
import { PageHead } from '../Shell';
import { bizError, newSegment, reseq } from '../lesson/lib/segments';
import { fmtDateTime } from '../course/lib/format';
import { defaultScore, toPaperInput, totalScore, validatePaper, type PaperItem } from './lib/paper';
import { collectQuestionPages, resolveDefaultSubject } from './lib/questionLibrary';
import { SelectedQuestionList } from './components/SelectedQuestionList';
import { QuestionPicker } from './components/QuestionPicker';

/** 截止时间默认值 = 明天 21:00(本地时区,datetime-local 形状 YYYY-MM-DDTHH:mm) */
function defaultDueAt(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T21:00`;
}

export function PaperBuilderPage() {
  const { id } = useParams();
  const lessonId = Number(id);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [lesson, setLesson] = useState<GetData<'/lessons/{id}'> | null>(null);
  const [questions, setQuestions] = useState<QuestionDto[]>([]);
  /** 已拉取过的题目详情累积表(跨学科切换保留),供已选题列表回填题干,避免切换学科后详情丢失 */
  const [knownById, setKnownById] = useState<Map<number, QuestionDto>>(new Map());
  /** 学科筛选:默认预选本讲次所属课程的学科('' = 全部) */
  const [subject, setSubject] = useState('');
  /** 知识点筛选(选题弹窗级联选中;null = 不限,变更走服务端 tagNodeId 过滤) */
  const [tagNodeId, setTagNodeId] = useState<number | null>(null);
  const [paperId, setPaperId] = useState<number | null>(Number(searchParams.get('paperId')) || null);
  const [name, setName] = useState('');
  const [items, setItems] = useState<PaperItem[]>([]);
  const [dueAt, setDueAt] = useState(defaultDueAt);
  const [publishStrategy, setPublishStrategy] = useState<'immediate' | 'after_class'>('immediate');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  /** GET /questions?status=published(&subject&tagNodeId),供 collectQuestionPages 分页拉齐 */
  const fetchQuestionPage = (page: number, size: number, subj?: string, nodeId?: number) =>
    api.get('/questions', {
      query: {
        page, size, status: 'published',
        ...(subj ? { subject: subj } : {}),
        ...(nodeId != null ? { tagNodeId: nodeId } : {}),
      },
    }).then((r) => ({ items: r.data.items, total: r.data.total }));

  /** 拉取结果写入 questions(选题弹窗数据源)并累积进 knownById(已选题详情回填) */
  const applyQuestions = (qs: QuestionDto[]) => {
    setQuestions(qs);
    setKnownById((prev) => {
      const next = new Map(prev);
      for (const q of qs) next.set(q.id, q);
      return next;
    });
  };

  useEffect(() => {
    setLoading(true);
    setLoadError(false);
    const initialPaperId = Number(searchParams.get('paperId')) || null;
    Promise.all([
      api.get('/lessons/{id}', { params: { id: lessonId } }),
      api.get('/teacher/courses'),
      initialPaperId ? api.get('/papers/{id}', { params: { id: initialPaperId } }) : Promise.resolve(null),
    ])
      .then(async ([l, cs, p]) => {
        const lessonData = l.data;
        setLesson(lessonData);
        // 默认预选本讲次所属课程的学科,只拉该学科的题(减少翻页量)
        const subj = resolveDefaultSubject(cs.data, lessonData.courseId);
        setSubject(subj);
        const qc = await collectQuestionPages(fetchQuestionPage, subj);
        applyQuestions(qc.questions);
        if (qc.truncated) toast('题库题目较多,已载入前 1000 道用于组卷;可在选题弹窗搜索缩小范围');
        if (p) {
          const paper = p.data;
          setName(paper.name);
          setItems(paper.questions.map((pq) => ({ questionId: pq.questionId, score: pq.score })));
        } else {
          setName(`${lessonData.title.replace(' · ', '课后作业 · ')}`);
        }
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
    // searchParams 仅取初始值(进入页面时确定要编辑的卷)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, reload]);

  /** 选题弹窗切换学科 → 知识点筛选复位,按新学科重新拉题(已选题详情由 knownById 累积保留) */
  const onSubjectChange = async (subj: string) => {
    setSubject(subj);
    setTagNodeId(null);
    try {
      const qc = await collectQuestionPages(fetchQuestionPage, subj);
      applyQuestions(qc.questions);
      if (qc.truncated) toast('题库题目较多,已载入前 1000 道用于组卷;可在选题弹窗搜索缩小范围');
    } catch {
      toast('题库加载失败,请重试', { variant: 'error' });
    }
  };

  /** 选题弹窗选中/清除知识点 → 服务端按 tagNodeId 重新拉题 */
  const onTagNodeChange = async (nodeId: number | null) => {
    setTagNodeId(nodeId);
    try {
      const qc = await collectQuestionPages(fetchQuestionPage, subject, nodeId ?? undefined);
      applyQuestions(qc.questions);
      if (qc.truncated) toast('题库题目较多,已载入前 1000 道用于组卷;可在选题弹窗搜索缩小范围');
    } catch {
      toast('题库加载失败,请重试', { variant: 'error' });
    }
  };

  const qById = knownById;
  const total = totalScore(items);

  const patchScore = (questionId: number, score: number) =>
    setItems((prev) => prev.map((it) => (it.questionId === questionId ? { ...it, score } : it)));
  const remove = (questionId: number) => setItems((prev) => prev.filter((it) => it.questionId !== questionId));
  const add = (q: QuestionDto) => setItems((prev) =>
    prev.some((it) => it.questionId === q.id) ? prev : [...prev, { questionId: q.id, score: defaultScore(q.type) }]);

  /** 保存试卷(创建即 published,A4 口径)+ 挂载到讲次 homework 环节;返回 paperId */
  const savePaper = async (): Promise<number | null> => {
    const errors = validatePaper(name, items);
    if (errors.length) { toast(errors[0]); return null; }
    const input = toPaperInput(name, 'homework', items);
    try {
      let pid = paperId;
      if (pid) {
        await api.put('/papers/{id}', { params: { id: pid }, body: input });
      } else {
        const created = await api.post('/papers', { body: input });
        pid = created.data.id;
        setPaperId(pid);
      }
      // 挂载:homework 环节 paperId 指向本卷(无 homework 环节则追加一个)
      const segResp = await api.get('/lessons/{id}/segments', { params: { id: lessonId } });
      const segs = segResp.data;
      const next = segs.some((s) => s.type === 'homework')
        ? segs.map((s) => (s.type === 'homework' ? { ...s, paperId: pid } : s))
        : [...segs, { ...newSegment('homework', segs.length + 1), paperId: pid }];
      await api.put('/lessons/{id}/segments', { params: { id: lessonId }, body: reseq(next) });
      return pid;
    } catch (e) {
      const biz = bizError(e);
      toast(
        biz?.code === ERROR_CODES.PAPER_ASSIGNED ? '该试卷已被作业引用,禁止修改(可新建一份)'
          : e instanceof Error ? e.message : '保存失败',
        { variant: 'error' },
      );
      return null;
    }
  };

  const onSave = async () => {
    setBusy(true);
    const pid = await savePaper();
    setBusy(false);
    if (pid) toast('试卷已保存并挂载到讲次');
  };

  const onPublish = async () => {
    if (!lesson) return;
    setBusy(true);
    try {
      const pid = await savePaper();
      if (!pid) return;
      if (publishStrategy === 'immediate') {
        await api.post('/assignments', {
          body: {
            paperId: pid,
            lessonId,
            kind: 'homework',
            target: { courseId: lesson.courseId },
            // 截止时间可被清空(datetime-local 允许空串);契约里 dueAt 本就是可选项,
            // 空串不能进 new Date(…).toISOString()(抛 RangeError),直接不带该字段
            ...(dueAt ? { dueAt: new Date(dueAt).toISOString() } : {}),
          },
        });
        toast('课后作业已立即发布给本班学生', { variant: 'success' });
      } else {
        toast('课后作业卷已挂载到讲次,将在在线课堂下课后自动推送给本班学生', { variant: 'success' });
      }
      navigate(`/lessons/${lessonId}/arrange`);
    } catch (e) {
      toast(e instanceof Error ? e.message : '发布失败', { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div>
        <Skeleton className="mb-5 h-9 w-2/3" />
        <div className="grid gap-4" style={{ gridTemplateColumns: 'minmax(0,1fr) 320px' }}>
          <Skeleton lines={4} className="h-20 w-full" />
          <Skeleton lines={4} className="h-12 w-full" />
        </div>
      </div>
    );
  }
  if (loadError) {
    return (
      <div className="rounded-lg border border-line bg-card shadow-card">
        <EmptyState
          icon="⚠"
          text="组卷数据加载失败"
          hint="可能是网络波动,请重试"
          action={(
            <div className="flex gap-2.5">
              <Button onClick={() => navigate(`/lessons/${lessonId}/arrange`)}>返回编排课堂</Button>
              <Button variant="primary" onClick={() => setReload((n) => n + 1)}>重新加载</Button>
            </div>
          )}
        />
      </div>
    );
  }
  if (!lesson) {
    return <EmptyState icon="▦" text="讲次不存在" action={<Button onClick={() => navigate('/courses')}>返回讲次列表</Button>} />;
  }

  return (
    <div>
      <PageHead
        title={(
          <span>
            <Link className="text-[15px] font-semibold text-primary hover:underline" to={`/lessons/${lessonId}/arrange`}>← 编排课堂</Link>
            <span className="text-ink-3"> / </span>{lesson.title} · 课后作业组卷
          </span>
        )}
        sub="从题库挑题组成作业,发布即布置给本课程全体学生(学生端立即可见),并挂到讲次课后作业环节"
        actions={(
          <>
            <Button onClick={() => setPickerOpen(true)}>+ 继续从题库选题</Button>
            <Button onClick={onSave} disabled={busy}>保存试卷</Button>
            <Button variant="primary" onClick={onPublish} disabled={busy}>发布作业</Button>
          </>
        )}
      />

      <div className="grid items-start gap-4" style={{ gridTemplateColumns: 'minmax(0,1fr) 320px' }}>
        {/* 左:已选题 + 分值 */}
        <Card
          title={<span>已选 {items.length} 题 · 当前总分 <span className="tabular-nums text-primary">{total}</span> 分</span>}
          extra={<button type="button" className="font-semibold text-primary hover:underline" onClick={() => setPickerOpen(true)}>去题库选题 →</button>}
          bodyClassName="p-0"
        >
          <SelectedQuestionList
            items={items}
            qById={qById}
            onScoreChange={patchScore}
            onRemove={remove}
            onPick={() => setPickerOpen(true)}
          />
        </Card>

        {/* 右:发布设置 */}
        <Card title="发布设置">
          <div className="flex flex-col gap-3.5 text-[13px]">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-ink-2">作业名称</span>
              <input
                className="rounded-[10px] border-[1.5px] border-line px-3 py-2 text-[13px] focus:border-primary focus:outline-none"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-ink-2">截止时间</span>
              <input
                type="datetime-local"
                className="rounded-[10px] border-[1.5px] border-line px-3 py-2 text-[13px] tabular-nums focus:border-primary focus:outline-none"
                value={dueAt}
                onChange={(e) => setDueAt(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-ink-2">推送时机</span>
              <select
                aria-label="推送时机"
                className="rounded-[10px] border-[1.5px] border-line bg-card px-3 py-2 text-[13px] focus:border-primary focus:outline-none"
                value={publishStrategy}
                onChange={(e) => setPublishStrategy(e.target.value as 'immediate' | 'after_class')}
              >
                <option value="immediate">立即发布给本班学生</option>
                <option value="after_class">仅挂载讲次,等下课自动推送</option>
              </select>
            </label>
            {/* [2026-08-31 假功能下线] 原 Tag「AI 预批 + 教师复核」与 photo_pregrade=off 不符,改为如实口径 */}
            <div className="flex items-center justify-between rounded-md bg-bg px-3 py-2.5 text-xs text-ink-2">
              <span>解答题批改</span>
              <Tag tone="violet">教师批改出分</Tag>
            </div>
            <div className="rounded-md bg-bg px-3 py-2.5 text-xs leading-relaxed text-ink-3">
              {publishStrategy === 'immediate'
                ? `立即发布:点击「发布作业」后本班学生端立即可见,截止 ${dueAt ? fmtDateTime(new Date(dueAt).toISOString()) : '未设置'};客观题提交后立即自动批改。`
                : '下课自动推送:仅将试卷挂到本讲课后作业环节,待在线课堂下课时由系统统一推送给本班学生。'}
            </div>
          </div>
        </Card>
      </div>

      {/* 题库选题弹窗(B3 题库同源数据:仅已入库题) */}
      <QuestionPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        questions={questions}
        items={items}
        onToggle={(q) => (items.some((it) => it.questionId === q.id) ? remove(q.id) : add(q))}
        subject={subject}
        onSubjectChange={onSubjectChange}
        tagNodeId={tagNodeId}
        onTagNodeChange={onTagNodeChange}
      />
    </div>
  );
}
