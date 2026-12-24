"""Which waiting screen an event shows while the finished photos are made.

Event Profiles get `wait_style`: for now only "santa" (Santa flies in and drops the photo down a
chimney); more looks come later. Existing events get "santa".
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0022_wait_style"
down_revision = "0021_wait_text"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Plain ALTER TABLE (no table rebuild): the rows that point at a profile stay as they are.
    op.add_column(
        "event_profiles",
        sa.Column("wait_style", sa.String(16), nullable=False, server_default="santa"),
    )


def downgrade() -> None:
    op.drop_column("event_profiles", "wait_style")
