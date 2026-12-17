// Gemeinsame Helfer: DOM, Anfragen, Kundengesicht
'use strict';
// ---------- Sprachen: de | en | de-uk | de-tr ----------
// Jeder deutsche Text, der auf die Seite kommt, wird hier nachgeschlagen. Deutsch bleibt bei den Zweisprachigen sichtbar.
let modus = 'de'; try { modus = localStorage.sprache || 'de'; } catch {}
if (!['de', 'en', 'de-uk', 'de-tr'].includes(modus) || !window.UI) modus = 'de';
const TX = {}, UIM = new Map(), UIP = [];
for (const [de, ...t] of window.UI || []) /\{\d\}/.test(de) ? UIP.push([new RegExp('^' + de.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '(.+?)') + '$', 's'), (de.match(/\{\d\}/g)), t]) : UIM.set(de, t);
UIP.sort((a, b) => b[0].source.length - a[0].source.length); // genaue Muster zuerst
const zweit = () => ({ en: 'en', 'de-uk': 'uk', 'de-tr': 'tr' }[modus]);
function finde(de) {
  const l = zweit(); if (!l) return null; const i = ['en', 'uk', 'tr'].indexOf(l);
  if (TX[l] && TX[l][de]) return TX[l][de]; if (UIM.has(de)) return UIM.get(de)[i];
  for (const [re, nr, t] of UIP) { const m = de.match(re); if (m) { let s = t[i]; nr.forEach((n, k) => { s = s.split(n).join(finde(m[k + 1]) || m[k + 1]); }); return s; } }
  return null;
}
const merkeTx = j => { if (j && j.tx) { const l = zweit(); Object.assign(TX[l] = TX[l] || {}, j.tx); } return j; };
// Text in der Hauptsprache (für Vorlesen und zum Abschicken)
const haupt1 = de => modus === 'en' ? finde(de) || de : de;
// Text für Attribute und Hinweise
const alsText = de => { const t = finde(de); return !t || t === de ? de : modus === 'en' ? t : `${de} · ${t}`; };
function knoten(de) {
  const t = finde(de); if (!t || t === de) return document.createTextNode(de);
  if (modus === 'en') return document.createTextNode(t);
  const s = document.createElement('span'); s.className = 'zs'; s.append(de); const k = document.createElement('small'); k.className = 't2'; k.lang = zweit(); k.textContent = t; s.append(k); return s;
}
function h(tag, attr, ...kinder) {
  const [t, ...kl] = tag.split('.'), e = document.createElement(t || 'div'); if (kl.length) e.className = kl.join(' ');
  for (const [k, w] of Object.entries(attr || {})) { if (w == null || w === false) continue; if (['placeholder', 'title', 'aria-label'].includes(k)) { e.setAttribute(k, alsText(w)); continue; } if (k === 'class') e.className = [...kl, w].filter(Boolean).join(' '); else if (k.startsWith('on')) e.addEventListener(k.slice(2), w); else if (k === 'html') e.innerHTML = w; else if (k in e && typeof w !== 'string') e[k] = w; else e.setAttribute(k, w === true ? '' : w); }
  for (const k of kinder.flat(9)) if (k != null && k !== false) e.append(k.nodeType ? k : knoten(String(k)));
  return e;
}
const $ = s => document.querySelector(s);
let tt; function toast(t, gut) { const e = $('#toast'); e.textContent = alsText(t); e.className = 'an' + (gut ? ' gut' : ''); clearTimeout(tt); tt = setTimeout(() => e.className = '', gut ? 2200 : 4500); }
async function api(weg, daten) {
  let r; try { r = await fetch(weg, daten ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sprache': zweit() || 'de' }, body: JSON.stringify(daten) } : { headers: { 'X-Sprache': zweit() || 'de' } }); } catch { throw Object.assign(new Error('Keine Verbindung zum Server.'), { status: 0 }); }
  const j = merkeTx(await r.json().catch(() => ({}))); if (!r.ok) throw Object.assign(new Error(j.fehler || 'Fehler ' + r.status), { status: r.status }); return j;
}
// Eigene, einfache Figur. Aussehen hängt vom Namen ab, Mimik von der Zufriedenheit.
function gesicht(k, zuf) {
  let s = 7; for (const c of k.n + k.f) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  const haut = ['#f3cfae', '#e6b48a', '#c98d62', '#9a6544', '#f7dcc4'][s % 5], haar = ['#2b2320', '#5b3a24', '#a8743c', '#7d7f84', '#8c2f1d', '#1d1d26'][(s >> 3) % 6], hemd = ['#3c7a89', '#7a5c9e', '#b5563c', '#4c7a4a', '#39568c'][(s >> 6) % 5];
  const m = (zuf - 50) / 50, y = 74, b = 12 * m, w = -8 * Math.min(0, m), lang = k.g === 'w', brille = (s >> 9) % 3 === 0;
  return `<svg viewBox="0 0 120 120" role="img" aria-label="${alsText(zuf >= 65 ? 'Kunde ist zufrieden' : zuf >= 40 ? 'Kunde ist angespannt' : 'Kunde ist verärgert')}"><path d="M14 120c2-24 20-30 46-30s44 6 46 30z" fill="${hemd}"/>${lang ? `<path d="M28 54c0-26 14-38 32-38s32 12 32 38v34c-6 6-14 6-18 2H46c-4 4-12 4-18-2z" fill="${haar}"/>` : ''}<rect x="51" y="80" width="18" height="18" rx="7" fill="${haut}"/><ellipse cx="60" cy="56" rx="26" ry="30" fill="${haut}"/>${zuf < 30 ? '<ellipse cx="42" cy="66" rx="6" ry="4" fill="#d8472f" opacity=".35"/><ellipse cx="78" cy="66" rx="6" ry="4" fill="#d8472f" opacity=".35"/>' : ''}<path d="${lang ? 'M33 50c2-20 12-28 27-28s25 8 27 28c-8-10-14-14-20-14-10 6-22 6-34 14z' : 'M33 48c-2-20 12-30 28-30s29 10 26 30c-3-8-6-12-11-14-12 4-24 3-34 0-5 3-7 7-9 14z'}" fill="${haar}"/><circle cx="50" cy="56" r="3.4" fill="#1c2a30"/><circle cx="70" cy="56" r="3.4" fill="#1c2a30"/><path d="M43 ${47 - w * .5}L55 ${46 + w}M77 ${47 - w * .5}L65 ${46 + w}" stroke="${haar}" stroke-width="3" stroke-linecap="round"/>${brille ? '<g fill="none" stroke="#1c2a30" stroke-width="2"><circle cx="50" cy="56" r="8"/><circle cx="70" cy="56" r="8"/><path d="M58 56h4"/></g>' : ''}<path d="M49 ${y - b * .3}Q60 ${y + b * .9} 71 ${y - b * .3}" fill="none" stroke="#7c2f2a" stroke-width="3.2" stroke-linecap="round"/></svg>`;
}
const sterne = n => h('span.sterne', { 'aria-label': `${n} von 3 Sternen` }, '★'.repeat(n), h('i', null, '★'.repeat(3 - n)));
