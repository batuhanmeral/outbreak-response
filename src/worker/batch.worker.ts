import { runBatch } from "@/engine/montecarlo";
import type { BatchRequest, BatchResponse } from "./protocol";

self.addEventListener("message", ({ data }: MessageEvent<BatchRequest>) => {
  let response: BatchResponse;
  try {
    response = { ok: true, rows: runBatch(data) };
  } catch (error) {
    response = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
});
