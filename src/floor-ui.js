// Chapter floor screen. Opened from the Tools shelf. All user text goes in with textContent.
import { LENGTHS, PACKS, MAX_LINE, load, save, wipe, emptyData, startChapter, closeChapter, addNote, branches, reason,
  isDone, setDone, awayDays, todayStep, floorSvg, dayKey, line } from './floor.js';
import { nextFive } from './store.js';

export function mountFloor(doc, storage, { store, changed, now = () => Date.now() } = {}) {
  const dlg = doc.getElementById('floor-dialog'); const body = doc.getElementById('floor-body');
  let data = load(storage); let small = false; let ask = ''; let view = 'today'; let confirm = ''; let note = '';

  const el = (tag, text, cls) => { const e = doc.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const btn = (text, fn, cls = 'secondary') => { const b = el('button', text, cls); b.type = 'button'; b.addEventListener('click', async () => { await fn(); await draw(); }); return b; };
  const row = (...kids) => { const d = el('div', '', 'actions'); d.append(...kids); return d; };
  const field = (id, text, value = '') => {
    const wrap = el('div'); const l = el('label', text); l.htmlFor = id; const i = el('input');
    i.type = 'text'; i.id = id; i.maxLength = MAX_LINE; i.autocomplete = 'off'; i.value = value;
    wrap.append(l, i); return { wrap, i };
  };
  // Every change starts from what is stored now, so a second tab cannot undo this one.
  let unsaved = false;
  const fresh = () => { if (!unsaved) { try { storage.getItem('dehazer.chapter'); data = load(storage); } catch { /* storage blocked: keep what we have */ } } return data; };
  const commit = (fn) => { data = fn(fresh()); unsaved = !save(storage, data); note = unsaved ? 'This device did not save the change.' : ''; };
  // A screen only changes the chapter it shows. Another tab may have closed it or started a new one.
  const edit = (c, fn) => commit((d) => (d.chapter && d.chapter.id === c.id ? { ...d, chapter: fn(d.chapter) } : d));
  const nice = (key) => new Date(`${key}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  const form = (fields, label, fn) => {
    const f = el('form'); const go = el('button', label, 'primary'); go.type = 'submit';
    f.append(...fields.map((x) => x.wrap), go);
    f.addEventListener('submit', async (e) => { e.preventDefault(); fn(); await draw(); });
    return f;
  };

  function drawStart() {
    const goal = field('floor-goal', 'My goal for this chapter');
    const why = field('floor-why', 'I want this because (optional)');
    const choices = (name, legend, list, picked) => {
      const fs = el('fieldset'); fs.append(el('legend', legend));
      for (const [value, text] of list) {
        const l = el('label'); const r = el('input'); r.type = 'radio'; r.name = name; r.value = value; r.checked = value === picked;
        l.append(r, ` ${text}`); fs.append(l);
      }
      return { wrap: fs };
    };
    const len = choices('floor-len', 'How long', LENGTHS.map((n) => [String(n), `${n} days`]), '30');
    const pack = choices('floor-pack', 'Daily steps', Object.entries(PACKS).map(([k, p]) => [k, p.name]), 'any');
    body.append(el('p', 'One goal at a time. One tile for each day you work on it.', 'hint'),
      form([goal, why, len, pack], 'Start the chapter', () => {
        const val = (n) => body.querySelector(`input[name="${n}"]:checked`)?.value;
        const answers = { goal: goal.i.value, why: why.i.value, total: Number(val('floor-len')), pack: val('floor-pack') };
        commit((d) => (d.chapter ? d : startChapter(d, answers, now())));
      }));
    if (data.past.length) body.append(btn('My tree', () => { view = 'tree'; }));
  }

  function drawFloor(c) {
    const fixed = Math.min(c.done.length, c.total);
    const art = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const f = floorSvg(fixed, c.total);
    art.setAttribute('viewBox', f.box); art.setAttribute('role', 'img'); art.setAttribute('class', 'floor-art');
    art.setAttribute('aria-label', `Tiled floor. ${fixed} of ${c.total} tiles in place.`);
    art.innerHTML = f.svg; // numbers and constants only
    body.append(el('p', c.goal, 'now-text'), art, el('p', `${fixed} of ${c.total} tiles`, 'hint'));
  }

  function drawReason(c) {
    const r = reason(c);
    const box = el('section', '', 'card floor-why');
    if (ask === 'changed') {
      const next = field('floor-new', 'What is true now');
      box.append(form([next], 'Save', () => { if (line(next.i.value)) { edit(c, (ch) => addNote(ch, 'changed', next.i.value, now())); ask = ''; } }), btn('Cancel', () => { ask = ''; }));
    } else {
      box.append(el('p', `On ${nice(r.day)} you wrote:`, 'hint'), el('p', r.text, 'now-text'),
        row(btn('Still true', () => { ask = ''; }), btn('It changed', () => { ask = 'changed'; })));
    }
    body.append(box);
  }

  async function drawToday(c, mine) {
    drawFloor(c);
    if (ask && reason(c)) drawReason(c);
    const done = isDone(c, now());
    const whole = c.done.length >= c.total;
    if (whole) body.append(el('p', 'The floor is whole. You did it.', 'now-text'));
    if (!whole || done) { // today's tick stays, so a slip can be taken back
      body.append(el('h3', 'Today'));
      const step = todayStep(c, now(), small);
      const drawn = dayKey(now());
      const tick = btn(done ? `Done: ${step}` : step, () => { if (dayKey(now()) !== drawn) return; edit(c, (ch) => setDone(ch, !done, now())); ask = ''; }, done ? 'primary floor-task' : 'secondary floor-task');
      tick.setAttribute('aria-pressed', String(done));
      body.append(tick);
      if (!done) {
        body.append(row(
          btn(small ? 'Full step' : 'Make it smaller', () => { small = !small; if (small && data.remind) ask = 'show'; }, 'secondary small'),
          btn('Rest today', () => { if (data.remind && reason(c)) ask = 'show'; else dlg.close?.(); }, 'secondary small'),
          btn('Change the step', () => { confirm = 'own'; }, 'secondary small')));
        if (confirm === 'own') {
          const own = field('floor-own', 'My step for today', step);
          body.append(form([own], 'Use this step', () => { const t = line(own.i.value); if (t) edit(c, (ch) => ({ ...ch, own: { day: dayKey(now()), text: t } })); confirm = ''; }));
        }
      }
    }
    if (store) {
      const tasks = nextFive(await store.list());
      if (mine !== turn) return;
      if (tasks.length) {
        body.append(el('h3', 'Also on your list'));
        for (const t of tasks) body.append(btn(t.text, async () => { await store.setState(t.id, 'done'); await changed?.(); }, 'secondary floor-task'));
        body.append(el('p', 'Tap a task to mark it done. You find it again under Done.', 'hint'));
      }
    }
    body.append(row(btn('My tree', () => { view = 'tree'; confirm = ''; })));
  }

  function drawTree() {
    const c = data.chapter;
    if (c) {
      const thought = field('floor-thought', 'A thought about anything, if you like');
      body.append(form([thought], 'Add to my tree', () => { edit(c, (ch) => addNote(ch, ch.notes.length ? 'thought' : 'why', thought.i.value, now())); }));
    }
    const all = [...(c ? [data.chapter] : []), ...[...data.past].reverse()];
    for (const ch of all) {
      body.append(el('h3', ch.goal));
      const ul = el('ul', '', 'floor-tree');
      for (const b of branches(ch.notes)) {
        const li = el('li'); li.append(el('span', `${nice(b.root.day)}${b.root.kind === 'changed' ? ', it changed' : ''}`, 'hint'), el('p', b.root.text));
        if (b.leaves.length) {
          const sub = el('ul');
          for (const n of b.leaves) { const s = el('li'); s.append(el('span', nice(n.day), 'hint'), el('p', n.text)); sub.append(s); }
          li.append(sub);
        }
        ul.append(li);
      }
      body.append(ch.notes.length ? ul : el('p', 'No notes yet.', 'hint'));
    }
    const remind = el('label', '', 'row'); const box = el('input'); box.type = 'checkbox'; box.checked = data.remind;
    box.addEventListener('change', () => commit((d) => ({ ...d, remind: box.checked })));
    remind.append(box, ' Show me my reason when I rest or make a step smaller');
    body.append(remind, row(btn('Back', () => { view = 'today'; confirm = ''; })));
    if (c) body.append(row(btn(confirm === 'close' ? 'Yes, close this chapter' : 'Close this chapter', () => {
      if (confirm === 'close') { commit((d) => (d.chapter && d.chapter.id === c.id ? closeChapter(d) : d)); confirm = ''; view = 'today'; } else confirm = 'close';
    }, 'secondary small')));
    body.append(row(btn(confirm === 'wipe' ? 'Yes, erase all chapters and notes' : 'Erase chapter data', () => {
      if (confirm === 'wipe') { if (wipe(storage)) { data = emptyData(); unsaved = false; note = ''; view = 'today'; } else note = 'This device could not erase the data.';
        confirm = ''; } else confirm = 'wipe';
    }, 'secondary small')));
    body.append(el('p', 'Kept on this device only. Export does not include the floor or the tree yet.', 'hint'));
  }

  let turn = 0;
  async function draw() {
    const mine = ++turn;
    const top = dlg.scrollTop;
    const held = body.contains(doc.activeElement) ? { id: doc.activeElement.id, text: doc.activeElement.textContent, task: doc.activeElement.classList.contains('floor-task') } : null;
    body.replaceChildren();
    if (note) body.append(el('p', note, 'hint'));
    if (view === 'tree') drawTree();
    else if (!data.chapter) drawStart();
    else await drawToday(data.chapter, mine);
    if (mine !== turn) return;
    dlg.scrollTop = top;
    if (held) { // keyboard users stay where they were
      const all = [...body.querySelectorAll('button, input')];
      const same = (held.id && all.find((x) => x.id === held.id)) || all.find((x) => x.textContent && x.textContent === held.text)
        || (held.task && body.querySelector('.floor-task')) || all[0];
      same?.focus();
    }
  }

  const finish = () => { doc.getElementById('open-tools').focus(); };
  doc.getElementById('floor-close').addEventListener('click', () => { if (dlg.close) dlg.close(); else { dlg.removeAttribute('open'); finish(); } });
  dlg.addEventListener('close', finish);

  return {
    async open() {
      fresh(); small = false; confirm = ''; view = 'today';
      ask = data.remind && data.chapter && reason(data.chapter) && awayDays(data.chapter, now()) >= 3 ? 'show' : '';
      await draw();
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      dlg.scrollTop = 0;
    },
  };
}
