// Ticket offen – Support-Simulator (LF7, Fehlersuche). Node.js ohne externe Pakete.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const L = require('./levels'), S = require('./spiel'), KI = require('./ki'), T = require('./texte'), H = require('./heft'), HK = require('./heft-klassen');

const PORT = process.env.PORT || 8080;
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB = path.join(DATA, 'db.json'), PUB = path.join(__dirname, 'public');
// Zentrale Anmeldung über LLDAP (Repo wam347/login); leer oder "aus" = nur lokale Konten
const LLDAP_URL = /^(aus|off|none)$/i.test(process.env.LLDAP_URL || '') ? '' : String(process.env.LLDAP_URL || '').replace(/\/+$/, '');
const LLDAP_GROUP = String(process.env.LLDAP_GROUP || 'lehrer').trim();
const LLDAP_ADMIN_GROUP = String(process.env.LLDAP_ADMIN_GROUP || '').trim();
// Registrierung mit Klassencode: mit LLDAP standardmäßig aus (REGISTRIERUNG=an schaltet sie wieder ein)
const REGISTER = process.env.REGISTRIERUNG ? /^(an|ja|on|true|1)$/i.test(process.env.REGISTRIERUNG) : !LLDAP_URL;

// ---------- Daten ----------
fs.mkdirSync(DATA, { recursive: true });
let db = { klassen: [], schueler: [], lehrer: [], versuche: [], gruppen: [], chat: [], sitzungen: {} };
if (fs.existsSync(DB)) try { db = Object.assign(db, JSON.parse(fs.readFileSync(DB, 'utf8'))); } catch (e) { fs.copyFileSync(DB, DB + '.defekt-' + Date.now()); console.error('db.json ist defekt, Kopie angelegt.', e.message); }
let timer = null, seit = 0;
function flush() { clearTimeout(timer); timer = null; if (!seit) return; seit = 0; fs.writeFileSync(DB + '.tmp', JSON.stringify(db)); fs.renameSync(DB + '.tmp', DB); }
function save() { if (!seit) seit = Date.now(); clearTimeout(timer); timer = setTimeout(flush, Date.now() - seit > 1000 ? 0 : 200); }
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { try { flush(); } finally { process.exit(0); } });
for (const [t, s] of Object.entries(db.sitzungen)) if (s.exp < Date.now()) delete db.sitzungen[t];

