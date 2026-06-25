export type McpTransportMode = "auto" | "streamable-http" | "stdio";

export interface AppConfig {
  apiKey: string;
  model: string;
  baseURL: string;
  mcp: {
    serverCommand?: string;
    serverArgs: string[];
    serverUrl?: string;
    transport: McpTransportMode;
    bearerToken?: string;
    headers: Record<string, string>;
  };
}

const parseMcpServerArgs = (raw: string | undefined): string[] => {
  if (!raw) return [];

  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (
        Array.isArray(parsed) &&
        parsed.every((item) => typeof item === "string")
      ) {
        return parsed;
      }
    } catch {
      // 回退到空格分隔模式
    }
  }

  return trimmed.split(" ").filter(Boolean);
};

const parseMcpHeaders = (raw: string | undefined): Record<string, string> => {
  if (!raw) return {};

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      Object.values(parsed).every((value) => typeof value === "string")
    ) {
      return parsed as Record<string, string>;
    }
  } catch {
    // 忽略非法 JSON，返回空对象
  }

  return {};
};

const parseMcpTransport = (raw: string | undefined): McpTransportMode => {
  if (raw === "streamable-http" || raw === "stdio" || raw === "auto") {
    return raw;
  }
  return "auto";
};

export const loadAppConfig = (): AppConfig => {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  const model = process.env.DEEPSEEK_MODEL;
  const baseURL = process.env.DEEPSEEK_BASE_URL;

  if (!apiKey) {
    throw new Error("缺少 DEEPSEEK_API_KEY，请先在 .env 中配置。");
  }

  if (!model || !baseURL) {
    throw new Error(
      "缺少基本配置参数 DEEPSEEK_MODEL 和 DEEPSEEK_BASE_URL，请先在 .env 中配置。",
    );
  }

  const mcpHeaders = parseMcpHeaders(process.env.MCP_HEADERS_JSON);
  const mcpBearerToken = process.env.MCP_BEARER_TOKEN;

  return {
    apiKey,
    model,
    baseURL,
    mcp: {
      serverCommand: process.env.MCP_SERVER_COMMAND,
      serverArgs: parseMcpServerArgs(process.env.MCP_SERVER_ARGS),
      serverUrl: process.env.MCP_SERVER_URL,
      transport: parseMcpTransport(process.env.MCP_SERVER_TRANSPORT),
      bearerToken: mcpBearerToken,
      headers: {
        ...mcpHeaders,
        ...(mcpBearerToken
          ? { Authorization: `Bearer ${mcpBearerToken}` }
          : {}),
      },
    },
  };
};
