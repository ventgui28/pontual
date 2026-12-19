"""GTFS static tables

The loader (pontual.gtfs.load) replaces every table but gtfs_feed with a fresh copy, rebuilt from
these definitions, so there are no foreign keys between them.

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from geoalchemy2 import Geometry

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"

_TABLES = (
    "calendar_date",
    "stop_time",
    "trip",
    "pattern_stop",
    "stop_alias",
    "stop",
    "pattern",
    "line",
    "gtfs_feed",
)


def upgrade() -> None:
    # Stop search ignores accents: "estacao" finds "Estação".
    op.execute("CREATE EXTENSION IF NOT EXISTS unaccent")

    op.create_table(
        "gtfs_feed",
        sa.Column("id", sa.Integer, sa.Identity(), primary_key=True),
        sa.Column("sha256", sa.Text, nullable=False),
        sa.Column("downloaded_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("valid_from", sa.Date),
        sa.Column("valid_to", sa.Date),
    )
    op.create_table(
        "line",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("short_name", sa.Text, nullable=False),
        sa.Column("long_name", sa.Text, nullable=False),
        sa.Column("color", sa.Text),
        sa.Column("text_color", sa.Text),
    )
    op.create_table(
        "pattern",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("line_id", sa.Text, nullable=False),
        sa.Column("direction", sa.SmallInteger),
        sa.Column("headsign", sa.Text),
        sa.Column("shape", Geometry("LINESTRING", srid=4326, spatial_index=False), nullable=False),
    )
    op.create_index("ix_pattern_line_id", "pattern", ["line_id"])
    op.create_table(
        "stop",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("location", Geometry("POINT", srid=4326, spatial_index=False), nullable=False),
        sa.Column("municipality", sa.Text),
    )
    op.create_index("ix_stop_location", "stop", ["location"], postgresql_using="gist")
    op.create_table(
        "stop_alias",
        sa.Column("alias", sa.Text, primary_key=True),
        sa.Column("stop_id", sa.Text, nullable=False),
    )
    op.create_table(
        "pattern_stop",
        sa.Column("pattern_id", sa.Text, primary_key=True),
        sa.Column("sequence", sa.Integer, primary_key=True),
        sa.Column("stop_id", sa.Text, nullable=False),
        sa.Column("dist_traveled_m", sa.REAL),
    )
    op.create_index("ix_pattern_stop_stop_id", "pattern_stop", ["stop_id"])
    op.create_table(
        "trip",
        sa.Column("id", sa.Text, primary_key=True),
        sa.Column("pattern_id", sa.Text, nullable=False),
        sa.Column("service_id", sa.Text, nullable=False),
    )
    op.create_index("ix_trip_pattern_id", "trip", ["pattern_id"])
    op.create_table(
        "stop_time",
        sa.Column("trip_id", sa.Text, primary_key=True),
        sa.Column("sequence", sa.Integer, primary_key=True),
        sa.Column("stop_id", sa.Text, nullable=False),
        sa.Column("scheduled_arrival", sa.Integer, comment="seconds since start of service day"),
    )
    op.create_index("ix_stop_time_stop", "stop_time", ["stop_id", "scheduled_arrival"])
    op.create_table(
        "calendar_date",
        sa.Column("service_id", sa.Text, primary_key=True),
        sa.Column("date", sa.Date, primary_key=True),
    )
    op.create_index("ix_calendar_date_date", "calendar_date", ["date"])


def downgrade() -> None:
    for table in _TABLES:
        op.drop_table(table)
    op.execute("DROP SCHEMA IF EXISTS gtfs_staging CASCADE")
