import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  ChartNoAxesCombined,
  CircleHelp,
  Inbox,
  Moon,
  Sun,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import { api, Dialog } from "./ui";
import Review from "./Review";
import { Lab, Guide } from "./Resources";
import "./styles.css";

const navigation = [
  ["review", "Review queue", Inbox],
  ["lab", "Model lab", ChartNoAxesCombined],
  ["guide", "Guidebook", BookOpen],
];

function readPage() {
  const hash = location.hash.slice(1);
  return navigation.some(([key]) => key === hash) ? hash : "review";
}

function App() {
  const [light, setLight] = useState(
    () => document.documentElement.dataset.theme === "light",
  );
  function toggleTheme() {
    const theme = light ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    setLight(!light);
    try {
      localStorage.setItem("finsight-theme", theme);
    } catch {
      /* Storage is optional. */
    }
  }
  const [page, setPage] = useState(readPage);
  const [help, setHelp] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    api("overview")
      .then(setData)
      .catch(() => setError(true));
    const navigate = () => {
      setPage(readPage());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  return (
    <>
      <header>
        <div className="shell top">
          <a className="brand" href="#review">
            <img src="/mark.svg" alt="" />
            FinSight
          </a>
          <nav aria-label="Workspace">
            {navigation.map(([key, title, Icon]) => (
              <a
                key={key}
                href={"#" + key}
                aria-current={key === page ? "page" : undefined}
              >
                <Icon />
                {title}
              </a>
            ))}
          </nav>
          <div className="demo">
            <i />
            Synthetic data
          </div>
          <button
            className="icon theme"
            onClick={toggleTheme}
            aria-label={light ? "Use dark theme" : "Use light theme"}
            title={light ? "Use dark theme" : "Use light theme"}
          >
            {light ? <Moon /> : <Sun />}
          </button>
          <button
            className="icon"
            aria-label="Help"
            title="Help"
            onClick={() => setHelp(true)}
          >
            <CircleHelp />
          </button>
        </div>
      </header>
      <main className="shell">
        {error ? (
          <div role="alert" className="empty">
            Couldn’t reach the payment API. Check that the Python server is
            running.
            <button className="link" onClick={() => location.reload()}>
              Try again
            </button>
          </div>
        ) : !data ? (
          <p role="status" className="empty">
            Loading payments…
          </p>
        ) : (
          <>
            <div hidden={page !== "review"}>
              <Review data={data} active={page === "review"} />
            </div>
            {page === "lab" && <Lab data={data} />}
            {page === "guide" && <Guide guide={data.guide} />}
          </>
        )}
      </main>
      {help && (
        <Dialog title="Using FinSight" onClose={() => setHelp(false)}>
          <div className="prose">
            <h3>Find a payment</h3>
            <p>
              Press <kbd>/</kbd> in Review queue to search by merchant or ID.
              Choose All to include payments below the review threshold.
            </p>
            <h3>Read the score</h3>
            <p>
              The classifier flags payments at or above the threshold. A flag is
              a request for human review. All data here is simulated.
            </p>
            <h3>Ask FinSight</h3>
            <p>
              Open the assistant for an explanation of the selected payment.
              Expand Evidence to see the sources. Qwen can use the last two
              exchanges for this payment. Reset chat to start over. The
              assistant can’t move money or change a payment.
            </p>
            <h3>Explore the experiment</h3>
            <p>
              Use Model lab to see how the threshold affects workload. Guidebook
              contains the fictional review policies.
            </p>
          </div>
        </Dialog>
      )}
    </>
  );
}

createRoot(document.getElementById("root")).render(<App />);
