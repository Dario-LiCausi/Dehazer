import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyData, startChapter, closeChapter, addNote, branches, reason, setDone, isDone, awayDays, todayStep, load, save, wipe, tiles, floorSvg, ORDER, PACKS } from '../src/floor.js';

const day = (n) => new Date(2027, 0, n, 12).getTime();
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const chapter = (extra = {}) => startChapter(emptyData(), { goal: 'Play a tune', why: 'I like it', total: 7, pack: 'guitar', ...extra }, day(1)).chapter;

test('a chapter needs a goal; bad length and pack fall back', () => {
  assert.equal(startChapter(emptyData(), { goal: '  ' }, day(1)).chapter, null);
  const c = chapter({ total: 5000, pack: 'toString' });
  assert.equal(c.total, 30); assert.equal(c.pack, 'any');
});

test('ticking twice in one day places one tile; unticking removes it', () => {
  let c = setDone(setDone(chapter(), true, day(1)), true, day(1));
  assert.equal(c.done.length, 1); assert.ok(isDone(c, day(1)));
  c = setDone(c, false, day(1));
  assert.equal(c.done.length, 0);
});

test('missed days lose nothing and the next step follows the days done', () => {
  const c = setDone(chapter(), true, day(1));
  assert.equal(todayStep(c, day(20)), PACKS.guitar.steps[1][0]);
  assert.equal(todayStep(c, day(20), true), PACKS.guitar.steps[1][1]);
  assert.equal(awayDays(c, day(20)), 19);
});

test('own step is used only on the day it was written', () => {
  const c = { ...chapter(), own: { day: '2027-01-01', text: 'Tune the guitar' } };
  assert.equal(todayStep(c, day(1)), 'Tune the guitar');
  assert.notEqual(todayStep(c, day(2)), 'Tune the guitar');
});

test('notes form branches; a change starts a new one and becomes the reason', () => {
  let c = addNote(chapter(), 'thought', 'The low notes sound good', day(2));
  c = addNote(c, 'changed', 'Now I want to write my own', day(5));
  const b = branches(c.notes);
  assert.equal(b.length, 2); assert.equal(b[0].leaves.length, 1);
  assert.equal(reason(c).text, 'Now I want to write my own');
  assert.equal(addNote(c, 'thought', '   ', day(6)), c);
});

test('closing keeps the chapter in the past; save, load and erase work', () => {
  const store = mem();
  const data = closeChapter({ ...emptyData(), chapter: chapter() });
  assert.equal(data.chapter, null); assert.equal(data.past.length, 1);
  save(store, data); assert.equal(load(store).past.length, 1);
  wipe(store); assert.deepEqual(load(store), emptyData());
  store.setItem('dehazer.chapter', '{bad'); assert.deepEqual(load(store), emptyData());
});

test('floor: 4 tiles with one crooked, then a ring of crooked tiles, extras straight', () => {
  assert.deepEqual(tiles(0, 7).list.map((t) => t.wrong), [true, false, false, false]);
  const t = tiles(4, 7).list;
  assert.equal(t.length, 16); assert.equal(t.filter((x) => x.wrong).length, 3);
  assert.equal(tiles(7, 7).list.filter((x) => x.wrong).length, 0);
  assert.equal(ORDER.length, 100);
  assert.equal(new Set(ORDER.map(String)).size, 100);
  assert.ok(tiles(89, 90).list.length <= ORDER.length);
});

test('floor drawing holds no outside address', () => {
  assert.doesNotMatch(floorSvg(3, 30).svg, /https?:|<script|<image/);
});

test('a failed erase says so', () => {
  assert.equal(wipe({ removeItem() { throw new Error('blocked'); } }), false);
});
