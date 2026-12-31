// Voorlezen van een fiche. Twee bronnen: ingesproken audio uit het reisbestand (`audio`, speelt door met het scherm uit
// en is bedienbaar vanaf het vergrendelscherm), of anders de Nederlandse stem van de telefoon zelf (Web Speech API).
// Beide kunnen pauzeren en spoelen. De telefoonstem kan dat zelf niet: daar stopt de lezing en begint ze opnieuw
// aan het begin van de gekozen zin, en zijn de tijden een schatting op basis van het leestempo.

import { readingPlan, unitAt, piecesFrom } from './text.js';

const synth = window.speechSynthesis;
const player = new Audio();
let now = null;        // { id, title, kind: 'audio' | 'stem', paused }
let run = 0;           // telt op bij elke start, stop, pauze of sprong, zodat late events van een vorige lezing niets meer doen
let queue = [];        // vasthouden: anders ruimt Chrome wachtende stukken op en komt het einde nooit binnen
let key = null;        // waaraan we dezelfde opname of tekst herkennen
let stem = null;       // telefoonstem: { plan, voice, at, len, since }: het stuk dat nu klinkt, in tekens, en sinds wanneer
const left = new Map(); // key → plaats waar je gestopt bent (seconden bij audio, tekens bij de stem), zolang de app open is
let onChange = () => {};
const set = (state) => { now = state; onChange(now); };

export const reading = () => now;
export const onReading = (fn) => { onChange = fn; };

// ---------- Leestempo van de telefoonstem ----------
// Tekens per seconde, bijgesteld met wat we meten en bewaard, zodat de geschatte duur per gsm steeds beter klopt.
const LS_PACE = 'reisapp.leestempo';
let pace = { voice: '', chars: 280, secs: 20 };
try { const p = JSON.parse(localStorage.getItem(LS_PACE)); if (p && p.chars > 0 && p.secs > 0) pace = p; } catch {}
const cps = () => pace.chars / pace.secs;
function measure(chars, secs) {
  if (chars < 40 || !(chars / secs > 5 && chars / secs < 40)) return;
  pace.chars += chars; pace.secs += secs;
  if (pace.secs > 1200) { pace.chars /= 2; pace.secs /= 2; }
  try { localStorage.setItem(LS_PACE, JSON.stringify(pace)); } catch {}
}
const stemPos = () => stem.at + (stem.since ? Math.min(stem.len, (performance.now() - stem.since) / 1000 * cps()) : 0);

// ---------- Plaats, pauze en spoelen ----------
const duration = () => (Number.isFinite(player.duration) ? player.duration : 0);
// Plaats en duur in seconden; total is 0 zolang de duur niet bekend is.
export function progress() {
  if (now?.kind === 'audio') return { pos: player.currentTime, total: duration(), approx: false };
  if (now && stem) return { pos: stemPos() / cps(), total: stem.plan.total / cps(), approx: true };
  return { pos: 0, total: 0, approx: false };
}

function end() {
  run++;
  player.pause(); player.removeAttribute('src'); player.load();
  if (synth) synth.cancel();
  queue = []; stem = null; key = null;
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none';
    try { navigator.mediaSession.setPositionState(); } catch {}
  }
  if (now) set(null);
}
// Uitgelezen: de volgende keer weer van voren af aan.
function finish() { left.delete(key); end(); }
// Zelf gestopt: onthoud de plaats, zodat dezelfde fiche daar verdergaat.
export function stop() {
  if (now && key) {
    if (progress().pos > 3) left.set(key, now.kind === 'audio' ? player.currentTime : stemPos()); else left.delete(key);
  }
  end();
}

export function toggle() {
  if (!now) return;
  if (now.kind === 'audio') { if (player.paused) player.play().catch(() => {}); else player.pause(); return; }
  if (!stem) return;   // de stem wordt nog gezocht
  if (now.paused) say(unitAt(stem.plan, stem.at)); else hush(stemPos(), true);
}

export function seek(secs) {
  if (now?.kind === 'audio') { if (duration()) player.currentTime = Math.max(0, Math.min(duration() - 0.3, secs)); }
  else if (now && stem) jump(unitAt(stem.plan, secs * cps()));
}
export function skip(secs) {
  if (now?.kind === 'audio') return seek(player.currentTime + secs);
  if (!now || !stem) return;
  // De stem begint altijd aan een zin: neem de zin die het dichtst bij de gevraagde plaats begint, vooruit minstens één verder.
  const { plan } = stem, { units } = plan, pos = stemPos(), goal = pos + secs * cps(), here = unitAt(plan, pos);
  let to = unitAt(plan, goal);
  if (secs < 0) return jump(to);
  if (here === units.length - 1) return;
  if (units[to + 1] && units[to + 1].at - goal < goal - units[to].at) to++;
  jump(Math.max(to, here + 1));
}

