// Chapter floor: logic and drawing. One goal at a time, one tile per day worked on.
// Everything stays on this device. No streaks: tiles count the days done, never the days missed.
export const LENGTHS = [7, 30, 90];
export const MAX_LINE = 200;
const KEY = 'dehazer.chapter';

export const PACKS = {
  any: { name: 'Any goal', steps: [
    ['Open or set out what you need.', 'Look at what you need.'],
    ['Work on it for 5 minutes.', 'Work on it for 1 minute.'],
    ['Finish one small piece.', 'Pick one small piece.'],
    ['Write down the next thing to try.', 'Think of one thing to try.'],
    ['Do again the part you liked best.', 'Look at the part you liked best.'],
  ] },
  guitar: { name: 'Guitar: a first tune', steps: [
    ['Pluck the thinnest string 3 times.', 'Pluck it once.'],
    ['On that string, play frets 4, 2, open, 2.', 'Play fret 4 once.'],
    ['Play frets 4 2 0 2 4 4 4. That starts Mary Had a Little Lamb.', 'Play the first 2 notes.'],
    ['Play that line twice, slowly.', 'Play it once, as slowly as you like.'],
    ['Play frets 2 2 2, then 4 7 7.', 'Play frets 2 2 2.'],
    ['Play frets 4 2 0 2 4 4 4 again, then 4 2 2 4 2 0.', 'Play the last 3 notes: 4 2 0.'],
    ['Play the whole tune once. Stops are fine.', 'Play the line you know best.'],
  ] },
};

