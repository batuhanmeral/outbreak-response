export type Theme = "light" | "dark";

const THEME_KEY = "outbreak-response.theme";

/** Browser bar colors, the same as the paper color of each theme. */
export const THEME_COLORS: Record<Theme, string> = { light: "#f4f4f4", dark: "#1f1f1f" };

/** Runs in <head> before the first paint, so a saved light theme does not flash dark. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="light")document.documentElement.dataset.theme="light"}catch{}`;

const listeners = new Set<() => void>();

/** For drawings that read colors themselves, such as the map. */
export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLORS[theme]);
  for (const listener of listeners) listener();
}

export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage can be full or forbidden. The choice then lasts until a reload.
  }
}
