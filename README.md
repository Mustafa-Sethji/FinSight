<div align="center">
  <img src="frontend/public/mark.svg" width="54" alt="">
  <h1>FinSight</h1>
  <p><strong>Explore how shared devices change payment risk scores.</strong></p>
  <p>React · Vite · Starlette · SQLite · scikit-learn · Ollama</p>
  <p>
    <a href="#quick-start">Quick start</a> ·
    <a href="#investigate-pay-5987">Try a case</a> ·
    <a href="#how-scoring-works">Scoring</a> ·
    <a href="#ask-finsight">Assistant</a> ·
    <a href="#api">API</a> ·
    <a href="#run-the-checks">Tests</a>
  </p>
</div>

FinSight is a local dashboard for investigating fictional INR payments. Search a review queue, trace a device back to earlier accounts and see how much each signal contributed to a score. A read-only assistant can explain the evidence using built-in rules or a local language model.

**Does device history help?** On the last 1,200 simulated payments, the model with device links caught **12 more positives** and raised **13 more false alarms**. You can explore that trade-off in Model lab or follow one false alarm below.

![FinSight review queue with the risk factors and device connections for PAY-6323](docs/dashboard.png)

## Quick start

Use Python 3.11–3.13 and Node.js 22.12 or newer. The dashboard works without API keys, a database server or an Ollama installation.

```bash
git clone https://github.com/Mustafa-Sethji/FinSight.git
cd FinSight
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
python -m finsight
```

