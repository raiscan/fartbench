// Deterministic edge-slot scheduler and compact score metadata builder for the performance page.
// Reads orchestra/data/roster.json, orchestra/data/form.json, and orchestra/parts/*.json.
// Writes:
//   - orchestra/web/media/schedule.json  (per DESIGN.md media contract)
//   - orchestra/web/media/score-meta.json (compact roster, form, lyrics, and note spans for gas-pocket progress)
// Usage: bun orchestra/web/schedule.ts

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { getLayout } from "./layout.js";
import { MEDIA as MEDIA_DIR, SCORE, song } from "../tools/song-paths.ts";
const { bath } = getLayout(song.layout);

interface Member {
  id: string;
  name: string;
  section: string;
  range: [number, number] | null;
  voice: Record<string, any>;
  stem: string;
  owner: string;
}

interface Note {
  t: number;
  dur: number;
  midi: number | null;
  vel?: number;
  syl?: string;
  art?: string;
}

interface Section {
  name: string;
  start: number;
  end: number;
}

interface Lyric {
  t: number;
  dur: number;
  text: string;
  line: string;
}

interface Assignment {
  slot: number;
  member: string;
  t0: number;
  t1: number;
}

mkdirSync(MEDIA_DIR, { recursive: true });

const roster: Member[] = JSON.parse(readFileSync(join(SCORE, "data/roster.json"), "utf8")).members;
const form: { bpm: number; barOrigin?: { bar: number; time: number }; downbeats?: number[]; beats?: number[]; sections: Section[]; lyrics: Lyric[] } = JSON.parse(
  readFileSync(join(SCORE, "data/form.json"), "utf8"),
);

// Load all 24 parts
const parts: Record<string, Note[]> = {};
for (const m of roster) {
  const p = JSON.parse(readFileSync(join(SCORE, "parts", `${m.id}.json`), "utf8"));
  parts[m.id] = (p.notes ?? [])
    .filter((n: any) => Number.isFinite(n.t) && Number.isFinite(n.dur) && n.dur > 0)
    .sort((a: Note, b: Note) => a.t - b.t);
}

// Preset defaults matching orchestra/web/engine.js so Fig2 gets authentic tone/surface/sbd
const PRESET_DEFAULTS: Record<string, { tension: number; surface: number; stealth: number }> = {
  squeaker: { tension: 0.93, surface: 1, stealth: 0 },
  balloon: { tension: 1.0, surface: 0, stealth: 0 },
  reveille: { tension: 0.56, surface: 0, stealth: 0 },
  chesterfield: { tension: 0.62, surface: 2, stealth: 0 },
  basso: { tension: 0.1, surface: 0, stealth: 0 },
  alibi: { tension: 0.18, surface: 3, stealth: 0 },
  gamble: { tension: 0.32, surface: 0, stealth: 0 },
  second: { tension: 0.4, surface: 0, stealth: 0 },
  morse: { tension: 0.45, surface: 0, stealth: 0 },
  outboard: { tension: 0.04, surface: 0, stealth: 0 },
  puncture: { tension: 0.52, surface: 0, stealth: 0 },
  jacuzzi: { tension: 0.3, surface: 4, stealth: 0 },
  interview: { tension: 0.82, surface: 0, stealth: 0 },
  sbd: { tension: 0.15, surface: 0, stealth: 1 },
  wasthatyou: { tension: 0.42, surface: 0, stealth: 0 },
  valve: { tension: 0.3, surface: 0, stealth: 0 },
};

const DURATION = form.sections.length ? Math.max(...form.sections.map((s) => s.end)) : 431.1;

// Edge-slot scheduling parameters (per DESIGN.md)
const K = 11; // Desktop U-frame: 3 left + 3 right + 5 bottom
const DT = 0.5; // 0.5 s step (1 beat at 120 bpm)
const HOLD_SEC = 4.0; // ~2 bars hold window; rests/breaths don't count as idle
const MIN_DWELL = 3.5; // >= 3.0 s minimum dwell per assignment

const SECTIONS_ORDER = ["choir", "strings", "brass", "woodwinds", "keys", "percussion"] as const;
const bySection: Record<string, string[]> = {};
for (const s of SECTIONS_ORDER) bySection[s] = [];
for (const m of roster) bySection[m.section].push(m.id);
const memberMap = Object.fromEntries(roster.map((m) => [m.id, m]));

