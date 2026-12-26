# Can the agent show its evidence?

The smallest useful test I could think of was to ask for the same kind of information in different ways, then check which evidence the agent actually used.

The [benchmark](../evaluate.py) uses one payment, PAY-6323. It has 16 supported questions and four requests the assistant should decline. The expected answer for each supported case specifies a set of tools and a fragment that must appear in the evidence. These are development checks on familiar questions. They do not measure general language understanding.

## Earlier benchmark on one laptop

| Check | Local rules | Qwen3 8B with fallback |
| --- | ---: | ---: |
| Supported questions answered by the selected engine | 16/16 | 15/16 |
| Rules fallback | 0 | 1 |
| Expected refusals | 4/4 | 4/4 |
| Median time per question | 0.09 ms | 4.31 s |
| 95th percentile time | 0.33 ms | 5.67 s |
| Model tokens across all cases | 0 | 7,659 |

The rules run matched all 20 expected tool and refusal checks. The Qwen run used the same prompts with tool calls logged for inspection. The [per-question timings](qwen-run.csv) include all 20 cases, including the fast refusals. The first full investigation took 15.93 seconds. Hardware, model version and warm-up can change these times. Token counts help compare local compute usage. They are not a price estimate.

## What went wrong

**Malformed arguments.** When asked to summarize the payment, Qwen supplied unexpected arguments to the guide tool. The agent rejected that call and returned the evidence using the local rules. The UI labels this response as a fallback. A test also covers a model echoing a different payment ID.

**Citations have limits.** The cross-border response cited the right guide and mentioned travel, but it omitted the reminder to compare the route with the account's usual activity. The response also repeated an irrelevant instruction about the selected ID. Source and numeric checks cannot detect every omission or misleading interpretation.

**Limited vocabulary.** In this earlier benchmark both modes started with the same keyword router. That version could reject useful paraphrases. The current chat sends unfamiliar wording and follow-ups to Qwen with fresh evidence. The timings above predate that change. A future test set should include unseen phrasing, multiple payments, and questions with no matching policy.

## Reproduce

Run `python evaluate.py` for the rules baseline. With Ollama running and the model installed, run `python evaluate.py --model qwen3:8b`. Read the fallback count along with the evidence matches. To inspect generated text and its sources, ask the same questions in the dashboard with Ollama enabled.