const id = () => crypto.randomBytes(8).toString('hex');
const code = n => Array.from({ length: n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join('');
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => ({ salt, hash: crypto.scryptSync(String(pw), salt, 32).toString('hex') });
const pwOk = (pw, u) => crypto.timingSafeEqual(crypto.scryptSync(String(pw), u.salt, 32), Buffer.from(u.hash, 'hex'));
const norm = s => String(s || '').trim().toLowerCase();

// Startkonto wie in den anderen Apps: admin / lehrer, beim ersten Anmelden muss das Passwort geändert werden
if (!db.lehrer.length) {
  const pw = process.env.ADMIN_PASSWORT || 'lehrer';
  db.lehrer.push(Object.assign({ id: id(), name: 'Administrator', login: 'admin', admin: true, muss: pw === 'lehrer' }, hash(pw))); save();
}
// ältere Datenstände ergänzen
const schuljahr = () => { const d = new Date(), j = d.getFullYear() - (d.getMonth() < 7 ? 1 : 0); return `${j}/${j + 1}`; };
for (const k of db.klassen) { k.lehrerIds = k.lehrerIds || []; k.jahr = k.jahr || schuljahr(); if (k.chat === undefined) k.chat = true; if (k.rangliste === undefined) k.rangliste = true; if (k.gruppen === undefined) k.gruppen = true; }

for (const v of db.versuche) if (v.schritt === 7) v.sterne = S.sterne(v.summe);

// ---------- HTTP ----------
class Fehler extends Error { constructor(t, s = 400) { super(t); this.status = s; } }
const send = (res, st, o, h = {}) => { res.writeHead(st, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, h)); res.end(JSON.stringify(o)); };
const sendRoh = send;
// hängt die Übersetzungen der angezeigten Texte an
function sendTx(res, st, o, h, lang) { const tx = T.sammle(o, lang); return sendRoh(res, st, Object.keys(tx).length ? Object.assign({}, o, { tx }) : o, h); }
const body = req => new Promise((ok, nein) => { let d = ''; req.setEncoding('utf8'); req.on('data', c => { d += c; if (d.length > 60000) { nein(new Fehler('Eingabe ist zu lang.', 413)); req.destroy(); } }); req.on('end', () => { try { const j = d ? JSON.parse(d) : {}; ok(j && typeof j === 'object' ? j : {}); } catch { nein(new Fehler('Ungültige Anfrage.')); } }); req.on('error', nein); });
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(p => p.trim().split('=')).filter(p => p[1]));
const TAGE = 60;
function sitzung(name, daten, sek = TAGE * 86400) { const t = crypto.randomBytes(24).toString('hex'); db.sitzungen[t] = Object.assign({ exp: Date.now() + sek * 1000 }, daten); save(); return { 'Set-Cookie': `${name}=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sek}` }; }
const wer = (req, name) => { const s = db.sitzungen[cookies(req)[name]]; return s && s.exp > Date.now() ? s : null; };
const abmelden = (req, res, name) => { delete db.sitzungen[cookies(req)[name]]; save(); send(res, 200, { ok: true }, { 'Set-Cookie': `${name}=; Path=/; Max-Age=0` }); };
// Bremse gegen Passwort-Raten: 10 Fehlversuche pro Konto, dann 1 Minute Pause
const fehl = new Map();
function login(liste, konto, pw) {
  const f = fehl.get(konto);
  if (f && f.n >= 10 && f.bis > Date.now()) throw new Fehler('Zu viele Versuche. Bitte eine Minute warten.', 429);
  const u = liste.find(x => norm(x.login) === konto);
  if (!u || !pwOk(pw || '', u)) { if (fehl.size > 5000) fehl.clear(); fehl.set(konto, { n: f && f.bis > Date.now() ? f.n + 1 : 1, bis: Date.now() + 60000 }); throw new Fehler('Benutzername oder Passwort ist falsch.', 401); }
  fehl.delete(konto); return u;
}
// ---------- LLDAP ----------
// LLDAP prüft das Passwort und liefert Gruppen und Namen. Ergebnis: { ok, user, groups, name, first, last } | { ok: false, reason }
async function lldapLogin(username, password) {
  const post = (url, b, h = {}) => fetch(url, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, h), body: JSON.stringify(b), signal: AbortSignal.timeout(5000) });
  let r;
  try { r = await post(`${LLDAP_URL}/auth/simple/login`, { username, password }); }
  catch (e) { console.warn('LLDAP nicht erreichbar:', e.message); return { ok: false, reason: 'offline' }; }
  if (r.status >= 500) return { ok: false, reason: 'offline' };
  if (!r.ok) return { ok: false, reason: 'denied' };
  try {
    const { token } = await r.json();
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    let u = null;
    try {
      const g = await post(`${LLDAP_URL}/api/graphql`, { query: 'query($id:String!){user(userId:$id){displayName firstName lastName}}', variables: { id: claims.user } }, { Authorization: `Bearer ${token}` });
      u = ((await g.json()).data || {}).user || null;
    } catch { /* Name darf fehlen */ }
    const name = String((u && (u.displayName || [u.firstName, u.lastName].filter(Boolean).join(' '))) || claims.user).trim();
    const parts = name.split(/\s+/);
    const first = gross(nurBuchstaben((u && u.firstName) || parts[0] || claims.user, 30)) || 'Schüler';
    const lastFull = String((u && u.lastName) || (parts.length > 1 ? parts[parts.length - 1] : '')).trim();
    const last = (nurBuchstaben(lastFull, 1) || nurBuchstaben(String(claims.user).split('.')[1] || '', 1) || '?').toUpperCase();
    return { ok: true, user: String(claims.user).toLowerCase(), groups: Array.isArray(claims.groups) ? claims.groups : [], name: name.slice(0, 60), first, last };
  } catch (e) { console.warn('LLDAP-Antwort unlesbar:', e.message); return { ok: false, reason: 'offline' }; }
}
const unbrauchbar = () => hash(crypto.randomBytes(24).toString('hex')); // LLDAP-Konten haben kein lokales Passwort
const knapp = x => norm(x).replace(/\s+/g, '');
// Klasse zu den LLDAP-Gruppen (Gruppe „fisi11“ → Klasse „FISI11“); bei mehreren Schuljahren die neueste, archivierte zuletzt
const klasseFuer = gruppen => { const w = new Set(gruppen.map(knapp)); return db.klassen.filter(k => w.has(knapp(k.name))).sort((a, b) => !!a.archiv - !!b.archiv || String(b.jahr).localeCompare(String(a.jahr)))[0] || null; };
const ldapAus = () => new Fehler('Die zentrale Anmeldung (LLDAP) ist gerade nicht erreichbar. Bitte später erneut versuchen.', 503);
// wie login(), aber zuerst über LLDAP; art = 'schueler' | 'lehrer'
async function anmeldenMitLdap(art, konto, pw) {
  const liste = art === 'lehrer' ? db.lehrer : db.schueler;
  const f = fehl.get(konto);
  if (f && f.n >= 10 && f.bis > Date.now()) throw new Fehler('Zu viele Versuche. Bitte eine Minute warten.', 429);
  let u = liste.find(x => norm(x.login) === konto);
  if (!LLDAP_URL || (art === 'lehrer' && konto === 'admin')) return login(liste, konto, pw);
  const l = await lldapLogin(konto, String(pw || ''));
  if (!l.ok) {
    if (u && u.ldap) { if (l.reason === 'offline') throw ldapAus(); return login([], konto, pw); } // zählt als Fehlversuch
    return login(liste, konto, pw); // lokales Konto (noch nicht in LLDAP)
  }
  fehl.delete(konto);
  if (art === 'lehrer') {
    if (!l.groups.includes(LLDAP_GROUP)) throw new Fehler(`Ihr Konto ist nicht in der Gruppe „${LLDAP_GROUP}“.`, 403);
    const ad = LLDAP_ADMIN_GROUP ? l.groups.includes(LLDAP_ADMIN_GROUP) : null;
    if (!u) { u = Object.assign({ id: id(), name: l.name, login: l.user, admin: !!ad, muss: false, ldap: true }, unbrauchbar()); db.lehrer.push(u); }
    else { Object.assign(u, unbrauchbar(), { ldap: true, muss: false }); if (ad !== null) u.admin = ad; }
  } else {
    const k = klasseFuer(l.groups);
    if (!k) {
      if (u && !u.ldap) return login(liste, konto, pw);
      throw new Fehler(l.groups.includes(LLDAP_GROUP) ? 'Lehrkräfte melden sich im Lehrerbereich (/admin) an.' : 'Ihr Konto gehört zu keiner Klasse in diesem Spiel. Bitte die Lehrkraft fragen.', 403);
    }
    if (!u) { u = Object.assign({ id: id(), klasse: k.id, first: l.first, last: l.last, login: l.user, seit: Date.now(), ldap: true }, unbrauchbar()); db.schueler.push(u); }
    else { if (u.klasse !== k.id) G.entferne(u.id); Object.assign(u, unbrauchbar(), { ldap: true, klasse: k.id }); }
  }
  save(); return u;
}

