// Lichte opmaak → HTML. Expliciete [[id]]-links, automatische naamlinks, **vet**, *cursief*, lijsten, koppen.
// Alle uitleg van een fiche samen: eerst de geschiedenis van de plek (`history`, sinds schema 1.3), dan `text`.
export const fullText = (e) => [e.history, e.text].filter(Boolean).join('\n\n');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function renderText(text, graph, selfId) {
  if (!text) return '';
  const blocks = String(text).replace(/\r/g, '').split(/\n\s*\n/);
  return blocks.map(b => {
    const lines = b.split('\n');
    if (/^##\s/.test(lines[0]) && lines.length === 1) return `<h3>${inline(lines[0].replace(/^##\s+/, ''), graph, selfId)}</h3>`;
    if (lines.every(l => /^\s*[-•]\s/.test(l))) {
      const linked = new Set();
      return '<ul>' + lines.map(l => `<li>${inline(l.replace(/^\s*[-•]\s+/, ''), graph, selfId, linked)}</li>`).join('') + '</ul>';
    }
    let head = '';
    if (/^##\s/.test(lines[0])) { head = `<h3>${inline(lines.shift().replace(/^##\s+/, ''), graph, selfId)}</h3>`; }
    return head + `<p>${inline(lines.join('\n'), graph, selfId).replace(/\n/g, '<br>')}</p>`;
  }).join('');
}

export function inline(str, graph, selfId, linked = new Set()) {
  const tokens = [];
  const tok = (html) => `\u0001${tokens.push(html) - 1}\u0002`;
  let s = String(str);
  // expliciete links
  s = s.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, id, label) => {
    id = id.trim();
    const e = graph && graph.get(id);
    if (!e) return tok(esc(label || id));
    linked.add(id);
    return tok(`<a class="ref" href="#/e/${encodeURIComponent(id)}">${esc(label || e.name)}</a>`);
  });
  // urls
  s = s.replace(/https?:\/\/[^\s)<>\]]+/g, (u) => tok(`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40))}</a>`));
  // automatische naamlinks op de ruwe tekst (vóór escapen)
  if (graph && graph.nameRe) {
    s = s.replace(graph.nameRe, (m) => {
      const id = graph.nameToId.get(m);
      if (!id || id === selfId || linked.has(id)) return m;
      linked.add(id);
      return tok(`<a class="ref" href="#/e/${encodeURIComponent(id)}">${esc(m)}</a>`);
    });
  }
  s = esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  return s.replace(/\u0001(\d+)\u0002/g, (_, i) => tokens[+i]);
}

// Voorlezen: opmaak → gewone zinnen, per alinea. Dezelfde tekst dient om audio voor het reisbestand te maken.
// Een looproute ("## Route") is een lijst om op te tikken en wordt niet voorgelezen; "Het verhaal" en "Meer weten"
// lopen gewoon door na de vorige alinea.
const ROMAN = { I: 'Eerste', II: 'Tweede', III: 'Derde', IV: 'Vierde', V: 'Vijfde', VI: 'Zesde', VII: 'Zevende', VIII: 'Achtste', IX: 'Negende', X: 'Tiende',
  XI: 'Elfde', XII: 'Twaalfde', XIII: 'Dertiende', XIV: 'Veertiende', XV: 'Vijftiende', XVI: 'Zestiende', XXIII: 'Drieëntwintigste' };
const ROMAN_NR = { ...Object.fromEntries(Object.keys(ROMAN).map((r, i) => [r, i + 1])), XXIII: 23 };
// Achter deze woorden is een Romeins cijfer een nummer ("Zaal V" = zaal 5), geen vorstennaam.
const NUMBERED = /^(?:Zaal|Zalen|Sala|Kamer|Deel|Hoofdstuk|Boek|Akte|Scène|Fase|Type)$/;
const spoken = (s) => s
  .replace(/(\p{Lu}\p{Ll}+) ([IVX]+)(?![\p{L}\d])/gu, (m, n, r) => (!ROMAN[r] ? m : NUMBERED.test(n) ? `${n} ${ROMAN_NR[r]}` : `${n} de ${ROMAN[r]}`))
  .replace(/(\d{1,2}:\d{2})\s*[–-]\s*(?=\d{1,2}:\d{2})/g, '$1 tot ')
  .replace(/\b(\d{1,2}):(\d{2})\b(?:\s*uur\b)?/g, (_, h, m) => (m === '00' ? `${+h} uur` : `${+h} uur ${+m}`))
  // Alleen losse getallen (jaartallen, zalen): geen datums (2027-04-12) of telefoonnummers.
  .replace(/(?<![\d-])(\d{1,4})\s*[–-]\s*(?=\d{1,4}(?![\d-]))/g, '$1 tot ')
  .replace(/\bSS\. /g, 'Santissima ').replace(/\bca\. (?=\d)/g, 'rond ').replace(/\bEUR\b/g, 'euro').replace(/\bbv\. /g, 'bijvoorbeeld ');
