"""Alle Geldwerte in Cent. Ein Zwölftelcent bleibt bis zur Summe erhalten."""

from fractions import Fraction

# "food" bleibt der gespeicherte Schlüssel für den erweiterten Familienbedarf.
HOUSEHOLD_CATEGORIES = ("home", "food", "subscription", "insurance", "other")


def empty_budget():
    return {"names": ["Person 1", "Person 2"], "income": [0, 0], "extras": [], "expenses": []}


def valid_text(value):
    return isinstance(value, str) and 0 < len(value.strip()) <= 80 and len(value) <= 80


def valid_money(value):
    return type(value) is int and 0 <= value <= 999_999_999


def validate(data):
    if not isinstance(data, dict) or set(data) - {"extras", "swap_colors"} != {"names", "income", "expenses"}:
        raise ValueError("Ungültiges Haushaltsbudget.")
    if type(data.get("swap_colors", False)) is not bool:
        raise ValueError("Ungültige Farbzuordnung.")
    names, income, expenses = data["names"], data["income"], data["expenses"]
    if (not isinstance(names, list) or len(names) != 2 or not all(map(valid_text, names))
            or names[0].strip().casefold() == names[1].strip().casefold()):
        raise ValueError("Bitte zwei unterschiedliche Namen angeben.")
    if not isinstance(income, list) or len(income) != 2 or not all(map(valid_money, income)):
        raise ValueError("Bitte beide Nettoeinkommen prüfen.")
    extras = data.get("extras", [])
    if not isinstance(extras, list) or len(extras) > 1000:
        raise ValueError("Bis zu 1.000 weitere Einnahmen sind möglich.")
    for row in extras:
        if (not isinstance(row, dict)
                or set(row) != {"name", "recipient", "amount", "months", "include"}
                or not valid_text(row["name"]) or not valid_money(row["amount"])
                or type(row["recipient"]) is not int or row["recipient"] not in (0, 1)
                or type(row["include"]) is not bool
                or type(row["months"]) is not int or row["months"] not in (1, 3, 6, 12)):
            raise ValueError("Bitte Bezeichnung, Betrag und Zuordnung der Einnahme prüfen.")
    if not isinstance(expenses, list) or len(expenses) > 1000:
        raise ValueError("Bis zu 1.000 Kostenpositionen sind möglich.")
    for row in expenses:
        if (not isinstance(row, dict)
                or set(row) != {"name", "payer", "shared", "amount", "months", "category"}
                or not valid_text(row["name"]) or not valid_money(row["amount"])
                or type(row["payer"]) is not int or row["payer"] not in (0, 1)
                or type(row["shared"]) is not bool
                or type(row["months"]) is not int or row["months"] not in (1, 3, 6, 12)
                or row["category"] not in ("car", *HOUSEHOLD_CATEGORIES)):
            raise ValueError("Bitte Bezeichnung, Betrag und Zuordnung der Kosten prüfen.")


def cents(value):
    # Kaufmännisch auf volle Cent runden, ohne binäre Gleitkommazahlen.
    return int(value + Fraction(1, 2))


def calculate(data):
    validate(data)
    income = data["income"].copy()
    basis = income.copy()
    extra_monthly = []
    for item in data.get("extras", []):
        amount = Fraction(item["amount"], item["months"])
        extra_monthly.append(cents(amount))
        i = item["recipient"]
        income[i] += amount
        if item["include"]:
            basis[i] += amount
    salary = list(map(cents, income))
    basis = list(map(cents, basis))
    basis_total = sum(basis)
    total = sum(salary)
    paid, personal, car = [0, 0], [0, 0], [0, 0]
    groups = dict.fromkeys(HOUSEHOLD_CATEGORIES, 0)
    monthly = []
    for item in data["expenses"]:
        amount = Fraction(item["amount"], item["months"])
        monthly.append(cents(amount))
        i = item["payer"]
        target = paid if item["shared"] else personal
        target[i] += amount
        category = item["category"]
        if category == "car":
            car[i] += amount
        elif category in groups:
            groups[category] += amount

    shared = sum(paid)
    cost = cents(shared + sum(personal))
    # Der Restcent bleibt bei der Person, deren Kosten gerundet wurden.
    second_billed = cents(personal[1] + paid[1])
    billed = [cost - second_billed, second_billed]

    before = [salary[i] - billed[i] for i in range(2)]

    def after_transfer(transfer):
        # Positiver Betrag: Person 2 zahlt an Person 1.
        first, second = billed[0] - transfer, billed[1] + transfer
        return {"transfer": transfer, "cost": [first, second],
                "free": [before[0] + transfer, before[1] - transfer]}

    def split(ratio):
        due = shared * ratio - paid[1]
        return after_transfer(cents(abs(due)) * (1 if due >= 0 else -1))

    # Alle Einnahmen und alle Fixkosten einbeziehen. Ein unteilbarer Cent
    # bleibt bei der Person, die vor dem Ausgleich mehr übrig hatte.
    difference = before[1] - before[0]
    balance = (abs(difference) // 2) * (1 if difference >= 0 else -1)

    return {
        "extra_monthly": extra_monthly, "earnings": salary, "basis": basis,
        "monthly": monthly, "income": total, "shared": cents(shared),
        "billed": billed, "paid": list(map(cents, paid)), "personal": list(map(cents, personal)),
        "car": list(map(cents, car)),
        **{key: cents(amount) for key, amount in groups.items()},
        "cost": cost, "free": total - cost, "before": before,
        "equal": split(Fraction(1, 2)),
        "weighted": split(Fraction(basis[1], basis_total)) if basis_total else None,
        "balanced": after_transfer(balance),
    }