const BASE_LEAD_WEIGHT: Record<string, number> = {
  sop: 2.8,
  ten: 2.6,
  alto: 2.2,
  bass_ch: 2.1,
  vln1: 2.35,
  tpt: 2.25,
  pno: 2.2,
  hn: 1.75,
  fl: 1.65,
  ob: 1.6,
  bells: 1.7,
  timp: 1.55,
  picc: 1.45,
  vln2: 1.35,
  cl: 1.3,
  tbn: 1.25,
  vc: 1.2,
  vla: 1.1,
  bsn: 1.0,
  snare: 1.05,
  tba: 0.95,
  cb: 0.9,
  bd: 0.85,
  cym: 0.8,
};

function sectionAt(t: number): Section | undefined {
  return form.sections.find((s) => t >= s.start && t < s.end) ?? form.sections[form.sections.length - 1];
}

// Pre-index note activity with binary search
function notesInRange(notes: Note[], t0: number, t1: number): Note[] {
  // Binary search for first note with t >= t0 - 10 (max note dur <= 10 s)
  let lo = 0,
    hi = notes.length;
  const searchStart = t0 - 10.5;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].t < searchStart) lo = mid + 1;
    else hi = mid;
  }
  const out: Note[] = [];
  for (let i = lo; i < notes.length; i++) {
    const n = notes[i];
    if (n.t > t1) break;
    if (n.t + n.dur >= t0) out.push(n);
  }
  return out;
}

function isMemberActive(id: string, t: number): boolean {
  const notes = parts[id];
  // Active if a note is sounding now or ended within HOLD_SEC (4.0 s), or starts within 0.05 s
  const hit = notesInRange(notes, t - HOLD_SEC, t + 0.05);
  return hit.length > 0;
}

function memberPriority(id: string, t: number, secName: string, activeCount: number): number {
  const notes = parts[id];
  const recent = notesInRange(notes, t - 2.0, t + 1.0);
  const nowNotes = notesInRange(notes, t - 0.15, t + 0.25);

  let energy = 0;
  const pitches = new Set<number>();
  for (const n of recent) {
    const overlap = Math.max(0, Math.min(n.t + n.dur, t + 1.0) - Math.max(n.t, t - 2.0));
    energy += Math.min(overlap, 1.0) * (n.vel ?? 0.8);
    if (n.midi != null) pitches.add(n.midi);
  }
  const soundingNow = nowNotes.length > 0 ? 1.15 : 0.72;
  const melodicBonus = Math.min(pitches.size, 6) * 0.28;

  let ctxBonus = 0;
  const isVeni = /veni/i.test(secName);
  const isChorus = /chorus|sephiroth|gloriosa|sors|outro/i.test(secName);
  const isBattle = /battle march/i.test(secName);
  const isIntro = /opening|intro|prelude/i.test(secName);

  if (isVeni) {
    if (id === "ten" || id === "bass_ch") ctxBonus += 3.6;
    if (id === "pno") ctxBonus += 3.2;
    if (id === "timp") ctxBonus += 1.6;
  } else if (isChorus) {
    if (memberMap[id].section === "choir") ctxBonus += 3.4;
    if (id === "tpt" || id === "vln1" || id === "timp") ctxBonus += 1.1;
  } else if (isBattle) {
    if (memberMap[id].section === "brass") ctxBonus += 1.6;
    if (id === "vln1" || id === "fl" || id === "ob" || id === "bells") ctxBonus += 1.2;
  } else if (isIntro) {
    if (id === "vln1" || id === "vln2" || id === "timp" || id === "tpt" || id === "hn") ctxBonus += 1.8;
  }

  // Soloist bonus when texture is sparse
  const soloistBonus = activeCount <= 6 ? 2.0 : activeCount <= 10 ? 0.8 : 0;

  return (BASE_LEAD_WEIGHT[id] ?? 1.0) + Math.min(energy, 3.0) * 0.65 * soundingNow + melodicBonus + ctxBonus + soloistBonus;
}

interface SlotState {
  member: string | null;
  startT: number;
  idleSince: number;
  lastDesiredT: number;
}

const slots: SlotState[] = Array.from({ length: K }, () => ({
  member: null,
  startT: -100,
  idleSince: -100,
  lastDesiredT: -100,
}));

