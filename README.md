# Markdown AI Translator

[简体中文](README.zh-CN.md) · [Release guide](docs/PUBLISHING.md) · [Changelog](CHANGELOG.md)

Read Markdown documentation in VS Code with a translated preview beside the editor. Switch between **Source**, **Translated** and **Bilingual** without modifying the Markdown file.

![VS Code with a Markdown editor and its bilingual translation preview](docs/images/bilingual.png)

The screenshots and [animated demo](docs/images/preview-demo.gif) use a local test server with fixed example translations.

## Get started

1. Use VS Code Desktop 1.95 or later. Install the local VSIX through **Extensions → … → Install from VSIX…**.
2. Run **Markdown AI Translator: Configure AI Service** (Command Palette, or the **Configure AI Service** button in the Translation sidebar). Pick your provider — OpenAI, DeepSeek, Kimi, Alibaba Cloud Bailian, SiliconFlow, OpenRouter, Ollama, LM Studio or a custom endpoint — and paste your API key when asked. The extension fills in the API base URL and a current default model for built-in providers. Local servers (Ollama, LM Studio) need no key; you just type the model you have loaded.
3. Open a Markdown file and click the globe in the editor title bar, or run **Translate Document** from the Command Palette. The preview opens beside the editor and starts translation.
4. Use the preview toolbar to switch display modes, **Re-translate** to bypass the cache or **Cancel** to stop the current document run.
5. Verify your setup at any time with **Markdown AI Translator: Test Connection**, which sends a tiny ping request — never your document content.

Advanced users can still edit **API Base URL** and **Model** (and every other setting) in VS Code Settings. **Set API Key** and **Clear API Key** remain available for the current endpoint.

## Features

- **Provider presets.** Pick a provider and paste a key — that is the whole setup. Built-in providers bring a verified base URL and a current default model: OpenAI (`gpt-5.6-mini`), DeepSeek (`deepseek-flash`), Kimi China and International (`kimi-k3`), Alibaba Cloud Bailian (`qwen3.7-plus`), SiliconFlow (`deepseek-ai/DeepSeek-V4.1-Flash`), OpenRouter (`openai/gpt-mini-latest`), Ollama and LM Studio (local, no API key, model typed by you) plus a Custom entry for any other OpenAI-compatible endpoint.
- **Document preview.** One preview panel per Markdown document. Edits refresh the visible preview after a short delay. A hidden preview refreshes when shown again after an edit. The cache can reuse unchanged text while entries are valid and the translation configuration matches.
- **Markdown structure.** The extension extracts prose from the markdown-it token tree and puts translated text back into the same structure. Headings, paragraphs, list items, blockquotes and table cells can be paired in bilingual mode. Fenced and indented code, Mermaid source, inline code, parsed math, front matter, raw HTML blocks, link and image destinations and recognized URLs and paths stay out of the document translation request. Explicit link labels and plain image alt text can be translated. Use backticks for paths or identifiers that must always be preserved. Raw HTML preview output is filtered. Relative images are subject to the preview's resource roots.
- **Long documents.** Text segments are grouped into approximate-size batches. The concurrency setting applies per document run. The provider uses per-attempt timeouts and bounded backoff for retryable failures. An oversized individual text run is sent on its own and can exceed the configured estimate.
- **Selection translation.** Select text in the preview and use the floating **Translate** button. The result card offers **Copy** and **Close**. The button is hidden for a selection that starts in code. In a Markdown editor, **Translate Selection** opens the result in the Translation sidebar. A selection starting inside a fenced code block asks for confirmation. [Selection result screenshot](docs/images/selection-result.png)
- **Translation sidebar.** The Activity Bar view shows the current AI provider, whether an API key is configured (or needed at all), the most recent document progress event and the latest selection result. It also provides shortcuts to configure the AI service, test the connection, translate, re-translate and open settings.

## Provider compatibility

The endpoint must accept non-streaming OpenAI-style Chat Completions with the selected model and temperature. Bearer authentication is sent only when a key is configured; local servers work without it. The extension requests JSON object mode and retries once without that field if the server returns HTTP 400. The selected model must still return a JSON translation for every requested segment. Confirm the model ID in your provider account or local server.

