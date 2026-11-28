import { useEffect, useState } from 'react';
import type {
  HandoutKind,
  HandoutPaperSize,
  HandoutPdfResultDto,
} from '@jingyun/contracts';
import { Button, Modal, Tag, useToast } from '@jingyun/ui';
import { api } from '../api';

export interface HandoutExportTarget {
  /** 导出对象标题（知识点名或试卷名） */
  title: string;
  /** 知识点 ID 列表（知识点库导出时传） */
  kpNodeIds?: number[];
  /** 试卷 ID（试卷库导出时传） */
  paperId?: number;
  /** 学科名称（可选，传给 Typst 模板页眉） */
  subject?: string;
}

export interface HandoutExportModalProps {
  open: boolean;
  target: HandoutExportTarget | null;
  onClose: () => void;
}

type LessonHandoutKind = Extract<HandoutKind, 'lesson_student_blank' | 'lesson_teacher_key'>;

const TEMPLATE_OPTIONS: {
  kind: LessonHandoutKind;
  title: string;
  desc: string;
  badge: string;
}[] = [
  {
    kind: 'lesson_student_blank',
    title: '📝 学生课堂挖空笔记版',
    desc: '保留核心例题与知识框架，留出关键结论挖空与作答区，适合课堂随堂演练',
    badge: 'lesson_student_blank',
  },
  {
    kind: 'lesson_teacher_key',
    title: '🖍 教师红字批注详案版',
    desc: '附带红字参考答案、思路点拨、易错警示与得分要点，适合教师备课与讲评',
    badge: 'lesson_teacher_key',
  },
];

const PAPER_SIZE_OPTIONS: {
  size: HandoutPaperSize;
  label: string;
  hint: string;
}[] = [
  { size: 'A4', label: 'A4 标准讲义', hint: '210 × 297 mm · 适合装订成册与大字批注' },
  { size: 'B5', label: 'B5 书本尺寸', hint: '176 × 250 mm · 贴合《53》教辅开本手感' },
];

export function HandoutExportModal({ open, target, onClose }: HandoutExportModalProps) {
  const { toast } = useToast();
  const [kind, setKind] = useState<LessonHandoutKind>('lesson_student_blank');
  const [paperSize, setPaperSize] = useState<HandoutPaperSize>('A4');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<HandoutPdfResultDto | null>(null);

  const targetKey = target
    ? `${target.paperId ?? ''}:${target.kpNodeIds?.join(',') ?? ''}:${target.title}`
    : '';

  useEffect(() => {
    if (!open) return;
    setResult(null);
    setErrorMsg(null);
  }, [open, targetKey]);

  const handleSelectKind = (next: LessonHandoutKind) => {
    setKind(next);
    setResult(null);
    setErrorMsg(null);
  };

  const handleSelectSize = (next: HandoutPaperSize) => {
    setPaperSize(next);
    setResult(null);
    setErrorMsg(null);
  };

  const handleGenerate = async () => {
    if (!target) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await api.post('/handouts/pdf', {
        body: {
          kind,
          paperSize,
          ...(target.kpNodeIds?.length ? { kpNodeIds: target.kpNodeIds } : {}),
          ...(target.paperId != null ? { paperId: target.paperId } : {}),
          ...(target.subject ? { subject: target.subject } : {}),
        },
      });
      setResult(res.data);
      toast('印刷级 PDF 已生成，可直接打开或下载打印', { variant: 'success' });
    } catch (e) {
      const msg = e instanceof Error && e.message ? e.message : 'PDF 生成失败，请稍后重试';
      setErrorMsg(msg);
      toast(msg, { variant: 'error' });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Modal
      open={open}
      title={`🖨 出版级讲义 PDF 导出${target ? ` · ${target.title}` : ''}`}
      width={640}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>关闭</Button>
          <Button
            variant="primary"
            loading={generating}
            disabled={!target || generating}
            onClick={() => void handleGenerate()}
          >
            {generating ? 'Typst 排版编译中…' : '🖨 生成印刷级 PDF'}
          </Button>
        </>
      )}
    >
      <div className="flex flex-col gap-4">
        {target && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-bg px-3.5 py-2.5 text-[12.5px] text-ink-2">
            <Tag tone="primary">{target.paperId != null ? '试卷整卷讲义' : '知识点专项讲义'}</Tag>
            {target.subject && <Tag tone="violet">{target.subject}</Tag>}
            <span className="font-semibold text-ink">{target.title}</span>
          </div>
        )}

        {/* 1. 模板版本选择 */}
        <div>
          <div className="mb-2 text-[13px] font-bold text-ink">1. 选择讲义模板版本</div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {TEMPLATE_OPTIONS.map((opt) => {
              const active = kind === opt.kind;
              return (
                <button
                  key={opt.kind}
                  type="button"
                  aria-pressed={active}
                  disabled={generating}
                  onClick={() => handleSelectKind(opt.kind)}
                  className={`flex flex-col gap-1.5 rounded-md border-[1.5px] px-3.5 py-3 text-left transition-colors ${
                    active
                      ? 'border-primary bg-primary-soft'
                      : 'border-line bg-card hover:border-ink-3'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[13.5px] font-bold ${active ? 'text-primary' : 'text-ink'}`}>
                      {opt.title}
                    </span>
                    {active && <Tag tone="primary">已选</Tag>}
                  </div>
                  <p className="text-[12px] leading-relaxed text-ink-2">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. 纸张幅面选择 */}
        <div>
          <div className="mb-2 text-[13px] font-bold text-ink">2. 选择纸张幅面</div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {PAPER_SIZE_OPTIONS.map((opt) => {
              const active = paperSize === opt.size;
              return (
                <button
                  key={opt.size}
                  type="button"
                  aria-pressed={active}
                  disabled={generating}
                  onClick={() => handleSelectSize(opt.size)}
                  className={`flex flex-col gap-1 rounded-md border-[1.5px] px-3.5 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-primary bg-primary-soft'
                      : 'border-line bg-card hover:border-ink-3'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[13.5px] font-bold ${active ? 'text-primary' : 'text-ink'}`}>
                      {opt.label}
                    </span>
                    <Tag tone={active ? 'primary' : 'gray'}>{opt.size}</Tag>
                  </div>
                  <span className="text-[11.5px] text-ink-2">{opt.hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="rounded-md border border-red bg-red-soft px-3.5 py-2.5 text-[12.5px] font-medium text-red">
            {errorMsg}
          </div>
        )}

        {/* 生成结果卡 */}
        {result && (
          <div
            data-testid="handout-pdf-result"
            className="flex flex-col gap-3 rounded-md border border-green bg-green-soft px-4 py-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Tag tone="green">排版编译完成</Tag>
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

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-card px-3.5 py-2.5">
              <div className="flex flex-col gap-0.5 text-[12px] text-ink-2">
                <div>
                  四角定位二维码锚点号：
                  <code className="ml-1 rounded bg-bg px-1.5 py-0.5 font-mono text-[12px] font-bold text-ink">
                    {result.qrAnchorCode}
                  </code>
                </div>
                <span className="text-[11px] text-ink-3">
                  下载链接有效期 10 分钟，过期后可重新点击生成
                </span>
              </div>
              <a
                href={result.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={result.filename}
                className="inline-flex items-center gap-1.5 rounded-[10px] border-[1.5px] border-primary bg-primary px-3.5 py-1.5 text-[13px] font-semibold text-card shadow-btn-sm transition-colors hover:bg-primary-deep"
              >
                📥 打开 / 下载 PDF
              </a>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
