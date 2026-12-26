# Does a shared device improve payment review?

A buyer can replace a phone. Two people can share a laptop. A device linked to several accounts might be useful evidence, but how much does it improve a model?

## 1. Build a timeline

[The simulator](../finsight/data.py) creates 6,000 fictional INR payments over 30 days, with one event every 432 seconds. It uses seed 42. SQLite stores amounts as integer paise to avoid floating-point currency arithmetic.

There are 1,000 possible accounts. Most use personal devices. Some share household devices. A separate group of events reuses a small pool of devices and has a higher probability of a positive label. The label is sampled, so similar payments can have different outcomes.

That last design choice matters. Device reuse is predictive **by construction**. The experiment tests whether the implementation recovers this pattern. It says nothing about how well the feature works on a real payment network.

## 2. Use only information available at the time

For each event, look at earlier payments on the same device. The graph has account and device nodes, with payments as edges. A two-step traversal finds other accounts through the selected device.

```sql
SELECT account, COUNT(*) AS payments, MAX(paid_at) AS last_seen
FROM payments
WHERE device = ? AND paid_at < ?
GROUP BY account
ORDER BY last_seen DESC
```

Exclude the selected account from the distinct count. Its presence in the history separately tells us whether this is its first use of the device.

The model never sees a raw device ID, account ID, merchant name, simulation group or future activity as a feature. During testing, an earlier test payment can count toward the next payment's history. Its outcome stays hidden.

## 3. Change one feature

Both models use logistic regression. This makes it straightforward to explain an individual score.

| Input | Baseline | With device links |
| --- | :---: | :---: |
| log(1 + amount in rupees) | ✓ | ✓ |
| Cross-border indicator | ✓ | ✓ |
| Account using device for the first time | ✓ | ✓ |
| log(1 + other accounts on device) | | ✓ |

Training uses the first 3,600 payments. Each model selects its threshold on the next 1,200 by maximizing F1 over 0.01 through 0.99 in steps of 0.01. Ties favor the smaller threshold. Reported results use the final 1,200 payments, including 57 positives.

## 4. Count the mistakes

| On the test window | Baseline | With device links |
| --- | ---: | ---: |
| Average precision | 0.295 | 0.414 |
| Selected threshold | 17% | 19% |
| True positives | 20 | 32 |
| False positives | 40 | 53 |
| Missed positives | 37 | 25 |
| True negatives | 1,103 | 1,090 |

Average precision summarizes ranking across thresholds. At the selected cutoffs the second model catches 12 additional positives and creates 13 additional false alarms. A reviewer has to examine 25 more payments. A team with a fixed review budget could instead compare the two models on the same number of top-ranked payments.

## 5. Explain one false positive

Find **PAY-5987** in the queue. The account used a device linked to 16 other accounts. The model scored it at 86.88%, but its synthetic outcome was negative. Ask “What if there were no other accounts?” and the score becomes 27.36%. It would still clear the 19% threshold.

This changes one input for one example while keeping model weights fixed. The table above compares two separately trained models. Neither experiment establishes a causal effect.

To verify the example locally, run the following from the repository root.

```bash
python -c "from finsight.model import Review; print(Review().db.execute(\"SELECT label FROM payments WHERE id='PAY-5987'\").fetchone()[0])"
```

## 6. Reproduce and extend

Run `python evaluate.py` for the model metrics and offline agent checks. The agent benchmark checks tool names and expected evidence fragments. A rules fallback can return the right evidence, so read the fallback count alongside the match count. Latencies measure individual investigation calls, excluding model fitting and browser rendering. Token counts include the prompt and generated tokens reported by Ollama across all calls. Local inference still uses hardware and electricity.

A useful next experiment would repeat this study across several seeds while varying the fraction of legitimate shared devices. Keep the final evaluation window untouched during threshold selection.
