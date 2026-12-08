import { z } from "zod";
import { HORIZON, MEASURE_INFO, PROFILES } from "./catalog";
import { isLand } from "./town";
import { MEASURES, PLACE_KINDS, PROFILE_IDS, type Intervention, type PlanId, type Scenario } from "./types";

export const LIMITS = {
  population: { min: 500, max: 3000 },
  children: { min: 0.05, max: 0.4 },
  seniors: { min: 0.05, max: 0.45 },
  householdSize: { min: 1.5, max: 5 },
  firstCases: { min: 1, max: 30 },
  budget: { min: 0, max: 6000 },
  tolerance: { min: 0, max: 1000 },
  places: 24,
  threshold: { min: 1, max: 500 },
  interventions: 400,
  name: 60,
  seed: 0xffffffff,
} as const;

const between = ({ min, max }: { min: number; max: number }) => z.number().min(min).max(max);
const whole = (range: { min: number; max: number }) => between(range).int();
const seed = z.number().int().min(0).max(LIMITS.seed);
const measure = z.enum(MEASURES);

export const levelsOf = (m: (typeof MEASURES)[number]) => MEASURE_INFO[m].money.length;

const entry = z
  .object({
    measure,
    level: z.number().int().min(1).max(3),
    start: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("day"), day: whole({ min: 1, max: HORIZON }) }),
      z.object({ kind: z.literal("cases"), count: whole(LIMITS.threshold) }),
    ]),
    duration: whole({ min: 1, max: HORIZON }).nullable(),
  })
  .refine((e) => e.level <= levelsOf(e.measure), { path: ["level"] });

const plan = z
  .array(entry)
  .max(MEASURES.length)
  .refine((entries) => new Set(entries.map((e) => e.measure)).size === entries.length, "measure listed twice");

const scenarioSchema = z
  .object({
    version: z.literal(1),
    name: z.string().max(LIMITS.name),
    nameKey: z
      .string()
      .regex(/^[A-Za-z0-9]{1,24}$/)
      .optional(),
    seed,
    town: z.object({
      seed,
      population: whole(LIMITS.population),
      children: between(LIMITS.children),
      seniors: between(LIMITS.seniors),
      householdSize: between(LIMITS.householdSize),
      places: z
        .array(z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), kind: z.enum(PLACE_KINDS), block: z.number().int().refine(isLand) }))
        .max(LIMITS.places),
    }),
    disease: z.object({
      profile: z.enum(PROFILE_IDS),
      r0: z.number(),
      silentShare: z.number(),
      firstCases: whole(LIMITS.firstCases),
    }),
    budget: whole(LIMITS.budget),
    tolerance: whole(LIMITS.tolerance),
    plans: z.object({ A: plan, B: plan }),
  })
  .superRefine((s, ctx) => {
    const issue = (path: (string | number)[]) => ctx.addIssue({ code: "custom", path, message: "out of range" });
    const { places } = s.town;
    if (new Set(places.map((p) => p.id)).size !== places.length || new Set(places.map((p) => p.block)).size !== places.length) issue(["town", "places"]);
    const profile = PROFILES[s.disease.profile];
    for (const key of ["r0", "silentShare"] as const) {
      const [min, max] = profile[key].range;
      if (s.disease[key] < min || s.disease[key] > max) issue(["disease", key]);
    }
  });

/** One outbreak that can be replayed on a scenario. */
export interface Exercise {
  plan: PlanId;
  seed: number;
  interventions: Intervention[];
}

/** What a link or a JSON file carries. */
export interface SharedDocument {
  scenario: Scenario;
  exercise?: Exercise;
}

const documentSchema = z.object({
  scenario: scenarioSchema,
  exercise: z
    .object({
      plan: z.enum(["A", "B"]),
      seed,
      interventions: z
        .array(
          z
            .object({ day: whole({ min: 0, max: HORIZON }), measure, level: z.number().int().min(0).max(3) })
            .refine((i) => i.level <= levelsOf(i.measure), { path: ["level"] }),
        )
        .max(LIMITS.interventions),
    })
    .optional(),
});

export class DocumentError extends Error {
  constructor(
    readonly reason: "syntax" | "schema" | "size",
    readonly detail = "",
  ) {
    super(`${reason}: ${detail}`);
    this.name = "DocumentError";
  }
}

export function parseDocument(json: string): SharedDocument {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new DocumentError("syntax");
  }
  const result = documentSchema.safeParse(raw);
  if (!result.success) {
    // Only the place: the text of the issue is English and meant for developers.
    throw new DocumentError("schema", result.error.issues[0]?.path.join(".") || "?");
  }
  return result.data;
}

export const serializeDocument = (doc: SharedDocument, pretty = false) => JSON.stringify(doc, null, pretty ? 2 : 0);
