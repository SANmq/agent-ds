import OpenAI from "openai";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { MCPToolManager } from "../mcp/manager.js";

interface RunCliAgentOptions {
  client: OpenAI;
  model: string;
  mcpToolManager: MCPToolManager;
  systemPrompt?: string;
}

const parseToolCallArgs = (raw: string): unknown => {
  if (!raw) return {};

  try {
    return JSON.parse(raw);
  } catch (error: unknown) {
    if (error instanceof Error) {
      throw new Error(`工具参数解析失败: ${error.message}`);
    }
    throw new Error("工具参数解析失败");
  }
};

export const runCliAgent = async ({
  client,
  model,
  mcpToolManager,
  systemPrompt = "你是一个简洁、可靠的中文 AI 助手。",
}: RunCliAgentOptions): Promise<void> => {
  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: systemPrompt,
    },
  ];

  const rl = readline.createInterface({ input, output });

  console.log("DeepSeek Agent 已启动，输入 exit 退出。");

  while (true) {
    const userInput = (await rl.question("\n你: ")).trim();
    if (!userInput) continue;
    if (["exit", "quit", "q"].includes(userInput.toLowerCase())) break;

    messages.push({ role: "user", content: userInput });

    try {
      let answer = "(无返回)";

      while (true) {
        const completion = await client.chat.completions.create({
          model,
          messages,
          tools: mcpToolManager.hasTools ? mcpToolManager.tools : undefined,
          tool_choice: mcpToolManager.hasTools ? "auto" : undefined,
          temperature: 0.7,
        });

        const assistantMessage = completion.choices[0]?.message;
        if (!assistantMessage) break;

        const toolCalls = assistantMessage.tool_calls || [];
        if (toolCalls.length === 0) {
          answer = assistantMessage.content || "(无返回)";
          messages.push({ role: "assistant", content: answer });
          break;
        }

        messages.push({
          role: "assistant",
          content: assistantMessage.content ?? "",
          tool_calls: toolCalls,
        });

        for (const toolCall of toolCalls) {
          let toolResult = "";
          try {
            const parsedArgs = parseToolCallArgs(toolCall.function.arguments || "");
            toolResult = await mcpToolManager.callTool(
              toolCall.function.name,
              parsedArgs,
            );
          } catch (error: unknown) {
            if (error instanceof Error) {
              toolResult = `工具调用失败: ${error.message}`;
            } else {
              toolResult = `工具调用失败: ${String(error)}`;
            }
          }

          messages.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: toolResult,
          });
        }
      }

      console.log(`\nAgent: ${answer}`);
    } catch (error: unknown) {
      if (error instanceof Error) {
        console.error("\n调用失败:", error.message);
      } else {
        console.error("\n调用失败:", error);
      }
    }
  }

  rl.close();
};
