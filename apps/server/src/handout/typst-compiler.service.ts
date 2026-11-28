import {
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { HandoutPaperSize } from '@jingyun/contracts';
import * as QRCode from 'qrcode';
import { Worker } from 'worker_threads';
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

interface WorkerCompileTask {
  id: number;
  typstSource: string;
  files?: Record<string, Uint8Array>;
  resetCompiler?: boolean;
  resolve: (buf: Buffer) => void;
  reject: (err: Error) => void;
}

const COMPILE_TIMEOUT_MS = 15_000;
export const MAX_QUEUE_DEPTH = 24;

const INLINE_TYPST_WORKER_CODE = `
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { NodeCompiler } = require(workerData.compilerEntry);

const workspaceDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jy-typst-ws-'));
let compiler = NodeCompiler.create({ workspace: workspaceDir });
let compileCount = 0;

process.once('exit', () => {
  try {
    fs.rmSync(workspaceDir, { recursive: true, force: true });
  } catch {}
});

function formatCompilerError(err) {
  if (!err) return 'Typst worker 编译失败';
  if (typeof err === 'object') {
    const code = typeof err.code === 'string' && err.code.trim() ? err.code.trim() : '';
    const msg = typeof err.message === 'string' && err.message.trim() ? err.message.trim() : '';
    if (code && msg && code !== msg) return code + ': ' + msg;
    if (code) return code;
    if (msg) return msg;
  }
  return String(err);
}

parentPort.on('message', (msg) => {
  const { id, typstSource, files, resetCompiler } = msg;
  try {
    if (resetCompiler) {
      compiler = NodeCompiler.create({ workspace: workspaceDir });
    }
    compiler.resetShadow();
    if (files && typeof files === 'object') {
      for (const [relName, rawBytes] of Object.entries(files)) {
        if (!relName || relName.includes('..') || path.isAbsolute(relName) || !rawBytes) continue;
        const buf = Buffer.from(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);
        compiler.mapShadow(path.join(workspaceDir, relName), buf);
      }
    }
    const rawBuf = compiler.pdf({ mainFileContent: typstSource });
    const view = new Uint8Array(rawBuf.buffer, rawBuf.byteOffset, rawBuf.byteLength);
    const owned = view.slice();
    parentPort.postMessage({ id, ok: true, pdf: owned }, [owned.buffer]);
  } catch (err) {
    parentPort.postMessage({
      id,
      ok: false,
      error: formatCompilerError(err),
    });
  } finally {
    try {
      compiler.resetShadow();
    } catch {}
    compileCount += 1;
    if (compileCount % 8 === 0 && typeof compiler.evictCache === 'function') {
      try {
        compiler.evictCache(10);
      } catch {}
    }
  }
});
`;

/**
 * 基于 @myriaddreamin/typst-ts-node-compiler 的出版级 PDF 异步编译器：
 * - 独立 worker_threads 子线程执行原生 Rust/N-API 编译，避免阻塞主事件循环（带 15s 硬超时保护与自动重建）
 * - CJK 字体回退栈优先覆盖生产容器 Noto Sans CJK SC 与本地 PingFang SC / Source Han Sans SC / Songti SC / SimHei
 * - 内存 SVG 二维码内联 + 四角光学定位锚点
 * - 实现 OnModuleDestroy + 空闲 unref，彻底杜绝 Jest open handle
 */
@Injectable()
export class TypstCompilerService implements OnModuleDestroy {
  private readonly logger = new Logger(TypstCompilerService.name);
  private readonly compilerEntry = require.resolve('@myriaddreamin/typst-ts-node-compiler');

  private worker: Worker | null = null;
  private nextTaskId = 1;
  private activeTask: WorkerCompileTask | null = null;
  private activeTimer: NodeJS.Timeout | null = null;
  private readonly queue: WorkerCompileTask[] = [];
  private destroyed = false;

  async onModuleDestroy(): Promise<void> {
    this.destroyed = true;
    this.clearActiveTimer();
    if (this.activeTask) {
      const t = this.activeTask;
      this.activeTask = null;
      t.reject(new Error('TypstCompilerService 已销毁'));
    }
    while (this.queue.length > 0) {
      const queued = this.queue.shift()!;
      queued.reject(new Error('TypstCompilerService 已销毁'));
    }
    if (this.worker) {
      const w = this.worker;
      this.worker = null;
      w.removeAllListeners();
      await w.terminate().catch(() => undefined);
    }
  }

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
  font: ("Noto Sans CJK SC", "PingFang SC", "Source Han Sans SC", "Songti SC", "SimHei", "STHeiti", "SimSun", "Helvetica Neue"),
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
      text(size: 7.5pt, fill: rgb("#64748b"))[鲸云AI教育平台 · 扫码直达在线对应学习页],
      text(size: 7.5pt, fill: rgb("#475569"))[#context counter(page).display("第 1 页 / 共 1 页", both: true)]
    )
  ]
)
`;
  }

  /**
   * 单次直接编译（不自动整本降级，供首次快速编译及单题探针校验使用）
   */
  async compilePdfRaw(
    typstSource: string,
    resetCompiler = false,
    files?: Record<string, Uint8Array>,
  ): Promise<{ buffer: Buffer; pageCount: number }> {
    const buffer = await this.runInWorker(typstSource, resetCompiler, files);
    return {
      buffer,
      pageCount: this.extractPageCount(buffer),
    };
  }

  /**
   * 编译 Typst 源码为 PDF Buffer，带防崩双保险降级重试
   */
  async compilePdf(
    typstSource: string,
    fallbackTypstSource?: string,
    files?: Record<string, Uint8Array>,
  ): Promise<CompiledPdfResult> {
    try {
      const { buffer, pageCount } = await this.compilePdfRaw(typstSource, false, files);
      return {
        buffer,
        pageCount,
        degraded: false,
      };
    } catch (primaryErr) {
      if (primaryErr instanceof ServiceUnavailableException) {
        throw primaryErr;
      }
      this.logger.warn(
        `Typst 编译异常，触发安全降级重试: ${primaryErr instanceof Error ? primaryErr.message : String(primaryErr)}`,
      );
      const retrySource = fallbackTypstSource ?? this.stripMathToSafeRaw(typstSource);
      try {
        const { buffer, pageCount } = await this.compilePdfRaw(retrySource, false, files);
        return {
          buffer,
          pageCount,
          degraded: true,
        };
      } catch (secondaryErr) {
        if (secondaryErr instanceof ServiceUnavailableException) {
          throw secondaryErr;
        }
        this.logger.error(
          `Typst 降级源二次编译仍失败，启用兜底纯文本编译: ${secondaryErr instanceof Error ? secondaryErr.message : String(secondaryErr)}`,
        );
        const ultraSafe = this.stripMathToSafeRaw(fallbackTypstSource ?? typstSource);
        try {
          const { buffer, pageCount } = await this.compilePdfRaw(ultraSafe, true);
          return {
            buffer,
            pageCount,
            degraded: true,
          };
        } catch (tertiaryErr) {
          if (tertiaryErr instanceof ServiceUnavailableException) {
            throw tertiaryErr;
          }
          const minimal = `#set page(paper: "a4")\n#set text(font: ("Noto Sans CJK SC", "PingFang SC", "Source Han Sans SC", "Songti SC", "SimHei"), lang: "zh")\n鲸云AI教育平台 · 文档安全降级输出（部分公式无法解析，请核对原题）。`;
          const { buffer, pageCount } = await this.compilePdfRaw(minimal, true);
          return {
            buffer,
            pageCount,
            degraded: true,
          };
        }
      }
    }
  }

  private runInWorker(
    typstSource: string,
    resetCompiler = false,
    files?: Record<string, Uint8Array>,
  ): Promise<Buffer> {
    if (this.destroyed) {
      return Promise.reject(new Error('TypstCompilerService 已停止'));
    }
    if (this.queue.length >= MAX_QUEUE_DEPTH) {
      return Promise.reject(
        new ServiceUnavailableException('PDF 排版队列繁忙，请稍后重试'),
      );
    }
    return new Promise<Buffer>((resolve, reject) => {
      this.queue.push({
        id: this.nextTaskId++,
        typstSource,
        files,
        resetCompiler,
        resolve,
        reject,
      });
      this.pumpQueue();
    });
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(INLINE_TYPST_WORKER_CODE, {
      eval: true,
      workerData: { compilerEntry: this.compilerEntry },
    });
    w.unref();

    w.on('message', (msg: { id: number; ok: boolean; pdf?: Uint8Array; error?: string }) => {
      if (this.worker !== w) return;
      if (!this.activeTask || this.activeTask.id !== msg.id) return;
      const finished = this.activeTask;
      this.activeTask = null;
      this.clearActiveTimer();

      if (msg.ok && msg.pdf) {
        finished.resolve(Buffer.from(msg.pdf.buffer, msg.pdf.byteOffset, msg.pdf.byteLength));
      } else {
        finished.reject(new Error(msg.error ?? 'Typst worker 编译失败'));
      }
      this.pumpQueue();
    });

    w.on('error', (err) => {
      this.handleWorkerCrash(w, err instanceof Error ? err : new Error(String(err)));
    });

    w.on('exit', (code) => {
      this.handleWorkerCrash(w, new Error(`Typst worker 异常退出 (code=${code})`));
    });

    this.worker = w;
    return w;
  }

  private handleWorkerCrash(deadWorker: Worker, err: Error): void {
    if (this.worker !== deadWorker) return;
    this.worker = null;
    deadWorker.removeAllListeners();
    void deadWorker.terminate().catch(() => undefined);
    this.clearActiveTimer();
    if (this.activeTask) {
      const failed = this.activeTask;
      this.activeTask = null;
      failed.reject(err);
    }
    if (!this.destroyed) {
      this.pumpQueue();
    }
  }

  private pumpQueue(): void {
    if (this.destroyed || this.activeTask) return;
    const next = this.queue.shift();
    if (!next) {
      this.worker?.unref();
      return;
    }

    const w = this.ensureWorker();
    w.ref();
    this.activeTask = next;
    this.activeTimer = setTimeout(() => {
      this.logger.error(`Typst Worker 编译超时 (${COMPILE_TIMEOUT_MS}ms)，正在强制终止并重建 Worker`);
      this.handleWorkerCrash(w, new Error(`Typst 编译超时 (${COMPILE_TIMEOUT_MS}ms)`));
    }, COMPILE_TIMEOUT_MS);
    this.activeTimer.unref();

    w.postMessage({
      id: next.id,
      typstSource: next.typstSource,
      ...(next.files ? { files: next.files } : {}),
      resetCompiler: Boolean(next.resetCompiler),
    });
  }

  private clearActiveTimer(): void {
    if (this.activeTimer) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
  }

  private extractPageCount(pdfBuf: Buffer): number {
    const raw = pdfBuf.toString('latin1');
    const matches = raw.match(/\/Type\s*\/Page\b(?!s)/g);
    return Math.max(1, matches ? matches.length : 1);
  }

  /** 将 Typst 源码中的 `$...$` 数学块与外部配图调用替换为安全的纯文本块 */
  private stripMathToSafeRaw(src: string): string {
    return src
      .replace(/#image\("\/__jy_fig_[^"]*"[^)]*\)/g, '[配图略]')
      .replace(/(?<!\\)\$((?:\\\$|[^$])+?)(?<!\\)\$/g, (_full, inner: string) => {
        return `\`${String(inner).replace(/`/g, "'").trim()}\``;
      });
  }
}