// ---------- Ingesproken audio ----------
function sync() {
  if (now?.kind !== 'audio' || player.ended) return;
  if ('mediaSession' in navigator) {
    navigator.mediaSession.playbackState = player.paused ? 'paused' : 'playing';
    try { if (duration()) navigator.mediaSession.setPositionState({ duration: duration(), position: Math.min(player.currentTime, duration()), playbackRate: 1 }); } catch {}
  }
  set({ ...now, paused: player.paused });
}
for (const ev of ['play', 'pause', 'seeked', 'durationchange']) player.addEventListener(ev, sync);
player.addEventListener('ended', () => { if (now?.kind === 'audio') finish(); });

export async function playAudio({ id, title, artist, album, src }) {
  stop();
  const mine = run;
  key = src;
  set({ id, title, kind: 'audio', paused: false });
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: artist || '', album: album || '' });
    const on = (a, fn) => { try { navigator.mediaSession.setActionHandler(a, fn); } catch {} };
    on('play', () => player.play()); on('pause', () => player.pause()); on('stop', () => stop());
    on('seekbackward', (d) => skip(-(d.seekOffset || 10)));
    on('seekforward', (d) => skip(d.seekOffset || 10));
    on('seekto', (d) => seek(d.seekTime));
  }
  player.src = src;
  if (left.has(key)) player.currentTime = left.get(key);
  try { await player.play(); } catch (e) {
    if (mine === run && e.name !== 'AbortError') { end(); throw e; }   // AbortError: meteen weer op pauze gezet
  }
}

// ---------- Stem van de telefoon ----------
// De stemmenlijst komt op Android soms pas na een tel binnen.
function voices() {
  const v = synth.getVoices();
  if (v.length) return Promise.resolve(v);
  return new Promise(res => {
    const done = () => { clearTimeout(t); synth.removeEventListener('voiceschanged', done); res(synth.getVoices()); };
    const t = setTimeout(done, 1500);
    synth.addEventListener('voiceschanged', done);
  });
}
const tag = (v) => v.lang.replace('_', '-').toLowerCase();

// Zwijg en blijf op teken `at` staan. speechSynthesis.pause() werkt niet op Android, vandaar cancel().
function hush(at, paused) {
  run++;
  synth.cancel(); queue = [];
  Object.assign(stem, { at, len: 0, since: 0 });
  set({ ...now, paused });
}
const jump = (unit) => { if (now.paused) hush(stem.plan.units[unit].at, true); else say(unit); };

// Spreek vanaf zin `unit`. Alle stukken (enkele zinnen elk) gaan meteen in de wachtrij van de browser,
// zodat het voorlezen niet afhangt van scripts die op de achtergrond vertraagd worden.
function say(unit) {
  const { plan, voice } = stem;
  hush(plan.units[unit].at, false);
  const mine = run;
  // Even wachten: vlak na cancel() slikt Chrome een nieuw stuk soms in, en zo telt bij snel tikken alleen de laatste sprong.
  setTimeout(() => {
    if (mine !== run) return;
    queue = piecesFrom(plan, unit).map((p, i, list) => {
      const u = new SpeechSynthesisUtterance(p.text);
      let began = 0;
      u.lang = voice ? voice.lang.replace('_', '-') : 'nl-BE';
      if (voice) u.voice = voice;
      u.rate = 0.95;
      u.onstart = () => {
        if (mine !== run) return;
        began = document.hidden ? 0 : performance.now();
        Object.assign(stem, { at: p.at, len: p.text.length, since: performance.now() });
      };
      u.onend = () => {
        if (mine !== run) return;
        if (began && !document.hidden) measure(p.text.length, (performance.now() - began) / 1000);
        if (i === list.length - 1) finish(); else Object.assign(stem, { at: list[i + 1].at, len: 0, since: 0 });
      };
      u.onerror = () => { if (mine === run) stop(); };
      return u;
    });
    queue.forEach(u => synth.speak(u));
  }, 120);
}

// Geeft false als de telefoon geen Nederlandse stem heeft.
export async function speak({ id, title, parts }) {
  stop();
  if (!synth) return false;
  const mine = run;
  set({ id, title, kind: 'stem', paused: false });
  const all = await voices();
  if (mine !== run) return true;
  const nl = all.filter(v => /^nl\b/.test(tag(v)))
    .sort((a, b) => (b.localService - a.localService) || ((tag(b) === 'nl-be') - (tag(a) === 'nl-be')));
  if (all.length && !nl.length) { end(); return false; }
  const name = nl[0]?.name || '';
  if (pace.voice !== name) pace = { voice: name, chars: 280, secs: 20 };
  const plan = readingPlan(parts);
  key = parts.join('\n');
  stem = { plan, voice: nl[0], at: 0, len: 0, since: 0 };
  say(left.has(key) ? unitAt(plan, left.get(key)) : 0);
  return true;
}
