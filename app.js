import * as c from './core.js';

const KEY = 'hebrew-cards-v1';
const $ = id => document.getElementById(id);
const main = $('main');
let state = c.emptyState();
try { const saved = localStorage.getItem(KEY); if (saved) state = { ...state, ...JSON.parse(saved) }; }
catch { alert('Saved progress could not be read. Import your latest backup.'); }
let id = null, open = false, nikud = false, sound = localStorage.getItem(KEY + '-sound') === 'on';

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { alert('Could not save progress: phone storage is full or blocked.'); } };

function el(tag, cls, text, onclick) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  if (onclick) e.onclick = ev => { ev.stopPropagation(); onclick(); };
  return e;
}
const add = (p, ...kids) => (p.append(...kids.filter(Boolean)), p);

const hebrewVoice = () => window.speechSynthesis?.getVoices().find(v => /^(he|iw)/i.test(v.lang));
function say(text) {
  if (!window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text.replace(/\.\.\./g, ''));
  u.lang = 'he-IL';
  const v = hebrewVoice(); if (v) u.voice = v;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}

function next(last) { id = c.pick(state, Date.now(), last); open = nikud = false; save(); render(); }
function reveal() { open = true; render(); if (sound) say(c.card(state, id).he); }
function answer(ok) { c.grade(state, id, ok, Date.now()); next(id); }

function render() {
  main.replaceChildren();
  const now = Date.now(), total = Object.keys(state.items).length;
  $('snd').textContent = sound ? '🔊' : '🔇';
  $('snd').setAttribute('aria-label', sound ? 'Sound on' : 'Sound off');
  $('edit').disabled = $('flag').disabled = !id;
  $('count').textContent = total ? `${Object.keys(state.progress).length} of ${total} started` : '';
  if (!total) return void add(main, add(el('div', 'card'), el('div', 'en', 'No cards yet'), el('div', 'small', 'Import your lesson file to start.'), el('button', '', 'Open menu', showMenu)));
  if (!id) {
    const left = c.waiting(state, now);
    return void add(main, add(el('div', 'card'), el('div', 'en', 'Done for now'), el('div', 'small', 'Cards come back when they are due.'),
      left ? el('button', '', `Learn more new cards (${left} waiting)`, () => { c.moreNew(state, Date.now()); next(); }) : null));
  }
  const item = c.card(state, id);
  const box = add(el('div', 'card'), el('div', 'kind', `${item.kind} · lesson ${item.lesson ?? 'added'}`), el('div', 'en', item.en));
  if (open) {
    add(box,
      add(el('div', 'he', nikud ? item.he : c.plain(item.he), () => { nikud = !nikud; render(); })),
      item.note ? el('div', 'small', nikud ? item.note : c.plain(item.note)) : null,
      el('button', '', '▶ Play', () => say(item.he)),
      el('div', 'small', 'Tap the Hebrew for vowels'));
    add(main, box, add(el('div', 'row'), el('button', 'no', 'Again', () => answer(false)), el('button', 'ok', 'Got it', () => answer(true))));
  } else {
    add(box, el('div', 'small', 'Say it, then tap'));
    box.onclick = reveal;
    add(main, box, add(el('div', 'row'), el('button', '', 'Show', reveal)));
  }
}

// Menu
function showMenu(message = '') {
  $('msg').textContent = message;
  const lessons = [...new Set(Object.values(state.items).map(i => i.lesson))].sort((a, b) => (a ?? 99) - (b ?? 99));
  $('lessons').replaceChildren(...lessons.map(n => {
    const box = el('input'); box.type = 'checkbox'; box.checked = !state.off.includes(n);
    box.onchange = () => { state.off = box.checked ? state.off.filter(x => x !== n) : [...state.off, n]; next(); };
    return add(el('label'), box, document.createTextNode(n == null ? 'Words you added' : `Lesson ${n}`));
  }));
  $('flagged').replaceChildren(...(state.flags.length ? state.flags.filter(f => state.items[f]).map(f => {
    const item = c.card(state, f);
    return add(el('div'), el('div', '', `${item.en} · ${item.he}`),
      el('button', '', 'Edit', () => edit(f)),
      el('button', '', 'Unflag', () => { state.flags = state.flags.filter(x => x !== f); next(); showMenu(); }));
  }) : [el('p', 'small', 'None')]));
  $('voice').textContent = hebrewVoice() ? `Hebrew voice: ${hebrewVoice().name}` : 'No Hebrew voice found. Add Hebrew in Android text-to-speech settings to hear audio.';
  if (!$('menu').open) $('menu').showModal();
}

function edit(target) {
  const item = target ? c.card(state, target) : { en: '', he: '', note: '' };
  $('editTitle').textContent = target ? 'Edit card' : 'Add a word';
  $('fEn').value = item.en; $('fHe').value = item.he; $('fNote').value = item.note ?? '';
  $('editor').returnValue = '';
  $('editor').onclose = () => {
    const change = { en: $('fEn').value.trim(), he: $('fHe').value.trim(), note: $('fNote').value.trim() };
    if ($('editor').returnValue !== 'save' || !change.en || !change.he) return;
    if (target) state.edits[target] = change;
    else { const key = `own:${Date.now()}`; state.items[key] = { id: key, lesson: null, kind: 'Word', ...change }; }
    save();
    if (!id) next(); else render();
    if ($('menu').open) showMenu(target ? 'Saved' : 'Word added');
  };
  $('editor').showModal();
}

$('menuBtn').onclick = () => showMenu();
$('close').onclick = () => $('menu').close();
$('snd').onclick = () => { sound = !sound; localStorage.setItem(KEY + '-sound', sound ? 'on' : 'off'); render(); };
$('edit').onclick = () => edit(id);
$('flag').onclick = () => { state.flags.push(id); next(id); };
$('add').onclick = () => edit(null);
$('export').onclick = () => {
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(c.backup(state))], { type: 'application/json' }));
  a.download = `hebrew-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  showMenu('Backup saved to your downloads');
};
$('file').onchange = async () => {
  const f = $('file').files[0];
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.format === 'hebrew-backup' && Object.keys(state.progress).length && !confirm('Replace your current progress with this backup?')) return;
    const r = c.importFile(state, data);
    state = r.state; next(); showMenu(r.message);
  } catch { showMenu('That file is not a lesson or backup file.'); }
  finally { $('file').value = ''; }
};
// The app may stay open overnight: look for due cards when you come back to it.
document.addEventListener('visibilitychange', () => { if (!document.hidden && !id) next(); });
window.speechSynthesis?.getVoices();
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js');
next();
