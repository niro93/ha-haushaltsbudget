# Haushaltsbudget für Home Assistant

Eine Monatsübersicht für zwei Personen. Pro Fixkostenposten gebt ihr Betrag, Zahlungsintervall, zahlende Person, Kostenart und Kategorie an. Die Ansicht zeigt, wer welchen Betrag regelmäßig zahlt und wer wem rechnerisch etwas schulden würde. Es gibt weder Buchungen noch einen laufenden Schuldenstand.

## Installation mit HACS

1. Öffne in HACS das Menü **⋮ → Benutzerdefinierte Repositories**.
2. Füge `https://github.com/niro93/ha-haushaltsbudget` als **Integration** hinzu.
3. Suche in HACS nach **Haushaltsbudget**, lade die Integration herunter und starte Home Assistant neu.

Für die manuelle Installation kopierst du alternativ den Ordner `custom_components/haushaltsbudget` aus dem Repository in den Ordner `custom_components` deiner Home-Assistant-Konfiguration und startest Home Assistant neu.

## Einrichtung

Die erste Einrichtung startet mit zwei Platzhaltern, 0 € Einkommen und leeren Listen. Alle Namen und Beträge gibst du in Home Assistant ein. Bei einer erneuten Einrichtung lädt die Integration eine bereits vorhandene lokale Datenbank.

1. Öffne **Einstellungen → Geräte & Dienste → Integration hinzufügen** und wähle **Haushaltsbudget**.
2. Öffne **Haushaltsbudget** in der Seitenleiste. Lade die Seite bei Bedarf neu. Standardmäßig haben nur Administratoren Zugriff.
3. Trage unter **Namen und Gehälter** beide Namen ein. Für eine reine 50:50-Übersicht können beide Einkommen bei null bleiben.
4. Lege unter **Fixkosten pro Monat** mit **+ Posten** eine Ausgabe bei der Person an, die sie zahlt. Tippe später auf einen vorhandenen Posten, um ihn zu ändern oder zu löschen. Mit **Neu laden** siehst du Änderungen von anderen Geräten.

Die erste Person ist blau markiert, die zweite grün. Unter **Namen und Gehälter → Farben tauschen** könnt ihr die Zuordnung umkehren. Nach dem Speichern gilt sie auf allen Geräten. Bei einer Ausgabe kennzeichnet die Farbe, wer zahlt, bei einer Einnahme, wer sie erhält.

Mit **Auf volle Euro aufrunden** neben **Neu laden** zeigt die Übersicht zum Beispiel 12,01 € als 13 € an. Ganze Eurobeträge bleiben unverändert. Die Einstellung wird für den Haushalt gespeichert und gilt nach dem Laden auf allen Geräten. Eingaben und Berechnungen bleiben unverändert. Jede Summe wird erst für die Anzeige aufgerundet und kann daher von der Summe der angezeigten Einzelbeträge abweichen.

## Zugriff für weitere Personen

Öffne als Administrator **Einstellungen → Geräte & Dienste → Haushaltsbudget → Konfigurieren**. Wähle die aktiven Home-Assistant-Konten aus, die das Budget nutzen dürfen. Speichere die Auswahl. Die Integration lädt sich neu. Falls der Seitenleisteneintrag fehlt, lade die Home-Assistant-Seite im jeweiligen Konto neu.

| Auswahl | Berechtigungen |
| --- | --- |
| Keine der beiden Listen | Kein Zugriff auf Haushaltsdaten |
| **Nur Lesen** | Alle Einkommen, Fixkosten und Ausgleichsbeträge ansehen, zwischen den drei Modellen wechseln und die Ansicht neu laden |
| **Lesen und Bearbeiten** | Zusätzlich Namen, Gehälter, Posten, Farben und Rundung bearbeiten und Posten löschen |

Administratoren behalten volle Rechte. Nur sie verwalten die Freigaben. Jedes weitere Konto darf höchstens in einer Liste stehen. Entferne es zum Widerrufen aus beiden Listen und speichere. Ein Name im Budget erteilt keine Berechtigung. Maßgeblich ist das ausgewählte Home-Assistant-Konto.

Sobald ein weiteres Konto freigeschaltet ist, kann der Menüeintrag auch anderen angemeldeten Benutzern angezeigt werden. Die Integration prüft den Datenzugriff bei jedem Laden und Speichern. Bei einem Widerruf können bereits geladene Daten bis zum nächsten Abruf sichtbar bleiben.

Die Freigaben liegen in den Home-Assistant-Optionen der Integration. Nach Entfernen und erneutem Einrichten musst du sie neu vergeben. Die Haushaltsdaten bleiben in der lokalen Datenbank.

