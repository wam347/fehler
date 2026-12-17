// Prüft Team-Modus und Wettkampf gegen einen echten Server:  node test-gruppen.js
'use strict';
const assert = require('assert'), { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const L = require('./levels'), S = require('./spiel'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gruppen-')), PORT = 8600 + process.pid % 300, B = `http://127.0.0.1:${PORT}/api/`;
const warte = ms => new Promise(r => setTimeout(r, ms));
const konto = () => { let c = ''; return async (weg, d, st = 200) => { const r = await fetch(B + weg, { method: d ? 'POST' : 'GET', headers: { cookie: c, 'x-sprache': 'uk' }, body: d ? JSON.stringify(d) : undefined }); const s = r.headers.get('set-cookie'); if (s) c = s.split(';')[0]; const j = await r.json(); assert.equal(r.status, st, weg + ' ' + JSON.stringify(j).slice(0, 200)); return j; }; };
const um = (v, art, n, ids) => { const p = S.perm(v, art, n); return ids.map(i => p.indexOf(i)); }, okIds = l => l.map((t, i) => t.ok ? i : -1).filter(i => i >= 0);
const db = () => JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8'));
(async () => {
  const srv = spawn('node', [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT, DATA_DIR: dir, KI_URL: '' }, stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    for (let i = 0; i < 40; i++) { try { await fetch(B + 'karte'); break; } catch { await warte(100); } }
    const t = konto(); await t('lehrer/anmelden', { login: 'admin', pw: 'lehrer' }); await t('lehrer/passwort', { alt: 'lehrer', neu: 'geheim22' }); await t('lehrer/klasse/neu', { name: 'A', jahr: '2026/2027' }); await t('lehrer/klasse/neu', { name: 'B', jahr: '2026/2027' });
    const [ka, kb] = (await t('lehrer/start')).klassen, us = [];
    for (const [n, k] of [['Anna', ka], ['Ben', ka], ['Cem', ka], ['Fremd', kb]]) { const u = konto(); await u('registrieren', { code: k.code, first: n, last: 'x', pw: 'geheim1' }); us.push(u); }
    const [a, b, c, x] = us;
    // Lobby und Rechte
    const { id } = await a('gruppe/neu', { art: 'team' }), g = 'gruppe/' + id; await a('gruppe/neu', { art: 'team' }, 409);
    assert.equal((await b('gruppen')).gruppen.length, 1); assert.equal((await x('gruppen')).gruppen.length, 0); await x(g + '/bei', {}, 404); await b(g, undefined, 404);
    await a(g + '/start', {}, 400); await b(g + '/bei', {}); await b(g + '/start', {}, 403); await b(g + '/einstellen', { art: 'duell' }, 403);
    await a(g + '/einstellen', { fall: '7100-1' }, 403); await a(g + '/einstellen', { fall: '7000-1' }); await a(g + '/start', {});
    let s = await a(g); const V = 'versuch/' + s.v.id; assert.equal(s.v.schritt, 1); assert((await a(`${g}?sig=${s.sig}`)).gleich); await c(V, undefined, 404); await x(V, undefined, 404);
    await c(g + '/bei', {}); await c(V); // Nachzügler
    const f = L.fall('7000-1'); await warte(400); const seed = { seed: db().versuche[0].seed };
    // Abwechseln im Gespräch
    await a(V + '/sagen', { text: 'Guten Tag, hier ist der IT-Service.' }); await a(V + '/sagen', { text: 'Was ist passiert?' }, 409); await b(V + '/sagen', { text: 'Können Sie mir bitte genau beschreiben, was passiert?' });
    s = await c(g); assert.equal(s.v.verlauf[1].wer, 'Anna X.'); assert.equal((await b(g)).dran, false); assert.equal((await a(g)).dran, true);
    // Abstimmen
    await a(V + '/weiter', {}); s = await b(g); assert.equal(s.vorschlag.ja, 1); assert.equal(s.vorschlag.von_n, 3); assert(s.tx[s.vorschlag.text], 'Übersetzung Vorschlag'); await b(g + '/nein', {}); s = await b(g); assert(!s.vorschlag && s.v.schritt === 1); assert(s.tx[s.meldung.text]);
    const alle = async (wer, was, d) => { await wer(V + '/' + was, d || {}); for (const u of us.slice(0, 3)) await u(g + '/ja', {}); return a(g); };
    s = await alle(b, 'weiter'); assert.equal(s.v.schritt, 2);
    await a(V + '/theorien', {}, 400); for (const [n, i] of um(seed, 'theorie', f.theorien.length, okIds(f.theorien).slice(0, 4)).entries()) await us[n % 3](g + '/wahl', { i, an: true });
    s = await a(g); assert.equal(s.wahl.length, 4); await c(g + '/wahl', { i: 99, an: true }, 400); await a(V + '/theorien', {}); await b(g + '/wahl', { i: s.wahl[3], an: false }); s = await a(g); assert(!s.vorschlag, 'Änderung hebt Vorschlag auf'); await b(g + '/wahl', { i: um(seed, 'theorie', f.theorien.length, [okIds(f.theorien)[3]])[0], an: true });
    s = await alle(a, 'theorien'); assert.equal(s.v.schritt, 3); assert.equal(s.wahl.length, 0);
    const treffer = f.tests.map((q, i) => q.treffer ? i : -1).filter(i => i >= 0); for (let n = 0; n <= Math.max(...treffer); n++) await us[n % 3](V + '/test', { i: um(seed, 'test', f.tests.length, [n])[0] });
    s = await alle(b, 'diagnose', { i: um(seed, 'ursache', 4, [1])[0] }); assert.equal(s.v.schritt, 3); assert.equal(s.meldung.gut, false);
    s = await alle(b, 'diagnose', { i: um(seed, 'ursache', 4, [0])[0] }); assert.equal(s.v.schritt, 4); assert.equal(s.meldung.gut, true);
    for (const i of um(seed, 'plan', f.plan.length, okIds(f.plan))) await c(g + '/wahl', { i, an: true }); s = await alle(c, 'plan'); assert.equal(s.v.schritt, 5);
    for (const i of um(seed, 'check', f.check.length, okIds(f.check))) await b(g + '/wahl', { i, an: true }); s = await alle(b, 'check'); assert.equal(s.v.schritt, 6);
    await a(g + '/feld', { n: 'problem', text: 'Der PC startet nicht und piept dreimal.' }); await b(g + '/feld', { n: 'problem', text: 'x' }, 409); assert.equal((await b(g)).schreibt.problem, 'Anna X.');
    await a(V + '/doku', {}, 400); for (const [u, n, text] of [[b, 'ursache', f.ursache[0]], [c, 'massnahmen', 'RAM ausgebaut, getestet, neu eingesetzt und geprüft'], [b, 'zeit', String(s.v.minuten)], [a, 'erklaerung', 'Ein Bauteil im Computer war locker. Wir haben es wieder fest eingesetzt. Jetzt läuft alles wieder wie vorher.']]) await u(g + '/feld', { n, text });
    await b(g + '/chat', { text: 'Passt das so?' }); await b(g + '/chat', { text: 'du idiot' }, 400);
    s = await alle(c, 'doku'); assert.equal(s.status, 'fertig'); assert(s.v.summe >= 50, 'Team ' + s.v.summe); assert(s.v.muster); assert.equal(s.leute.length, 3); assert(s.leute[0].beitrag.sagen);
    assert.equal((await t('lehrer/klasse?id=' + ka.id)).schueler.every(u => !Object.keys(u.beste).length), true, 'Team zählt nicht einzeln'); const tl = (await t('lehrer/gruppen?id=' + ka.id)).gruppen[0]; assert.equal(tl.verlauf[1].wer, 'Anna X.'); assert.equal(tl.chat.length, 1);
    // Neue Runde als Wettkampf
    const r = await b(g + '/runde', {}); assert.equal((await a(g)).weiter, r.id); assert((await a(g + '/runde', {})).beitreten); for (const u of [a, c]) await u(`gruppe/${r.id}/bei`, {}); const d = 'gruppe/' + r.id;
    await b(d + '/einstellen', { art: 'duell', fall: '7000-1', limit: 10 }); await b(d + '/start', {}); const ds = []; for (const u of [a, b, c]) ds.push(await u(d)); assert.equal(new Set(ds.map(q => q.mein)).size, 3); assert(ds[0].rest > 590000);
    await a('versuch/' + ds[1].mein, undefined, 404); await a('start', { fall: '7000-1' }, 409); await warte(400);
    const spiele = async (u, vid, gut) => { const v = db().versuche.find(q => q.id === vid), w = 'versuch/' + vid;
      for (const q of [`Guten Tag ${f.kunde.n}, hier ist der IT-Service. Wie kann ich Ihnen helfen?`, ...(gut ? f.wichtig.map(k => (S.THEMEN.find(y => y.id === k) || f.x.find(y => y.id === k)).frage) : []), 'Danke. Als Nächstes prüfe ich das Gerät.']) await u(w + '/sagen', { text: q });
      await u(w + '/weiter', {}); await u(w + '/theorien', { wahl: um(v, 'theorie', f.theorien.length, okIds(f.theorien).slice(0, 4)) }); for (const n of gut ? treffer : [0]) await u(w + '/test', { i: um(v, 'test', f.tests.length, [n])[0] });
      assert((await u(w + '/diagnose', { i: um(v, 'ursache', 4, [0])[0] })).richtig); let z = await u(w + '/plan', { wahl: um(v, 'plan', f.plan.length, okIds(f.plan)) }); assert.equal(z.planInfo.muster, null); await u(w + '/check', { wahl: um(v, 'check', f.check.length, okIds(f.check)) });
      z = await u(w + '/doku', { problem: 'Der PC startet nicht mehr', ursache: f.ursache[0], massnahmen: 'RAM getestet und neu eingesetzt, geprüft', zeit: 1, erklaerung: 'Ein Teil war locker, es geht wieder.' }); assert.equal(z.schritt, 7); assert.equal(z.muster, undefined); assert.equal((await u(w)).muster, undefined); };
    await spiele(a, ds[0].mein, false); await spiele(b, ds[1].mein, true); s = await c(d); assert.equal(s.status, 'spiel'); assert.equal(s.tabelle[0].name, 'Ben X.'); assert.equal(s.tabelle[0].platz, 1);
    await c(d + '/weg', {}); s = await a(d); assert.equal(s.status, 'fertig'); assert.equal(s.tabelle[2].raus, true); assert((await a('versuch/' + ds[0].mein)).muster); await c('gruppen');
    const bk = (await t('lehrer/klasse?id=' + ka.id)).schueler; assert.equal(bk.filter(u => u.beste['7000-1']).length, 2, 'Wettkampf zählt einzeln');
    // Abschalten, Schüler löschen, Klasse löschen
    await t('lehrer/klasse/aendern', { id: ka.id, gruppen: false }); await a('gruppen', undefined, 403); assert.equal((await a('karte')).gruppen, false); await t('lehrer/klasse/aendern', { id: ka.id, gruppen: true });
    await t('lehrer/schueler/loeschen', { id: ds[0].ich }); assert.equal((await t('lehrer/gruppen?id=' + ka.id)).gruppen.length, 2); await b(d);
    await t('lehrer/klasse/loeschen', { id: ka.id, name: 'A' }); await warte(1300); assert.equal(db().gruppen.length, 0); assert.equal(db().versuche.length, 0);
    console.log('Arbeitsgruppen über den Server: alle Prüfungen bestanden.');
  } finally { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); }
  // Zeitabhängiges mit eigener Uhr
  let jetzt = 1e6; const leute = ['1', '2', '3'].map(i => ({ id: i, first: 'P' + i, last: 'X' })), D = { schueler: leute, versuche: [], gruppen: [] }, kl = { id: 'k', themen: ['7000'] }, Fe = class extends Error { constructor(m, st) { super(m); this.status = st; } }, q = new URLSearchParams();
  const G = require('./gruppen')({ db: D, save() {}, id: () => require('crypto').randomBytes(8).toString('hex'), Fehler: Fe, anzeige: u => u.first, beste: () => ({}), offen: (k, b, f) => f.startsWith('7000'), arbeitet: new Set(), uhr: () => jetzt, aktion: async (v, u, was, d) => { const f = L.fall(v.basis); if (was === 'sagen') { v.komm.n++; v.verlauf.push({ von: 't', text: d.text }); } if (was === 'weiter') { if (v.komm.n < 2) throw new Error('zu früh'); S.punkteGespraech(v, f); v.schritt = 2; } return {}; } });
  const A = (i, weg, d) => G.anfrage(leute[i], kl, weg, !!d, d || {}, q, 'de', false), holt = async (i, gid) => A(i, 'gruppe/' + gid);
  let { id: w } = await A(0, 'gruppe/neu', { art: 'duell' }); await A(1, `gruppe/${w}/bei`, {}); await A(0, `gruppe/${w}/einstellen`, { limit: 10 }); await A(0, `gruppe/${w}/start`, {}); jetzt += 9.9 * 60000; assert.equal((await holt(1, w)).status, 'spiel'); jetzt += 7000; assert.equal((await holt(1, w)).status, 'fertig');
  ({ id: w } = await A(0, 'gruppe/neu', { art: 'team' })); for (const i of [1, 2]) await A(i, `gruppe/${w}/bei`, {}); await A(0, `gruppe/${w}/start`, {}); const gr = D.gruppen.at(-1), v = D.versuche.find(y => y.id === gr.versuch), zug = (i, was, d = {}) => G.teamAktion(gr, v, leute[i], was, d, 'de');
  await zug(0, 'sagen', { text: 'a' }); await assert.rejects(zug(0, 'sagen', { text: 'b' })); jetzt += 14000; await holt(1, w); await holt(0, w); jetzt += 17000; await holt(0, w); await holt(1, w); await zug(0, 'sagen', { text: 'b' }); // nach 30 Sekunden wieder
  await zug(0, 'weiter'); assert.equal(v.schritt, 1); assert.equal((await holt(0, w)).vorschlag.von_n, 2, 'Abwesende zählen nicht'); await A(1, `gruppe/${w}/ja`, {}); assert.equal(v.schritt, 2);
  jetzt += 40000; await holt(1, w); assert.equal(gr.leiter, '2', 'Leitung geht weiter'); for (const i of [0, 1, 2]) await A(i, `gruppe/${w}/weg`, {}); assert.equal(gr.status, 'fertig');
  ({ id: w } = await A(0, 'gruppe/neu', { art: 'team' })); jetzt += 11 * 60000; assert.equal((await A(1, 'gruppen')).gruppen.length, 0); assert(!D.gruppen.some(y => y.id === w), 'vergessene Lobby weg');
  console.log('Zeitlimit, Abwesende und Leitung: alle Prüfungen bestanden.');
})().catch(e => { console.error(e); process.exit(1); });
