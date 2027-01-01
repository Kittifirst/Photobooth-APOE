"""Let the admin put frames into named categories, shown as one group."""

import sqlalchemy as sa
from alembic import op

revision = "0028_frame_category"
down_revision = "0027_start_notice"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "frame_assets",
        sa.Column("category", sa.String(40), nullable=False, server_default=""),
    )


def downgrade() -> None:
    op.drop_column("frame_assets", "category")
