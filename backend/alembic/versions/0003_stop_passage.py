"""stop_passage and the delay aggregates

Revision ID: 0003
Revises: 0002
"""

import sqlalchemy as sa

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"

# On time: between 1 minute early and 5 minutes late.
_AGGREGATES = """
    count(*) AS n,
    sum(delay_s) AS sum_delay_s,
    count(*) FILTER (WHERE delay_s BETWEEN -60 AND 300) AS n_on_time
"""

_VIEWS = {
    "delay_hourly": f"""
        SELECT time_bucket(INTERVAL '1 hour', scheduled_at) AS bucket, line_id, stop_id,
            {_AGGREGATES},
            percentile_cont(0.5) WITHIN GROUP (ORDER BY delay_s) AS p50,
            percentile_cont(0.9) WITHIN GROUP (ORDER BY delay_s) AS p90
        FROM stop_passage GROUP BY 1, 2, 3
    """,  # noqa: S608 - constants
    "delay_daily_line": f"""
        SELECT time_bucket(INTERVAL '1 day', scheduled_at, 'Europe/Lisbon') AS day, line_id,
            {_AGGREGATES}
        FROM stop_passage GROUP BY 1, 2
    """,  # noqa: S608 - constants
}

# (how far back a refresh goes, how recent it stops)
_REFRESH = {"delay_hourly": ("3 days", "1 hour"), "delay_daily_line": ("7 days", "1 day")}


def upgrade() -> None:
    op.create_table(
        "stop_passage",
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("passed_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("trip_id", sa.Text, nullable=False),
        sa.Column("sequence", sa.Integer, nullable=False),
        sa.Column("stop_id", sa.Text, nullable=False),
        sa.Column("line_id", sa.Text, nullable=False),
        sa.Column("vehicle_id", sa.Text, nullable=False),
        sa.Column("delay_s", sa.Integer, nullable=False),
        sa.Column("method", sa.Text, nullable=False),
        # The same trip runs on many days; its scheduled time tells them apart.
        sa.UniqueConstraint("trip_id", "sequence", "scheduled_at"),
    )
    op.execute(
        "SELECT create_hypertable('stop_passage', by_range('scheduled_at', INTERVAL '7 days'))"
    )
    op.execute("SELECT add_retention_policy('stop_passage', INTERVAL '90 days')")

    # Continuous aggregates cannot be created inside a transaction.
    with op.get_context().autocommit_block():
        for name, query in _VIEWS.items():
            op.execute(
                f"CREATE MATERIALIZED VIEW {name} WITH (timescaledb.continuous, "
                f"timescaledb.materialized_only = false) AS {query} WITH NO DATA"
            )
            start, end = _REFRESH[name]
            op.execute(
                f"SELECT add_continuous_aggregate_policy('{name}', "
                f"start_offset => INTERVAL '{start}', end_offset => INTERVAL '{end}', "
                "schedule_interval => INTERVAL '30 minutes')"
            )


def downgrade() -> None:
    with op.get_context().autocommit_block():
        for name in _VIEWS:
            op.execute(f"DROP MATERIALIZED VIEW {name}")
    op.drop_table("stop_passage")
