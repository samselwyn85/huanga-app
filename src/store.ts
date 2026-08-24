import { create } from "zustand";

import { PACKS, PACK_BY_ID, type Answers } from "./packs";
import type { Investment, OutcomeLine, Proposal, ReadinessCriterion, UnpricedImpact } from "./engine/types";

/**
 * State, and how much of it is allowed to survive.
 *
 * Three layers, deliberately:
 *   sessionStorage  — always on, invisible. Survives a refresh or a stray
 *                     back-button; dies the moment the tab closes.
 *   a downloaded    — the real save. The file is yours, wherever you put it.
 *   file
 *   localStorage    — opt-in, off by default, with a visible banner and a
 *                     one-click wipe. For your own machine only.
 *
 * Nothing is ever transmitted. There is no server to transmit to.
 */

const SESSION_KEY = "huanga:draft";
const LOCAL_KEY = "huanga:draft:device";
const PREFS_KEY = "huanga:prefs";
const FORMAT_VERSION = 2;

export const READINESS: ReadinessCriterion[] = [
  { id: "c1", title: "Evidence of outcomes", prompt: "Baseline and end-point measures are named, and you can report against them.", score: 0, note: "" },
  { id: "c2", title: "Credible value", prompt: "The dollar figures come from published sources, and each one shows where.", score: 0, note: "" },
  { id: "c3", title: "Beyond this fund", prompt: "There is a plan for what happens when this funding ends.", score: 0, note: "" },
  { id: "c4", title: "Distinct contribution", prompt: "Other funders were checked. This fund's contribution is separate and attributable.", score: 0, note: "" },
  { id: "c5", title: "Clear fit", prompt: "The proposal is clear on who, where, and which priority it serves.", score: 0, note: "" },
  { id: "c6", title: "Value for money", prompt: "Costs are reasonable, the benefit is shared, and the scale matches the ask.", score: 0, note: "" },
];

export interface Prefs {
  keepOnDevice: boolean;
}

export interface PersistedDraft {
  version: number;
  savedAt: string;
  core: CoreState;
}

/** Everything a draft needs to be reconstructed. */
export interface CoreState {
  title: string;
  organisation: string;
  region: string;
  fund: string;
  summary: string;
  basis: "nonCommercial" | "commercial";
  horizonYears: number;
  investments: Investment[];
  selectedPacks: string[];
  packAnswers: Record<string, Answers>;
  /** Per-line tweaks made behind "Show the working". Keyed by line id. */
  overrides: Record<string, Partial<OutcomeLine>>;
  /** Lines added by searching the full CBAx library. */
  extraLines: OutcomeLine[];
  unpriced: UnpricedImpact[];
  readiness: ReadinessCriterion[];
}

const EMPTY: CoreState = {
  title: "",
  organisation: "",
  region: "",
  fund: "",
  summary: "",
  basis: "nonCommercial",
  horizonYears: 10,
  investments: [{ id: "inv-1", name: "", amount: 0, kind: "government", year: 0 }],
  selectedPacks: [],
  packAnswers: Object.fromEntries(PACKS.map((p) => [p.id, { ...p.defaults }])),
  overrides: {},
  extraLines: [],
  unpriced: [],
  readiness: READINESS.map((c) => ({ ...c })),
};

// ------------------------------------------------------------- persistence

function readPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) return { keepOnDevice: false, ...JSON.parse(raw) };
  } catch {
    /* private browsing, or storage disabled — carry on without it */
  }
  return { keepOnDevice: false };
}

function writePrefs(prefs: Prefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* nothing we can do, and nothing that should stop the user working */
  }
}

function readDraft(): CoreState | null {
  for (const [store, key] of [
    [sessionStorage, SESSION_KEY],
    [localStorage, LOCAL_KEY],
  ] as const) {
    try {
      const raw = store.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as PersistedDraft;
      if (parsed.version === FORMAT_VERSION && parsed.core) {
        return { ...EMPTY, ...parsed.core };
      }
    } catch {
      /* a corrupt draft should never block the app from opening */
    }
  }
  return null;
}

function writeDraft(core: CoreState, keepOnDevice: boolean): void {
  const payload = JSON.stringify({ version: FORMAT_VERSION, savedAt: new Date().toISOString(), core });
  try {
    sessionStorage.setItem(SESSION_KEY, payload);
  } catch {
    /* over quota or disabled — the app still works, just without crash safety */
  }
  try {
    if (keepOnDevice) localStorage.setItem(LOCAL_KEY, payload);
    else localStorage.removeItem(LOCAL_KEY);
  } catch {
    /* as above */
  }
}

