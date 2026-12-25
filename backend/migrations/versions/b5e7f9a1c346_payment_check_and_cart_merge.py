"""Add order.payment_checked_at and cart_merge_key.

Revision ID: b5e7f9a1c346
Revises: a4d6e8f0b235
"""

from alembic import op

revision = "b5e7f9a1c346"
down_revision = "a4d6e8f0b235"
branch_labels = None
depends_on = None


# IF NOT EXISTS: колонку й таблицю міг уже створити запуск застосунку (main.py)
def upgrade() -> None:
    op.execute('ALTER TABLE "order" ADD COLUMN IF NOT EXISTS payment_checked_at TIMESTAMP')
    op.execute(
        "CREATE TABLE IF NOT EXISTS cart_merge_key ("
        "id_user INTEGER NOT NULL, "
        "key VARCHAR(64) NOT NULL, "
        "CONSTRAINT pk_cart_merge_key PRIMARY KEY (id_user, key), "
        'CONSTRAINT fk_cart_merge_key_id_user_user FOREIGN KEY (id_user) REFERENCES "user" (id))'
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS cart_merge_key")
    op.execute('ALTER TABLE "order" DROP COLUMN IF EXISTS payment_checked_at')
