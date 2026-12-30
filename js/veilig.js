// Een reisbestand is invoer van buitenaf: wat erin staat mag nooit als code draaien. Zie ook de Content-Security-Policy in index.html.

// Alleen gewone weblinks; "javascript:" en andere schema's vallen weg.
export const webUrl = (u) => (/^https?:\/\//i.test(String(u ?? '').trim()) ? String(u).trim() : null);

// Bijlagen die de app zelf mag openen. Al de rest (bv. HTML) → null: enkel bewaren.
const OPENABLE = /^(application\/pdf|image\/(png|jpe?g|gif|webp|avif|svg\+xml)|audio\/[\w.+-]+|text\/plain)$/;
export function openableMime(mime) {
  const m = String(mime || '').split(';')[0].trim().toLowerCase();
  return OPENABLE.test(m) ? m : null;
}

// Velden die nooit naar Claude of Gemini gaan, ook als het reisbestand ze niet als `sensitive` aanduidt.
export const isSecretKey = (k) => /wi-?fi|wachtwoord|paswoord|password|(^|[^a-z])pin([^a-z]|$)|pincode|code$|referentie|reservatienummer|boekingsnummer|paspoort/i.test(k);