const rawAssignments: Assignment[] = [];

function closeSlot(i: number, t: number) {
  const s = slots[i];
  if (s.member !== null) {
    rawAssignments.push({ slot: i, member: s.member, t0: +s.startT.toFixed(2), t1: +t.toFixed(2) });
    s.member = null;
    s.idleSince = t;
  }
}

function openSlot(i: number, member: string, t: number) {
  slots[i].member = member;
  slots[i].startT = t;
  slots[i].lastDesiredT = t;
}

// Featured: the low ripplers (pitched, non-keyboard, non-percussion, median note below D3), whose buttock ripple and
// bubbles read best on screen, always get their own tile while they play (never a 4-up section tile). A low member in
// a bathtub (the bubbling is the joke) gets the biggest boost; long held notes (the long bubbly stretches) add more.
const medianMidi = (id: string) => {
  const ms = parts[id].flatMap((n) => n.midi == null ? [] : [n.midi]).sort((a, b) => a - b);
  return ms.length ? ms[ms.length >> 1] : 99;
};
const FEATURED = new Set(roster.filter((m) => m.range && m.section !== "keys" && m.section !== "percussion" && medianMidi(m.id) <= 50).map((m) => m.id));
const featureBonus = (id: string, t: number) => {
  const held = notesInRange(parts[id], t - 0.01, t + 0.01).reduce((mx, n: any) => Math.max(mx, n.dur), 0);
  return (bath.includes(id) ? 3.0 : 1.2) + 1.0 * Math.min(1, held / 1.5);
};

// Track collapsed sections for hysteresis so we don't oscillate expand/collapse at boundary counts
const collapsedSince: Record<string, number> = {};

