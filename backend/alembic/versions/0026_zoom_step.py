"""The zoom step can be switched off.

Event Profiles get `zoom_step`: whether the booth asks "How close?" before the first photo. On by
default, so existing events keep working as before.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0026_zoom_step"
down_revision = "0025_wait_layers"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "event_profiles",
        sa.Column("zoom_step", sa.Boolean(), nullable=False, server_default="1"),
    )


def downgrade() -> None:
    op.drop_column("event_profiles", "zoom_step")
