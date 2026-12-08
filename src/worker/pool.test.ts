import { describe, expect, it } from "vitest";
import { jobFor, runBatch } from "@/engine/montecarlo";
import { buildPreset } from "@/engine/presets";
import { BatchPool, isAbort } from "./pool";
import type { BatchRequest } from "./protocol";

const small = buildPreset("highland");

/** Runs batches in-process and answers in a scrambled order. */
class FakeWorker {
  constructor(private failNext = false) {}
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  postMessage(job: BatchRequest) {
    setTimeout(
      () => {
        if (this.failNext) this.onerror?.({ message: "boom" });
        else this.onmessage?.({ data: { ok: true, rows: runBatch(job) } });
      },
      (job.start * 7) % 13,
    );
  }
  terminate() {}
}

const createPool = (size: number) => new BatchPool(size, () => new FakeWorker() as unknown as Worker);

describe("batch pool", () => {
  it("gives the same rows with any number of workers", async () => {
    const direct = runBatch(jobFor(small, "A", 0, 34));
    for (const size of [1, 4]) expect(await createPool(size).run(jobFor(small, "A", 0, 34))).toEqual(direct);
  });

  it("reports progress and stops when asked", async () => {
    const controller = new AbortController();
    const seen: number[] = [];
    const work = createPool(2).run(jobFor(small, [], 0, 200), {
      signal: controller.signal,
      onBatch: (done) => {
        seen.push(done);
        if (seen.length === 3) controller.abort();
      },
    });
    await expect(work).rejects.toSatisfy(isAbort);
    expect(seen).toEqual([10, 20, 30]);
  });

  it("replaces a crashed worker and keeps serving", async () => {
    const workers = [new FakeWorker(true), new FakeWorker()];
    const pool = new BatchPool(1, () => workers.shift() as unknown as Worker);
    await expect(pool.run(jobFor(small, [], 0, 10))).rejects.toThrow("boom");
    expect(await pool.run(jobFor(small, [], 0, 10))).toHaveLength(10);
  });
});
