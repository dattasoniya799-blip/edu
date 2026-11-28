/**
 * 资源库纯展示口径(FIX2 问题3:补齐分工缝隙页面)
 * 仅做 ResourceDto → 展示文案/图标的映射,无副作用,便于单测。
 */
import type { ResourceDto, ResourceType } from '@jingyun/contracts';
import type { TagTone } from '@jingyun/ui';

export interface TypeMeta { label: string; icon: string; tone: TagTone }

/** 资源类型 → 标签文案 / 封面图标 / 语义色(色值仍由 Tag/令牌产出,这里只给 tone) */
export const TYPE_META: Record<ResourceType, TypeMeta> = {
  ppt: { label: 'PPT', icon: 'ƒ(x)', tone: 'primary' },
  pdf: { label: 'PDF', icon: '≡', tone: 'red' },
  video: { label: '视频', icon: '▷', tone: 'orange' },
  interactive: { label: '互动', icon: '▶', tone: 'violet' },
  image: { label: '图片', icon: '◑', tone: 'green' },
};

/** 上传过滤(原型口径:课件/讲义/视频/图片) */
export const ACCEPT_RESOURCE = '.ppt,.pptx,.pdf,.mp4,.png,.jpg,.jpeg,application/pdf,video/mp4,image/png,image/jpeg';

/** 文件大小 → 人类可读(tabular-nums 友好) */
export function formatSize(bytes: number): string {
  if (!bytes || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
  return `${(mb / 1024).toFixed(1)} GB`;
}

/**
 * meta.pages 的页数:两种在库形状都要认 ——
 * 上传型资源存页数数字;AI 生成课件(kind=ai_courseware)存的是逐页对象数组(后端
 * courseware-page.service 口径),此前只判 `typeof === 'number'`,AI 课件卡片一直不显示页数。
 */
export function resourcePageCount(meta: unknown): number | null {
  const m = (meta ?? {}) as { pages?: unknown };
  if (typeof m.pages === 'number' && Number.isFinite(m.pages)) return m.pages;
  if (Array.isArray(m.pages)) return m.pages.length;
  return null;
}

/** AI 生成课件(资源库卡片要标「AI 生成」,与教师手工上传的课件区分) */
export function isAiCourseware(meta: unknown): boolean {
  return ((meta ?? {}) as { kind?: unknown }).kind === 'ai_courseware';
}

/** meta(页数/时长/打点数)→ 简短描述 */
export function formatResourceMeta(r: ResourceDto): string {
  const m = r.meta as { durationSec?: number; checkpoints?: unknown[] };
  const parts: string[] = [];
  const pages = resourcePageCount(r.meta);
  if (pages != null) parts.push(`${pages} 页${isAiCourseware(r.meta) ? ' · AI 生成' : ''}`);
  if (typeof m.durationSec === 'number') {
    const min = Math.floor(m.durationSec / 60);
    const sec = m.durationSec % 60;
    parts.push(`${min} 分 ${String(sec).padStart(2, '0')} 秒`);
  }
  if (Array.isArray(m.checkpoints) && m.checkpoints.length > 0) parts.push(`${m.checkpoints.length} 个随堂小测`);
  parts.push(formatSize(r.size));
  return parts.join(' · ');
}

/** 被引用讲次反查 → 文案;空 = 未引用(可删) */
export function formatUsedBy(r: ResourceDto): { text: string; referenced: boolean } {
  if (r.usedByLessons.length === 0) return { text: '未引用', referenced: false };
  return { text: `引用于:${r.usedByLessons.map((l) => l.lessonTitle).join('、')}`, referenced: true };
}

/** 后端 ResourceListQueryDto.size 上限为 50;挂载选择器按此分页拉齐全量课件。 */
export const RESOURCE_LIBRARY_PAGE_SIZE = 50;

export async function collectResourcePages(
  fetchPage: (page: number, size: number) => Promise<{ items: ResourceDto[]; total: number }>,
): Promise<ResourceDto[]> {
  const all: ResourceDto[] = [];
  let page = 1;
  let total = Number.POSITIVE_INFINITY;
  while (all.length < total) {
    const r = await fetchPage(page, RESOURCE_LIBRARY_PAGE_SIZE);
    all.push(...r.items);
    total = r.total;
    if (r.items.length === 0) break;
    page += 1;
  }
  return all;
}
