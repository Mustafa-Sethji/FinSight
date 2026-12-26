import { useEffect, useRef } from "react";
import {
  AudioLines,
  Blocks,
  Box,
  Cloud,
  Feather,
  House,
  Layers,
  Origami,
  Orbit,
  ShoppingBag,
  Sparkle,
  X,
} from "lucide-react";

export const money = (paise) =>
  (paise / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });
export const pct = (value, decimals = 2) =>
  (value * 100).toFixed(decimals) + "%";
export const date = (iso) =>
  new Date(iso + "Z").toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }) + " UTC";

export async function api(path, options) {
  const response = await fetch("/api/" + path, options);
  if (!response.ok) throw Error("Request failed (" + response.status + ")");
  return response.json();
}

const logos = {
  "Sora Studio": [Layers, "#7155ef", "#ded5ff"],
  "Juniper Books": [Feather, "#09795c", "#ccf5dd"],
  "Luma Home": [House, "#f78d38", "#fff1b2"],
  "Cloud Nine": [Cloud, "#3682ea", "#d5ecff"],
  "Atlas Travel": [Origami, "#162942", "#a8ecdb"],
  "Northstar Gear": [Sparkle, "#07998c", "#a1fce6"],
  "Pixel Works": [Blocks, "#ee578c", "#ffd0e4"],
  "Orbit Audio": [AudioLines, "#2b2b38", "#dbf95f"],
  "Paper Kite": [Orbit, "#5876cd", "#dce7ff"],
  "Metro Mart": [ShoppingBag, "#c65e35", "#ffe3ba"],
};

export function Merchant({ name, large = false }) {
  const [Icon, background, fill] = logos[name] || [Box, "#605da0", "#eee"];
  return (
    <span
      aria-hidden="true"
      className={"logo" + (large ? " large" : "")}
      style={{ background }}
    >
      <Icon
        size={large ? 29 : 20}
        fill={fill}
        color="white"
        strokeWidth={1.75}
      />
    </span>
  );
}

export function Dialog({ onClose, title, children, drawer = false }) {
  const ref = useRef();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = original;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={drawer ? "drawer" : ""}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog-inner">
        <div className="between modal-top">
          <h2>{title}</h2>
          <button className="icon" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
