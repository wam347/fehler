// Anbindung ans Lernportfolio (Heft, Repo wam347/heft, Anleitung dort in WEBAPPS.md).
// Heft öffnet das Spiel im Rahmen mit ?heft_token=<JWT>. Das Token sagt, welcher Schüler welches Blatt öffnet.
// Beim ersten Mal meldet sich der Schüler einmal hier an, danach ist sein Konto mit Heft verbunden.
// Den Punktestand meldet der Server signiert zurück; in Heft zählt das beste Ergebnis.
'use strict';
const crypto = require('crypto'), L = require('./levels'), S = require('./spiel');

const SECRET = String(process.env.HEFT_SECRET || '').trim();
const HEFT_URL = String(process.env.HEFT_URL || '').trim().replace(/\/+$/, '');
const JE_FALL = 10;        // Heft zählt Punkte aller Blätter zusammen: 100 Punkte im Spiel sind 10 Punkte in Heft
const NACHFRIST = 2 * 3600; // Heft nimmt Ergebnisse noch 2 Stunden nach Ablauf des Tokens an
const ABBRUCH = 4000;      // Abbruch einer Meldung, danach übernimmt die Wiederholung
const WARTEN = 1500;       // so lange wartet ein Spielzug höchstens auf Heft
const NOCHMAL = Number(process.env.HEFT_RETRY_MS) || 60000;

const hmac = t => crypto.createHmac('sha256', SECRET).update(t);
const jetzt = () => Date.now() / 1000;
const rund = x => Math.round(x * 10) / 10;
const komma = x => String(x).replace('.', ',');

/** Prüft das Token aus Heft; null = ungültig oder abgelaufen. */
function pruefe(token) {
  const t = String(token || '').split('.');
  if (!SECRET || t.length !== 3) return null;
  const soll = hmac(`${t[0]}.${t[1]}`).digest(), ist = Buffer.from(t[2], 'base64url');
  if (ist.length !== soll.length || !crypto.timingSafeEqual(ist, soll)) return null;
  try { const p = JSON.parse(Buffer.from(t[1], 'base64url').toString('utf8')); return p && p.sub && p.exp > jetzt() ? p : null; } catch { return null; }
}

/** Wer darf das Spiel in einem Rahmen zeigen? Heft läuft unter derselben Hauptdomain (sonst gehen dort auch keine Cookies). */
function rahmen(host) {
  if (!SECRET) return "'self'";
  if (/^https?:\/\/[^\s;,]+$/.test(HEFT_URL)) return `'self' ${new URL(HEFT_URL).origin}`;
  const m = String(host || '').toLowerCase().match(/^[a-z0-9-]+\.((?:[a-z0-9-]+\.)+[a-z]{2,})(?::\d+)?$/);
  return m ? `'self' https://*.${m[1]}` : "'self'";
}

// ---------- Welche Fälle gehören zum Blatt? ----------
// Aus der Adresse der .webapp-Datei: ?level=7100, ?fall=7100-1,7100-2, dazu &anzahl=1 (so viele gelöste Fälle reichen). Ohne Angabe alle.
const liste = x => String(x || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 60);
const umfang = d => ({ level: liste(d.level), fall: liste(d.fall), anzahl: Math.max(0, Math.min(99, parseInt(d.anzahl, 10) || 0)) });
const faelleVon = u => !u.level.length && !u.fall.length ? L.FOLGE : L.FOLGE.filter(x => u.level.includes(L.levelVon(x)) || u.fall.includes(x));