const steps = Math.ceil(DURATION / DT);
for (let step = 0; step <= steps; step++) {
  const t = Math.min(DURATION, +(step * DT).toFixed(3));
  const sec = sectionAt(t);
  const secName = sec?.name ?? "";

  const activeIds = roster.filter((m) => isMemberActive(m.id, t)).map((m) => m.id);
  const prios: Record<string, number> = {};
  for (const id of activeIds) prios[id] = memberPriority(id, t, secName, activeIds.length);

  // Group active members by section
  const activeBySec: Record<string, string[]> = {};
  for (const s of SECTIONS_ORDER) activeBySec[s] = [];
  const featuredActive = activeIds.filter((id) => FEATURED.has(id));
  for (const id of activeIds) if (!FEATURED.has(id)) activeBySec[memberMap[id].section].push(id);

  // Determine which sections to collapse in tutti (when activeIds.length > K)
  // Keep hysteresis: sections already collapsed stay collapsed while total active >= K - 1 or dwell < 5.5 s
  const collapsed = new Set<string>();
  const collapsible = SECTIONS_ORDER.filter((s) => s !== "keys" && activeBySec[s].length >= 2);

  // Score each collapsible section by its max/mean priority (lower score = better candidate to collapse)
  const secCollapseScore = (s: string) => {
    const ids = activeBySec[s];
    const maxP = Math.max(...ids.map((id) => prios[id]));
    const meanP = ids.reduce((a, id) => a + prios[id], 0) / ids.length;
    // Never collapse choir during vocal sections unless absolutely forced
    const vocalGuard = s === "choir" && /chorus|sors|veni|gloriosa|sephiroth|outro/i.test(secName) ? 10 : 0;
    return maxP * 0.65 + meanP * 0.35 + vocalGuard;
  };

  // First retain already-collapsed sections if still >= 2 active and within hysteresis
  for (const s of collapsible) {
    const since = collapsedSince[s];
    if (since != null && (t - since < 6.0 || activeIds.length >= K)) {
      collapsed.add(s);
    }
  }

  const currentEntityCount = () => {
    let n = featuredActive.length;
    for (const s of SECTIONS_ORDER) {
      if (collapsed.has(s)) n += 1;
      else n += activeBySec[s].length;
    }
    return n;
  };

  // Collapse more sections if still > K
  const candidates = collapsible
    .filter((s) => !collapsed.has(s))
    .sort((a, b) => secCollapseScore(a) - secCollapseScore(b));

  for (const s of candidates) {
    if (currentEntityCount() <= K) break;
    collapsed.add(s);
  }

  // If we have extra slot room and a collapsed section has satisfied dwell, expand highest-priority one(s)
  const toExpand = Array.from(collapsed)
    .filter((s) => collapsedSince[s] != null && t - collapsedSince[s] >= 5.0)
    .sort((a, b) => secCollapseScore(b) - secCollapseScore(a));
  for (const s of toExpand) {
    if (currentEntityCount() - 1 + activeBySec[s].length <= K) {
      collapsed.delete(s);
    }
  }

  for (const s of SECTIONS_ORDER) {
    if (collapsed.has(s)) {
      if (collapsedSince[s] == null) collapsedSince[s] = t;
    } else {
      delete collapsedSince[s];
    }
  }

  // Build desired entity list with priorities
  const desiredMap = new Map<string, number>();
  for (const s of SECTIONS_ORDER) {
    const ids = activeBySec[s];
    if (!ids.length) continue;
    if (collapsed.has(s)) {
      const entity = `section:${s}`;
      const meanP = ids.reduce((a, id) => a + prios[id], 0) / ids.length;
      desiredMap.set(entity, meanP + 0.6); // collapsed section represents several active voices
    } else {
      for (const id of ids) desiredMap.set(id, prios[id]);
    }
  }

  for (const id of featuredActive) desiredMap.set(id, prios[id] + featureBonus(id, t));

  // Sort desired entities descending by priority; keep top K
  const desiredSorted = Array.from(desiredMap.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, K);
  const desiredSet = new Set(desiredSorted.map(([e]) => e));

  // Step A: Refresh existing slots that remain desired
  const assignedNow = new Set<string>();
  for (let i = 0; i < K; i++) {
    const m = slots[i].member;
    if (m && desiredSet.has(m)) {
      slots[i].lastDesiredT = t;
      assignedNow.add(m);
    }
  }

  // Step B: Release slots whose member is no longer active at all (and past MIN_DWELL)
  for (let i = 0; i < K; i++) {
    const m = slots[i].member;
    if (!m || desiredSet.has(m)) continue;
    const dwell = t - slots[i].startT;
    if (dwell < MIN_DWELL) continue;
    // Check if underlying member(s) are completely inactive
    let stillSounding = false;
    if (m.startsWith("section:")) {
      const secKey = m.slice(8);
      stillSounding = activeBySec[secKey].length >= 2 && collapsed.has(secKey);
    } else {
      stillSounding = activeIds.includes(m) && (FEATURED.has(m) || !collapsed.has(memberMap[m].section));
    }
    if (!stillSounding) {
      closeSlot(i, t);
    }
  }

  // Step C: Place newly desired entities
  for (const [entity, prio] of desiredSorted) {
    if (assignedNow.has(entity)) continue;

    // 1) Longest-idle empty slot
    let bestEmpty = -1;
    let earliestIdle = Infinity;
    for (let i = 0; i < K; i++) {
      if (slots[i].member === null && slots[i].idleSince < earliestIdle) {
        earliestIdle = slots[i].idleSince;
        bestEmpty = i;
      }
    }
    if (bestEmpty >= 0) {
      openSlot(bestEmpty, entity, t);
      assignedNow.add(entity);
      continue;
    }

    // 2) Evict lowest-priority slot that has met MIN_DWELL (prefer non-desired slots first)
    let victim = -1;
    let victimScore = Infinity;
    for (let i = 0; i < K; i++) {
      const cur = slots[i].member!;
      if (t - slots[i].startT < MIN_DWELL) continue;
      const isCurDesired = desiredSet.has(cur);
      const curPrio = isCurDesired ? (desiredMap.get(cur) ?? 0) : -10;
      if (isCurDesired && curPrio >= prio - 0.5) continue; // hysteresis against churn
      if (curPrio < victimScore) {
        victimScore = curPrio;
        victim = i;
      }
    }
    if (victim >= 0) {
      closeSlot(victim, t);
      openSlot(victim, entity, t);
      assignedNow.add(entity);
    }
  }
}

// Close all open slots at DURATION
for (let i = 0; i < K; i++) closeSlot(i, DURATION);

