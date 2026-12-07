import { For, Show, createSignal } from "solid-js";
import { Portal } from "solid-js/web";
import {
  apiKey,
  apiKeyLoading,
  apiKeyError,
  submitApiKey,
  closeApiKeyDialog,
  removeApiKey,
} from "../lib/stores/auth";
import { platformOpenUrl } from "../lib/platform";
import { providers, saveProvider, firstExternalModel, PROVIDER_PRESETS } from "../lib/stores/connections";
import { fetchModels } from "../lib/api/providers";
import { setSelectedModel } from "../lib/stores/chat";
import ConnectionsDialog from "./ConnectionsDialog";
import "./LoginScreen.css";

const AISTUDIO_KEY_URL = "https://aistudio.google.com/app/apikey";

/** Gemini anahtarı yoksa eklenen ilk modeli seç. */
function useExternalModelIfNoGemini() {
  const model = firstExternalModel();
  if (!apiKey() && model) setSelectedModel(model);
}

const OTHER_SERVICES = PROVIDER_PRESETS.filter((p) => !p.baseUrl.startsWith("http://"));

export default function LoginScreen() {
  const [geminiKey, setGeminiKey] = createSignal(apiKey() ?? "");
  const [keys, setKeys] = createSignal<Record<string, string>>({});
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const [advanced, setAdvanced] = createSignal(false);

  const hasInput = () => !!geminiKey().trim() || Object.values(keys()).some((k) => k.trim());

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const failures: string[] = [];

    // Önce diğer servisler: Gemini kaydı başarılı olunca ekran kapanır.
    for (const preset of OTHER_SERVICES) {
      const key = keys()[preset.name]?.trim();
      if (!key) continue;
      const existing = providers.find((p) => p.baseUrl === preset.baseUrl);
      const provider = { ...preset, id: existing?.id ?? crypto.randomUUID(), apiKey: key, models: [] as string[] };
      try {
        provider.models = await fetchModels(provider);
        if (provider.models.length === 0) throw new Error("Model listesi boş döndü.");
        await saveProvider(provider);
      } catch (err) {
        failures.push(`${preset.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    if (failures.length === 0) {
      if (geminiKey().trim()) {
        await submitApiKey(geminiKey());
      } else {
        useExternalModelIfNoGemini();
        closeApiKeyDialog();
      }
    }
    setError(failures.join("\n"));
    setBusy(false);
  };

  const handleSkip = () => {
    useExternalModelIfNoGemini();
    closeApiKeyDialog();
  };

  const handleGetKey = (e: Event) => {
    e.preventDefault();
    platformOpenUrl(AISTUDIO_KEY_URL);
  };

  return (
    <div class="login-screen onboarding">
      <div class="login-card">
        <md-elevation></md-elevation>
        <div class="login-logo">
          <div class="login-icon lumi-logo" />
        </div>
        <h1 class="md-typescale-display-small login-title">DarknesAI</h1>
        <p class="md-typescale-body-large login-subtitle">
          Kullanacağınız servislerin anahtarlarını girin. En az biri yeterli.
        </p>

        <Show when={error() || apiKeyError()}>
          <div class="login-error md-typescale-body-medium">{error() || apiKeyError()}</div>
        </Show>

        <form class="api-key-form" onSubmit={handleSubmit}>
          <label class="onboarding-label">Google Gemini</label>
          <div class="api-key-input-wrapper">
            <input type="password" class="api-key-input md-typescale-body-large" placeholder="AQ..."
              value={geminiKey()} onInput={(e) => setGeminiKey(e.currentTarget.value)}
              autocomplete="off" spellcheck={false} disabled={busy()} />
          </div>
          <p class="md-typescale-body-small login-disclaimer api-key-hint">
            Ücretsiz API anahtarı:{" "}
            <a href={AISTUDIO_KEY_URL} class="login-link" onClick={handleGetKey}>Google AI Studio</a>
          </p>

          <For each={OTHER_SERVICES}>
            {(preset) => (
              <>
                <label class="onboarding-label">{preset.name}</label>
                <div class="api-key-input-wrapper">
                  <input type="password" class="api-key-input md-typescale-body-large" placeholder="API anahtarı (isteğe bağlı)"
                    onInput={(e) => setKeys({ ...keys(), [preset.name]: e.currentTarget.value })}
                    autocomplete="off" spellcheck={false} disabled={busy()} />
                </div>
              </>
            )}
          </For>

          <div class="api-key-actions">
            <md-filled-button type="submit" disabled={busy() || apiKeyLoading() || !hasInput()} class="login-button">
              {busy() ? "Kontrol ediliyor..." : "Kaydet ve başla"}
            </md-filled-button>
            <button type="button" class="login-text-btn" onClick={() => setAdvanced(true)} disabled={busy()}>
              MCP ve özel adres ekle
            </button>
            <button type="button" class="login-text-btn" onClick={handleSkip} disabled={busy()}>
              Şimdilik atla
            </button>
          </div>
        </form>
      </div>
      <Show when={advanced()}>
        <ConnectionsDialog onClose={() => setAdvanced(false)} />
      </Show>
    </div>
  );
}

/**
 * Dialog for reconfiguring the API key after initial setup.
 * Rendered as a Portal overlay on top of the app shell, not a full-screen
 * replacement. Uses independent CSS classes so it works regardless of which
 * stylesheets are loaded.
 */
export function ApiKeyDialog() {
  const [inputValue, setInputValue] = createSignal(apiKey() ?? "");

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    await submitApiKey(inputValue());
  };

  const handleCancel = () => {
    closeApiKeyDialog();
  };

  const handleRemoveKey = async () => {
    setInputValue("");
    await removeApiKey();
  };

  const handleGetKey = (e: Event) => {
    e.preventDefault();
    platformOpenUrl(AISTUDIO_KEY_URL);
  };

  return (
    <Portal>
      <div class="apikey-dialog-backdrop" onClick={handleCancel}>
        <div class="apikey-dialog" onClick={(e) => e.stopPropagation()}>
          <h2 class="md-typescale-headline-small apikey-dialog-title">API Anahtarı Ayarları</h2>
          <p class="md-typescale-body-medium apikey-dialog-subtitle">
            Gemini API anahtarınızı güncelleyin
          </p>

          <Show when={apiKeyError()}>
            <div class="login-error md-typescale-body-medium apikey-dialog-error">
              {apiKeyError()}
            </div>
          </Show>

          <form class="api-key-form" onSubmit={handleSubmit}>
            <div class="api-key-input-wrapper">
              <input
                type="password"
                class="api-key-input md-typescale-body-large"
                placeholder="AQ..."
                value={inputValue()}
                onInput={(e) => setInputValue(e.currentTarget.value)}
                autocomplete="off"
                spellcheck={false}
                disabled={apiKeyLoading()}
              />
            </div>

            <p class="md-typescale-body-small login-disclaimer api-key-hint">
              Ücretsiz API anahtarı:{" "}
              <a href={AISTUDIO_KEY_URL} class="login-link" onClick={handleGetKey}>
                Google AI Studio
              </a>
            </p>

            <div class="api-key-actions">
              <md-filled-button
                type="submit"
                disabled={apiKeyLoading() || !inputValue().trim()}
                class="login-button"
              >
                <Show
                  when={!apiKeyLoading()}
                  fallback={
                    <md-circular-progress
                      indeterminate
                      style={{ "--md-circular-progress-size": "24px" }}
                    ></md-circular-progress>
                  }
                >
                  <md-icon slot="icon">key</md-icon>
                  Anahtarı Kaydet
                </Show>
              </md-filled-button>

              <button
                type="button"
                class="login-text-btn login-text-btn-primary apikey-dialog-cancel"
                onClick={handleCancel}
                disabled={apiKeyLoading()}
              >
                Vazgeç
              </button>
            </div>
          </form>

          <button
            type="button"
            class="login-text-btn login-text-btn-danger apikey-dialog-remove"
            onClick={handleRemoveKey}
            disabled={apiKeyLoading()}
          >
            API anahtarını kaldır
          </button>
        </div>
      </div>
    </Portal>
  );
}
