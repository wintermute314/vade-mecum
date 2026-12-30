// Test: node tools/test-veilig.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { webUrl, openableMime, isSecretKey } from '../js/veilig.js';

assert.equal(webUrl('https://uffizi.it'), 'https://uffizi.it');
for (const u of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'www.uffizi.it', '', null, undefined]) assert.equal(webUrl(u), null);
assert.equal(openableMime('application/pdf'), 'application/pdf');
assert.equal(openableMime('Text/Plain; charset=utf-8'), 'text/plain');
for (const m of ['text/html', 'TEXT/HTML', 'application/xhtml+xml', 'text/xml', '', undefined]) assert.equal(openableMime(m), null);
for (const k of ['wifi', 'code', 'toegangscode', 'referentie', 'pin']) assert.ok(isSecretKey(k), k);
for (const k of ['openingsuren', 'prijs', 'tip', 'telefoon', 'inchecken']) assert.ok(!isSecretKey(k), k);

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
assert.equal(inline.length, 1);
assert.ok(html.includes(`'sha256-${createHash('sha256').update(inline[0][1]).digest('base64')}'`), 'hash in de Content-Security-Policy klopt niet meer');
console.log('veilig: ok');
