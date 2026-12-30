// Übersetzungen: Deutsch ist die Grundlage, en/uk/tr stehen in sprachen/*.txt
'use strict';
const fs = require('fs'), path = require('path'), { LEVEL } = require('./levels');
const lese = n => fs.readFileSync(path.join(__dirname, 'sprachen', n), 'utf8').split(/\r?\n/).filter(z => z && z[0] !== '#').map(z => z.split('|').map(s => s.trim()));
const SPRACHEN = ['en', 'uk', 'tr'];
const DICT = new Map(), MUSTER = [];
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function lade(zeilen) {
  for (const [de, ...t] of zeilen) {
    if (t.length !== 3) { console.error('Übersetzung unvollständig:', de); continue; }
    if (/\{(\d|w)\}/.test(de)) {
      const nr = []; const re = esc(de).replace(/\\\{(\d|w)\\\}/g, (_, n) => { nr.push(n); return n === 'w' ? '([\\p{L}.-]+(?: [\\p{L}.-]+)?)' : '(.+?)'; });
      MUSTER.push({ re: new RegExp('^' + re + '$', 'su'), nr, t, laenge: de.replace(/\{.\}/g, '').length });
    } else if (!DICT.has(de)) DICT.set(de, t);
  }
  MUSTER.sort((a, b) => b.laenge - a.laenge); // genaue Muster zuerst
}
const UI = lese('oberflaeche.txt');
lade(lese('faelle.txt')); lade(lese('system.txt')); lade(UI);

// Übersetzung eines deutschen Textes, sonst null
function finde(de, lang) {
  const i = SPRACHEN.indexOf(lang); if (i < 0 || !de) return null;
  const d = DICT.get(de); if (d) return d[i];
  for (const m of MUSTER) { const x = de.match(m.re); if (!x) continue; let s = m.t[i]; m.nr.forEach((n, k) => { s = s.split(`{${n}}`).join(finde(x[k + 1], lang) || x[k + 1]); }); return s === de ? null : s; }
  return null;
}
// Alle Texte einer Antwort einsammeln. Es geht nur das mit, was ohnehin angezeigt wird, also keine Lösungen.
function sammle(o, lang) {
  const tx = {}; if (!SPRACHEN.includes(lang)) return tx;
  (function geh(w) {
    if (typeof w === 'string') { if (w.length < 900 && !(w in tx)) { const t = finde(w, lang); if (t) tx[w] = t; } }
    else if (Array.isArray(w)) w.forEach(geh);
    else if (w && typeof w === 'object') {
      if (w.von === 't') return geh(w.hinweis);
      if (Array.isArray(w.teile)) { tx[w.text] = w.teile.map(p => finde(p, lang) || p).join(' '); return; }
      if (w.tx) { if (w.tx[lang]) tx[w.text] = w.tx[lang]; return; }
      Object.values(w).forEach(geh);
    }
  })(o); return tx;
}
// Wörterbuch der Oberfläche und Lexikon für den Browser
const nachLevel = z => z.sort((a, b) => a[0] - b[0]);
// Zelle "Problem ~ Ursache > Lösung ~ ..." wird zu [Problem, [Ursache, Lösung], ...], ein Listenpunkt zu [Punkt]
const tabellen = nachLevel(lese('tabellen.txt')).map(([level, gruppe, ...s]) => ({ level, gruppe, art: gruppe.startsWith('Pieptöne') ? 'ton' : s[0].includes(' > ') ? 'fehler' : 'liste', s: s.map(x => x.split(' ~ ').map((y, i) => i ? y.split(' > ') : y)) }));
const themen = LEVEL.map(l => [l.titel, ...SPRACHEN.map(s => finde(l.titel, s) || l.titel)]);
const browser = `window.UI=${JSON.stringify([...UI, ...themen])};\nwindow.THEMEN=${JSON.stringify(Object.fromEntries(LEVEL.map(l => [l.id, l.titel])))};\nwindow.LEXIKON=${JSON.stringify(nachLevel(lese('lexikon.txt')))};\nwindow.TABELLEN=${JSON.stringify(tabellen)};`;
module.exports = { UI, tabellen, finde, sammle, browser, DICT, SPRACHEN };
