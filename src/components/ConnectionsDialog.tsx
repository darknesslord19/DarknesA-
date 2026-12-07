import { For, Show, createSignal } from "solid-js";
import { Portal } from "solid-js/web";
import {
  providers, mcpServers, saveProvider, removeProvider, saveMcpServer, removeMcpServer,
  PROVIDER_PRESETS, type Provider, type McpServer,
} from "../lib/stores/connections";
import { fetchModels } from "../lib/api/providers";
import { testMcpServer } from "../lib/api/mcp";
import { LOGOS, logo, selectLogo } from "../lib/stores/logo";
import { apiKey, openApiKeyDialog } from "../lib/stores/auth";
import "./ConnectionsDialog.css";

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));
const validUrl = (url: string) => /^https:\/\/.+|^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url);
const URL_ERROR = "Adres https:// ile başlamalı (yalnızca 127.0.0.1 ve localhost için http olur).";

export default function ConnectionsDialog(props: {
  onClose: () => void;
  // Yalnızca menüden açıldığında verilir; ilk açılış ekranında bu bölümler gizlenir.
  onAbout?: () => void;
  onDeleteAll?: () => void;
}) {
  const [provider, setProvider] = createSignal<Provider | null>(null);
  const [modelText, setModelText] = createSignal("");
  const [server, setServer] = createSignal<McpServer | null>(null);
  const [status, setStatus] = createSignal("");

  const editProvider = (p: Provider) => {
    setServer(null);
    setStatus("");
    setProvider({ ...p, models: [...p.models] });
    setModelText(p.models.join("\n"));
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
    if (parsedModels().length === 0) return setStatus("En az bir model adı girin.");
    await saveProvider({ ...p, models: parsedModels() });
    setProvider(null);
    setStatus("");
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
    setServer(null);
    setStatus("");
  };

  return (
    <Portal>
      <div class="conn-backdrop" onClick={props.onClose}>
        <div class="conn-dialog" onClick={(e) => e.stopPropagation()}>
          <h2 class="md-typescale-headline-small">Ayarlar</h2>

          <Show when={props.onAbout}>
            <h3 class="md-typescale-title-small">Gemini</h3>
            <div class="conn-row">
              <span>{apiKey() ? "Gemini anahtarı kayıtlı" : "Gemini anahtarı yok"}</span>
              <button type="button" onClick={() => { props.onClose(); openApiKeyDialog(); }}>
                {apiKey() ? "Değiştir" : "Ekle"}
              </button>
            </div>
          </Show>

          <h3 class="md-typescale-title-small">Logo ve uygulama simgesi</h3>
          <div class="conn-logos">
            <For each={LOGOS}>
              {(item) => (
                <button type="button" classList={{ "conn-logo": true, selected: logo() === item.id }} onClick={() => selectLogo(item.id)}>
                  <img src={item.url} alt="" />
                  {item.name}
                </button>
              )}
            </For>
          </div>
          <p class="conn-note">Ana ekran simgesinin değişmesi birkaç saniye sürebilir. Bazı telefonlar kısayolu kaldırır; uygulama listesinden tekrar ekleyin.</p>

          <h3 class="md-typescale-title-small">Yapay zeka servisleri</h3>
          <For each={providers}>
            {(p) => (
              <div class="conn-row">
                <span>{p.name} · {p.models.length} model</span>
                <button type="button" onClick={() => editProvider(p)}>Düzenle</button>
                <button type="button" onClick={() => removeProvider(p.id)}>Sil</button>
              </div>
            )}
          </For>
          <div class="conn-chips">
            <For each={PROVIDER_PRESETS}>
              {(preset) => (
                <button type="button" onClick={() => editProvider({ ...preset, id: crypto.randomUUID(), apiKey: "", models: [] })}>
                  + {preset.name}
                </button>
              )}
            </For>
          </div>

          <Show when={provider()}>
            <div class="conn-form">
              <label>Ad<input value={provider()!.name} onInput={(e) => setProvider({ ...provider()!, name: e.currentTarget.value })} /></label>
              <label>Adres<input value={provider()!.baseUrl} onInput={(e) => setProvider({ ...provider()!, baseUrl: e.currentTarget.value.trim() })} /></label>
              <label>API anahtarı<input type="password" autocomplete="off" value={provider()!.apiKey} onInput={(e) => setProvider({ ...provider()!, apiKey: e.currentTarget.value.trim() })} /></label>
              <label>Modeller (her satıra bir tane)<textarea rows={5} value={modelText()} onInput={(e) => setModelText(e.currentTarget.value)} /></label>
              <div class="conn-chips">
                <button type="button" onClick={loadModels}>Modelleri getir</button>
                <button type="button" class="conn-primary" onClick={submitProvider}>Kaydet</button>
                <button type="button" onClick={() => setProvider(null)}>Vazgeç</button>
              </div>
            </div>
          </Show>

          <h3 class="md-typescale-title-small">MCP sunucuları</h3>
          <p class="conn-note">Etkin sunucuların araçlarını model sormadan çalıştırır. Yalnızca güvendiğiniz sunucuları ekleyin.</p>
          <For each={mcpServers}>
            {(s) => (
              <div class="conn-row">
                <label class="conn-check">
                  <input type="checkbox" checked={s.enabled} onChange={(e) => saveMcpServer({ ...s, enabled: e.currentTarget.checked })} />
                  {s.name}
                </label>
                <button type="button" onClick={() => { setProvider(null); setStatus(""); setServer({ ...s }); }}>Düzenle</button>
                <button type="button" onClick={() => removeMcpServer(s.id)}>Sil</button>
              </div>
            )}
          </For>
          <div class="conn-chips">
            <button type="button" onClick={() => { setProvider(null); setStatus(""); setServer({ id: crypto.randomUUID(), name: "", url: "", token: "", enabled: true }); }}>
              + MCP sunucusu ekle
            </button>
          </div>

          <Show when={server()}>
            <div class="conn-form">
              <label>Ad<input value={server()!.name} onInput={(e) => setServer({ ...server()!, name: e.currentTarget.value })} /></label>
              <label>Sunucu adresi<input placeholder="https://ornek.com/mcp" value={server()!.url} onInput={(e) => setServer({ ...server()!, url: e.currentTarget.value.trim() })} /></label>
              <label>Erişim belirteci (isteğe bağlı)<input type="password" autocomplete="off" value={server()!.token} onInput={(e) => setServer({ ...server()!, token: e.currentTarget.value.trim() })} /></label>
              <div class="conn-chips">
                <button type="button" onClick={testServer}>Sına</button>
                <button type="button" class="conn-primary" onClick={submitServer}>Kaydet</button>
                <button type="button" onClick={() => setServer(null)}>Vazgeç</button>
              </div>
            </div>
          </Show>

          <Show when={status()}><p class="conn-status">{status()}</p></Show>
          <Show when={props.onAbout}>
            <h3 class="md-typescale-title-small">Genel</h3>
            <div class="conn-chips">
              <button type="button" onClick={() => props.onAbout!()}>Hakkında</button>
              <button type="button" class="conn-danger" onClick={() => props.onDeleteAll!()}>Tüm sohbetleri sil</button>
            </div>
          </Show>
          <div class="conn-chips conn-footer"><button type="button" onClick={props.onClose}>Kapat</button></div>
        </div>
      </div>
    </Portal>
  );
}