const ROUTE = /^## Route\n[\s\S]*?(?=\n## |(?![\s\S]))/m;
// Splitst de looproute van de eigenlijke uitleg.
export function splitRoute(text) {
  const t = String(text || '').replace(/\r/g, '');
  return { route: (ROUTE.exec(t) || [''])[0].trim(), body: t.replace(ROUTE, '').trim() };
}
// Knipt een alinea na een zinseinde in stukken van hooguit `max` tekens (een langere zin blijft heel). Sommige stemmen
// breken een lang stuk tekst halverwege af, en Android weigert stukken van meer dan 4000 tekens.
export function sentences(part, max = 220) {
  const out = [];
  for (const s of part.split(/(?<=\p{L}{3}[.?!…]["”’)]?|\d[.?!…]|[?!…:])\s+(?=["“‘(]?[\p{Lu}\d])/u)) {
    const last = out.length - 1;
    if (last >= 0 && out[last].length + s.length < max) out[last] += ' ' + s; else out.push(s);
  }
  return out;
}
// Plan om vanaf een willekeurige zin voor te lezen (de stem van de telefoon kan zelf niet spoelen).
// Elke zin kent haar plaats `at` in tekens, geteld over de hele tekst; `part` is de alinea.
export function readingPlan(parts) {
  const units = [];
  let total = 0;
  parts.forEach((p, part) => { for (const text of sentences(p, 1)) { units.push({ part, text, at: total }); total += text.length + 1; } });
  return { units, total };
}
// Volgnummer van de zin waarin teken `pos` valt.
export const unitAt = (plan, pos) => Math.max(0, plan.units.findLastIndex(u => u.at <= pos));
// De stukken om vanaf zin `from` uit te spreken: zinnen van dezelfde alinea samen, tot hooguit `max` tekens.
export function piecesFrom(plan, from, max = 220) {
  const out = [];
  for (const u of plan.units.slice(from)) {
    const last = out[out.length - 1];
    if (last && last.part === u.part && last.text.length + u.text.length < max) last.text += ' ' + u.text; else out.push({ ...u });
  }
  return out;
}
export function speechParts(entity, { makers = '', when = '', nameOf = () => null } = {}) {
  const clean = (s) => spoken(String(s)
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, (_, id) => nameOf(id.trim()) || id)
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^##\s+(?:Het verhaal|Meer weten)\s*$/gm, '')
    .replace(/^##\s+Kijk naar\s*$/gm, 'Kijk naar:')
    .replace(/^##\s+(.*)$/gm, (_, h) => (/[.?!:]$/.test(h.trim()) ? h.trim() : h.trim() + '.'))
    .replace(/^\s*[-•]\s+(.*)$/gm, (_, l) => (/[.?!:…]$/.test(l.trim()) ? l : l.trim() + '.'))
    .replace(/\*+/g, '').replace(/★/g, '').replace(/\s·\s/g, ', ')
    .replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim());
  const dot = (s) => (s && !/[.?!:…]["”]?$/.test(s) ? s + '.' : s);
  const text = splitRoute(fullText({ history: entity.history && '## Geschiedenis\n' + entity.history.replace(/^\s*## Geschiedenis\s*\n/, ''), text: entity.text })).body;
  return [
    dot(clean([entity.name, makers, when.replace(/^ca\.\s*/, 'rond ')].filter(Boolean).join(', '))),
    dot(clean(entity.why || entity.summary || '')),
    ...text.split(/\n\s*\n/).map(b => dot(clean(b))),
  ].filter(Boolean);
}