Open **[http://127.0.0.1:8000](http://127.0.0.1:8000)**. The first screen shows 85 flagged payments. Select **All payments** to see the full test window. To restart later, activate the virtual environment and run `python -m finsight`. Stop the server with Ctrl+C.

On Windows, use `py -m venv .venv` and `.\.venv\Scripts\Activate.ps1` in PowerShell for the environment steps.

## Investigate PAY-5987

1. Press **/** in the review queue, search for **PAY-5987** and open the ₹14,323.38 payment at Luma Home.
2. Choose **View history** under Device connections. This was account `AC-0629`'s first payment on `DV-2004`. Sixteen other accounts had already used it.
3. Open **Ask FinSight** and ask **“What if there were no other accounts?”** Expand **Evidence** to check the calculation.

```mermaid
flowchart LR
    P["PAY-5987<br/>AC-0629"] --> D{{"Device<br/>DV-2004"}}
    D -->|Observed| A["16 other accounts"]
    D -.->|What if?| B["0 other accounts"]
    A --> S["86.88%"]
    B --> T["27.36%"]
    S --> R["Both reach the<br/>19% review cutoff"]
    T --> R
    classDef device fill:#103d42,stroke:#32d7b3,color:#effffd
    classDef score fill:#fff1d6,stroke:#db8a20,color:#593100
    class D device
    class S,T score
```

The score drops by **59.52 percentage points** when the other-account count is set to zero. The model weights, amount, cross-border status and first-use flag stay fixed. The payment still reaches review. Its [simulated label](docs/experiment.md#5-explain-one-false-positive) was negative, so this is a false positive.

Try **“What should I check next?”** to retrieve a passage from the fictional Guidebook. Use the left and right arrow keys outside the search field to compare nearby payments.

## How scoring works

At startup, Python generates a month of payments with seed 42. For every payment, SQLite looks up accounts that used the same device **before** that payment. It counts distinct other accounts and checks whether the current account has appeared before.

```mermaid
flowchart TD
    A["6,000 synthetic payments"] --> DB[("In-memory SQLite")]
    DB --> H["Look up earlier use of each device"]
    H --> F["First 3,600 payments · train"]
    F --> B["Baseline<br/>Amount, cross-border, first use"]
    F --> G["With links<br/>Baseline inputs + other accounts"]
    B --> V["Next 1,200 · choose each cutoff by F1"]
    G --> V
    V --> E["Final 1,200 · evaluate both models"]
    E --> L["Model lab<br/>Compare performance"]
    E --> Q["Review queue<br/>Use scores from the model with links"]
    classDef store fill:#103d42,stroke:#32d7b3,color:#effffd
    classDef screen fill:#d9fbf3,stroke:#0d8079,color:#123839
    class DB store
    class L,Q screen
```

Both classifiers use logistic regression. The **Risk factors** bars show signed contributions to the log-odds relative to the training averages. Positive values push the score up and negative values push it down. The assistant reads the score after the classifier computes it.

| Model | Cutoff | Average precision | Precision | Recall | F1 | Flagged |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline | 17% | 0.295 | 33.3% | 35.1% | 0.342 | 60 |
| With device links | 19% | 0.414 | 37.6% | 56.1% | 0.451 | 85 |

The test window contains 57 synthetic positives. The two models identified 20 and 32 respectively. In **Model lab**, move the cutoff slider to preview how many payments would enter review. The saved queue stays unchanged.

The simulator deliberately makes certain patterns of device reuse predictive. These numbers describe this dataset only. See the [experiment notes](docs/experiment.md) for the SQL, feature transformations, threshold search and error counts.

## Ask FinSight

Opening the drawer starts an investigation of the selected payment. Python can supply four kinds of evidence.

| Tool | Evidence |
| --- | --- |
| `payment` | Amount, merchant, UTC time, route, account and device |
| `risk` | Score, review cutoff, flag and factors that raised the score |
| `links` | Earlier device use and the score with zero other accounts |
| `guide` | A passage retrieved with TF-IDF from [five fictional policies](finsight/guide.json) |

```mermaid
flowchart TD
    Q["Question about the selected payment"] --> B{"Blocked?"}
    B -->|Yes| X["Decline"]
    B -->|No| M{"Ollama enabled?"}
    M -->|No| R["Match keywords to tools"]
    M -->|Yes| P{"First question<br/>with a match?"}
    P -->|Yes| T["Qwen requests allowed tools"]
    P -->|No| F["Supply all four sources<br/>and up to two prior turns"]
    T --> C{"Checks pass?"}
    F --> C
    C -->|Yes| A["Show answer and evidence"]
    C -->|Failure or unavailable| R
    R -->|Match| A
    R -->|No match| X
    classDef success fill:#d9fbf3,stroke:#0d8079,color:#123839
    classDef stop fill:#ffe6da,stroke:#d96b43,color:#68290b
    class A success
    class X stop
```

Follow-ups and unfamiliar questions use fresh evidence from all four tools when Ollama is enabled. The assistant screens for action requests and references to other payment IDs. It checks generated replies against source names, numbers and common threshold comparisons.

The chat displays the engine, elapsed time and any reported tokens. **Rules fallback** means Ollama was unavailable or its response failed a check. Checks can miss incorrect interpretations, so compare the reply with **Evidence**. The assistant cannot change a payment or move money.

<details>
<summary>See a conversation about PAY-6323</summary>

![Ask FinSight explaining the score and answering a follow-up about the merchant and amount](docs/assistant.png)

Closing the drawer keeps the conversation for that payment. Switching payments, resetting chat or refreshing clears it. Stopping a request ends the wait in the browser, although the local model may continue processing.

</details>

### Local settings

To change defaults, copy [`.env.example`](.env.example) to `.env` in the repository root and restart the servers. Git ignores `.env`. Both settings below are visible to the browser.

| Setting | Default | Use |
| --- | --- | --- |
| `FINSIGHT_PORT` | `8000` | Port for Uvicorn and the Vite API proxy |
| `FINSIGHT_MODEL` | `qwen3:8b` | Ollama model name. Set `FINSIGHT_MODEL=` for rules-only chat. Scoring stays active. |

For local Qwen, install [Ollama](https://ollama.com/), start `ollama serve` if needed and run `ollama pull qwen3:8b` once in a second terminal. The first answer can take longer while the model loads.

## API

Uvicorn serves the Starlette app on `http://127.0.0.1:8000`. These are the three application endpoints. They return JSON on success and require no credentials. Use synthetic data and keep the server local.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/overview` | Load the queue, model reports, guide and configured model name |
| GET | `/api/payments/{payment_id}` | Inspect one test payment, its drivers, device history and score without links |
| POST | `/api/payments/{payment_id}/ask` | Send a question and optional history. Get an answer, evidence and timing |

```bash
curl -sS http://127.0.0.1:8000/api/payments/PAY-5987/ask \
  -H 'Content-Type: application/json' \
  -d '{"question":"What if there were no other accounts?"}'
```

```mermaid
sequenceDiagram
    actor User
    participant UI as React
    participant API as Starlette
    participant Data as Review + SQLite
    participant LLM as Local Ollama
    User->>UI: Open dashboard
    UI->>API: GET /api/overview
    API->>Data: Read ranked payments
    API-->>UI: Queue, report, guide, model
    User->>UI: Select PAY-5987
    UI->>API: GET /api/payments/PAY-5987
    API->>Data: Read history and rescore with zero links
    API-->>UI: Payment, drivers and comparison
    User->>UI: Ask about the score
    UI->>API: POST /api/payments/PAY-5987/ask
    API->>Data: Load selected case for evidence
    opt Model enabled and question allowed
        API->>LLM: POST /api/chat
        LLM-->>API: Tool requests or draft answer
    end
    API-->>UI: Answer, sources, mode and timing
```

The browser loads the compiled dashboard at `GET /`. Only Python calls the optional Ollama service at `http://127.0.0.1:11434/api/chat`. See the **[API reference](docs/api.md)** for request examples, field definitions, limits, errors and fallback behavior.

## Run the checks

```bash
python -m unittest discover -s tests -v
python evaluate.py
```

The [GitHub Actions workflow](.github/workflows/tests.yml) builds the frontend and runs these checks on Python 3.11 and 3.13. The [20-question benchmark](evaluate.py) checks evidence selection and refusals. To include local Qwen, run `python evaluate.py --model qwen3:8b`. See the [earlier agent evaluation](docs/agent-evaluation.md) for timings and examples of missed context.

## Work on the project

Keep the Python server running and use `npm --prefix frontend run dev` in a second terminal. Open the URL Vite prints. Vite reloads React changes and forwards `/api` requests to Python. Rebuild with `npm --prefix frontend run build` to update the files served by Starlette.

| Area | Entry points |
| --- | --- |
| Simulation, history and scoring | [data.py](finsight/data.py) · [model.py](finsight/model.py) |
| Assistant and retrieval | [agent.py](finsight/agent.py) · [guide.json](finsight/guide.json) |
| Server and configuration | [web.py](finsight/web.py) · [settings.py](finsight/settings.py) · [__main__.py](finsight/__main__.py) |
| Dashboard | [Review.jsx](frontend/src/Review.jsx) · [Payment.jsx](frontend/src/Payment.jsx) · [Agent.jsx](frontend/src/Agent.jsx) · [Resources.jsx](frontend/src/Resources.jsx) |
| Regression tests | [test_finsight.py](tests/test_finsight.py) |

FinSight is an educational project with fictional policies and no connection to a payment provider. The [codestorywithMIK local agent tutorial](https://github.com/MAZHARMIK/python-ai-agent-ollama) inspired the use of Ollama and tools. FinSight has its own implementation, dataset, interface and experiments.
# FinSight
