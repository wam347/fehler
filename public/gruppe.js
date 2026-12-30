// Arbeitsgruppen im Browser: offene Gruppen, Lobby, Team-Modus, Wettkampf
'use strict';
const txt = s => document.createTextNode(s);
const gruppenWeg = (was, d) => api(`api/gruppe/${G.id}/${was}`, d || {});
const verlasse = () => { lauf++; G = null; };
const spielart = a => a === 'duell' ? 'Wettkampf' : 'Team-Modus';

// ---------- Übersicht ----------
async function offeneGruppen() {
  const n = lauf; let stand = '';
  const hole = async () => {
    if (n !== lauf || !$('.gruppen')) return;
    try { const r = await api('api/gruppen'), neu = JSON.stringify(r); if (n !== lauf) return; if (neu !== stand) { stand = neu; zeigeGruppen(r); } } catch {}
    setTimeout(hole, document.hidden ? 15000 : 4000);
  };
  await hole();
}
function zeigeGruppen(r) {
  const gruenden = art => ab(async () => gruppe((await api('api/gruppe/neu', { art })).id)), bei = id => ab(async () => gruppe((await api(`api/gruppe/${id}/bei`, {})).id));
  $('.gruppen').replaceChildren(h('div.levelkopf', null, h('h2', null, 'In der Arbeitsgruppe spielen'), h('p', null, 'Spielen Sie zur gleichen Zeit mit anderen aus Ihrer Klasse.')),
    r.meine ? h('button.haupt', { onclick: ab(() => gruppe(r.meine)) }, 'Zurück zur Arbeitsgruppe') : h('div.spielarten', null,
      h('div', null, h('h3', null, 'Team-Modus'), h('p', null, 'Sie lösen ein Ticket gemeinsam. Alle sehen dasselbe und entscheiden zusammen. 2 bis 5 Personen.'), h('button.zweit', { onclick: gruenden('team') }, 'Team gründen')),
      h('div', null, h('h3', null, 'Wettkampf'), h('p', null, 'Alle lösen gleichzeitig denselben Fall, jeder für sich. Die meisten Punkte gewinnen. 2 bis 8 Personen.'), h('button.zweit', { onclick: gruenden('duell') }, 'Wettkampf eröffnen')),
      h('div.offen', null, h('h3', null, 'Offene Arbeitsgruppen'), r.gruppen.length ? h('ul', null, r.gruppen.map(g => h('li', null, h('div', null, h('b', null, spielart(g.art)), ' ', h('span', null, g.titel || 'Zufälliger Fall'), h('p.klein', null, `Leitung: ${g.leiter}`, ' · ', `${g.anzahl} von ${g.max} Personen`, g.laeuft && [' · ', 'läuft schon'])), h('button.zweit', { onclick: bei(g.id) }, 'Beitreten')))) : h('p.klein', null, 'Gerade ist keine Arbeitsgruppe offen.'))));
}

