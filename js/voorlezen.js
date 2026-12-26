// Voorlezen van een fiche. Twee bronnen: ingesproken audio uit het reisbestand (`audio`, speelt door met het scherm uit
// en is bedienbaar vanaf het vergrendelscherm), of anders de Nederlandse stem van de telefoon zelf (Web Speech API).

import { sentences } from './text.js';

const synth = window.speechSynthesis;
const player = new Audio();
let now = null;        // { id, title, kind: 'audio' | 'stem', paused }
let run = 0;           // telt op bij elke start of stop, zodat late events van een vorige lezing niets meer doen
let queue = [];        // vasthouden: anders ruimt Chrome wachtende stukken op en komt het einde nooit binnen
let onChange = () => {};
const set = (state) => { now = state; onChange(now); };

export const reading = () => now;
export const onReading = (fn) => { onChange = fn; };

export function stop() {
  run++;
  player.pause(); player.removeAttribute('src'); player.load();
  if (synth) synth.cancel();
  queue = [];
  if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; }
  if (now) set(null);
}

const sync = () => { if (now?.kind === 'audio' && !player.ended) set({ ...now, paused: player.paused }); };
player.addEventListener('play', sync);
player.addEventListener('pause', sync);
player.addEventListener('ended', () => stop());

export const toggle = () => (player.paused ? player.play().catch(() => stop()) : player.pause());

export async function playAudio({ id, title, artist, album, src }) {
  stop();
  const mine = run;
  set({ id, title, kind: 'audio', paused: false });
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: artist || '', album: album || '' });
    const on = (a, fn) => { try { navigator.mediaSession.setActionHandler(a, fn); } catch {} };
    on('play', () => player.play()); on('pause', () => player.pause()); on('stop', () => stop());
    on('seekbackward', () => { player.currentTime = Math.max(0, player.currentTime - 10); });
    on('seekforward', () => { player.currentTime = Math.min(player.duration || 0, player.currentTime + 10); });
  }
  player.src = src;
  try { await player.play(); } catch (e) { if (mine === run) { stop(); throw e; } }
}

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

// Geeft false als de telefoon geen Nederlandse stem heeft. Alle stukken (enkele zinnen elk) gaan meteen in de wachtrij van de browser,
// zodat het voorlezen niet afhangt van scripts die op de achtergrond vertraagd worden.
export async function speak({ id, title, parts }) {
  stop();
  if (!synth) return false;
  const mine = run;
  set({ id, title, kind: 'stem', paused: false });
  const all = await voices();
  if (mine !== run) return true;
  const nl = all.filter(v => /^nl\b/.test(tag(v)))
    .sort((a, b) => (b.localService - a.localService) || ((tag(b) === 'nl-be') - (tag(a) === 'nl-be')));
  if (all.length && !nl.length) { stop(); return false; }
  queue = parts.flatMap(p => sentences(p)).map((p, i, list) => {
    const u = new SpeechSynthesisUtterance(p);
    u.lang = nl[0] ? nl[0].lang.replace('_', '-') : 'nl-BE';
    if (nl[0]) u.voice = nl[0];
    u.rate = 0.95;
    const end = () => { if (mine === run) stop(); };
    if (i === list.length - 1) u.onend = end;
    u.onerror = end;
    return u;
  });
  queue.forEach(u => synth.speak(u));
  return true;
}
