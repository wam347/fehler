'use strict';
const app = $('#app'); let REG = true, K = null, V = null, wahl = [], G = null, lauf = 0, laut = false, zeigKarten = true, entwurf = {};
try { laut = localStorage.laut === '1'; zeigKarten = localStorage.karten !== '0'; } catch {}
const merk = (k, w) => { try { localStorage[k] = w; } catch {} };
const ab = f => async (...a) => { try { await f(...a); } catch (e) { if (e.status === 401 && K) { K = V = null; verlasse(); anmeldung(); } toast(e.message); } };

// ---------- Lernportfolio (Heft) ----------
// Aus Heft geöffnet? Token und Angaben zum Blatt merken und aus der Adresszeile nehmen, damit sie nicht weitergegeben werden.
// HEFT bleibt nur gesetzt, bis das Konto verbunden ist.
let HEFT = null, heftZeit = 0, heftSprung = false; const IM_RAHMEN = window.parent !== window;
{ const q = new URLSearchParams(location.search); if (q.get('heft_token')) { HEFT = { heftToken: q.get('heft_token'), level: q.get('level') || '', fall: q.get('fall') || '', anzahl: q.get('anzahl') || '' }; try { history.replaceState(null, '', location.pathname); } catch {} } }
async function heftStart() {
  if (!HEFT) return;
  try { const r = await api('api/heft', HEFT); if (!r.verbinden) { HEFT = null; heftSprung = true; } if (r.lehrkraft) toast('Vorschau für Lehrkräfte: Es werden nur Punkte von Schülerinnen und Schülern übertragen.', true); }
  catch (e) { HEFT = null; dialog('Lernportfolio', h('p', null, e.message)); }
}
// Neuer Stand vom Server. Wurde etwas übertragen, zeigt Heft es sofort an.
function heftNeu(x) { K.heft = x; if (x && x.zeit !== heftZeit) { heftZeit = x.zeit; if (IM_RAHMEN) window.parent.postMessage({ type: 'heft-result' }, '*'); } }
// Nächster ungelöster Fall des Blatts, ein angefangener zuerst
const heftFall = ausser => { const l = K.heft ? K.level.flatMap(x => x.faelle).filter(f => K.heft.offen.includes(f.id) && f.id !== ausser) : []; return l.find(f => f.laufend) || l[0]; };
const heftStand = () => K.heft && h('p', null, h('b', null, `📓 ${zahl(K.heft.punkte)} von ${K.heft.max} Punkten im Lernportfolio`), K.heft.fehler && h('span.heftfehler', null, 'Die Übertragung hat nicht geklappt. Das Spiel versucht es weiter.'));
const zahl = x => String(x).replace('.', ',');
// Rückfrage im eigenen Fenster: Browser sperren confirm() in eingebetteten Seiten
const frage = t => new Promise(ok => { const d = h('dialog', { onclose: () => { d.remove(); ok(d.returnValue === 'ja'); } }, h('p', null, t), h('div.leiste', null, h('button.zweit', { onclick: () => d.close() }, 'Abbrechen'), h('button.haupt', { onclick: () => d.close('ja') }, 'Ja'))); document.body.append(d); d.showModal(); });

// ---------- Sprachwahl ----------
let zuletzt = () => {};
function sprachwahl() {
  return h('select.sprache', { 'aria-label': 'Sprache', onchange: ab(async e => {
    modus = e.target.value; merk('sprache', modus); document.documentElement.lang = modus === 'en' ? 'en' : 'de';
    if (K) { if (G) { K = await api('api/karte'); G.sig = ''; G.neuZeichnen = true; if (V && V.schritt && G.art === 'duell') V = await api('api/versuch/' + V.id); await holen(); } else if (V) { const id = V.id; K = await api('api/karte'); V = await api('api/versuch/' + id); spiel(); } else await start(); } else zuletzt();
  }) }, [['de', 'Deutsch'], ['en', 'English'], ['de-uk', 'Deutsch + Українська'], ['de-tr', 'Deutsch + Türkçe']].map(([w, t]) => h('option', { value: w, selected: w === modus }, document.createTextNode(t))));
}