// ---------- Verbindung: alle 1,5 Sekunden den Stand holen ----------
let anfrageNr = 0, gezeigt = 0;
async function gruppe(id) {
  verlasse(); V = null; wahl = []; entwurf = {}; G = { id, sig: '' }; const n = lauf;
  const runde = async () => {
    if (n !== lauf) return;
    try { await holen(); } catch (e) { if (n !== lauf) return; if (e.status === 404 || e.status === 403) { toast(e.message); return ab(start)(); } if (e.status === 401) return ab(async () => { throw e; })(); }
    if (n === lauf) setTimeout(runde, document.hidden ? 4000 : 1500);
  };
  await runde();
}
async function holen() {
  const n = lauf, nr = ++anfrageNr, r = await api(`api/gruppe/${G.id}?sig=${G.sig}`);
  if (n !== lauf || nr < gezeigt) return; gezeigt = nr;
  G.bis = r.rest == null ? null : Date.now() + r.rest; zeigeRest();
  if (r.gleich) return;
  const alt = G; G = Object.assign(r, { bis: alt.bis, auswertung: alt.auswertung });
  if (G.meldung && alt.sig && !(alt.meldung && alt.meldung.nr === G.meldung.nr)) toast(G.meldung.text, G.meldung.gut);
  await zeichne(alt.neuZeichnen ? { v: alt.v, status: alt.status, voll: true } : alt);
}
async function zeichne(alt) {
  const gleicherStand = alt.status === G.status && !alt.voll;
  if (G.status === 'warten') return gleicherStand && $('.lobby') ? tausche(() => [lobby()], ['.leute', '.einstellung', '.lobbyfuss']) : app.replaceChildren(kopf('Ihre Arbeitsgruppe'), lobby());
  if (G.art === 'team') {
    const vorher = V; V = G.v; wahl = G.wahl || []; if (G.entwurf) entwurf = Object.assign({}, G.entwurf, offeneFelder);
    if (V.schritt === 7) { if (!gleicherStand || !$('.ergebnis')) auswertung(); else tausche(() => [h('div', null, rundeKnopf())], ['.runde']); return; }
    if (!vorher || alt.voll || vorher.schritt !== V.schritt) return spiel(true);
    tausche(spielTeile, ['.schritte', '.gruppenkopf', '.kunde', '.ticketblock', '.teamverlauf', ...(V.schritt === 1 ? ['.arbeit .verlauf', '.arbeit .dran', '.arbeit .leiste'] : V.schritt === 6 ? [] : ['.arbeit'])]);
    if (V.schritt === 6) document.querySelectorAll('.doku [name]').forEach(e => { const wer = G.schreibt[e.name]; e.readOnly = !!wer; if (e !== document.activeElement && !(e.name in offeneFelder) && e.value !== (G.entwurf[e.name] || '')) e.value = G.entwurf[e.name] || ''; $(`[data-feld="${e.name}"]`).replaceChildren(wer ? knoten(`${wer} schreibt hier`) : ''); });
    if (V.verlauf.length > vorher.verlauf.length) vorlesen(V.verlauf.at(-1).text);
    return;
  }
  if (G.status === 'fertig') { if (alt.status === 'spiel' && V && V.schritt < 7) toast('Wettkampf beendet'); if (G.auswertung && !alt.voll) return; return G.auswertung ? auswertung() : duellErgebnis(); }
  if (!V) { V = await api('api/versuch/' + G.mein); return spiel(true); }
  if (V.schritt === 7) return duellErgebnis();
  if (alt.voll) spiel(); else tausche(() => [gruppenkopf()], ['.gruppenkopf']);
}
// Nur geänderte Teile ersetzen, damit niemand beim Tippen unterbrochen wird
function tausche(bau, wo) {
  const neu = h('div', null, bau());
  for (const w of wo) {
    const a = $(w), b = neu.querySelector(w); if (!a || !b) continue;
    const aktiv = document.activeElement; if (a.contains(aktiv) && aktiv.tagName === 'SELECT') continue;
    const d = a.querySelector('details'), e = b.querySelector('details'); if (d && e) e.open = d.open;
    if (a.outerHTML === b.outerHTML) continue;
    const i = a.contains(aktiv) ? [...a.querySelectorAll('button,[tabindex]')].indexOf(aktiv) : -1, unten = a.scrollTop;
    a.replaceWith(b); b.scrollTop = b.matches('.verlauf,.teamverlauf') ? b.scrollHeight : unten;
    if (i >= 0) { const z = b.querySelectorAll('button,[tabindex]')[i]; if (z) z.focus({ preventScroll: true }); }
  }
}

// ---------- Lobby ----------
function lobby() {
  const leiter = G.leiter === G.ich, stelle = d => ab(async () => { await gruppenWeg('einstellen', d); await holen(); });
  const da = G.leute.filter(l => l.aktiv).length, wahlfeld = (l, w, werte, f) => h('label', null, l, h('select', { onchange: e => { const x = e.target.value; e.target.blur(); stelle(f(x))(); } }, werte.map(([k, t]) => h('option', { value: String(k), selected: String(k) === String(w) }, txt(haupt1(t))))));
  return h('main.seite.schmal.lobby', null, h('h1', null, 'Ihre Arbeitsgruppe'), h('p', null, 'Wer mitspielen will, wählt Ihre Gruppe in der Übersicht aus.'),
    h('ul.leute', null, G.leute.map(l => h('li', { class: l.aktiv ? '' : 'weg' }, h('b', null, txt(l.name)), l.id === G.leiter && h('span.klein', null, ' ', 'Leitung'), !l.aktiv && h('span.klein', null, ' ', 'gerade nicht da')))),
    h('section.karte.einstellung', null, leiter ? [
      h('div.arten', null, ['team', 'duell'].map(a => h('button', { class: G.art === a ? 'an' : '', 'aria-pressed': String(G.art === a), onclick: stelle({ art: a }) }, h('b', null, spielart(a)), h('span', null, a === 'team' ? 'Sie lösen ein Ticket gemeinsam. Alle sehen dasselbe und entscheiden zusammen. 2 bis 5 Personen.' : 'Alle lösen gleichzeitig denselben Fall, jeder für sich. Die meisten Punkte gewinnen. 2 bis 8 Personen.')))),
      h('div.zwei', null, wahlfeld('Fall', G.fall, [['zufall', 'Zufälliger Fall'], ...K.level.filter(l => l.frei).flatMap(l => l.faelle).filter(f => f.offen).map(f => [f.id, f.titel])], x => ({ fall: x })),
        G.art === 'duell' && wahlfeld('Zeitlimit', G.limit, [0, 10, 15, 20, 30, 45].map(n => [n, n ? `${n} Minuten` : 'ohne Zeitlimit']), x => ({ limit: Number(x) })))]
      : [h('h3', null, spielart(G.art)), h('p', null, G.titel || 'Zufälliger Fall', G.art === 'duell' && [' · ', G.limit ? `${G.limit} Minuten` : 'ohne Zeitlimit']), h('p', null, `${G.leiterName} wählt den Fall aus und startet das Spiel.`)]),
    h('div.leiste.lobbyfuss', null, h('button.leise', { onclick: ab(aussteigen) }, 'Gruppe verlassen'), leiter && h('button.haupt', { disabled: da < 2, onclick: ab(async () => { await gruppenWeg('start'); await holen(); }) }, 'Spiel starten'), leiter && da < 2 && h('span.klein', null, 'Warten Sie auf mindestens eine weitere Person.')));
}
async function aussteigen() { const id = G.id; if (G.status === 'spiel' && !await frage('Wirklich aus der laufenden Gruppe aussteigen?') || !G || G.id !== id) return; await gruppenWeg('weg'); await start(); }

