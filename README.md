# Ticket offen – Support-Simulator

Webgame für Kundengespräche zur Fehlersuche (LF7 Computersysteme warten). Die Level folgen den Unterlagen 7000–7900.

| Level | Thema | Fälle |
| --- | --- | --- |
| 7000 | Fehlerbehebung allgemein | 1 Einarbeitungsfall (drei kurze Pieptöne) |
| 7100–7800 | PC, Netzwerk, Laptop/Mobil, Drucker, Windows, MobileOS, Linux/macOS, Sicherheit | je 4 Fälle aus den Arbeitsblättern |
| 7900 | IT-Service | 4 schwierige Kunden mit zufälligen Fällen |

Die Nummern (Level, `7100-1`) stehen nur in Adressen und Dateien. Schüler und Lehrkräfte sehen im Spiel nur die Namen.

Jeder Fall läuft nach dem 6-Schritte-Modell aus 7000. Die Gesprächsregeln aus 7900 bestimmen die Punkte für Kommunikation.

| Schritt | Punkte |
| --- | --- |
| 1 Problem identifizieren: Informationen 20, Kommunikation 20 | 40 |
| 2 Theorie aufstellen | 10 |
| 3 Theorie testen | 20 |
| 4 Plan umsetzen | 15 |
| 5 Funktion prüfen und vorbeugen | 5 |
| 6 Dokumentieren und dem Kunden erklären | 10 |

Ab 60 Punkten gilt ein Fall als gelöst.

## Funktionen

