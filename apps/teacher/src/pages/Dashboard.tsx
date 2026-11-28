import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { CourseDto, LessonDto } from '@jingyun/contracts';
import { Button, Card, EmptyState, ProgressBar, StatCard, Tag } from '@jingyun/ui';
import { api } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { PageHead } from './Shell';
import { courseArrangeTo, courseListTo } from './course/lib/nav';

const CLASS_TYPE_LABEL = { group: '班课', one_on_one: '一对一', one_on_three: '一对三' } as const;

export function Dashboard() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<CourseDto[]>([]);
  const [monitorLessons, setMonitorLessons] = useState<Record<number, LessonDto>>({});
  const [pending, setPending] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false); // REV-front #2:区分加载失败(可重试)与空态

  const load = useCallback(() => {
    setLoaded(false);
    setError(false);
    Promise.all([api.get('/teacher/courses'), api.get('/grading/pending')])
      .then(async ([c, g]) => {
        const courseList = c.data as CourseDto[];
        setCourses(courseList); // openapi Course.status 为宽松 string,收窄为 DTO 联合类型
        setPending(g.data.reduce((sum, x) => sum + x.pendingCount, 0));
        const byCourse: Record<number, LessonDto> = {};
        await Promise.all(courseList.map(async (course) => {
          try {
            const lr = await api.get('/courses/{id}/lessons', { params: { id: course.id } });
            const list = lr.data as LessonDto[];
            const active = list.find((l) => l.status === 'in_progress') ?? list.find((l) => l.status === 'ready');
            if (active) byCourse[course.id] = active;
          } catch {
            /* 讲次摘要拉取失败不阻断工作台 */
          }
        }));
        setMonitorLessons(byCourse);
      })
      .catch(() => setError(true))
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <PageHead title={`${me?.name ?? ''} 老师,你好`} sub="今天的备课与批改安排都在这里" />
      {/* [2026-08-31 假功能下线] 原第四卡「AI 预批 · 已开启」为写死文案(与 photo_pregrade=off 不符),已移除 */}
      <div className="mb-5 grid grid-cols-2 gap-4 xl:grid-cols-3">
        <StatCard ribbon="primary" label="在带课程" value={loaded ? courses.length : '—'} />
        <Link to="/grading" aria-label="去批改复核">
          <StatCard ribbon="orange" label="待复核答卷" value={loaded ? pending : '—'} delta="点击进入批改复核 →" />
        </Link>
        <StatCard ribbon="green" label="本周讲次" value={loaded ? courses.filter((c) => c.nextLessonAt).length : '—'} />
      </div>
      <Card title="我的课程">
        {error ? (
          <EmptyState icon="⚠" text="课程加载失败" hint="可能是网络波动,请重试"
            action={<Button variant="primary" onClick={load}>重新加载</Button>} />
        ) : !loaded || courses.length ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {courses.map((c) => (
              <div key={c.id} className="rounded-md border border-line p-4">
                <div className="flex items-center justify-between">
                  <b className="text-sm">{c.name}</b>
                  <Tag tone={c.classType === 'one_on_one' ? 'violet' : 'primary'}>{CLASS_TYPE_LABEL[c.classType]}</Tag>
                </div>
                <div className="mt-1.5 text-xs text-ink-2">
                  进度 第 {c.currentLesson}/{c.totalLessons} 讲 · {c.studentCount} 名学生
                  {c.nextLessonAt && ` · 下次 ${new Date(c.nextLessonAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`}
                </div>
                <ProgressBar className="mt-3" value={Math.round((c.currentLesson / c.totalLessons) * 100)} tone="primary" />
                {/* C2 #8:两入口落点不同 —— 讲次列表=看时间线;编排课堂=进下一讲编排页;已就绪/上课中讲次直达课堂监控 */}
                <div className="mt-3.5 flex flex-wrap gap-2">
                  <Button className="!px-3 !py-1.5 !text-xs" onClick={() => navigate(courseListTo(c.id))}>讲次列表</Button>
                  {monitorLessons[c.id] ? (
                    <>
                      {monitorLessons[c.id].status !== 'in_progress' && (
                        <Button className="!px-3 !py-1.5 !text-xs" onClick={() => navigate(courseArrangeTo(c.id))}>
                          编排课堂
                        </Button>
                      )}
                      <Button
                        variant="primary"
                        className="!px-3 !py-1.5 !text-xs"
                        onClick={() => navigate(`/lessons/${monitorLessons[c.id].id}/monitor`)}
                      >
                        进入课堂监控
                      </Button>
                    </>
                  ) : (
                    <Button variant="primary" className="!px-3 !py-1.5 !text-xs" onClick={() => navigate(courseArrangeTo(c.id))}>
                      编排课堂
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState text="还没有在带课程" hint="请联系管理员创建课程并分配给你;分配后在「我的课程」逐讲设置上课时间" />
        )}
      </Card>
    </div>
  );
}
