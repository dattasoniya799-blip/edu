import { Card, EmptyState, Tag } from '@jingyun/ui';
import { PageHead } from './Shell';
import {
  LAB_EXHIBITS,
  LAB_SERVICES,
  STUDIO_FEATURED,
  exhibitHref,
  isLocalServiceUrl,
  studioUrl,
} from './lab-exhibits';

const SUBJECT_TONE = { 数学: 'primary', 物理: 'orange', 化学: 'green', 数理化: 'violet' } as const;

const OPEN_BTN =
  'inline-flex items-center justify-center rounded-[10px] border-[1.5px] border-primary bg-primary px-4 py-[9px] text-[13.5px] font-semibold text-card shadow-btn-sm hover:bg-primary-deep';

export function Lab({ isDev = import.meta.env.DEV }: { isDev?: boolean } = {}) {
  const studioHref = studioUrl(isDev);

  return (
    <div>
      <PageHead
        title="实验室"
        sub="实验性能力与个人自学体验展台：智学工坊、本地实验服务与讲解件试跑。点打开在新页运行，不进正式班课表。"
      />

      <section aria-label="智学工坊推荐入口" className="mb-8">
        <Card
          className="border-primary/30 bg-gradient-to-br from-primary-soft/60 via-card to-card"
          bodyClassName="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-6"
        >
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[16px] font-extrabold leading-snug text-ink">{STUDIO_FEATURED.title}</h2>
              <Tag tone="green">线上直达</Tag>
              <Tag tone={SUBJECT_TONE[STUDIO_FEATURED.subject]}>{STUDIO_FEATURED.subject}</Tag>
            </div>
            <p className="text-[13.5px] leading-relaxed text-ink-2">{STUDIO_FEATURED.summary}</p>
            <div className="rounded-md border border-line bg-bg/70 px-3 py-2 text-[12px] leading-relaxed text-ink-3">
              {STUDIO_FEATURED.tip}
            </div>
            <div className="text-[12px] text-ink-3">
              入口地址：<span className="mono">{studioHref}</span>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-stretch md:items-end">
            <a
              data-studio-link
              href={studioHref}
              target="_blank"
              rel="noreferrer noopener"
              className={`${OPEN_BTN} whitespace-nowrap px-5 py-2.5`}
            >
              进入智学工坊 ↗
            </a>
          </div>
        </Card>
      </section>

      <h2 className="mb-3 text-[14px] font-bold text-ink-2">实验服务</h2>
      <p className="mb-3 text-[13px] text-ink-3">
        代码在仓库 <code className="mono">labs/</code> 下,需要在本机或内网单独起服务;地址可用 <code className="mono">VITE_LAB_*</code> 环境变量覆盖。
      </p>
      <div className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2">
        {LAB_SERVICES.map((sv) => {
          const localOnlyBlocked = !isDev && isLocalServiceUrl(sv.url);
          return (
            <Card key={sv.id} bodyClassName="flex h-full flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[15px] font-bold leading-snug">{sv.title}</h3>
                <div className="flex shrink-0 items-center gap-1.5">
                  {localOnlyBlocked && <Tag tone="orange">仅本地开发环境</Tag>}
                  <Tag tone={SUBJECT_TONE[sv.subject]}>{sv.subject}</Tag>
                </div>
              </div>
              <p className="flex-1 text-[13px] leading-relaxed text-ink-2">{sv.summary}</p>
              <div className="text-[12px] text-ink-3">
                <div>起法:<span className="mono">{sv.howToRun}</span></div>
                {isDev || !isLocalServiceUrl(sv.url) ? (
                  <div>地址:<span className="mono">{sv.url}</span></div>
                ) : (
                  <div>说明:当前未配置线上/内网实验地址,仅限本地开发机启动访问</div>
                )}
              </div>
              {localOnlyBlocked ? (
                <span
                  data-service-disabled={sv.id}
                  className="inline-flex cursor-not-allowed items-center justify-center rounded-[10px] border border-line bg-bg px-4 py-[9px] text-[13px] font-semibold text-ink-3"
                >
                  仅本地开发可用
                </span>
              ) : (
                <a data-service={sv.id} href={sv.url} target="_blank" rel="noreferrer noopener" className={OPEN_BTN}>
                  打开
                </a>
              )}
            </Card>
          );
        })}
      </div>

      <h2 className="mb-3 text-[14px] font-bold text-ink-2">讲解件展台</h2>
      <p className="mb-3 text-[13px] text-ink-3">审题、分步讲解、总结、动手;单文件 HTML,随管理端静态资源部署。</p>
      {LAB_EXHIBITS.length === 0 ? (
        <Card>
          <EmptyState text="还没有讲解件" hint="把单文件 HTML 放到管理端 public/lab 并登记目录" />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {LAB_EXHIBITS.map((ex) => (
            <Card key={ex.id} bodyClassName="flex h-full flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-[15px] font-bold leading-snug">{ex.title}</h3>
                <Tag tone={SUBJECT_TONE[ex.subject]}>{ex.subject}</Tag>
              </div>
              <p className="flex-1 text-[13px] leading-relaxed text-ink-2">{ex.summary}</p>
              <a
                data-exhibit={ex.id}
                href={exhibitHref(ex.file)}
                target="_blank"
                rel="noreferrer noopener"
                className={OPEN_BTN}
              >
                打开
              </a>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
