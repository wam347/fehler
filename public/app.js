'use strict';
const app = $('#app'); let K = null, V = null, wahl = [], laut = false, zeigKarten = true, entwurf = {};
try { laut = localStorage.laut === '1'; zeigKarten = localStorage.karten !== '0'; } catch {}
const merk = (k, w) => { try { localStorage[k] = w; } catch {} };
const ab = f => async (...a) => { try { await f(...a); } catch (e) { if (e.status === 401 && K) { K = V = null; anmeldung(); } toast(e.message); } };

// ---------- Anmeldung ----------
function anmeldung(neu) {
  const feld = (n, l, o = {}) => h('label', null, l, h('input', Object.assign({ name: n, required: true, autocomplete: 'off' }, o)));
  const form = h('form.karte', { onsubmit: ab(async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const r = await api(neu ? 'api/registrieren' : 'api/anmelden', d); await start(); if (neu) willkommen(r.login); }) },
    h('div.tabs', null, h('button', { type: 'button', class: neu ? '' : 'an', onclick: () => anmeldung(false) }, 'Anmelden'), h('button', { type: 'button', class: neu ? 'an' : '', onclick: () => anmeldung(true) }, 'Neu registrieren')),
    neu ? [feld('code', 'Klassencode (von der Lehrkraft)', { maxlength: 6, class: 'code' }), h('div.zwei', null, feld('first', 'Vorname'), feld('last', 'Nachname')), feld('pw', 'Passwort (mindestens 6 Zeichen)', { type: 'password', autocomplete: 'new-password' })]
      : [feld('login', 'Benutzername (zum Beispiel Vorname.N)', { autocomplete: 'username' }), feld('pw', 'Passwort', { type: 'password', autocomplete: 'current-password' })],
    h('button.haupt', null, neu ? 'Registrieren' : 'Anmelden'));
  app.replaceChildren(h('main.login', null, h('section', null, h('img', { src: 'icon.svg', alt: '', width: '72' }), h('h1', null, 'Ticket offen'), h('p', null, 'Das Telefon klingelt. Ein Kunde hat ein Problem mit seinem PC. Finden Sie heraus, was los ist, und bleiben Sie dabei freundlich.'), h('p.klein', null, h('a', { href: 'admin' }, 'Zum Lehrerbereich'))), form));
}
function dialog(titel, ...inhalt) { const d = h('dialog', { onclose: () => d.remove() }, h('h2', null, titel), ...inhalt, h('button.haupt', { onclick: () => d.close() }, 'Verstanden')); document.body.append(d); d.showModal(); }
const willkommen = l => dialog('Willkommen im IT-Service', h('p', null, 'Ihr Benutzername ist: ', h('b.mono', null, l)), h('p', null, 'Bitte notieren Sie ihn. Sie brauchen ihn beim nächsten Anmelden.'));
const anleitung = () => dialog('So funktioniert es', h('ol', null, ['Problem identifizieren: Sprechen Sie mit dem Kunden. Stellen Sie offene Fragen (Was? Wann?) und geschlossene Fragen (Ja/Nein).', 'Theorie aufstellen: Wählen Sie mögliche Ursachen. Die einfachsten zuerst.', 'Theorie testen: Führen Sie Tests durch und nennen Sie die Ursache. Auch hier: einfach vor schwierig.', 'Plan umsetzen: Bringen Sie die richtigen Schritte in die richtige Reihenfolge. Denken Sie an die Datensicherung.', 'Funktion prüfen: Was testen Sie am Ende? Was beugt vor?', 'Dokumentieren: Füllen Sie das Ticket aus und erklären Sie dem Kunden die Lösung ohne Fachwörter.'].map(t => { const [a, ...b] = t.split(':'); return h('li', null, h('b', null, a + ':'), b.join(':')); })), h('p', null, 'Ab 50 Punkten öffnet sich der nächste Fall. Sie können jeden Fall wiederholen. Das beste Ergebnis zählt.'));

