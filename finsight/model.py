"""Train two small classifiers. Keep evaluation labels out of the agent."""

from math import log

from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, precision_recall_fscore_support

from .data import connect, fetch, history

FEATURES = (
    "Payment size",
    "Cross-border",
    "New device for account",
    "Other accounts on device",
)


def features(p):
    return [
        log(1 + p["paise"] / 100),
        p["cross_border"],
        p["is_new"],
        log(1 + p["others"]),
    ]


def measure(labels, scores, threshold):
    decisions = [v >= threshold for v in scores]
    precision, recall, f1, _ = precision_recall_fscore_support(
        labels, decisions, average="binary", zero_division=0
    )
    return {
        "precision": float(precision),
        "recall": float(recall),
        "f1": float(f1),
        "flagged": int(sum(decisions)),
    }


def fit(x, y, train, test):
    classifier = LogisticRegression(max_iter=500).fit(x[:train], y[:train])
    scores = classifier.predict_proba(x)[:, 1].tolist()
    # Pick a threshold on validation data only. Reserve the last 20% for reporting.
    threshold = max(
        (i / 100 for i in range(1, 100)),
        key=lambda t: measure(y[train:test], scores[train:test], t)["f1"],
    )
    report = measure(y[test:], scores[test:], threshold)
    report.update(
        threshold=threshold,
        average_precision=float(average_precision_score(y[test:], scores[test:])),
    )
    return classifier, scores, report


class Review:
    def __init__(self):
        self.db = connect()
        rows = [
            dict(p) for p in self.db.execute("SELECT * FROM payments ORDER BY paid_at")
        ]
        for p in rows:
            previous = {r["account"] for r in history(self.db, p)}
            p["others"] = len(previous - {p["account"]})
            p["is_new"] = int(p["account"] not in previous)

        x, y = [features(p) for p in rows], [p["label"] for p in rows]
        train, test = int(len(x) * 0.6), int(len(x) * 0.8)
        _, _, base = fit([v[:3] for v in x], y, train, test)
        self.model, scores, graph = fit(x, y, train, test)
        self.means = [sum(col) / train for col in zip(*x[:train])]
        self.report = dict(
            train=train,
            validation=test - train,
            test=len(y) - test,
            positives=sum(y[test:]),
            baseline=base,
            graph=graph,
        )
        # Only expose the unseen time window in the review queue.
        self.db.execute("""CREATE TABLE scores (
            id TEXT PRIMARY KEY, score REAL, others INTEGER, is_new INTEGER, flagged INTEGER
        )""")
        self.db.executemany(
            "INSERT INTO scores VALUES (?,?,?,?,?)",
            (
                (p["id"], s, p["others"], p["is_new"], int(s >= graph["threshold"]))
                for p, s in zip(rows[test:], scores[test:])
            ),
        )
        self.db.commit()
        self.db.execute("PRAGMA query_only=ON")

    def queue(self):
        return [
            dict(r)
            for r in self.db.execute("""
            SELECT p.id, merchant, paise, paid_at, score, flagged
            FROM scores s JOIN payments p ON p.id = s.id ORDER BY score DESC, p.id
        """)
        ]

    def detail(self, payment_id):
        p = fetch(self.db, payment_id)
        p["history"] = history(self.db, p)
        # Change a single input while keeping the fitted model fixed.
        without_links = features({**p, "others": 0})
        p["without_links"] = float(self.model.predict_proba([without_links])[0, 1])
        # Signed log-odds contributions relative to the training-set mean.
        p["drivers"] = sorted(
            [
                dict(name=name, weight=round(float((value - mean) * coef), 3))
                for name, value, mean, coef in zip(
                    FEATURES, features(p), self.means, self.model.coef_[0]
                )
            ],
            key=lambda item: abs(item["weight"]),
            reverse=True,
        )
        return p
