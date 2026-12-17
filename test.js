// Prüft alle Inhalte und spielt jeden Fall perfekt durch:  node test.js
'use strict';
const assert = require('assert'), L = require('./levels'), S = require('./spiel'), KI = require('./ki'), T = require('./texte'), EN = require('./sprachen/englisch');
const umkehr = (v, art, n, ids) => { const p = S.perm(v, art, n); return ids.map(i => p.indexOf(i)); };
assert.equal(L.ALLE.length, 33); assert.equal(new Set(L.FOLGE).size, 37); assert.deepEqual([...L.FOLGE], [...L.FOLGE].sort());
const bericht = [], fehlt = new Set(), OHNE = /^(Soft blocked|Marios Pizza|GRUB|Running)/;
function perfekt(fallId, seed, lang = 'de') {
  const u = t => { if (lang === 'de') return t; const x = T.finde(t, 'en'); assert(x, 'Englisch fehlt: ' + t); return x; };
  const v = S.neu(fallId, seed, 'x'), f = L.fall(v.basis), s = L.spezial(fallId);
  const sag = t => { const a = S.analysiere(v, f, s, t, false, lang), r = S.standardAntwort(v, f, a, t, lang).join(' '); assert(r && !/undefined/.test(r), `${f.id}: ${t} -> ${r}`); S.merke(v, f, a, a.themen); return a; };
  sag(u(`Guten Tag ${f.kunde.n}, hier ist der IT-Service. Wie kann ich Ihnen helfen?`) + ' ' + u('Das ist ärgerlich. Ich kümmere mich gern darum.'));
  for (const t of f.wichtig) { const frage = u((S.THEMEN.find(x => x.id === t) || f.x.find(x => x.id === t)).frage); const a = sag(frage); assert(v.themen.includes(t), `${f.id}: Frage "${frage}" liefert ${a.themen} statt ${t}`); assert(!a.hinweise.length, `${f.id}: Hinweis bei guter Frage: ${a.hinweise}`); }
  sag(u('Ich fasse kurz zusammen. Habe ich Sie richtig verstanden?')); sag(u('Danke für die Angaben. Als Nächstes prüfe ich das Gerät und melde mich bei Ihnen.'));
  S.punkteGespraech(v, f); v.schritt = 2;
  S.theorien(v, f, umkehr(v, 'theorie', f.theorien.length, f.theorien.map((t, i) => t.ok ? i : -1).filter(i => i >= 0).slice(0, 4)));
  const letzter = Math.max(...f.tests.map((t, i) => t.treffer ? i : -1));
  for (let i = 0; i <= letzter; i++) S.test(v, f, umkehr(v, 'test', f.tests.length, [i])[0]);
  assert(S.diagnose(v, f, umkehr(v, 'ursache', 4, [0])[0]));
  S.plan(v, f, umkehr(v, 'plan', f.plan.length, f.plan.map((t, i) => t.ok ? i : -1).filter(i => i >= 0))); assert(v.planInfo.erfolg, f.id + ' Plan');
  S.check(v, f, umkehr(v, 'check', f.check.length, f.check.map((t, i) => t.ok ? i : -1).filter(i => i >= 0)));
  S.doku(v, f, { problem: 'Das Gerät funktioniert nicht wie gewünscht', ursache: u(f.ursache[0]), massnahmen: 'Getestet, Ursache behoben und alles geprüft', zeit: v.minuten, erklaerung: u(f.muster) }, lang);
  // Jeder angezeigte Text braucht eine Übersetzung
  for (const l of T.SPRACHEN) (function geh(o, weg) {
    if (typeof o === 'string') { if (/[a-zäöü]{3}/.test(o) && !T.finde(o, l) && !OHNE.test(o)) fehlt.add(`${l}: ${o}`); }
    else if (Array.isArray(o)) o.forEach(x => geh(x, weg));
    else if (o && typeof o === 'object') for (const [k, w] of Object.entries(o)) if (!['id', 'fall', 'basis', 'doku', 'kunde', 'g'].includes(k) && !(k === 'verlauf')) geh(w, k);
  })(S.zeige(v, f));
  for (const m of v.verlauf) for (const p of m.teile || []) if (!T.finde(p, 'uk') && !OHNE.test(p)) fehlt.add('uk: ' + p);
  return v;
}
for (const f of L.ALLE) {
  for (const k of ['was', 'seit', 'neu', 'meld', 'geraet', 'andere', 'versucht', 'daten']) assert(f.i[k], `${f.id}: ${k} fehlt`);
  for (const w of f.wichtig) assert(S.auskunft(f, w), `${f.id}: wichtig ${w}`);
  assert.equal(f.ursache.length, 4); assert(f.tests.every(t => t.text && t.ergebnis)); assert(f.tests.some(t => t.treffer)); assert(f.plan.filter(p => p.gefahr).every(p => p.folge)); assert(f.key.test(f.ursache[0]), f.id + ' key');
  assert(f.plan.some(p => p.backup), f.id + ' Backup'); if (f.daten) assert(f.plan.findIndex(p => p.backup) <= 0 || /Live/.test(f.plan[0].text), f.id + ' Backup zuerst ' + f.plan.findIndex(p => p.backup));
  const v = perfekt(f.id, 'seed' + f.id); bericht.push(`${f.id} ${v.summe}${v.tipps.length ? ' ' + v.tipps.join(' | ') : ''}`);
}
for (const f of L.ALLE) { const v = perfekt(f.id, 'en' + f.id, 'en'); if (v.summe < 95) bericht.push(`EN ${f.id} ${v.summe} ${v.tipps.join(' | ')}`); for (const x of f.x) assert(EN.x[`${f.id}:${x.id}`], 'EN.x ' + f.id + x.id); assert(EN.key[f.id].test(T.finde(f.ursache[0], 'en')), 'EN.key ' + f.id);
  for (const t of S.THEMEN) { assert(S.themenVon(t.frage, f).includes(t.id), f.id + t.frage); if (!S.themenVon(T.finde(t.frage, 'en'), f, 'en').includes(t.id)) bericht.push(`EN ${f.id} Karte ${t.id} -> ${S.themenVon(T.finde(t.frage, 'en'), f, 'en')}`); } }
