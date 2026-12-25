"""Who may zoom: the booth screen and the camera.

Event Profiles get `page_zoom_locked` (on by default; off lets guests zoom the screen, with a
button), `camera_zoom_mode` (off / fixed / guest) and `camera_zoom` (the value when fixed). Camera
Both kinds of zoom start off, for existing events too.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0026_zoom_settings"
down_revision = "0025_wait_layers"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "event_profiles",
        sa.Column("page_zoom_locked", sa.Boolean(), nullable=False, server_default="1"),
    )
    op.add_column(
        "event_profiles",
        sa.Column("camera_zoom_mode", sa.String(8), nullable=False, server_default="off"),
    )
    op.add_column(
        "event_profiles",
        sa.Column("camera_zoom", sa.Float(), nullable=False, server_default="1"),
    )


def downgrade() -> None:
    op.drop_column("event_profiles", "camera_zoom")
    op.drop_column("event_profiles", "camera_zoom_mode")
    op.drop_column("event_profiles", "page_zoom_locked")
