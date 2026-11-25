"""Workbench commands. Importing a module registers its command."""

TOOLBAR = ["Stage_InsertTruss"]


def register():
    """Import every command module (each calls Gui.addCommand)."""
    from . import insert_truss  # noqa: F401
