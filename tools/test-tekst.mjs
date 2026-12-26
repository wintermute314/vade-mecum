// Test van de voorleestekst: node tools/test-tekst.mjs
import assert from 'node:assert/strict';
import { speechParts } from '../js/text.js';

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
console.log('voorleestekst: alles ok');
