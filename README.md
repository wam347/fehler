# Ticket offen – Support-Simulator

Webgame für Kundengespräche zur Fehlersuche (LF7 Computersysteme warten). Die Level folgen den Unterlagen 7000–7900.

| Level | Thema | Fälle |
| --- | --- | --- |
| 7000 | Fehlerbehebung allgemein | 1 Einarbeitungsfall (drei kurze Pieptöne) |
| 7100–7800 | PC, Netzwerk, Laptop/Mobil, Drucker, Windows, MobileOS, Linux/macOS, Sicherheit | je 4 Fälle aus den Arbeitsblättern |
| 7900 | IT-Service | 4 schwierige Kunden mit zufälligen Fällen |

Jeder Fall läuft nach dem 6-Schritte-Modell aus 7000. Die Gesprächsregeln aus 7900 bestimmen die Punkte für Kommunikation.

| Schritt | Punkte |
| --- | --- |
| 1 Problem identifizieren: Informationen 20, Kommunikation 20 | 40 |
| 2 Theorie aufstellen | 10 |
| 3 Theorie testen | 20 |
| 4 Plan umsetzen | 15 |
| 5 Funktion prüfen und vorbeugen | 5 |
| 6 Dokumentieren und dem Kunden erklären | 10 |

Ab 50 Punkten gilt ein Fall als gelöst.

## 1. In Portainer starten (ohne KI)

1. Portainer: **Stacks → Add stack → Repository**, Name `support-simulator`
2. Repository-URL `https://github.com/wam347/fehler`, Reference `refs/heads/main`, Compose path `docker-compose.yml`. Bei privatem Repo **Authentication** mit GitHub-Token einschalten
3. Unter **Environment variables** `ADMIN_PASSWORT` setzen. Port ändern: `WEB_PORT` (Standard 8097)
4. **Deploy the stack**. Spiel: `http://SERVER:8097`, Lehrerbereich: `http://SERVER:8097/admin` (Benutzer `admin`)
5. Klasse anlegen und den Klassencode weitergeben. Schüler registrieren sich selbst, der Benutzername entsteht als `Vorname.N`

`ADMIN_PASSWORT` gilt nur beim allerersten Start. Danach das Passwort im Lehrerbereich ändern. Die Daten liegen im Volume `support-simulator-data` und bleiben bei „Pull and redeploy“ erhalten.

## 2. KI einbinden

### Was die KI macht

- Sie spielt den **Kunden** und antwortet frei auf eigene Sätze der Schüler.
- Sie gibt auf Wunsch am Ende eine **Rückmeldung zum Gespräch**.
- Sie kennt **die Lösung nicht** und vergibt **keine Punkte**. Die Bewertung ist mit und ohne KI gleich aufgebaut.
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

- Vor- und Nachname des angemeldeten Schülers, E-Mail-Adressen und Telefonnummern werden entfernt, bevor Text an die KI geht. Alles andere, was Schüler eintippen, wird übertragen. Weisen Sie darauf hin, dass keine persönlichen Daten ins Gespräch gehören.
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

## 4. Technik

Node.js ohne externe Pakete. `levels.js` Reihenfolge, `spiel.js` Regeln und Punkte, `ki.js` KI-Anbindung, `server.js` Konten und Schnittstelle, `public/` Oberfläche. Lokal starten: `ADMIN_PASSWORT=test12 node server.js`.