// ---------- Anmeldung ----------
function anmeldung(neu) {
  verlasse();
  if (!REG) neu = false; // Anmeldung nur über die zentrale Benutzerverwaltung
  zuletzt = () => anmeldung(neu);
  const feld = (n, l, o = {}) => h('label', null, l, h('input', Object.assign({ name: n, required: true, autocomplete: 'off' }, o)));
  const vorschau = h('p.klein'), zeig = () => { const f = form.elements, v = f.first.value.trim(), l = f.last.value.trim(); const gr = x => x.charAt(0).toUpperCase() + x.slice(1); vorschau.replaceChildren(v && l ? knoten(`Ihr Benutzername wird: ${gr(v)}.${gr(l.toLowerCase())}`) : ''); };
  const form = h('form.karte', { onsubmit: ab(async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const r = await api(neu ? 'api/registrieren' : 'api/anmelden', Object.assign(d, HEFT)); heftSprung = !!HEFT; HEFT = null; await start(); if (neu) willkommen(r.login); }) },
    HEFT && h('p.hinweis', null, 'Melden Sie sich einmal an. Danach ist Ihr Konto mit dem Lernportfolio verbunden und Ihre Punkte werden übertragen.'),
    REG && h('div.tabs', null, h('button', { type: 'button', class: neu ? '' : 'an', onclick: () => anmeldung(false) }, 'Anmelden'), h('button', { type: 'button', class: neu ? 'an' : '', onclick: () => anmeldung(true) }, 'Neu registrieren')),
    neu ? [feld('code', 'Klassencode (von der Lehrkraft)', { maxlength: 6, class: 'code', autocapitalize: 'characters' }), feld('first', 'Vorname', { maxlength: 30, oninput: () => zeig() }), feld('last', 'Erster Buchstabe des Nachnamens', { maxlength: 3, class: 'kurz', oninput: () => zeig() }), vorschau, feld('pw', 'Passwort (mindestens 6 Zeichen)', { type: 'password', autocomplete: 'new-password' })]
      : [feld('login', REG ? 'Benutzername (zum Beispiel Max.M)' : 'Benutzername', { autocomplete: 'username', autocapitalize: 'none' }), feld('pw', 'Passwort', { type: 'password', autocomplete: 'current-password' })],
    h('button.haupt', null, neu ? 'Registrieren' : 'Anmelden'));
  app.replaceChildren(h('main.login', null, h('section', null, h('img', { src: 'icon.svg', alt: '', width: '72' }), h('h1', null, 'Ticket offen'), h('p', null, 'Das Telefon klingelt. Ein Kunde hat ein Problem mit seinem PC. Finden Sie heraus, was los ist, und bleiben Sie dabei freundlich.'), h('p', null, sprachwahl()), h('div.leiste', null, h('button.leise', { onclick: anleitung }, 'Anleitung'), h('button.leise', { onclick: () => lexikon() }, 'Lexikon'), h('a.leise', { href: 'admin', target: IM_RAHMEN ? '_blank' : null }, 'Zum Lehrerbereich'))), form));
}
function dialog(titel, ...inhalt) { const d = h('dialog', { onclose: () => d.remove() }, h('h2', null, titel), ...inhalt, h('button.haupt', { onclick: () => d.close() }, 'Schließen')); document.body.append(d); d.showModal(); return d; }
const willkommen = l => dialog('Willkommen im IT-Service', h('p', null, 'Ihr Benutzername ist:', ' ', h('b.mono', null, l)), h('p', null, 'Bitte notieren Sie ihn. Sie brauchen ihn beim nächsten Anmelden.'));
const anleitung = () => dialog('So funktioniert es', h('ol', null, ['Problem identifizieren: Sprechen Sie mit dem Kunden. Stellen Sie offene Fragen (Was? Wann?) und geschlossene Fragen (Ja/Nein).', 'Theorie aufstellen: Wählen Sie mögliche Ursachen. Die einfachsten zuerst.', 'Theorie testen: Führen Sie Tests durch und nennen Sie die Ursache. Auch hier: einfach vor schwierig.', 'Plan umsetzen: Bringen Sie die richtigen Schritte in die richtige Reihenfolge. Denken Sie an die Datensicherung.', 'Funktion prüfen: Was testen Sie am Ende? Was beugt vor?', 'Dokumentieren: Füllen Sie das Ticket aus und erklären Sie dem Kunden die Lösung ohne Fachwörter.'].map(t => h('li', null, t))), h('p', null, 'Unbekannte Wörter finden Sie im Lexikon.'), modus !== 'de' && h('p', null, 'Schreiben Sie Ihre Fragen auf Deutsch. Die zweite Sprache hilft Ihnen beim Verstehen.'), h('p', null, 'Im Team-Modus lösen Sie ein Ticket gemeinsam. Im Wettkampf lösen alle gleichzeitig denselben Fall.'), h('p', null, 'Ab 60 Punkten öffnet sich der nächste Fall. Sie können jeden Fall wiederholen. Das beste Ergebnis zählt.'));

