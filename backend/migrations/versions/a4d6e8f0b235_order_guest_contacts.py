"""Add guest contacts to order.

Revision ID: a4d6e8f0b235
Revises: f3c5d7e9a124
"""

from alembic import op

revision = "a4d6e8f0b235"
down_revision = "f3c5d7e9a124"
branch_labels = None
depends_on = None

COLUMNS = ("guest_name", "guest_phone", "guest_email")


# IF NOT EXISTS: колонки міг уже додати STARTUP_MIGRATIONS у main.py
def upgrade() -> None:
    for column in COLUMNS:
        op.execute(f'ALTER TABLE "order" ADD COLUMN IF NOT EXISTS {column} TEXT')


def downgrade() -> None:
    for column in COLUMNS:
        op.execute(f'ALTER TABLE "order" DROP COLUMN IF EXISTS {column}')
