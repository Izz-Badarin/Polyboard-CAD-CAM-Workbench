import { useEffect, useState } from "react";

export type UiTheme = "light" | "dark";

const THEME_STORAGE_KEY = "cnc-ui-theme";
const THEME_EVENT = "cnc-theme-change";

export function getUiTheme(): UiTheme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function setUiTheme(theme: UiTheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "dark") root.classList.add("dark");
  else root.classList.remove("dark");

  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage failures (private mode / quota)
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", theme === "dark" ? "#080d16" : "#f1f5f9");
  }

  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: theme }));
}

export function toggleUiTheme(): UiTheme {
  const next: UiTheme = getUiTheme() === "dark" ? "light" : "dark";
  setUiTheme(next);
  return next;
}

export function useUiTheme(): UiTheme {
  const [theme, setTheme] = useState<UiTheme>(() => getUiTheme());

  useEffect(() => {
    const sync = () => setTheme(getUiTheme());
    window.addEventListener(THEME_EVENT, sync);
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      window.removeEventListener(THEME_EVENT, sync);
      mo.disconnect();
    };
  }, []);

  return theme;
}