// ---------- Lexikon ----------
let lexReiter = 'wort', tonCtx = null;
// Tonfolge aus dem deutschen Text: [Dauer, Höhe] je Ton
function tonfolge(t) {
  const f = [...t.matchAll(/(\d+) × (lang|kurz)/g)].flatMap(m => Array(+m[1]).fill([m[2] === 'lang' ? .7 : .16, 880]));
  return f.length ? f : t.startsWith('Hohe') ? Array.from({ length: 8 }, (_, i) => [.25, i % 2 ? 520 : 1040]) : Array(t.startsWith('Viele') ? 10 : 5).fill([t.startsWith('Viele') ? .16 : .5, 880]);
}
function spieleTon(folge) {
  if (tonCtx) tonCtx.close(); const c = tonCtx = new (window.AudioContext || window.webkitAudioContext)(); let z = c.currentTime + .08;
  for (const [d, hz] of folge) { const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = hz; g.gain.value = .06; o.connect(g); g.connect(c.destination); o.start(z); o.stop(z + d); z += d + .18; }
}
function lexikon(level = '') {
  const i = { en: 3, 'de-uk': 4, 'de-tr': 5 }[modus], begriff = l => i && l[6] ? l[6].split(';')[i - 3] : '', liste = h('div.lexliste', { tabindex: '0' });
  const roh = t => document.createTextNode(t), zwei = (de, fremd) => modus === 'en' ? roh(fremd) : i > 3 ? [roh(de), h('span.t2', { lang: zweit() }, roh(fremd))] : roh(de);
  const thema = l => haupt1(THEMEN[l]); // die Nummern 7000 bis 7900 gibt es nur intern
  const suche = h('input', { type: 'search', placeholder: 'Suchen ...', 'aria-label': 'Suchen ...', oninput: () => zeig() });
  const wahlL = h('select', { 'aria-label': 'Alle Themen', onchange: () => zeig() }, h('option', { value: '' }, roh(haupt1('Alle Themen'))), [...new Set(LEXIKON.map(l => l[0]))].map(l => h('option', { value: l, selected: l === level }, roh(thema(l)))));
  const passt = (l, q, text) => (!wahlL.value || l === wahlL.value) && q.every(w => text.toLowerCase().includes(w));
  const worte = q => LEXIKON.filter(l => passt(l[0], q, [l[1], l[2], i && l[i], l[6]].join(' ')));
  const zeilen = (art, q) => TABELLEN.filter(t => t.art === art && passt(t.level, q, [t.gruppe, haupt1(t.gruppe), t.s[0].flat().join(' '), i ? t.s[i - 2].flat().join(' ') : ''].join(' ')));
  const wort = l => h('div', null, h('h3', null, roh(modus === 'en' ? begriff(l) || l[1] : l[1]), ' ', i > 3 && begriff(l) && h('span.t3', { lang: zweit() }, roh(begriff(l) + ' ')), h('span.klein', null, roh(thema(l[0])))), h('p', null, roh(modus === 'en' ? l[3] : l[2])), i > 3 && h('p.t2', { lang: zweit() }, roh(l[i])));
  const tab = (k, r) => h('table.fehler', null, h('thead', null, h('tr', null, k.map(x => h('th', null, x)))), h('tbody', null, r));
  const paare = (t, von = 1) => t.s[0].slice(von).map((p, n) => p.map((x, m) => h('td', null, zwei(x, i ? t.s[i - 2][n + von][m] : ''))));
  const kopfz = t => zwei(t.s[0][0], i ? t.s[i - 2][0] : '');
  const block = { fehler: ts => ts.map(t => h('div.problem', null, h('h4', null, kopfz(t)), tab(['Mögliche Ursache', 'Mögliche Lösung'], paare(t).map(z => h('tr', null, z))))),
    liste: ts => ts.map(t => h('div.problem', null, h('h4', null, kopfz(t)), h('ul', null, t.s[0].slice(1).map((p, n) => h('li', null, zwei(p[0], i ? t.s[i - 2][n + 1][0] : '')))))),
    ton: ts => tab(['Töne', 'Bedeutung', 'Was tun?'], ts.flatMap(t => paare(t).map((z, n, alle) => h('tr', null, !n && h('td.ton', { rowspan: alle.length }, h('b', null, kopfz(t)), h('button.hoer', { type: 'button', title: 'Anhören', 'aria-label': 'Anhören', onclick: () => spieleTon(tonfolge(t.s[0][0])) }, h('span.takt', { 'aria-hidden': 'true' }, tonfolge(t.s[0][0]).map(([d, hz]) => h(d > .3 ? 'i.lang' : hz < 600 ? 'i.tief' : 'i'))))), z)))) };
  const reiter = h('div.tabs.lextabs');
  const zeig = () => {
    const q = suche.value.trim().toLowerCase().split(/\s+/).filter(Boolean), treffer = { wort: worte(q), fehler: zeilen('fehler', q), ton: zeilen('ton', q), liste: zeilen('liste', q) };
    if (!treffer[lexReiter].length) lexReiter = Object.keys(treffer).find(k => treffer[k].length) || lexReiter;
    reiter.replaceChildren(...[['wort', 'Begriffe'], ['fehler', 'Fehlertabellen'], ['ton', 'Pieptöne'], ['liste', 'Checklisten']].map(([k, t]) => h('button', { type: 'button', class: k === lexReiter ? 'an' : '', 'aria-pressed': String(k === lexReiter), disabled: !treffer[k].length, onclick: () => { lexReiter = k; zeig(); } }, t, h('span.zahl', null, roh(String(treffer[k].length))))));
    const tr = treffer[lexReiter], gruppen = new Map(); if (lexReiter !== 'wort') tr.forEach(t => { const k = t.level + '|' + t.gruppe; gruppen.set(k, [...(gruppen.get(k) || []), t]); });
    liste.replaceChildren(...(!tr.length ? [h('p', null, 'Nichts gefunden.')] : lexReiter === 'wort' ? tr.map(wort) : [lexReiter === 'ton' && h('p.hinweis', null, 'Die Bedeutung hängt vom Hersteller und der BIOS-Version ab. Entscheidend ist immer das Mainboard-Handbuch.'), ...[...gruppen].map(([k, ts]) => h('section', null, h('h3.gruppe', null, ts[0].gruppe, ' ', h('span.klein', null, roh(thema(ts[0].level)))), block[lexReiter](ts)))].filter(Boolean)));
    liste.scrollTop = 0; };
  zeig(); const d = dialog('Lexikon', h('div.zwei', null, suche, wahlL), reiter, liste); d.classList.add('lex'); d.addEventListener('close', () => { if (tonCtx) { tonCtx.close(); tonCtx = null; } });
}
// ---------- Rangliste und Chat ----------
async function rangliste() {
  const r = await api('api/rangliste');
  dialog('Rangliste Ihrer Klasse', r.liste.length ? h('table.rang', null, h('thead', null, h('tr', null, ['Platz', 'Name', 'Gelöst', 'Sterne', 'Punkte'].map(t => h('th', null, t)))), h('tbody', null, r.liste.map(x => h('tr', { class: x.id === r.ich ? 'ich' : '' }, [x.platz, x.name, x.geloest, x.sterne, x.punkte].map(w => h('td', null, document.createTextNode(w))))))) : h('p', null, 'Noch kein Ticket abgeschlossen.'));
}
let chatTimer = null, chatSeit = 0; try { chatSeit = Number(localStorage.chatSeit) || 0; } catch {}
async function chat() {
  const box = h('div.verlauf.chat', { tabindex: '0' }), feld = h('input', { maxlength: 300, placeholder: 'Nachricht ...', 'aria-label': 'Nachricht ...', autocomplete: 'off' }); let stand = '';
  const zeig = r => { const neu = JSON.stringify(r.nachrichten.map(n => n.id)); if (neu === stand) return; stand = neu;
    box.replaceChildren(...(r.nachrichten.length ? r.nachrichten.map(n => h('div.msg.' + (n.vonId === r.ich ? 't' : 'k'), null, h('small.von', null, document.createTextNode(n.name), n.lehrer && [' · ', 'Lehrkraft']), document.createTextNode(n.text))) : [h('p.klein', null, 'Noch keine Nachrichten.')])); box.scrollTop = 1e6;
    if (r.nachrichten.length) { chatSeit = r.nachrichten.at(-1).zeit; merk('chatSeit', chatSeit); punktChat(false); } };
  const r = await api('api/chat');
  const d = dialog('Klassen-Chat', h('p.klein', null, 'Alle in der Klasse und Ihre Lehrkräfte können mitlesen. Helfen Sie sich gegenseitig, aber verraten Sie keine Lösungen.'), h('p.klein', null, 'Nachrichten werden nach 12 Stunden gelöscht.'), box, h('form.eingabe', { onsubmit: ab(async e => { e.preventDefault(); if (!feld.value.trim()) return; const r = await api('api/chat', { text: feld.value }); feld.value = ''; zeig(r); }) }, feld, h('button.haupt', null, 'Senden')));
  zeig(r); feld.focus();
  const t = setInterval(async () => { try { zeig(await api('api/chat')); } catch {} }, 4000); d.addEventListener('close', () => clearInterval(t));
}
const punktChat = an => document.querySelectorAll('.chatknopf').forEach(b => b.classList.toggle('neu', an));
async function chatPruefen() { if (!K || !K.chat || document.hidden) return; try { const r = await api('api/chat?seit=' + chatSeit); punktChat(r.nachrichten.some(n => n.vonId !== r.ich)); } catch {} }
setInterval(chatPruefen, 20000);

