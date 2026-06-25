import { mkdir } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { chromium, type Browser, type Page } from "playwright";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

let browser: Browser | null = null;
let page: Page | null = null;

const isScreenshotDisabled = (): boolean => {
  const disabledByLegacy = process.env.BROWSER_DISABLE_SCREENSHOT === "true";
  const disabledByEnabledFlag =
    process.env.BROWSER_SCREENSHOT_ENABLED === "false";
  return disabledByLegacy || disabledByEnabledFlag;
};

const resolveScreenshotPath = (rawPath: string | undefined): string => {
  const configuredDir = process.env.BROWSER_SCREENSHOT_DIR?.trim();
  const fallbackName = `browser-shot-${new Date().toISOString().replace(/[:.]/g, "-")}.png`;
  const target = rawPath?.trim() || fallbackName;

  if (isAbsolute(target)) {
    return target;
  }

  if (configuredDir) {
    return resolve(join(configuredDir, target));
  }

  return resolve(target);
};

const ensurePage = async (): Promise<Page> => {
  if (!browser) {
    browser = await chromium.launch({
      headless: false,
    });
  }

  if (!page || page.isClosed()) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    page = await context.newPage();
  }

  return page;
};

const shutdownBrowser = async (): Promise<void> => {
  if (browser) {
    await browser.close();
    browser = null;
    page = null;
  }
};

const server = new McpServer({
  name: "browser-mcp-server",
  version: "1.0.0",
});

server.registerTool(
  "browser_navigate",
  {
    description: "导航到指定网页 URL。",
    inputSchema: {
      url: z.string().url().describe("目标 URL"),
      waitUntil: z
        .enum(["commit", "domcontentloaded", "load", "networkidle"])
        .optional()
        .describe("页面等待策略"),
    },
  },
  async ({ url, waitUntil }) => {
    const activePage = await ensurePage();
    await activePage.goto(url, { waitUntil: waitUntil ?? "domcontentloaded" });

    return {
      content: [
        {
          type: "text",
          text: `已打开: ${activePage.url()}`,
        },
      ],
    };
  },
);

server.registerTool(
  "browser_click",
  {
    description: "点击页面中的元素。",
    inputSchema: {
      selector: z.string().min(1).describe("CSS 选择器"),
      timeoutMs: z.number().int().positive().max(120000).optional(),
    },
  },
  async ({ selector, timeoutMs }) => {
    const activePage = await ensurePage();
    await activePage.click(selector, { timeout: timeoutMs });

    return {
      content: [{ type: "text", text: `已点击元素: ${selector}` }],
    };
  },
);

server.registerTool(
  "browser_type",
  {
    description: "在输入框中输入文本。",
    inputSchema: {
      selector: z.string().min(1).describe("CSS 选择器"),
      text: z.string().describe("要输入的文本"),
      clearFirst: z.boolean().optional().describe("输入前是否清空"),
      pressEnter: z.boolean().optional().describe("输入后是否按 Enter"),
    },
  },
  async ({ selector, text, clearFirst, pressEnter }) => {
    const activePage = await ensurePage();
    if (clearFirst) {
      await activePage.fill(selector, "");
    }

    await activePage.fill(selector, text);
    if (pressEnter) {
      await activePage.press(selector, "Enter");
    }

    return {
      content: [{ type: "text", text: `已输入文本到: ${selector}` }],
    };
  },
);

server.registerTool(
  "browser_extract_text",
  {
    description: "提取页面或指定元素文本。",
    inputSchema: {
      selector: z
        .string()
        .optional()
        .describe("可选，指定提取文本的 CSS 选择器"),
      maxLength: z
        .number()
        .int()
        .positive()
        .max(50000)
        .optional()
        .describe("返回文本最大长度"),
    },
  },
  async ({ selector, maxLength }) => {
    const activePage = await ensurePage();
    const limit = maxLength ?? 4000;

    const text = selector
      ? await activePage.locator(selector).first().innerText()
      : await activePage.locator("body").innerText();

    return {
      content: [
        {
          type: "text",
          text: text.slice(0, limit),
        },
      ],
    };
  },
);

server.registerTool(
  "browser_screenshot",
  {
    description: "对当前页面截图并保存到本地。",
    inputSchema: {
      path: z.string().optional().describe("截图输出路径"),
      fullPage: z.boolean().optional().describe("是否截取整页"),
    },
  },
  async ({ path, fullPage }) => {
    if (isScreenshotDisabled()) {
      return {
        content: [
          {
            type: "text",
            text: "截图已被配置禁用（BROWSER_SCREENSHOT_ENABLED=false 或 BROWSER_DISABLE_SCREENSHOT=true）。",
          },
        ],
      };
    }

    const activePage = await ensurePage();
    const outputPath = resolveScreenshotPath(path);

    await mkdir(dirname(outputPath), { recursive: true });

    await activePage.screenshot({
      path: outputPath,
      fullPage: fullPage ?? true,
    });

    return {
      content: [{ type: "text", text: `截图已保存: ${outputPath}` }],
    };
  },
);

server.registerTool(
  "browser_close",
  {
    description: "关闭浏览器会话并释放资源。",
  },
  async () => {
    await shutdownBrowser();
    return {
      content: [{ type: "text", text: "浏览器已关闭。" }],
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);

const gracefulShutdown = async (): Promise<void> => {
  await shutdownBrowser();
  await server.close();
};

process.on("SIGINT", async () => {
  await gracefulShutdown();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await gracefulShutdown();
  process.exit(0);
});
