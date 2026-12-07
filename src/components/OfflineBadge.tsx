import { useEffect, useState } from "react";
import { Wifi, WifiOff, HardDrive, ShieldCheck, Download } from "lucide-react";
import { storageInfo } from "../lib/storage";

export function OfflineBadge() {
  const [online, setOnline] = useState<boolean>(() => {
    try {
      return navigator.onLine;
    } catch {
      return true;
    }
  });
  const [info, setInfo] = useState(() => storageInfo());
  const [sw, setSw] = useState<"no" | "yes" | "file">("no");

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const id = window.setInterval(() => setInfo(storageInfo()), 5000);
    // detect file://
    if (location.protocol === "file:") setSw("file");
    else if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistration().then((r) => setSw(r ? "yes" : "no"));
    }
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      clearInterval(id);
    };
  }, []);

  return (
    <div className="flex items-center gap-2 text-[10.5px] font-mono">
      <span
        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 border ${
          online
            ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300"
            : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200"
        }`}
        title={online ? "Online — but app works fully offline" : "Offline / plane mode — all features work locally"}
      >
        {online ? <Wifi size={12} /> : <WifiOff size={12} />}
        {online ? "ONLINE" : "OFFLINE"}
      </span>
      <span
        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-1 text-ink-300 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-ink-400"
        title={`Local storage: ${info.count} keys, ~${Math.round(info.used / 1024)} KB used (${info.percent}%)`}
      >
        <HardDrive size={12} /> {Math.round(info.used / 1024)}KB {info.percent > 80 ? "⚠" : ""}
      </span>
      {sw === "file" ? (
        <span className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-50 px-2 py-1 text-sky-800 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-300" title="Opened via file:// — single-file offline build, no service worker needed">
          <ShieldCheck size={12} /> FILE:// OFFLINE
        </span>
      ) : sw === "yes" ? (
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300" title="Service worker active — app cached for offline PWA">
          <ShieldCheck size={12} /> PWA CACHED
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-1 text-ink-400 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-ink-500" title="No service worker — still works offline because single-file build has everything inlined">
          <Download size={12} /> SINGLE-FILE
        </span>
      )}
    </div>
  );
}
