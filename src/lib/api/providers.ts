import { platformFetch } from "../platform";
import { resolveExternalModel, type Provider } from "../stores/connections";
import { loadMcpTools, runMcpTool, type McpTool } from "./mcp";
import { readSse } from "./sse";
import type { GeminiContent } from "./types";
import type { StreamCallbacks } from "./gemini";

// Claude (Anthropic) ve OpenAI uyumlu servisler için sohbet.

const MAX_TOOL_ROUNDS = 8;

function headers(p: Provider): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (p.kind === "anthropic") {
    h["x-api-key"] = p.apiKey;
    h["anthropic-version"] = "2023-06-01";
    h["anthropic-dangerous-direct-browser-access"] = "true";
  } else if (p.apiKey) {
    h.Authorization = `Bearer ${p.apiKey}`;
  }
  return h;
}

const endpoint = (p: Provider, path: string) => p.baseUrl.replace(/\/+$/, "") + path;

async function check(res: Response): Promise<Response> {
  if (res.ok) return res;
  let detail = "";
  try { detail = ((await res.json()) as any)?.error?.message ?? ""; } catch { /* gövde JSON değil */ }
  throw new Error(`İstek başarısız (${res.status}). ${detail}`.trim());
}

/** Sağlayıcının model listesini getirir. */
export async function fetchModels(p: Provider): Promise<string[]> {
  const res = await check(await platformFetch(endpoint(p, p.kind === "anthropic" ? "/models?limit=1000" : "/models"), { method: "GET", headers: headers(p) }));
  const body = (await res.json()) as { data?: { id: string }[] };
  return (body.data ?? []).map((m) => m.id);
}

// Geçmişi düz metin ve görsellere çevirir (araç ayrıntıları ve düşünme metni gönderilmez).
function toMessages(contents: GeminiContent[], kind: Provider["kind"]): any[] {
  if (contents[contents.length - 1]?.parts.some((p) => p.fileData)) {
    throw new Error("Dosya ekleri şimdilik yalnızca Gemini modellerinde destekleniyor.");
  }
  return contents
    .map((c) => {
      const blocks: any[] = [];
      for (const part of c.parts) {
        if (part.text && !part.thought) blocks.push({ type: "text", text: part.text });
        else if (part.inlineData?.mimeType.startsWith("image/") && c.role === "user") {
          const { mimeType, data } = part.inlineData;
          blocks.push(kind === "anthropic"
            ? { type: "image", source: { type: "base64", media_type: mimeType, data } }
            : { type: "image_url", image_url: { url: `data:${mimeType};base64,${data}` } });
        }
      }
      const textOnly = blocks.every((b) => b.type === "text");
      return {
        role: c.role === "model" ? "assistant" : "user",
        content: textOnly ? blocks.map((b) => b.text).join("\n") : blocks,
      };
    })
    .filter((m) => m.content.length > 0);
}

const CUT_NOTE = "\n\n> ⚠️ Yanıt uzunluk sınırına takıldı. Devamı için “devam et” yazın.";

const parseArgs = (json: string): Record<string, unknown> => {
  try { return JSON.parse(json || "{}"); } catch { return {}; }
};

const toolNote = (name: string) => `\n\n> 🔧 MCP aracı: \`${name.replace(/^m\d+_/, "")}\`\n\n`;

