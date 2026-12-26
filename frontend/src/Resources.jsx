import { useState } from "react";
import { ArrowLeft, Search, X } from "lucide-react";
import { pct } from "./ui";

export function Lab({ data }) {
  const { baseline, graph, train, validation, test, positives } = data.report;
  const original = Math.round(graph.threshold * 100);
  const [cut, setCut] = useState(original);
  const count = data.queue.filter((p) => p.score >= cut / 100).length;
  const metrics = [
    ["Avg. precision", "average_precision"],
    ["Precision", "precision"],
    ["Recall", "recall"],
    ["F1 score", "f1"],
    ["Threshold", "threshold"],
    ["Flagged", "flagged"],
  ];
  return (
    <div className="resources">
      <div className="heading">
        <h1>Model lab</h1>
        <a className="link" href="#review">
          <ArrowLeft />
          Review queue
        </a>
      </div>
      <section className="card prose">
        <h2>Does sharing a device help identify risk?</h2>
        <p>
          The baseline uses payment amount, cross-border status and first use of
          a device. The second model also counts other accounts previously seen
          on that device.
        </p>
        <div className="metric-grid">
          {metrics.map(([label, key]) => (
            <div key={key}>
              <small>{label}</small>
              {[graph, baseline].map((m, i) => (
                <div className="metric" key={i}>
                  <span>{i ? "Baseline" : "With links"}</span>
                  <strong>{key === "flagged" ? m[key] : pct(m[key], 1)}</strong>
                  <div className="track">
                    <div
                      style={{
                        width: pct(m[key] / (key === "flagged" ? test : 1)),
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
        <p>
          Both logistic regression models trained on the first{" "}
          {train.toLocaleString()} payments. We selected the cutoff with the
          highest F1 on the next {validation.toLocaleString()} and tested on the
          last {test.toLocaleString()}, including {positives} synthetic
          positives.
        </p>
        <p>
          The simulator deliberately links a pool of shared devices with higher
          risk. These results apply only to this synthetic dataset.
        </p>
      </section>
      <section className="card prose">
        <div className="between">
          <h2>Review workload</h2>
          <button className="link" onClick={() => setCut(original)}>
            Reset to {original}%
          </button>
        </div>
        <p aria-live="polite">
          With a <strong>{cut}% threshold</strong>, <strong>{count}</strong> of{" "}
          {test.toLocaleString()} payments would enter review.
        </p>
        <input
          type="range"
          min="1"
          max="99"
          value={cut}
          onChange={(e) => setCut(Number(e.target.value))}
          aria-label="Simulated review threshold"
        />
        <small>
          Move the slider to simulate a cutoff. Your review queue stays
          unchanged.
        </small>
      </section>
    </div>
  );
}

export function Guide({ guide }) {
  const [query, setQuery] = useState("");
  const results = guide.filter((g) =>
    Object.values(g)
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  return (
    <div className="resources">
      <div className="heading">
        <h1>Guidebook</h1>
        <a className="link" href="#review">
          <ArrowLeft />
          Review queue
        </a>
      </div>
      <div className="card prose">
        <h2>Review policies</h2>
        <p>
          FinSight searches these fictional policies when you ask for guidance.
        </p>
        <div className="search">
          <Search />
          <input
            placeholder="Find a policy or topic"
            aria-label="Search policies"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button aria-label="Clear search" onClick={() => setQuery("")}>
              <X />
            </button>
          )}
        </div>
        {results.map((g) => (
          <article className="policy" key={g.id}>
            <span>{g.id}</span>
            <div>
              <h3>{g.title}</h3>
              <p>{g.text}</p>
            </div>
          </article>
        ))}
        {!results.length && <p>No matching policies.</p>}
      </div>
    </div>
  );
}
