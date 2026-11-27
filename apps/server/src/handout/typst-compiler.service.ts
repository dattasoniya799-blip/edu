import { Injectable, Logger } from '@nestjs/common';
import { NodeCompiler } from '@myriaddreamin/typst-ts-node-compiler';
import type { HandoutPaperSize } from '@jingyun/contracts';
import * as QRCode from 'qrcode';
import { escapeTypstString, escapeTypstText } from './latex-to-typst.util';

export interface TypstPageShellOptions {
  paperSize: HandoutPaperSize;
  badgeText: string;
  badgeColor: string;
  subtitle?: string;
  qrAnchorCode: string;
  qrSvg: string;
}

export interface CompiledPdfResult {
  buffer: Buffer;
  pageCount: number;
  degraded: boolean;
}

/**
 * 基于 @myriaddreamin/typst-ts-node-compiler 的出版级 PDF 编译器：
 * - 内存 SVG 二维码内联（#let qr_svg = bytes("...") + #image(qr_svg, format: "svg")）
 * - 每页四角距边缘 8mm 绘制 4 个 4.5mm×4.5mm 黑色实心光学定位锚点（为 V2 拍照阅卷预留）
 * - 防崩双保险：任何极端 LaTeX 导致首次编译抛错时，自动降级数学块为安全纯文本并重试一次，确保 100% 永不 500
 */
@Injectable()
export class TypstCompilerService {
  private readonly logger = new Logger(TypstCompilerService.name);
  private compiler = NodeCompiler.create();

  async generateQrSvg(qrPayload: string): Promise<string> {
    return QRCode.toString(qrPayload, {
      type: 'svg',
      margin: 0,
      errorCorrectionLevel: 'M',
    });
  }

  /**
   * 构造统一版面页眉/页脚/四角光学定位锚点 Typst 前导代码
   */
  buildDocumentPreamble(opts: TypstPageShellOptions): string {
    const paper = opts.paperSize === 'B5' ? 'jis-b5' : 'a4';
    const isB5 = opts.paperSize === 'B5';
    const topMargin = isB5 ? '25mm' : '27mm';
    const bottomMargin = isB5 ? '17mm' : '19mm';
    const sideMargin = isB5 ? '14mm' : '16mm';
    const fontSize = isB5 ? '9.5pt' : '10pt';
    const qrWidth = isB5 ? '13mm' : '14.5mm';

    const escapedSvg = escapeTypstString(opts.qrSvg.replace(/\r?\n/g, ''));
    const safeBadge = escapeTypstText(opts.badgeText);
    const safeCode = escapeTypstText(opts.qrAnchorCode);
    const safeSubtitle = opts.subtitle ? escapeTypstText(opts.subtitle) : '';

    return `#let qr_svg = bytes("${escapedSvg}")
#set text(
  font: ("PingFang SC", "Songti SC", "Noto Sans CJK SC", "Source Han Sans SC", "STHeiti", "SimSun", "Helvetica Neue"),
  size: ${fontSize},
  fill: rgb("#0f172a"),
  lang: "zh",
)
#set par(leading: 0.65em, justify: false)
#set page(
  paper: "${paper}",
  margin: (top: ${topMargin}, bottom: ${bottomMargin}, left: ${sideMargin}, right: ${sideMargin}),
  header-ascent: 5mm,
  footer-descent: 5mm,
  background: {
    place(top + left, dx: 8mm, dy: 8mm, rect(width: 4.5mm, height: 4.5mm, fill: black))
    place(top + right, dx: -8mm, dy: 8mm, rect(width: 4.5mm, height: 4.5mm, fill: black))
    place(bottom + left, dx: 8mm, dy: -8mm, rect(width: 4.5mm, height: 4.5mm, fill: black))
    place(bottom + right, dx: -8mm, dy: -8mm, rect(width: 4.5mm, height: 4.5mm, fill: black))
  },
  header: [
    #pad(x: 1mm)[
      #grid(
        columns: (1fr, auto),
        gutter: 8pt,
        align: (left + horizon, right + horizon),
        [
          #text(size: 8.5pt, fill: rgb("#334155"), weight: "bold")[鲸云AI教育平台 · 出版级精编讲义]
          #h(6pt)
          #box(fill: rgb("${opts.badgeColor}"), inset: (x: 6pt, y: 2pt), radius: 3pt)[
            #text(size: 7.5pt, fill: white, weight: "bold")[${safeBadge}]
          ]
          #linebreak()
          #text(size: 7.5pt, fill: rgb("#64748b"))[锚点编码：${safeCode}${safeSubtitle ? ` · ${safeSubtitle}` : ''}]
        ],
        [
          #image(qr_svg, format: "svg", width: ${qrWidth})
        ]
      )
      #v(-4pt)
      #line(length: 100%, stroke: 0.6pt + rgb("#cbd5e1"))
    ]
  ],
  footer: [
    #line(length: 100%, stroke: 0.5pt + rgb("#e2e8f0"))
    #v(2pt)
    #grid(
      columns: (1fr, auto),
      text(size: 7.5pt, fill: rgb("#64748b"))[鲸云智学 · 四角光学锚点版面（扫码同步学情与拍照批改）],
      text(size: 7.5pt, fill: rgb("#475569"))[#context counter(page).display("第 1 页 / 共 1 页", both: true)]
    )
  ]
)
`;
  }