| Provider | Default base URL | Default model | Notes |
| --- | --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-5.6-mini` | API reference reviewed. Live service untested. [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) |
| DeepSeek | `https://api.deepseek.com` | `deepseek-flash` | Current official alias; the legacy `deepseek-chat` alias retired 2026-07-24. Live service untested. [Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing) |
| Kimi (China) | `https://api.moonshot.cn/v1` | `kimi-k3` | Mainland China accounts. Live service untested. [Kimi API Platform](https://platform.kimi.ai/) |
| Kimi (International) | `https://api.moonshot.ai/v1` | `kimi-k3` | International accounts. Live service untested. [Kimi API Platform](https://platform.kimi.ai/) |
| Alibaba Cloud Bailian | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen3.7-plus` | Model Studio OpenAI-compatible endpoint. Live service untested. [Recommended models](https://www.alibabacloud.com/help/en/model-studio/models) |
| SiliconFlow | `https://api.siliconflow.cn/v1` | `deepseek-ai/DeepSeek-V4.1-Flash` | Live service untested. [Model center](https://www.siliconflow.cn/models) |
| OpenRouter | `https://openrouter.ai/api/v1` | `openai/gpt-mini-latest` | One key for many models; `gpt-mini-latest` always points at the newest GPT mini tier. Live service untested. [OpenRouter](https://openrouter.ai/) |
| Ollama | `http://127.0.0.1:11434/v1` | *(typed by you, e.g. `llama3.2`)* | Local; no API key. API reference reviewed, server and model untested. [OpenAI compatibility](https://docs.ollama.com/api/openai-compatibility) |
| LM Studio | `http://127.0.0.1:1234/v1` | *(typed by you)* | Local; no API key. API reference reviewed, server and model untested. [OpenAI compatibility](https://lmstudio.ai/docs/developer/openai-compat) |
| Custom | *(typed by you)* | *(typed by you)* | Any OpenAI-compatible Chat Completions endpoint. |

Only OpenAI-compatible Chat Completions endpoints are supported; providers whose native API uses a different protocol (for example Azure deployment URLs needing query strings and Azure-specific headers) are not presented as built-in presets. Automated tests exercise the generic request and response contract. A VS Code Development Host demo also used a real loopback HTTP connection to a mock. No provider listed above was called.

## Commands and settings

Search for **Markdown AI Translator** in the Command Palette to see **Translate Document**, **Re-translate Document**, **Translate Selection**, **Configure AI Service**, **Test Connection**, **Set API Key**, **Clear API Key** and **Open Extension Settings**.

Settings use the `markdownAiTranslator.` prefix.

| Setting | Default | Purpose |
| --- | --- | --- |
| `provider` | *(detected)* | Provider preset selected in **Configure AI Service**. The effective provider is detected from the API base URL, so older configurations keep working. |
| `apiBaseUrl` | `https://api.openai.com/v1` | User-configured endpoint. HTTPS for remote services. HTTP allowed on loopback. Filled in automatically by **Configure AI Service**. |
| `model` | `gpt-5.6-mini` | Provider model ID. Filled in automatically by **Configure AI Service**; change it for advanced setups. |
| `sourceLanguage` | `auto` | Prompts the model to detect the source language or use the selected language. |
| `targetLanguage` | `简体中文` | Desired translation language. |
| `systemPrompt` | Technical translation prompt | Supports `{sourceLanguage}` and `{targetLanguage}` substitutions. |
| `temperature` | `0.3` | Sampling temperature sent to the provider. |
| `translationMode` | `translated` | Default preview mode. |
| `requestTimeout` | `60000` | Per-attempt timeout in milliseconds, including response body. |
| `maxConcurrency` | `3` | Parallel API requests in one document run. |
| `maxTokensPerRequest` | `4000` | Approximate batching budget. |
| `maxRetries` | `2` | Retry count after a retryable failure. |
| `cacheEnabled` | `true` | Read and write persistent translations. |
| `cacheTtlDays` | `30` | Time a cached result remains eligible for reuse. |

## Privacy

- When you open the translation preview, re-translate, edit a document with a preview open, or translate a selection, the extension host may send source text, language settings, the system prompt, the model ID and the endpoint's authorization header to your configured provider. The provider's own terms govern processing and retention. Use a trusted endpoint for sensitive material.
- API keys are stored in VS Code SecretStorage per normalized endpoint, so every provider keeps its own key and switching providers never deletes another provider's key. Keys are never written to settings.json, workspace configuration or logs. Local servers without a key get requests without an Authorization header. **Clear API Key** removes the value for the current endpoint and clears the legacy unscoped entry. Keep credentials out of URLs, settings, prompts and document text.
- The cache stores translated text in the extension's VS Code local state. Turning off **Cache Enabled** stops cache reads and writes. Previous stored entries can remain on disk after they expire or caching is disabled. The extension does not implement telemetry.
- The preview uses a nonce-based script policy and sanitized HTML. Remote images in documents can make HTTP(S) requests directly from the preview. Opening a link can send a request to the link's destination.

## Development

Use Node.js 24 and npm.

~~~sh
npm ci
npm run compile
npm run lint
npm test
npm run package
~~~

Use **Run Extension (Dev Host)** in VS Code to try [the sample Markdown file](sample/demo.md). The [release guide](docs/PUBLISHING.md) covers smoke tests and package inspection.

## License

[MIT](LICENSE)
