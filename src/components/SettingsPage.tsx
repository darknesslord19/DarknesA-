import { For, Show, createSignal } from "solid-js";
import { Portal } from "solid-js/web";
import {
  providers, mcpServers, saveProvider, removeProvider, saveMcpServer, removeMcpServer,
  PROVIDER_PRESETS, type Provider, type McpServer,
} from "../lib/stores/connections";
import { fetchModels } from "../lib/api/providers";
import { testMcpServer } from "../lib/api/mcp";
import { apiKey, apiKeyError, apiKeyLoading, submitApiKey, forgetApiKey } from "../lib/stores/auth";
import { deleteAllConversations } from "../lib/stores/chat";
import { LOGOS, logo, selectLogo } from "../lib/stores/logo";
import { dark, setDark } from "../lib/stores/theme";
import { platformOpenUrl } from "../lib/platform";
import "./SettingsPage.css";

type Page = "main" | "gemini" | "services" | "provider" | "mcp" | "server" | "logo" | "about";

const TITLES: Record<Page, string> = {
  main: "Ayarlar", gemini: "Gemini", services: "Diğer servisler", provider: "Servis",
  mcp: "MCP sunucuları", server: "MCP sunucusu", logo: "Logo ve simge", about: "Hakkında",
};

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));
const validUrl = (url: string) => /^https:\/\/.+|^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url);
const URL_ERROR = "Adres https:// ile başlamalı (yalnızca 127.0.0.1 ve localhost için http olur).";

function Row(props: {
  icon?: string; letter?: string; image?: string; title: string; sub?: string;
  value?: string; ok?: boolean; danger?: boolean; onClick: () => void;
}) {
  return (
    <button type="button" class="set-row" classList={{ danger: props.danger }} onClick={() => props.onClick()}>
      <Show when={props.image} fallback={
        <span class="set-icon">
          <Show when={props.icon} fallback={props.letter}><md-icon>{props.icon}</md-icon></Show>
        </span>
      }>
        <img class="set-icon" src={props.image} alt="" />
      </Show>
      <span class="set-text">
        {props.title}
        <Show when={props.sub}><small>{props.sub}</small></Show>
      </span>
      <Show when={!props.danger}>
        <span class="set-value" classList={{ ok: props.ok }}>{props.value} ›</span>
      </Show>
    </button>
  );
}