export const line = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, MAX_LINE) : '');
export function dayKey(t) {
  const d = new Date(t); const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export const emptyData = () => ({ chapter: null, past: [], remind: true });

export function startChapter(data, { goal, why, total, pack }, now) {
  const g = line(goal);
  if (!g) return data;
  const w = line(why);
  const chapter = { id: now, goal: g, total: LENGTHS.includes(total) ? total : 30, pack: Object.hasOwn(PACKS, pack) ? pack : 'any',
    started: dayKey(now), done: [], notes: w ? [{ day: dayKey(now), kind: 'why', text: w }] : [], own: null };
  return { ...data, chapter };
}
export function closeChapter(data) {
  return data.chapter ? { ...data, chapter: null, past: [...data.past, data.chapter] } : data;
}
// A new "why" or "changed" note starts a new branch. A "thought" is a leaf on the current branch.
export function addNote(chapter, kind, text, now) {
  const t = line(text);
  if (!t) return chapter;
  return { ...chapter, notes: [...chapter.notes, { day: dayKey(now), kind: ['why', 'thought', 'changed'].includes(kind) ? kind : 'thought', text: t }] };
}
export function branches(notes) {
  const out = [];
  for (const n of notes) {
    if (n.kind === 'thought' && out.length) out[out.length - 1].leaves.push(n);
    else out.push({ root: n, leaves: [] });
  }
  return out;
}
export const reason = (chapter) => [...chapter.notes].reverse().find((n) => n.kind !== 'thought') ?? null;

export const isDone = (chapter, now) => chapter.done.includes(dayKey(now));
export function setDone(chapter, on, now) {
  const k = dayKey(now); const rest = chapter.done.filter((d) => d !== k);
  return { ...chapter, done: on ? [...rest, k] : rest };
}
// Days since the last tick (or the start). Used only to offer the saved reason, never to count misses.
export function awayDays(chapter, now) {
  const last = [chapter.started, ...chapter.done].sort().at(-1);
  return Math.round((Date.parse(dayKey(now)) - Date.parse(last)) / 86400000);
}
// Today's step: the user's own text for today wins over the pack.
export function todayStep(chapter, now, small) {
  const own = chapter.own && chapter.own.day === dayKey(now) ? chapter.own.text : '';
  if (own) return own;
  const steps = PACKS[chapter.pack].steps;
  const n = chapter.done.filter((d) => d !== dayKey(now)).length;
  return steps[n % steps.length][small ? 1 : 0];
}

export function load(storage) {
  try {
    const d = JSON.parse(storage.getItem(KEY));
    const ok = (c) => c && typeof c.goal === 'string' && Array.isArray(c.done) && Array.isArray(c.notes) && LENGTHS.includes(c.total) && Object.hasOwn(PACKS, c.pack);
    return { chapter: ok(d.chapter) ? d.chapter : null, past: Array.isArray(d.past) ? d.past.filter(ok) : [], remind: d.remind !== false };
  } catch { return emptyData(); }
}
export function save(storage, data) {
  try { storage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; }
}
export function wipe(storage) { try { storage.removeItem(KEY); return true; } catch { return false; } }

// ---- drawing ----
// Squares of side 2, 4, 6, 8, 10 around the same centre. Tiles beyond the goal are already straight.
export const ORDER = [];
for (let r = 1; r <= 5; r++) {
  const lo = 5 - r; const hi = 4 + r;
  for (let i = lo; i <= hi; i++) ORDER.push([i, lo]);
  for (let j = lo + 1; j <= hi; j++) ORDER.push([hi, j]);
  for (let i = hi - 1; i >= lo; i--) ORDER.push([i, hi]);
  for (let j = hi - 1; j > lo; j--) ORDER.push([lo, j]);
}
export const ringOf = (n) => Math.ceil(Math.sqrt(n) / 2);
export function tiles(fixed, total) {
  const ring = ringOf(Math.min(fixed + 1, total));
  const count = (2 * ring) ** 2;
  const list = [];
  for (let k = 0; k < count; k++) list.push({ k, wrong: k >= fixed && k < total && (ring > 1 || k === fixed) });
  return { ring, list };
}
const P = (d, f) => `<path d="${d}" fill="${f}"/>`;
const L = (d, f, w) => `<path d="${d}" fill="none" stroke="${f}" stroke-width="${w}"/>`;
const O = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const [BASE, RED, BLUE, GOLD] = ['#f1e3cc', '#b5532f', '#2f5a6b', '#d9a441'];
const MOTIF = `<rect width="100" height="100" fill="${BASE}"/>${P('M0 0H62A62 62 0 0 1 0 62Z', RED)}${P('M0 0H44A44 44 0 0 1 0 44Z', BLUE)}`
  + `${P('M0 0C48 6 66 32 62 62C32 66 6 48 0 0Z', GOLD)}${O(20, 20, 7, BASE)}${L('M100 58A42 42 0 0 0 58 100', RED, 9)}${L('M100 76A24 24 0 0 0 76 100', BLUE, 7)}`
  + `${O(100, 100, 10, GOLD)}${L('M30 74Q52 52 74 30', BLUE, 3)}${O(74, 30, 5, RED)}${O(30, 74, 5, RED)}`;
const TURN = [[0, 90], [270, 180]];

// Returns SVG markup built only from numbers and constants. No user text goes in.
export function floorSvg(fixed, total, showWrong = true) {
  const { ring, list } = tiles(fixed, total);
  const lo = 5 - ring;
  let out = '<defs><linearGradient id="glaze" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/>'
    + '<stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient></defs>';
  for (const { k, wrong } of [...list].sort((a, b) => (showWrong ? a.wrong - b.wrong : 0))) {
    const [i, j] = ORDER[k];
    let wear = '';
    for (let n = 0; n < 8; n++) wear += `<circle cx="${(k * 97 + n * 53) % 96 + 2}" cy="${(k * 41 + n * 89) % 96 + 2}" r="${1 + (n % 3) * 0.7}" fill="${n % 2 ? '#000' : '#fff'}" opacity=".13"/>`;
    const tilt = wrong && showWrong ? `rotate(${(k % 2 ? 1 : -1) * (11 + (k % 3) * 4)} 50 50) translate(${(k % 3 - 1) * 4} ${k % 2 ? 4 : -4}) translate(50 50) scale(.9) translate(-50 -50)` : '';
    out += `<g transform="translate(${(i - lo) * 101.5 + 4} ${(j - lo) * 101.5 + 4})"><g transform="${tilt}"><g transform="rotate(${TURN[j % 2][i % 2]} 50 50)">${MOTIF}</g>`
      + `${wear}<rect width="99.5" height="99.5" fill="url(#glaze)"/></g></g>`;
  }
  const side = ring * 203 + 6;
  return { svg: out, box: `-24 -24 ${side + 48} ${side + 48}` };
}
