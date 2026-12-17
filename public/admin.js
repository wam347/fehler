'use strict';
const app = $('#app'); let D = null;
const NAMEN = { infos: 'Informationen', komm: 'Kommunikation', theorie: 'Theorien', test: 'Tests', plan: 'Plan', check: 'Prüfung', doku: 'Dokumentation' };
const ab = f => async (...a) => { try { await f(...a); } catch (e) { if (e.status === 401 && D) { D = null; anmeldung(); } toast(e.message); } };
const post = (w, d) => api('api/lehrer/' + w, d || {});
function anmeldung() {
  app.replaceChildren(h('main.login', null, h('section', null, h('img', { src: 'icon.svg', alt: '', width: '72' }), h('h1', null, 'Lehrerbereich'), h('p.klein', null, h('a', { href: './' }, 'Zum Spiel'))),
    h('form.karte', { onsubmit: ab(async e => { e.preventDefault(); await post('anmelden', Object.fromEntries(new FormData(e.target))); await start(); }) }, h('label', null, 'Benutzername', h('input', { name: 'login', required: true, autocomplete: 'username' })), h('label', null, 'Passwort', h('input', { name: 'pw', type: 'password', required: true, autocomplete: 'current-password' })), h('button.haupt', null, 'Anmelden'))));
}
async function start() { D = await api('api/lehrer/start'); haupt(); }
const kopf = () => h('header.kopf', null, h('a.marke', { href: '#', onclick: ab(async e => { e.preventDefault(); await start(); }) }, h('img', { src: 'icon.svg', alt: '', width: '30' }), 'Lehrerbereich'), h('div.mitte', null, D.name), h('button.leise', { onclick: ab(async () => { await post('abmelden'); D = null; anmeldung(); }) }, 'Abmelden'));
const formular = (weg, knopf, felder, danach) => h('form.zeile', { onsubmit: ab(async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); if ('admin' in d) d.admin = true; await post(weg, d); toast('Gespeichert.', true); e.target.reset(); if (danach !== false) await start(); }) }, felder.map(([n, l, t]) => h('label', null, l, h('input', { name: n, type: t || 'text', required: t !== 'checkbox' }))), h('button.zweit', null, knopf));
function haupt() {
  const ki = D.ki;
  app.replaceChildren(kopf(), h('main.seite', null, h('h1', null, 'Klassen'),
    D.klassen.map(k => {
      const sende = ab(async d => { await post('klasse/aendern', Object.assign({ id: k.id }, d)); Object.assign(k, d); toast('Gespeichert.', true); });
      const haken = (an, text, f, aus) => h('label.haken', null, h('input', { type: 'checkbox', checked: an, disabled: !!aus, onchange: e => f(e.target.checked) }), text);
      return h('section.karte.klasse', null, h('div.levelkopf', null, h('h2', null, k.name), h('p', null, `${k.anzahl} Schüler · Klassencode `, h('b.mono.code', null, k.code), D.admin ? ` · ${k.lehrer || ''}` : '')),
        h('div.hakenliste', null, D.level.map(l => haken(k.themen.includes(l.id), `${l.id} ${l.titel}`, an => sende({ themen: an ? [...k.themen, l.id] : k.themen.filter(x => x !== l.id) })))),
        h('div.hakenliste', null, haken(k.reihenfolge, 'Fälle der Reihe nach freischalten (ab 50 Punkten)', an => sende({ reihenfolge: an })), haken(k.ki, ki.bereit ? 'KI-Kunden einschalten (gilt für neue Versuche)' : 'KI-Kunden (erst nach Einrichtung möglich)', an => sende({ ki: an }), !ki.bereit)),
        h('div.leiste', null, h('button.haupt', { onclick: ab(() => klasse(k.id)) }, 'Ergebnisse ansehen'), h('a.knopf.zweit', { href: 'api/lehrer/csv?id=' + k.id }, 'CSV für Excel'), h('button.leise', { onclick: ab(async () => { const n = prompt(`Klasse mit allen Schülern und Ergebnissen endgültig löschen? Zur Bestätigung den Namen eingeben: ${k.name}`); if (n == null) return; await post('klasse/loeschen', { id: k.id, name: n }); await start(); }) }, 'Klasse löschen')));
    }), formular('klasse/neu', 'Klasse anlegen', [['name', 'Neue Klasse, zum Beispiel TAI11 2026/27']]),
    h('h1', null, 'KI-Kunden'), h('section.karte', null, ki.bereit ? [h('p', null, 'Eingerichtet: ', h('b', null, ki.modell), ' über ', h('span.mono', null, ki.adresse)), h('p.klein', null, `Seit dem Start: ${ki.ok} Antworten, ${ki.fehler} Fehler${ki.ms ? `, zuletzt ${(ki.ms / 1000).toFixed(1).replace('.', ',')} Sekunden` : ''}.${ki.letzterFehler ? ' Letzter Fehler: ' + ki.letzterFehler : ''}`)] : h('p', null, 'Noch keine KI eingerichtet. Das Spiel läuft ohne KI mit festen Kundenantworten. Setzen Sie in Portainer KI_URL und KI_MODELL (bei Online-Anbietern auch KI_KEY).'),
      ki.bereit && h('button.zweit', { onclick: ab(async e => { const b = e.target; b.disabled = true; b.textContent = 'Die KI antwortet ...'; try { const r = await post('ki/test'); b.after(h('p', null, `Antwort nach ${(r.ms / 1000).toFixed(1).replace('.', ',')} Sekunden: „${r.antwort}“`)); } finally { b.disabled = false; b.textContent = 'Verbindung testen'; } }) }, 'Verbindung testen')),
    D.admin && [h('h1', null, 'Lehrkräfte'), h('section.karte', null, h('ul', null, D.lehrer.map(l => h('li', null, `${l.name} (${l.login})${l.admin ? ', Administrator' : ''} `, l.login !== 'admin' && h('button.leise', { onclick: ab(async () => { if (!confirm(`${l.name} löschen? Die Klassen gehen an Sie über.`)) return; await post('lehrer/loeschen', { id: l.id }); await start(); }) }, 'Löschen')))), formular('lehrer/neu', 'Lehrkraft anlegen', [['name', 'Name'], ['login', 'Benutzername'], ['pw', 'Passwort', 'password'], ['admin', 'Administrator', 'checkbox']]))],
    h('h1', null, 'Eigenes Passwort'), h('section.karte', null, formular('passwort', 'Passwort ändern', [['alt', 'Altes Passwort', 'password'], ['neu', 'Neues Passwort', 'password']], false))));
}
async function klasse(id) {
  const k = await api('api/lehrer/klasse?id=' + id);
  app.replaceChildren(kopf(), h('main.seite.breit', null, h('button.leise', { onclick: ab(start) }, '← Alle Klassen'), h('h1', null, k.name), k.schueler.length ? h('div.rahmen', null, h('table.matrix', null, h('thead', null, h('tr', null, h('th', null, 'Schüler'), k.faelle.map(f => h('th', { title: f.titel }, f.id)), h('th', null, 'Gelöst'))),
    h('tbody', null, k.schueler.map(s => h('tr', null, h('th', null, h('button.link', { onclick: ab(() => schueler(s.id, id)) }, s.name)), k.faelle.map(f => { const b = s.beste[f.id]; return h('td', { class: b ? b.summe >= 70 ? 'gut' : b.summe >= 50 ? 'mittel' : 'schlecht' : '', title: b ? `${f.titel}: ${b.n} Versuche, erster Versuch ${b.erste} Punkte` : null }, b ? [b.summe, b.n > 1 && h('small', null, ` (${b.erste})`)] : ''); }), h('td', null, Object.values(s.beste).filter(b => b.summe >= 50).length)))))) : h('p', null, 'Noch keine Schüler. Geben Sie den Klassencode weiter.'), h('p.klein', null, 'Bestes Ergebnis je Fall, in Klammern der erste Versuch. Nach jedem Versuch ist die Musterlösung sichtbar, deshalb ist für eine Bewertung der erste Versuch aussagekräftiger. Klicken Sie auf einen Namen, um Gespräche und Tickets zu lesen.')));
  scrollTo(0, 0);
}
async function schueler(id, kid) {
  const s = await api('api/lehrer/schueler?id=' + id);
  app.replaceChildren(kopf(), h('main.seite', null, h('button.leise', { onclick: ab(() => klasse(kid)) }, '← Zur Klasse'), h('h1', null, s.name),
    h('div.leiste', null, h('button.zweit', { onclick: ab(async () => { if (!confirm('Neues Passwort erzeugen?')) return; const r = await post('schueler/passwort', { id }); prompt('Neues Passwort (bitte weitergeben):', r.pw); }) }, 'Passwort zurücksetzen'), h('button.leise', { onclick: ab(async () => { if (!confirm(`${s.name} mit allen Ergebnissen endgültig löschen?`)) return; await post('schueler/loeschen', { id }); await klasse(kid); }) }, 'Schüler löschen')),
    s.versuche.length ? s.versuche.map(v => h('details.karte', null, h('summary', null, h('b', null, v.fallTitel), ` – ${v.summe} Punkte, ${new Date(v.ende).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}`), h('p.klein', null, Object.keys(v.max).map(k => `${NAMEN[k]} ${v.punkte[k]}/${v.max[k]}`).join(' · '), ` · Eigene Sätze: ${v.eigen} von ${v.n}`, v.ki ? ' · mit KI-Kunde' : ''),
      h('h3', null, 'Gespräch'), v.verlauf.map(m => h('p', { class: m.von === 't' ? 'ich' : '' }, h('b', null, m.von === 't' ? 'Schüler: ' : v.kunde.n + ': '), m.text, m.karte ? ' (Satzkarte)' : '')), h('h3', null, 'Ticket'), h('dl', null, [['Problem', 'problem'], ['Ursache', 'ursache'], ['Maßnahmen', 'massnahmen'], ['Teile', 'teile'], ['Minuten', 'zeit'], ['Erklärung an den Kunden', 'erklaerung']].map(([l, f]) => [h('dt', null, l), h('dd', null, v.doku[f] || '–')])), h('h3', null, 'Hinweise des Spiels'), h('ul', null, v.tipps.map(t => h('li', null, t))))) : h('p', null, 'Noch kein Ticket abgeschlossen.')));
  scrollTo(0, 0);
}
start().catch(e => { anmeldung(); if (e.status !== 401) toast(e.message); });
