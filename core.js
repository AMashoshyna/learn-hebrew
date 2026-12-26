// Scheduling and data rules. No DOM, so it can be tested with node.
export const DAY_GAPS = [1, 3, 7, 16, 35, 90];
export const NEW_PER_DAY = 10;
const SOON = 10 * 60e3;

export const plain = s => s.replace(/[\u0591-\u05C7]/g, '');
export const emptyState = () => ({ items: {}, progress: {}, edits: {}, flags: [], off: [], today: { date: '', added: 0, extra: 0 } });
const dayKey = now => new Date(now).toDateString();
const dayStart = (now, plus) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + plus); return d.getTime(); };
const today = (s, now) => s.today.date === dayKey(now) ? s.today : (s.today = { date: dayKey(now), added: 0, extra: 0 });
export const card = (s, id) => ({ ...s.items[id], ...s.edits[id] });

const isItem = i => i && ['id', 'kind', 'en', 'he'].every(k => typeof i[k] === 'string' && i[k]);

// A lesson file adds or updates items. A backup replaces everything.
export function importFile(s, file) {
  if (file?.format === 'hebrew-backup' && file.state?.items) return { state: { ...emptyState(), ...file.state }, message: 'Backup restored' };
  if (file?.format !== 'hebrew-cards' || !Array.isArray(file.items) || !file.items.every(isItem)) throw new Error('Not a lesson or backup file');
  const added = file.items.filter(i => !s.items[i.id]).length;
  for (const i of file.items) s.items[i.id] = i;
  return { state: s, message: `${added} new, ${file.items.length - added} updated` };
}
export const backup = s => ({ format: 'hebrew-backup', version: 1, state: s });

const active = s => Object.keys(s.items).filter(id => !s.flags.includes(id) && !s.off.includes(s.items[id].lesson));

// Due reviews first, then new cards up to the daily limit, then anything just missed.
export function pick(s, now, last) {
  const ids = active(s), t = today(s, now);
  const seen = ids.filter(id => s.progress[id]).sort((a, b) => s.progress[a].due - s.progress[b].due);
  const due = seen.filter(id => s.progress[id].due <= now);
  const fresh = t.added < NEW_PER_DAY + t.extra ? ids.filter(id => !s.progress[id]) : [];
  // Newest lessons first: that is what the class is doing now.
  fresh.sort((a, b) => (s.items[b].lesson ?? 99) - (s.items[a].lesson ?? 99));
  const soon = seen.filter(id => s.progress[id].due > now && s.progress[id].due <= now + SOON);
  const queue = [...due, ...fresh, ...soon];
  return queue.find(id => id !== last) ?? queue[0] ?? null;
}

export function grade(s, id, ok, now) {
  const t = today(s, now), p = s.progress[id];
  if (!p) t.added++;
  const box = ok ? Math.min((p?.box ?? 0) + 1, DAY_GAPS.length) : 0;
  s.progress[id] = { box, due: ok ? dayStart(now, DAY_GAPS[box - 1]) : now + 60e3 };
}
export const moreNew = (s, now) => { today(s, now).extra += NEW_PER_DAY; };
export const waiting = (s, now) => active(s).filter(id => !s.progress[id]).length;
