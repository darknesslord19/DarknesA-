import { createSignal } from "solid-js";
import neon from "../../assets/logo-neon.png";
import mavi from "../../assets/logo-mavi.png";
import dugum from "../../assets/logo-dugum.png";
import siyah from "../../assets/logo-siyah.png";

export const LOGOS = [
  { id: "neon", name: "Neon", url: neon },
  { id: "mavi", name: "Mavi", url: mavi },
  { id: "dugum", name: "Düğüm", url: dugum },
  { id: "siyah", name: "Siyah", url: siyah },
];

const KEY = "darknesai_logo";

function stored(): string {
  try {
    const id = localStorage.getItem(KEY);
    return LOGOS.some((l) => l.id === id) ? id! : "neon";
  } catch {
    return "neon";
  }
}

const [logo, setLogoSignal] = createSignal(stored());
export { logo };

/** Uygulama içindeki logoyu uygular. */
export function applyLogo(): void {
  const url = LOGOS.find((l) => l.id === logo())!.url;
  document.documentElement.style.setProperty("--app-logo", `url("${url}")`);
}

/** Logoyu seçer; Android'de ana ekran simgesini de değiştirir. */
export function selectLogo(id: string): void {
  setLogoSignal(id);
  try { localStorage.setItem(KEY, id); } catch { /* kalıcı olmasa da uygulanır */ }
  applyLogo();
  (window as unknown as { DarknesIcon?: { setIcon(id: string): void } }).DarknesIcon?.setIcon(id);
}
