// "Waar zijn we?": zoekt bij de positie van de telefoon de dichtstbijzijnde fiches met `geo`. Alles gebeurt op het toestel.
const R = 6371000, rad = (d) => d * Math.PI / 180;
export function metres(a, b) {
  const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// Geeft { open, near, list }. `open` is de fiche die zonder twijfel past (anders null), `near` zegt of er iets in de buurt is.
// Afstanden gelden tot de rand van de plaats (geo.radius, in meter). Pleinen en verblijven openen nooit vanzelf:
// daar sta je meestal vóór een gebouw.
export function nearest(entities, pos, accuracy = 0) {
  const list = entities.filter(e => e.geo && typeof e.geo.lat === 'number' && typeof e.geo.lng === 'number')
    .map(e => { const d = metres(pos, e.geo); return { entity: e, d, edge: Math.max(0, d - (e.geo.radius || 20)) }; })
    .sort((a, b) => a.edge - b.edge || a.d - b.d);
  const slack = Math.min(Math.max(accuracy, 50), 150);
  const close = list.filter(x => x.edge <= slack);
  const clear = close.filter(x => !['plaats', 'verblijf'].includes(x.entity.type));
  const onSquare = close.some(x => x.edge === 0 && !clear.includes(x));
  const sure = clear.length === 1 && accuracy <= 150 && (clear[0].edge === 0 || !onSquare);
  const open = sure ? clear[0].entity : null;
  return { open, near: close.length > 0, list: close.length ? close.slice(0, 8) : list.slice(0, 4) };
}

export function position() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) { rej(Object.assign(new Error('geen locatie'), { code: 2 })); return; }
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }), rej,
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}
