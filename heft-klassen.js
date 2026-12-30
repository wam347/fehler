// Klassen aus dem Lernportfolio (Heft, Repo wam347/heft, Anleitung dort in WEBAPPS.md) übernehmen.
// Heft schickt die angekreuzten Klassen signiert mit HEFT_SECRET: nur Kennung, Name, Schuljahr und ob die Klasse archiviert ist.
// Hier wird nie etwas gelöscht. Diese Datei ist in allen Apps gleich.
'use strict';
const crypto = require('crypto');

const ART = 'klassen';
const MAX = 200000;          // Bytes
const FRISCH = 600;          // Sekunden: ältere Nachrichten gelten nicht mehr
const ohneLeer = s => String(s || '').toLocaleLowerCase('de').replace(/\s+/g, '');
const text = (s, n) => (typeof s === 'string' ? s.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, n) : '');

/** Laufendes Schuljahr, z. B. 2026/2027 (ab August das neue) */
function schuljahr(d = new Date()) { const j = d.getFullYear() - (d.getMonth() < 7 ? 1 : 0); return `${j}/${j + 1}`; }

function lies(req) {
  return new Promise((ok, nein) => {
    const teile = []; let n = 0;
    req.on('data', c => { n += c.length; if (n <= MAX) teile.push(c); });
    req.on('end', () => ok(n > MAX ? null : Buffer.concat(teile)));
    req.on('error', nein);
  });
}

/** Prüft Signatur, Art und Alter. Gibt die Klassen zurück, null = ungültig. */
function pruefe(roh, signatur, secret) {
  if (!roh) return null;
  const soll = Buffer.from('sha256=' + crypto.createHmac('sha256', secret).update(roh).digest('hex')), ist = Buffer.from(String(signatur || ''));
  if (ist.length !== soll.length || !crypto.timingSafeEqual(ist, soll)) return null;
  let d; try { d = JSON.parse(roh.toString('utf8')); } catch { return null; }
  if (!d || d.art !== ART || !Array.isArray(d.klassen) || !(Math.abs(Date.now() / 1000 - d.zeit) < FRISCH)) return null;
  return d.klassen.map(k => ({ heft: text(k && k.id, 40), name: text(k && k.name, 40), jahr: /^\d{4}\/\d{4}$/.test(k && k.jahr) ? k.jahr : '', archiv: !!(k && k.archiv) })).filter(k => k.heft && k.name);
}

/**
 * Übernimmt die Klassen. lager kommt aus server.js:
 *   alle() → [{ id, name, jahr, heft, archiv }], neu({ name, jahr, heft }), setze(id, { name, jahr, heft, archiv })
 * Freigaben, Punkte, Teams und Lehrkräfte vorhandener Klassen bleiben, wie sie sind.
 *   knapp(name) (wahlweise): so vergleicht die App Klassennamen
 */
function uebernimm(liste, lager) {
  const knapp = lager.knapp || ohneLeer;
  const r = { neu: [], verbunden: [], belegt: [] }, kennungen = new Set(liste.map(k => k.heft));
  // Archivierte zuerst: Heft gibt ihren Namen für die nächste Klasse frei
  for (const k of [...liste].sort((a, b) => b.archiv - a.archiv)) {
    const alle = lager.alle();
    let c = alle.find(x => x.heft === k.heft);
    const jahr = k.jahr || (c && c.jahr) || schuljahr();
    const gleich = alle.find(x => x !== c && knapp(x.name) === knapp(k.name) && x.jahr === jahr);
    const titel = `${k.name} ${jahr}`;
    if (!c && gleich) {
      // Schon mit einer anderen Klasse aus derselben Liste verbunden: nicht doppelt vergeben
      if (gleich.heft && kennungen.has(gleich.heft)) { r.belegt.push(titel); continue; }
      c = gleich;
    } else if (!c) {
      if (k.archiv) continue; // alte Klasse, die es hier nie gab
      lager.neu({ name: k.name, jahr, heft: k.heft }); r.neu.push(titel); continue;
    } else if (gleich) { r.belegt.push(titel); lager.setze(c.id, { name: c.name, jahr: c.jahr, heft: k.heft, archiv: k.archiv }); continue; }
    lager.setze(c.id, { name: knapp(c.name) === knapp(k.name) ? c.name : k.name, jahr, heft: k.heft, archiv: k.archiv });
    r.verbunden.push(titel);
  }
  return r;
}

/** Bearbeitet POST /api/heft/klassen. Die Antwort trägt immer „art“, daran erkennt Heft, dass die App das kann. */
async function empfange(req, secret, lager) {
  const roh = await lies(req);
  if (!secret) return { status: 503, antwort: { art: ART, error: 'HEFT_SECRET fehlt in der App.' } };
  const liste = pruefe(roh, req.headers['x-heft-signature'], secret);
  if (!liste) return { status: 401, antwort: { art: ART, error: 'Signatur ungültig oder Nachricht zu alt. Passt das Secret, und stimmt die Uhr des Servers?' } };
  return { status: 200, antwort: { art: ART, ok: true, ...uebernimm(liste, lager) } };
}

module.exports = { empfange, uebernimm, schuljahr };
