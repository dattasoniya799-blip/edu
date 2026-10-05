/**
 * 独立组卷(试卷库内新建/编辑,不依附讲次)。
 * 痛点:此前唯一的组卷页绑死讲次(/lessons/:id/paper,建完即挂 homework 环节并发作业),
 *   试卷库的「新建/编辑」只能跳回讲次编排。本页直接建/改试卷:
 *   - 新建 /papers/new  → POST /papers(只建卷,不创建 assignment、不挂讲次)
 *   - 编辑 /papers/:id/edit → GET /papers/{id} 回填 → PUT /papers/{id}
 * 复用讲次版组卷的选题/分值核心:QuestionPicker(题库选题弹窗)+ SelectedQuestionList(分值表)
 *   + lib/paper(分值汇总/校验/PaperInput 变换)。被作业引用的卷 PUT → 4302,友好提示。
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { PaperDto, PaperType, QuestionDto } from '@jingyun/contracts';
import { Button, Card, Skeleton, useToast } from '@jingyun/ui';
import { api } from '../../api';
import { PageHead } from '../Shell';
import { bizError } from '../lesson/lib/segments';
import { toPaperInput, toggleQuestion, totalScore, validatePaper, type PaperItem } from './lib/paper';
import { PAPER_TYPE_LABEL } from './lib/paperLibrary';
import { collectQuestionPages } from './lib/questionLibrary';
import { SelectedQuestionList } from './components/SelectedQuestionList';
import { QuestionPicker } from './components/QuestionPicker';

/** 独立卷可选类型(不依附环节,故三类都可选;顺序与试卷库页签一致) */
const TYPE_OPTIONS: PaperType[] = ['practice', 'homework', 'exam'];

