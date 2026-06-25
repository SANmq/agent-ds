import "dotenv/config";
import OpenAI from "openai";
import { runCliAgent } from "./chat/runCliAgent.js";
import { loadAppConfig } from "./config.js";
import { MCPToolManager } from "./mcp/manager.js";

try {
  const config = loadAppConfig();

  const client = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseURL,
  });

  const mcpToolManager = new MCPToolManager(config.mcp);

  try {
    await mcpToolManager.initialize();
  } catch (error: unknown) {
    if (error instanceof Error) {
      console.error(`MCP 连接失败，已降级为纯聊天模式: ${error.message}`);
    } else {
      console.error("MCP 连接失败，已降级为纯聊天模式:", error);
    }
  }

  await runCliAgent({
    client,
    model: config.model,
    mcpToolManager,
  });

  await mcpToolManager.close();
  console.log("已退出。");
} catch (error: unknown) {
  if (error instanceof Error) {
    console.error(error.message);
  } else {
    console.error(error);
  }
  process.exit(1);
}
