// Test van de museumindeling: node tools/test-indeling.mjs
import assert from 'node:assert/strict';
import { placeOf, groupWorks, placeKey, inPlace } from '../js/indeling.js';

const place = (attrs, entity) => { const { nr, star, path, text } = placeOf({ attrs }, entity); return [nr, star, path, text]; };
// Oudere bestanden: alleen `zaal`.
assert.deepEqual(place({ zaal: '3 ★ · A11' }), [3, true, ['Zaal A11'], 'Zaal A11']);
assert.deepEqual(place({ zaal: '12 · kapel rechts' }), [12, false, ['Kapel rechts'], 'Kapel rechts']);
assert.deepEqual(place({ zaal: 'Sala dei Nove' }), [null, false, ['Sala dei Nove'], 'Sala dei Nove']);
assert.deepEqual(place({ zaal: '3 ★' }), [3, true, [], '3 ★']);
assert.deepEqual(place({}, { attrs: { zaal: 'A4' } }), [null, false, ['Zaal A4'], 'Zaal A4']);
assert.deepEqual(placeOf(undefined).path, []);
// Sinds 1.3: `plek` gaat voor, `nr` is het routenummer.
assert.deepEqual(place({ plek: ['Denon', 'Zaal 711'], nr: 2, zaal: '9 · X' }), [2, false, ['Denon', 'Zaal 711'], 'Denon · Zaal 711']);
assert.deepEqual(place({ plek: 'Tuin' }), [null, false, ['Tuin'], 'Tuin']);

const w = (id, attrs, priority) => ({ entity: { id, priority }, rel: { attrs } });
const shape = (list) => groupWorks(list)?.map(g => [g.name, g.count, g.rooms.map(r => [r.name, r.works.map(x => x.entity.id).join()])]);
// Verschillende diepte door elkaar; volgorde van het bestand, binnen een zaal op prioriteit.
assert.deepEqual(shape([
  w('a', { plek: ['Denon', '1e verdieping', 'Zaal 711'] }, 2), w('b', { plek: ['Sully'] }), w('c', { plek: ['denon'] }),
  w('d', { plek: ['Denon', '1e verdieping', 'Zaal 711'] }, 1), w('e', { plek: ['Denon', '1e verdieping'] }), w('f', {}),
]), [
  ['Denon', 4, [['', 'c'], ['1e verdieping', 'e'], ['1e verdieping · Zaal 711', 'd,a']]],
  ['Sully', 1, [['', 'b']]],
  ['Plaats niet bekend', 1, [['', 'f']]],
]);
// Routenummers bepalen de volgorde van zalen en werken.
assert.deepEqual(shape([w('a', { zaal: '4 · A12' }), w('b', { zaal: '9 · A11' }), w('c', { zaal: '2 ★ · A11' }), w('d', { zaal: 'B1' })]),
  [['Zaal A11', 2, [['', 'c,b']]], ['Zaal A12', 1, [['', 'a']]], ['Zaal B1', 1, [['', 'd']]]]);
// Te weinig bekend: geen groepen.
assert.equal(groupWorks([w('a', { zaal: 'A1' }), w('b', {}), w('c', {})]), null);
assert.equal(groupWorks([w('a', { zaal: 'A1' })]), null);
// Springen naar een zaal: hoofdletters tellen niet, een ruimere plek vindt haar zalen, "Zaal 1" vindt "Zaal 11" niet.
assert.equal(placeKey(['Denon', 'Zaal 1']), 'denon|zaal 1');
assert.ok(inPlace('denon|zaal 1', 'denon') && inPlace('denon', 'denon') && !inPlace('zaal 11', 'zaal 1'));
console.log('museumindeling: alles ok');
