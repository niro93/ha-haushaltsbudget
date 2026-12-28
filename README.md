# Haushaltsbudget für Home Assistant

Mit **Haushaltsbudget** behaltet ihr zu zweit eure Einnahmen und Fixkosten im Blick. Die Übersicht zeigt, wer welche Rechnungen bezahlt, wer wem wie viel überweisen müsste und wie viel euch jeweils übrig bleibt.

## Monatlicher Ausgleich

Die Integration rechnet regelmäßige Zahlungen auf den Monat um und zeigt die Kosten nach Person und Kategorie. Ihr könnt drei Modelle vergleichen.

- **50:50** – Ihr teilt die gemeinsamen Fixkosten zu gleichen Teilen.
- **Nach Einkommen** – Ihr teilt die gemeinsamen Fixkosten im Verhältnis eurer Einkommen.
- **Gleich viel übrig** – Nach dem Ausgleich bleibt euch beiden möglichst gleich viel Geld.

Die Integration führt keine Überweisungen aus.

## Installation über den Marketplace

1. Öffne als Administrator **Einstellungen → Marketplace** und füge oben rechts ein Repository per Link hinzu.
2. Gib `https://github.com/niro93/ha-haushaltsbudget` ein und wähle **Hinzufügen**. Verbinde bei Aufforderung dein GitHub-Konto.
3. Öffne **Haushaltsbudget** und wähle **Installieren**. Starte Home Assistant neu, falls du dazu aufgefordert wirst.
4. Folge der Einrichtung. Falls sie sich nicht automatisch öffnet, wähle **Einstellungen → Geräte & Dienste → Integration hinzufügen → Haushaltsbudget**.
5. Öffne **Haushaltsbudget** in der Seitenleiste und trage eure Gehälter, weiteren Einnahmen und Fixkosten ein.

## Zugriff und Datensicherung

Standardmäßig haben nur Administratoren Zugriff. Unter **Einstellungen → Geräte & Dienste → Haushaltsbudget → Konfigurieren** wählst du für weitere Konten zwischen **Nur Lesen** und **Lesen und Bearbeiten**.

Die Datei `haushaltsbudget.sqlite3` liegt lokal im Konfigurationsordner von Home Assistant. Schließe diesen Ordner in deine Backups ein.

**Wenn du die Integration entfernst, bleibt die Datei unverändert erhalten.** Bei erneuter Einrichtung lädt die Integration eure Haushaltsdaten automatisch. Wenn du die Daten nicht mehr brauchst, kannst du die Datei nach dem Entfernen der Integration selbst löschen.

---

Diese Integration wurde mit Unterstützung von KI programmiert und steht unter der [MIT-Lizenz](LICENSE).