const pwPruefen = pw => { if (String(pw || '').length < 6) throw new Fehler('Das Passwort braucht mindestens 6 Zeichen.'); };

// ---------- Schüler ----------
// Vorschau aus Heft: Lehrkräfte spielen ohne Schülerkonto. Die Klasse gibt es nur hier, Versuche werden nach einem Tag gelöscht.
const VORSCHAU = { id: 'vorschau', name: 'Vorschau für Lehrkräfte', jahr: '', themen: L.LEVEL.map(l => l.id), reihenfolge: false, chat: false, rangliste: false, gruppen: false, ki: false };
const klasseVon = u => u.vorschau ? VORSCHAU : db.klassen.find(k => k.id === u.klasse);
const fertige = uid => db.versuche.filter(v => v.user === uid && v.schritt === 7);
function beste(uid) { const b = {}; for (const v of fertige(uid).sort((a, c) => a.ende - c.ende)) { const x = b[v.fall] || (b[v.fall] = { erste: v.summe, n: 0, summe: -1 }); x.n++; if (v.summe > x.summe) Object.assign(x, { summe: v.summe, sterne: v.sterne }); } return b; }
function offen(k, b, fallId, u) {
  if (!k.themen.includes(L.levelVon(fallId))) return false;
  if (!k.reihenfolge || HEFT.imBlatt(u, fallId)) return true;
  const folge = L.FOLGE.filter(x => k.themen.includes(L.levelVon(x))), i = folge.indexOf(fallId);
  return folge.slice(0, i).every(x => b[x] && b[x].summe >= S.GRENZE);
}
function karte(u, blatt) {
  const k = klasseVon(u), b = beste(u.id), laufend = {};
  for (const v of db.versuche) if (v.user === u.id && v.schritt < 7 && !v.gruppe) laufend[v.fall] = v.id;
  const fall = (x, s) => ({ id: x.id, titel: x.titel, kunde: s ? x.text : [x.kunde.n, x.kunde.f], offen: offen(k, b, x.id, u), beste: b[x.id] || null, laufend: laufend[x.id] || null });
  return { id: u.id, name: u.first, login: u.login, klasse: `${k.name} ${k.jahr}`.trim(), vorschau: !!u.vorschau, chat: k.chat, rangliste: k.rangliste, gruppen: k.gruppen, gruppe: k.gruppen && (G.meine(u.id) || {}).id || null, ki: k.ki && KI.bereit(), reihenfolge: k.reihenfolge, heft: HEFT.zeige(u, blatt),
    level: L.LEVEL.map(l => Object.assign({}, l, { frei: k.themen.includes(l.id), faelle: l.id === '7900' ? L.SPEZIAL.map(s => fall(s, true)) : L.ALLE.filter(f => L.levelVon(f.id) === l.id).map(f => fall(f)) })) };
}
const gross = s => s.charAt(0).toUpperCase() + s.slice(1);
const nurBuchstaben = (s, n) => String(s || '').replace(/[^\p{L}-]/gu, '').slice(0, n);
const anzeige = u => `${u.first} ${u.last}.`;
// Rangliste: Summe der besten Ergebnisse, nur die eigene Klasse
function rangliste(k) {
  return db.schueler.filter(u => u.klasse === k.id).map(u => { const b = Object.values(beste(u.id)); return { id: u.id, name: anzeige(u), geloest: b.filter(x => x.summe >= S.GRENZE).length, sterne: b.reduce((n, x) => n + x.sterne, 0), punkte: b.reduce((n, x) => n + x.summe, 0) }; })
    .filter(x => x.punkte).sort((a, b) => b.punkte - a.punkte || b.sterne - a.sterne).map((x, i, l) => { x.platz = i && l[i - 1].punkte === x.punkte ? l[i - 1].platz : i + 1; return x; });
}
// Klassen-Chat
const chatPause = new Map();
const CHAT_DAUER = 12 * 3600e3; // Nachrichten im Klassen-Chat und im Team-Chat werden nach 12 Stunden gelöscht
function chatLoeschen() {
  const ab = Date.now() - CHAT_DAUER; let weg = 0;
  for (const o of [db, ...db.gruppen]) { const neu = o.chat.filter(m => m.zeit > ab); weg += o.chat.length - neu.length; o.chat = neu; }
  if (weg) save();
}
chatLoeschen(); setInterval(chatLoeschen, 60000).unref();
const chatVon = (k, seit) => (chatLoeschen(), db.chat).filter(m => m.klasse === k.id && m.zeit > seit).slice(-150).map(m => ({ id: m.id, name: m.name, text: m.text, zeit: m.zeit, lehrer: m.lehrer || undefined, vonId: m.vonId }));
function chatNeu(k, vonId, name, text, lehrer) {
  text = String(text || '').trim().slice(0, 300); if (!text) throw new Fehler('Bitte etwas schreiben.');
  if (!lehrer && S.grob(text)) throw new Fehler('Bitte bleiben Sie im Chat freundlich.');
  if (Date.now() - (chatPause.get(vonId) || 0) < 1500) throw new Fehler('Bitte nicht so schnell schreiben.', 429);
  chatPause.set(vonId, Date.now());
  db.chat.push({ id: id(), klasse: k.id, vonId, name, text, zeit: Date.now(), lehrer: lehrer || undefined });
  const alle = db.chat.filter(m => m.klasse === k.id); if (alle.length > 400) { const weg = new Set(alle.slice(0, alle.length - 400)); db.chat = db.chat.filter(m => !weg.has(m)); }
  save();
}
const arbeitet = new Set();

