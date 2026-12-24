"""How the New Year waiting screens look: letters, years, greeting and wish cards.

Event Profiles get `wait_look`, a small JSON text used by the waiting screens "snowman" and "gift"
(font and colours of the words, the two years, the greeting, the four wishes, and whether the
guest's photo comes out at the end). Existing events get "{}", which means the standard look.
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0024_wait_look"
down_revision = "0023_wait_background"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Plain ALTER TABLE (no table rebuild): the rows that point at a profile stay as they are.
    op.add_column(
        "event_profiles", sa.Column("wait_look", sa.Text(), nullable=False, server_default="{}")
    )


def downgrade() -> None:
    op.drop_column("event_profiles", "wait_look")
