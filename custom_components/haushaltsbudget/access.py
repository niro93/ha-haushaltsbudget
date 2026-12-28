"""Zugriff auf den Haushalt anhand der Home-Assistant-Konto-ID."""

READERS = "readers"
EDITORS = "editors"


def shareable(user):
    """Administratoren haben bereits Zugriff, Systemkonten sind ausgeschlossen."""
    return user.is_active and not user.system_generated and not user.is_admin


def access_level(user, options):
    """Fehlende oder widersprüchliche Freigaben gewähren keine Schreibrechte."""
    if user is None or not user.is_active or user.system_generated:
        return None
    if user.is_admin:
        return EDITORS
    for level in (READERS, EDITORS):
        ids = options.get(level, ())
        if isinstance(ids, (list, tuple)) and user.id in ids:
            return level
    return None