export default function SettingsPage(props: {
  onClose: () => void;
  /** İlk açılış ekranında yalnızca bağlantı bölümleri gösterilir. */
  onboarding?: boolean;
}) {
  const [stack, setStack] = createSignal<Page[]>(["main"]);
  const [status, setStatus] = createSignal("");
  const [provider, setProvider] = createSignal<Provider | null>(null);
  const [modelText, setModelText] = createSignal("");
  const [server, setServer] = createSignal<McpServer | null>(null);
  const [geminiKey, setGeminiKey] = createSignal(apiKey() ?? "");
  const [confirmWipe, setConfirmWipe] = createSignal(false);

  const page = () => stack()[stack().length - 1];
  const go = (next: Page) => { setStatus(""); setStack([...stack(), next]); };
  const back = () => {
    setStatus("");
    if (stack().length > 1) setStack(stack().slice(0, -1));
    else props.onClose();
  };

  const editProvider = (p: Provider) => {
    setProvider({ ...p, models: [...p.models] });
    setModelText(p.models.join("\n"));
    go("provider");
  };
  const parsedModels = () => modelText().split(/[\n,]/).map((m) => m.trim()).filter(Boolean);

  const loadModels = async () => {
    setStatus("Modeller alınıyor...");
    try {
      const models = await fetchModels(provider()!);
      setModelText(models.join("\n"));
      setStatus(`${models.length} model bulundu. İstemediklerinizi silebilirsiniz.`);
    } catch (err) {
      setStatus(message(err));
    }
  };

  const submitProvider = async () => {
    const p = provider()!;
    if (!validUrl(p.baseUrl)) return setStatus(URL_ERROR);
    if (parsedModels().length === 0) return setStatus("Önce “Modelleri getir”e dokunun veya model adı yazın.");
    await saveProvider({ ...p, models: parsedModels() });
    back();
  };

  const testServer = async () => {
    setStatus("Bağlanılıyor...");
    try {
      setStatus(`Bağlantı başarılı: ${await testMcpServer(server()!)} araç bulundu.`);
    } catch (err) {
      setStatus(message(err));
    }
  };

  const submitServer = async () => {
    const s = server()!;
    if (!validUrl(s.url)) return setStatus(URL_ERROR);
    await saveMcpServer({ ...s, name: s.name.trim() || "MCP sunucusu" });
    back();
  };

  const saveGemini = async () => {
    await submitApiKey(geminiKey());
    setStatus(apiKeyError() ?? "Anahtar kaydedildi.");
  };

  const currentLogo = () => LOGOS.find((l) => l.id === logo())!;

  return (
    <Portal>
      <div class="set-page">
        <div class="set-inner">
          <header class="set-header">
            <button type="button" class="set-back" aria-label="Geri" onClick={back}><md-icon>arrow_back</md-icon></button>
            <h1>{TITLES[page()]}</h1>
          </header>

          <Show when={page() === "main"}>
            <Show when={!props.onboarding}>
              <div class="set-profile">
                <span class="set-avatar">D</span>
                <span class="set-text"><b>Darknes Lord</b><small>DarknesAI {__APP_VERSION__}</small></span>
              </div>
            </Show>

            <h2>Yapay zeka</h2>
            <div class="set-card">
              <Show when={!props.onboarding}>
                <Row icon="key" title="Gemini" sub="API anahtarı" value={apiKey() ? "● Bağlı" : "Ekle"} ok={!!apiKey()} onClick={() => go("gemini")} />
              </Show>
              <Row icon="memory" title="Diğer servisler" sub="Claude, OpenAI, OpenRouter…" value={`${providers.length} bağlı`} onClick={() => go("services")} />
              <Row icon="hub" title="MCP sunucuları" sub="Modelin kullanacağı araçlar" value={`${mcpServers.filter((s) => s.enabled).length} etkin`} onClick={() => go("mcp")} />
            </div>

            <Show when={!props.onboarding}>
              <h2>Görünüm</h2>
              <div class="set-card">
                <Row image={currentLogo().url} title="Logo ve uygulama simgesi" sub={currentLogo().name} onClick={() => go("logo")} />
                <button type="button" class="set-row" role="switch" aria-checked={dark()} onClick={() => setDark(!dark())}>
                  <span class="set-icon"><md-icon>dark_mode</md-icon></span>
                  <span class="set-text">Koyu tema</span>
                  <span class="set-switch" classList={{ on: dark() }} />
                </button>
              </div>

              <h2>Genel</h2>
              <div class="set-card">
                <Row icon="info" title="Hakkında" onClick={() => go("about")} />
                <Row icon="delete" title="Tüm sohbetleri sil" danger onClick={() => setConfirmWipe(true)} />
              </div>
            </Show>
          </Show>

          <Show when={page() === "gemini"}>
            <div class="set-card set-form">
              <label>API anahtarı
                <input type="password" autocomplete="off" spellcheck={false} placeholder="AQ..." value={geminiKey()} onInput={(e) => setGeminiKey(e.currentTarget.value)} />
              </label>
              <button type="button" class="set-primary" disabled={apiKeyLoading() || !geminiKey().trim()} onClick={saveGemini}>
                {apiKeyLoading() ? "Kontrol ediliyor..." : "Kaydet"}
              </button>
              <Show when={apiKey()}>
                <button type="button" class="set-secondary danger" onClick={async () => { await forgetApiKey(); setGeminiKey(""); setStatus("Anahtar kaldırıldı."); }}>
                  Anahtarı kaldır
                </button>
              </Show>
            </div>
            <p class="set-note">
              Anahtar yalnızca telefonunda saklanır ve isteklerle Google’a gönderilir.{" "}
              <a href="https://aistudio.google.com/app/apikey" onClick={(e) => { e.preventDefault(); platformOpenUrl("https://aistudio.google.com/app/apikey"); }}>
                Ücretsiz anahtar al
              </a>
            </p>
          </Show>

          <Show when={page() === "services"}>
            <Show when={providers.length > 0}>
              <h2>Bağlı</h2>
              <div class="set-card">
                <For each={providers}>
                  {(p) => <Row letter={p.name[0]} title={p.name} sub={`${p.models.length} model`} value="● Bağlı" ok onClick={() => editProvider(p)} />}
                </For>
              </div>
            </Show>
            <h2>Servis ekle</h2>
            <div class="set-card">
              <For each={PROVIDER_PRESETS}>
                {(preset) => <Row letter={preset.name[0]} title={preset.name} value="Ekle" onClick={() => editProvider({ ...preset, id: crypto.randomUUID(), apiKey: "", models: [] })} />}
              </For>
            </div>
          </Show>

          <Show when={page() === "provider" && provider()}>
            <div class="set-card set-form">
              <label>Ad<input value={provider()!.name} onInput={(e) => setProvider({ ...provider()!, name: e.currentTarget.value })} /></label>
              <label>Adres<input value={provider()!.baseUrl} onInput={(e) => setProvider({ ...provider()!, baseUrl: e.currentTarget.value.trim() })} /></label>
              <label>API anahtarı<input type="password" autocomplete="off" value={provider()!.apiKey} onInput={(e) => setProvider({ ...provider()!, apiKey: e.currentTarget.value.trim() })} /></label>
              <label>Modeller (her satıra bir tane)<textarea rows={5} value={modelText()} onInput={(e) => setModelText(e.currentTarget.value)} /></label>
              <button type="button" class="set-secondary" onClick={loadModels}>Modelleri getir</button>
              <button type="button" class="set-primary" onClick={submitProvider}>Kaydet</button>
              <Show when={providers.some((p) => p.id === provider()!.id)}>
                <button type="button" class="set-secondary danger" onClick={async () => { await removeProvider(provider()!.id); back(); }}>Servisi sil</button>
              </Show>
            </div>
          </Show>

          <Show when={page() === "mcp"}>
            <Show when={mcpServers.length > 0}>
              <div class="set-card">
                <For each={mcpServers}>
                  {(s) => (
                    <div class="set-row">
                      <span class="set-icon"><md-icon>hub</md-icon></span>
                      <button type="button" class="set-text set-link" onClick={() => { setServer({ ...s }); go("server"); }}>
                        {s.name}<small>{s.url}</small>
                      </button>
                      <button type="button" role="switch" aria-checked={s.enabled} aria-label="Etkin" class="set-switch" classList={{ on: s.enabled }} onClick={() => saveMcpServer({ ...s, enabled: !s.enabled })} />
                    </div>
                  )}
                </For>
              </div>
            </Show>
            <button type="button" class="set-primary" onClick={() => { setServer({ id: crypto.randomUUID(), name: "", url: "", token: "", enabled: true }); go("server"); }}>
              Sunucu ekle
            </button>
            <p class="set-note">Etkin sunucuların araçları sorulmadan çalışır. Yalnızca güvendiğiniz sunucuları ekleyin.</p>
          </Show>

          <Show when={page() === "server" && server()}>
            <div class="set-card set-form">
              <label>Ad<input placeholder="Örn. Notlarım" value={server()!.name} onInput={(e) => setServer({ ...server()!, name: e.currentTarget.value })} /></label>
              <label>Sunucu adresi<input placeholder="https://ornek.com/mcp" value={server()!.url} onInput={(e) => setServer({ ...server()!, url: e.currentTarget.value.trim() })} /></label>
              <label>Erişim belirteci (isteğe bağlı)<input type="password" autocomplete="off" value={server()!.token} onInput={(e) => setServer({ ...server()!, token: e.currentTarget.value.trim() })} /></label>
              <button type="button" class="set-secondary" onClick={testServer}>Bağlantıyı sına</button>
              <button type="button" class="set-primary" onClick={submitServer}>Kaydet</button>
              <Show when={mcpServers.some((s) => s.id === server()!.id)}>
                <button type="button" class="set-secondary danger" onClick={async () => { await removeMcpServer(server()!.id); back(); }}>Sunucuyu sil</button>
              </Show>
            </div>
          </Show>

          <Show when={page() === "logo"}>
            <div class="set-logos">
              <For each={LOGOS}>
                {(item) => (
                  <button type="button" class="set-logo" classList={{ selected: logo() === item.id }} onClick={() => selectLogo(item.id)}>
                    <img src={item.url} alt="" />
                    {item.name}
                  </button>
                )}
              </For>
            </div>
            <p class="set-note">Ana ekran simgesinin değişmesi birkaç saniye sürebilir. Bazı telefonlar kısayolu kaldırır; uygulama listesinden tekrar ekleyin.</p>
          </Show>

          <Show when={page() === "about"}>
            <div class="set-card set-about">
              <img src={currentLogo().url} alt="" />
              <h3>DarknesAI</h3>
              <p class="set-note">Sürüm {__APP_VERSION__}<br />Lumi AI (© Looper, MIT lisansı) tabanlıdır.</p>
              <button type="button" class="set-secondary" onClick={() => platformOpenUrl("https://github.com/darknesslord19/DarknesA-")}>GitHub</button>
            </div>
          </Show>

          <Show when={status()}><p class="set-status">{status()}</p></Show>
        </div>

        <Show when={confirmWipe()}>
          <div class="set-sheet" onClick={() => setConfirmWipe(false)}>
            <div onClick={(e) => e.stopPropagation()}>
              <b>Tüm sohbetler silinsin mi?</b>
              <p class="set-note">Bu işlem geri alınamaz.</p>
              <button type="button" class="set-primary set-delete" onClick={async () => { await deleteAllConversations(); setConfirmWipe(false); setStatus("Tüm sohbetler silindi."); }}>Tümünü sil</button>
              <button type="button" class="set-secondary" onClick={() => setConfirmWipe(false)}>Vazgeç</button>
            </div>
          </div>
        </Show>
      </div>
    </Portal>
  );
}