for (const s of L.SPEZIAL) for (let i = 0; i < 40; i++) { const v = perfekt(s.id, 'z' + i); if (v.summe < 85) bericht.push(`${s.id}/${v.basis} ${v.summe} ${v.tipps.join(' | ')}`); }
// Schlechtes Benehmen kostet Punkte, Lösungen gelangen nicht in den Browser
{ const v = S.neu('7100-1', 'a', 'x'), f = L.fall('7100-1'); for (const [t, min] of [['Haben Sie etwa wieder etwas kaputt gemacht?', -10], ['Nennen Sie mir bitte Ihr Passwort.', -5], ['Ist das BIOS aktuell?', -3]]) { const a = S.analysiere(v, f, null, t, false); assert(a.dz <= min, t + a.dz); }
  const j = JSON.stringify(S.zeige(S.neu('7100-1', 'a', 'x'), f)); assert(!j.includes(f.ursache[0]) && !j.includes('treffer')); }
assert.equal(KI.anonym('Hallo, ich bin Max Müller, max@web.de, Tel. 0171 2345678. Maximal gut.', { first: 'Max', last: 'M' }), 'Hallo, ich bin [Techniker], [E-Mail], Tel. [Nummer]. Maximal gut.');
// Lexikon: alle vier Sprachen vollständig und gleich aufgebaut, jede Überschrift übersetzt, keine doppelten Begriffe
{ const lex = require('fs').readFileSync(__dirname + '/sprachen/lexikon.txt', 'utf8').split('\n').filter(z => z && z[0] !== '#').map(z => z.split('|'));
  for (const l of lex) { assert(l.length === 7 && l.slice(0, 6).every(x => x.trim()), 'Lexikon: ' + l[1]); assert(!l[6].trim() || l[6].split(';').length === 3, 'Lexikon Begriff: ' + l[1]); }
  assert.equal(new Set(lex.map(l => l[1])).size, lex.length, 'Begriff doppelt');
  const ui = new Set(T.UI.map(u => u[0])), form = s => JSON.stringify(s.map((x, i) => i ? x.length : 0));
  for (const t of T.tabellen) { assert(/^7[0-9]00$/.test(t.level) && ui.has(t.gruppe), 'Gruppe: ' + t.gruppe); assert.equal(t.s.length, 4, t.s[0][0]);
    for (const s of t.s) { assert.equal(form(s), form(t.s[0]), t.s[0][0]); assert(s.length > 1 && s.flat().every(x => x), t.s[0][0]); if (t.art !== 'liste') assert(s.slice(1).every(p => p.length === 2), t.s[0][0]); }
    for (const s of t.s.slice(1)) assert.equal(String(s.flat().join(' ').match(/\d+/g)?.sort()), String(t.s[0].flat().join(' ').match(/\d+/g)?.sort()), 'Zahlen: ' + t.s[0][0]); }
  bericht.push(`Lexikon: ${lex.length} Begriffe, ${['fehler', 'ton', 'liste'].map(a => a + ' ' + T.tabellen.filter(t => t.art === a).length).join(', ')}`); }
assert.equal(KI.anonym('Hier ist Max, Anna hat gefragt.', { first: 'Max', last: 'M', weitere: [{ first: 'Anna', last: 'K' }] }), 'Hier ist [Techniker], [Techniker] hat gefragt.');
{ const l = require('fs').readFileSync(__dirname + '/public/app.js', 'utf8'); assert.equal(S.GRENZE, 60); assert(!/(>= ?|Ab )50\b/.test(l) && l.includes('Ab 60 Punkten')); assert.equal(S.sterne(59), 0); assert.equal(S.sterne(60), 1); }
assert.equal(fehlt.size, 0, [...fehlt].slice(0, 20).join('\n'));
console.log(bericht.join('\n')); console.log('Alle Prüfungen bestanden.');