// ---------- Leiste über dem Spiel ----------
function zeigeRest() { const e = $('.rest'); if (e && G && G.bis) e.replaceChildren(knoten(`Noch ${Math.max(1, Math.ceil((G.bis - Date.now()) / 60000))} Minuten`)); }
const stufe = x => x.raus ? 'ausgestiegen' : x.fertig ? 'fertig' : G.status === 'fertig' ? 'nicht fertig' : `Schritt ${x.schritt}`;
function gruppenkopf() {
  if (G.art === 'duell') return h('section.gruppenkopf', null, h('b', null, 'Zwischenstand'), h('ol.stand', null, (G.tabelle || []).map(x => h('li', { class: (x.id === G.ich ? 'ich' : '') + (x.raus ? ' weg' : '') }, h('b.pos', null, txt(String(x.platz))), h('span', null, h('b', null, txt(x.name)), ' ', h('small', null, stufe(x))), h('b.mono', null, txt(String(x.punkte)))))),
    h('span.rest', null, G.bis ? `Noch ${Math.max(1, Math.ceil((G.bis - Date.now()) / 60000))} Minuten` : ''), G.leiter === G.ich && h('button.leise', { onclick: ab(async () => { const id = G.id; if (await frage('Den Wettkampf für alle beenden? Es zählen die Punkte bis jetzt.') && G && G.id === id) { await gruppenWeg('ende'); await holen(); } }) }, 'Wettkampf beenden'), h('button.leise', { onclick: ab(aussteigen) }, 'Gruppe verlassen'));
  const p = G.vorschlag;
  return h('section.gruppenkopf', null, h('b', null, 'Ihr Team'), h('ul.stand', null, G.leute.map(l => h('li', { class: (l.id === G.ich ? 'ich' : '') + (l.aktiv ? '' : ' weg') }, h('b.pos', null, p && l.ja ? '✓' : ''), h('span', null, h('b', null, txt(l.name)), !l.aktiv && h('small', null, ' ', 'gerade nicht da'))))),
    h('button.leise', { onclick: ab(aussteigen) }, 'Gruppe verlassen'),
    p ? h('div.vorschlag', { role: 'status' }, h('div', null, h('b', null, p.text), p.inhalt && h('p', null, p.inhalt), h('p.klein', null, `${p.ja} von ${p.von_n} haben zugestimmt`)), h('div.leiste', null, p.von === G.ich ? h('button.zweit', { onclick: stimme('nein') }, 'Vorschlag zurückziehen') : [h('button.zweit', { onclick: stimme('nein') }, 'Nicht einverstanden'), !p.ichJa && h('button.haupt', { onclick: stimme('ja') }, 'Zustimmen')]))
      : h('p.klein.vorschlagleer', null, 'Alle im Team wählen gemeinsam aus. Entscheidungen gelten erst, wenn alle zustimmen.'));
}
const stimme = was => ab(async () => { await gruppenWeg(was); await holen(); });
const dranText = () => h('p.klein.dran', null, G.dran ? '' : 'Sie waren gerade dran. Jetzt fragt oder testet jemand anderes.');
const teamchat = () => h('aside.teamchat', null, h('h3', null, 'Team-Chat'), h('p.klein', null, 'Nachrichten werden nach 12 Stunden gelöscht.'), h('div.teamverlauf', { tabindex: '0' }, G.chat.length ? G.chat.map(m => h('p', { class: m.vonId === G.ich ? 'ich' : '' }, h('b', null, txt(m.name + ': ')), txt(m.text))) : h('p.klein', null, 'Noch keine Nachrichten.')),
  h('form.eingabe', { onsubmit: ab(async e => { e.preventDefault(); const f = e.target.text, t = f.value.trim(); if (!t) return; await gruppenWeg('chat', { text: t }); if (f.value.trim() === t) f.value = ''; await holen(); }) }, h('input', { name: 'text', maxlength: 300, placeholder: 'Nachricht an das Team ...', 'aria-label': 'Nachricht an das Team ...', autocomplete: 'off' }), h('button', null, 'Senden')));