## Aufbau der Übersicht

Unter den vier Kennzahlen stehen links die **Fixkosten pro Monat**. Rechts folgen **Einnahmen**, **Monatlicher Ausgleich** und **Wer zahlt was?**. Direkt darunter steht die dauerhaft sichtbare Tabelle **Monatliche Kosten nach Kategorie**. Bei wenig Platz stehen alle fünf Bereiche untereinander, beginnend mit den Fixkosten.

## Weitere Einnahmen

Die erste Kachel **Nettoeinkommen gesamt** zeigt beide Nettogehälter plus alle weiteren Einnahmen pro Monat. Über **+ Einnahme** erfasst ihr etwa Kindergeld mit eigenem Betrag, Intervall und Empfänger. Tragt es nicht zusätzlich beim Nettogehalt ein. Der monatliche Anteil erhöht immer das verfügbare Einkommen dieser Person und das Gesamtbudget.

Das Häkchen **Bei der Aufteilung nach Einkommen berücksichtigen** ist anfangs gesetzt. Entfernt es bei Einnahmen, die den Verteilungsschlüssel nicht verändern sollen. Bei 50:50 haben Einnahmen keinen Einfluss auf die Verteilung.

## Monatliche Kosten

Auf breiten Bildschirmen steht die erste Person links und die zweite rechts. Auf schmalen Bildschirmen erscheinen die Listen untereinander. Die Monatssumme jeder Liste zeigt, was die Person vor dem Ausgleich zahlt. Gemeinsame Fixkosten erscheinen einmal bei der zahlenden Person. Änderst du **Wer zahlt?**, wechselt der Posten nach dem Speichern die Liste.

Jede Liste beginnt mit **Gemeinsame Fixkosten**, gefolgt von **Persönliche Fixkosten**. Die beiden Überschriften zeigen jeweils die monatliche Zwischensumme. Innerhalb jedes Abschnitts sind die Posten alphabetisch nach Kategorie und dann nach Bezeichnung geordnet.

Eine Autoversicherung von 1.200 € pro Jahr erfasst du einmal mit dem Betrag `1200,00` und dem Intervall **Jährlich**. Die Ansicht zeigt 100 € pro Monat. Bei **Persönlich** trägt die angegebene Person die Kosten allein. Bei **Gemeinsam** geht der Monatswert in die Aufteilung ein.

Unter **Monatliche Kosten nach Kategorie** seht ihr pro Kategorie, wie viel jede Person vor dem Ausgleich zahlt und wie hoch die Summe für den Haushalt ist. Auch gemeinsame Posten zählen hier bei der Person, die sie bezahlt. Die letzte Zeile zeigt die monatlichen Fixkosten beider Personen und die Gesamtsumme. Die Kategorie hat keinen Einfluss auf die Kostenaufteilung.

- **Familienbedarf** umfasst beispielsweise Lebensmittel, Windeln, Babynahrung und Tierfutter. Bisherige Einträge unter „Lebensmittel & Haustier“ erscheinen automatisch hier.
- **Abo** fasst laufende Abonnements wie Streaming, Cloudspeicher und Zeitschriften zusammen. Jahresabos zählen mit einem Zwölftel ihres Preises pro Monat. Bestehende Abos kannst du durch Antippen des Postens dieser Kategorie zuordnen.
- **Versicherung** fasst persönliche und gemeinsame Versicherungsbeiträge zusammen. Bestehende Posten behalten ihre Kategorie. Wenn du eine Autoversicherung von **Auto** zu **Versicherung** verschiebst, zählt ihr Monatsbetrag nur noch zur Versicherungssumme.

Die Monatswerte ergeben sich aus dem Rechnungsbetrag geteilt durch 1, 3, 6 oder 12. Kombinierte Beträge mit verschiedenen Intervallen bitte einzeln erfassen. Die Summen verwenden ungerundete Monatswerte. Daher kann die Summe gerundeter Einzelzeilen um Centbeträge abweichen.

## Monatlicher Ausgleich

Die Übersicht zeigt drei Alternativen. Jede Zeile gibt eine einzelne monatliche Überweisung und das danach verfügbare Geld beider Personen an. Die Beträge werden nicht addiert. Die Integration löst keine Zahlungen aus.

| Modell | Berechnung |
| --- | --- |
| **50:50** | Jede Person trägt die Hälfte der gemeinsamen Fixkosten und ihre eigenen persönlichen Kosten. |
| **Nach Einkommen** | Jede Person trägt die gemeinsamen Fixkosten entsprechend ihrem Anteil an den berücksichtigten Einkommen. Persönliche Kosten trägt jede Person selbst. Ohne berücksichtigtes Einkommen entfällt diese Variante. |
| **Gleich viel übrig** | Von allen Einnahmen jeder Person werden ihre tatsächlich getragenen Fixkosten abgezogen. Wer dann mehr übrig hat, überweist die Hälfte der Differenz. |