- **Sprachen** (jeder Schüler wählt selbst): Deutsch, Englisch, Deutsch + Ukrainisch, Deutsch + Türkisch. Alle Fälle, Hinweise, Musterlösungen und das Lexikon sind übersetzt. Im englischen Modus schreiben die Schüler Englisch, sonst Deutsch.
- **Anleitung** in einfacher Sprache
- **Lexikon** nach den Arbeitsblättern 1600 und 7000 bis 7910, mit Suche und Filter nach Level: Begriffe, Fehlertabellen (Problem, Ursache, Lösung), Pieptöne zum Anhören, Checklisten
  - Die Pieptöne (AMI und Award) stehen nicht in den Arbeitsblättern. Quellen: [MSI](https://forum-en.msi.com/faq/article/printer/bios-beep-codes), [Indiana University](https://kb.iu.edu/d/afzy). Sie hängen vom Hersteller ab, es gilt das Mainboard-Handbuch.
- **Arbeitsgruppen** (je Klasse abschaltbar): Ein Schüler eröffnet eine Gruppe, die anderen treten in der Übersicht bei.
  - **Team-Modus** (2 bis 5): ein Ticket gemeinsam lösen. Alle sehen denselben Stand. Beim Fragen und Testen wird abgewechselt (nach 30 Sekunden darf man wieder). Theorien, Ursache, Plan, Prüfung und Ticket gelten erst, wenn alle Anwesenden zustimmen. Mit Team-Chat, Nachrichten löscht der Server nach 12 Stunden.
  - **Wettkampf** (2 bis 8): alle gleichzeitig am selben Fall, mit Live-Zwischenstand und wählbarem Zeitlimit. Es zählen die Punkte, bei Gleichstand die Zeit. Die Musterlösung kommt erst, wenn alle fertig sind.
  - Team-Ergebnisse zählen nicht als Einzelleistung, Wettkampf-Ergebnisse schon. Im Lehrerbereich zeigt „Arbeitsgruppen ansehen“ Ergebnisse, Gespräch und die Beiträge jedes Einzelnen.
- **Klassen-Chat** und **Rangliste** (nur die eigene Klasse, je Klasse abschaltbar). Nachrichten im Klassen-Chat löscht der Server nach 12 Stunden.
- **Anmeldung:** Klassencode, Vorname und erster Buchstabe des Nachnamens. Der Benutzername ist `Vorname.N`. Gibt es ihn schon, fragt das Spiel nach den ersten zwei Buchstaben (`Vorname.Na`). Mehr vom Nachnamen wird nicht gespeichert.
- **Lehrerbereich:** Klassen mit Schuljahr, mehrere gleichberechtigte Lehrkräfte je Klasse, Themen freigeben, feste Reihenfolge, Auswertung, CSV, Chat mitlesen und löschen
- Als App auf dem Startbildschirm von iPhone und iPad nutzbar

## Anmeldung über LLDAP
Lehrkräfte und Schüler melden sich mit ihrem Konto aus der zentralen Benutzerverwaltung an (Repo `wam347/login`). Mit `docker-compose.yml` muss der Stack `login` auf demselben Server laufen (Docker-Netz `login`).
- **Lehrkräfte** (LLDAP-Gruppe `lehrer`) melden sich im Lehrerbereich an. Beim ersten Mal wird das Konto angelegt, ein lokales Konto mit gleichem Benutzernamen wird übernommen. Optional `LLDAP_ADMIN_GROUP` setzen, dann werden diese Lehrkräfte Administratoren.
- **Schüler** sind in LLDAP in einer Gruppe, die wie die Klasse heißt (Gruppe `fisi11` → Klasse `FISI11`; Groß-/Kleinschreibung und Leerzeichen egal). Sie melden sich einfach an, ohne Klassencode. Gibt es die Klasse in mehreren Schuljahren, kommt der Schüler in die neueste. Die Klasse muss im Spiel angelegt sein.
- Vor- und Nachname kommen aus LLDAP (angezeigt wird „Vorname N.“), deshalb dort eintragen.
- Passwörter dieser Konten werden nur in LLDAP geändert; im Lehrerbereich steht bei ihnen „LLDAP“.
- `admin` bleibt immer lokal (Notfallzugang). Vorhandene lokale Konten funktionieren weiter.
- Mit LLDAP ist die **Registrierung mit Klassencode ausgeblendet**; `REGISTRIERUNG=an` schaltet sie wieder ein.
- Ohne LLDAP: `LLDAP_URL=aus` setzen und in `docker-compose.yml` die `networks`-Zeilen auskommentieren.
- `docker-compose.ki.yml` läuft meist auf einem anderen Server: dort `LLDAP_URL=http://10.1.13.220:17170` setzen (leer = aus) und den Port 17170 in der Firewall nur für diesen Server freigeben.

## Punkte ans Lernportfolio (Heft) übertragen
Das Spiel lässt sich als Seite in Heft (Repo `wam347/heft`, Anleitung dort in `WEBAPPS.md`) öffnen. Ergebnisse erscheinen dann in Heft als Punkte. Ohne `HEFT_SECRET` ist die Übertragung aus.

**Einrichten (einmal)**
1. Heft → Startseite → *Webapps*: Name `Ticket offen`, Kennung `ticket-offen`, Adresse `https://fehler.walinski-it.de/`. Heft zeigt danach ein **Secret**.
2. Portainer → Stack des Spiels → Umgebungsvariable **`HEFT_SECRET`** mit diesem Secret anlegen und *Pull and redeploy*.
3. Im Material-Repo je Thema eine Textdatei mit der Endung `.webapp` anlegen:
   ```
   name: Ticket offen: PC-Probleme
   app: ticket-offen
   url: https://fehler.walinski-it.de/?level=7100
   ```

| Adresse | Es zählen |
| --- | --- |
| `…/?level=7100` | alle Fälle des Themas (mehrere: `?level=7100,7200`) |
| `…/?fall=7100-1` | nur dieser Fall (mehrere: `?fall=7100-1,7100-3`) |
| `…/?level=7900&anzahl=1` | die besten Fälle des Themas, hier reicht einer |
| `…/` | alle Fälle |

**Punkte:** 10 je Fall. 82 von 100 Punkten im Spiel sind in Heft 8,2 von 10. So wiegt ein Thema mit vier Fällen (40 Punkte) etwa so viel wie ein Arbeitsblatt. Es zählt das beste Ergebnis.

**So läuft es**
- Beim ersten Öffnen aus Heft meldet sich der Schüler **einmal** im Spiel an. Danach ist sein Konto verbunden und er ist über Heft immer sofort angemeldet.
- Aus Heft öffnet sich **sofort der erste ungelöste Fall** des Blatts (ein angefangener zuerst), danach führt „Weiter zum nächsten Fall“ durch das Blatt. Ist alles gelöst, erscheint die Übersicht. Wer das Spiel direkt aufruft, kommt auf die Startseite mit der Anmeldung.
- Lehrkräfte sehen aus Heft dieselben Fälle als Vorschau, ohne eigenes Schülerkonto. Übertragen wird dabei nichts, die Versuche werden später gelöscht.
- Nach jedem abgeschlossenen Ticket meldet der Server die Punkte. Frühere Ergebnisse kommen beim Öffnen mit.
- **Abgegeben** ist das Blatt, wenn alle verlangten Fälle gelöst sind (ab 60 Punkten).
- Wettkampf-Ergebnisse zählen, Team-Ergebnisse nicht (wie bei Rangliste und Freischaltung).
- Nicht freigegebene Themen zählen nicht zur Höchstpunktzahl.
- „Fälle der Reihe nach freischalten“ gilt nicht für die Fälle eines Blatts, das der Schüler aus Heft geöffnet hat. Für alle anderen Fälle bleibt die Reihenfolge. Nicht freigegebene Themen bleiben auch aus Heft gesperrt.
- Ist Heft nicht erreichbar, versucht es der Server jede Minute erneut, bis das Token abläuft (danach beim nächsten Öffnen aus Heft).
- Hat sich jemand mit dem falschen Konto verbunden: Lehrerbereich → Klasse → Schüler → **📓 trennen**.

**Voraussetzungen:** Der Server muss die Adresse von Heft erreichen (in Heft `PUBLIC_URL` setzen). Beide müssen über https und unter derselben Hauptdomain laufen, zum Beispiel `heft.schule.de` und `fehler.schule.de`. Mit gesetztem Secret dürfen Seiten dieser Hauptdomain das Spiel in einem Rahmen zeigen. Gibt der Reverse Proxy den Hostnamen nicht weiter, zusätzlich `HEFT_URL` auf die Adresse von Heft setzen. Der Proxy darf kein `X-Frame-Options` senden.

**Gespeichert** wird zusätzlich nur die Nummer des Heft-Kontos und das Token des geöffneten Blatts (Vorname, Klasse). Abgelaufene Token löscht der Server.

**Testen:** `node test-heft.js`

### Klassen aus Heft übernehmen
Klassen müssen hier nicht mehr von Hand angelegt werden: In Heft auf der Startseite unter *Webapps* ankreuzen, Heft legt sie an und hält Name, Schuljahr und Archiv aktuell. Voraussetzung ist nur das `HEFT_SECRET`.
- Neue Klassen starten wie von Hand angelegt (alles freigegeben) und gehören dem ersten Administrator. Weitere Lehrkräfte dort eintragen.
- Gibt es die Klasse mit gleichem Namen und Schuljahr schon, wird sie verbunden. Freigaben, Punkte und Teams bleiben.
- Archivierte Klassen werden nur markiert, nie gelöscht. Wer hier eine Klasse löscht, die in Heft noch angekreuzt ist, bekommt sie bei der nächsten Änderung leer zurück.
- Wechselt ein Schüler in Heft die Klasse, gilt das hier beim nächsten Öffnen aus Heft. Ergebnisse gehen mit, das Team nicht. Die Gruppe in LLDAP trotzdem ändern, sonst setzt ihn die nächste Anmeldung mit Benutzername zurück.
- Übertragen werden Name, Schuljahr, Archiv und eine Kennung der Klasse, keine Schülerdaten. Code: `heft-klassen.js`.

## 1. In Portainer starten (ohne KI)

1. Portainer: **Stacks → Add stack → Repository**, Name `support-simulator`
2. Repository-URL `https://github.com/wam347/fehler`, Reference `refs/heads/main`, Compose path `docker-compose.yml`. Bei privatem Repo **Authentication** mit GitHub-Token einschalten
3. Port ändern (optional): Umgebungsvariable `WEB_PORT` (Standard 8097)
4. **Deploy the stack**. Spiel: `http://SERVER:8097`, Lehrerbereich: `http://SERVER:8097/admin`. Erste Anmeldung mit **`admin`** und **`lehrer`**, danach muss sofort ein eigenes Passwort festgelegt werden
5. Klasse anlegen und den Klassencode weitergeben. Schüler registrieren sich selbst

Die erste Anmeldung am besten gleich nach dem Start machen, denn bis dahin gilt das bekannte Startpasswort. Wer ein anderes möchte, setzt vor dem ersten Start `ADMIN_PASSWORT`. Die Daten liegen im Volume `support-simulator-data` und bleiben bei „Pull and redeploy“ erhalten.

## 2. KI einbinden

### Was die KI macht

- Sie spielt den **Kunden** und antwortet frei auf eigene Sätze der Schüler.
- Sie gibt auf Wunsch am Ende eine **Rückmeldung zum Gespräch**.
- Sie kennt **die Lösung nicht** und vergibt **keine Punkte**. Die Bewertung ist mit und ohne KI gleich aufgebaut.
- Bei Deutsch + Ukrainisch und Deutsch + Türkisch liefert sie die Übersetzung gleich mit.
- Antwortet die KI nicht rechtzeitig, übernimmt automatisch der feste Kundentext. Das Spiel bleibt nie stehen.

Das Spiel nutzt die OpenAI-kompatible Schnittstelle (`/chat/completions`). Deshalb passen viele Anbieter.

### Weg A: Online-Dienst, zum Beispiel Mistral (EU)

Beim Anbieter ein API-Konto und einen Schlüssel anlegen. Dann in Portainer beim Stack setzen und neu deployen:

| Variable | Wert |
| --- | --- |
| `KI_URL` | `https://api.mistral.ai/v1` |
| `KI_MODELL` | `mistral-small-latest` |
| `KI_KEY` | der API-Schlüssel (nie ins Git) |
| `KI_PARALLEL` | `4` (an das Limit des Kontos anpassen) |

### Weg B: Eigene KI mit Ollama

**Alles in einem Stack:** In Portainer als Compose path `docker-compose.ki.yml` angeben. Beim ersten Start wird das Modell geladen (mehrere GB), das dauert. Anderes Modell: Variable `KI_MODELL`.

**Ollama läuft schon auf einem anderen Rechner:** `docker-compose.yml` benutzen und setzen:

| Variable | Wert |
| --- | --- |
| `KI_URL` | `http://IP-DES-SERVERS:11434/v1` |
| `KI_MODELL` | z. B. `gemma4:e4b` |
| `KI_EXTRA` | `{"reasoning_effort":"none"}` (schaltet langes „Nachdenken“ ab) |

Ohne Grafikkarte antwortet ein lokales Modell langsam. Für eine ganze Klasse gleichzeitig braucht der Server eine GPU. Port 11434 nie ins Internet freigeben, Ollama hat keinen eigenen Zugriffsschutz.

### Einschalten

Lehrerbereich → **KI-Kunden → Verbindung testen**. Danach bei der Klasse **KI-Kunden einschalten**. Das gilt für neu begonnene Fälle.

### Datenschutz

- Der Vorname des Schülers, Namen nach „Ich bin ...“ oder „Mein Name ist ...“, E-Mail-Adressen und Telefonnummern werden entfernt, bevor Text an die KI geht. Alles andere, was Schüler eintippen, wird übertragen. Weisen Sie darauf hin, dass keine persönlichen Daten ins Gespräch gehören.
- Online-Dienste vor dem Einsatz mit Schulleitung und Datenschutz klären.
- Auf dem eigenen Server liegen Namen, Gespräche und Punkte der Schüler. Über „Klasse löschen“ werden sie entfernt.

### Weitere Variablen

`KI_TIMEOUT` (Sekunden bis zum Ersatztext, Standard 40), `KI_EXTRA` (zusätzliche Felder als JSON).

## 3. Eigene Fälle

Die Fälle stehen in `faelle/`. Einen vorhandenen Fall kopieren und anpassen. Die `id` beginnt mit dem Level, zum Beispiel `7100-5`.

| Feld | Bedeutung |
| --- | --- |
| `kunde` | `n` Name, `g` Geschlecht, `f` Firma, `t` laie/mittel/profi, `m` Stimmung, `k` Telefon/Werkstatt |
| `start` | erster Satz des Kunden |
| `i` | Antworten zu `was seit neu meld geraet andere versucht daten` |
| `x` | zusätzliche Themen: Kennung, Titel, Suchmuster, Antwort, Musterfrage |
| `wichtig` | Kennungen, die Punkte bringen |
| `theorien` | von einfach nach schwierig, unpassende mit `-` |
| `tests` | `Test\|Ergebnis`, von einfach nach schwierig, entscheidender Test mit `*` |
| `ursache` | die **erste** ist richtig (wird gemischt angezeigt) |
| `plan` | richtige Schritte in Reihenfolge, unnötige mit `-`, gefährliche mit `!` und `\|Folge` |
| `check` | Prüfung und Vorbeugung, falsche mit `-` |
| `key` | Suchmuster: Ursache im Ticket erkannt |
| `daten` | `true`, wenn zuerst eine Datensicherung nötig ist |
| `muster` | Beispielerklärung für den Kunden |

Danach prüfen: Zahl der Fälle in `test.js` anpassen und `node test.js` ausführen. Der Test spielt jeden Fall einmal perfekt durch.
Arbeitsgruppen prüfen: `node test-gruppen.js`.

## 4. Übersetzungen anpassen

Die Texte stehen in `sprachen/` als einfache Textdateien, eine Zeile je Satz: `Deutsch|Englisch|Ukrainisch|Türkisch`.

- `faelle.txt` Inhalte der Fälle, `system.txt` Antworten und Hinweise, `oberflaeche.txt` Knöpfe und Überschriften, `lexikon.txt` Begriffe im Lexikon, `tabellen.txt` Fehlertabellen, Pieptöne und Checklisten (Aufbau steht in der ersten Zeile der Datei)
- Der deutsche Satz muss genau so geschrieben sein wie im Fall. Wer einen deutschen Satz ändert, ändert ihn auch hier. Fehlt eine Übersetzung, erscheint nur der deutsche Text.
- `englisch.js` enthält die Suchmuster, mit denen das Spiel englische Fragen versteht.
- `node test.js` meldet fehlende Übersetzungen.

## 5. Technik

Node.js ohne externe Pakete. `levels.js` Reihenfolge, `spiel.js` Regeln und Punkte, `ki.js` KI-Anbindung, `server.js` Konten und Schnittstelle, `heft.js` Punkte ans Lernportfolio, `texte.js` Übersetzungen, `public/` Oberfläche. Lokal starten: `node server.js` (Port 8080).