// ---------- Ticket gemeinsam ausfüllen ----------
let offeneFelder = {}, feldTimer = null;
function feldSenden(n, t) { offeneFelder[n] = t; clearTimeout(feldTimer); feldTimer = setTimeout(() => ab(felderFertig)(), 400); }
async function felderFertig() {
  clearTimeout(feldTimer);
  for (const [n, t] of Object.entries(offeneFelder)) { try { await gruppenWeg('feld', { n, text: t }); } catch (e) { delete offeneFelder[n]; throw e; } if (offeneFelder[n] === t) delete offeneFelder[n]; }
}

// ---------- Ergebnis ----------
const rundeKnopf = () => h('span.runde', null, h('button.zweit', { onclick: ab(async () => { const r = G.weiter ? { id: G.weiter, beitreten: true } : await gruppenWeg('runde'); if (r.beitreten) await api(`api/gruppe/${r.id}/bei`, {}); await gruppe(r.id); }) }, G.weiter ? 'Zur neuen Runde' : 'Neue Runde'));
function duellErgebnis() {
  const t = G.tabelle, fertig = G.status === 'fertig', erste = t.filter(x => x.platz === 1 && !x.raus), mm = s => s == null ? '–' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  app.replaceChildren(kopf(G.titel), h('main.seite.schmal.duell', null,
    h('h1', null, !fertig ? 'Sie sind fertig.' : erste.length === 1 ? `${erste[0].name} gewinnt!` : 'Unentschieden'), h('p', null, fertig ? 'Bei gleichen Punkten gewinnt, wer schneller war.' : 'Warten Sie, bis alle fertig sind. Danach sehen Sie die Musterlösung.'), h('p.rest', null, !fertig && G.bis ? `Noch ${Math.max(1, Math.ceil((G.bis - Date.now()) / 60000))} Minuten` : ''),
    h('div.rahmen', null, h('table.rang', null, h('thead', null, h('tr', null, ['Platz', 'Name', 'Punkte', 'Zeit', 'Stand'].map(x => h('th', null, x)))), h('tbody', null, t.map(x => h('tr', { class: x.id === G.ich ? 'ich' : '' }, h('td', null, txt(String(x.platz))), h('td', null, txt(x.name)), h('td', null, txt(String(x.punkte))), h('td', null, txt(mm(x.dauer))), h('td', null, x.fertig ? sterne(x.sterne) : stufe(x))))))),
    h('div.leiste', null, fertig && t.some(x => x.id === G.ich && x.fertig) && h('button.zweit', { onclick: ab(async () => { V = await api('api/versuch/' + G.mein); G.auswertung = true; auswertung(); }) }, 'Meine Auswertung'), fertig && rundeKnopf(), h('button.haupt', { onclick: ab(start) }, 'Zur Übersicht'))));
}
const teamBeitrag = () => h('section', null, h('h2', null, 'So haben Sie zusammengearbeitet'), h('div.rahmen', null, h('table.rang', null, h('thead', null, h('tr', null, ['Name', 'Fragen an den Kunden gestellt', 'Auswahl', 'Tests', 'Ticketfelder', 'Vorschläge'].map(x => h('th', null, x)))), h('tbody', null, G.leute.map(l => h('tr', { class: l.id === G.ich ? 'ich' : '' }, h('td', null, txt(l.name)), ['sagen', 'wahl', 'test', 'feld', 'vorschlag'].map(k => h('td', null, txt(String(l.beitrag[k] || 0))))))))), h('p.klein', null, 'Team-Ergebnisse zählen nicht für die Rangliste und die Freischaltung.'), K.heft && h('p.klein', null, 'Team-Ergebnisse zählen auch nicht für das Lernportfolio.'));
