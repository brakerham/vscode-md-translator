# Changelog

## [Unreleased]

- Redesign AI service configuration: run **Configure AI Service** to pick a provider and paste one API key; the extension fills in the API base URL and a current default model automatically.
- Add provider presets for OpenAI, DeepSeek, Kimi (China and International), Alibaba Cloud Bailian, SiliconFlow, OpenRouter, Ollama, LM Studio and Custom, each with a verified base URL and an up-to-date default model.
- Support local servers without API keys: Ollama and LM Studio requests are sent without an Authorization header when no key is configured.
- Add **Test Connection** with a lightweight ping request that never sends document content.
- Rework the Translation sidebar around the provider: current provider name, key status, Configure AI Service, Test Connection and Settings shortcuts.
- Fix a doubled slash (`//chat/completions`) for root-path base URLs such as `https://api.deepseek.com`.
- Keep per-endpoint API keys in SecretStorage: switching providers never overwrites or deletes another provider's key, and legacy unscoped keys are migrated to the endpoint-scoped name automatically.
- Keep backwards compatibility: the provider is detected from the existing API base URL (unknown endpoints become Custom), models are preserved, and **Set API Key** / **Clear API Key** remain available.

## [0.1.0] — Release candidate

- Read Markdown in a dedicated VS Code preview with Source, Translated and Bilingual modes.
- Translate selections from the Markdown editor or the preview and copy results. Manage the current endpoint's key, view document progress and review the latest selection result from the Translation sidebar.
- Preserve Markdown structure with token-based extraction and rendering. Protect fenced and indented code, Mermaid source, recognized URLs and paths, front matter, and math from full-document translation.
- Translate through a configurable OpenAI-compatible Chat Completions endpoint. Bound concurrency within each document run with deadlines, retries and cancellation.
- Bind API keys to endpoints in VS Code SecretStorage. Users of earlier development builds need to enter their keys again for the endpoint they use.
- Isolate persistent cache entries by endpoint, model, prompt, language, segment kind, temperature and text. Discard partial results from failed or cancelled runs.
- Package the desktop extension, original icon and third-party notices as a local VSIX. Verify compilation, lint, Vitest and packaging in GitHub Actions.
