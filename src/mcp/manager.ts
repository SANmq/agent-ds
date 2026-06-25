import OpenAI from "openai";
import { Client as MCPClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { AppConfig } from "../config.js";

type MCPTransportKind = "stdio" | "streamable-http";

interface MCPConnectionRegistration {
  client: MCPClient;
  toolNamePrefix: string;
}

interface MCPToolRoute {
  client: MCPClient;
  originalName: string;
}

interface MCPTransportCandidate {
  kind: MCPTransportKind;
  toolNamePrefix: string;
  client: MCPClient;
  connect: () => Promise<void>;
}

export class MCPToolManager {
  private readonly mcpClients: MCPConnectionRegistration[] = [];
  private readonly toolRoutes = new Map<string, MCPToolRoute>();
  private mcpTools: OpenAI.Chat.Completions.ChatCompletionTool[] = [];

  constructor(private readonly config: AppConfig["mcp"]) {}

  get tools(): OpenAI.Chat.Completions.ChatCompletionTool[] {
    return this.mcpTools;
  }

  get hasTools(): boolean {
    return this.mcpTools.length > 0;
  }

  async initialize(): Promise<void> {
    const candidates = this.buildCandidates();

    for (const candidate of candidates) {
      try {
        await candidate.connect();

        const listed = await candidate.client.listTools();
        for (const tool of listed.tools) {
          const registeredName = `${candidate.toolNamePrefix}__${tool.name}`;

          this.toolRoutes.set(registeredName, {
            client: candidate.client,
            originalName: tool.name,
          });

          this.mcpTools.push({
            type: "function",
            function: {
              name: registeredName,
              description:
                tool.description ||
                `MCP tool: ${tool.name} (${candidate.toolNamePrefix})`,
              parameters: tool.inputSchema || {
                type: "object",
                properties: {},
              },
            },
          });
        }

        this.mcpClients.push({
          client: candidate.client,
          toolNamePrefix: candidate.toolNamePrefix,
        });

        console.log(
          `已连接 MCP ${candidate.kind} Server: ${candidate.toolNamePrefix}，可用工具数: ${listed.tools.length}`,
        );
      } catch (error: unknown) {
        try {
          await candidate.client.close();
        } catch {
          // 忽略关闭失败，继续尝试其他配置
        }

        if (error instanceof Error) {
          console.warn(
            `MCP ${candidate.kind} Server 连接失败，已忽略: ${error.message}`,
          );
        } else {
          console.warn(`MCP ${candidate.kind} Server 连接失败，已忽略:`, error);
        }
      }
    }

    if (this.mcpTools.length > 0) {
      console.log(`MCP 工具注册完成，可用工具总数: ${this.mcpTools.length}`);
    } else {
      console.log("未注册到任何可用的 MCP 工具。");
    }
  }

  async callTool(name: string, args: unknown): Promise<string> {
    const matchedTool = this.toolRoutes.get(name);

    if (!matchedTool) {
      throw new Error(`未找到对应的 MCP 工具: ${name}`);
    }

    const normalizedArgs: Record<string, unknown> =
      args && typeof args === "object" && !Array.isArray(args)
        ? (args as Record<string, unknown>)
        : {};

    const result = await matchedTool.client.callTool({
      name: matchedTool.originalName,
      arguments: normalizedArgs,
    });

    return JSON.stringify(result.content ?? result, null, 2);
  }

  async close(): Promise<void> {
    for (const connection of this.mcpClients) {
      await connection.client.close();
    }
  }

  private buildCandidates(): MCPTransportCandidate[] {
    const { serverUrl, serverCommand, serverArgs, headers, transport } =
      this.config;

    const candidates: MCPTransportCandidate[] = [];

    if (
      (transport === "auto" || transport === "streamable-http") &&
      serverUrl
    ) {
      const client = new MCPClient(
        {
          name: "deepseek-openai-agent",
          version: "1.0.0",
        },
        {
          capabilities: {},
        },
      );
      const url = new URL(serverUrl);
      const requestInit =
        Object.keys(headers).length > 0 ? { headers } : undefined;

      candidates.push({
        kind: "streamable-http",
        toolNamePrefix: "streamable-http",
        client,
        connect: async () => {
          await client.connect(
            new StreamableHTTPClientTransport(url, { requestInit }),
          );
        },
      });
    }

    if ((transport === "auto" || transport === "stdio") && serverCommand) {
      const client = new MCPClient(
        {
          name: "deepseek-openai-agent",
          version: "1.0.0",
        },
        {
          capabilities: {},
        },
      );

      candidates.push({
        kind: "stdio",
        toolNamePrefix: "stdio",
        client,
        connect: async () => {
          await client.connect(
            new StdioClientTransport({
              command: serverCommand,
              args: serverArgs,
            }),
          );
        },
      });
    }

    return candidates;
  }

}