  /**
   * 编译 Typst 源码为 PDF Buffer，带防崩双保险降级重试
   */
  compilePdf(typstSource: string, fallbackTypstSource?: string): CompiledPdfResult {
    try {
      const buffer = this.compiler.pdf({ mainFileContent: typstSource });
      return {
        buffer,
        pageCount: this.extractPageCount(buffer),
        degraded: false,
      };
    } catch (primaryErr) {
      this.logger.warn(
        `Typst 首次编译异常，触发防崩降级重试: ${primaryErr instanceof Error ? primaryErr.message : String(primaryErr)}`,
      );
      const retrySource = fallbackTypstSource ?? this.stripMathToSafeRaw(typstSource);
      try {
        const buffer = this.compiler.pdf({ mainFileContent: retrySource });
        return {
          buffer,
          pageCount: this.extractPageCount(buffer),
          degraded: true,
        };
      } catch (secondaryErr) {
        this.logger.error(
          `Typst 降级源二次编译仍失败，启用兜底纯文本编译: ${secondaryErr instanceof Error ? secondaryErr.message : String(secondaryErr)}`,
        );
        // 兜底重创新编译器实例并剥离所有数学块，确保 100% 永不 500
        this.compiler = NodeCompiler.create();
        const ultraSafe = this.stripMathToSafeRaw(fallbackTypstSource ?? typstSource);
        try {
          const buffer = this.compiler.pdf({ mainFileContent: ultraSafe });
          return {
            buffer,
            pageCount: this.extractPageCount(buffer),
            degraded: true,
          };
        } catch {
          const minimal = `#set page(paper: "a4")\n鲸云AI教育平台 · 文档安全降级输出（部分公式无法解析，请核对原题）。`;
          const buffer = this.compiler.pdf({ mainFileContent: minimal });
          return {
            buffer,
            pageCount: this.extractPageCount(buffer),
            degraded: true,
          };
        }
      }
    }
  }

  private extractPageCount(pdfBuf: Buffer): number {
    const raw = pdfBuf.toString('latin1');
    const matches = raw.match(/\/Type\s*\/Page\b(?!s)/g);
    return Math.max(1, matches ? matches.length : 1);
  }

  /** 将 Typst 源码中的 `$...$` 数学块替换为安全的 raw/纯文本块 */
  private stripMathToSafeRaw(src: string): string {
    return src.replace(/(?<!\\)\$((?:\\\$|[^$])+?)(?<!\\)\$/g, (_full, inner: string) => {
      return `\`${String(inner).replace(/`/g, "'").trim()}\``;
    });
  }
}