// ---------- Übersicht ----------
async function start() { verlasse(); K = await api('api/karte'); V = null; heftNeu(K.heft);
  const sprung = heftSprung; heftSprung = false;
  if (K.vorschau && !sprung && !IM_RAHMEN) { await api('api/abmelden', {}); K = null; return anmeldung(); } // Startseite direkt geöffnet
  // Aus Heft geöffnet: gleich zum passenden Fall. Wer gerade in einer Arbeitsgruppe spielt, kommt zuerst zur Übersicht
  if (sprung && !K.gruppe && heftFall()) return oeffne(heftFall());
  uebersicht(); chatPruefen(); if (K.gruppen) offeneGruppen(); }
const kopf = (...mitte) => h('header.kopf', null, h('a.marke', { href: '#', onclick: ab(async e => { e.preventDefault(); await start(); }) }, h('img', { src: 'icon.svg', alt: '', width: '30' }), 'Ticket offen'), h('div.mitte', null, ...mitte), h('nav', null, h('button.leise', { onclick: anleitung }, 'Anleitung'), h('button.leise', { onclick: () => lexikon(V ? V.fall.slice(0, 4) : '') }, 'Lexikon'), K.rangliste && h('button.leise', { onclick: ab(rangliste) }, 'Rangliste'), K.chat && h('button.leise.chatknopf', { onclick: ab(chat) }, 'Chat'), sprachwahl(), h('button.leise', { onclick: ab(async () => { await api('api/abmelden', {}); K = V = null; anmeldung(); }) }, 'Abmelden')));
function uebersicht() {
  const alle = K.level.filter(l => l.frei).flatMap(l => l.faelle), fertig = alle.filter(f => f.beste && f.beste.summe >= 60), suche = l => l.find(f => f.laufend) || l.find(f => f.offen && !(f.beste && f.beste.summe >= 60));
  const blatt = K.heft && K.heft.faelle && alle.filter(f => K.heft.faelle.includes(f.id)), naechster = blatt && suche(blatt) || suche(alle);
  const ticket = f => h('button.ticket', { class: f.beste && f.beste.summe >= 60 ? 'ok' : f.laufend ? 'lauf' : '', disabled: !f.offen, onclick: ab(() => oeffne(f)) }, h('b', null, f.titel), h('span', null, typeof f.kunde === 'string' ? f.kunde : [f.kunde[0], ', ', f.kunde[1]]), h('span.fuss', null, !f.offen ? 'Noch gesperrt' : f.laufend ? 'In Arbeit' : f.beste ? [sterne(f.beste.sterne), ' ', `${f.beste.summe} Punkte`] : 'Offen'));
  app.replaceChildren(kopf(`${K.login} · ${K.klasse}`), h('main.seite', null,
    h('div.anfang', null, h('div', null, h('h1', null, `Hallo ${K.name}`), h('p', null, `${fertig.length} von ${alle.length} Tickets gelöst, ${alle.reduce((a, f) => a + (f.beste ? f.beste.sterne : 0), 0)} Sterne gesammelt.`), K.ki && h('p.klein', null, 'Die Kunden werden von einer KI gespielt. Geben Sie bitte keine persönlichen Daten ein.')),
      naechster && h('button.haupt.gross', { onclick: ab(() => oeffne(naechster)) }, naechster.laufend ? 'Ticket fortsetzen' : 'Nächstes Ticket annehmen', h('small', null, naechster.titel))),
    K.heft && h('section.level.heft', null, h('div.levelkopf', null, h('h2', null, 'Zählt für Ihr Lernportfolio')), heftStand(),
      !K.heft.max ? h('p', null, 'Dieses Thema ist noch nicht freigegeben. Bitte fragen Sie Ihre Lehrkraft.') : K.heft.fertig ? h('p', null, 'Alles erledigt. Mit einem besseren Ergebnis steigen Ihre Punkte noch.') : K.heft.anzahl > 0 && h('p', null, `So viele gelöste Fälle reichen: ${K.heft.anzahl}. Die besten Ergebnisse zählen.`),
      blatt && h('div.tickets', null, blatt.map(ticket))),
    K.gruppen && h('section.gruppen'),
    K.level.map(l => h('section.level', { class: l.frei ? '' : 'zu' }, h('div.levelkopf', null, h('h2', null, l.titel), h('p', null, l.frei ? l.text : ['🔒 ', 'Noch nicht freigegeben'])), l.frei &&
      h('div.tickets', null, l.faelle.map(ticket))))));
  scrollTo(0, 0);
}
async function oeffne(f) { const id = f.laufend || (await api('api/start', { fall: f.id })).id; V = await api('api/versuch/' + id); wahl = []; entwurf = {}; spiel(true); }

