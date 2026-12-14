// The guest appearance: CHIMERA (chimera.audio, MIT, Jameson Hodge) sings the four choir lines in Latin,
// on top of the fart choir. CHIMERA has no Latin front end, so this writes each note's syllable as IPA
// (ecclesiastical Latin, sung) and renders it with `chimera render notes … --artic`, which also writes the
// articulators at 100 Hz for the stage's guest plates.
//
//   bun orchestra/tools/chimera.ts --cli <path to chimera binary> [--only sop,alto]   (through agent-run)
//
// Output: $SCRATCH/chimera/<id>.wav (mono, 44.1 kHz float) and orchestra/web/media/chimera-<id>.json
// (articulator tracks, quantised for the page). render.ts --stage mix adds the guests to the mix.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MEDIA, song } from "./song-paths.ts";
import { ROOT, SCRATCH, W, form, wavInfo, readWavMono, writeWav } from "./audio-lib.ts";
import { FLUSH_GUESTS, flushMelodies } from "./chimera-flush.ts";
import { ROCK_GUESTS, rockMelodies } from "./chimera-rock.ts";
import { YODEL_GUESTS, yodelMelodies } from "./chimera-yodel.ts";
import { FLAME_GUESTS, flameMelodies } from "./chimera-flames.ts";
import { speechActs, type SpeechPhrase } from "./chimera-speech.ts";

// The English songs' front ends: their guests and timed melodies from the aligned form.
const ENGLISH: Record<string, { guests: readonly { id: string; body: string; name: string }[]; melodies: typeof flushMelodies }> = {
  "cant-flush-this": { guests: FLUSH_GUESTS, melodies: flushMelodies },
  thunderstruck: { guests: ROCK_GUESTS, melodies: rockMelodies },
  "yodelay-ram-ee-oo": { guests: YODEL_GUESTS, melodies: yodelMelodies },
  "through-the-fire-and-flames": { guests: FLAME_GUESTS, melodies: flameMelodies },
};

export const GUESTS = [
  { id: "sop", body: "female", name: "CHIMERA · Soprano" },
  { id: "alto", body: "female", name: "CHIMERA · Alto" },
  { id: "ten", body: "male", name: "CHIMERA · Tenor" },
  { id: "bass_ch", body: "male", name: "CHIMERA · Bass" },
] as const;

type Seg = { ipa: string };
type Syl = { text: string; onset: Seg[]; nucleus: Seg; coda: Seg[]; wordEnd?: boolean; phraseEnd?: boolean };
const S = (s: string) => (s ? s.split(" ").map((ipa) => ({ ipa })) : []);
// Every syllable the choir parts sing, as onset | nucleus | coda. "ri-us" sits on one note: it is split in two.
const LATIN: Record<string, [string, string, string][]> = {
  "a": [["", "a", ""]], "as": [["", "a", "s"]], "ci": [["tʃ", "i", ""]], "es": [["", "ɛ", "s"]], "et": [["", "ɛ", "t"]],
  "fa": [["f", "a", ""]], "ge": [["dʒ", "ɛ", ""]], "glo": [["g l", "ɔ", ""]], "he": [["h", "ɛ", ""]], "i": [["", "i", ""]],
  "im": [["", "i", "m"]], "in": [["", "i", "n"]], "ma": [["m", "a", ""]], "me": [["m", "ɛ", ""]], "men": [["m", "ɛ", "n"]],
  "mo": [["m", "ɔ", ""]], "ne": [["n", "ɛ", ""]], "ni": [["n", "i", ""]], "nis": [["n", "i", "s"]], "o": [["", "ɔ", ""]],
  "phi": [["f", "i", ""]], "ra": [["ɾ", "a", ""]], "ri": [["ɾ", "i", ""]], "ri-us": [["ɾ", "i", ""], ["", "u", "s"]],
  "ro": [["ɾ", "ɔ", ""]], "roth": [["ɾ", "ɔ", "t"]], "sa": [["z", "a", ""]], "se": [["s", "ɛ", ""]], "sors": [["s", "ɔ", "ɾ s"]],
  "te": [["t", "ɛ", ""]], "ti": [["t", "i", ""]], "tuans": [["t w", "a", "n s"]], "ve": [["v", "ɛ", ""]],
};
const key = (syl: string) => syl.toLowerCase().replace(/-$/, "");

