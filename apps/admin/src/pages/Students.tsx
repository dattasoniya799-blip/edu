/** 学生管理(原型 a-students):筛选 + 列表 + 添加 + 档案 + 重置密码 + 停用 + 解绑(档案内) */
import { useCallback, useEffect, useState } from 'react';
import type { CourseDto, StudentDto, UserStatus } from '@jingyun/contracts';
import { Button, Card, EmptyState, Table, Tag, useToast } from '@jingyun/ui';
import { api } from '../api';
import { ConfirmModal } from '../components/ConfirmModal';
import { Select, TextInput, Toolbar, LinkButton } from '../components/controls';
import { ResetPasswordModal, type ResetPasswordTarget } from '../components/ResetPasswordModal';
import { Pager } from '../components/Pager';
import { StudentFormModal } from '../components/StudentFormModal';
import { StudentProfileModal } from '../components/StudentProfileModal';
import { formatDurationHM } from '../lib/format';
import { CLASS_TYPE_TONE, STUDENT_STATUS } from '../lib/labels';
import { PageHead } from './Shell';

const SIZE = 10;

export function Students() {
  const [rows, setRows] = useState<StudentDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  /** 加载失败:此前只弹 2.4 秒 toast,表格落到「还没有学生」—— 空表格和加载失败是两回事 */
  const [loadError, setLoadError] = useState(false);
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [courseId, setCourseId] = useState('');
  const [courses, setCourses] = useState<CourseDto[]>([]);
  const filtered = keyword.trim() !== '' || status !== '' || courseId !== '';
  // 弹窗状态
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StudentDto | null>(null);
  const [profileId, setProfileId] = useState<number | null>(null);
  const [resetStudent, setResetStudent] = useState<ResetPasswordTarget | null>(null);
  const [disableTarget, setDisableTarget] = useState<StudentDto | null>(null);
  const { toast } = useToast();

  const openAdd = () => { setEditing(null); setFormOpen(true); };
  const openEdit = (s: StudentDto) => { setEditing(s); setFormOpen(true); };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const r = await api.get('/admin/students', {
        query: {
          page, size: SIZE,
          ...(keyword.trim() ? { keyword: keyword.trim() } : {}),
          ...(status ? { status: status as UserStatus } : {}),
          ...(courseId ? { courseId: Number(courseId) } : {}),
        },
      });
      setRows(r.data.items);
      setTotal(r.data.total);
    } catch {
      setRows([]);
      setTotal(0);
      setLoadError(true);
      toast('学生列表加载失败', { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [page, keyword, status, courseId, toast]);

  const disableStudent = async () => {
    if (!disableTarget) return;
    // 与 Teachers 页同口径:停用失败不静默
    try {
      await api.del('/admin/students/{id}', { params: { id: disableTarget.id } });
      toast(`已停用 ${disableTarget.name} 的账号`);
      setDisableTarget(null);
      await load();
    } catch {
      toast('停用失败,请重试');
    }
  };

  const enableStudent = async (s: StudentDto) => {
    try {
      await api.post('/admin/students/{id}/enable', { params: { id: s.id } });
      toast(`已恢复启用 ${s.name}`);
      await load();
    } catch {
      toast('启用失败,请重试');
    }
  };

  useEffect(() => { void load(); }, [load]);

  // 课程筛选 + 添加/编辑学生的可选课程(按单页上限 50 分页拉齐,使第 51+ 门课亦可选)
  useEffect(() => {
    (async () => {
      const all: CourseDto[] = [];
      let p = 1;
      let t = Number.POSITIVE_INFINITY;
      while (all.length < t) {
        const r = await api.get('/admin/courses', { query: { page: p, size: 50 } });
        all.push(...(r.data.items as CourseDto[]));
        t = r.data.total;
        if (r.data.items.length === 0) break;
        p += 1;
      }
      setCourses(all);
    })().catch(() => undefined);
  }, []);

  return (
    <div>
      <PageHead
        title="学生管理"
        sub={`共 ${total} 名学生 · 一名学生可同时报多门课程 · 学生可用学号 + 密码在电脑网页或平板登录`}
        actions={<Button variant="primary" onClick={openAdd}>+ 添加学生</Button>}
      />
      <Card bodyClassName="!p-0">
        <Toolbar>
          <TextInput
            className="w-60"
            placeholder="搜索姓名 / 学号"
            value={keyword}
            onChange={(e) => { setKeyword(e.target.value); setPage(1); }}
          />
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">全部状态</option>
            <option value="active">正常</option>
            <option value="disabled">已停用</option>
            <option value="pending">待激活</option>
          </Select>
          <Select value={courseId} onChange={(e) => { setCourseId(e.target.value); setPage(1); }}>
            <option value="">全部课程</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Toolbar>
        <Table<StudentDto>
          loading={loading}
          rows={rows}
          rowKey={(s) => s.id}
          empty={loadError ? (
            <EmptyState
              icon="⚠"
              text="学生列表加载失败"
              hint="可能是网络波动,请重试"
              action={<Button variant="primary" onClick={() => void load()}>重新加载</Button>}
            />
          ) : filtered ? (
            <EmptyState
              icon="◌"
              text="没有符合筛选条件的学生"
              hint="换个关键词、状态或课程试试;库里是有学生的,只是当前条件筛不到"
              action={<Button onClick={() => { setKeyword(''); setStatus(''); setCourseId(''); setPage(1); }}>清空筛选</Button>}
            />
          ) : (
            <EmptyState text="还没有学生,点击右上角「+ 添加学生」" />
          )}
          columns={[
            { key: 'name', title: '姓名', render: (s) => <b>{s.name}</b> },
            { key: 'studentNo', title: '学号' },
            { key: 'grade', title: '年级' },
            {
              key: 'courses', title: '在读课程',
              render: (s) =>
                s.courses.length ? (
                  <span className="flex flex-wrap gap-1">
                    {s.courses.map((c) => <Tag key={c.id} tone={CLASS_TYPE_TONE[c.classType]}>{c.name}</Tag>)}
                  </span>
                ) : '—',
            },
            { key: 'weekStudySec', title: '近 7 日学习时长', render: (s) => formatDurationHM(s.weekStudySec) },
            { key: 'status', title: '状态', render: (s) => <Tag tone={STUDENT_STATUS[s.status].tone}>{STUDENT_STATUS[s.status].label}</Tag> },
            {
              key: 'ops', title: '操作',
              render: (s) => (
                <span className="flex gap-3">
                  <LinkButton onClick={() => openEdit(s)}>编辑</LinkButton>
                  <LinkButton onClick={() => setProfileId(s.id)}>详情</LinkButton>
                  {s.status === 'disabled' ? (
                    <LinkButton onClick={() => void enableStudent(s)}>恢复启用</LinkButton>
                  ) : (
                    <>
                      <LinkButton onClick={() => setResetStudent({ id: s.id, name: s.name, no: s.studentNo, role: 'student' })}>
                        重置密码
                      </LinkButton>
                      <LinkButton danger onClick={() => setDisableTarget(s)}>停用</LinkButton>
                    </>
                  )}
                </span>
              ),
            },
          ]}
        />
        {!loading && <Pager page={page} size={SIZE} total={total} onChange={setPage} />}
      </Card>

      <StudentFormModal
        open={formOpen}
        initial={editing}
        courses={courses}
        onClose={() => setFormOpen(false)}
        onSaved={(created) => {
          void load();
          // 新建学生后自动取首登明文密码(auto),直接弹窗展示;编辑学生不触发重置密码
          if (created) {
            setResetStudent({ id: created.id, name: created.name, no: created.studentNo, role: 'student', auto: true });
          }
        }}
      />
      <StudentProfileModal
        studentId={profileId}
        onClose={() => setProfileId(null)}
        onResetPassword={(t) => setResetStudent(t)}
      />
      <ResetPasswordModal target={resetStudent} onClose={() => setResetStudent(null)} />
      <ConfirmModal
        open={!!disableTarget}
        title="停用学生账号"
        confirmText="确认停用"
        onConfirm={disableStudent}
        onClose={() => setDisableTarget(null)}
      >
        停用后 <b className="text-ink">{disableTarget?.name}</b> 将无法登录,其学习数据保留。确定停用吗?
      </ConfirmModal>
    </div>
  );
}