// Sort and merge any contiguous identical assignments on the same slot
rawAssignments.sort((a, b) => a.slot - b.slot || a.t0 - b.t0);
const merged: Assignment[] = [];
for (const a of rawAssignments) {
  if (a.t1 <= a.t0) continue;
  const prev = merged[merged.length - 1];
  if (prev && prev.slot === a.slot && prev.member === a.member && Math.abs(prev.t1 - a.t0) < 0.05) {
    prev.t1 = a.t1;
  } else {
    merged.push({ ...a });
  }
}

// Final sort by t0, then slot (clean chronological schedule)
merged.sort((a, b) => a.t0 - b.t0 || a.slot - b.slot);

const assignments = song.fixedSlots
  ? (song.tiles ?? [...roster.map(({ id }) => id), ...song.guests]).map((member: string, slot: number) => ({ slot, member, t0: 0, t1: DURATION }))
  : merged;
if (song.fixedSlots && assignments.length !== K) throw new Error(`Expected ${K} players for fixed edge slots`);

// Diagnostics
let minDur = Infinity;
let shortCount = 0;
const sectionTileCount = assignments.filter((a) => a.member.startsWith("section:")).length;
for (const a of assignments) {
  const d = a.t1 - a.t0;
  if (a.t1 < DURATION - 0.01) {
    if (d < minDur) minDur = d;
    if (d < 3.0) shortCount++;
  }
}

const scheduleOut = {
  slots: K,
  assignments,
};
writeFileSync(join(MEDIA_DIR, "schedule.json"), JSON.stringify(scheduleOut, null, 1) + "\n");

// Build compact score-meta.json (self-contained inside orchestra/web/media/)
const sephirothHits = form.lyrics
  .filter((l) => /sephiroth/i.test(l.line) && /^se-/i.test(l.text))
  .map((l) => +l.t.toFixed(3));

// the voice actually heard: the fitted spec in data/voices.json (falls back to the roster voice, then its preset)
const fitted: Record<string, any> = (() => { try { return JSON.parse(readFileSync(join(SCORE, "data/voices.json"), "utf8")); } catch { return {}; } })();
const compactRoster = roster.map((m) => {
  const v = { ...m.voice, ...(fitted[m.id]?.spec ?? {}) };
  const preset = PRESET_DEFAULTS[v.preset] ?? { tension: 0.5, surface: 0, stealth: 0 };
  const tone = v.tension ?? preset.tension;
  const surface = Math.round(v.surface ?? preset.surface);
  const sbd = (v.stealth ?? preset.stealth) > 0.5;
  return {
    id: m.id,
    name: m.name,
    section: m.section,
    range: m.range,
    preset: m.voice.preset ?? "",
    tone: +tone.toFixed(2),
    surface,
    sbd,
  };
});

// Flat [t, dur, ...] per member rounded to 2 decimal places for fast binary-search gas-pocket progress
const noteSpans: Record<string, number[]> = {};
for (const m of roster) {
  const arr: number[] = [];
  for (const n of parts[m.id]) {
    arr.push(Math.round(n.t * 100) / 100, Math.round(n.dur * 100) / 100);
  }
  noteSpans[m.id] = arr;
}

const scoreMeta = {
  duration: DURATION,
  bpm: form.bpm,
  ...(form.barOrigin ? { barOrigin: form.barOrigin } : { bar39Time: 69.21 }),
  downbeats: form.downbeats,
  beats: form.beats,
  // The lead players' fret positions and the keyboard's light trails follow
  // the score. One pitch for each (start, duration) pair in noteSpans.
  pitches: song.pitchTracks && Object.fromEntries(song.pitchTracks.map((id: string) => [id, parts[id].map((n) => n.midi)])),
  roster: compactRoster,
  sections: form.sections,
  lyrics: form.lyrics,
  sephirothHits,
  noteSpans,
};
writeFileSync(join(MEDIA_DIR, "score-meta.json"), JSON.stringify(scoreMeta));

console.log(
  `featured (own tile while playing): ${[...FEATURED].join(", ") || "none"}\n` +
  `schedule.json: ${K} slots, ${assignments.length} assignments (${sectionTileCount} section-collapse tiles), min dwell=${Number.isFinite(minDur) ? minDur.toFixed(2) + "s" : "full performance"} (under 3s: ${shortCount})`,
);
console.log(
  `score-meta.json: ${compactRoster.length} members, ${form.sections.length} sections, ${form.lyrics.length} syllables, ${sephirothHits.length} Sephiroth hits`,
);