const BPM = 120, BEAT = 60 / BPM, LEGATO_GAP = 0.16; // gaps shorter than this are sung through (a rest would end the phrase)
export function melody(id: string) {
  const all = JSON.parse(readFileSync(join(ROOT, "parts", id + ".json"), "utf8")).notes as { t: number; dur: number; midi: number; vel?: number; syl?: string }[];
  const notes = all.filter((n) => n.syl && n.midi != null).sort((a, b) => a.t - b.t); // divisi: the line that carries the words
  const raw: [number, number][] = [], syllables: Syl[] = [], vel: [number, number, number][] = [], syls: string[] = [];
  let t = 0;
  notes.forEach((n, i) => {
    const next = notes[i + 1], gap = next ? next.t - (n.t + n.dur) : 9;
    if (n.t - t > 1e-6) raw.push([0, (n.t - t) / BEAT]);
    const end = gap < LEGATO_GAP ? next.t : n.t + n.dur, parts = LATIN[key(n.syl!)];
    if (!parts) throw new Error(`${id}: no IPA for syllable "${n.syl}" at ${n.t}`);
    const wordEnd = !n.syl!.endsWith("-"), phraseEnd = gap >= LEGATO_GAP;
    parts.forEach(([o, nu, c], k) => {
      const d = (end - n.t) / parts.length;
      raw.push([n.midi, d / BEAT]);
      const last = k === parts.length - 1;
      syllables.push({ text: parts.length > 1 ? n.syl!.split("-")[k] : n.syl!, onset: S(o), nucleus: { ipa: nu }, coda: S(c), wordEnd: last && wordEnd, phraseEnd: last && phraseEnd });
    });
    vel.push([n.t, end, n.vel ?? 0.8]); syls.push(n.syl!.replace(/-$/, ""));
    t = end;
  });
  return { json: { bpm: BPM, t0: 0, vibrato: 30, notes: raw, syllables }, vel, syls, first: notes[0]?.t ?? 0 };
}

