/**
 * 纸质讲义 / 报告 / 错题册 PDF 导出结果条
 * 展示文件名、总页数、纸张规格、专属二维码锚点码，以及可点击打开/下载 PDF 直链
 */
import type { HandoutPdfResultDto } from '@jingyun/contracts';
import { Tag } from '@jingyun/ui';

export interface HandoutPdfBannerProps {
  result: HandoutPdfResultDto;
  onClose?: () => void;
}

export function HandoutPdfBanner({ result, onClose }: HandoutPdfBannerProps) {
  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border-[1.5px] border-green/40 bg-green-soft/60 p-4"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-extrabold text-ink">📄 {result.filename}</span>
          <Tag tone="green">共 {result.pageCount} 页</Tag>
          <Tag tone="primary">{result.paperSize}</Tag>
          <Tag tone="violet">锚点码 {result.qrAnchorCode}</Tag>
        </div>
        <p className="mt-1 text-xs text-ink-2">
          已生成出版级纸质 PDF，打印后扫码定位锚点 <span className="font-mono font-semibold text-ink">{result.qrAnchorCode}</span> 可直达对应解析与复盘入口
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <a
          href={result.downloadUrl}
          target="_blank"
          rel="noopener noreferrer"
          download={result.filename}
          className="min-h-touch inline-flex items-center justify-center rounded-[10px] border-[1.5px] border-primary bg-primary px-4 py-2 text-[13px] font-semibold text-card shadow-btn-sm transition-all hover:bg-primary-deep"
        >
          打开/下载 PDF
        </a>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭导出提示"
            className="min-h-touch rounded-[10px] border-[1.5px] border-line bg-card px-3 text-xs font-semibold text-ink-2 hover:border-ink-3"
          >
            收起
          </button>
        )}
      </div>
    </div>
  );
}
