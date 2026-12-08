import type { Layer, Measure, ProfileId } from "./types";

/** Papers behind the numbers. Everything without a source is an assumption of this model. */
export const SOURCES = {
  lessler2009: { label: "Lessler et al. 2009", url: "https://doi.org/10.1016/S1473-3099(09)70069-6" },
  vink2014: { label: "Vink et al. 2014", url: "https://doi.org/10.1093/aje/kwu209" },
  biggerstaff2014: { label: "Biggerstaff et al. 2014", url: "https://doi.org/10.1186/1471-2334-14-480" },
  leung2015: { label: "Leung et al. 2015", url: "https://doi.org/10.1097/EDE.0000000000000340" },
  wong2013: { label: "Wong et al. 2013", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC3809029/" },
  lipsitch2003: { label: "Lipsitch et al. 2003", url: "https://doi.org/10.1126/science.1086616" },
  donnelly2003: { label: "Donnelly et al. 2003", url: "https://doi.org/10.1016/S0140-6736(03)13410-1" },
  lloydSmith2005: { label: "Lloyd-Smith et al. 2005", url: "https://doi.org/10.1038/nature04153" },
  endo2020: { label: "Endo et al. 2020", url: "https://doi.org/10.12688/wellcomeopenres.15842.3" },
  lauer2020: { label: "Lauer et al. 2020", url: "https://doi.org/10.7326/M20-0504" },
  he2020: { label: "He et al. 2020", url: "https://doi.org/10.1038/s41591-020-0869-5" },
  buitragoGarcia2020: { label: "Buitrago-Garcia et al. 2020", url: "https://doi.org/10.1371/journal.pmed.1003346" },
  levin2020: { label: "Levin et al. 2020", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC7721859/" },
  mossong2008: { label: "Mossong et al. 2008", url: "https://doi.org/10.1371/journal.pmed.0050074" },
  abaluck2022: { label: "Abaluck et al. 2022", url: "https://doi.org/10.1126/science.abi9069" },
  bravata2021: { label: "Bravata et al. 2021", url: "https://doi.org/10.1001/jamanetworkopen.2020.34266" },
  jackson2014: { label: "Jackson et al. 2014", url: "https://doi.org/10.1371/journal.pone.0097297" },
} as const;
export type SourceId = keyof typeof SOURCES;

/** A number with the range it was taken from and the paper that gives the range. */
export interface Sourced {
  value: number;
  range: [number, number];
  source: SourceId | null;
}

const from = (source: SourceId, value: number, min: number, max: number): Sourced => ({ value, range: [min, max], source });
const assumed = (value: number, min = value, max = value): Sourced => ({ value, range: [min, max], source: null });

export interface Profile {
  r0: Sourced;
  /** Median days from infection to symptoms, and the spread of the log-normal distribution. */
  incubation: Sourced;
  incubationSigma: number;
  /** Days a case is infectious before symptoms start. */
  presymptomaticDays: number;
  infectiousDays: number;
  /** Mean days between the symptoms of a case and of the person who infected it. */
  serialInterval: Sourced;
  silentShare: Sourced;
  /** Infectiousness of a case without symptoms next to one with symptoms. */
  silentInfectivity: Sourced;
  /** Dispersion k: the smaller it is, the fewer people cause most infections. */
  dispersion: Sourced;
  /** Share of cases with symptoms that need a hospital bed: child, adult, senior. */
  severe: [number, number, number];
  /** Share of cases with symptoms that die when there are enough beds. */
  fatality: [Sourced, Sourced, Sourced];
  /** Turns R0 into a hazard per contact. Measured on the reference town, checked by a test. */
  scale: number;
}

export const PROFILES: Record<ProfileId, Profile> = {
  spark: {
    r0: from("biggerstaff2014", 1.5, 1.2, 1.8),
    incubation: from("lessler2009", 1.4, 1.3, 1.5),
    incubationSigma: 0.4,
    presymptomaticDays: 0.5,
    infectiousDays: 3.8,
    serialInterval: from("vink2014", 2.6, 2.2, 2.8),
    silentShare: from("leung2015", 0.16, 0.13, 0.19),
    silentInfectivity: assumed(0.5),
    dispersion: assumed(1),
    severe: [0.005, 0.01, 0.06],
    fatality: [from("wong2013", 0.00001, 0.00001, 0.00001), from("wong2013", 0.0003, 0.00005, 0.0005), from("wong2013", 0.01, 0.01, 0.01)],
    scale: 0.0272,
  },
  anvil: {
    r0: from("lipsitch2003", 3, 2.2, 3.6),
    incubation: from("lessler2009", 4, 3.6, 4.4),
    incubationSigma: 0.5,
    presymptomaticDays: 0,
    infectiousDays: 10.5,
    serialInterval: from("lipsitch2003", 8.4, 8, 12),
    silentShare: assumed(0.05, 0, 0.1),
    silentInfectivity: assumed(0.3),
    dispersion: from("lloydSmith2005", 0.16, 0.11, 0.64),
    severe: [0.2, 0.5, 0.85],
    fatality: [assumed(0.02), from("donnelly2003", 0.132, 0.098, 0.168), from("donnelly2003", 0.433, 0.352, 0.524)],
    scale: 0.0229,
  },
  shade: {
    r0: from("endo2020", 2.5, 2, 3),
    incubation: from("lauer2020", 5.1, 4.5, 5.8),
    incubationSigma: 0.42,
    presymptomaticDays: 2.3,
    infectiousDays: 5.5,
    serialInterval: assumed(5.5),
    silentShare: from("buitragoGarcia2020", 0.31, 0.17, 0.37),
    silentInfectivity: from("buitragoGarcia2020", 0.35, 0.1, 1.27),
    dispersion: from("endo2020", 0.1, 0.05, 0.2),
    severe: [0.002, 0.03, 0.2],
    fatality: [from("levin2020", 0.00003, 0.00002, 0.0001), from("levin2020", 0.0015, 0.0001, 0.004), from("levin2020", 0.05, 0.014, 0.15)],
    scale: 0.0436,
  },
};

/**
 * Contacts of one person on one day. The town averages follow Mossong et al.:
 * 13.4 a day, of which 23% at home, 21% at work and 14% at school. Those who
 * go to school or work have more there, because the others have none.
 */
export const CONTACTS = {
  /** With the same class or team, and with the rest of the building. */
  school: { near: 7, wide: 2 },
  work: { near: 5, wide: 2 },
  town: 5.6,
  /** Share of the town contacts that happen around the nearest market. */
  aroundMarket: 0.7,
  classSize: 20,
  teamSize: 10,
  employment: 0.7,
} as const;

/** Contacts at home are closer and longer than the others. */
export const LAYER_WEIGHT: Record<Layer, number> = { home: 3, school: 1, work: 0.8, town: 0.5 };

export const HOSPITAL = {
  bedsPerHospital: 8,
  /** Days from the first symptoms until a bed is needed. */
  delay: [3, 5] as const,
  stay: 10,
  /** Risk of death without a free bed next to the risk with one. */
  crowding: { value: 1.94, range: [1.46, 2.59], source: "bravata2021" } as Sourced,
};

export const REPORTING = {
  /** Share of people with symptoms who ask for a test. */
  seeksTest: 0.6,
  /** Days from the sample to the result. */
  turnaround: 2,
  sensitivity: 0.8,
  /** People with another illness who ask for a test, per resident per day. */
  otherIllness: 0.002,
  /** After this many days in a queue people give up, and tracers drop the case. */
  patience: 5,
} as const;

export const TRACING = {
  /** Days before the report for which contacts are looked up. */
  lookBack: 7,
  recall: { home: 1, school: 0.9, work: 0.8, town: 0.3 } as Record<Layer, number>,
};

export const EFFECT = {
  /** Hazard of a contact outside the home when masks are asked for. */
  mask: { value: 0.9, range: [0.82, 1], source: "abaluck2022" } as Sourced,
  isolationDays: 10,
  isolationOutside: 0.2,
  isolationHome: 0.6,
  /** Contacts that go on while a place is closed. */
  closedSchool: 0.1,
  closedWork: 0.35,
  vaccineDelay: 14,
  vaccineInfection: 0.4,
  vaccineSevere: 0.3,
  /** Days until ordered beds are ready. */
  bedDelay: 3,
} as const;

export interface MeasureInfo {
  /** Size of each level. Tests, traced cases and doses are per 1,000 residents per day; beds are a total. */
  sizes: readonly number[] | null;
  /** Paid once at the start, per level. */
  setup: readonly number[];
  /** Per day and level. Everything except beds and closing is for 1,000 residents. */
  money: readonly number[];
  /** Burden on society per day and level. */
  social: readonly number[];
}

/** Prices and burdens are assumptions, chosen so that no plan can afford everything. */
export const MEASURE_INFO: Record<Measure, MeasureInfo> = {
  test: { sizes: [5, 10, 20], setup: [0, 0, 0], money: [2, 4, 8], social: [0, 0, 0] },
  trace: { sizes: [1, 3, 8], setup: [0, 0, 0], money: [1, 2.5, 6], social: [0.2, 0.2, 0.2] },
  isolate: { sizes: null, setup: [0], money: [1], social: [0.6] },
  mask: { sizes: null, setup: [0], money: [0.5], social: [0.6] },
  vaccine: { sizes: [5, 10, 20], setup: [20, 30, 50], money: [4, 7, 13], social: [0, 0, 0] },
  closeSchools: { sizes: null, setup: [0], money: [1], social: [3] },
  closeWork: { sizes: null, setup: [0], money: [6], social: [4] },
  beds: { sizes: [5, 10, 20], setup: [20, 40, 80], money: [1, 2, 4], social: [0, 0, 0] },
};

export const HORIZON = 180;
