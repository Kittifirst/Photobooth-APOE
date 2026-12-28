"""Store optional custom Start-screen notices on each event profile."""

import sqlalchemy as sa
from alembic import op

revision = "0027_start_notice"
down_revision = "0026_zoom_settings"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "event_profiles",
        sa.Column("start_notice", sa.Text(), nullable=False, server_default="{}"),
    )


def downgrade() -> None:
    op.drop_column("event_profiles", "start_notice")
