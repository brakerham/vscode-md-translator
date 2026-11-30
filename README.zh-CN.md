# Markdown AI Translator

[English](README.md) · [发布指南](docs/PUBLISHING.md) · [变更日志](CHANGELOG.md)

在 VS Code 中阅读 Markdown 技术文档时，可以在编辑器旁打开翻译预览，切换原文、译文和双语对照。翻译过程不会改写 Markdown 源文件。

![VS Code 编辑器和双语翻译预览](docs/images/bilingual.png)

[操作 GIF](docs/images/preview-demo.gif) 和截图采用本机模拟服务返回的固定示例译文。

## 快速开始

1. 使用 VS Code 桌面版 1.95 或以上版本，在「扩展 → … → 从 VSIX 安装」中打开本地 VSIX。
2. 运行 **Markdown AI Translator: 配置 AI 服务**（命令面板，或翻译侧边栏中的**配置 AI 服务**按钮）。选择你的服务商——OpenAI、DeepSeek、Kimi 中国区／国际区、阿里云百炼、SiliconFlow、OpenRouter、Ollama、LM Studio 或自定义端点——并按提示粘贴 API Key。内置服务商会自动填好 API 基础地址和当前默认模型。Ollama、LM Studio 等本地服务无需 API Key，只需输入你已加载的模型名。
3. 打开 Markdown 文件，点击标题栏的地球图标，或运行**翻译文档**命令。右侧预览会开始翻译。
4. 在工具栏切换**原文／译文／双语**。**重新翻译**会绕过缓存。**取消**会停止当前文档任务。
5. 随时可运行 **Markdown AI Translator: 测试连接** 验证配置：它只发送一个极小的探针请求，不会发送你的文档内容。

高级用户仍然可以在 VS Code 设置中修改 **API Base URL**、**Model** 及其他所有参数。**设置 API Key** 和**清除 API Key** 命令继续保留，作用于当前端点。

## 功能与边界

- **服务商预设。** 选择服务商 → 输入 API Key 即可开始使用。内置服务商自带经过核对的 API 地址和当前默认模型：OpenAI（`gpt-5.6-mini`）、DeepSeek（`deepseek-flash`）、Kimi 中国区与国际区（`kimi-k3`）、阿里云百炼（`qwen3.7-plus`）、SiliconFlow（`deepseek-ai/DeepSeek-V4.1-Flash`）、OpenRouter（`openai/gpt-mini-latest`）、Ollama 与 LM Studio（本地、无需 API Key、模型自行填写），以及适用于其他兼容端点的 Custom 自定义项。
- 每个 Markdown 文档复用一个预览面板。编辑后，可见的面板在短暂延时后刷新。隐藏面板在再次显示时处理期间发生的编辑。有效缓存可复用配置相同的未改文本。
- 通过 markdown-it token 提取正文，译文按 ID 回填。双语模式支持标题、段落、列表、引用及表格单元格。全文翻译跳过代码块、行内代码、Mermaid 源码、可解析的公式、YAML front matter、原始 HTML 块、链接和图片目标，以及可识别的 URL 和路径。链接显示文本和常规图片替代文本可以翻译。必须保留的特殊路径或标识符请用反引号包裹。
- 文档按近似 token 数分批请求，并可设置每次文档任务的并发上限。请求超时覆盖响应正文。可重试错误会按退避策略重试。单个超长文本段仍可能超过设定的分块估算。
- 在预览中选择文字，点击浮动的**翻译**按钮，可查看、复制和关闭译文卡片。起点在代码内的选区不会显示按钮。编辑器中的**翻译选中文本**命令会在侧栏显示结果，起点在围栏代码块内时先询问确认。[划词结果截图](docs/images/selection-result.png)
- 活动栏的翻译侧栏显示当前 AI 服务商、API Key 是否已配置（或是否需要配置）、最近的文档状态事件与最近一次选区译文，并提供配置 AI 服务、测试连接、翻译与打开设置等快捷入口。

## 提供商兼容性

扩展调用非流式 OpenAI 风格的 Chat Completions。仅在已配置密钥时发送 Bearer 请求头，本地服务无需鉴权即可使用。若 JSON 模式请求返回 HTTP 400，会去掉该字段再尝试一次。模型仍需按约定为全部片段返回 JSON。

