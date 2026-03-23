const THEME_KEY = "kudibase_theme";

export function getTheme() {
  return localStorage.getItem(THEME_KEY) || "system";
}

export function setTheme(value) {
  localStorage.setItem(THEME_KEY, value);
  applyTheme(value);
}

export function applyTheme(value) {
  const root = document.documentElement;
  root.removeAttribute("data-theme");
  if (value === "dark") {
    root.setAttribute("data-theme", "dark");
    return;
  }
  if (value === "light") {
    root.setAttribute("data-theme", "light");
    return;
  }
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  root.setAttribute("data-theme", prefersDark ? "dark" : "light");
}
