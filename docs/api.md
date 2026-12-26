# FinSight API

[Back to the dashboard walkthrough](../README.md#api) · [Starlette routes](../finsight/web.py) · [Scoring code](../finsight/model.py) · [Assistant code](../finsight/agent.py)

The default base URL is `http://127.0.0.1:8000`. The application uses a local in-memory database and has no authentication. Keep it on loopback. The three JSON endpoints are read-only. The assistant POST runs an investigation without storing a chat session or changing the payment.

Start the app using the [quick start](../README.md#quick-start). The examples use a POSIX shell and the default port. For predictable replies, set `FINSIGHT_MODEL=` in the root `.env` before starting Python.

## GET /api/overview

Fetch the data for Review queue, Model lab and Guidebook in one request. No parameters are required. The example prints just the first queue entry and the model comparison.

```bash
curl -sS http://127.0.0.1:8000/api/overview | \
  python -c 'import json, sys; data = json.load(sys.stdin); print(data["queue"][0], data["report"])'
```

| Response field | Contents |
| --- | --- |
| `queue` | All 1,200 test payments sorted by descending score, then by ID. Each item contains `id`, `merchant`, `paise`, `paid_at`, `score` and `flagged`. |
| `report` | Counts for `train`, `validation`, `test` and `positives` plus results for `baseline` and `graph`. Each model reports `threshold`, `average_precision`, `precision`, `recall`, `f1` and `flagged` (a count). |
| `guide` | Five entries with `id`, `title`, `keywords` and `text`. |
| `model` | Configured Ollama model name or an empty string for rules only. A name does not guarantee the service is running. |

The first queue item in the seeded dataset is shown below. The dashboard filters and sorts the full list in the browser.

```json
{
  "id": "PAY-6323",
  "merchant": "Sora Studio",
  "paise": 3913640,
  "paid_at": "2025-06-27T14:38:24",
  "score": 0.8998801447155247,
  "flagged": 1
}
```

## GET /api/payments/{payment_id}

Use an ID from `queue`. The current dataset exposes `PAY-5801` through `PAY-7000`. Training and validation payments cannot be requested directly.

```bash
curl -sS http://127.0.0.1:8000/api/payments/PAY-5987 | python -m json.tool
```

The response includes every queue field plus the case details. Individual outcome labels are omitted.

| Field | Meaning |
| --- | --- |
| `id`, `merchant`, `account`, `device` | Synthetic payment ID, merchant name, account ID and device ID |
| `paise`, `paid_at` | Integer amount in paise (100 per rupee) and ISO 8601 time treated as UTC, with no suffix |
| `cross_border`, `is_new`, `flagged` | Integer flags, each 0 or 1. First use is relative to this account. A flag means the score meets or exceeds the review cutoff. |
| `score`, `without_links` | Values between 0 and 1. The second score changes only the count of other accounts to zero. |
| `others` | Number of distinct earlier accounts on this device excluding the current account |
| `history` | Earlier activity grouped by account, most recent first. Each row has `account`, `payments` and `last_seen`. The current account can appear here. |
| `drivers` | Feature objects with `name` and signed log-odds `weight`, ordered by absolute weight |

For `PAY-5987`, expect `others` to be 16, `score` to round to 86.88% and `without_links` to round to 27.36%.

## POST /api/payments/{payment_id}/ask

Send a JSON object with `Content-Type: application/json`. Use the same payment ID for the whole conversation.

```bash
curl -sS http://127.0.0.1:8000/api/payments/PAY-5987/ask \
  -H 'Content-Type: application/json' \
  -d '{"question":"What if there were no other accounts?"}'
```

| Input | Rules |
| --- | --- |
| `question` | Required string, 1–300 characters after trimming whitespace |
| `history` | Optional array of up to two previous exchanges, oldest first. Each object contains exactly two strings, `question` (1–300 characters) and `answer` (1–900 characters). |

The body limit is 4,096 bytes without history or with an empty history array. With nonempty history the limit is 12,288 bytes. The client supplies history on each request. Ollama uses it to resolve references. The rules engine matches only the current question.

A follow-up request can include a previous exchange.

```json
{
  "question": "What should I check next?",
  "history": [
    {
      "question": "How much was paid?",
      "answer": "The payment was ₹14,323.38 at Luma Home."
    }
  ]
}
```

The first curl command returns a response like this in rules-only mode. Timing varies.

```json
{
  "mode": "local rules",
  "sources": {
    "links": "DV-2004 was new to this account. It had been used by 16 other accounts before this payment. Setting only that count to zero gives a score of 27.36%, at or above the 19% review threshold. The original score was 86.88%."
  },
  "answer": "DV-2004 was new to this account. It had been used by 16 other accounts before this payment. Setting only that count to zero gives a score of 27.36%, at or above the 19% review threshold. The original score was 86.88%.",
  "tokens": 0,
  "calls": 0,
  "ms": 0.42
}
```

- `mode` is `local rules`, `Ollama`, `rules fallback` or `declined`. Fallback includes a `reason` of `unavailable` or `validation`.
- `answer` holds display text. `sources` maps evidence names (`payment`, `risk`, `links`, `guide`) to supporting text. A decline has no sources.
- `calls` counts attempted model requests. `tokens` sums reported prompt and generated tokens. `ms` measures the investigation in milliseconds.

## Status codes

Successful API calls return JSON. Starlette sends plain text for the errors listed below. Check the status before decoding JSON.

| HTTP | When it occurs |
| --- | --- |
| 200 | Successful response, including a declined request or rules fallback |
| 400 | Malformed JSON, missing or invalid question, or invalid history |
| 404 | Unknown payment ID or ID outside the test window. With the dashboard built, a GET on the POST-only ask path also returns 404 through the static file handler. |
| 405 | Unsupported method, such as POST on the overview endpoint |
| 413 | Request body exceeds the applicable byte limit |
| 415 | The ask endpoint received a missing or unsupported content type |

For example, asking to approve a payment returns HTTP 200 with `mode` set to `declined`. Requesting `GET /api/payments/PAY-1001` returns HTTP 404 with `Unknown payment`.

## Dashboard and optional Ollama service

- **GET /** serves the React build and its static assets from `frontend/dist`. If the build is missing at Python startup, the root returns a JSON setup message. Build and restart the server to serve the UI. The JSON API works in either case.
- **POST http://127.0.0.1:11434/api/chat** belongs to Ollama. Python sends the configured model and messages with streaming disabled and a 45-second timeout per call. Recognized first questions can involve multiple calls using the allowed tools. Follow-ups and unfamiliar questions use a single structured response with fresh evidence. FinSight checks citations, numbers and some threshold comparisons before showing generated text. No external payment service is involved.