| 提供商 | 默认 Base URL | 默认模型 | 说明 |
| --- | --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-5.6-mini` | 已核对接口文档，未进行真实联调。[官方文档](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) |
| DeepSeek | `https://api.deepseek.com` | `deepseek-flash` | 当前官方别名；旧别名 `deepseek-chat` 已于 2026-07-24 下线。未进行真实联调。[模型与价格](https://api-docs.deepseek.com/quick_start/pricing) |
| Kimi 中国区 | `https://api.moonshot.cn/v1` | `kimi-k3` | 中国大陆账号。未进行真实联调。[开发平台](https://platform.kimi.ai/) |
| Kimi 国际区 | `https://api.moonshot.ai/v1` | `kimi-k3` | 国际账号。未进行真实联调。[开发平台](https://platform.kimi.ai/) |
| 阿里云百炼 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen3.7-plus` | Model Studio OpenAI 兼容端点。未进行真实联调。[推荐模型](https://www.alibabacloud.com/help/en/model-studio/models) |
| SiliconFlow | `https://api.siliconflow.cn/v1` | `deepseek-ai/DeepSeek-V4.1-Flash` | 未进行真实联调。[模型中心](https://www.siliconflow.cn/models) |
| OpenRouter | `https://openrouter.ai/api/v1` | `openai/gpt-mini-latest` | 一把密钥访问多家模型；`gpt-mini-latest` 始终指向最新 GPT mini 系列。未进行真实联调。[官网](https://openrouter.ai/) |
| Ollama | `http://127.0.0.1:11434/v1` | *自行填写，例如 `llama3.2`* | 本地服务，无需 API Key。已核对接口文档，未运行真实服务或模型。[官方文档](https://docs.ollama.com/api/openai-compatibility) |
| LM Studio | `http://127.0.0.1:1234/v1` | *自行填写* | 本地服务，无需 API Key。已核对接口文档，未运行真实服务或模型。[官方文档](https://lmstudio.ai/docs/developer/openai-compat) |
| Custom | *自行填写* | *自行填写* | 任意 OpenAI 兼容 Chat Completions 端点。 |

只支持 OpenAI 兼容的 Chat Completions 协议；原生 API 协议不兼容的服务（例如需要查询参数与专用鉴权头的 Azure 部署）不会伪装成内置服务商。通用协议通过自动化测试和本机 HTTP 模拟服务验证。上表各服务均未被调用。

## 命令与设置

在命令面板检索 **Markdown AI Translator**，可找到全文翻译、重新翻译、选区翻译、配置 AI 服务、测试连接、设置和清除 API Key，以及打开扩展设置。配置项都以 `markdownAiTranslator.` 开头。

| 配置 | 默认值 | 用途 |
| --- | --- | --- |
| `provider` | *自动识别* | **配置 AI 服务** 选择的服务商预设。实际生效的服务商根据 API 基础地址自动识别，旧配置无需迁移。 |
| `apiBaseUrl` | `https://api.openai.com/v1` | 在用户设置中配置。远程用 HTTPS，环回地址可用 HTTP。**配置 AI 服务** 会自动填写。 |
| `model` | `gpt-5.6-mini` | 服务端模型 ID。**配置 AI 服务** 会自动填写当前默认值，高级用户可修改。 |
| `sourceLanguage` | `auto` | 让模型识别源语言，或使用指定语言。 |
| `targetLanguage` | `简体中文` | 目标语言。 |
| `systemPrompt` | 技术翻译提示词 | 支持 `{sourceLanguage}` 和 `{targetLanguage}`。 |
| `temperature` | `0.3` | 发给模型的采样温度。 |
| `translationMode` | `translated` | 预览的默认显示模式。 |
| `requestTimeout` | `60000` | 每次请求的超时毫秒数，含响应正文。 |
| `maxConcurrency` | `3` | 单次文档任务内的最大并发请求数。 |
| `maxTokensPerRequest` | `4000` | 分块估算预算。 |
| `maxRetries` | `2` | 可重试错误的重试次数。 |
| `cacheEnabled` | `true` | 读取及写入持久化翻译缓存。 |
| `cacheTtlDays` | `30` | 缓存结果可复用的天数。 |

## 隐私

- 当打开翻译预览、重新翻译、编辑已打开预览的文档或翻译选区时，扩展宿主可能向配置的端点发送文本片段、语言配置、系统提示词、模型 ID 和该端点的鉴权请求头。提供商如何处理与保留数据取决于其条款。
- API Key 存在 VS Code SecretStorage，按规范化的 API 端点区分，因此每个服务商各自保存自己的密钥，切换服务商不会删除其他服务商的密钥。密钥绝不写入 settings.json、工作区配置或日志；本地服务未配置密钥时不会发送 Authorization 请求头。**清除 API Key** 会移除当前端点的凭据和旧版未绑定端点的条目。请避免把密钥写进 URL、设置、提示词或文件正文。
- 扩展会在 VS Code 本地状态中保存译文缓存。关掉缓存仅停止后续读写，旧数据在关闭缓存或过期后仍可能留在磁盘。扩展本身没有实现遥测。
- Webview 对脚本使用 nonce，并对展示 HTML 做清洗。文档中的远程图片可能直接发起 HTTP(S) 请求。打开链接也可能访问目标站点。

## 开发与许可证

使用 Node.js 24。执行 `npm ci`、`npm run compile`、`npm run lint`、`npm test` 和 `npm run package`。在 VS Code 启动 Extension Development Host 后可打开[示例文档](sample/demo.md)。[发布指南](docs/PUBLISHING.md)提供验证步骤。

[MIT](LICENSE)
