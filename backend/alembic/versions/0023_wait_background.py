"""A picture or GIF behind the waiting screen.

Event Profiles get `wait_background_asset_id`: an uploaded picture or animated GIF (asset kind
"wait") shown behind Santa while the photos are made. Empty for existing events (Santa's own sky).
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0023_wait_background"
down_revision = "0022_wait_style"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Plain ALTER TABLE (no table rebuild). No foreign key: SQLite can add or drop such a column
    # only by rebuilding the table; a missing picture simply shows Santa's own sky.
    op.add_column(
        "event_profiles", sa.Column("wait_background_asset_id", sa.String(36), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("event_profiles", "wait_background_asset_id")