// Ein Spielzug. Gilt für einzelne Schüler, den Wettkampf und das Team.
async function aktion(v, u, was, d, lang) {
  const f = L.fall(v.basis), kiAn = v.ki && (klasseVon(u) || {}).ki;
  const muss = { sagen: 1, weiter: 1, theorien: 2, test: 3, diagnose: 3, plan: 4, check: 5, doku: 6, feedback: 7 }[was];
  if (muss !== v.schritt) throw new Fehler('Dieser Schritt ist gerade nicht dran.', 409);
  if (arbeitet.has(v.id)) throw new Fehler('Bitte kurz warten, der Kunde spricht noch.', 409);
  arbeitet.add(v.id);
  try {
    const extra = {};
    if (was === 'sagen') {
      const text = String(d.text || '').trim().slice(0, 500), s = L.spezial(v.fall);
      if (!text) throw new Fehler('Bitte etwas schreiben.');
      if (v.komm.n >= (s && s.max || 40)) throw new Fehler('Der Kunde hat keine Zeit mehr. Gehen Sie weiter zu Schritt 2.');
      const a = S.analysiere(v, f, s, text, !!d.karte, lang);
      let antwort = null, teile, tx, themen = a.themen, ki = false;
      if (kiAn) try { const r = await KI.kunde(v, f, a, text, u, lang); antwort = r.antwort; tx = r.tx; themen = a.boese ? [] : [...new Set([...a.themen, ...r.themen])]; ki = true; } catch (e) { console.error('KI:', e.message); }
      if (!antwort) { teile = S.standardAntwort(v, f, a, text, lang); antwort = teile.join(' '); } // Ersatz ohne KI
      v.verlauf.push({ von: 't', text, wer: v.user ? undefined : u.id, karte: !!d.karte || undefined, hinweis: a.hinweise.length ? a.hinweise : undefined }, { von: 'k', text: antwort, teile, tx, ki: ki || undefined });
      S.merke(v, f, a, themen);
    }
    if (was === 'weiter') { if (v.komm.n < 2) throw new Fehler('Sprechen Sie zuerst mit dem Kunden.'); S.punkteGespraech(v, f); v.schritt = 2; }
    if (was === 'theorien') S.theorien(v, f, d.wahl);
    if (was === 'test') S.test(v, f, d.i);
    if (was === 'diagnose') extra.richtig = S.diagnose(v, f, d.i);
    if (was === 'plan') S.plan(v, f, d.wahl);
    if (was === 'check') S.check(v, f, d.wahl);
    if (was === 'doku') S.doku(v, f, d, lang);
    if (was === 'feedback') { if (!kiAn) throw new Fehler('Die KI ist nicht eingeschaltet.'); if (!v.kiFeedback) try { v.kiFeedback = await KI.feedback(v, f, u, lang); save(); } catch { throw new Fehler('Die KI antwortet gerade nicht. Bitte später noch einmal versuchen.', 503); } }
    return extra;
  } catch (e) { if (e instanceof Fehler) throw e; if (e.constructor === Error) throw new Fehler(e.message); throw e; } finally { arbeitet.delete(v.id); }
}
const G = require('./gruppen')({ db, save, id, Fehler, anzeige, beste, offen, aktion, arbeitet });

// ---------- Lernportfolio (Heft) ----------
const HEFT = H.verbindung({ db, save, beste, klasseVon });
const HEFT_SEK = 10 * 3600; // aus Heft geöffnet: Anmeldung gilt nur für den Schultag (gemeinsam genutzte PCs)
const heftAlt = () => new Fehler('Der Link aus dem Lernportfolio ist abgelaufen. Bitte laden Sie die Seite dort neu.', 401);
const heftBelegt = () => new Fehler('Dieses Konto oder Ihr Lernportfolio ist schon anders verbunden. Melden Sie sich mit Ihrem eigenen Konto an oder fragen Sie Ihre Lehrkraft.', 409);
// Token eines Schülers, der gerade ein Blatt offen hat. Ohne Token in der Anfrage: null
function heftToken(d) { if (!d.heftToken) return null; const p = H.pruefe(d.heftToken); if (!p || p.role !== 'student' || !p.copy) throw heftAlt(); return p; }
// Klassen, die Heft schickt (siehe heft-klassen.js). Neue gehören dem ersten Administrator und starten wie von Hand angelegt.
const neueKlasse = x => { let c; do c = code(6); while (db.klassen.some(k => k.code === c)); db.klassen.push(Object.assign({ id: id(), code: c, lehrerIds: [], chat: true, rangliste: true, gruppen: true, themen: L.LEVEL.map(l => l.id), reihenfolge: true, ki: false }, x)); };
const KLASSEN = {
  alle: () => db.klassen,
  neu: k => neueKlasse({ name: k.name, jahr: k.jahr, heft: k.heft, lehrer: db.lehrer.find(t => t.admin).id }),
  setze: (kid, k) => Object.assign(db.klassen.find(x => x.id === kid), { name: k.name, jahr: k.jahr, heft: k.heft, archiv: k.archiv })
};
// Aus Heft anmelden: Klassenwechsel aus Heft übernehmen (Ergebnisse gehen mit, das Team nicht), Blatt merken, auch frühere Punkte melden, Sitzung anlegen
async function heftSitzung(u, d, p) { const k = p.kid && db.klassen.find(x => x.heft === p.kid && !x.archiv); if (k && u.klasse !== k.id) { G.entferne(u.id); u.klasse = k.id; } const blatt = HEFT.oeffne(u, d.heftToken, p, H.umfang(d)); await HEFT.melde(u); return sitzung('sim_s', { s: u.id, heft: blatt }, HEFT_SEK); }

