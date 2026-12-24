"""Pictures or GIFs in front of and behind the waiting scene.

Event Profiles get `wait_middle_asset_id` (behind the scene, in front of the background) and
`wait_front_asset_id` (on top of the whole scene): uploaded pictures or animated GIFs of asset kind
"wait", like `wait_background_asset_id`. Empty for existing events (no extra layer).
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0025_wait_layers"
down_revision = "0024_wait_look"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Plain ALTER TABLE (no table rebuild), as in 0023: no foreign key, a missing picture simply
    # leaves its layer empty.
    op.add_column("event_profiles", sa.Column("wait_middle_asset_id", sa.String(36), nullable=True))
    op.add_column("event_profiles", sa.Column("wait_front_asset_id", sa.String(36), nullable=True))


def downgrade() -> None:
    op.drop_column("event_profiles", "wait_front_asset_id")
    op.drop_column("event_profiles", "wait_middle_asset_id")
