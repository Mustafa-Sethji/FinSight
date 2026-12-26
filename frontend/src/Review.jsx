import { useEffect, useRef, useState } from "react";
import {
  ArrowDownWideNarrow,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { api, Merchant, money, pct } from "./ui";
import Payment from "./Payment";
import Agent from "./Agent";

const ordering = {
  "Highest risk": (a, b) => b.score - a.score,
  "Lowest risk": (a, b) => a.score - b.score,
  "Highest amount": (a, b) => b.paise - a.paise,
  "Most recent": (a, b) => b.paid_at.localeCompare(a.paid_at),
};

function Queue({
  data,
  list,
  current,
  index,
  filter,
  onFilter,
  select,
  active,
  mobileDetail,
}) {
  const input = useRef();
  const rows = useRef();
  const [limit, setLimit] = useState(40);
  const visibleLimit = Math.max(limit, (Math.floor(index / 40) + 1) * 40);
  useEffect(() => {
    if (!active) return;
    function shortcut(e) {
      if (
        e.key === "/" &&
        input.current?.getClientRects().length &&
        !document.querySelector("dialog[open]") &&
        e.target.tagName !== "INPUT"
      ) {
        e.preventDefault();
        input.current.focus();
        input.current.select();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [active]);
  useEffect(() => {
    rows.current.scrollTop = 0;
    setLimit(40);
  }, [filter]);
  useEffect(() => {
    if (!current) return;
    const item = rows.current.querySelector('[aria-current="true"]');
    if (!item) return;
    const box = rows.current.getBoundingClientRect();
    const rect = item.getBoundingClientRect();
    if (rect.bottom > box.bottom)
      rows.current.scrollTop += rect.bottom - box.bottom;
    if (rect.top < box.top) rows.current.scrollTop -= box.top - rect.top;
  }, [current, active, mobileDetail]);

  return (
    <aside className="card queue" aria-label="Payments">
      <div className="queue-top">
        <div className="between">
          <h2>Payments</h2>
          <label className="sort" title="Sort payments">
            <ArrowDownWideNarrow />
            <span>{filter.order}</span>
            <select
              aria-label="Sort payments"
              value={filter.order}
              onChange={(e) => onFilter({ order: e.target.value })}
            >
              {Object.keys(ordering).map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="search">
          <Search />
          <input
            ref={input}
            aria-label="Search payments"
            placeholder="Search merchant or ID"
            value={filter.query}
            onChange={(e) => onFilter({ query: e.target.value })}
          />
          {filter.query ? (
            <button
              aria-label="Clear search"
              onClick={() => {
                onFilter({ query: "" });
                input.current.focus();
              }}
            >
              <X />
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </div>
        <div className="filters">
          {[true, false].map((flagged) => (
            <button
              key={String(flagged)}
              aria-pressed={flagged === filter.flagged}
              onClick={() => onFilter({ flagged })}
            >
              {flagged ? "Flagged" : "All payments"}
              <span>
                {(flagged
                  ? data.report.graph.flagged
                  : data.queue.length
                ).toLocaleString("en-US")}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="rows" ref={rows}>
        {list.slice(0, visibleLimit).map((p) => (
          <button
            key={p.id}
            className="row"
            aria-current={p.id === current}
            onClick={() => select(p.id, true)}
          >
            <Merchant name={p.merchant} />
            <span>
              <strong>{p.merchant}</strong>
              <small>{p.id}</small>
            </span>
            <span>
              <strong>{money(p.paise)}</strong>
              <small className={p.flagged ? "warn" : "safe"}>
                {pct(p.score)}
              </small>
            </span>
          </button>
        ))}
        {list.length > visibleLimit && (
          <button
            className="link more"
            onClick={() => setLimit(visibleLimit + 40)}
          >
            Show more payments
          </button>
        )}
        {!list.length && (
          <div className="empty">
            No matching payments
            {filter.flagged && (
              <button
                className="link"
                onClick={() => onFilter({ flagged: false })}
              >
                Search all payments
              </button>
            )}
            <button className="link" onClick={() => onFilter({ query: "" })}>
              Clear search
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}

export default function Review({ data, active }) {
  const [filter, setFilter] = useState({
    query: "",
    flagged: true,
    order: "Highest risk",
  });
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [chat, setChat] = useState(false);
  const [mobileDetail, setMobileDetail] = useState(false);
  const q = filter.query.toLowerCase().trim();
  const list = data.queue
    .filter(
      (p) =>
        (!filter.flagged || p.flagged) &&
        (p.id + " " + p.merchant).toLowerCase().includes(q),
    )
    .sort(ordering[filter.order]);
  const index = Math.max(
    0,
    list.findIndex((p) => p.id === selected),
  );
  const id = list[index]?.id;
  const payment = detail?.id === id ? detail : null;
  function select(ref, mobile = false) {
    setSelected(ref);
    if (mobile) {
      if (matchMedia("(max-width: 760px)").matches) {
        setMobileDetail(true);
        window.scrollTo(0, 0);
      }
    }
  }
  useEffect(() => {
    if (!active || chat) return;
    const move = (event) => {
      if (
        !["ArrowLeft", "ArrowRight"].includes(event.key) ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.target.closest(
          "input,select,textarea,dialog,[contenteditable]",
        ) ||
        document.querySelector("dialog[open]") ||
        (matchMedia("(max-width: 760px)").matches && !mobileDetail)
      )
        return;
      const next = list[index + (event.key === "ArrowRight" ? 1 : -1)];
      if (next) select(next.id);
    };
    window.addEventListener("keydown", move);
    return () => window.removeEventListener("keydown", move);
  }, [active, chat, list, index, mobileDetail]);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setFailed(false);
    api("payments/" + id, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setDetail(value);
      })
      .catch((err) => {
        if (err.name !== "AbortError") setFailed(true);
      });
    return () => controller.abort();
  }, [id, retry]);
  useEffect(() => {
    if (!active) setChat(false);
  }, [active]);

  return (
    <div className={mobileDetail ? "show-detail" : ""}>
      <div className="heading">
        <div className="inline">
          <button
            className="mobile-back link"
            onClick={() => setMobileDetail(false)}
          >
            <ChevronLeft />
            Payments
          </button>
          <h1>Payment review</h1>
          <span className="date">
            <CalendarDays />
            June 2025
          </span>
        </div>
        <div className="actions">
          <span className="position">
            {list.length ? index + 1 : 0} of{" "}
            {list.length.toLocaleString("en-US")}
          </span>
          <div className="pair">
            <button
              aria-label="Previous payment"
              title="Previous payment (←)"
              disabled={!index}
              onClick={() => select(list[index - 1].id)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next payment"
              title="Next payment (→)"
              disabled={index >= list.length - 1}
              onClick={() => select(list[index + 1].id)}
            >
              <ChevronRight />
            </button>
          </div>
          <button
            className="primary"
            disabled={!payment}
            onClick={() => setChat(true)}
          >
            <Sparkles />
            Ask FinSight
          </button>
        </div>
      </div>
      <div className="workspace">
        <Queue
          {...{ data, list, index, filter, select, active, mobileDetail }}
          current={id}
          onFilter={(patch) => {
            setFilter({ ...filter, ...patch });
            setSelected(null);
          }}
        />
        {!id ? (
          <div className="card empty">Try another merchant or payment ID.</div>
        ) : failed ? (
          <div role="alert" className="card empty">
            Couldn’t load the payment.
            <button className="link" onClick={() => setRetry(retry + 1)}>
              Retry
            </button>
          </div>
        ) : !payment ? (
          <div className="card empty" role="status">
            Loading payment…
          </div>
        ) : (
          <Payment
            key={id}
            p={payment}
            threshold={data.report.graph.threshold}
            openChat={() => setChat(true)}
          />
        )}
      </div>
      {payment && (
        <Agent
          key={id}
          open={chat}
          payment={payment}
          model={data.model}
          close={() => setChat(false)}
        />
      )}
    </div>
  );
}