// ---------- Übersicht ----------
async function start() { K = await api('api/karte'); V = null; uebersicht(); }
const kopf = (...mitte) => h('header.kopf', null, h('a.marke', { href: '#', onclick: ab(async e => { e.preventDefault(); await start(); }) }, h('img', { src: 'icon.svg', alt: '', width: '30' }), 'Ticket offen'), h('div.mitte', null, ...mitte), h('button.leise', { onclick: anleitung }, 'Anleitung'), h('button.leise', { onclick: ab(async () => { await api('api/abmelden', {}); K = null; anmeldung(); }) }, 'Abmelden'));
function uebersicht() {
  const alle = K.level.filter(l => l.frei).flatMap(l => l.faelle), fertig = alle.filter(f => f.beste && f.beste.summe >= 50), naechster = alle.find(f => f.laufend) || alle.find(f => f.offen && !(f.beste && f.beste.summe >= 50));
  app.replaceChildren(kopf(`${K.login} · ${K.klasse}`), h('main.seite', null,
    h('div.anfang', null, h('div', null, h('h1', null, `Hallo ${K.name}`), h('p', null, `${fertig.length} von ${alle.length} Tickets gelöst, ${alle.reduce((a, f) => a + (f.beste ? f.beste.sterne : 0), 0)} Sterne gesammelt.`, K.ki ? ' Die Kunden werden von einer KI gespielt. Geben Sie bitte keine persönlichen Daten ein.' : '')),
      naechster && h('button.haupt.gross', { onclick: ab(() => oeffne(naechster)) }, naechster.laufend ? 'Ticket fortsetzen' : 'Nächstes Ticket annehmen', h('small', null, naechster.titel))),
    K.level.filter(l => l.frei).map(l => h('section.level', null, h('div.levelkopf', null, h('span.nr', null, l.id), h('h2', null, l.titel), h('p', null, l.text)),
      h('div.tickets', null, l.faelle.map(f => h('button.ticket', { class: f.beste && f.beste.summe >= 50 ? 'ok' : f.laufend ? 'lauf' : '', disabled: !f.offen, onclick: ab(() => oeffne(f)) }, h('span.mono', null, f.id), h('b', null, f.titel), h('span', null, f.kunde), h('span.fuss', null, !f.offen ? 'Noch gesperrt' : f.laufend ? 'In Arbeit' : f.beste ? [sterne(f.beste.sterne), ` ${f.beste.summe} Punkte`] : 'Offen'))))))));
  scrollTo(0, 0);
}
async function oeffne(f) { const id = f.laufend || (await api('api/start', { fall: f.id })).id; V = await api('api/versuch/' + id); wahl = []; entwurf = {}; spiel(true); }

