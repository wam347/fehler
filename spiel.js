// Spiellogik: Gespräch auswerten, 6 Schritte bewerten. Arbeitet immer gleich, mit und ohne KI.
'use strict';
const { fall, spezial, ALLE } = require('./levels');
const EN = require('./sprachen/englisch'), { finde } = require('./texte');

const MAX = { infos: 20, komm: 20, theorie: 10, test: 20, plan: 15, check: 5, doku: 10 };
const GRENZE = 60; // ab so vielen Punkten ist ein Fall gelöst (auch in public/app.js, public/admin.js und oberflaeche.txt)
const sterne = p => p >= 85 ? 3 : p >= 70 ? 2 : p >= GRENZE ? 1 : 0;
const SCHRITTE = ['Problem identifizieren', 'Theorie aufstellen', 'Theorie testen', 'Plan umsetzen', 'Funktion prüfen', 'Dokumentieren'];
const START_ZUF = { freundlich: 70, nervös: 60, aufgeregt: 55, ungeduldig: 50, genervt: 45 };

function zufall(text) { let h = 2166136261; for (const c of text) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
function misch(n, seed) { const r = zufall(seed), a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const rund = x => Math.round(x * 10) / 10;
const grenze = (x, a, b) => Math.max(a, Math.min(b, x));

// ---------- Sprache erkennen ----------
const THEMEN = [
  { id: 'was', label: 'Beschreibung', re: /(was (genau|passiert|ist (denn |genau )?(los|das problem|passiert|geschehen)|sehen|geschieht|funktioniert)|beschreib|schilder|erzähl|welche(s|n)? (problem|fehler)|worum)/i, frage: 'Können Sie mir bitte genau beschreiben, was passiert?' },
  { id: 'seit', label: 'Seit wann', re: /(seit wann|wann (ist|hat|haben|trat|tritt|begann|genau|war|ging|fing|kam)|wie lange|zum ersten mal|seit gestern|schon länger)/i, frage: 'Seit wann tritt das Problem auf?' },
  { id: 'neu', label: 'Letzte Änderungen', re: /(geändert|verändert|änderung|installiert|update|aktualisier|\bneue?[snrm]?\b(?![ -]?(ge)?start)|umgebaut|eingebaut|umgestellt|umgezogen|davor|vorher|kurz bevor|gewitter|stromausfall|in letzter zeit|kürzlich|heruntergeladen|gefallen|angeschlossen|was haben sie .*gemacht|(am|an) (dem |ihrem )?(pc|computer|gerät|laptop|handy|drucker|netzwerk) .*gemacht|vor dem (fehler|problem))/i, frage: 'Was wurde zuletzt geändert oder neu installiert?' },
  { id: 'meld', label: 'Meldungen und Zeichen', re: /(meldung|anzeige|angezeigt|steht (da|dort|auf|im|etwas|am)|leucht|lampe|lämpchen|\bled|piep|\bton\b|töne|geräusch|hören|symbol|geruch|riech|auf dem (bildschirm|display|monitor))/i, frage: 'Sehen oder hören Sie etwas: eine Meldung, eine Lampe oder einen Ton?' },
  { id: 'geraet', label: 'Gerät und System', re: /(modell|hersteller|betriebssystem|windows|was für ein|welche[nrs]? (computer|pc|laptop|notebook|gerät|handy|smartphone|tablet|drucker|version|system)|wie alt|marke|android|\bios\b|linux|ubuntu|\bmac)/i, frage: 'Was für ein Gerät ist das, und welches Betriebssystem läuft darauf?' },
  { id: 'andere', label: 'Andere betroffen', re: /(ander(e|en|er|es)\b|kolleg|auch betroffen|nur (bei )?ihnen|nur sie\b|noch jemand|weitere (geräte|personen|computer)|bei allen|alle (geräte|mitarbeiter))/i, frage: 'Haben andere Geräte oder Personen das gleiche Problem?' },
  { id: 'versucht', label: 'Schon versucht', re: /(versucht|probiert|unternommen|neu ?gestartet|neustart|bisher gemacht|schon gemacht|selbst gemacht|aus- und)/i, frage: 'Was haben Sie schon selbst versucht?' },
  { id: 'daten', label: 'Datensicherung', re: /(backup|sicherung|gesichert|sicherungskopie|\bdaten\b|wichtige dateien)/i, frage: 'Gibt es eine aktuelle Datensicherung? Welche wichtigen Daten sind auf dem Gerät?' },
];
const KOMM = {
  gruss: /\b(hallo|guten (tag|morgen|abend)|grüß (gott|sie|dich)|grüß|servus|moin|willkommen|hi)\b/i,
  empathie: /(tut mir (sehr |wirklich )?leid|verstehe|verständlich|ärgerlich|unangenehm|nachvollziehen|kann ich mir vorstellen|keine sorge|kein problem|machen sie sich keine|gemeinsam|danke|vielen dank|gut, dass sie)/i,
  zusammen: /(zusammenfass|zusammengefasst|habe ich (sie |das |es )?richtig verstanden|ich fasse|wenn ich sie richtig|das heißt also|ich wiederhole|verstehe ich (sie |das )?richtig)/i,
  schritt: /(als nächstes|nächster schritt|nächste[nr]? schritt|ich (prüfe|schaue|kümmere|melde|untersuche|teste|beginne|sehe mir|werde)|ich nehme .* auf|wir (prüfen|schauen|beginnen|testen))/i,
  schuld: /(selbst schuld|ihre schuld|deine schuld|haben sie (etwa|da etwa|denn wieder)|was haben sie (da|denn) (wieder|schon wieder|angestellt)|kaputt ?gemacht|wieso haben sie nicht|warum haben sie nicht|hätten sie (mal|halt|doch)|(das )?weiß doch jeder|selber schuld)/i,
  klein: /(nicht so schlimm|halb so wild|stellen sie sich nicht|stell dich nicht|ist doch nichts|übertreib|regen sie sich|jetzt beruhigen sie sich|das ist doch ganz einfach|pech gehabt)/i,
  grob: /(idiot|dumm|blöd|depp|trottel|doof|halt die|klappe|nerv(en|t|st)? (sie |du )?(mich|nicht)|keine ahnung haben|scheiß|arsch|unfähig)/i,
  name: /(wie heißen|ihr(en)? name|mit wem|telefonnummer|rückruf|kontaktdaten|sie erreichen)/i,
  kabel: /(kabel|stecker|steckdose|eingesteckt|eingeschaltet|strom)/i,
  passwort: /((nennen|sagen|geben|schicken|verraten|diktieren) sie mir (bitte )?(mal )?(ihr|das|ihre) (passwort|kennwort|pin|zugangsdaten)|wie (lautet|ist) (ihr|das) (passwort|kennwort)|was ist ihr passwort)/i,
};
const FACH = ['BIOS', 'UEFI', 'DHCP', 'DNS', 'Gateway', 'POST', 'RAM', 'Firmware', 'CMOS', 'MBR', 'GPT', 'Bluescreen', 'BSOD', 'Spooler', 'TCP/IP', 'IP-Adresse', 'Cache', 'Kernel', 'SSID', 'Access Point', 'GPU', 'CPU', 'SMART', 'HDD', 'NIC', 'PCIe', 'SATA', 'ipconfig', 'Bootsektor', 'Bootreihenfolge', 'Beep-Code', 'Partition', 'HOSTS-Datei', 'Spyware', 'Fixiereinheit', 'Peripherie', 'MAC-Adresse', 'chkdsk', 'bootrec', 'Wärmeleitpaste', 'Mainboard', 'Onboard', 'Malware', 'Proxy', 'Subnetz'];
const fachRe = w => [w, new RegExp('(^|[^\\wäöüß])' + w.replace(/[/-]/g, '[ /-]?') + '(s|n|en|e)?(?![\\wäöüß])', ['POST', 'SMART', 'RAM', 'NIC', 'MAC'].includes(w) ? '' : 'i')];
const FACH_RE = FACH.map(fachRe), FACH_EN = [...FACH, ...EN.fach].map(fachRe);
// Im englischen Modus gelten englische Suchmuster
const kommRe = (k, lang) => lang === 'en' ? EN.komm[k] : KOMM[k];
const themaRe = (t, lang) => lang === 'en' ? EN.themen[t.id] : t.re;
const xRe = (f, x, lang) => lang === 'en' && EN.x[`${f.id}:${x.id}`] || x.re;
const offenRe = lang => lang === 'en' ? EN.offen : OFFEN, erklaertRe = lang => lang === 'en' ? EN.erklaert : ERKLAERT;
const ERKLAERT = /(das ist|das sind|das heißt|also (das|der|die)|damit meine ich|gemeint ist|nämlich|\(.+\))/i;
const OFFEN = /(^|[\s,.!?])(was|wann|wie|welche[nmrs]?|wo|wer|warum|wieso|woran|wodurch|beschreiben|schildern|erzählen)([\s,.!?]|$)/i;

function fachwoerter(text, f, lang) {
  let kennt = [f.start, ...Object.values(f.i), ...f.x.map(x => x.a)];
  if (lang === 'en') kennt = kennt.map(t => finde(t, 'en') || t);
  kennt = kennt.join(' ');
  return (lang === 'en' ? FACH_EN : FACH_RE).filter(([, re]) => re.test(text) && !re.test(kennt)).map(([w]) => w);
}
const istLaie = (f, s) => f.kunde.t === 'laie' || !!(s && s.laie);

// Wählt die passenden Auskünfte des Kunden
function themenVon(text, f, lang) {
  const extra = f.x.filter(x => xRe(f, x, lang).test(text)).map(x => x.id);
  let std = THEMEN.filter(t => themaRe(t, lang).test(text)).map(t => t.id);
  if (extra.length) std = std.filter(t => ['seit', 'versucht', 'daten'].includes(t));
  if (std.length > 1) std = std.filter(t => t !== 'was');
  return [...extra, ...std];
}
const auskunft = (f, id) => f.i[id] || (f.x.find(x => x.id === id) || {}).a;
const label = (f, id) => (THEMEN.find(t => t.id === id) || f.x.find(x => x.id === id) || {}).label;
const infoThemen = f => f.wichtig;

// ---------- Neuer Versuch ----------
function neu(fallId, seed, id) {
  const s = spezial(fallId); let f = fall(fallId);
  if (s) {
    const pool = ALLE.filter(x => !x.id.startsWith('7000') && !(s.laie && x.kunde.t === 'profi'));
    f = pool[Math.floor(zufall(seed)() * pool.length)];
  }
  const teile = s ? [typeof s.start === 'function' ? s.start(f) : s.start, f.start] : [f.start];
  return { id, fall: fallId, basis: f.id, seed, schritt: 1, zuf: s ? s.zuf : START_ZUF[f.kunde.m] || 60, minuten: 0, beginn: Date.now(),
    verlauf: [{ von: 'k', text: teile.join(' '), teile }], themen: [], komm: { n: 0, eigen: 0, offen: 0, zu: 0, fach: [], minus: 0 },
    theorien: null, tests: [], diagnosen: [], plaene: [], check: null, doku: null, punkte: {}, tipps: [] };
}

// ---------- Schritt 1: Gespräch ----------
function analysiere(v, f, s, text, karte, lang) {
  const ist = k => kommRe(k, lang).test(text);
  const k = v.komm, erste = k.n === 0, hinweise = [];
  let vor = '', dz = 0;
  k.n++; if (!karte) k.eigen++;
  const fragen = (text.match(/\?/g) || []).length;
  const frage = fragen > 0 || THEMEN.some(t => themaRe(t, lang).test(text)) && offenRe(lang).test(text);
  if (ist('gruss') && erste) { k.gruss = true; dz += 4; }
  if (erste && !k.gruss) { dz -= 3; hinweise.push('Beginnen Sie mit einer Begrüßung und Ihrem Namen.'); }
  if (text.toLowerCase().includes(f.kunde.n.split(' ').pop().toLowerCase()) && !k.name) { k.name = true; dz += 3; }
  if (ist('empathie')) { if (!k.empathie) dz += 6; else if (dz < 8) dz += 1; k.empathie = true; }
  if (ist('zusammen')) { if (!k.zusammen) dz += 5; k.zusammen = true; }
  if (ist('schritt')) { if (!k.schritt) dz += 3; k.schritt = true; }
  if (frage) { if (offenRe(lang).test(text)) k.offen++; else k.zu++; }
  let boese = null;
  if (ist('grob')) { dz -= 20; k.minus += 8; boese = 'Wie reden Sie denn mit mir? So geht das nicht!'; hinweise.push('Beleidigungen sind im Kundengespräch nie erlaubt.'); }
  else if (ist('passwort')) { dz -= 8; k.minus += 4; boese = 'Mein Passwort? Das sage ich Ihnen nicht am Telefon!'; hinweise.push('Fragen Sie nie nach Passwörtern.'); }
  else if (ist('schuld')) { dz -= 12; k.minus += 5; boese = 'Wollen Sie sagen, dass ich schuld bin? Ich brauche Hilfe, keine Vorwürfe!'; hinweise.push('Weisen Sie dem Kunden keine Schuld zu.'); }
  else if (ist('klein')) { dz -= 8; k.minus += 3; boese = 'Für mich ist das sehr wohl ein Problem!'; hinweise.push('Spielen Sie das Problem nicht herunter.'); }
  const fach = istLaie(f, s) && !erklaertRe(lang).test(text) ? fachwoerter(text, f, lang) : [];
  if (fach.length) { k.fach.push(...fach); dz -= s && s.laie ? 8 : 4; vor = `${fach[0]}? Das sagt mir nichts.`; hinweise.push(`Fachwort „${fach[0]}“: Erklären Sie es einfach oder lassen Sie es weg.`); }
  let themen = boese ? [] : themenVon(text, f, lang);
  let viele = false;
  if (themen.length > 2 || fragen > 2) { viele = true; themen = themen.slice(0, 2); hinweise.push('Stellen Sie nicht zu viele Fragen auf einmal.'); }
  return { themen, viele, boese, vor, dz, hinweise, frage };
}

// Gibt die Antwort als Liste von Sätzen zurück, damit jeder Satz übersetzt werden kann
function standardAntwort(v, f, a, text, lang) {
  const ist = k => kommRe(k, lang).test(text);
  if (a.boese) return [a.boese];
  const vor = a.vor ? [a.vor] : [];
  const teile = a.themen.map(id => (v.themen.includes(id) ? 'Wie gesagt: ' : '') + auskunft(f, id));
  if (teile.length) return [...vor, ...(a.viele ? ['Moment, eins nach dem anderen.'] : []), ...teile];
  if (a.vor) return [...vor, 'Können Sie das einfacher sagen?'];
  if (ist('zusammen')) return [v.themen.filter(t => f.wichtig.includes(t)).length >= f.wichtig.length * 0.6 ? 'Ja, genau so ist es.' : 'Ja, schon. Aber da gibt es noch mehr zu erzählen.'];
  if (ist('name')) return [`${f.kunde.n}, ${f.kunde.f}. Telefon: ${f.kunde.tel}.`];
  if (ist('schritt') && !a.frage) return ['Gut, danke. Dann warte ich auf Sie.'];
  if (ist('gruss') && v.komm.n <= 1) return ['Schön, dass Sie Zeit haben. Können Sie mir helfen?'];
  if (ist('empathie')) return ['Danke, das ist nett von Ihnen.'];
  if (ist('kabel')) return ['Ich glaube, da ist alles in Ordnung. Aber sicher bin ich mir nicht, das müssten Sie prüfen.'];
  return [a.frage ? 'Hm, das weiß ich nicht. Können Sie mich das anders fragen?' : 'Ja ... und was müssen Sie jetzt von mir wissen?'];
}

function merke(v, f, a, themen) {
  for (const id of themen) {
    if (!auskunft(f, id)) continue;
    if (v.themen.includes(id)) { if (a.themen.includes(id)) a.dz -= 2; } else { v.themen.push(id); a.dz += 1; }
  }
  v.zuf = grenze(v.zuf + a.dz, 0, 100); v.minuten += 1;
}

function punkteGespraech(v, f) {
  const k = v.komm, da = f.wichtig.filter(t => v.themen.includes(t)).length;
  v.punkte.infos = rund(MAX.infos * da / f.wichtig.length);
  const plus = (k.gruss ? 3 : 0) + (k.name ? 2 : 0) + (k.empathie ? 3 : 0) + Math.min(3, k.offen * 1.5) + Math.min(2, k.zu) + (k.zusammen ? 3 : 0) + (k.schritt ? 2 : 0) + Math.max(0, 2 - k.fach.length);
  v.punkte.komm = rund(grenze(plus - k.minus, 0, MAX.komm));
  if (!k.gruss) v.tipps.push('Begrüßen Sie den Kunden und stellen Sie sich vor.');
  if (!k.name) v.tipps.push('Sprechen Sie den Kunden mit Namen an.');
  if (!k.empathie) v.tipps.push('Zeigen Sie Verständnis, zum Beispiel: „Das ist ärgerlich, ich kümmere mich darum.“');
  if (k.offen < 2) v.tipps.push('Stellen Sie mehr offene Fragen (Was? Wann? Wie?).');
  if (k.zu < 1) v.tipps.push('Grenzen Sie mit geschlossenen Fragen (Ja/Nein) ein.');
  if (!k.zusammen) v.tipps.push('Fassen Sie am Ende zusammen: „Habe ich Sie richtig verstanden ...?“');
  if (!k.schritt) v.tipps.push('Sagen Sie dem Kunden, was als Nächstes passiert.');
  if (k.fach.length) v.tipps.push(`Fachwörter vermeiden oder erklären: ${[...new Set(k.fach)].join(', ')}.`);
}

// ---------- Schritt 2–6 ----------
const perm = (v, art, n) => misch(n, v.seed + art);
function auswahl(v, art, liste, wahl) {
  const p = perm(v, art, liste.length);
  return [...new Set((Array.isArray(wahl) ? wahl : []).map(Number))].filter(i => Number.isInteger(i) && i >= 0 && i < liste.length).map(i => p[i]);
}
// Anteil der Paare in richtiger Reihenfolge; direkte Nachbarn zählen nicht als Fehler
function folgeGut(ids, abstand) {
  let n = 0, ok = 0;
  for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) { n++; if (ids[a] <= ids[b] + abstand) ok++; }
  return n ? ok / n : 1;
}

function theorien(v, f, wahl) {
  const ids = auswahl(v, 'theorie', f.theorien, wahl);
  if (ids.length < 3) throw new Error('Bitte mindestens drei mögliche Ursachen auswählen.');
  const gut = ids.filter(i => f.theorien[i].ok), soll = Math.min(4, f.theorien.filter(t => t.ok).length);
  const falsch = ids.length - gut.length;
  v.theorien = ids; v.minuten += 3;
  v.punkte.theorie = rund(grenze(6 * Math.min(1, gut.length / soll) + 4 * folgeGut(gut, 1) - falsch * 2.5, 0, MAX.theorie));
  if (falsch) v.tipps.push('Schreiben Sie nur Ursachen auf, die zum Problem passen.');
  if (folgeGut(gut, 1) < 0.8) v.tipps.push('Sortieren Sie Theorien von einfach nach schwierig.');
  v.schritt = 3;
}
function test(v, f, i) {
  const t = auswahl(v, 'test', f.tests, [i])[0];
  if (t === undefined) throw new Error('Diesen Test gibt es nicht.');
  if (!v.tests.includes(t)) { v.tests.push(t); v.minuten += 5 + t * 3; if (v.tests.length > 3) v.zuf = grenze(v.zuf - 2, 0, 100); }
}
function diagnose(v, f, i) {
  if (!v.tests.length) throw new Error('Testen Sie zuerst mindestens eine Theorie.');
  const u = auswahl(v, 'ursache', f.ursache, [i])[0];
  if (u === undefined) throw new Error('Bitte eine Ursache wählen.');
  if (v.diagnosen.includes(u)) throw new Error('Diese Ursache haben Sie schon ausgeschlossen.');
  v.diagnosen.push(u);
  if (u !== 0) { v.zuf = grenze(v.zuf - 6, 0, 100); v.minuten += 10; return false; }
  const schluessel = f.tests.map((t, n) => t.treffer ? n : -1).filter(n => n >= 0);
  const belegt = schluessel.filter(n => v.tests.includes(n)).length / schluessel.length;
  const unnoetig = v.tests.filter(n => n > Math.max(...schluessel)).length;
  const pt = 7 * belegt + 5 * folgeGut(v.tests, 1) - unnoetig * 1.5;
  const pd = [8, 4, 2, 0][v.diagnosen.length - 1] * (belegt > 0 ? 1 : 0.5);
  v.punkte.test = rund(grenze(pt, 0, 12) + pd);
  if (!belegt) v.tipps.push('Die Ursache war nur geraten. Beweisen Sie sie mit einem passenden Test.');
  if (folgeGut(v.tests, 1) < 1) v.tipps.push('Testen Sie immer zuerst die einfachen Dinge.');
  if (unnoetig) v.tipps.push('Vermeiden Sie teure oder aufwendige Tests, wenn die Ursache schon klar ist.');
  if (v.diagnosen.length > 1) v.tipps.push('Lesen Sie die Testergebnisse genau, bevor Sie die Ursache nennen.');
  v.schritt = 4; return true;
}
function plan(v, f, wahl) {
  const ids = auswahl(v, 'plan', f.plan, wahl);
  if (ids.length < 2) throw new Error('Bitte mindestens zwei Schritte auswählen.');
  const p = f.plan, soll = p.map((x, i) => x.ok ? i : -1).filter(i => i >= 0);
  const drin = ids.filter(i => p[i].ok), gefahr = ids.filter(i => p[i].gefahr), egal = ids.filter(i => !p[i].ok && !p[i].gefahr && !p[i].backup);
  const ohneBackup = f.daten && !ids.some(i => p[i].backup);
  const ordnung = folgeGut(drin, 0);
  const wert = rund(grenze(9 * drin.length / soll.length + 6 * (drin.length > 1 ? ordnung : 0) - gefahr.length * 6 - egal.length * 2 - (ohneBackup ? 4 : 0), 0, MAX.plan));
  const erfolg = drin.length === soll.length && !gefahr.length && ordnung >= 0.8;
  const erster = v.plaene.length === 0;
  v.plaene.push({ ids, wert, erfolg }); v.minuten += erster ? 20 : 15;
  const meldungen = [];
  for (const i of gefahr) { meldungen.push(`${p[i].text}: ${p[i].folge}`); v.zuf = grenze(v.zuf - 15, 0, 100); }
  for (const i of egal) meldungen.push(`${p[i].text}: Das löst dieses Problem nicht.`);
  if (ohneBackup) { meldungen.push('Es gab keine aktuelle Datensicherung. Ohne Sicherung oder Haftungsfreistellung dürfen Sie hier nicht arbeiten.'); v.zuf = grenze(v.zuf - 10, 0, 100); if (erster) v.tipps.push('Klären Sie immer zuerst die Datensicherung.'); }
  const fehlt = soll.filter(i => !ids.includes(i) && !(p[i].backup)).length;
  if (fehlt) meldungen.push(`Es ${fehlt === 1 ? 'fehlt noch 1 Schritt' : `fehlen noch ${fehlt} Schritte`}.`);
  if (!fehlt && ordnung < 0.8) meldungen.push('Die Reihenfolge stimmt noch nicht.');
  if (gefahr.length && erster) v.tipps.push('Ein Schritt im Plan war gefährlich. Prüfen Sie Folgen und Vorschriften vor der Umsetzung.');
  const fertig = erfolg || v.plaene.length >= 2;
  if (fertig) {
    v.punkte.plan = rund(Math.max(v.plaene[0].wert, v.plaene.length > 1 ? v.plaene[1].wert * 0.6 : 0));
    v.zuf = grenze(v.zuf + (erfolg ? 10 : -5), 0, 100); v.schritt = 5;
  }
  v.planInfo = { erfolg, meldungen, muster: fertig ? soll.map(i => p[i].text) : null };
}
function check(v, f, wahl) {
  const ids = auswahl(v, 'check', f.check, wahl);
  if (!ids.length) throw new Error('Bitte mindestens einen Punkt auswählen.');
  const soll = f.check.filter(c => c.ok).length, gut = ids.filter(i => f.check[i].ok).length, falsch = ids.length - gut;
  v.check = ids; v.minuten += 10;
  v.punkte.check = rund(grenze(MAX.check * gut / soll - falsch * 1.5, 0, MAX.check));
  v.zuf = grenze(v.zuf + (falsch ? -4 * falsch : 4), 0, 100);
  if (gut < soll) v.tipps.push('Prüfen Sie am Ende alle Funktionen und denken Sie an die Vorbeugung.');
  v.schritt = 6;
}
const woerter = t => (String(t || '').match(/[\wäöüÄÖÜß-]{2,}/g) || []).length;
function doku(v, f, d, lang) {
  const x = {}; for (const k of ['problem', 'ursache', 'massnahmen', 'teile', 'erklaerung']) x[k] = String(d[k] || '').trim().slice(0, 1500);
  x.zeit = Math.round(Number(d.zeit)) || 0;
  if (!x.problem || !x.ursache || !x.massnahmen || !x.erklaerung) throw new Error('Bitte Problem, Ursache, Maßnahmen und die Erklärung ausfüllen.');
  let p = 0; const s = spezial(v.fall), w = woerter(x.erklaerung);
  if (woerter(x.problem) >= 4) p += 1.5; else v.tipps.push('Beschreiben Sie das Problem im Ticket genauer.');
  if (f.key.test(x.ursache) || lang === 'en' && EN.key[f.id] && EN.key[f.id].test(x.ursache)) p += 2; else v.tipps.push('Im Ticket muss die genaue Ursache stehen.');
  if (woerter(x.massnahmen) >= 5) p += 1.5; else v.tipps.push('Dokumentieren Sie alle Arbeitsschritte.');
  if (Math.abs(x.zeit - v.minuten) <= 15) p += 1; else v.tipps.push(`Zeitaufwand: Es waren ${v.minuten} Minuten.`);
  p += w >= 12 ? 2 : w >= 6 ? 1 : 0;
  const fach = f.kunde.t === 'profi' ? [] : fachwoerter(x.erklaerung, f, lang).filter(() => !erklaertRe(lang).test(x.erklaerung));
  const grob = kommRe('grob', lang).test(x.erklaerung) || kommRe('schuld', lang).test(x.erklaerung);
  if (w >= 6 && !fach.length && !grob) p += 2;
  if (w < 12) v.tipps.push('Erklären Sie dem Kunden Ursache und Lösung in zwei bis drei Sätzen.');
  if (fach.length) v.tipps.push(`Erklärung für den Kunden: „${fach[0]}“ ist ein Fachwort.`);
  if (grob) { p -= 2; v.zuf = grenze(v.zuf - 15, 0, 100); }
  if (w >= 12 && !fach.length && !grob) v.zuf = grenze(v.zuf + 8, 0, 100); else if (fach.length && istLaie(f, s)) v.zuf = grenze(v.zuf - 4, 0, 100);
  v.doku = x; v.punkte.doku = rund(grenze(p, 0, MAX.doku));
  v.summe = Math.round(Object.values(v.punkte).reduce((a, b) => a + b, 0));
  v.sterne = sterne(v.summe);
  v.schritt = 7; v.ende = Date.now(); v.tipps = [...new Set(v.tipps)];
}

// ---------- Ansicht für den Browser (ohne Lösungen) ----------
function karten(v, f) {
  const fragen = [...THEMEN.map(t => t.frage), ...f.x.map(x => x.frage)];
  const schlecht = ['Haben Sie da etwa wieder selbst etwas verstellt?', 'Das ist doch nicht so schlimm, warten Sie einfach ab.', 'Nennen Sie mir bitte Ihr Passwort.', 'Wie ist denn die DHCP-Konfiguration und welche Firmware hat das BIOS?', 'Haben Sie ein Problem mit dem Internet, dem Drucker oder dem Strom, und wann, wie und warum?'];
  const r = misch(schlecht.length, v.seed + 'schlecht').slice(0, 3).map(i => schlecht[i]);
  const alle = [...fragen, ...r], p = misch(alle.length, v.seed + 'karten');
  const n = f.kunde.n;
  return { satz: [`Guten Tag ${n}, hier ist der IT-Service. Wie kann ich Ihnen helfen?`, 'Das ist ärgerlich. Ich kümmere mich gern darum.', 'Ich fasse kurz zusammen. Habe ich Sie richtig verstanden?', 'Danke für die Angaben. Als Nächstes prüfe ich das Gerät und melde mich bei Ihnen.'], fragen: p.map(i => alle[i]) };
}
function zeige(v, f) {
  const s = spezial(v.fall), g = v.schritt, mix = (art, l) => perm(v, art, l.length).map(i => l[i]);
  const o = { id: v.id, fall: v.fall, titel: s ? s.titel : f.titel, hinweis: s ? s.text : null, schritt: g, zuf: v.zuf, minuten: v.minuten, ki: !!v.ki, schritte: SCHRITTE,
    kunde: { n: f.kunde.n, g: f.kunde.g, f: f.kunde.f, tel: f.kunde.tel, k: f.kunde.k, m: s ? '' : f.kunde.m },
    verlauf: v.verlauf, notizen: v.themen.map(id => ({ id, label: label(f, id), text: auskunft(f, id) })), rest: s && s.max ? Math.max(0, s.max - v.komm.n) : null };
  if (g === 1) o.karten = karten(v, f);
  if (g === 2) o.theorien = mix('theorie', f.theorien).map(t => t.text);
  if (v.theorien) o.meineTheorien = v.theorien.map(i => f.theorien[i].text);
  if (g >= 3) { const p = perm(v, 'test', f.tests.length); o.tests = p.map(i => ({ text: f.tests[i].text, ergebnis: v.tests.includes(i) ? f.tests[i].ergebnis : null, nr: v.tests.indexOf(i) + 1 || null })); }
  if (g === 3) { const p = perm(v, 'ursache', 4); o.ursachen = p.map(i => ({ text: f.ursache[i], falsch: v.diagnosen.includes(i) && i !== 0 })); }
  if (g >= 4) o.ursache = f.ursache[0];
  if (g === 4) o.plan = mix('plan', f.plan).map(p => p.text);
  if (g >= 4 && v.planInfo) o.planInfo = v.planInfo;
  if (g === 5) o.check = mix('check', f.check).map(c => c.text);
  if (g >= 7) Object.assign(o, { punkte: v.punkte, max: MAX, summe: v.summe, sterne: v.sterne, tipps: v.tipps, doku: v.doku, muster: f.muster, kiFeedback: v.kiFeedback || null,
    verpasst: f.wichtig.filter(t => !v.themen.includes(t)).map(t => ({ label: label(f, t), frage: (THEMEN.find(x => x.id === t) || f.x.find(x => x.id === t)).frage })),
    musterTheorien: f.theorien.filter(t => t.ok).map(t => t.text), musterCheck: f.check.filter(t => t.ok).map(t => t.text), schluesselTests: f.tests.filter(t => t.treffer).map(t => t.text),
    stimme: v.zuf >= 80 ? 'Vielen Dank! So einen Service wünscht man sich.' : v.zuf >= 55 ? 'Danke, es funktioniert wieder.' : v.zuf >= 30 ? 'Na ja, es geht wieder. Aber angenehm war das nicht.' : 'Das nächste Mal rufe ich woanders an.' });
  return o;
}

const grob = t => KOMM.grob.test(t) || EN.komm.grob.test(t);
module.exports = { GRENZE, sterne, grob, MAX, SCHRITTE, THEMEN, FACH_RE, neu, analysiere, standardAntwort, merke, punkteGespraech, theorien, test, diagnose, plan, check, doku, zeige, auskunft, label, themenVon, fachwoerter, perm, istLaie };
