// Waar hangt een werk in een museum of gebouw? Leest de relatie `hangt-in` en groepeert de werken volgens wat bekend is:
// vleugel, verdieping, afdeling, zaal of iets anders.
const ROUTE_NR = /^\s*(\d{1,3})\s*(★)?\s*(?:·|$)/;
const ROOM_CODE = /^[A-Z]{0,2}\d{1,4}[a-z]?$/;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// → { nr, star, path, text }. `path` loopt van groot naar klein, bv. ['Denon-vleugel', '1e verdieping', 'Zaal 711'].
// Sinds schema 1.3 staat dat in `plek` (en het routenummer in `nr`); oudere bestanden hebben alleen `zaal`, bv. "3 ★ · A11".
export function placeOf(rel, entity) {
  const attrs = rel?.attrs || {};
  const zaal = String(attrs.zaal ?? entity?.attrs?.zaal ?? '').trim();
  const m = ROUTE_NR.exec(zaal);
  const nr = Number(attrs.nr) > 0 ? Number(attrs.nr) : m ? Number(m[1]) : null;
  let path = [attrs.plek ?? []].flat().map(p => String(p ?? '').trim()).filter(Boolean);
  if (!path.length) {
    const room = m ? zaal.slice(m[0].length).trim() : zaal;
    if (room) path = [ROOM_CODE.test(room) ? 'Zaal ' + room : cap(room)];
  }
  return { nr, star: !!m?.[2], path, text: path.join(' · ') || zaal };
}

// Sleutel van een plek, om vanaf een werk naar zijn zaal te springen. Een kortere sleutel is een ruimere plek.
export const placeKey = (path) => path.map(p => p.toLowerCase()).join('|');
export const inPlace = (key, target) => key === target || key.startsWith(target + '|');

const least = (list) => list.reduce((a, w) => Math.min(a, w.place.nr ?? Infinity), Infinity);
const byNr = (a, b) => (a === b ? 0 : a - b);   // Infinity - Infinity is NaN
const byWork = (a, b) => byNr(a.place.nr ?? Infinity, b.place.nr ?? Infinity) || (a.entity.priority || 9) - (b.entity.priority || 9);

function split(works, depth) {
  const here = [], sub = new Map();
  for (const w of works) {
    const name = w.place.path[depth];
    if (!name) { here.push(w); continue; }
    const key = name.toLowerCase();
    if (!sub.has(key)) sub.set(key, { name, works: [] });
    sub.get(key).works.push(w);
  }
  // Eerst volgens de looproute, daarna in de volgorde van het reisbestand (sort is stabiel).
  return { here: here.sort(byWork), subs: [...sub.values()].sort((a, b) => byNr(least(a.works), least(b.works))) };
}
function rooms(works, depth, names) {
  const { here, subs } = split(works, depth);
  return [...(here.length ? [{ name: names.join(' · '), works: here }] : []), ...subs.flatMap(s => rooms(s.works, depth + 1, [...names, s.name]))];
}
// Werken ([{ entity, rel }]) → [{ name, count, rooms: [{ name, works }] }]: het grootste niveau als kop, de rest als tussenkop.
// null als van minder dan de helft bekend is waar het hangt: dan is een gewone lijst duidelijker.
export function groupWorks(list) {
  const works = list.map(w => ({ ...w, place: placeOf(w.rel, w.entity) }));
  const known = works.filter(w => w.place.path.length);
  if (works.length < 2 || known.length * 2 < works.length) return null;
  const { here, subs } = split(works, 0);
  const groups = subs.map(s => ({ name: s.name, count: s.works.length, rooms: rooms(s.works, 1, []) }));
  if (here.length) groups.push({ name: 'Plaats niet bekend', count: here.length, rooms: [{ name: '', works: here }] });
  return groups;
}
