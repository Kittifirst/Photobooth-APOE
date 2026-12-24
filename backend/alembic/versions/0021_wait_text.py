"""Words above the waiting animation.

Event Profiles get `wait_text`: what the booth shows at the top of the screen while the guest
waits for the finished photos (the waiting animation). Empty by default, so existing events show
no words there until the organizer writes some.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0021_wait_text"
down_revision = "0020_retake_limit"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Plain ALTER TABLE (no table rebuild): the rows that point at a profile stay as they are.
    op.add_column(
        "event_profiles",
        sa.Column("wait_text", sa.String(80), nullable=False, server_default=""),
    )


def downgrade() -> None:
    op.drop_column("event_profiles", "wait_text")
