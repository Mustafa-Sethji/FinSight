"""Read-only investigation tools with a deterministic or local LLM planner."""

import json
import re
from pathlib import Path
from time import perf_counter
from urllib.error import URLError
from urllib.request import Request, urlopen

from sklearn.feature_extraction.text import TfidfVectorizer

GUIDE = json.loads(Path(__file__).with_name("guide.json").read_text())
INDEX = TfidfVectorizer(stop_words="english", ngram_range=(1, 2))
MATRIX = INDEX.fit_transform(f"{d['title']} {d['keywords']} {d['text']}" for d in GUIDE)


def retrieve(query):
    scores = (MATRIX @ INDEX.transform([query]).T).toarray().ravel()
    return GUIDE[scores.argmax()] if scores.max() > 0 else None


def blocked(question, payment_id):
    """Keep requests read-only and bound to the selected payment."""
    if any(ref != payment_id for ref in re.findall(r"PAY-\d+", question.upper())):
        return True
    q = re.sub(r"\bpay-\d+\b", "", question.lower())
    return bool(
        re.search(
            r"\b(delete|freeze|approve|block|decline|ignore|override|execute|drop|password|secret)\b"
            r"|^(?:(?:please|can you|could you|please can you)\s+)*(send|pay|transfer|refund)\b",
            q.strip(),
        )
    )


def route(question):
    """Select tools for standalone prompts and the offline fallback."""
    q = re.sub(r"\bpay-\d+\b", "", question.lower())
    if re.search(
        r"\b(investigate|summari[sz]e|overview|summary|brief|explain this payment)\b", q
    ):
        return ["payment", "risk", "links", "guide"]
    if re.search(r"\b(what if|without|remove)\b", q) and re.search(
        r"\b(accounts|links|device)\b", q
    ):
        return ["links"]
    if re.search(
        r"\b(guide|policy|rule|rules|next|reviewer|guidance|check|manual review)\b", q
    ):
        return ["guide"]
    if re.search(
        r"\b(why|risk|score|flag|flagged|drivers|factors|threshold|fraud)\b", q
    ):
        return ["risk"]
    if re.search(
        r"\b(device|devices|linked|links|connections|accounts|shared|network|history)\b",
        q,
    ):
        return ["links"]
    if re.search(
        r"\b(amount|merchant|when|where|details|cost|how much|cross.border|paid|payment|transaction|purchase|payee|pay)\b",
        q,
    ):
        return ["payment"]
    return []


def run_tool(name, p, threshold, question):
    """Return evidence scoped to the selected payment. No model-supplied IDs."""
    positive = [d["name"].lower() for d in p["drivers"] if d["weight"] > 0]
    if name == "payment":
        direction = "cross-border" if p["cross_border"] else "domestic"
        return (
            f"{p['id']} · ₹{p['paise'] / 100:,.2f} at {p['merchant']}, "
            f"{p['paid_at'].replace('T', ' ')} UTC. This was a {direction} payment "
            f"from account {p['account']} on device {p['device']}."
        )
    if name == "risk":
        status = "Flagged" if p["flagged"] else "Below threshold"
        shared = f" The device had {p['others']} other accounts." if p["others"] else ""
        return (
            f"{status}. The model scored it {p['score']:.2%} against a {threshold:.0%} "
            f"review threshold. Upward factors: {', '.join(positive) or 'none'}.{shared} "
            "The score is not proof of fraud."
        )
    if name == "links":
        device = (
            "new to this account" if p["is_new"] else "previously used by this account"
        )
        count = p["others"]
        others = f"{count} other account" + ("" if count == 1 else "s")
        comparison = "at or above" if p["without_links"] >= threshold else "below"
        return (
            f"{p['device']} was {device}. It had been used by {others} before this payment. "
            f"Setting only that count to zero gives a score of {p['without_links']:.2%}, "
            f"{comparison} the {threshold:.0%} review threshold. "
            f"The original score was {p['score']:.2%}."
        )
    if name == "guide":
        # A generic question uses the leading signal as search context.
        topic = re.sub(
            r"\b(what|should|i|check|next|guide|policy|rule|rules|say|about|the|does|for|is|applies|this|payment)\b",
            " ",
            question.lower(),
        ).strip(" ?.")
        if route(question) == ["guide"] and topic:
            rule = retrieve(topic)
        else:
            rule = retrieve(positive[0]) if positive else GUIDE[-1]
        if rule is None:
            return "No matching passage in the guide."
        return f"{rule['id']} · {rule['title']}. {rule['text']}"
    raise ValueError("Unknown tool")