async function anthropicChat(
  p: Provider, model: string, system: string, messages: any[], tools: McpTool[],
  cb: StreamCallbacks, signal?: AbortSignal,
): Promise<void> {
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const res = await check(await platformFetch(endpoint(p, "/messages"), {
      method: "POST",
      signal,
      headers: headers(p),
      body: JSON.stringify({
        model, system, messages, max_tokens: 8192, stream: true,
        ...(tools.length ? { tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema })) } : {}),
      }),
    }));

    const blocks: any[] = [];
    let stopReason = "";
    for await (const ev of readSse(res)) {
      if (ev.type === "error") throw new Error(ev.error?.message ?? "Akış hatası");
      if (ev.type === "content_block_start") {
        blocks[ev.index] = { ...ev.content_block };
        if (ev.content_block.type === "tool_use") blocks[ev.index].json = "";
      } else if (ev.type === "content_block_delta") {
        const block = blocks[ev.index];
        const d = ev.delta;
        if (d.type === "text_delta") { block.text += d.text; cb.onText?.(d.text); }
        else if (d.type === "thinking_delta") { block.thinking += d.thinking; cb.onThinking?.(d.thinking); }
        else if (d.type === "signature_delta") block.signature = d.signature;
        else if (d.type === "input_json_delta") block.json += d.partial_json;
      } else if (ev.type === "message_delta") {
        stopReason = ev.delta?.stop_reason ?? stopReason;
      }
    }
    if (stopReason === "max_tokens") cb.onText?.(CUT_NOTE);
    if (stopReason !== "tool_use") return;

    const results: any[] = [];
    for (const block of blocks) {
      if (block?.type !== "tool_use") continue;
      block.input = parseArgs(block.json);
      delete block.json;
      if (signal?.aborted) return;
      cb.onText?.(toolNote(block.name));
      results.push({ type: "tool_result", tool_use_id: block.id, content: await runMcpTool(tools, block.name, block.input) });
    }
    messages.push({ role: "assistant", content: blocks.filter((b) => b && !(b.type === "text" && !b.text)) });
    messages.push({ role: "user", content: results });
  }
  cb.onText?.("\n\n_Araç çağrısı sınırına ulaşıldı._");
}

async function openaiChat(
  p: Provider, model: string, system: string, messages: any[], tools: McpTool[],
  cb: StreamCallbacks, signal?: AbortSignal,
): Promise<void> {
  messages.unshift({ role: "system", content: system });
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const res = await check(await platformFetch(endpoint(p, "/chat/completions"), {
      method: "POST",
      signal,
      headers: headers(p),
      body: JSON.stringify({
        model, messages, stream: true,
        ...(tools.length ? { tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.inputSchema } })) } : {}),
      }),
    }));

    let text = "";
    const calls: { id: string; type: "function"; function: { name: string; arguments: string } }[] = [];
    for await (const ev of readSse(res)) {
      if (ev.error) throw new Error(ev.error.message ?? "Akış hatası");
      if (ev.choices?.[0]?.finish_reason === "length") cb.onText?.(CUT_NOTE);
      const delta = ev.choices?.[0]?.delta;
      if (!delta) continue;
      const reasoning = delta.reasoning_content ?? delta.reasoning;
      if (typeof reasoning === "string") cb.onThinking?.(reasoning);
      if (delta.content) { text += delta.content; cb.onText?.(delta.content); }
      for (const tc of delta.tool_calls ?? []) {
        const call = (calls[tc.index ?? 0] ??= { id: "", type: "function", function: { name: "", arguments: "" } });
        if (tc.id) call.id = tc.id;
        if (tc.function?.name) call.function.name = tc.function.name;
        if (tc.function?.arguments) call.function.arguments += tc.function.arguments;
      }
    }
    const pending = calls.filter(Boolean);
    if (pending.length === 0) return;

    messages.push({ role: "assistant", content: text || null, tool_calls: pending });
    for (const call of pending) {
      if (signal?.aborted) return;
      cb.onText?.(toolNote(call.function.name));
      const output = await runMcpTool(tools, call.function.name, parseArgs(call.function.arguments));
      messages.push({ role: "tool", tool_call_id: call.id, content: output });
    }
  }
  cb.onText?.("\n\n_Araç çağrısı sınırına ulaşıldı._");
}

export async function streamExternalChat(
  modelId: string, contents: GeminiContent[], system: string,
  cb: StreamCallbacks, signal?: AbortSignal,
): Promise<void> {
  try {
    const resolved = resolveExternalModel(modelId);
    if (!resolved) throw new Error("Bu modelin bağlantısı silinmiş. Lütfen başka bir model seçin.");
    const { provider, model } = resolved;
    const messages = toMessages(contents, provider.kind);
    const { tools, errors } = await loadMcpTools(signal);
    if (errors.length) cb.onThinking?.(`MCP bağlantı hatası: ${errors.join("; ")}\n`);
    const run = provider.kind === "anthropic" ? anthropicChat : openaiChat;
    await run(provider, model, system, messages, tools, cb, signal);
  } catch (err) {
    if (!signal?.aborted) cb.onError?.(err instanceof Error ? err.message : String(err));
  } finally {
    cb.onDone?.();
  }
}