export function PaperEditorPage() {
  const { id } = useParams();
  const paperId = id ? Number(id) : null;
  const isEdit = paperId != null;
  const navigate = useNavigate();
  const { toast } = useToast();

  const [questions, setQuestions] = useState<QuestionDto[]>([]);
  /** 已拉取过的题目详情累积表(跨学科切换保留),供已选题列表回填题干 */
  const [knownById, setKnownById] = useState<Map<number, QuestionDto>>(new Map());
  /** 学科筛选:独立组卷默认全部('') */
  const [subject, setSubject] = useState('');
  /** 知识点筛选(选题弹窗级联选中;null = 不限,变更走服务端 tagNodeId 过滤) */
  const [tagNodeId, setTagNodeId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<PaperType>('homework');
  /** 编辑态:已加载卷的状态(draft / published),决定顶栏按钮组 */
  const [loadedStatus, setLoadedStatus] = useState<string>('published');
  const [items, setItems] = useState<PaperItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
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
    }).then((r) => ({ items: r.data.items as QuestionDto[], total: r.data.total }));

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
    // 独立组卷默认全部学科(subject='');教师可在选题弹窗按学科收窄
    Promise.all([
      collectQuestionPages(fetchQuestionPage, ''),
      isEdit ? api.get('/papers/{id}', { params: { id: paperId } }) : Promise.resolve(null),
    ])
      .then(([qc, p]) => {
        applyQuestions(qc.questions);
        if (qc.truncated) toast('题库题目较多,已载入前 1000 道用于组卷;可在选题弹窗搜索缩小范围');
        if (p) {
          const paper = p.data;
          setName(paper.name);
          setType(paper.type);
          setLoadedStatus(paper.status);
          setItems(paper.questions.map((pq) => ({ questionId: pq.questionId, score: pq.score })));
        }
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
    // paperId 进入页面时确定;切换 new/edit 是不同路由,会重挂载
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paperId]);

  /** 选题弹窗切换学科 → 知识点筛选复位,按新学科重新拉题(已选题详情由 knownById 累积保留) */
  const onSubjectChange = async (subj: string) => {
    setSubject(subj);
    setTagNodeId(null);
    const qc = await collectQuestionPages(fetchQuestionPage, subj);
    applyQuestions(qc.questions);
    if (qc.truncated) toast('题库题目较多,已载入前 1000 道用于组卷;可在选题弹窗搜索缩小范围');
  };

  /** 选题弹窗选中/清除知识点 → 服务端按 tagNodeId 重新拉题 */
  const onTagNodeChange = async (nodeId: number | null) => {
    setTagNodeId(nodeId);
    const qc = await collectQuestionPages(fetchQuestionPage, subject, nodeId ?? undefined);
    applyQuestions(qc.questions);
    if (qc.truncated) toast('题库题目较多,已载入前 1000 道用于组卷;可在选题弹窗搜索缩小范围');
  };

  const qById = knownById;
  const total = totalScore(items);

  const patchScore = (questionId: number, score: number) =>
    setItems((prev) => prev.map((it) => (it.questionId === questionId ? { ...it, score } : it)));
  const remove = (questionId: number) => setItems((prev) => prev.filter((it) => it.questionId !== questionId));
  const toggle = (q: QuestionDto) => setItems((prev) => toggleQuestion(prev, q.id, q.type));

  /**
   * [2026-09-02 F-6] 试卷可存草稿:新建给「保存草稿 / 创建并发布」,草稿卷编辑给「保存草稿 / 发布」,
   * 已发布卷只有「保存试卷」(状态不回退)。status 随 PaperInput 一起提交(缺省保持原状 / published)。
   */
  const onSave = async (nextStatus?: 'draft' | 'published') => {
    const errors = validatePaper(name, items, '试卷');
    if (errors.length) { toast(errors[0]); return; }
    setBusy(true);
    const input = { ...toPaperInput(name, type, items), ...(nextStatus ? { status: nextStatus } : {}) };
    try {
      if (isEdit) {
        await api.put('/papers/{id}', { params: { id: paperId }, body: input });
        toast(nextStatus === 'published' && loadedStatus !== 'published' ? '试卷已发布,可挂到讲次或布置为作业' : nextStatus === 'draft' ? '草稿已保存' : '试卷已保存');
      } else {
        await api.post('/papers', { body: input });
        toast(nextStatus === 'draft' ? '草稿已保存,发布后才能挂到讲次或布置作业' : '试卷已创建并发布');
      }
      navigate('/papers');
    } catch (e) {
      const biz = bizError(e);
      toast(biz?.code === 4302 ? '该试卷已被作业引用,禁止修改(可在库内新建一份)' : e instanceof Error ? e.message : '保存失败');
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

  return (
    <div>
      <PageHead
        title={(
          <span>
            <Link className="text-[15px] font-semibold text-primary hover:underline" to="/papers">← 试卷库</Link>
            <span className="text-ink-3"> / </span>{isEdit ? '编辑试卷' : '新建试卷'}
          </span>
        )}
        sub="从题库挑题组成一份独立试卷;保存后在试卷库集中复用,可后续挂到讲次或布置为作业"
        actions={(
          <>
            <Button onClick={() => setPickerOpen(true)}>+ 从题库选题</Button>
            {isEdit && loadedStatus === 'published' ? (
              <Button variant="primary" onClick={() => void onSave()} disabled={busy || loadError}>保存试卷</Button>
            ) : (
              <>
                <Button onClick={() => void onSave('draft')} disabled={busy || loadError} title="保存为草稿:可继续编辑,发布前不能挂讲次 / 布置作业">保存草稿</Button>
                <Button variant="primary" onClick={() => void onSave('published')} disabled={busy || loadError}>{isEdit ? '发布' : '创建并发布'}</Button>
              </>
            )}
          </>
        )}
      />

      {loadError ? (
        <div className="rounded-lg border border-line bg-card px-5 py-8 text-center text-[13px] text-ink-2 shadow-card">
          试卷加载失败,可能是网络波动。
          <button type="button" className="ml-2 font-semibold text-primary hover:underline" onClick={() => navigate(0)}>重新加载</button>
        </div>
      ) : (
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

          {/* 右:试卷信息 */}
          <Card title="试卷信息">
            <div className="flex flex-col gap-3.5 text-[13px]">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-ink-2">试卷名称</span>
                <input
                  className="rounded-[10px] border-[1.5px] border-line px-3 py-2 text-[13px] focus:border-primary focus:outline-none"
                  placeholder="如:第 4 讲随堂练 · 一次函数"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-ink-2">试卷类型</span>
                <select
                  className="rounded-[10px] border-[1.5px] border-line bg-card px-3 py-2 text-[13px]"
                  value={type}
                  onChange={(e) => setType(e.target.value as PaperType)}
                >
                  {TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>{PAPER_TYPE_LABEL[t]}</option>
                  ))}
                </select>
              </label>
              <div className="rounded-md bg-bg px-3 py-2.5 text-xs leading-relaxed text-ink-3">
                独立组卷只建/改试卷本身,不创建作业、不挂讲次。要布置给学生,请到对应讲次「组卷」或作业流程引用本卷。
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* 题库选题弹窗(B3 题库同源数据:仅已入库题) */}
      <QuestionPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        questions={questions}
        items={items}
        onToggle={toggle}
        subject={subject}
        onSubjectChange={onSubjectChange}
        tagNodeId={tagNodeId}
        onTagNodeChange={onTagNodeChange}
      />
    </div>
  );
}