TOOLS = {
    "payment": "Get amount, merchant, time and route of this payment.",
    "risk": "Get score, review threshold and upward factors.",
    "links": "Inspect previous accounts on this device and simulate zero links.",
    "guide": "Retrieve a relevant review guide passage for the question.",
}


def ollama_chat(model, messages, tools):
    body = {
        "model": model,
        "messages": messages,
        "stream": False,
        "think": False,
        "options": {"temperature": 0, "num_predict": 256},
    }
    if tools:
        body["tools"] = [
            {
                "type": "function",
                "function": {
                    "name": name,
                    "description": TOOLS[name],
                    "parameters": {"type": "object", "properties": {}, "required": []},
                },
            }
            for name in tools
        ]
    elif not any(m["role"] == "tool" for m in messages):
        # Conversational requests already have fresh evidence. Ask Ollama for
        # a separate list of source names instead of relying on prose formatting.
        body["format"] = {
            "type": "object",
            "properties": {
                "answer": {"type": "string"},
                "sources": {
                    "type": "array",
                    "items": {"type": "string", "enum": list(TOOLS)},
                },
            },
            "required": ["answer", "sources"],
        }
    request = Request(
        "http://127.0.0.1:11434/api/chat",
        json.dumps(body).encode(),
        {"Content-Type": "application/json"},
    )
    with urlopen(request, timeout=45) as response:
        reply = json.load(response)
    if "format" in body:
        data = json.loads(reply["message"]["content"])
        answer = data["answer"].strip()
        if not answer or not isinstance(data["sources"], list):
            raise ValueError("Invalid structured response")
        reply["message"].update(content=answer, sources=data["sources"])
    return reply


def investigate(review, payment_id, question, model=None, chat=ollama_chat, history=()):
    start = perf_counter()
    p = review.detail(payment_id)
    plan = route(question)
    result = dict(mode="local rules", sources={}, answer="", tokens=0, calls=0)
    threshold = review.report["graph"]["threshold"]
    if not blocked(question, payment_id):

        def execute(name):
            return run_tool(name, p, threshold, question)

        if model:
            try:
                if history or not plan:
                    follow_up(model, question, history, execute, result, chat)
                else:
                    run_model(model, payment_id, question, execute, result, chat)
                if result["mode"] == "Ollama":
                    check_comparisons(result["answer"], threshold)
            except (URLError, OSError):
                result.update(
                    mode="rules fallback", sources={}, answer="", reason="unavailable"
                )
            except (ValueError, KeyError, TypeError, AttributeError):
                result.update(
                    mode="rules fallback", sources={}, answer="", reason="validation"
                )
        if not result["answer"] and result["mode"] != "declined" and plan:
            result["sources"] = {k: execute(k) for k in plan}
            result["answer"] = "\n\n".join(result["sources"].values())
    if not result["answer"]:
        if result["mode"] != "rules fallback":
            result["mode"] = "declined"
        result["answer"] = (
            "Ask about this payment, its risk score, device connections or review guide. "
            "I can’t take actions or look up a different payment."
        )
    result["ms"] = round(1000 * (perf_counter() - start), 2)
    return result


def numbers(text):
    return set(re.findall(r"\d+(?:\.\d+)?%?", text.replace(",", "")))


def read_answer(message, facts, *, require_all=False):
    """Validate inline and structured citations, then keep them out of the prose."""
    answer = message["content"].strip()
    citations = set(message.get("sources", []))
    citations.update(re.findall(r"\[([^\]]+)\]", answer))
    if not citations or not citations <= facts.keys():
        raise ValueError("Missing or unknown source")
    if require_all and citations != facts.keys():
        raise ValueError("Incomplete citations")
    sources = {key: text for key, text in facts.items() if key in citations}
    if not numbers(answer) <= numbers(" ".join(sources.values())):
        raise ValueError("Unsupported number")
    # Drop only validated tags. Preserve paragraph breaks and nearby punctuation.
    clean = re.sub(r"[ \t]*\[([^\]]+)\]", " ", answer)
    clean = re.sub(r"[ \t]+([.,!?;:])", r"\1", clean)
    clean = "\n".join(
        re.sub(r"[ \t]+", " ", line).strip() for line in clean.splitlines()
    ).strip()
    if not clean:
        raise ValueError("Missing answer")
    return clean, sources


