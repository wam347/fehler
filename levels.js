// Reihenfolge der Level = Reihenfolge der Unterlagen 7000–7900
'use strict';
const FAELLE = [].concat(...['70_71', '72_73', '74_75', '76_77', '78'].map(f => require('./faelle/' + f)));

const LEVEL = [
  ['7000', 'Fehlerbehebung allgemein', 'Einarbeitung: ein Fall mit allen 6 Schritten'],
  ['7100', 'PC-Probleme', 'Startet nicht, kein Bild, langsam, überhitzt'],
  ['7200', 'Netzwerkprobleme', 'Internet, Netzwerkdrucker, WLAN, IP-Konflikt'],
  ['7300', 'Laptop und Mobilgeräte', 'Strom, Display, Laden, WLAN'],
  ['7400', 'Druckerprobleme', 'Warteschlange, Toner, IP-Adresse, Papierstau'],
  ['7500', 'Windows-Probleme', 'Bootfehler, Treiber, Bluescreen'],
  ['7600', 'MobileOS-Probleme', 'Verbindung, Apps, E-Mail, Touchscreen'],
  ['7700', 'Linux und macOS', 'GRUB, Treiber, Time Machine, App hängt'],
  ['7800', 'Sicherheitsprobleme', 'Warnungen, Spam, Rogue AP, Umleitungen'],
  ['7900', 'IT-Service: schwierige Kunden', 'Zufällige Fälle mit besonderen Kunden'],
].map(([id, titel, text]) => ({ id, titel, text }));

// 7900: zufälliger Fall aus 7100–7800, aber mit schwierigem Kunden
const SPEZIAL = [
  { id: '7900-1', titel: 'Der verärgerte Kunde', text: 'Startet sehr unzufrieden. Ruhig bleiben und Verständnis zeigen.',
    start: 'Das ist jetzt schon mein dritter Anruf bei Ihnen! Langsam reicht es mir wirklich!', zuf: 25,
    ki: 'Du bist sehr verärgert, weil du schon dreimal angerufen hast. Du wirst nur ruhiger, wenn der Techniker höflich bleibt und Verständnis zeigt.' },
  { id: '7900-2', titel: 'Der Kunde in Eile', text: 'Höchstens 9 Nachrichten im Gespräch. Nur das Wichtigste fragen.',
    start: 'Ich habe genau fünf Minuten, dann muss ich los. Also schnell, bitte!', zuf: 45, max: 9,
    ki: 'Du hast es sehr eilig, antwortest knapp und erinnerst ab und zu an die Zeit.' },
  { id: '7900-3', titel: 'Der Besserwisser', text: 'Nennt gleich selbst eine falsche Ursache. Nicht streiten, trotzdem prüfen.',
    start: f => `Ich kenne mich aus. Die Sache ist klar: ${f.ursache[1]}. Das können Sie mir glauben!`, zuf: 45,
    ki: f => `Du hältst dich für einen Experten und bist überzeugt: "${f.ursache[1]}". Das ist nur deine Vermutung. Du wiederholst sie gern.` },
  { id: '7900-4', titel: 'Der ratlose Kunde', text: 'Kennt keine Fachwörter. Jedes Fachwort kostet doppelt.',
    start: 'Ich verstehe von Technik überhaupt nichts, das sage ich Ihnen gleich.', zuf: 50, laie: true,
    ki: 'Du verstehst nichts von Technik und fragst bei jedem Fachwort nach, was es bedeutet.' },
];

const BACKUP = 'Datensicherung prüfen und erstellen, sonst Haftungsfreistellung unterschreiben lassen';

// Kurzschreibweise in saubere Objekte umwandeln
function aufbereiten(f) {
  const minus = t => /^[-!]/.test(t);
  const plan = f.plan.map(t => { const [text, folge] = t.replace(/^[-!]/, '').split('|'); return { text, folge, ok: !minus(t), gefahr: t[0] === '!' }; });
  if (!f.plan.some(t => !minus(t) && /sichern/i.test(t) && !/sicherungs/i.test(t) && f.daten)) plan.unshift({ text: BACKUP, ok: !!f.daten, backup: true });
  else plan.find(p => p.ok && /sichern/i.test(p.text)).backup = true;
  const x = (f.x || []).map(([id, label, re, a, frage]) => ({ id, label, re, a, frage }));
  return Object.assign({}, f, {
    x, wichtig: f.wichtig.split(' '), plan,
    theorien: f.theorien.map(t => ({ text: t.replace(/^-/, ''), ok: !minus(t) })),
    tests: f.tests.map((t, i) => { const [text, ergebnis] = t.replace(/^\*/, '').split('|'); return { text, ergebnis, treffer: t[0] === '*', stufe: i }; }),
    check: f.check.map(t => ({ text: t.replace(/^-/, ''), ok: !minus(t) })),
  });
}
const ALLE = FAELLE.map(aufbereiten);
const fall = id => ALLE.find(f => f.id === id);
const spezial = id => SPEZIAL.find(s => s.id === id);
// Reihenfolge aller Fälle für die Freischaltung
const FOLGE = [...ALLE.map(f => f.id), ...SPEZIAL.map(s => s.id)];
const titelVon = id => (fall(id) || spezial(id)).titel;

module.exports = { BACKUP, LEVEL, ALLE, SPEZIAL, FOLGE, fall, spezial, titelVon, levelVon: id => id.slice(0, 4) };
