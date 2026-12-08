import type { BatchJob, Row } from "@/engine/montecarlo";

export type BatchRequest = BatchJob;
export type BatchResponse = { ok: true; rows: Row[] } | { ok: false; error: string };