export function clearEverything(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(LOCAL_KEY);
  } catch {
    /* nothing to clean up */
  }
}

// ------------------------------------------------------------ derived lines

let counter = 0;
export const newId = (prefix: string): string => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;

/**
 * Turn the plain answers into monetised lines.
 *
 * Line ids are derived from the pack and position rather than generated, so
 * a tweak made behind "Show the working" survives the user going back and
 * changing an unrelated answer.
 */
export function buildOutcomes(core: CoreState): OutcomeLine[] {
  const lines: OutcomeLine[] = [];

  for (const packId of core.selectedPacks) {
    const pack = PACK_BY_ID.get(packId);
    if (!pack) continue;
    const answers = core.packAnswers[packId] ?? pack.defaults;
    const years = Number(answers.years) || 3;
    const intakes = Number(answers.intakes) || 1;
    const lag = Number(answers.lag) || 0;

    pack.build(answers).forEach((spec, i) => {
      const id = `${packId}:${i}`;
      const line: OutcomeLine = {
        id,
        name: spec.name ?? pack.name,
        proxy: { kind: "cbax", row: spec.proxyRow },
        quantity: spec.quantity,
        lagYears: lag,
        durationYears: years,
        intakeYears: intakes,
        deadweight: spec.deadweight ?? 0.25,
        displacement: spec.displacement ?? 0.1,
        attribution: spec.attribution ?? 0.5,
        dropoff: spec.dropoff ?? 0.1,
        polarity: "benefit",
        evidence: "high",
        note: spec.note ?? "",
        packId,
        role: spec.role ?? "ripple",
        ...core.overrides[id],
      };
      lines.push(line);
    });
  }

  for (const extra of core.extraLines) {
    lines.push({ ...extra, ...core.overrides[extra.id] });
  }

  return lines;
}

export function toProposal(core: CoreState): Proposal {
  return {
    title: core.title,
    organisation: core.organisation,
    region: core.region,
    fund: core.fund,
    summary: core.summary,
    basis: core.basis,
    horizonYears: core.horizonYears,
    investments: core.investments,
    outcomes: buildOutcomes(core),
    unpriced: core.unpriced,
    readiness: core.readiness,
  };
}

// ------------------------------------------------------------------- store

export type Screen = 1 | 2 | 3;

interface Store {
  core: CoreState;
  screen: Screen;
  prefs: Prefs;
  showWorking: boolean;
  showReadiness: boolean;
  printAppendix: boolean;
  restored: boolean;

  go: (screen: Screen) => void;
  patch: (patch: Partial<CoreState>) => void;
  setAnswer: (packId: string, key: string, value: number | string) => void;
  togglePack: (packId: string) => void;
  setOverride: (lineId: string, patch: Partial<OutcomeLine>) => void;
  clearOverrides: () => void;
  addExtraLine: (line: OutcomeLine) => void;
  updateExtraLine: (id: string, patch: Partial<OutcomeLine>) => void;
  removeExtraLine: (id: string) => void;
  addInvestment: () => void;
  updateInvestment: (id: string, patch: Partial<Investment>) => void;
  removeInvestment: (id: string) => void;
  addUnpriced: () => void;
  updateUnpriced: (id: string, patch: Partial<UnpricedImpact>) => void;
  removeUnpriced: (id: string) => void;
  setReadiness: (id: string, patch: Partial<ReadinessCriterion>) => void;
  setKeepOnDevice: (on: boolean) => void;
  setShowWorking: (on: boolean) => void;
  setShowReadiness: (on: boolean) => void;
  setPrintAppendix: (on: boolean) => void;
  reset: () => void;
  load: (core: CoreState) => void;
}

const restored = readDraft();

