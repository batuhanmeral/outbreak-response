import { mergeRows, type BatchJob, type Row } from "@/engine/montecarlo";
import type { BatchResponse } from "./protocol";

/** Small enough that stopping feels immediate, large enough to keep messages rare. */
const BATCH_SIZE = 10;

interface Task {
  job: BatchJob;
  signal?: AbortSignal;
  resolve: (rows: Row[]) => void;
  reject: (error: Error) => void;
}

export interface RunOptions {
  signal?: AbortSignal;
  onBatch?: (finished: number) => void;
}

const aborted = () => new DOMException("Stopped", "AbortError");
export const isAbort = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

export class BatchPool {
  private idle: Worker[] = [];
  private started = 0;
  private queue: Task[] = [];

  constructor(
    private readonly size: number,
    private readonly spawn: () => Worker,
  ) {}

  /** Splits a job over the workers. The result does not depend on their speed. */
  async run(job: BatchJob, { signal, onBatch }: RunOptions = {}): Promise<Row[]> {
    const rows: Row[] = [];
    const parts: Promise<void>[] = [];
    for (let done = 0; done < job.count; done += BATCH_SIZE) {
      const part = { ...job, start: job.start + done, count: Math.min(BATCH_SIZE, job.count - done) };
      parts.push(
        this.submit(part, signal).then((result) => {
          rows.push(...result);
          onBatch?.(rows.length);
        }),
      );
    }
    await Promise.all(parts);
    return mergeRows(rows);
  }

  private submit(job: BatchJob, signal?: AbortSignal): Promise<Row[]> {
    return new Promise((resolve, reject) => {
      this.queue.push({ job, signal, resolve, reject });
      this.pump();
    });
  }

  private pump(): void {
    while (this.queue.length > 0) {
      if (this.queue[0]!.signal?.aborted) {
        this.queue.shift()!.reject(aborted());
        continue;
      }
      let worker = this.idle.pop();
      if (!worker) {
        if (this.started >= this.size) return;
        this.started++;
        worker = this.spawn();
      }
      this.assign(worker, this.queue.shift()!);
    }
  }

  private assign(worker: Worker, task: Task): void {
    worker.onmessage = ({ data }: MessageEvent<BatchResponse>) => {
      this.idle.push(worker);
      if (task.signal?.aborted) task.reject(aborted());
      else if (data.ok) task.resolve(data.rows);
      else task.reject(new Error(data.error));
      this.pump();
    };
    worker.onerror = (event) => {
      // The worker itself failed, so a fresh one takes its place.
      worker.terminate();
      this.started--;
      task.reject(new Error(event.message || "worker failed"));
      this.pump();
    };
    worker.postMessage(task.job);
  }
}

let shared: BatchPool | null = null;

export function sharedPool(): BatchPool {
  // One core stays free for the interface.
  const cores = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 2) - 1));
  shared ??= new BatchPool(cores, () => new Worker(new URL("./batch.worker.ts", import.meta.url), { type: "module" }));
  return shared;
}