// ---------- Spiel ----------
const team = () => !!G && G.art === 'team' && G.status === 'spiel';
// Im Team schickt tu() nur den Vorschlag ab; gezeichnet wird, was der Server danach meldet
const tu = async (was, d) => { if (team()) { await api(`api/versuch/${V.id}/${was}`, d || {}); return holen(); } V = await api(`api/versuch/${V.id}/${was}`, d || {}); if (V.heft) heftNeu(V.heft); };
function vorlesen(t) { if (!laut || !window.speechSynthesis) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(haupt1(t)); u.lang = modus === 'en' ? 'en-US' : 'de-DE'; const st = speechSynthesis.getVoices().find(v => v.lang === u.lang && v.localService); if (st) u.voice = st; u.pitch = V.kunde.g === 'w' ? 1.15 : .85; speechSynthesis.speak(u); }
function spiel(neu) {
  if (G && G.art === 'duell' && V.schritt === 7) return duellErgebnis();
  if (V.schritt === 7) return auswertung();
  app.replaceChildren(...spielTeile());
  if (neu) scrollTo(0, 0);
  if (V.schritt === 1) { const l = $('.verlauf'); l.scrollTop = l.scrollHeight; if (neu) vorlesen(V.verlauf.at(-1).text); if (matchMedia('(hover:hover)').matches) $('.eingabe input').focus(); }
}
function spielTeile() {
  const k = V.kunde, farbe = V.zuf >= 65 ? 'gut' : V.zuf >= 40 ? 'mittel' : 'schlecht';
  return [kopf(V.titel), G && gruppenkopf(),
    h('ol.schritte', null, V.schritte.map((s, i) => h('li', { class: i + 1 < V.schritt ? 'fertig' : i + 1 === V.schritt ? 'an' : '', 'aria-current': i + 1 === V.schritt ? 'step' : null }, h('b', null, i + 1), h('span', null, s)))),
    h('main.spiel', null,
      h('aside.kunde', null, h('div.bild', { html: gesicht(k, V.zuf) }), h('div', null, h('h2', null, k.n), h('p', null, k.f), h('p.klein', null, k.k), h('p.klein', null, k.tel),
        h('div.balken.' + farbe, { role: 'meter', 'aria-valuenow': String(V.zuf), 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': 'Zufriedenheit' }, h('i', { style: `width:${V.zuf}%` })), h('p.klein', null, `Zufriedenheit ${Math.round(V.zuf)} %`), V.hinweis && h('p.hinweis', null, V.hinweis))),
      h('section.arbeit', null, [null, gespraech, sTheorie, sTest, sPlan, sCheck, sDoku][V.schritt]()),
      h('div.rechts', null, h('aside.ticketblock', null, h('h3', null, 'Ihr Notizblock'), V.notizen.length ? h('dl', null, V.notizen.map(n => [h('dt', null, n.label), h('dd', null, n.text)])) : h('p.klein', null, 'Hier stehen die Angaben des Kunden, sobald Sie danach fragen.'),
        V.meineTheorien && [h('h3', null, 'Ihre Theorien'), h('ol', null, V.meineTheorien.map(t => h('li', null, t)))], V.ursache && [h('h3', null, 'Gefundene Ursache'), h('p', null, V.ursache)],
        V.schritt > 1 && h('p.klein', null, `Arbeitszeit bisher: ${V.minuten} Minuten`), V.schritt > 1 && h('details', null, h('summary', null, 'Gespräch nachlesen'), V.verlauf.map(m => h('p.klein', null, h('b', null, m.von === 'k' ? [k.n, ':'] : m.wer ? document.createTextNode(m.wer + ':') : 'Sie:'), ' ', m.von === 'k' ? m.text : document.createTextNode(m.text))))), team() && K.chat && teamchat()))].filter(Boolean);
}
const kopfteil = (t, p) => [h('h2', null, t), h('p.auftrag', null, p)];
function gespraech() {
  const sagen = ab(async (text, karte) => {
    text = text.trim(); if (!text || $('.tippt')) return;
    if (team()) { const e = $('.arbeit .eingabe input'); if (!karte) e.value = ''; try { await tu('sagen', { text, karte }); } catch (f) { if (!karte && !e.value) e.value = text; throw f; } return; }
    $('.verlauf').append(h('div.msg.t', null, document.createTextNode(text)), h('div.msg.k.tippt', { 'aria-label': 'Kunde antwortet' }, h('i'), h('i'), h('i'))); $('.verlauf').scrollTop = 1e6;
    try { await tu('sagen', { text, karte }); } catch (e) { spiel(); $('.eingabe input').value = text; throw e; }
    spiel(); vorlesen(V.verlauf.at(-1).text);
  });
  const knopf = t => h('button', { type: 'button', onclick: () => sagen(haupt1(t), true) }, t);
  return [...kopfteil('Sprechen Sie mit dem Kunden', 'Finden Sie heraus, was passiert ist. Schreiben Sie eigene Sätze oder nutzen Sie die Satzkarten. Achtung: Nicht jede Karte ist gut.'),
    h('div.verlauf', { tabindex: '0' }, V.verlauf.map(m => [h('div.msg.' + m.von, null, m.wer && h('small.von', null, document.createTextNode(m.wer)), m.von === 'k' ? m.text : document.createTextNode(m.text)), m.hinweis && h('div.rueck', null, [].concat(m.hinweis).map(x => h('div', null, x)))]), team() && G.tippt && [h('div.msg.t', null, h('small.von', null, document.createTextNode(G.tippt.wer)), document.createTextNode(G.tippt.text)), h('div.msg.k.tippt', { 'aria-label': 'Kunde antwortet' }, h('i'), h('i'), h('i'))]), team() && dranText(),
    h('form.eingabe', { onsubmit: e => { e.preventDefault(); sagen(e.target.t.value, false); } }, h('input', { name: 't', maxlength: 500, placeholder: 'Ihre Frage oder Antwort ...', 'aria-label': 'Nachricht an den Kunden', autocomplete: 'off' }), h('button.haupt', null, 'Sagen')),
    h('div.leiste', null, h('button.leise', { onclick: () => { zeigKarten = !zeigKarten; merk('karten', zeigKarten ? '1' : '0'); spiel(); } }, zeigKarten ? 'Satzkarten ausblenden' : 'Satzkarten zeigen'),
      window.speechSynthesis && h('button.leise', { onclick: () => { laut = !laut; merk('laut', laut ? '1' : '0'); if (!laut) speechSynthesis.cancel(); spiel(); if (laut) vorlesen(V.verlauf.at(-1).text); } }, laut ? 'Vorlesen ausschalten' : 'Kunden vorlesen lassen'),
      V.rest != null && h('span.klein', null, `Noch ${V.rest} Nachrichten`), h('button.zweit', { onclick: ab(async () => { speechSynthesis && speechSynthesis.cancel(); await tu('weiter'); if (team()) return; wahl = []; spiel(true); }) }, 'Gespräch beenden, weiter zu Schritt 2')),
    zeigKarten && h('div.karten', null, h('h3', null, 'Gesprächssätze'), h('div', null, V.karten.satz.map(knopf)), h('h3', null, 'Fragen und Antworten (nicht jede ist gut)'), h('div', null, V.karten.fragen.map(knopf)))];
}
const waehle = ab(async i => { const p = wahl.indexOf(i); if (team()) { await api(`api/gruppe/${G.id}/wahl`, { i, an: p < 0 }); return holen(); } p >= 0 ? wahl.splice(p, 1) : wahl.push(i); spiel(); });
// Liste mit Reihenfolge: antippen fügt hinzu, noch einmal antippen entfernt
function reihen(liste, knopf, was, hinweis) {
  return [h('p.klein', null, hinweis), h('div.wahl', null, liste.map((t, i) => { const p = wahl.indexOf(i); return h('button', { class: p >= 0 ? 'an' : '', 'aria-pressed': String(p >= 0), onclick: () => waehle(i) }, h('b.pos', null, p >= 0 ? p + 1 : ''), t); })),
    h('div.leiste', null, h('button.leise', { disabled: !wahl.length, onclick: ab(async () => { if (team()) { await api(`api/gruppe/${G.id}/wahl`, { leer: true }); return holen(); } wahl = []; spiel(); }) }, 'Auswahl leeren'), h('button.haupt', { onclick: ab(async () => { await tu(was, { wahl }); if (team()) return; wahl = []; spiel(true); }) }, knopf))];
}
const sTheorie = () => [...kopfteil('Was könnte die Ursache sein?', 'Wählen Sie 4 mögliche Ursachen, die zum Problem passen. Beginnen Sie mit der einfachsten.'), ...reihen(V.theorien, 'Theorien festlegen', 'theorien', 'Die Zahl zeigt die Reihenfolge: 1 = zuerst prüfen. Noch einmal antippen entfernt die Auswahl.')];
const sTest = () => [...kopfteil('Testen Sie Ihre Theorien', 'Einfache Tests zuerst. Lesen Sie jedes Ergebnis, bevor Sie weitermachen.'), team() && dranText(),
  h('div.tests', null, V.tests.map((t, i) => h('div.test', { class: t.ergebnis ? 'fertig' : '' }, h('div', null, t.nr && h('b.pos', null, t.nr), h('span', null, t.text), !t.ergebnis && h('button.zweit', { onclick: ab(async () => { await tu('test', { i }); if (!team()) spiel(); }) }, 'Testen')), t.ergebnis && h('p', null, t.ergebnis)))),
  h('h3', null, 'Was ist die Ursache?'), h('div.wahl', null, V.ursachen.map((u, i) => h('button', { disabled: u.falsch, class: u.falsch ? 'falsch' : '', onclick: ab(async () => { await tu('diagnose', { i }); if (team()) return; if (V.richtig) { toast('Richtig! Das ist die Ursache.', true); wahl = []; spiel(true); } else { toast('Das ist nicht die Ursache. Testen Sie weiter oder stellen Sie eine neue Theorie auf.'); spiel(); } }) }, u.text)))];
const sPlan = () => [...kopfteil('Erstellen Sie den Aktionsplan', 'Wählen Sie nur die nötigen Schritte und bringen Sie sie in die richtige Reihenfolge.'), V.planInfo && meldung(V.planInfo, 'Der Plan hat noch nicht funktioniert. Sie haben einen zweiten Versuch.'), ...reihen(V.plan, V.planInfo ? 'Plan noch einmal umsetzen' : 'Plan umsetzen', 'plan', 'Tippen Sie die Schritte in der Reihenfolge an, in der Sie arbeiten.')];
const meldung = (p, t) => h('div.meldung', { class: p.erfolg ? 'gut' : 'schlecht' }, h('b', null, t), p.meldungen.length > 0 && h('ul', null, p.meldungen.map(m => h('li', null, m))), p.muster && !p.erfolg && [h('b', null, 'So ist es richtig:'), h('ol', null, p.muster.map(m => h('li', null, m)))]);
const sCheck = () => [meldung(V.planInfo, V.planInfo.erfolg ? 'Der Plan hat funktioniert.' : 'Ein Kollege hat geholfen. Das Problem ist jetzt gelöst.'), ...kopfteil('Prüfen und vorbeugen', 'Was prüfen Sie jetzt, und was empfehlen Sie, damit das Problem nicht wiederkommt? Wählen Sie alles Sinnvolle aus.'),
  h('div.wahl', null, V.check.map((t, i) => h('button', { class: wahl.includes(i) ? 'an' : '', 'aria-pressed': String(wahl.includes(i)), onclick: () => waehle(i) }, h('b.pos', null, wahl.includes(i) ? '✓' : ''), t))),
  h('div.leiste', null, h('button.haupt', { onclick: ab(async () => { await tu('check', { wahl }); if (team()) return; wahl = []; spiel(true); }) }, 'Prüfung abschließen'))];
function sDoku() {
  const f = (n, l, o = {}) => h('label', null, l, h(o.z ? 'textarea' : 'input', { name: n, rows: o.z ? String(o.z) : null, type: o.t || null, maxlength: 1500, required: !o.frei, value: entwurf[n] || '', readonly: !!(team() && G.schreibt && G.schreibt[n]), oninput: e => { entwurf[n] = e.target.value; if (team()) feldSenden(n, e.target.value); } }), team() && h('small.schreibt', { 'data-feld': n }, G.schreibt && G.schreibt[n] ? `${G.schreibt[n]} schreibt hier` : ''));
  return [...kopfteil('Füllen Sie das Ticket aus', 'Andere Techniker sollen später verstehen, was passiert ist. Im Ticket dürfen Sie Fachwörter benutzen, in der Erklärung an den Kunden nicht.'),
    h('form.doku', { onsubmit: ab(async e => { e.preventDefault(); if (team()) { await felderFertig(); return tu('doku'); } await tu('doku', Object.fromEntries(new FormData(e.target))); entwurf = {}; spiel(true); }) }, f('problem', 'Problem', { z: 2 }), f('ursache', 'Ursache', { z: 2 }), f('massnahmen', 'Durchgeführte Maßnahmen', { z: 3 }), h('div.zwei', null, f('teile', 'Verwendete Teile (falls nötig)', { frei: true }), f('zeit', 'Zeitaufwand in Minuten', { t: 'number' })), f('erklaerung', `Erklärung an ${V.kunde.n} (2 bis 3 einfache Sätze)`, { z: 4 }), h('button.haupt', null, 'Ticket abschließen'))];
}

// ---------- Auswertung ----------
const NAMEN = { infos: 'Informationen gesammelt', komm: 'Kommunikation', theorie: 'Theorien', test: 'Tests und Ursache', plan: 'Aktionsplan', check: 'Prüfung und Vorbeugung', doku: 'Dokumentation' };
function auswertung() {
  const team_ = !!G && G.art === 'team', weiter = !G && heftFall(V.fall);
  const ki = h('div'); const holKi = ab(async () => { ki.replaceChildren(h('p.klein', null, 'Die KI liest das Gespräch ...')); try { await tu('feedback'); } catch (e) { ki.replaceChildren(h('button.zweit', { onclick: holKi }, 'KI-Rückmeldung zum Gespräch holen')); throw e; } zeigKi(); });
  const zeigKi = () => ki.replaceChildren(V.kiFeedback ? h('div.meldung', null, h('b', null, 'KI-Rückmeldung zum Gespräch'), h('p.um', null, V.kiFeedback), h('p.klein', null, 'Die KI kann sich irren. Sie hat keinen Einfluss auf die Punkte.')) : V.ki ? h('button.zweit', { onclick: holKi }, 'KI-Rückmeldung zum Gespräch holen') : '');
  zeigKi();
  app.replaceChildren(kopf(V.titel), h('main.seite.schmal', null,
    h('div.ergebnis', null, h('div.bild', { html: gesicht(V.kunde, V.zuf) }), h('div', null, h('p.stimme', null, V.stimme), h('h1', null, `${V.summe} von 100 Punkten`), sterne(V.sterne), h('p', null, V.summe >= 60 ? 'Ticket gelöst.' : 'Ab 60 Punkten ist das Ticket gelöst. Versuchen Sie es noch einmal.'), K.heft && !team_ && [heftStand(), K.heft.fertig && h('p', null, 'Alles erledigt. Mit einem besseren Ergebnis steigen Ihre Punkte noch.')])),
    h('table.punkte', null, h('tbody', null, Object.keys(V.max).map(k => h('tr', null, h('th', null, NAMEN[k]), h('td', null, h('div.balken', { class: V.punkte[k] / V.max[k] >= .7 ? 'gut' : V.punkte[k] / V.max[k] >= .4 ? 'mittel' : 'schlecht' }, h('i', { style: `width:${V.punkte[k] / V.max[k] * 100}%` }))), h('td.mono', null, `${String(V.punkte[k]).replace('.', ',')} / ${V.max[k]}`))))),
    V.tipps.length ? h('section', null, h('h2', null, 'Das können Sie verbessern'), h('ul', null, V.tipps.map(t => h('li', null, t)))) : h('section', null, h('h2', null, 'Ein perfektes Ticket'), h('p', null, 'Besser geht es nicht.')),
    G && G.art === 'team' && teamBeitrag(), ki,
    h('details.loesung', null, h('summary', null, 'Musterlösung ansehen'), h('h3', null, 'Ursache'), h('p', null, V.ursache), V.verpasst.length > 0 && [h('h3', null, 'Diese Angaben haben gefehlt'), h('ul', null, V.verpasst.map(x => h('li', null, h('b', null, x.label), ' ', x.frage)))], h('h3', null, 'Theorien, einfach zuerst'), h('ol', null, V.musterTheorien.map(t => h('li', null, t))), h('h3', null, 'Entscheidender Test'), h('ul', null, V.schluesselTests.map(t => h('li', null, t))), h('h3', null, 'Aktionsplan'), V.planInfo.muster && h('ol', null, V.planInfo.muster.map(t => h('li', null, t))), h('h3', null, 'Prüfung und Vorbeugung'), h('ul', null, V.musterCheck.map(t => h('li', null, t))), h('h3', null, 'Erklärung für den Kunden'), h('p', null, V.muster)),
    h('div.leiste', null, G ? [G.art === 'duell' && h('button.zweit', { onclick: () => { G.auswertung = false; duellErgebnis(); } }, 'Zum Ergebnis der Gruppe'), rundeKnopf()] : h('button.zweit', { onclick: ab(() => oeffne({ id: V.fall })) }, 'Noch einmal spielen'), weiter && h('button.haupt', { onclick: ab(async () => { K = await api('api/karte'); await oeffne(heftFall(V.fall)); }) }, 'Weiter zum nächsten Fall', h('small', null, weiter.titel)), h(weiter ? 'button.zweit' : 'button.haupt', { onclick: ab(start) }, 'Zur Übersicht'))));
  scrollTo(0, 0);
}
document.documentElement.lang = modus === 'en' ? 'en' : 'de';
api('api/info').then(i => { REG = i.registrieren !== false; }).catch(() => {}).then(heftStart)
  .finally(() => start().catch(e => { anmeldung(); if (e.status !== 401) toast(e.message); }));
