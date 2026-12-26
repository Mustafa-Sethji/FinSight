"""Generate a replayable month of fictional payments and load it into SQLite."""

import random
import sqlite3
from datetime import datetime, timedelta

MERCHANTS = (
    "Orbit Audio",
    "Luma Home",
    "Atlas Travel",
    "Paper Kite",
    "Pixel Works",
    "Juniper Books",
    "Northstar Gear",
    "Sora Studio",
    "Cloud Nine",
    "Metro Mart",
)


def simulate(count=6000, seed=42):
    rng = random.Random(seed)
    start = datetime(2025, 6, 1)
    for i in range(count):
        time = start + timedelta(seconds=i * 432)
        account = rng.randrange(1000)
        # Shared household devices create legitimate lookalikes. A smaller
        # pool of reused devices simulates a coordinated payment pattern.
        cluster = rng.random() < 0.055
        if cluster:
            device = 2000 + rng.randrange(22)
        elif rng.random() < 0.18:
            device = 1000 + account // 5
        else:
            device = account
        foreign = rng.random() < (0.42 if cluster else 0.12)
        amount = int(100 * min(80000, rng.lognormvariate(8.4 if cluster else 7.4, 1)))
        # The model never sees the scenario flag or the target during scoring.
        chance = 0.008 + 0.40 * cluster + 0.08 * foreign + 0.10 * (amount > 800000)
        label = int(rng.random() < chance)
        yield (
            f"PAY-{1001 + i}",
            time.isoformat(),
            f"AC-{account:04d}",
            f"DV-{device:04d}",
            rng.choice(MERCHANTS),
            amount,
            int(foreign),
            label,
        )


def connect():
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.row_factory = sqlite3.Row
    db.execute("""CREATE TABLE payments (
        id TEXT PRIMARY KEY, paid_at TEXT, account TEXT, device TEXT,
        merchant TEXT, paise INTEGER, cross_border INTEGER, label INTEGER
    )""")
    db.executemany("INSERT INTO payments VALUES (?,?,?,?,?,?,?,?)", simulate())
    db.execute("CREATE INDEX by_device ON payments(device, paid_at)")
    db.commit()
    return db


def history(db, payment):
    """Traverse account → device → earlier accounts without future events."""
    return [
        dict(row)
        for row in db.execute(
            """
        SELECT account, COUNT(*) AS payments, MAX(paid_at) AS last_seen
        FROM payments WHERE device = ? AND paid_at < ?
        GROUP BY account ORDER BY last_seen DESC
    """,
            (payment["device"], payment["paid_at"]),
        )
    ]


def fetch(db, payment_id):
    row = db.execute(
        """
        SELECT p.id, paid_at, account, device, merchant, paise, cross_border,
               score, others, is_new, flagged
        FROM payments p JOIN scores s ON p.id = s.id WHERE p.id = ?
    """,
        (payment_id,),
    ).fetchone()
    if row is None:
        raise KeyError(payment_id)
    return dict(row)