async function schueler(req, res, weg, q) {
  const P = req.method === 'POST', lang = req.lang;
  const send = (res, st, o, h) => sendTx(res, st, o, h, lang);
  if (weg === 'info') return send(res, 200, { registrieren: REGISTER });
  if (P && weg === 'registrieren') {
    if (!REGISTER) throw new Fehler('Bitte melden Sie sich mit Ihrem Schul-Benutzernamen an.', 403);
    const d = await body(req), first = gross(nurBuchstaben(String(d.first || '').trim(), 30)), last = gross(nurBuchstaben(String(d.last || '').trim().toLowerCase(), 3));
    const k = db.klassen.find(x => x.code === String(d.code || '').trim().toUpperCase());
    if (!k) throw new Fehler('Diesen Klassencode gibt es nicht.');
    if (!first || !last) throw new Fehler('Bitte Vorname und den ersten Buchstaben des Nachnamens eingeben.');
    pwPruefen(d.pw);
    const p = heftToken(d); if (p && HEFT.verbunden(p.sub)) throw heftBelegt();
    const name = `${first}.${last}`;
    if (db.schueler.some(u => norm(u.login) === norm(name))) throw new Fehler(`Den Benutzernamen ${name} gibt es schon. Sind Sie das? Dann melden Sie sich an. Sonst geben Sie bitte die ersten zwei Buchstaben des Nachnamens ein.`, 409);
    const u = Object.assign({ id: id(), klasse: k.id, first, last, login: name, seit: Date.now() }, hash(d.pw));
    db.schueler.push(u); save(); if (p) HEFT.verbinde(u, p.sub);
    return send(res, 200, { login: u.login }, p ? await heftSitzung(u, d, p) : sitzung('sim_s', { s: u.id }));
  }
  if (P && weg === 'anmelden') { const d = await body(req); const u = await anmeldenMitLdap('schueler', norm(d.login), d.pw), p = heftToken(d); if (p && !HEFT.verbinde(u, p.sub)) throw heftBelegt(); return send(res, 200, { login: u.login }, p ? await heftSitzung(u, d, p) : sitzung('sim_s', { s: u.id })); }
  // Aus Heft geöffnet: Verbundene Schüler sind sofort angemeldet, die anderen melden sich einmal an
  if (P && weg === 'heft/klassen') { const r = await HK.empfange(req, H.secret, KLASSEN); save(); return sendRoh(res, r.status, r.antwort); }
  if (P && weg === 'heft') {
    if (!H.an) throw new Fehler('Das Spiel ist noch nicht mit dem Lernportfolio verbunden. Bitte fragen Sie Ihre Lehrkraft.', 503);
    const d = await body(req), p = H.pruefe(d.heftToken); if (!p) throw heftAlt();
    if (!H.faelleVon(H.umfang(d)).length) throw new Fehler('Zu diesem Link gibt es keinen Fall. Bitte fragen Sie Ihre Lehrkraft.');
    if (p.role === 'teacher') {
      db.versuche = db.versuche.filter(v => !(String(v.user).startsWith('v-') && v.beginn < Date.now() - 864e5));
      return send(res, 200, { ok: true, lehrkraft: true }, sitzung('sim_s', { v: { id: 'v-' + p.sub, first: String(p.name || 'Lehrkraft').slice(0, 30), umfang: H.umfang(d) } }, HEFT_SEK));
    }
    if (p.role !== 'student' || !p.copy) throw heftAlt();
    delete db.sitzungen[cookies(req).sim_s]; save(); // nie die Anmeldung eines anderen Schülers an diesem PC übernehmen: Das Token entscheidet
    const u = HEFT.verbunden(p.sub); if (!u || !klasseVon(u)) return send(res, 200, { verbinden: true }, { 'Set-Cookie': 'sim_s=; Path=/; Max-Age=0' });
    return send(res, 200, { ok: true }, await heftSitzung(u, d, p));
  }
  if (P && weg === 'abmelden') return abmelden(req, res, 'sim_s');
  const si = wer(req, 'sim_s'), u = si && (si.v ? { id: si.v.id, klasse: VORSCHAU.id, first: si.v.first, last: '', login: si.v.first, vorschau: si.v.umfang } : db.schueler.find(x => x.id === si.s));
  if (!u || !klasseVon(u)) throw new Fehler('Bitte anmelden.', 401);
  if (weg === 'karte') return send(res, 200, karte(u, si.heft));
  if (weg === 'rangliste') { if (!klasseVon(u).rangliste) throw new Fehler('Nicht gefunden.', 404); return send(res, 200, { ich: u.id, liste: rangliste(klasseVon(u)) }); }
  if (weg === 'chat') {
    const k = klasseVon(u); if (!k.chat) throw new Fehler('Der Chat ist ausgeschaltet.', 403);
    if (P) chatNeu(k, u.id, anzeige(u), (await body(req)).text);
    return sendRoh(res, 200, { ich: u.id, nachrichten: chatVon(k, Number(q.get('seit')) || 0) });
  }
  if (weg === 'gruppen' || weg.startsWith('gruppe/')) { const k = klasseVon(u); return send(res, 200, await G.anfrage(u, k, weg, P, P ? await body(req) : {}, q, lang, !!(k.ki && KI.bereit()))); }
  if (P && weg === 'start') {
    const { fall } = await body(req); if (!L.FOLGE.includes(fall)) throw new Fehler('Diesen Fall gibt es nicht.', 404);
    if (!offen(klasseVon(u), beste(u.id), fall, u)) throw new Fehler('Dieser Fall ist noch nicht freigeschaltet.', 403);
    const gr = G.meine(u.id); if (gr && gr.status === 'spiel' && gr.art === 'duell' && gr.fall === fall) throw new Fehler('Diesen Fall spielen Sie gerade im Wettkampf.', 409);
    db.versuche = db.versuche.filter(v => !(v.user === u.id && v.fall === fall && v.schritt < 7 && !v.gruppe)); // offener Versuch wird ersetzt
    const v = S.neu(fall, crypto.randomBytes(6).toString('hex'), id()); v.user = u.id; v.ki = klasseVon(u).ki && KI.bereit();
    db.versuche.push(v); save(); return send(res, 200, { id: v.id });
  }
  const m = weg.match(/^versuch\/([0-9a-f]{16})(?:\/([a-z]+))?$/);
  const v = m && db.versuche.find(x => x.id === m[1] && G.darf(x, u.id));
  if (!v) throw new Fehler('Diesen Versuch gibt es nicht.', 404);
  const f = L.fall(v.basis), was = m[2];
  if (!was) return send(res, 200, v.user && G.laeuft(v) ? G.ohneLoesung(S.zeige(v, f)) : S.zeige(v, f));
  if (!P) throw new Fehler('Nicht erlaubt.', 405);
  const d = await body(req), g = G.gruppeVon(v);
  if (g && !v.user) { await G.teamAktion(g, v, u, was, d, lang); return send(res, 200, { ok: true }); }
  if (g && was !== 'feedback' && !G.laeuft(v)) throw new Fehler('Der Wettkampf ist beendet.', 409);
  const extra = await aktion(v, u, was, d, lang); save();
  if (v.schritt === 7 && was === 'doku') { await HEFT.melde(u); extra.heft = HEFT.zeige(u, si.heft); }
  const o = Object.assign(S.zeige(v, f), extra); return send(res, 200, g && G.laeuft(v) ? G.ohneLoesung(o) : o);
}
// ---------- Lehrkräfte ----------
const meine = t => db.klassen.filter(k => t.admin || k.lehrer === t.id || k.lehrerIds.includes(t.id));
const lehrerIds = (l, besitzer) => [...new Set((Array.isArray(l) ? l : []).filter(x => x !== besitzer && db.lehrer.some(t => t.id === x)))];
const jahrOk = j => { j = String(j || '').trim(); if (!/^\d{4}\/\d{4}$/.test(j)) throw new Fehler('Bitte das Schuljahr so eingeben: 2026/2027'); return j; };
async function lehrer(req, res, weg, q) {
  const P = req.method === 'POST';
  if (P && weg === 'anmelden') { const d = await body(req); const t = await anmeldenMitLdap('lehrer', norm(d.login), d.pw); return send(res, 200, { ok: true }, sitzung('sim_l', { l: t.id })); }
  if (P && weg === 'abmelden') return abmelden(req, res, 'sim_l');
  const si = wer(req, 'sim_l'), t = si && db.lehrer.find(x => x.id === si.l);
  if (!t) throw new Fehler('Bitte anmelden.', 401);
  if (P && weg === 'passwort') {
    if (t.ldap) throw new Fehler('Ihr Passwort wird zentral verwaltet. Bitte in LLDAP ändern.');
    const d = await body(req); if (!pwOk(d.alt || '', t)) throw new Fehler('Das alte Passwort ist falsch.'); pwPruefen(d.neu);
    if (String(d.neu) === String(d.alt)) throw new Fehler('Bitte ein anderes Passwort wählen.');
    Object.assign(t, hash(d.neu), { muss: false }); save(); return send(res, 200, { ok: true });
  }
  if (t.muss && !t.ldap) throw new Fehler('PASSWORT_AENDERN', 403);
  const klasse = x => { const k = meine(t).find(y => y.id === x); if (!k) throw new Fehler('Klasse nicht gefunden.', 404); return k; };
  const kind = x => { const u = db.schueler.find(y => y.id === x); if (!u) throw new Fehler('Schüler nicht gefunden.', 404); klasse(u.klasse); return u; };
  const admin = () => { if (!t.admin) throw new Fehler('Nur für Administratoren.', 403); };

  if (weg === 'start') return send(res, 200, { id: t.id, name: t.name, admin: t.admin, ldap: !!t.ldap, jahr: schuljahr(), ki: KI.info(), level: L.LEVEL.map(l => ({ id: l.id, titel: l.titel })),
    klassen: meine(t).map(k => ({ id: k.id, name: k.name, jahr: k.jahr, archiv: !!k.archiv, heft: !!k.heft, chat: k.chat, rangliste: k.rangliste, gruppen: k.gruppen, lehrerIds: k.lehrerIds, besitzer: k.lehrer, code: k.code, themen: k.themen, reihenfolge: k.reihenfolge, ki: k.ki, anzahl: db.schueler.filter(u => u.klasse === k.id).length, lehrer: (db.lehrer.find(x => x.id === k.lehrer) || {}).name })),
    lehrer: db.lehrer.map(x => ({ id: x.id, name: x.name, login: t.admin ? x.login : undefined, admin: x.admin, ldap: !!x.ldap })) });
  if (weg === 'klasse' && !P) {
    const k = klasse(q.get('id')), us = db.schueler.filter(u => u.klasse === k.id).sort((a, b) => a.first.localeCompare(b.first, 'de') || a.last.localeCompare(b.last, 'de'));
    return send(res, 200, { id: k.id, name: `${k.name} ${k.jahr}`, themen: L.LEVEL.map(l => ({ titel: l.titel, n: L.FOLGE.filter(x => L.levelVon(x) === l.id).length })), faelle: L.FOLGE.map(x => ({ id: x, titel: L.titelVon(x) })), schueler: us.map(u => ({ id: u.id, name: anzeige(u), login: u.login, ldap: !!u.ldap, beste: beste(u.id) })) });
  }
  if (weg === 'schueler') {
    const u = kind(q.get('id'));
    return send(res, 200, { id: u.id, name: anzeige(u), ldap: !!u.ldap, heft: !!u.heft, versuche: fertige(u.id).sort((a, b) => b.ende - a.ende).map(v => ({ wettkampf: !!v.gruppe, ende: v.ende, eigen: v.komm.eigen, n: v.komm.n, fallTitel: L.titelVon(v.fall), ...S.zeige(v, L.fall(v.basis)) })) });
  }
  if (weg === 'gruppen' && !P) { const k = klasse(q.get('id')); return send(res, 200, { name: `${k.name} ${k.jahr}`, gruppen: G.fuerLehrer(k) }); }
  if (weg === 'chat' && !P) { const k = klasse(q.get('id')); return send(res, 200, { name: `${k.name} ${k.jahr}`, nachrichten: chatVon(k, 0) }); }
  if (weg === 'csv') {
    const k = klasse(q.get('id')), z = x => { let s = String(x ?? ''); if (/^[=+\-@\t]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const zeilen = [['Name', 'Benutzername', ...L.FOLGE.flatMap(x => [`${L.titelVon(x)} (bestes)`, `${L.titelVon(x)} (erster Versuch)`]), 'Gelöst', 'Durchschnitt']];
    for (const u of db.schueler.filter(u => u.klasse === k.id)) { const b = beste(u.id), w = L.FOLGE.map(x => b[x] ? b[x].summe : ''), da = w.filter(x => x !== ''); zeilen.push([anzeige(u), u.login, ...L.FOLGE.flatMap(x => b[x] ? [b[x].summe, b[x].erste] : ['', '']), da.filter(x => x >= S.GRENZE).length, da.length ? String(Math.round(da.reduce((a, c) => a + c, 0) / da.length)) : '']); }
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="Support-Simulator_${k.name.replace(/[^\w.-]+/g, '_')}.csv"` });
    return res.end('\ufeff' + zeilen.map(r => r.map(z).join(';')).join('\r\n'));
  }
  if (!P) throw new Fehler('Nicht gefunden.', 404);
  const d = await body(req);
  if (weg === 'klasse/neu') {
    const name = String(d.name || '').trim().slice(0, 40); if (!name) throw new Fehler('Bitte einen Namen eingeben.');
    const jahr = jahrOk(d.jahr);
    if (db.klassen.some(k => norm(k.name) === norm(name) && k.jahr === jahr)) throw new Fehler('Diese Klasse gibt es in dem Schuljahr schon. Eine zugeordnete Lehrkraft kann Sie eintragen.');
    neueKlasse({ name, jahr, lehrer: t.id, lehrerIds: lehrerIds(d.lehrerIds, t.id) });
  } else if (weg === 'klasse/aendern') {
    const k = klasse(d.id);
    if (Array.isArray(d.themen)) k.themen = L.LEVEL.map(l => l.id).filter(x => d.themen.includes(x));
    if (typeof d.reihenfolge === 'boolean') k.reihenfolge = d.reihenfolge;
    for (const x of ['ki', 'chat', 'rangliste', 'gruppen']) if (typeof d[x] === 'boolean') k[x] = d[x];
    if (d.name !== undefined || d.jahr !== undefined) {
      const name = String(d.name ?? k.name).trim().slice(0, 40), jahr = jahrOk(d.jahr ?? k.jahr); if (!name) throw new Fehler('Bitte einen Namen eingeben.');
      if (db.klassen.some(x => x !== k && norm(x.name) === norm(name) && x.jahr === jahr)) throw new Fehler('Diese Klasse gibt es in dem Schuljahr schon.');
      k.name = name; k.jahr = jahr;
    }
    if (Array.isArray(d.lehrerIds)) { k.lehrerIds = lehrerIds(d.lehrerIds, k.lehrer); if (!t.admin && k.lehrer !== t.id && !k.lehrerIds.includes(t.id)) k.lehrerIds.push(t.id); }
    if (d.neuerCode) { let c; do c = code(6); while (db.klassen.some(x => x.code === c)); k.code = c; }
  } else if (weg === 'klasse/loeschen') {
    const k = klasse(d.id), us = new Set(db.schueler.filter(u => u.klasse === k.id).map(u => u.id));
    if (!t.admin && k.lehrer !== t.id) throw new Fehler('Nur die anlegende Lehrkraft oder ein Administrator kann die Klasse löschen.', 403);
    if (norm(d.name) !== norm(k.name)) throw new Fehler('Der Klassenname stimmt nicht überein.');
    db.klassen = db.klassen.filter(x => x !== k); db.schueler = db.schueler.filter(u => !us.has(u.id)); for (const g of db.gruppen.filter(g => g.klasse === k.id)) G.loesche(g); db.versuche = db.versuche.filter(v => !us.has(v.user)); db.chat = db.chat.filter(m => m.klasse !== k.id);
    for (const [x, s] of Object.entries(db.sitzungen)) if (us.has(s.s)) delete db.sitzungen[x];
  } else if (weg === 'schueler/passwort') {
    const u = kind(d.id); if (u.ldap) throw new Fehler('Dieses Konto wird über LLDAP verwaltet. Das Passwort dort zurücksetzen.');
    const pw = code(8); Object.assign(u, hash(pw)); save(); return send(res, 200, { pw });
  } else if (weg === 'schueler/heft') { HEFT.trenne(kind(d.id)); // Verbindung zum Lernportfolio lösen
  } else if (weg === 'schueler/loeschen') {
    const u = kind(d.id); db.schueler = db.schueler.filter(x => x !== u); db.versuche = db.versuche.filter(v => v.user !== u.id); G.entferne(u.id);
  } else if (weg === 'gruppe/loeschen') { const k = klasse(d.id), g = db.gruppen.find(x => x.id === d.gruppe && x.klasse === k.id); if (g) G.loesche(g);
  } else if (weg === 'chat/neu') { chatNeu(klasse(d.id), t.id, t.name, d.text, true);
  } else if (weg === 'chat/loeschen') { const k = klasse(d.id); db.chat = db.chat.filter(m => !(m.klasse === k.id && (d.alle || m.id === d.nachricht)));
  } else if (weg === 'lehrer/neu') {
    admin(); const l = String(d.login || '').trim().slice(0, 40), name = String(d.name || '').trim().slice(0, 60); if (!l || !name) throw new Fehler('Bitte Name und Benutzername eingeben.');
    if (db.lehrer.some(x => norm(x.login) === norm(l))) throw new Fehler('Diesen Benutzernamen gibt es schon.');
    pwPruefen(d.pw); db.lehrer.push(Object.assign({ id: id(), name, login: l, admin: !!d.admin, muss: true }, hash(d.pw)));
  } else if (weg === 'lehrer/passwort' || weg === 'lehrer/admin') {
    admin(); const x = db.lehrer.find(y => y.id === d.id); if (!x) throw new Fehler('Lehrkraft nicht gefunden.', 404);
    if (x.id === t.id) throw new Fehler('Das geht nicht beim eigenen Konto.');
    if (weg === 'lehrer/admin') x.admin = !x.admin; else { if (x.ldap) throw new Fehler('Dieses Konto wird über LLDAP verwaltet. Das Passwort dort zurücksetzen.'); const pw = code(8); Object.assign(x, hash(pw), { muss: true }); save(); return send(res, 200, { pw }); }
  } else if (weg === 'lehrer/loeschen') {
    admin(); if (d.id === t.id) throw new Fehler('Das eigene Konto kann nicht gelöscht werden.');
    for (const k of db.klassen) { if (k.lehrer === d.id) k.lehrer = t.id; k.lehrerIds = k.lehrerIds.filter(x => x !== d.id && x !== k.lehrer); } db.lehrer = db.lehrer.filter(x => x.id !== d.id);
  } else if (weg === 'ki/test') {
    try { const t0 = Date.now(); const a = await KI.chat([{ role: 'system', content: 'Du bist ein Kunde am Telefon. Antworte mit einem kurzen deutschen Satz.' }, { role: 'user', content: 'Guten Tag, wie kann ich Ihnen helfen?' }], { max: 100 }); return send(res, 200, { antwort: a.slice(0, 400), ms: Date.now() - t0 }); }
    catch (e) { throw new Fehler('KI-Test fehlgeschlagen: ' + (e.cause && e.cause.code ? e.cause.code + ' ' : '') + e.message, 502); }
  } else throw new Fehler('Nicht gefunden.', 404);
  save(); send(res, 200, { ok: true });
}

// ---------- Dateien ----------
const TYP = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
function datei(req, res, p) {
  const name = { '/': 'index.html', '/admin': 'admin.html', '/admin/': 'admin.html' }[p] || path.basename(p), ziel = path.join(PUB, name);
  if (!TYP[path.extname(name)] || !fs.existsSync(ziel)) { res.writeHead(404); return res.end('Nicht gefunden'); }
  res.writeHead(200, { 'Content-Type': TYP[path.extname(name)], 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors " + (name === 'index.html' ? H.rahmen(req.headers.host) : "'self'") });
  res.end(fs.readFileSync(ziel));
}
http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'), p = decodeURIComponent(url.pathname);
    if (p === '/health') return send(res, 200, { ok: true });
    req.lang = T.SPRACHEN.includes(req.headers['x-sprache']) ? req.headers['x-sprache'] : 'de';
    if (p === '/texte.js') { res.writeHead(200, { 'Content-Type': TYP['.js'], 'Cache-Control': 'no-cache' }); return res.end(T.browser); }
    if (p.startsWith('/api/lehrer/')) return await lehrer(req, res, p.slice(12), url.searchParams);
    if (p.startsWith('/api/')) return await schueler(req, res, p.slice(5), url.searchParams);
    datei(req, res, p);
  } catch (e) { if (res.headersSent) return res.end(); if (!(e instanceof Fehler)) console.error(e); sendTx(res, e.status || 500, { fehler: e instanceof Fehler ? e.message : 'Interner Fehler. Bitte noch einmal versuchen.' }, {}, req.lang); }
}).listen(PORT, () => console.log(`Support-Simulator läuft auf Port ${PORT}. KI: ${KI.bereit() ? KI.info().modell : 'aus'}`));