export const useStore = create<Store>((set, get) => {
  const commit = (core: CoreState) => {
    writeDraft(core, get().prefs.keepOnDevice);
    return { core };
  };

  return {
    core: restored ?? EMPTY,
    screen: 1,
    prefs: readPrefs(),
    showWorking: false,
    showReadiness: false,
    printAppendix: false,
    restored: restored !== null,

    go: (screen) => set({ screen }),

    patch: (patch) => set((s) => commit({ ...s.core, ...patch })),

    setAnswer: (packId, key, value) =>
      set((s) =>
        commit({
          ...s.core,
          packAnswers: {
            ...s.core.packAnswers,
            [packId]: { ...(s.core.packAnswers[packId] ?? {}), [key]: value },
          },
        }),
      ),

    togglePack: (packId) =>
      set((s) => {
        const on = s.core.selectedPacks.includes(packId);
        return commit({
          ...s.core,
          selectedPacks: on
            ? s.core.selectedPacks.filter((p) => p !== packId)
            : [...s.core.selectedPacks, packId],
        });
      }),

    setOverride: (lineId, patch) =>
      set((s) =>
        commit({
          ...s.core,
          overrides: { ...s.core.overrides, [lineId]: { ...s.core.overrides[lineId], ...patch } },
        }),
      ),

    clearOverrides: () => set((s) => commit({ ...s.core, overrides: {} })),

    addExtraLine: (line) => set((s) => commit({ ...s.core, extraLines: [...s.core.extraLines, line] })),

    updateExtraLine: (id, patch) =>
      set((s) =>
        commit({
          ...s.core,
          extraLines: s.core.extraLines.map((l) => (l.id === id ? { ...l, ...patch } : l)),
        }),
      ),

    removeExtraLine: (id) =>
      set((s) => commit({ ...s.core, extraLines: s.core.extraLines.filter((l) => l.id !== id) })),

    addInvestment: () =>
      set((s) =>
        commit({
          ...s.core,
          investments: [
            ...s.core.investments,
            { id: newId("inv"), name: "", amount: 0, kind: "co-investment", year: 0 },
          ],
        }),
      ),

    updateInvestment: (id, patch) =>
      set((s) =>
        commit({
          ...s.core,
          investments: s.core.investments.map((i) => (i.id === id ? { ...i, ...patch } : i)),
        }),
      ),

    removeInvestment: (id) =>
      set((s) =>
        commit({ ...s.core, investments: s.core.investments.filter((i) => i.id !== id) }),
      ),

    addUnpriced: () =>
      set((s) =>
        commit({
          ...s.core,
          unpriced: [...s.core.unpriced, { id: newId("un"), name: "", note: "", direction: "positive" }],
        }),
      ),

    updateUnpriced: (id, patch) =>
      set((s) =>
        commit({ ...s.core, unpriced: s.core.unpriced.map((u) => (u.id === id ? { ...u, ...patch } : u)) }),
      ),

    removeUnpriced: (id) =>
      set((s) => commit({ ...s.core, unpriced: s.core.unpriced.filter((u) => u.id !== id) })),

    setReadiness: (id, patch) =>
      set((s) =>
        commit({
          ...s.core,
          readiness: s.core.readiness.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        }),
      ),

    setKeepOnDevice: (on) =>
      set((s) => {
        const prefs = { ...s.prefs, keepOnDevice: on };
        writePrefs(prefs);
        writeDraft(s.core, on);
        return { prefs };
      }),

    setShowWorking: (on) => set({ showWorking: on }),
    setShowReadiness: (on) => set({ showReadiness: on }),
    setPrintAppendix: (on) => set({ printAppendix: on }),

    reset: () =>
      set(() => {
        clearEverything();
        const core = { ...EMPTY, packAnswers: Object.fromEntries(PACKS.map((p) => [p.id, { ...p.defaults }])) };
        writeDraft(core, get().prefs.keepOnDevice);
        return { core, screen: 1 as Screen, restored: false };
      }),

    load: (core) => set(() => commit({ ...EMPTY, ...core })),
  };
});

// ------------------------------------------------------------ file in / out

export function exportDraft(core: CoreState): void {
  const payload: PersistedDraft = { version: FORMAT_VERSION, savedAt: new Date().toISOString(), core };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = (core.title || "huanga-draft").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  a.href = url;
  a.download = `${slug || "huanga-draft"}.huanga.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function importDraft(file: File): Promise<CoreState> {
  const text = await file.text();
  const parsed = JSON.parse(text) as PersistedDraft;
  if (!parsed || typeof parsed !== "object" || !parsed.core) {
    throw new Error("That file is not a Huanga draft.");
  }
  if (parsed.version !== FORMAT_VERSION) {
    throw new Error(`That draft was saved by a different version of Huanga (format ${parsed.version}).`);
  }
  return { ...EMPTY, ...parsed.core };
}
