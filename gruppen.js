// Arbeitsgruppen: Team-Modus (ein Ticket gemeinsam) und Wettkampf (alle gleichzeitig am selben Fall)
'use strict';
const crypto = require('crypto'), L = require('./levels'), S = require('./spiel');
const GROESSE = { team: 5, duell: 8 }, AKTIV = 15000, PAUSE = 30000, ZEITEN = [0, 10, 15, 20, 30, 45];
const FELDER = ['problem', 'ursache', 'massnahmen', 'teile', 'zeit', 'erklaerung'];
// Das beschließt das Team gemeinsam, erst dann wird es ausgeführt
const VORSCHLAG = { weiter: '{0} möchte das Gespräch beenden.', theorien: '{0} möchte diese Theorien festlegen.', diagnose: '{0} schlägt diese Ursache vor:', plan: '{0} möchte diesen Plan umsetzen.', check: '{0} möchte die Prüfung abschließen.', doku: '{0} möchte das Ticket abschließen.' };
const satz = (t, n) => t.replace('{0}', n);

module.exports = ({ db, save, id, Fehler, anzeige, beste, offen, aktion, arbeitet, uhr = Date.now }) => {
  db.gruppen = db.gruppen || [];
  const START = uhr(), gesehen = new Map(), tippt = new Map();
  const nutzer = x => db.schueler.find(u => u.id === x), name = x => { const u = nutzer(x); return u ? anzeige(u) : '?'; };
  const zuletzt = (g, x) => gesehen.get(g.id + x) || START;
  const drin = g => g.mitglieder.filter(x => !g.raus.includes(x));
  const aktive = g => drin(g).filter(x => uhr() - zuletzt(g, x) < AKTIV);
  const versuch = g => db.versuche.find(v => v.id === g.versuch);
  const duelle = g => db.versuche.filter(v => v.gruppe === g.id);
  const meine = uid => db.gruppen.find(g => g.status !== 'fertig' && drin(g).includes(uid));
  const beitrag = (g, uid, was) => { const b = g.beitrag[uid] = g.beitrag[uid] || {}; b[was] = (b[was] || 0) + 1; };
  const melde = (g, text, gut) => { g.meldung = { nr: (g.meldung ? g.meldung.nr : 0) + 1, text, gut: !!gut }; };
  const beende = g => { g.status = 'fertig'; g.ende = uhr(); g.vorschlag = null; g.wahl = []; };
  const loesche = g => { db.gruppen = db.gruppen.filter(x => x !== g); db.versuche = db.versuche.filter(v => !(v.gruppe === g.id && !v.user)); for (const x of g.mitglieder) gesehen.delete(g.id + x); };
  const restzeit = g => g.art === 'duell' && g.limit ? g.beginn + g.limit * 60000 - uhr() : null;

  // Zeit abgelaufen, alle fertig, Leitung weg, vergessene Gruppen
  function pruefe(g) {
    const vorher = g.status + g.leiter, da = drin(g), akt = aktive(g);
    if (g.status === 'fertig') return;
    if (!da.length) { if (g.status === 'warten') loesche(g); else beende(g); save(); return; }
    const ruhe = uhr() - Math.max(...da.map(x => zuletzt(g, x)));
    if (g.status === 'warten' && ruhe > 10 * 60000) { loesche(g); save(); return; }
    if (g.status === 'spiel' && ruhe > 3 * 3600000) beende(g);
    if (!da.includes(g.leiter) || (uhr() - zuletzt(g, g.leiter) > PAUSE && akt.length)) g.leiter = akt[0] || da[0];
    if (g.status === 'spiel' && g.art === 'duell') {
      const rest = restzeit(g), vs = duelle(g);
      if ((rest !== null && rest <= 0) || da.every(x => vs.some(v => v.user === x && v.schritt === 7))) beende(g);
    }
    if (vorher !== g.status + g.leiter) save();
  }
  const pruefeAlle = k => db.gruppen.filter(g => g.klasse === k.id).forEach(pruefe);

  // ---------- Team: gemeinsame Beschlüsse ----------
  async function beschluss(g) {
    const p = g.vorschlag, v = versuch(g); if (!p || !v || arbeitet.has(v.id)) return;
    if (!aktive(g).every(x => p.ja.includes(x))) return;
    g.vorschlag = null; const u = nutzer(p.von); if (!u) return;
    try { const r = await aktion(v, u, p.was, p.d, p.lang); g.wahl = []; if (p.was === 'diagnose') melde(g, r.richtig ? 'Richtig! Das ist die Ursache.' : 'Das ist nicht die Ursache. Testen Sie weiter oder stellen Sie eine neue Theorie auf.', r.richtig); }
    catch (e) { melde(g, e.message); }
    if (v.schritt === 7) beende(g);
    save();
  }
  // Damit alle mitmachen: nach einer Frage oder einem Test ist zuerst jemand anderes dran
  const dran = (g, v, uid) => v.zuletztWer !== uid || aktive(g).filter(x => x !== uid).length === 0 || uhr() - v.zuletztZeit > PAUSE;
  async function teamAktion(g, v, u, was, d, lang) {
    const mit = Object.assign({ weitere: g.mitglieder.filter(x => x !== u.id).map(nutzer).filter(Boolean).map(x => ({ first: x.first, last: x.last })) }, u);
    if (was === 'feedback') { await aktion(v, mit, was, d, lang); return; }
    if (g.status !== 'spiel' || !drin(g).includes(u.id)) throw new Fehler('Dieser Schritt ist gerade nicht dran.', 409);
    gesehen.set(g.id + u.id, uhr());
    if (was === 'sagen' || was === 'test') {
      if (!dran(g, v, u.id)) throw new Fehler('Jetzt ist jemand anderes aus dem Team dran. Nach 30 Sekunden dürfen Sie wieder.', 409);
      if (was === 'sagen') tippt.set(v.id, { wer: u.id, text: String(d.text || '').trim().slice(0, 500) });
      const n = v.tests.length;
      try { await aktion(v, mit, was, d, lang); } finally { tippt.delete(v.id); }
      if (was === 'sagen' || v.tests.length > n) { v.zuletztWer = u.id; v.zuletztZeit = uhr(); beitrag(g, u.id, was); }
      g.vorschlag = null; save(); return;
    }
    if (g.vorschlag) throw new Fehler('Es gibt schon einen Vorschlag. Bitte zuerst abstimmen.', 409);
    if (was === 'doku') d = Object.fromEntries(FELDER.map(f => [f, (g.entwurf[f] || {}).text || '']));
    else if (was === 'diagnose') d = { i: Number(d.i) }; else d = { wahl: [...g.wahl] };
    await aktion(structuredClone(v), u, was, d, lang); // Probelauf: ungültige Vorschläge gleich ablehnen
    g.vorschlag = { was, d, von: u.id, ja: [u.id], lang }; beitrag(g, u.id, 'vorschlag');
    await beschluss(g); save();
  }

  // ---------- Ansicht ----------
  function tabelle(g) {
    const vs = duelle(g);
    const l = g.mitglieder.filter(nutzer).map(x => { const v = vs.find(y => y.user === x), fertig = !!v && v.schritt === 7;
      return { id: x, name: name(x), raus: g.raus.includes(x), schritt: v ? Math.min(6, v.schritt) : 0, fertig, punkte: v ? fertig ? v.summe : Math.round(Object.values(v.punkte).reduce((a, b) => a + b, 0)) : 0, sterne: fertig ? v.sterne : 0, dauer: fertig ? Math.round((v.ende - g.beginn) / 1000) : null }; });
    l.sort((a, b) => a.raus - b.raus || b.punkte - a.punkte || b.fertig - a.fertig || (a.dauer ?? 1e9) - (b.dauer ?? 1e9));
    l.forEach((x, i) => { const y = l[i - 1]; x.platz = y && y.punkte === x.punkte && y.fertig === x.fertig && y.dauer === x.dauer && y.raus === x.raus ? y.platz : i + 1; });
    return l;
  }
  function ansicht(g, uid) {
    const o = { id: g.id, art: g.art, status: g.status, ich: uid, leiter: g.leiter, leiterName: name(g.leiter), fall: g.fall, titel: g.fall === 'zufall' ? null : L.titelVon(g.fall), limit: g.limit, max: GROESSE[g.art], meldung: g.meldung || null };
    const akt = aktive(g), fertig = g.status === 'fertig';
    if (g.weiter) { const w = db.gruppen.find(x => x.id === g.weiter && x.status === 'warten'); if (w) o.weiter = w.id; }
    if (g.status === 'warten' || g.art === 'team') o.leute = (g.status === 'warten' ? g.mitglieder : g.mitglieder.filter(x => fertig || !g.raus.includes(x))).filter(nutzer).map(x => ({ id: x, name: name(x), aktiv: fertig || akt.includes(x), ja: !!g.vorschlag && g.vorschlag.ja.includes(x), beitrag: fertig ? g.beitrag[x] || {} : undefined }));
    if (g.status === 'warten') return o;
    if (g.art === 'duell') { o.tabelle = tabelle(g); o.mein = (duelle(g).find(v => v.user === uid) || {}).id; return o; }
    const v = versuch(g), f = L.fall(v.basis);
    o.v = S.zeige(v, f); o.v.verlauf = v.verlauf.map(m => m.wer ? Object.assign({}, m, { wer: name(m.wer) }) : m);
    if (!fertig && v.schritt < 7) {
      o.wahl = g.wahl; o.dran = dran(g, v, uid);
      if (tippt.has(v.id)) o.tippt = { wer: name(tippt.get(v.id).wer), text: tippt.get(v.id).text };
      if (g.vorschlag) { const p = g.vorschlag; o.vorschlag = { von: p.von, text: satz(VORSCHLAG[p.was], name(p.von)), inhalt: p.was === 'diagnose' && o.v.ursachen ? (o.v.ursachen[p.d.i] || {}).text : null, ja: p.ja.filter(x => akt.includes(x)).length, von_n: akt.length, ichJa: p.ja.includes(uid) }; }
      if (v.schritt === 6) { o.entwurf = {}; o.schreibt = {}; for (const [k, e] of Object.entries(g.entwurf)) { o.entwurf[k] = e.text; if (e.wer !== uid && uhr() - e.zeit < 5000) o.schreibt[k] = name(e.wer); } }
    }
    o.chat = g.chat.slice(-60).map(m => ({ id: m.id, vonId: m.von, name: name(m.von), text: m.text }));
    return o;
  }
  const liste = (k, u) => { pruefeAlle(k); const m = meine(u.id);
    return { meine: m ? m.id : null, gruppen: db.gruppen.filter(g => g.klasse === k.id && g !== m && (g.status === 'warten' || g.status === 'spiel' && g.art === 'team') && drin(g).length < GROESSE[g.art]).map(g => ({ id: g.id, art: g.art, laeuft: g.status === 'spiel', fall: g.fall, titel: g.fall === 'zufall' ? null : L.titelVon(g.fall), leiter: name(g.leiter), anzahl: drin(g).length, max: GROESSE[g.art] })) }; };

  function neueGruppe(k, u, art) {
    if (meine(u.id)) throw new Fehler('Sie sind schon in einer Arbeitsgruppe.', 409);
    const g = { id: id(), klasse: k.id, art: art === 'duell' ? 'duell' : 'team', fall: 'zufall', limit: 20, leiter: u.id, mitglieder: [u.id], raus: [], status: 'warten', wahl: [], entwurf: {}, vorschlag: null, beitrag: {}, chat: [], erstellt: uhr() };
    gesehen.set(g.id + u.id, uhr()); db.gruppen.push(g);
    const alt = db.gruppen.filter(x => x.klasse === k.id && x.status === 'fertig'); if (alt.length > 200) alt.slice(0, alt.length - 200).forEach(loesche);
    return g;
  }
  function starte(g, k, u, kiAn) {
    const da = aktive(g); if (da.length < 2) throw new Fehler('Sie brauchen mindestens zwei Personen.');
    let fall = g.fall; const b = beste(u.id), frei = L.FOLGE.filter(x => offen(k, b, x, u));
    if (fall === 'zufall') { const neu = frei.filter(x => !da.some(y => beste(y)[x])), topf = neu.length ? neu : frei; if (!topf.length) throw new Fehler('Dieser Fall ist noch nicht freigeschaltet.', 403); fall = topf[crypto.randomInt(topf.length)]; }
    if (!frei.includes(fall)) throw new Fehler('Dieser Fall ist noch nicht freigeschaltet.', 403);
    const seed = crypto.randomBytes(6).toString('hex');
    Object.assign(g, { fall, status: 'spiel', beginn: uhr(), mitglieder: da, raus: [] });
    const neu = uid => { const v = S.neu(fall, seed, id()); v.user = uid; v.gruppe = g.id; v.ki = kiAn; db.versuche.push(v); return v; };
    if (g.art === 'team') g.versuch = neu(null).id;
    else for (const x of da) neu(x).seed = seed + x; // gleicher Kunde, aber andere Reihenfolge der Antworten
  }

  async function anfrage(u, k, weg, P, d, q, lang, kiAn) {
    if (k.gruppen === false) throw new Fehler('Arbeitsgruppen sind ausgeschaltet.', 403);
    if (weg === 'gruppen') return liste(k, u);
    if (P && weg === 'gruppe/neu') { pruefeAlle(k); const g = neueGruppe(k, u, d.art); save(); return { id: g.id }; }
    const m = weg.match(/^gruppe\/([0-9a-f]{16})(?:\/([a-z]+))?$/), g = m && db.gruppen.find(x => x.id === m[1] && x.klasse === k.id), was = m && m[2];
    if (!g) throw new Fehler('Diese Arbeitsgruppe gibt es nicht mehr.', 404);
    if (P && was === 'bei') {
      pruefe(g); const m2 = meine(u.id); if (m2 === g) return { id: g.id }; if (m2) throw new Fehler('Sie sind schon in einer Arbeitsgruppe.', 409);
      if (!db.gruppen.includes(g) || g.status === 'fertig' || g.status === 'spiel' && g.art !== 'team') throw new Fehler('Diese Arbeitsgruppe gibt es nicht mehr.', 404);
      if (drin(g).length >= GROESSE[g.art]) throw new Fehler('Die Arbeitsgruppe ist voll.');
      g.raus = g.raus.filter(x => x !== u.id); if (!g.mitglieder.includes(u.id)) g.mitglieder.push(u.id);
      gesehen.set(g.id + u.id, uhr()); save(); return { id: g.id };
    }
    if (!g.mitglieder.includes(u.id) || g.status !== 'fertig' && g.raus.includes(u.id)) throw new Fehler('Diese Arbeitsgruppe gibt es nicht mehr.', 404);
    gesehen.set(g.id + u.id, uhr()); pruefe(g); if (g.status === 'spiel' && g.art === 'team') await beschluss(g);
    if (!was) { const o = ansicht(g, u.id), sig = crypto.createHash('sha1').update(lang + JSON.stringify(o)).digest('hex').slice(0, 16), rest = g.status === 'spiel' ? restzeit(g) : null; return q.get('sig') === sig ? { gleich: true, sig, rest } : Object.assign(o, { sig, rest }); }
    if (!P) throw new Fehler('Nicht erlaubt.', 405);
    const leitung = () => { if (g.leiter !== u.id) throw new Fehler('Das kann nur die Gruppenleitung.', 403); }, warten = () => { if (g.status !== 'warten') throw new Fehler('Das Spiel hat schon begonnen.', 409); }, imTeam = () => { if (g.art !== 'team' || g.status !== 'spiel') throw new Fehler('Dieser Schritt ist gerade nicht dran.', 409); return versuch(g); };
    if (was === 'einstellen') {
      leitung(); warten();
      if (d.art === 'team' || d.art === 'duell') { if (g.mitglieder.length > GROESSE[d.art]) throw new Fehler('Für den Team-Modus sind das zu viele Personen.'); g.art = d.art; }
      if (d.fall !== undefined) { if (d.fall !== 'zufall' && !(L.FOLGE.includes(d.fall) && offen(k, beste(u.id), d.fall, u))) throw new Fehler('Dieser Fall ist noch nicht freigeschaltet.', 403); g.fall = d.fall; }
      if (ZEITEN.includes(Number(d.limit))) g.limit = Number(d.limit);
    } else if (was === 'start') { leitung(); warten(); starte(g, k, u, kiAn);
    } else if (was === 'weg') {
      if (g.status === 'warten') g.mitglieder = g.mitglieder.filter(x => x !== u.id); else if (g.status === 'spiel') { g.raus.push(u.id); if (g.vorschlag && g.vorschlag.von === u.id) g.vorschlag = null; }
      gesehen.delete(g.id + u.id); pruefe(g);
    } else if (was === 'ende') { leitung(); if (g.status !== 'spiel' || g.art !== 'duell') throw new Fehler('Dieser Schritt ist gerade nicht dran.', 409); beende(g);
    } else if (was === 'runde') {
      if (g.status !== 'fertig') throw new Fehler('Das Spiel läuft noch.', 409);
      const w = db.gruppen.find(x => x.id === g.weiter && x.status === 'warten'); if (w) return { id: w.id, beitreten: true };
      const n = neueGruppe(k, u, g.art); n.limit = g.limit; g.weiter = n.id; save(); return { id: n.id };
    } else if (was === 'wahl') {
      const v = imTeam(), max = { 2: 'theorien', 4: 'plan', 5: 'check' }[v.schritt]; if (!max) throw new Fehler('Dieser Schritt ist gerade nicht dran.', 409);
      if (d.leer) g.wahl = []; else { const i = Number(d.i), n = S.zeige(v, L.fall(v.basis))[max].length; if (!Number.isInteger(i) || i < 0 || i >= n || typeof d.an !== 'boolean') throw new Fehler('Ungültige Anfrage.'); g.wahl = g.wahl.filter(x => x !== i || d.an); if (d.an && !g.wahl.includes(i)) { g.wahl.push(i); beitrag(g, u.id, 'wahl'); } }
      g.vorschlag = null;
    } else if (was === 'feld') {
      if (imTeam().schritt !== 6 || !FELDER.includes(d.n)) throw new Fehler('Dieser Schritt ist gerade nicht dran.', 409);
      const e = g.entwurf[d.n]; if (e && e.wer !== u.id && uhr() - e.zeit < 5000) throw new Fehler(`${name(e.wer)} schreibt gerade in diesem Feld.`, 409);
      if (!e || e.wer !== u.id) beitrag(g, u.id, 'feld');
      const text = String(d.text || '').slice(0, 1500); if (!e || e.text !== text) g.vorschlag = null; g.entwurf[d.n] = { text, wer: u.id, zeit: uhr() };
    } else if (was === 'ja') { if (g.vorschlag && !g.vorschlag.ja.includes(u.id)) { g.vorschlag.ja.push(u.id); await beschluss(g); }
    } else if (was === 'nein') { if (g.vorschlag) { if (g.vorschlag.von !== u.id) melde(g, `${anzeige(u)} ist noch nicht einverstanden. Sprechen Sie im Team darüber.`); g.vorschlag = null; }
    } else if (was === 'chat') {
      if (!k.chat) throw new Fehler('Der Chat ist ausgeschaltet.', 403); if (g.art !== 'team' || g.status === 'warten') throw new Fehler('Nicht erlaubt.', 405);
      const text = String(d.text || '').trim().slice(0, 300); if (!text) throw new Fehler('Bitte etwas schreiben.'); if (S.grob(text)) throw new Fehler('Bitte bleiben Sie im Chat freundlich.');
      const l = g.chat.at(-1); if (l && l.von === u.id && uhr() - l.zeit < 800) throw new Fehler('Bitte nicht so schnell schreiben.', 429);
      g.chat.push({ id: id(), von: u.id, text, zeit: uhr() }); if (g.chat.length > 300) g.chat.shift(); beitrag(g, u.id, 'chat');
    } else throw new Fehler('Nicht gefunden.', 404);
    save(); return { ok: true };
  }

  // Versuch eines Schülers oder seines Teams; im laufenden Wettkampf ohne Musterlösung
  const darf = (v, uid) => v.user === uid || !v.user && v.gruppe && (db.gruppen.find(g => g.id === v.gruppe) || { mitglieder: [] }).mitglieder.includes(uid);
  const gruppeVon = v => v.gruppe && db.gruppen.find(g => g.id === v.gruppe);
  const laeuft = v => { const g = gruppeVon(v); if (g) pruefe(g); return !!g && g.status === 'spiel'; };
  function ohneLoesung(o) { for (const k of ['muster', 'musterTheorien', 'musterCheck', 'schluesselTests', 'verpasst', 'tipps']) delete o[k]; if (o.planInfo) o.planInfo = Object.assign({}, o.planInfo, { muster: null }); return o; }
  function entferne(uid) { for (const g of [...db.gruppen]) if (g.mitglieder.includes(uid)) { g.mitglieder = g.mitglieder.filter(x => x !== uid); g.raus = g.raus.filter(x => x !== uid); g.chat = g.chat.filter(m => m.von !== uid); delete g.beitrag[uid]; if (g.vorschlag && g.vorschlag.von === uid) g.vorschlag = null; if (!g.mitglieder.length) loesche(g); else pruefe(g); } }
  const fuerLehrer = k => { pruefeAlle(k); return db.gruppen.filter(g => g.klasse === k.id && g.status !== 'warten').sort((a, b) => b.beginn - a.beginn).map(g => {
    const o = { id: g.id, art: g.art, status: g.status, fall: `${g.fall} ${L.titelVon(g.fall)}`, beginn: g.beginn };
    if (g.art === 'duell') return Object.assign(o, { tabelle: tabelle(g) });
    const v = versuch(g), z = S.zeige(v, L.fall(v.basis));
    return Object.assign(o, { leute: g.mitglieder.filter(nutzer).map(x => ({ name: name(x), beitrag: g.beitrag[x] || {} })), schritt: v.schritt, summe: v.schritt === 7 ? v.summe : null, punkte: z.punkte, max: S.MAX, kunde: z.kunde.n, verlauf: v.verlauf.map(m => ({ von: m.von, text: m.text, wer: m.wer ? name(m.wer) : undefined })), doku: v.doku, tipps: v.schritt === 7 ? v.tipps : [], chat: g.chat.map(m => ({ name: name(m.von), text: m.text })) }); }); };
  return { anfrage, teamAktion, meine, darf, laeuft, gruppeVon, ohneLoesung, entferne, fuerLehrer, loesche };
};
