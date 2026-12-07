import { createStore, unwrap } from "solid-js/store";
import { db } from "../db";

// Gemini dışındaki yapay zeka sağlayıcıları ve MCP sunucuları.

export interface Provider {
  id: string;
  name: string;
  kind: "anthropic" | "openai"; // "openai" = OpenAI uyumlu /chat/completions
  baseUrl: string;
  apiKey: string;
  models: string[];
}

export interface McpServer {
  id: string;
  name: string;
  url: string;
  token: string;
  enabled: boolean;
}

export const PROVIDER_PRESETS: Pick<Provider, "name" | "kind" | "baseUrl">[] = [
  { name: "Claude (Anthropic)", kind: "anthropic", baseUrl: "https://api.anthropic.com/v1" },
  { name: "OpenAI", kind: "openai", baseUrl: "https://api.openai.com/v1" },
  { name: "OpenRouter", kind: "openai", baseUrl: "https://openrouter.ai/api/v1" },
  { name: "DeepSeek", kind: "openai", baseUrl: "https://api.deepseek.com/v1" },
  { name: "Groq", kind: "openai", baseUrl: "https://api.groq.com/openai/v1" },
  { name: "Mistral", kind: "openai", baseUrl: "https://api.mistral.ai/v1" },
  { name: "Özel (OpenAI uyumlu)", kind: "openai", baseUrl: "http://127.0.0.1:11434/v1" },
];

const [providers, setProviders] = createStore<Provider[]>([]);
const [mcpServers, setMcpServers] = createStore<McpServer[]>([]);
export { providers, mcpServers };

export async function loadConnections(): Promise<void> {
  const p = await db.settings.get("providers");
  const m = await db.settings.get("mcp_servers");
  setProviders((p?.value as Provider[] | undefined) ?? []);
  setMcpServers((m?.value as McpServer[] | undefined) ?? []);
}

const plain = <T>(v: T): T => JSON.parse(JSON.stringify(unwrap(v)));

export async function saveProvider(provider: Provider): Promise<void> {
  const next = plain(providers).filter((p) => p.id !== provider.id).concat(provider);
  await db.settings.put({ key: "providers", value: next });
  setProviders(next);
}

export async function removeProvider(id: string): Promise<void> {
  const next = plain(providers).filter((p) => p.id !== id);
  await db.settings.put({ key: "providers", value: next });
  setProviders(next);
}

export async function saveMcpServer(server: McpServer): Promise<void> {
  const next = plain(mcpServers).filter((s) => s.id !== server.id).concat(server);
  await db.settings.put({ key: "mcp_servers", value: next });
  setMcpServers(next);
}

export async function removeMcpServer(id: string): Promise<void> {
  const next = plain(mcpServers).filter((s) => s.id !== id);
  await db.settings.put({ key: "mcp_servers", value: next });
  setMcpServers(next);
}

// Model kimliği biçimi: "ext:<sağlayıcıId>:<model>"
export const externalModelId = (providerId: string, model: string) => `ext:${providerId}:${model}`;
export const isExternalModel = (id: string) => id.startsWith("ext:");

export function resolveExternalModel(id: string): { provider: Provider; model: string } | null {
  const [, providerId, ...rest] = id.split(":");
  const provider = providers.find((p) => p.id === providerId);
  return provider ? { provider: plain(provider), model: rest.join(":") } : null;
}

export function firstExternalModel(): string | null {
  const p = providers.find((x) => x.models.length > 0);
  return p ? externalModelId(p.id, p.models[0]) : null;
}

export function externalModelName(id: string): string {
  const r = resolveExternalModel(id);
  return r ? r.model : "Silinmiş model";
}