Für **Gleich viel übrig** zählen auch persönliche Fixkosten und weitere Einnahmen, die ihr von der Einkommensquote ausgenommen habt. Die Überweisung kann daher die Richtung wechseln oder höher sein als die gemeinsamen Kosten. Ein unteilbarer Cent verbleibt bei der Person mit dem höheren Ausgangsbetrag. Ist das gemeinsame Budget negativ, zeigt die Übersicht den verbleibenden Fehlbetrag pro Person.

In einem Beispiel bleiben Alex nach den Fixkosten 1.700 € und Sam 2.250 €. Überweist Sam 275 € an Alex, bleiben beiden je 1.975 €.

## Wer zahlt was?

Wählt ein Modell, um die Berechnung für beide Personen zu sehen. Die Ansicht startet mit **Nach Einkommen**, bei fehlender Einkommensquote mit **50:50**. Die Auswahl bleibt beim Bearbeiten im geöffneten Dashboard erhalten.

Die Zeile **Ausgleich** zeigt, wie die Überweisung die Kosten verändert. Wer Geld erhält, sieht einen Abzug, wer überweist, einen Zuschlag. **Eigene Kosten danach** enthält die gezahlten Fixkosten einschließlich dieser Änderung. **Frei verfügbar** zeigt, wie viel vom Einkommen bleibt. Die Kategorien darunter zeigen weiterhin die ursprünglich gezahlten Beträge.

## Kompatibilität

Ab Version 1.1.1 verwendet die Integration ausschließlich das Datenbankformat von 1.1.0. Wer noch einen Haushalt aus Version 1.0.0 oder älter hat, installiert zuerst [Version 1.1.0](https://github.com/niro93/ha-haushaltsbudget/releases/tag/1.1.0), startet Home Assistant neu und prüft die übernommenen Daten. Bei einer Neuinstallation oder einem bereits auf 1.1.0 aktualisierten Haushalt entfällt dieser Schritt.

## Lokale Daten und Sicherung

Die Integration speichert den aktuellen Stand in `haushaltsbudget.sqlite3` direkt im Home-Assistant-Konfigurationsordner. Die Datei enthält die Daten im Klartext. Sie bleibt auch nach dem Entfernen der Integration erhalten. Schütze den Zugriff auf Konfigurationsdateien und Backups entsprechend. Die Integration liest keine anderen HA-Entitäten aus und veröffentlicht keine Gehälter als Sensoren.

| Tabelle | Inhalt |
| --- | --- |
| `personen` | Namen und monatliche Nettogehälter |
| `fixkosten` | Ein Posten pro Zeile mit Betrag, Intervall, zahlender Person, Kostenart und Kategorie |
| `einnahmen` | Weitere Einnahmen mit Betrag, Intervall, Empfänger und Berücksichtigung bei der Einkommensquote |
| `kategorien` | Zuordnung der gespeicherten Kürzel zu den Kategorienamen |
| `einstellungen` | Revisionsnummer, Farbzuordnung und Rundungseinstellung |

Die Datenbank speichert Geldbeträge in Cent und Zahlungsintervalle in Monaten. Das Dashboard berechnet die monatlichen Anteile und den Ausgleich beim Laden. Bearbeitet die Daten über das Dashboard, damit die Revisionsprüfung Änderungen von anderen Geräten erkennt.

Sichere die **Home-Assistant-Konfiguration** mit. Die gesonderte Auswahl für die HA-Verlaufsdatenbank betrifft die Recorder-Datei. Während einer von Home Assistant angekündigten Sicherung pausieren Datenbankzugriffe. Falls dann beim Speichern ein Hinweis erscheint, speichere anschließend erneut. Ein Backup ist erst nach der Einrichtung und dem Eintragen der Daten für die Wiederherstellung dieses Stands geeignet.

Die Integration überträgt keine Haushaltsdaten an GitHub. Die Oberfläche ist deutschsprachig.

## Lokale Prüfungen

Mit `python -m unittest discover -s tests -v` lassen sich Berechnung, Speicherung und eine simulierte Sicherung samt erneutem Öffnen testen. `node tests/panel.cjs` benötigt Playwright, Edge und Python und prüft das Panel mit simuliertem HA-Datentransport. Die Tests ersetzen keinen Installations- oder Wiederherstellungstest in Home Assistant.

## Lizenz

Haushaltsbudget steht unter der [MIT-Lizenz](LICENSE).
