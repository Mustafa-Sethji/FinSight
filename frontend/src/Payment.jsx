import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  Flag,
  Globe2,
  Info,
  List,
  MonitorSmartphone,
  Network,
  Sparkles,
  UserRound,
  UsersRound,
} from "lucide-react";
import { date, Dialog, Merchant, money, pct } from "./ui";

function Identity({ p }) {
  const [copy, setCopy] = useState("");
  useEffect(() => {
    if (!copy) return;
    const timer = setTimeout(() => setCopy(""), 1800);
    return () => clearTimeout(timer);
  }, [copy]);
  async function copyId() {
    try {
      await navigator.clipboard.writeText(p.id);
      setCopy("Copied");
    } catch {
      setCopy("Select ID to copy");
    }
  }
  return (
    <section className="card identity">
      <svg
        aria-hidden="true"
        className="ribbon"
        viewBox="0 0 420 120"
        preserveAspectRatio="none"
      >
        {Array.from({ length: 22 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${55 + i} C100 ${12 + i * 4} 110 ${134 - i * 5} 210 ${60 - i} S325 ${10 + i * 5} 420 ${60 - i}`}
          />
        ))}
      </svg>
      <div className="between">
        <div className="inline">
          <Merchant name={p.merchant} large />
          <div>
            <h2>{p.merchant}</h2>
            <div className="id-line">
              {p.id}
              <button
                className="copy"
                onClick={copyId}
                aria-label="Copy payment ID"
                title="Copy payment ID"
              >
                {copy === "Copied" ? <Check /> : <Copy />}
              </button>
              {copy && <small role="status">{copy}</small>}
            </div>
          </div>
        </div>
        <div className="price">
          <h2>{money(p.paise)}</h2>
          <small>{date(p.paid_at)}</small>
        </div>
      </div>
      <div className="facts">
        <div>
          <UserRound />
          <span>Account</span>
          <strong>{p.account}</strong>
        </div>
        <div>
          <Globe2 />
          <span>Route</span>
          <strong>{p.cross_border ? "Cross-border" : "Domestic"}</strong>
        </div>
        <div>
          <MonitorSmartphone />
          <span>Device</span>
          <strong>{p.is_new ? "First use" : "Returning"}</strong>
        </div>
      </div>
    </section>
  );
}

function Gauge({ score, threshold }) {
  const steps = 48;
  return (
    <div className="gauge">
      <svg viewBox="0 0 240 132" aria-hidden="true">
        {Array.from({ length: steps }, (_, i) => {
          const position = i / (steps - 1);
          const active = i < Math.round(score * steps);
          const color =
            score < threshold
              ? "var(--accent)"
              : "hsl(" +
                (40 - 37 * position) +
                " 92% " +
                (58 + 5 * position) +
                "%)";
          return (
            <line
              key={i}
              x1="120"
              y1="10"
              x2="120"
              y2="31"
              strokeWidth="4.6"
              strokeLinecap="round"
              stroke={active ? color : "var(--track)"}
              transform={"rotate(" + (position * 180 - 90) + " 120 120)"}
            />
          );
        })}
      </svg>
      <div>
        <strong>{pct(score)}</strong>
        <small>Threshold {pct(threshold, 0)}</small>
      </div>
    </div>
  );
}

function Risk({ p, threshold }) {
  const [explain, setExplain] = useState(false);
  return (
    <section className="card risk">
      <div className="score">
        <div className="between">
          <h2>Risk score</h2>
          <span className={"status " + (p.flagged ? "warn" : "safe")}>
            {p.flagged ? <Flag /> : <Check />}
            {p.flagged ? "Flagged" : "Below cutoff"}
          </span>
        </div>
        <Gauge score={p.score} threshold={threshold} />
      </div>
      <div className="drivers">
        <div className="between">
          <h2>Risk factors</h2>
          <button className="link subtle" onClick={() => setExplain(true)}>
            <Info />
            How to read
          </button>
        </div>
        {p.drivers.map(({ name, weight }) => (
          <div key={name} className="driver">
            <span>{name}</span>
            <div className="track">
              <div
                className={weight < 0 ? "lower" : ""}
                style={{
                  width:
                    Math.abs(weight / (p.drivers[0].weight || 1)) * 100 + "%",
                }}
              />
            </div>
            <strong>
              {weight > 0 ? "+" : ""}
              {weight.toFixed(2)}
            </strong>
          </div>
        ))}
      </div>
      {explain && (
        <Dialog
          title="Reading the risk score"
          onClose={() => setExplain(false)}
        >
          <div className="prose">
            <p>
              The classifier scored this payment at <b>{pct(p.score)}</b>.
              Payments at or above {pct(threshold, 0)} enter the review queue. A
              flag alone cannot establish fraud.
            </p>
            <h3>What the bars show</h3>
            <p>
              Each number measures a factor’s contribution in log-odds relative
              to the training average. Positive values raise the score. Negative
              values lower it. The longest bar has the largest effect on this
              payment.
            </p>
            <a className="link" href="#lab" onClick={() => setExplain(false)}>
              Explore the model <ArrowUpRight />
            </a>
          </div>
        </Dialog>
      )}
    </section>
  );
}

function MapNode({ x, y, kind, label }) {
  const Icon =
    kind === "device"
      ? MonitorSmartphone
      : kind === "more"
        ? UsersRound
        : UserRound;
  return (
    <g transform={"translate(" + x + " " + y + ")"} className={kind}>
      <rect x="-60" y="-17" width="120" height="34" rx="10" />
      <Icon x="-46" y="-8" size={16} />
      <text x="8" y="5" textAnchor="middle">
        {label}
      </text>
    </g>
  );
}

function DeviceMap({ p, showHistory }) {
  const other = p.history.filter((a) => a.account !== p.account);
  const nodes = other.slice(0, 3).map((a) => a.account);
  if (other.length > 3) nodes.push("+" + (other.length - 3) + " more");
  return (
    <button
      className="map"
      aria-label={
        "View history for " + p.device + " and " + p.others + " other accounts"
      }
      onClick={showHistory}
    >
      <svg
        viewBox="0 0 510 192"
        role="img"
        aria-label={
          p.account +
          " used device " +
          p.device +
          " previously shared with " +
          p.others +
          " other accounts."
        }
      >
        <path className="edge primary-edge" d="M137 96 H195" />
        {nodes.map((label, i) => {
          const y = 96 + 44 * (i - (nodes.length - 1) / 2);
          return (
            <g key={label}>
              <path
                className="edge"
                d={"M315 96 C348 96 343 " + y + " 373 " + y}
              />
              <MapNode
                x={433}
                y={y}
                label={label}
                kind={label.startsWith("+") ? "more" : "prior"}
              />
            </g>
          );
        })}
        {!nodes.length && (
          <text x="425" y="100" textAnchor="middle">
            No other accounts
          </text>
        )}
        <MapNode kind="account" x={77} y={96} label={p.account} />
        <MapNode kind="device" x={255} y={96} label={p.device} />
      </svg>
    </button>
  );
}

function Connections({ p }) {
  const [history, setHistory] = useState(false);
  const difference = (p.score - p.without_links) * 100;
  return (
    <section className="card links">
      <div className="between">
        <h2>Device connections</h2>
        <button className="link" onClick={() => setHistory(true)}>
          <List />
          View history
        </button>
      </div>
      <div className="connections">
        <DeviceMap p={p} showHistory={() => setHistory(true)} />
        <div className="insight">
          <div>
            <h3>
              <Network />
              {p.others} other {p.others === 1 ? "account" : "accounts"}
            </h3>
            <p>Previously connected to {p.device}.</p>
          </div>
          <div>
            <small>Score without those links</small>
            <div className="inline">
              <strong>{pct(p.without_links)}</strong>
              {Math.abs(difference) > 0.01 && (
                <span className="delta">
                  {difference > 0 ? "−" : "+"}
                  {Math.abs(difference).toFixed(1)} pts
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
      {history && (
        <Dialog title="Device history" onClose={() => setHistory(false)}>
          <div className="prose history">
            <p>
              Activity on {p.device} before {p.id}, including earlier use by the
              selected account.
            </p>
            {!p.history.length ? (
              <p>No earlier activity on this device.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Payments</th>
                    <th>Last seen</th>
                  </tr>
                </thead>
                <tbody>
                  {p.history.map((h) => (
                    <tr key={h.account}>
                      <td>
                        {h.account}
                        {h.account === p.account ? " (selected)" : ""}
                      </td>
                      <td>{h.payments}</td>
                      <td>{date(h.last_seen)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Dialog>
      )}
    </section>
  );
}

export default function Payment({ p, threshold, openChat }) {
  return (
    <article className="payment">
      <Identity p={p} />
      <Risk p={p} threshold={threshold} />
      <Connections p={p} />
      <button className="primary mobile-ask" onClick={openChat}>
        <Sparkles />
        Ask FinSight
      </button>
    </article>
  );
}
