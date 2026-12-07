import { platformFetch } from "../platform";
import { mcpServers, type McpServer } from "../stores/connections";
import { readSse } from "./sse";

// Streamable HTTP taşıması kullanan küçük bir MCP istemcisi.

const PROTOCOL_VERSION = "2025-06-18";

export interface McpTool {
  name: string; // modele gönderilen benzersiz ad
  description: string;
  inputSchema: Record<string, unknown>;
  call: (args: Record<string, unknown>, signal?: AbortSignal) => Promise<string>;
}

async function openSession(server: McpServer, signal?: AbortSignal) {
  let sessionId: string | null = null;
  let nextId = 1;

  async function send(method: string, params: unknown, notification = false): Promise<any> {
    const id = notification ? undefined : nextId++;
    const res = await platformFetch(server.url, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": PROTOCOL_VERSION,
        ...(server.token ? { Authorization: `Bearer ${server.token}` } : {}),
        ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", ...(id !== undefined ? { id } : {}), method, params }),
    });
    sessionId = res.headers.get("mcp-session-id") ?? sessionId;
    if (!res.ok) throw new Error(`MCP sunucusu ${res.status} hatası verdi`);
    if (notification) return;

    let message: any;
    if (res.headers.get("content-type")?.includes("text/event-stream")) {
      for await (const event of readSse(res)) {
        if (event.id === id) { message = event; break; }
      }
    } else {
      message = await res.json();
    }
    if (!message) throw new Error("MCP sunucusundan yanıt gelmedi");
    if (message.error) throw new Error(message.error.message ?? "MCP hatası");
    return message.result;
  }

  await send("initialize", {
    protocolVersion: PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: "DarknesAI", version: "1.0.0" },
  });
  await send("notifications/initialized", {}, true);
  return send;
}

async function listServerTools(server: McpServer, signal?: AbortSignal) {
  const send = await openSession(server, signal);
  const tools: any[] = [];
  let cursor: string | undefined;
  do {
    const result = await send("tools/list", cursor ? { cursor } : {});
    tools.push(...(result.tools ?? []));
    cursor = result.nextCursor;
  } while (cursor);
  return { send, tools };
}

/** Bağlantıyı sınar ve araç sayısını döndürür. */
export async function testMcpServer(server: McpServer): Promise<number> {
  return (await listServerTools(server)).tools.length;
}

/** Etkin tüm sunuculardaki araçlar. Ulaşılamayan sunucular errors içinde döner. */
export async function loadMcpTools(signal?: AbortSignal): Promise<{ tools: McpTool[]; errors: string[] }> {
  const tools: McpTool[] = [];
  const errors: string[] = [];
  const enabled = mcpServers.filter((s) => s.enabled);
  for (let i = 0; i < enabled.length; i++) {
    const server = { ...enabled[i] };
    try {
      const session = await listServerTools(server, signal);
      for (const tool of session.tools) {
        tools.push({
          name: `m${i}_${String(tool.name).replace(/[^a-zA-Z0-9_-]/g, "_")}`.slice(0, 64),
          description: tool.description ?? "",
          inputSchema: tool.inputSchema ?? { type: "object", properties: {} },
          call: async (args) => {
            const result = await session.send("tools/call", { name: tool.name, arguments: args });
            const text = (result.content ?? [])
              .map((c: any) => (c.type === "text" ? c.text : `[${c.type}]`))
              .join("\n") || JSON.stringify(result.structuredContent ?? {});
            return result.isError ? `HATA: ${text}` : text;
          },
        });
      }
    } catch (err) {
      errors.push(`${server.name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return { tools, errors };
}

export async function runMcpTool(tools: McpTool[], name: string, args: Record<string, unknown>): Promise<string> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) return `HATA: bilinmeyen araç ${name}`;
  try {
    return await tool.call(args);
  } catch (err) {
    return `HATA: ${err instanceof Error ? err.message : String(err)}`;
  }
}
