# DeepSeek OpenAI SDK 简易 Agent

这是一个基于 **OpenAI Node SDK** 的最小对话 Agent，底层接入 **DeepSeek API（OpenAI 兼容）**。

## 1. 安装依赖

```bash
npm install
```

## 2. 配置环境变量

复制并编辑配置：

```bash
cp .env.example .env
```

至少需要配置：

- `DEEPSEEK_API_KEY`
- `DEEPSEEK_MODEL`
- `DEEPSEEK_BASE_URL`

可选配置：

- `MCP_SERVER_COMMAND`（例如 `npx` 或 `uvx`）
- `MCP_SERVER_ARGS`（可用 JSON 数组或空格分隔字符串）
- `MCP_SERVER_URL`（云端 MCP 地址，例如 `https://xxx/mcp`）
- `MCP_SERVER_TRANSPORT`（`auto` / `streamable-http` / `stdio`）
- `MCP_BEARER_TOKEN`（云端 MCP 的 Bearer Token）
- `MCP_HEADERS_JSON`（额外请求头，JSON 对象）
- `BROWSER_HEADLESS`（仅浏览器 MCP Server 使用，默认 `true`）
- `BROWSER_SCREENSHOT_DIR`（仅浏览器 MCP Server 使用，截图默认输出目录）
- `BROWSER_SCREENSHOT_ENABLED`（仅浏览器 MCP Server 使用，设为 `false` 可禁用截图落盘）
- `BROWSER_DISABLE_SCREENSHOT`（兼容开关，设为 `true` 可禁用截图落盘）

MCP 配置示例：

```bash
MCP_SERVER_COMMAND=npx
MCP_SERVER_ARGS='["-y","@modelcontextprotocol/server-filesystem","/tmp"]'
```

浏览器 MCP 配置示例（使用本项目内置工具）：

```bash
MCP_SERVER_COMMAND=npx
MCP_SERVER_ARGS='["tsx","src/mcp/browser-server.ts"]'
```

可用浏览器工具：

- `browser_navigate`
- `browser_click`
- `browser_type`
- `browser_extract_text`
- `browser_screenshot`
- `browser_close`

当 `MCP_SERVER_COMMAND` 存在时，程序会自动连接 MCP Server，读取工具并通过 tool calling 供模型调用。

云端 MCP 配置示例：

```bash
MCP_SERVER_URL=https://your-mcp-server.example.com/mcp
MCP_SERVER_TRANSPORT=auto
MCP_BEARER_TOKEN=your_token
```

说明：

- `auto` 会优先走 `MCP_SERVER_URL`（Streamable HTTP），否则走 `MCP_SERVER_COMMAND`（stdio）
- 如果你的 MCP 服务要求自定义请求头，可以配置 `MCP_HEADERS_JSON`，例如 `{"x-api-key":"your-key"}`
- 当前实现里，`MCP_SERVER_URL` 优先级高于 `MCP_SERVER_COMMAND`

## 3. 开发模式启动（TypeScript）

```bash
npm run dev
```

如果你要单独调试浏览器 MCP Server：

```bash
npm run mcp:browser
```

输入 `exit` / `quit` / `q` 退出。

## 4. 构建并运行

```bash
npm run build
npm start
```

如果用构建产物运行浏览器 MCP Server：

```bash
npm run mcp:browser:dist
```
