"""vehicle_position and ingest_run hypertables

Revision ID: 0001
Revises:
"""

import sqlalchemy as sa
from geoalchemy2 import Geometry

from alembic import op

revision: str = "0001"
down_revision: str | None = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS timescaledb")
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")

    op.create_table(
        "vehicle_position",
        sa.Column("observed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("vehicle_id", sa.Text, nullable=False),
        sa.Column("trip_id", sa.Text),
        sa.Column("pattern_id", sa.Text),
        sa.Column("line_id", sa.Text),
        sa.Column("location", Geometry("POINT", srid=4326, spatial_index=False), nullable=False),
        sa.Column("bearing", sa.REAL),
        sa.Column("speed", sa.REAL, comment="km/h"),
        sa.Column("occupancy", sa.Text),
        sa.UniqueConstraint("vehicle_id", "observed_at"),
    )
    op.execute(
        "SELECT create_hypertable('vehicle_position', by_range('observed_at', INTERVAL '1 day'))"
    )
    op.execute(
        "ALTER TABLE vehicle_position SET (timescaledb.compress, "
        "timescaledb.compress_segmentby = 'vehicle_id', "
        "timescaledb.compress_orderby = 'observed_at DESC')"
    )
    op.execute("SELECT add_compression_policy('vehicle_position', INTERVAL '1 day')")
    op.execute("SELECT add_retention_policy('vehicle_position', INTERVAL '7 days')")

    op.create_table(
        "ingest_run",
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("source", sa.Text, nullable=False),
        sa.Column("status", sa.Text, nullable=False),
        sa.Column("n_records", sa.Integer, nullable=False),
        sa.Column("duration_ms", sa.Integer, nullable=False),
        sa.Column("error", sa.Text),
    )
    op.execute("SELECT create_hypertable('ingest_run', by_range('started_at', INTERVAL '1 day'))")
    op.execute("SELECT add_retention_policy('ingest_run', INTERVAL '30 days')")


def downgrade() -> None:
    op.drop_table("ingest_run")
    op.drop_table("vehicle_position")
