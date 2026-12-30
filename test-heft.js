// Prüft die Übertragung der Punkte ans Lernportfolio (Heft) gegen ein nachgebautes Heft:  node test-heft.js
'use strict';
const assert = require('assert'), { spawn } = require('child_process'), crypto = require('crypto'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const L = require('./levels'), S = require('./spiel'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'heft-')), PORT = 8900 + process.pid % 300, B = `http://127.0.0.1:${PORT}/`, SECRET = 'test-secret';
const warte = ms => new Promise(r => setTimeout(r, ms)), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const da = []; let status = 200, pause = 0; // angenommene Meldungen
const heft = http.createServer((q, r) => { let roh = ''; q.on('data', d => { roh += d; }); q.on('end', async () => { await warte(pause); const ok = q.headers['x-heft-signature'] === 'sha256=' + crypto.createHmac('sha256', SECRET).update(roh).digest('hex'); if (ok && status === 200) da.push(JSON.parse(roh)); r.writeHead(ok ? status : 401).end('{}'); }); });
const token = (o = {}, s = SECRET) => { const k = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', name: 'Lena', cls: 'TAI11', role: 'student', copy: 11, ret: `http://127.0.0.1:${heft.address().port}/r`, exp: Math.floor(Date.now() / 1000) + 3600, ...o })}`; return `${k}.${crypto.createHmac('sha256', s).update(k).digest('base64url')}`; };
const konto = () => { let c = ''; return async (weg, d, st = 200) => { const r = await fetch(B + 'api/' + weg, { method: d ? 'POST' : 'GET', headers: { cookie: c, 'x-sprache': 'uk' }, body: d ? JSON.stringify(d) : undefined }); const s = r.headers.get('set-cookie'); if (s) c = s.split(';')[0]; const j = await r.json(); assert.equal(r.status, st, weg + ' ' + JSON.stringify(j).slice(0, 200)); return j; }; };
const db = async () => { await warte(300); return JSON.parse(fs.readFileSync(path.join(dir, 'db.json'), 'utf8')); };
const okIds = l => l.map((t, i) => t.ok ? i : -1).filter(i => i >= 0);
// Spielt einen Fall; gut = false: ohne Gespräch und mit leerem Ticket, bleibt unter 60 Punkten
async function spiele(u, fall, gut = true) {
  const { id } = await u('start', { fall }), w = 'versuch/' + id, v = (await db()).versuche.find(x => x.id === id), f = L.fall(v.basis), um = (art, n, ids) => { const p = S.perm(v, art, n); return ids.map(i => p.indexOf(i)); };
  await u(w + '/sagen', { text: gut ? `Guten Tag ${f.kunde.n}, das ist ärgerlich. Ich kümmere mich darum.` : 'Ja.' });
  if (gut) for (const t of f.wichtig) await u(w + '/sagen', { text: (S.THEMEN.find(x => x.id === t) || f.x.find(x => x.id === t)).frage }); else await u(w + '/sagen', { text: 'Gut.' });
  await u(w + '/weiter', {}); await u(w + '/theorien', { wahl: um('theorie', f.theorien.length, okIds(f.theorien).slice(0, 4)) });
  const t = f.tests.map((x, i) => x.treffer ? i : -1).filter(i => i >= 0); for (let i = 0; i <= (gut ? Math.max(...t) : 0); i++) await u(w + '/test', { i: um('test', f.tests.length, [i])[0] });
  if (!gut) for (const i of [1, 2, 3]) await u(w + '/diagnose', { i: um('ursache', 4, [i])[0] });
  await u(w + '/diagnose', { i: um('ursache', 4, [0])[0] }); await u(w + '/plan', { wahl: um('plan', f.plan.length, okIds(f.plan)) }); await u(w + '/check', { wahl: um('check', f.check.length, okIds(f.check)) });
  return u(w + '/doku', gut ? { problem: 'Das Gerät funktioniert nicht wie gewünscht', ursache: f.ursache[0], massnahmen: 'Getestet, Ursache behoben und alles geprüft', zeit: 60, erklaerung: f.muster } : { problem: 'x', ursache: 'x', massnahmen: 'x', erklaerung: 'x', zeit: 1 });
}
(async () => {
  await new Promise(r => heft.listen(0, '127.0.0.1', r));
  const starte = () => spawn('node', [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT, DATA_DIR: dir, KI_URL: '', LLDAP_URL: '', HEFT_SECRET: SECRET, HEFT_RETRY_MS: '300', HEFT_URL: '' }, stdio: ['ignore', 'ignore', 'ignore'] }); let srv = starte();
  try {
    for (let i = 0; i < 40; i++) { try { await fetch(B + 'health'); break; } catch { await warte(100); } }
    const t = konto(); await t('lehrer/anmelden', { login: 'admin', pw: 'lehrer' }); await t('lehrer/passwort', { alt: 'lehrer', neu: 'geheim22' }); await t('lehrer/klasse/neu', { name: 'TAI11', jahr: '2026/2027' });
    const k = (await t('lehrer/start')).klassen[0]; await t('lehrer/klasse/aendern', { id: k.id, reihenfolge: false });

    // Rahmen: nur die eigene Hauptdomain, Lehrerbereich nie
    const csp = (weg, host) => new Promise(r => http.get(B + weg, { headers: { host } }, x => { x.resume(); r(x.headers['content-security-policy'].split('frame-ancestors ')[1]); }));
    assert.equal(await csp('', 'fehler.schule.de'), "'self' https://*.schule.de"); assert.equal(await csp('admin', 'fehler.schule.de'), "'self'");
    for (const x of ['schule.de', '10.1.1.5:8097', "a.b.de; script-src *"]) assert.equal(await csp('', x), "'self'", x);

    // Ungültige Token, unbekannte Fälle, Vorschau der Lehrkraft
    const lena = konto(), blatt = { heftToken: token(), level: '7100' };
    await lena('heft', { heftToken: token({}, 'falsch') }, 401); await lena('heft', { heftToken: token({ exp: 1 }) }, 401); await lena('heft', { heftToken: token(), level: '9999' }, 400);
    // Vorschau der Lehrkraft: spielen ohne Schülerkonto, ohne Meldung, nicht in der Klasse zu sehen
    const lk = konto(); assert((await lk('heft', { heftToken: token({ sub: 'u9', role: 'teacher', copy: null }), level: '7400' })).lehrkraft);
    let vk = await lk('karte'); assert(vk.vorschau); assert.deepEqual(vk.heft.offen, ['7400-1', '7400-2', '7400-3', '7400-4']); const vr = await spiele(lk, '7400-1'); assert(vr.summe >= 60); assert.equal(vr.heft.offen[0], '7400-2'); assert.equal(da.length, 0);
    assert.equal((await t('lehrer/klasse?id=' + k.id)).schueler.length, 0); await lk('gruppen', undefined, 403); await lk('chat', undefined, 403);

    // Erstes Mal: einmal anmelden, dann verbunden. Ohne Ergebnis kommt nichts an.
    assert((await lena('heft', blatt)).verbinden); await lena('registrieren', { code: k.code, first: 'Lena', last: 'k', pw: 'geheim1', ...blatt });
    let h = (await lena('karte')).heft; assert.deepEqual([h.punkte, h.max, h.fertig, h.faelle.length], [0, 40, false, 4]); assert.equal(da.length, 0);

    // Fälle lösen: unter 60 Punkten zählt der Fall mit Punkten, gilt aber nicht als gelöst
    let r = await spiele(lena, '7100-1', false); assert(r.summe < 60, 'zu gut: ' + r.summe); assert.equal(da.at(-1).score, r.summe / 10); assert.equal(da.at(-1).maxScore, 40); assert.equal(da.at(-1).done, false); assert.equal(da.at(-1).details[0].richtig, null); assert.equal(r.heft.punkte, da.at(-1).score); assert(r.heft.zeit);
    let summe = 0; for (const x of ['7100-1', '7100-2', '7100-3', '7100-4']) { r = await spiele(lena, x); assert(r.summe >= 60, x + ' ' + r.summe); summe += r.summe; }
    assert.equal(da.at(-1).score, Math.round(summe) / 10); assert.equal(da.at(-1).done, true); assert(da.at(-1).details.every(d => d.richtig === true));
    const n = da.length; await spiele(lena, '7200-1'); assert.equal(da.length, n, 'anderes Thema ändert das Blatt nicht');

    // Wieder öffnen: sofort angemeldet, frühere Punkte kommen mit; anzahl begrenzt; gesperrtes Thema zählt nicht
    const pc = konto(); assert((await pc('heft', { heftToken: token({ copy: 12 }), level: '7200', anzahl: '1' })).ok); assert.equal(da.at(-1).maxScore, 10); assert.equal(da.at(-1).done, true); assert.equal(da.at(-1).details.length, 1);
    await t('lehrer/klasse/aendern', { id: k.id, themen: ['7100', '7200'] }); await pc('heft', { heftToken: token({ copy: 13 }), level: '7100,7300' }); assert.equal(da.at(-1).maxScore, 40);
    await pc('heft', { heftToken: token({ copy: 14 }), level: '7300' }); assert.equal((await pc('karte')).heft.max, 0); await t('lehrer/klasse/aendern', { id: k.id, themen: L.LEVEL.map(l => l.id) });

    // Gemeinsam genutzter PC: Ein anderer Schüler aus Heft übernimmt die Anmeldung nicht, fremde Konten lassen sich nicht verbinden
    const tom = { heftToken: token({ sub: 'u2', copy: 21 }), fall: '7000-1' }; assert((await pc('heft', tom)).verbinden); await pc('karte', undefined, 401);
    const e = await pc('anmelden', { login: 'Lena.K', pw: 'geheim1', ...tom }, 409); assert(e.tx[e.fehler], 'Übersetzung'); await pc('karte', undefined, 401);
    await pc('registrieren', { code: k.code, first: 'Tom', last: 'b', pw: 'geheim1', ...tom });

    // Heft fällt aus: Das Spiel läuft weiter, die Meldung kommt später an. Heft ist langsam: Der Spielzug wartet höchstens kurz
    status = 500; r = await spiele(pc, '7000-1', false); assert(r.heft.fehler); const vor = da.length; status = 200; await warte(900); assert.equal(da.length, vor + 1); assert(!(await pc('karte')).heft.fehler);
    pause = 3000; const start = Date.now(); r = await spiele(pc, '7000-1'); assert(r.summe >= 60 && Date.now() - start < 2900, 'wartet zu lange'); await warte(2000); pause = 0; assert.equal(da.at(-1).done, true);

    // Wettkampf zählt, Team nicht; ohne Heft geöffnet wird nichts angezeigt
    const g = await lena('gruppe/neu', { art: 'team' }); await pc(`gruppe/${g.id}/bei`, {}); await lena(`gruppe/${g.id}/einstellen`, { fall: '7300-1' }); await lena(`gruppe/${g.id}/start`, {}); assert.equal((await lena('karte')).heft.punkte, Math.round(summe) / 10);
    const ohne = konto(); await ohne('anmelden', { login: 'Lena.K', pw: 'geheim1' }); assert.equal((await ohne('karte')).heft, null);

    // Feste Reihenfolge gilt nicht für Fälle des geöffneten Blatts, für andere schon
    await t('lehrer/klasse/aendern', { id: k.id, reihenfolge: true }); const eva = konto(), eb = { heftToken: token({ sub: 'u3', copy: 31 }), level: '7400' };
    await eva('registrieren', { code: k.code, first: 'Eva', last: 'm', pw: 'geheim1', ...eb }); let ek = await eva('karte'); assert.deepEqual(ek.level.flatMap(l => l.faelle).filter(f => f.offen).map(f => f.id), ['7000-1', '7400-1', '7400-2', '7400-3', '7400-4']);
    await eva('start', { fall: '7500-1' }, 403); r = await spiele(eva, '7400-1'); assert.deepEqual(r.heft.offen, ['7400-2', '7400-3', '7400-4']);
    await t('lehrer/klasse/aendern', { id: k.id, themen: ['7100'] }); ek = await eva('karte'); assert.deepEqual(ek.heft.offen, []); await eva('start', { fall: '7400-2' }, 403); await t('lehrer/klasse/aendern', { id: k.id, themen: L.LEVEL.map(l => l.id), reihenfolge: false });

    // Trennen: Sitzung aus Heft endet, Punkte bleiben, danach neu verbinden
    const u = (await t('lehrer/klasse?id=' + k.id)).schueler.find(x => x.login === 'Lena.K'); assert((await t('lehrer/schueler?id=' + u.id)).heft); await t('lehrer/schueler/heft', { id: u.id });
    await lena('karte', undefined, 401); await ohne('karte'); assert(!(await t('lehrer/schueler?id=' + u.id)).heft); assert((await lena('heft', blatt)).verbinden); await lena('anmelden', { login: 'Lena.K', pw: 'geheim1', ...blatt }); assert.equal((await lena('karte')).heft.fertig, true);

    // Klassen aus Heft: nur mit gültiger, frischer Signatur. Vorhandene werden verbunden, neue angelegt, alte archivierte nicht.
    const schicke = async (klassen, { secret = SECRET, zeit = Math.floor(Date.now() / 1000) } = {}) => {
      const roh = JSON.stringify({ art: 'klassen', zeit, klassen });
      const r = await fetch(B + 'api/heft/klassen', { method: 'POST', body: roh, headers: { 'Content-Type': 'application/json', 'X-Heft-Signature': 'sha256=' + crypto.createHmac('sha256', secret).update(roh).digest('hex') } });
      return { status: r.status, ...(await r.json()) };
    };
    const kA = { id: 'a', name: 'TAI11', jahr: '2026/2027' }, kB = { id: 'b', name: 'Übung 1', jahr: '2026/2027' }, kC = { id: 'c', name: 'ALT12', jahr: '2025/2026', archiv: true };
    for (const x of [{ secret: 'falsch' }, { zeit: 1 }]) { const r = await schicke([kA], x); assert.deepEqual([r.status, r.art], [401, 'klassen']); }
    const vorher = (await t('lehrer/start')).klassen.length;
    let kr = await schicke([kA, kB, kC]); assert.deepEqual([kr.status, kr.neu, kr.verbunden, kr.belegt], [200, ['Übung 1 2026/2027'], ['TAI11 2026/2027'], []]);
    kr = await schicke([kA, kB, kC]); assert.deepEqual([kr.neu, kr.verbunden.length], [[], 2]); assert.equal((await t('lehrer/start')).klassen.length, vorher + 1);
    // Klassenwechsel in Heft gilt beim nächsten Öffnen. In eine archivierte Klasse kommt niemand zurück.
    await lena('heft', { heftToken: token({ copy: 51, kid: 'b' }), level: '7100' }); assert.match((await lena('karte')).klasse, /Übung 1/);
    kr = await schicke([{ ...kA, archiv: true }, kB, { id: 'd', name: 'TAI11', jahr: '2027/2028' }]); assert.deepEqual(kr.neu, ['TAI11 2027/2028']);
    await lena('heft', { heftToken: token({ copy: 51, kid: 'a' }), level: '7100' }); assert.match((await lena('karte')).klasse, /Übung 1/);
    await lena('heft', { heftToken: token({ copy: 51, kid: 'd' }), level: '7100' }); assert.match((await lena('karte')).klasse, /TAI11 2027/);

    // Blatt in Heft gelöscht: keine weiteren Versuche, Token wird gelöscht
    status = 404; await lena('heft', { heftToken: token({ copy: 15 }), level: '7100' }); await warte(500); assert(!(await db()).schueler.find(x => x.login === 'Lena.K').heft.blaetter[15]);
    // Klassen-Chat: Nachrichten verschwinden nach 12 Stunden, auch aus der Datei. Dafür Server mit gealterter Nachricht neu starten
    await lena('chat', { text: 'alte Nachricht' }); await warte(1600); await lena('chat', { text: 'neue Nachricht' }); await warte(300); srv.kill(); await warte(300);
    const datei = path.join(dir, 'db.json'), x = JSON.parse(fs.readFileSync(datei, 'utf8')); assert.equal(x.chat.length, 2); x.chat[0].zeit -= 12 * 3600e3; x.chat[1].zeit -= 11.9 * 3600e3;
    x.gruppen.push({ id: 'alt', klasse: x.klassen[0].id, art: 'team', status: 'fertig', mitglieder: [], raus: [], beitrag: {}, chat: x.chat.map(m => ({ id: m.id, von: 'x', text: m.text, zeit: m.zeit })) }); fs.writeFileSync(datei, JSON.stringify(x));
    srv = starte(); for (let i = 0; i < 40; i++) { try { await fetch(B + 'health'); break; } catch { await warte(100); } }
    assert.deepEqual((await lena('chat')).nachrichten.map(n => n.text), ['neue Nachricht']); await warte(300); const nach = await db(); assert.equal(nach.chat.length, 1); assert.deepEqual(nach.gruppen.find(g => g.id === 'alt').chat.map(n => n.text), ['neue Nachricht']);
    console.log('Punkte ans Lernportfolio: alle Prüfungen bestanden.');
  } finally { srv.kill(); heft.close(); heft.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
