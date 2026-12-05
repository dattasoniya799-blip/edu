/** 添加/编辑学生弹窗(原型 modalStudent):新增后设置初始密码,编辑走 PUT /admin/students/{id} */
import { useEffect, useState } from 'react';
import type { CourseDto, StudentDto } from '@jingyun/contracts';
import { Button, Modal, useToast } from '@jingyun/ui';
import { api } from '../api';
import { CLASS_TYPE_LABEL, GRADES } from '../lib/labels';
import { validateStudent } from '../lib/validate';
import { Field, FormRow, RoleNote, Select, TextInput } from './controls';

export interface StudentFormModalProps {
  open: boolean;
  /** 传入则为编辑,否则为新增 */
  initial?: StudentDto | null;
  /** 可报名课程(供多选) */
  courses: CourseDto[];
  onClose: () => void;
  /** 新增成功回传新学生(父页面据此弹出初始密码);编辑成功无参回传 */
  onSaved: (created?: StudentDto) => void;
}

const EMPTY = { name: '', studentNo: '', parentPhone: '', grade: '初二' };

export function StudentFormModal({ open, initial, courses, onClose, onSaved }: StudentFormModalProps) {
  const [form, setForm] = useState(EMPTY);
  const [courseIds, setCourseIds] = useState<number[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (initial) {
      setForm({
        name: initial.name,
        studentNo: initial.studentNo,
        parentPhone: initial.parentPhone,
        grade: initial.grade,
      });
      setCourseIds(initial.courses.map((c) => c.id));
    } else {
      setForm(EMPTY);
      setCourseIds([]);
    }
  }, [open, initial]);

  const set = (k: keyof typeof EMPTY) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const toggleCourse = (id: number) =>
    setCourseIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const submit = async () => {
    const errs = validateStudent({ ...form, courseIds });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const body = {
      name: form.name.trim(),
      parentPhone: form.parentPhone.trim(),
      grade: form.grade,
      ...(form.studentNo.trim() ? { studentNo: form.studentNo.trim() } : {}),
      courseIds,
    };
    try {
      if (initial) {
        await api.put('/admin/students/{id}', { params: { id: initial.id }, body });
        toast('学生信息已保存');
        onSaved();
      } else {
        const r = await api.post('/admin/students', { body });
        toast('学生已创建,请设置初始登录密码');
        onSaved(r.data);
      }
      onClose();
    } catch (e) {
      toast(e instanceof Error && e.message ? e.message : `${initial ? '保存' : '创建'}失败,请重试`, { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={initial ? '编辑学生' : '添加学生'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>取消</Button>
          <Button variant="primary" onClick={submit} disabled={busy}>
            {busy ? '提交中…' : initial ? '保存修改' : '创建并设置密码'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormRow>
          <Field label="姓名" error={errors.name}>
            <TextInput placeholder="学生姓名" value={form.name} onChange={(e) => set('name')(e.target.value)} />
          </Field>
          <Field label="学号(可留空自动生成)">
            <TextInput placeholder="如 S-0287" value={form.studentNo} onChange={(e) => set('studentNo')(e.target.value)} />
          </Field>
        </FormRow>
        <FormRow>
          <Field label="家长手机号" error={errors.parentPhone}>
            <TextInput placeholder="家长联系电话" value={form.parentPhone} onChange={(e) => set('parentPhone')(e.target.value)} />
          </Field>
          <Field label="年级" error={errors.grade}>
            <Select value={form.grade} onChange={(e) => set('grade')(e.target.value)}>
              {[...new Set([form.grade, ...GRADES])].filter(Boolean).map((g) => <option key={g} value={g}>{g}</option>)}
            </Select>
          </Field>
        </FormRow>
        <div className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-ink-2">
          报名课程(可多选)
          <div className="flex max-h-36 flex-col gap-1 overflow-auto rounded-[10px] border-[1.5px] border-line p-2">
            {courses.length === 0 && <div className="px-1.5 py-1 text-xs font-normal text-ink-3">暂无可报名课程,可先保存学生稍后报名</div>}
            {courses.map((c) => (
              <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-[8px] px-1.5 py-1 text-[13px] font-normal text-ink hover:bg-bg">
                <input type="checkbox" className="accent-primary" checked={courseIds.includes(c.id)} onChange={() => toggleCourse(c.id)} />
                {c.name}
                <span className="text-xs text-ink-3">{CLASS_TYPE_LABEL[c.classType]} · {c.teacherName}</span>
              </label>
            ))}
          </div>
        </div>
        {!initial && (
          <RoleNote>创建后请为学生设置初始登录密码并当面告知;学生用「学号 + 密码」在电脑网页或平板登录。</RoleNote>
        )}
      </div>
    </Modal>
  );
}
