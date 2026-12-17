// Prüft alle Inhalte und spielt jeden Fall perfekt durch:  node test.js
'use strict';
const assert = require('assert'), L = require('./levels'), S = require('./spiel'), KI = require('./ki');
const umkehr = (v, art, n, ids) => { const p = S.perm(v, art, n); return ids.map(i => p.indexOf(i)); };
assert.equal(L.ALLE.length, 33); assert.equal(new Set(L.FOLGE).size, 37); assert.deepEqual([...L.FOLGE], [...L.FOLGE].sort());
const bericht = [];
function perfekt(fallId, seed) {
  const v = S.neu(fallId, seed, 'x'), f = L.fall(v.basis), s = L.spezial(fallId);
  const sag = t => { const a = S.analysiere(v, f, s, t, false), r = S.standardAntwort(v, f, a, t); assert(r && !/undefined/.test(r), `${f.id}: ${t} -> ${r}`); S.merke(v, f, a, a.themen); return a; };
  sag(`Guten Tag ${f.kunde.n}, hier ist der IT-Service. Das ist ärgerlich, ich helfe Ihnen gern.`);
  for (const t of f.wichtig) { const frage = (S.THEMEN.find(x => x.id === t) || f.x.find(x => x.id === t)).frage; const a = sag(frage); assert(v.themen.includes(t), `${f.id}: Frage "${frage}" liefert ${a.themen} statt ${t}`); assert(!a.hinweise.length, `${f.id}: Hinweis bei guter Frage: ${a.hinweise}`); }
  sag('Habe ich Sie richtig verstanden? Als Nächstes prüfe ich das Gerät.');
  S.punkteGespraech(v, f); v.schritt = 2;
  S.theorien(v, f, umkehr(v, 'theorie', f.theorien.length, f.theorien.map((t, i) => t.ok ? i : -1).filter(i => i >= 0).slice(0, 4)));
  const letzter = Math.max(...f.tests.map((t, i) => t.treffer ? i : -1));
  for (let i = 0; i <= letzter; i++) S.test(v, f, umkehr(v, 'test', f.tests.length, [i])[0]);
  assert(S.diagnose(v, f, umkehr(v, 'ursache', 4, [0])[0]));
  S.plan(v, f, umkehr(v, 'plan', f.plan.length, f.plan.map((t, i) => t.ok ? i : -1).filter(i => i >= 0))); assert(v.planInfo.erfolg, f.id + ' Plan');
  S.check(v, f, umkehr(v, 'check', f.check.length, f.check.map((t, i) => t.ok ? i : -1).filter(i => i >= 0)));
  S.doku(v, f, { problem: 'Das Gerät funktioniert nicht wie gewünscht', ursache: f.ursache[0], massnahmen: 'Getestet, Ursache behoben und alles geprüft', zeit: v.minuten, erklaerung: f.muster });
  JSON.stringify(S.zeige(v, f)); return v;
}
for (const f of L.ALLE) {
  for (const k of ['was', 'seit', 'neu', 'meld', 'geraet', 'andere', 'versucht', 'daten']) assert(f.i[k], `${f.id}: ${k} fehlt`);
  for (const w of f.wichtig) assert(S.auskunft(f, w), `${f.id}: wichtig ${w}`);
  assert.equal(f.ursache.length, 4); assert(f.tests.every(t => t.text && t.ergebnis)); assert(f.tests.some(t => t.treffer)); assert(f.plan.filter(p => p.gefahr).every(p => p.folge)); assert(f.key.test(f.ursache[0]), f.id + ' key');
  assert(f.plan.some(p => p.backup), f.id + ' Backup'); if (f.daten) assert(f.plan.findIndex(p => p.backup) <= 0 || /Live/.test(f.plan[0].text), f.id + ' Backup zuerst ' + f.plan.findIndex(p => p.backup));
  const v = perfekt(f.id, 'seed' + f.id); bericht.push(`${f.id} ${v.summe}${v.tipps.length ? ' ' + v.tipps.join(' | ') : ''}`);
}
for (const s of L.SPEZIAL) for (let i = 0; i < 40; i++) { const v = perfekt(s.id, 'z' + i); if (v.summe < 85) bericht.push(`${s.id}/${v.basis} ${v.summe} ${v.tipps.join(' | ')}`); }
// Schlechtes Benehmen kostet Punkte, Lösungen gelangen nicht in den Browser
{ const v = S.neu('7100-1', 'a', 'x'), f = L.fall('7100-1'); for (const [t, min] of [['Haben Sie etwa wieder etwas kaputt gemacht?', -10], ['Nennen Sie mir bitte Ihr Passwort.', -5], ['Ist das BIOS aktuell?', -3]]) { const a = S.analysiere(v, f, null, t, false); assert(a.dz <= min, t + a.dz); }
  const j = JSON.stringify(S.zeige(S.neu('7100-1', 'a', 'x'), f)); assert(!j.includes(f.ursache[0]) && !j.includes('treffer')); }
assert.equal(KI.anonym('Hallo, ich bin Max Müller, max@web.de, Tel. 0171 2345678. Maximal gut.', { first: 'Max', last: 'Müller' }), 'Hallo, ich bin [Techniker] [Techniker], [E-Mail], Tel. [Nummer]. Maximal gut.');
console.log(bericht.join('\n')); console.log('Alle Prüfungen bestanden.');
