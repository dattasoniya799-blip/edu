/**
 * 轻量异步信号量(零第三方依赖)—— LlmGateway 的「全局并发闸」:
 * 限制同时在飞的 LLM 调用数(跨四能力的兜底,预批 worker 另有 BullMQ concurrency=5)。
 * - acquire():有空位即占用,否则排队等待 release/扩容唤醒;带最大排队上限与等待超时防内存堆积;
 * - release():释放一个名额并唤醒队首等待者;
 * - setMax():运行态改并发上限(PUT /admin/ai/config)。调大立即放行可放行的等待者;
 *   调小不打断在飞调用,仅令后续 acquire 多等(active 自然回落到新上限以内)。
 */
export const DEFAULT_SEMAPHORE_WAIT_MS = 45_000;
export const DEFAULT_SEMAPHORE_MAX_WAITERS = 64;

interface Waiter {
  wake: () => void;
}

export class Semaphore {
  private max: number;
  private readonly maxWaiters: number;
  private readonly defaultTimeoutMs: number;
  private active = 0;
  private readonly waiters: Waiter[] = [];

  constructor(
    max: number,
    opts?: { maxWaiters?: number; waitTimeoutMs?: number },
  ) {
    this.max = Math.max(1, Math.floor(max));
    this.maxWaiters = Math.max(1, Math.floor(opts?.maxWaiters ?? DEFAULT_SEMAPHORE_MAX_WAITERS));
    this.defaultTimeoutMs = opts?.waitTimeoutMs ?? DEFAULT_SEMAPHORE_WAIT_MS;
  }

  getMax(): number {
    return this.max;
  }

  /** 在飞计数,测试/可观测用 */
  inFlight(): number {
    return this.active;
  }

  /** 当前排队等待者数,测试/可观测用 */
  waiting(): number {
    return this.waiters.length;
  }

  setMax(max: number): void {
    this.max = Math.max(1, Math.floor(max));
    this.drain();
  }

  async acquire(timeoutMs = this.defaultTimeoutMs): Promise<void> {
    if (this.active < this.max) {
      this.active++;
      return;
    }
    if (this.waiters.length >= this.maxWaiters) {
      throw new Error(`AI 并发等待队列已满(${this.maxWaiters}),请稍后重试`);
    }
    await new Promise<void>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const waiter: Waiter = {
        wake: () => {
          if (timer !== undefined) clearTimeout(timer);
          resolve();
        },
      };
      if (timeoutMs > 0) {
        timer = setTimeout(() => {
          const idx = this.waiters.indexOf(waiter);
          if (idx >= 0) this.waiters.splice(idx, 1);
          reject(new Error(`AI 并发槽位等待超时(${timeoutMs}ms)`));
        }, timeoutMs);
      }
      this.waiters.push(waiter);
    });
    // 被 drain 唤醒时名额已在 drain 内预占(active 已自增),无需重复自增
  }

  release(): void {
    if (this.active > 0) this.active--;
    this.drain();
  }

  /** 在不超过 max 的前提下,为队首等待者预占名额并唤醒 */
  private drain(): void {
    while (this.active < this.max && this.waiters.length > 0) {
      const next = this.waiters.shift()!;
      this.active++;
      next.wake();
    }
  }
}