function verbindung({ db, save, beste, klasseVon }) {
  // ---------- Punkte eines Schülers ----------
  function ergebnis(u, um) {
    const b = beste(u.id), themen = (klasseVon(u) || { themen: [] }).themen;
    // Nicht freigegebene Themen zählen nicht zur Höchstpunktzahl
    let z = faelleVon(um).map(id => ({ id, b: b[id] })).filter(x => x.b || themen.includes(L.levelVon(x.id)));
    let soll = z.length;
    if (um.anzahl && um.anzahl < soll) { soll = um.anzahl; z = z.filter(x => x.b).sort((a, c) => c.b.summe - a.b.summe).slice(0, soll); }
    const geloest = z.filter(x => x.b && x.b.summe >= S.GRENZE).length;
    return {
      score: rund(z.reduce((n, x) => n + (x.b ? x.b.summe / 100 * JE_FALL : 0), 0)), maxScore: soll * JE_FALL, done: soll > 0 && geloest >= soll,
      details: z.map(({ id, b: x }, i) => ({ nr: i + 1, frage: L.titelVon(id), antwort: !x ? 'offen' : x.summe >= S.GRENZE ? `gelöst mit ${x.summe} von 100 Punkten` : `noch nicht gelöst, ${x.summe} von 100 Punkten`,
        richtig: x && x.summe >= S.GRENZE ? true : null, punkte: `${komma(x ? rund(x.summe / 100 * JE_FALL) : 0)}/${JE_FALL}` })),
    };
  }

  // ---------- Konto verbinden ----------
  const verbunden = sub => db.schueler.find(u => u.heft && u.heft.sub === sub) || null;
  /** false = eines der beiden Konten ist schon anders verbunden */
  function verbinde(u, sub) {
    const anderer = verbunden(sub);
    if (anderer && anderer !== u || u.heft && u.heft.sub !== sub) return false;
    if (!u.heft) { u.heft = { sub, blaetter: {} }; save(); }
    return true;
  }
  function trenne(u) { delete u.heft; for (const [t, s] of Object.entries(db.sitzungen)) if (s.s === u.id && s.heft) delete db.sitzungen[t]; }

  /** Merkt sich das geöffnete Blatt für die Rückmeldung und gibt seinen Schlüssel zurück. */
  function oeffne(u, token, p, um) {
    const k = String(p.copy), alt = u.heft.blaetter[k] || {};
    u.heft.blaetter[k] = { token, ret: String(p.ret), exp: p.exp, umfang: um, gesendet: alt.gesendet || '', zeit: alt.zeit || 0, fehler: false };
    save(); return k;
  }

  // ---------- Ergebnis melden ----------
  async function sende(u, k) {
    const blatt = u.heft && u.heft.blaetter[k]; if (!blatt) return;
    if (blatt.exp + NACHFRIST < jetzt()) { delete u.heft.blaetter[k]; save(); return; }
    const e = ergebnis(u, blatt.umfang), text = JSON.stringify(e);
    if (!e.score || blatt.gesendet === text) return; // nur geöffnet, nichts gespielt: in Heft bleibt das Blatt ohne Punkte
    const roh = JSON.stringify({ token: blatt.token, ...e }); let status = 0, info = '';
    try {
      const r = await fetch(blatt.ret, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(ABBRUCH), body: roh, headers: { 'Content-Type': 'application/json', 'X-Heft-Signature': 'sha256=' + hmac(roh).digest('hex') } });
      status = r.status; if (!r.ok) info = (await r.text().catch(() => '')).slice(0, 200);
    } catch (f) { info = f.cause && f.cause.message || f.message; }
    if (status >= 200 && status < 300) Object.assign(blatt, { gesendet: text, zeit: Date.now(), fehler: false });
    else {
      console.warn(`Heft: Ergebnis nicht übertragen (${status || 'keine Verbindung'}): ${info}`); blatt.fehler = true;
      // Blatt gelöscht oder Token abgelaufen: nicht weiter versuchen. Beim nächsten Öffnen aus Heft kommt ein neues Token.
      if ([401, 404].includes(status)) blatt.exp = 0;
    }
    save();
  }
  const sicher = (u, k) => sende(u, k).catch(e => console.error('Heft:', e));
  /** Meldet den Stand aller offenen Blätter. Wirft nie und hält das Spiel nicht auf, wenn Heft langsam ist. */
  async function melde(u) {
    const k = SECRET && u.heft ? Object.keys(u.heft.blaetter) : []; if (!k.length) return;
    let t; await Promise.race([Promise.all(k.map(x => sicher(u, x))), new Promise(r => { t = setTimeout(r, WARTEN); })]); clearTimeout(t);
  }
  // Fehlgeschlagene Meldungen wiederholen, abgelaufene Blätter (mit Token) löschen
  if (SECRET) setInterval(() => { for (const u of db.schueler) for (const [k, b] of Object.entries(u.heft && u.heft.blaetter || {})) if (b.fehler || b.exp + NACHFRIST < jetzt()) sicher(u, k); }, NOCHMAL).unref();

  /** Anzeige im Spiel: Punkte des Blatts, aus dem der Schüler kommt. */
  function zeige(u, k) {
    // Vorschau einer Lehrkraft: gleiche Anzeige, aber es wird nichts übertragen
    const b = u.vorschau ? { umfang: u.vorschau, zeit: 0, fehler: false } : k && u.heft && u.heft.blaetter[k]; if (!b) return null;
    const e = ergebnis(u, b.umfang), f = faelleVon(b.umfang), beste_ = beste(u.id), themen = (klasseVon(u) || { themen: [] }).themen;
    return { punkte: e.score, max: e.maxScore, fertig: e.done, zeit: b.zeit, fehler: b.fehler, faelle: f.length < L.FOLGE.length ? f : null, anzahl: b.umfang.anzahl && b.umfang.anzahl < f.length ? b.umfang.anzahl : 0,
      offen: e.done ? [] : f.filter(x => themen.includes(L.levelVon(x)) && !(beste_[x] && beste_[x].summe >= S.GRENZE)) }; // hier geht es aus Heft direkt weiter
  }
  /** Gehört der Fall zu einem Blatt, das der Schüler heute geöffnet hat? Dann gilt die feste Reihenfolge für ihn nicht. */
  const imBlatt = (u, fall) => Object.values(u && u.heft && u.heft.blaetter || {}).some(b => (b.umfang.level.length || b.umfang.fall.length) && faelleVon(b.umfang).includes(fall));
  return { verbunden, verbinde, trenne, oeffne, melde, zeige, imBlatt };
}
module.exports = { an: !!SECRET, secret: SECRET, pruefe, rahmen, umfang, faelleVon, verbindung };
