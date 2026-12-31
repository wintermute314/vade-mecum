// Test van de voorleestekst: node tools/test-tekst.mjs
import assert from 'node:assert/strict';
import { speechParts, sentences, splitRoute, readingPlan, unitAt, piecesFrom } from '../js/text.js';

const e = { name: 'Buste van Cosimo I', why: 'Een **hertog**.',
  text: '## Kijk naar\nDe [[blik|strenge blik]].\n\n## Het verhaal\nGemaakt in 1546–1548 voor Cosimo I de\' Medici\n\n## Route\nTik op een naam.\n\n- **1** ★ [[a|A]] · zaal\n- **2** [[b|B]]\n\n## Let op\n- Open tot 18:00\n- Dicht om 12:45' };
assert.deepEqual(speechParts(e, { makers: 'Benvenuto Cellini', when: 'ca. 1546 – 1548' }), [
  'Buste van Cosimo de Eerste, Benvenuto Cellini, rond 1546 tot 1548.',
  'Een hertog.',
  'Kijk naar: De strenge blik.',
  "Gemaakt in 1546 tot 1548 voor Cosimo de Eerste de' Medici.",
  'Let op. Open tot 18 uur. Dicht om 12 uur 45.',
]);
assert.deepEqual(speechParts({ name: 'Leeg' }), ['Leeg.']);
const say = (text) => speechParts({ name: 'N', text })[1];
assert.equal(say('Open 9:00–18:00 uur, laatste toegang om 17:30 uur.'), 'Open 9 uur tot 18 uur, laatste toegang om 17 uur 30.');
assert.equal(say('Zaal V, paus Leo X.'), 'Zaal 5, paus Leo de Tiende.');
assert.equal(say('Bel 055-294883 voor 2027-04-12.'), 'Bel 055-294883 voor 2027-04-12.');
assert.equal(speechParts({ name: 'N', text: 'Van [[cellini]].' }, { nameOf: (id) => ({ cellini: 'Benvenuto Cellini' })[id] })[1], 'Van Benvenuto Cellini.');
// Lang voorlezen: stukken van enkele zinnen, zonder tekst te verliezen.
const lang = Array.from({ length: 60 }, (_, i) => `Zin ${i + 1} gaat over de gevel van ca. 1560 en over St. Jan, met "een citaat."`).join(' ');
const stukken = sentences(lang);
assert.equal(stukken.join(' '), lang);
assert.ok(stukken.length > 10 && stukken.every(s => s.length <= 220 && s.startsWith('Zin ')));
assert.deepEqual(splitRoute('Over het huis.\r\n\r\n## Route\r\n- a\r\n\r\n## Later\r\nMeer.'), { route: '## Route\n- a', body: 'Over het huis.\n\n\n## Later\nMeer.' });
assert.deepEqual(splitRoute(undefined), { route: '', body: '' });
// Geschiedenis van een plek komt voor de tekst over het museum, met één kop.
assert.deepEqual(speechParts({ name: 'San Marco', history: 'Een klooster uit de 13e eeuw.', text: 'Nu een museum.' }), ['San Marco.', 'Geschiedenis. Een klooster uit de 13e eeuw.', 'Nu een museum.']);
assert.equal(speechParts({ name: 'N', history: '## Geschiedenis\n\nOud.' })[1], 'Geschiedenis. Oud.');
// Spoelen met de telefoonstem: elke zin kent haar plaats, en vanaf elke zin komt precies de rest van de tekst.
const plan = readingPlan(['Titel.', lang, 'Slot van het verhaal. Einde.']);
const alles = ['Titel.', lang, 'Slot van het verhaal. Einde.'].join(' ');
assert.equal(plan.total, alles.length + 1);
plan.units.forEach((u, i) => {
  assert.equal(alles.slice(u.at, u.at + u.text.length), u.text);
  assert.equal(unitAt(plan, u.at), i);
  assert.equal(unitAt(plan, u.at + u.text.length), i);
  assert.equal(piecesFrom(plan, i).map(p => p.text).join(' '), alles.slice(u.at));
});
assert.ok(piecesFrom(plan, 0).every(p => p.text.length <= 220 && alles.startsWith(p.text, p.at)));
assert.equal(unitAt(plan, 1e9), plan.units.length - 1);
console.log('voorleestekst: alles ok');