if (import.meta.main) {
  if (!song.guests.length) throw new Error("This song has no CHIMERA parts");
  const args = process.argv.slice(2), arg = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const cli = arg("--cli"); if (!cli) { console.error("--cli <chimera binary> is required"); process.exit(2); }
  const only = arg("--only")?.split(","), out = join(SCRATCH, "chimera"), media = MEDIA;
  const cwd = process.env.CHIMERA_REPO ?? process.cwd();
  const front = song.layout ? ENGLISH[song.layout] : undefined;
  const english = front ? front.melodies(cli, cwd, W, form.lyrics) : null;
  const cast = front ? front.guests : GUESTS;
  mkdirSync(out, { recursive: true });
  mkdirSync(media, { recursive: true });
  const renderGuest = async (g: typeof cast[number]) => {
    const track = english?.[cast.findIndex(({ id }) => id === g.id)];
    const m = track ?? melody(g.id), path = join(out, g.id);
    writeFileSync(path + ".melody.json", JSON.stringify(m.json));
    writeFileSync(path + ".vel.json", JSON.stringify(m.vel));
    const t = performance.now();
    if (english || args.includes("--force") || !existsSync(join(out, g.id + ".wav")) || !existsSync(join(out, g.id + ".artic.json"))) {
      const render = async (path: string) => {
        const p = Bun.spawn({ cwd, cmd: [cli, "render", "notes", path + ".melody.json", path, g.body, "--artic", path + ".artic.json", "--float"], stdout: "pipe", stderr: "pipe" });
        const [so, se, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
        if (code !== 0) throw new Error(g.id + " FAILED " + (se || so));
        console.log(so.trim());
      };
      if (song.splitSpeech && track?.json.speech) {
        await renderActs(path, track.json.speech, track.json, render);
      } else await render(path);
    }
    // Retain the timed speech render's 100 Hz articulators for fast consonants.
    // Quantise each key to 0..255 over its own range.
    const a = JSON.parse(readFileSync(join(out, g.id + ".artic.json"), "utf8")), step = english ? 1 : Math.round(a.rate / 25);
    const keys: string[] = a.keys, frames: number[][] = a.frames.filter((_: any, i: number) => i % step === 0);
    const lo = keys.map((_, k) => Math.min(...frames.map((f) => f[k]))), hi = keys.map((_, k) => Math.max(...frames.map((f) => f[k])));
    const q = frames.map((f) => f.map((x, k) => (hi[k] > lo[k] ? Math.round(255 * (x - lo[k]) / (hi[k] - lo[k])) : 0)));
    // loudness per frame (RMS × the part's velocity, as the mix applies it), 0..255 of the loudest frame
    const wav = join(out, g.id + ".wav"), I = wavInfo(wav), x = readWavMono(wav, 0, I.frames / I.sr), hop = I.sr / (a.rate / step);
    const velAt = (tt: number) => { let v = 0; for (const [s0, s1, vv] of m.vel) { if (s0 > tt) break; if (tt <= s1 + 0.3) v = vv; } return v; };
    const rms = q.map((_, f) => { let e = 0; const i0 = Math.round(f * hop), i1 = Math.min(x.length, Math.round((f + 1) * hop)); for (let i = i0; i < i1; i++) e += x[i] * x[i]; return Math.sqrt(e / Math.max(1, i1 - i0)) * (velAt(f / (a.rate / step)) > 0 ? velAt(f / (a.rate / step)) : 1); });
    const mx = Math.max(...rms) || 1, level = rms.map((r) => Math.min(255, Math.round(255 * Math.sqrt(r / mx))));
    writeFileSync(join(media, `chimera-${g.id}.json`), JSON.stringify({ id: g.id, name: g.name, body: g.body, fps: a.rate / step, keys, lo, hi, frames: q, level, syl: m.vel.map(([s0, s1], j) => [s0, s1, m.syls[j]]) }));
    console.log(`${g.id} (${g.body}): done in ${((performance.now() - t) / 1000).toFixed(0)} s; ${q.length} artic frames`);
  };
  const selected = cast.filter((g) => !only || only.includes(g.id));
  if (english) {
    for (const guest of selected) await renderGuest(guest);
  } else {
    await Promise.all(selected.map(renderGuest));
  }
}

type Articulators = { rate: number; frames: number[][] };
async function renderActs(path: string, phrases: SpeechPhrase[], score: object, render: (file: string) => Promise<void>) {
  const { acts, end } = speechActs(phrases);
  let voice: Float32Array | undefined, sr = 0, written = 0;
  let artic: Articulators | undefined;
  for (const [i, { start, speech }] of acts.entries()) {
    const file = path + "-act" + i;
    writeFileSync(file + ".melody.json", JSON.stringify({ ...score, speech }));
    await render(file);
    const wav = file + ".wav", info = wavInfo(wav);
    sr ||= info.sr;
    voice ??= new Float32Array(Math.ceil((end + 1) * sr));
    if (info.sr !== sr || written > start * sr) throw new Error("Misaligned CHIMERA audio");
    voice.set(readWavMono(wav, 0, info.frames / sr), start * sr);
    written = start * sr + info.frames;
    const a: Articulators = JSON.parse(readFileSync(file + ".artic.json", "utf8"));
    artic ??= { ...a, frames: [] };
    if (artic.rate !== a.rate || artic.frames.length > start * a.rate) throw new Error("Misaligned CHIMERA articulators");
    while (artic.frames.length < start * a.rate) artic.frames.push(a.frames[0]);
    for (const frame of a.frames) artic.frames.push(frame);
  }
  if (!voice || !artic) throw new Error("Empty CHIMERA score");
  writeWav(path + ".wav", [voice], sr);
  writeFileSync(path + ".artic.json", JSON.stringify(artic));
}