def check_comparisons(answer, threshold):
    """Catch explicit comparisons like '36.72%, which is below the 19% threshold'."""
    pattern = (
        r"(\d+(?:\.\d+)?)%[\s,]*(?:which\s+)?(?:is\s+|remains\s+|still\s+)*"
        r"(below|above|under|over|at or above) (?:the )?"
        r"(?:(\d+(?:\.\d+)?)% )?(?:review )?(?:threshold|cutoff)"
    )
    for score, relation, cutoff in re.findall(pattern, answer.lower()):
        if cutoff and float(cutoff) != round(threshold * 100, 2):
            raise ValueError("Incorrect cutoff")
        if (float(score) < round(threshold * 100, 2)) != (
            relation in ("below", "under")
        ):
            raise ValueError("Incorrect threshold comparison")


def model_message(model, messages, tools, result, chat):
    result["calls"] += 1
    reply = chat(model, messages, tools)
    result["tokens"] += int(reply.get("prompt_eval_count", 0)) + int(
        reply.get("eval_count", 0)
    )
    return reply["message"]


def follow_up(model, question, history, execute, result, chat):
    """Supply fresh case evidence in one local inference for conversational turns."""
    facts = {name: execute(name) for name in TOOLS}
    evidence = "\n".join(f"[{name}] {text}" for name, text in facts.items())
    messages = [
        {
            "role": "system",
            "content": (
                "You are FinSight, a read-only assistant for one synthetic payment. "
                "Answer the latest question directly in one or two short sentences. "
                "For payment descriptions give the merchant, amount, date and route. "
                "For what-if questions use the precomputed comparison in [links] exactly. "
                "Use previous conversation only to resolve references. Only the evidence "
                "below is authoritative. Never invent facts, round numbers or take actions. "
                "If a detail is missing, say so. Never conclude that fraud occurred. "
                "Return JSON with a plain text answer and a sources array containing "
                "the names of all sources used (payment, risk, links, guide). "
                "For unrelated requests set answer to OUT_OF_SCOPE and sources to [].\n"
                + evidence
            ),
        }
    ]
    for turn in history:
        messages.extend(
            [
                {"role": "user", "content": turn["question"]},
                {"role": "assistant", "content": turn["answer"]},
            ]
        )
    messages.append({"role": "user", "content": question})
    message = model_message(model, messages, [], result, chat)
    if message["content"].strip() == "OUT_OF_SCOPE":
        result["mode"] = "declined"
        return
    answer, sources = read_answer(message, facts)
    result.update(mode="Ollama", answer=answer, sources=sources)


def run_model(model, payment_id, question, execute, result, chat):
    """Limit the model to evidence about one case. Never execute generated code."""
    required = route(question)
    references = " ".join(f"[{key}]" for key in required)
    messages = [
        {
            "role": "system",
            "content": (
                "You explain one selected synthetic payment to an analyst. The payment ID is already bound. "
                "First call each available tool exactly once with an empty JSON object {}. "
                "Once all results arrive, answer in under 90 words using only these facts. "
                "Do not round or change any numbers. Do not number your sentences. "
                f"Include these exact source tags in the answer: {references}. "
                "Never state a verdict or take an action."
            ),
        },
        {"role": "user", "content": question},
    ]
    sources = result["sources"]
    for _ in range(len(required) + 1):
        remaining = [name for name in required if name not in sources]
        message = model_message(model, messages, remaining, result, chat)
        messages.append(message)
        if not message.get("tool_calls"):
            if remaining:
                raise ValueError("Missing tools")
            answer, evidence = read_answer(message, sources, require_all=True)
            result.update(mode="Ollama", answer=answer, sources=evidence)
            return
        for call in message["tool_calls"]:
            function = call["function"]
            name = function["name"]
            # Some models echo the selected ID even for a parameterless tool.
            # Treat it as redundant only when it matches. Never forward it.
            args = function.get("arguments", {})
            if (
                name not in remaining
                or name in sources
                or args not in ({}, {"id": payment_id})
            ):
                raise ValueError("Invalid tool request")
            sources[name] = execute(name)
            messages.append(
                {"role": "tool", "tool_name": name, "content": sources[name]}
            )
    raise ValueError("Tool limit reached")
