import { createSignal } from "solid-js";

// Koyu tema: kullanıcı seçim yapana kadar telefonun ayarını izler.

const KEY = "darknesai_theme";
const system = window.matchMedia("(prefers-color-scheme: dark)");

function stored(): boolean | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === "dark" ? true : value === "light" ? false : null;
  } catch {
    return null;
  }
}

const [dark, setDarkSignal] = createSignal(stored() ?? system.matches);
export { dark };

export function applyTheme(): void {
  document.documentElement.dataset.theme = dark() ? "dark" : "light";
  // Android durum çubuğu ve kenar boşlukları da uyum sağlasın.
  (window as unknown as { DarknesIcon?: { setDark(dark: boolean): void } }).DarknesIcon?.setDark(dark());
}

export function setDark(value: boolean): void {
  setDarkSignal(value);
  try { localStorage.setItem(KEY, value ? "dark" : "light"); } catch { /* yalnızca bu oturum */ }
  applyTheme();
}

system.addEventListener("change", () => {
  if (stored() === null) {
    setDarkSignal(system.matches);
    applyTheme();
  }
});