// ---------- Spiel ----------
const tu = async (was, d) => { V = await api(`api/versuch/${V.id}/${was}`, d || {}); };
function vorlesen(t) { if (!laut || !window.speechSynthesis) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'de-DE'; const st = speechSynthesis.getVoices().find(v => v.lang === 'de-DE' && v.localService); if (st) u.voice = st; u.pitch = V.kunde.g === 'w' ? 1.15 : .85; speechSynthesis.speak(u); }
function spiel(neu) {
  if (V.schritt === 7) return auswertung();
  const k = V.kunde, farbe = V.zuf >= 65 ? 'gut' : V.zuf >= 40 ? 'mittel' : 'schlecht';
  app.replaceChildren(kopf(h('span.mono', null, V.fall), ' ', V.titel),
    h('ol.schritte', null, V.schritte.map((s, i) => h('li', { class: i + 1 < V.schritt ? 'fertig' : i + 1 === V.schritt ? 'an' : '', 'aria-current': i + 1 === V.schritt ? 'step' : null }, h('b', null, i + 1), h('span', null, s)))),
    h('main.spiel', null,
      h('aside.kunde', null, h('div.bild', { html: gesicht(k, V.zuf) }), h('div', null, h('h2', null, k.n), h('p', null, k.f), h('p.klein', null, `${k.k} · ${k.tel}`),
        h('div.balken.' + farbe, { role: 'meter', 'aria-valuenow': String(V.zuf), 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': 'Zufriedenheit' }, h('i', { style: `width:${V.zuf}%` })), h('p.klein', null, `Zufriedenheit ${Math.round(V.zuf)} %`), V.hinweis && h('p.hinweis', null, V.hinweis))),
      h('section.arbeit', null, [null, gespraech, sTheorie, sTest, sPlan, sCheck, sDoku][V.schritt]()),
      h('aside.ticketblock', null, h('h3', null, 'Ihr Notizblock'), V.notizen.length ? h('dl', null, V.notizen.map(n => [h('dt', null, n.label), h('dd', null, n.text)])) : h('p.klein', null, 'Hier stehen die Angaben des Kunden, sobald Sie danach fragen.'),
        V.meineTheorien && [h('h3', null, 'Ihre Theorien'), h('ol', null, V.meineTheorien.map(t => h('li', null, t)))], V.ursache && [h('h3', null, 'Gefundene Ursache'), h('p', null, V.ursache)],
        V.schritt > 1 && h('p.klein', null, `Arbeitszeit bisher: ${V.minuten} Minuten`), V.schritt > 1 && h('details', null, h('summary', null, 'Gespräch nachlesen'), V.verlauf.map(m => h('p.klein', null, h('b', null, m.von === 'k' ? k.n + ': ' : 'Sie: '), m.text))))));
  if (neu) scrollTo(0, 0);
  if (V.schritt === 1) { const l = $('.verlauf'); l.scrollTop = l.scrollHeight; if (neu) vorlesen(V.verlauf.at(-1).text); if (matchMedia('(hover:hover)').matches) $('.eingabe input').focus(); }
}
const kopfteil = (t, p) => [h('h2', null, t), h('p.auftrag', null, p)];
function gespraech() {
  const sagen = ab(async (text, karte) => {
    text = text.trim(); if (!text || $('.tippt')) return;
    $('.verlauf').append(h('div.msg.t', null, text), h('div.msg.k.tippt', { 'aria-label': 'Kunde antwortet' }, h('i'), h('i'), h('i'))); $('.verlauf').scrollTop = 1e6;
    try { await tu('sagen', { text, karte }); } catch (e) { spiel(); $('.eingabe input').value = text; throw e; }
    spiel(); vorlesen(V.verlauf.at(-1).text);
  });
  const knopf = t => h('button', { type: 'button', onclick: () => sagen(t, true) }, t);
  return [...kopfteil('Sprechen Sie mit dem Kunden', 'Finden Sie heraus, was passiert ist. Schreiben Sie eigene Sätze oder nutzen Sie die Satzkarten. Achtung: Nicht jede Karte ist gut.'),
    h('div.verlauf', { tabindex: '0' }, V.verlauf.map(m => [h('div.msg.' + m.von, null, m.text), m.hinweis && h('div.rueck', null, m.hinweis)])),
    h('form.eingabe', { onsubmit: e => { e.preventDefault(); sagen(e.target.t.value, false); } }, h('input', { name: 't', maxlength: 500, placeholder: 'Ihre Frage oder Antwort ...', 'aria-label': 'Nachricht an den Kunden', autocomplete: 'off' }), h('button.haupt', null, 'Sagen')),
    h('div.leiste', null, h('button.leise', { onclick: () => { zeigKarten = !zeigKarten; merk('karten', zeigKarten ? '1' : '0'); spiel(); } }, zeigKarten ? 'Satzkarten ausblenden' : 'Satzkarten zeigen'),
      window.speechSynthesis && h('button.leise', { onclick: () => { laut = !laut; merk('laut', laut ? '1' : '0'); if (!laut) speechSynthesis.cancel(); spiel(); if (laut) vorlesen(V.verlauf.at(-1).text); } }, laut ? 'Vorlesen ausschalten' : 'Kunden vorlesen lassen'),
      V.rest != null && h('span.klein', null, `Noch ${V.rest} Nachrichten`), h('button.zweit', { onclick: ab(async () => { speechSynthesis && speechSynthesis.cancel(); await tu('weiter'); wahl = []; spiel(true); }) }, 'Gespräch beenden, weiter zu Schritt 2')),
    zeigKarten && h('div.karten', null, h('h3', null, 'Gesprächssätze'), h('div', null, V.karten.satz.map(knopf)), h('h3', null, 'Fragen und Antworten (nicht jede ist gut)'), h('div', null, V.karten.fragen.map(knopf)))];
}
// Liste mit Reihenfolge: antippen fügt hinzu, noch einmal antippen entfernt
function reihen(liste, knopf, was, hinweis) {
  return [h('p.klein', null, hinweis), h('div.wahl', null, liste.map((t, i) => { const p = wahl.indexOf(i); return h('button', { class: p >= 0 ? 'an' : '', 'aria-pressed': String(p >= 0), onclick: () => { p >= 0 ? wahl.splice(p, 1) : wahl.push(i); spiel(); } }, h('b.pos', null, p >= 0 ? p + 1 : ''), t); })),
    h('div.leiste', null, h('button.leise', { disabled: !wahl.length, onclick: () => { wahl = []; spiel(); } }, 'Auswahl leeren'), h('button.haupt', { onclick: ab(async () => { await tu(was, { wahl }); wahl = []; spiel(true); }) }, knopf))];
}
const sTheorie = () => [...kopfteil('Was könnte die Ursache sein?', 'Wählen Sie 4 mögliche Ursachen, die zum Problem passen. Beginnen Sie mit der einfachsten.'), ...reihen(V.theorien, 'Theorien festlegen', 'theorien', 'Die Zahl zeigt die Reihenfolge: 1 = zuerst prüfen. Noch einmal antippen entfernt die Auswahl.')];
const sTest = () => [...kopfteil('Testen Sie Ihre Theorien', 'Einfache Tests zuerst. Lesen Sie jedes Ergebnis, bevor Sie weitermachen.'),
  h('div.tests', null, V.tests.map((t, i) => h('div.test', { class: t.ergebnis ? 'fertig' : '' }, h('div', null, t.nr && h('b.pos', null, t.nr), h('span', null, t.text), !t.ergebnis && h('button.zweit', { onclick: ab(async () => { await tu('test', { i }); spiel(); }) }, 'Testen')), t.ergebnis && h('p', null, t.ergebnis)))),
  h('h3', null, 'Was ist die Ursache?'), h('div.wahl', null, V.ursachen.map((u, i) => h('button', { disabled: u.falsch, class: u.falsch ? 'falsch' : '', onclick: ab(async () => { await tu('diagnose', { i }); if (V.richtig) { toast('Richtig! Das ist die Ursache.', true); wahl = []; spiel(true); } else { toast('Das ist nicht die Ursache. Testen Sie weiter oder stellen Sie eine neue Theorie auf.'); spiel(); } }) }, u.text)))];
const sPlan = () => [...kopfteil('Erstellen Sie den Aktionsplan', 'Wählen Sie nur die nötigen Schritte und bringen Sie sie in die richtige Reihenfolge.'), V.planInfo && meldung(V.planInfo, 'Der Plan hat noch nicht funktioniert. Sie haben einen zweiten Versuch.'), ...reihen(V.plan, V.planInfo ? 'Plan noch einmal umsetzen' : 'Plan umsetzen', 'plan', 'Tippen Sie die Schritte in der Reihenfolge an, in der Sie arbeiten.')];
const meldung = (p, t) => h('div.meldung', { class: p.erfolg ? 'gut' : 'schlecht' }, h('b', null, t), p.meldungen.length > 0 && h('ul', null, p.meldungen.map(m => h('li', null, m))), p.muster && !p.erfolg && [h('b', null, 'So ist es richtig:'), h('ol', null, p.muster.map(m => h('li', null, m)))]);
const sCheck = () => [meldung(V.planInfo, V.planInfo.erfolg ? 'Der Plan hat funktioniert.' : 'Ein Kollege hat geholfen. Das Problem ist jetzt gelöst.'), ...kopfteil('Prüfen und vorbeugen', 'Was prüfen Sie jetzt, und was empfehlen Sie, damit das Problem nicht wiederkommt? Wählen Sie alles Sinnvolle aus.'),
  h('div.wahl', null, V.check.map((t, i) => h('button', { class: wahl.includes(i) ? 'an' : '', 'aria-pressed': String(wahl.includes(i)), onclick: () => { wahl.includes(i) ? wahl.splice(wahl.indexOf(i), 1) : wahl.push(i); spiel(); } }, h('b.pos', null, wahl.includes(i) ? '✓' : ''), t))),
  h('div.leiste', null, h('button.haupt', { onclick: ab(async () => { await tu('check', { wahl }); wahl = []; spiel(true); }) }, 'Prüfung abschließen'))];
function sDoku() {
  const f = (n, l, o = {}) => h('label', null, l, h(o.z ? 'textarea' : 'input', { name: n, rows: o.z ? String(o.z) : null, type: o.t || null, maxlength: 1500, required: !o.frei, value: entwurf[n] || '', oninput: e => entwurf[n] = e.target.value }));
  return [...kopfteil('Füllen Sie das Ticket aus', 'Andere Techniker sollen später verstehen, was passiert ist. Im Ticket dürfen Sie Fachwörter benutzen, in der Erklärung an den Kunden nicht.'),
    h('form.doku', { onsubmit: ab(async e => { e.preventDefault(); await tu('doku', Object.fromEntries(new FormData(e.target))); entwurf = {}; spiel(true); }) }, f('problem', 'Problem', { z: 2 }), f('ursache', 'Ursache', { z: 2 }), f('massnahmen', 'Durchgeführte Maßnahmen', { z: 3 }), h('div.zwei', null, f('teile', 'Verwendete Teile (falls nötig)', { frei: true }), f('zeit', 'Zeitaufwand in Minuten', { t: 'number' })), f('erklaerung', `Erklärung an ${V.kunde.n} (2 bis 3 einfache Sätze)`, { z: 4 }), h('button.haupt', null, 'Ticket abschließen'))];
}

// ---------- Auswertung ----------
const NAMEN = { infos: 'Informationen gesammelt', komm: 'Kommunikation', theorie: 'Theorien', test: 'Tests und Ursache', plan: 'Aktionsplan', check: 'Prüfung und Vorbeugung', doku: 'Dokumentation' };
function auswertung() {
  const ki = h('div'); const holKi = ab(async () => { ki.replaceChildren(h('p.klein', null, 'Die KI liest das Gespräch ...')); try { await tu('feedback'); } catch (e) { ki.replaceChildren(h('button.zweit', { onclick: holKi }, 'KI-Rückmeldung zum Gespräch holen')); throw e; } zeigKi(); });
  const zeigKi = () => ki.replaceChildren(V.kiFeedback ? h('div.meldung', null, h('b', null, 'KI-Rückmeldung zum Gespräch'), h('p.um', null, V.kiFeedback), h('p.klein', null, 'Die KI kann sich irren. Sie hat keinen Einfluss auf die Punkte.')) : V.ki ? h('button.zweit', { onclick: holKi }, 'KI-Rückmeldung zum Gespräch holen') : '');
  zeigKi();
  app.replaceChildren(kopf(h('span.mono', null, V.fall), ' ', V.titel), h('main.seite.schmal', null,
    h('div.ergebnis', null, h('div.bild', { html: gesicht(V.kunde, V.zuf) }), h('div', null, h('p.stimme', null, `„${V.stimme}“`), h('h1', null, `${V.summe} von 100 Punkten`), sterne(V.sterne), h('p', null, V.summe >= 50 ? 'Ticket gelöst.' : 'Ab 50 Punkten ist das Ticket gelöst. Versuchen Sie es noch einmal.'))),
    h('table.punkte', null, h('tbody', null, Object.keys(V.max).map(k => h('tr', null, h('th', null, NAMEN[k]), h('td', null, h('div.balken', { class: V.punkte[k] / V.max[k] >= .7 ? 'gut' : V.punkte[k] / V.max[k] >= .4 ? 'mittel' : 'schlecht' }, h('i', { style: `width:${V.punkte[k] / V.max[k] * 100}%` }))), h('td.mono', null, `${String(V.punkte[k]).replace('.', ',')} / ${V.max[k]}`))))),
    V.tipps.length ? h('section', null, h('h2', null, 'Das können Sie verbessern'), h('ul', null, V.tipps.map(t => h('li', null, t)))) : h('section', null, h('h2', null, 'Ein perfektes Ticket'), h('p', null, 'Besser geht es nicht.')),
    ki,
    h('details.loesung', null, h('summary', null, 'Musterlösung ansehen'), h('h3', null, 'Ursache'), h('p', null, V.ursache), V.verpasst.length > 0 && [h('h3', null, 'Diese Angaben haben gefehlt'), h('ul', null, V.verpasst.map(x => h('li', null, h('b', null, x.label + ': '), x.frage)))], h('h3', null, 'Theorien, einfach zuerst'), h('ol', null, V.musterTheorien.map(t => h('li', null, t))), h('h3', null, 'Entscheidender Test'), h('ul', null, V.schluesselTests.map(t => h('li', null, t))), h('h3', null, 'Aktionsplan'), V.planInfo.muster && h('ol', null, V.planInfo.muster.map(t => h('li', null, t))), h('h3', null, 'Prüfung und Vorbeugung'), h('ul', null, V.musterCheck.map(t => h('li', null, t))), h('h3', null, 'Erklärung für den Kunden'), h('p', null, V.muster)),
    h('div.leiste', null, h('button.zweit', { onclick: ab(() => oeffne({ id: V.fall })) }, 'Noch einmal spielen'), h('button.haupt', { onclick: ab(start) }, 'Zur Übersicht'))));
  scrollTo(0, 0);
}
start().catch(e => { anmeldung(); if (e.status !== 401) toast(e.message); });
