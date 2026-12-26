import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Files,
  Gauge,
  Network,
  ReceiptText,
  RotateCcw,
  Sparkles,
  Square,
} from "lucide-react";
import { api, Dialog, Merchant } from "./ui";

const prompts = [
  "Why this score?",
  "Device links",
  "What should I check next?",
];

const evidenceTypes = {
  payment: ["Payment details", ReceiptText],
  risk: ["Risk assessment", Gauge],
  links: ["Device history", Network],
  guide: ["Review policy", BookOpen],
};

function Evidence({ sources }) {
  return (
    <details className="evidence">
      <summary>
        <Files />
        Evidence <span>{sources.length}</span>
        <ChevronDown />
      </summary>
      {sources.map(([key, text]) => {
        const [title, Icon] = evidenceTypes[key] || [key, Files];
        return (
          <div key={key}>
            <h4>
              <Icon />
              {title}
            </h4>
            <p>{text}</p>
          </div>
        );
      })}
    </details>
  );
}

function Answer({ result, model, retry }) {
  const [copy, setCopy] = useState("");
  useEffect(() => {
    if (!copy) return;
    const timer = setTimeout(() => setCopy(""), 2000);
    return () => clearTimeout(timer);
  }, [copy]);
  async function copyText() {
    try {
      await navigator.clipboard.writeText(result.answer);
      setCopy("Copied");
    } catch {
      setCopy("Select text to copy");
    }
  }
  if (!result)
    return (
      <p className="thinking" role="status">
        <span aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        {model ? "Asking " + model + " locally…" : "Checking evidence…"}
      </p>
    );
  if (result.error)
    return (
      <div role="status">
        <p>{result.error}</p>
        {retry && (
          <button className="link" onClick={retry}>
            <RotateCcw />
            Try again
          </button>
        )}
      </div>
    );
  const sources = Object.entries(result.sources);
  return (
    <>
      <p className="answer">{result.answer}</p>
      {sources.length > 0 && <Evidence sources={sources} />}
      {result.mode === "rules fallback" && (
        <p>
          {result.reason === "unavailable"
            ? "Couldn’t reach the local model. Check that Ollama is running and the model is installed."
            : "The model’s reply didn’t pass the evidence checks."}{" "}
          Showing the built-in response.
        </p>
      )}
      <div className="answer-tools">
        <small>
          {result.mode === "Ollama" ? "Ollama" : result.mode} ·{" "}
          {result.ms >= 1000
            ? (result.ms / 1000).toFixed(1) + " s"
            : result.ms + " ms"}
          {result.tokens > 0 && " · " + result.tokens + " tokens"}
        </small>
        <button
          className="copy-answer"
          aria-label="Copy answer"
          title="Copy answer"
          onClick={copyText}
        >
          <span role="status">{copy}</span>
          {copy === "Copied" ? <Check /> : <Copy />}
        </button>
      </div>
    </>
  );
}

export default function Agent({ payment, model, close, open }) {
  const [turns, setTurns] = useState([]);
  const [draft, setDraft] = useState("");

  const pending = useRef();
  const feed = useRef();
  const busy = turns.length > 0 && !turns.at(-1).result;
  function cancel() {
    pending.current?.abort();
    setTurns([
      ...turns.slice(0, -1),
      { ...turns.at(-1), result: { error: "Stopped waiting for this reply." } },
    ]);
  }
  async function ask(question, prior = turns, clearDraft = false) {
    if (!question) return;
    const controller = new AbortController();
    pending.current = controller;
    const history = prior
      .filter((turn) => turn.result?.answer && turn.result.mode !== "declined")
      .slice(-2)
      .map((turn) => ({
        question: turn.question,
        answer: turn.result.answer.slice(0, 900),
      }));
    setTurns([...prior, { question }]);
    if (clearDraft) setDraft("");
    let result;
    try {
      result = await api("payments/" + payment.id + "/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, history }),
        signal: controller.signal,
      });
    } catch {
      result = { error: "Couldn’t load the reply. Check the local server." };
    }
    if (!controller.signal.aborted) setTurns([...prior, { question, result }]);
  }
  useEffect(() => {
    if (open && !turns.length) ask("Investigate " + payment.id, []);
  }, [open]);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (open)
      feed.current.scrollTop =
        turns.length === 1 ? 0 : feed.current.scrollHeight;
  }, [turns, open]);
  if (!open) return null;
  return (
    <Dialog title="Ask FinSight" onClose={close} drawer>
      <div className="case-tag inline">
        <Merchant name={payment.merchant} />
        <div>
          <h3>
            {payment.merchant} · {payment.id}
          </h3>
          <small>{model ? "Ollama · " + model : "Local rules + ML"}</small>
        </div>
        <button
          className="icon"
          aria-label="Reset chat"
          title="Reset chat"
          onClick={() => {
            pending.current?.abort();
            ask("Investigate " + payment.id, [], true);
          }}
        >
          <RotateCcw />
        </button>
      </div>
      <div className="feed" ref={feed} aria-live="polite">
        {turns.map(({ question, result }, i) => (
          <div className="turn" key={i}>
            <div className="question">{question}</div>
            <h3>
              <Sparkles />
              FinSight
            </h3>
            <Answer
              result={result}
              model={model}
              retry={
                i === turns.length - 1
                  ? () => ask(question, turns.slice(0, -1))
                  : null
              }
            />
          </div>
        ))}
      </div>
      <div className="composer">
        <div className="suggestions">
          {prompts.map((q) => (
            <button key={q} disabled={busy} onClick={() => ask(q)}>
              {q}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) ask(draft.trim(), turns, true);
          }}
        >
          <input
            aria-label="Ask a question"
            placeholder="Ask about this payment…"
            maxLength={300}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          {busy ? (
            <button
              className="primary"
              type="button"
              aria-label="Stop waiting"
              title="Stop waiting"
              onClick={cancel}
            >
              <Square size={16} fill="currentColor" />
            </button>
          ) : (
            <button
              className="primary"
              aria-label="Send"
              disabled={!draft.trim()}
            >
              <ArrowUp />
            </button>
          )}
        </form>
        <small>
          Read-only · Check the evidence before drawing conclusions.
        </small>
      </div>
    </Dialog>
  );
}
