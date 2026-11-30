/**
 * Provider presets: the single source of truth for built-in AI service
 * providers. Every UI entry point, the configuration resolver and the API
 * client derive their provider knowledge from this module — never re-define
 * base URLs or model names in other business modules.
 *
 * This module is intentionally free of any `vscode` import so it can be
 * unit tested in plain Node.
 */

/** A built-in AI service provider. */
export interface ProviderPreset {
  /** Stable preset id, also stored in the `markdownAiTranslator.provider` setting. */
  readonly id: string;
  /** Human-readable provider name shown in the sidebar and QuickPick. */
  readonly name: string;
  /** OpenAI-compatible Chat Completions base URL. Empty for the custom preset. */
  readonly baseUrl: string;
  /**
   * Recommended model for this provider. Empty for local servers (Ollama,
   * LM Studio) and Custom: the model must be typed by the user because no
   * universal default exists there.
   */
  readonly defaultModel: string;
  /** Whether the provider requires an API key. Local servers do not. */
  readonly requiresApiKey: boolean;
  /** Short one-line description shown in the provider QuickPick. */
  readonly description: string;
}

/** Preset id used when the configured endpoint does not match any provider. */
export const CUSTOM_PROVIDER_ID = 'custom';

/**
 * Built-in providers. Default models follow the providers' current official
 * documentation (checked 2026-11):
 *
 * - OpenAI `gpt-5.6-mini` — current GPT-5.6 mini tier.
 * - DeepSeek `deepseek-flash` — the official current alias; the legacy
 *   `deepseek-chat` alias was retired on 2026-07-24.
 * - Kimi `kimi-k3` — current K3 series; K2 models retire end of 2026.
 * - Alibaba Cloud Model Studio `qwen3.7-plus` — current balanced Qwen model.
 * - SiliconFlow `deepseek-ai/DeepSeek-V4.1-Flash` — current deployment id.
 * - OpenRouter `openai/gpt-mini-latest` — always redirects to the latest
 *   GPT mini model, so the id stays valid across OpenAI refreshes.
 */
export const PROVIDER_PRESETS: readonly ProviderPreset[] = [
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-5.6-mini',
    requiresApiKey: true,
    description: 'OpenAI Chat Completions API.',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    defaultModel: 'deepseek-flash',
    requiresApiKey: true,
    description: 'DeepSeek official API. Low cost, strong translation quality.',
  },
  {
    id: 'kimi-cn',
    name: 'Kimi (China)',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'kimi-k3',
    requiresApiKey: true,
    description: 'Moonshot Kimi API for mainland China accounts.',
  },
  {
    id: 'kimi-intl',
    name: 'Kimi (International)',
    baseUrl: 'https://api.moonshot.ai/v1',
    defaultModel: 'kimi-k3',
    requiresApiKey: true,
    description: 'Moonshot Kimi API for international accounts.',
  },
  {
    id: 'aliyun-bailian',
    name: 'Alibaba Cloud Bailian',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen3.7-plus',
    requiresApiKey: true,
    description: 'Alibaba Cloud Model Studio, OpenAI-compatible endpoint (Qwen).',
  },
  {
    id: 'siliconflow',
    name: 'SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V4.1-Flash',
    requiresApiKey: true,
    description: 'SiliconFlow model cloud (China).',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-mini-latest',
    requiresApiKey: true,
    description: 'OpenRouter gateway: one key for many models.',
  },
  {
    id: 'ollama',
    name: 'Ollama (Local)',
    baseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: '',
    requiresApiKey: false,
    description: 'Local Ollama server. No API key required.',
  },
  {
    id: 'lmstudio',
    name: 'LM Studio (Local)',
    baseUrl: 'http://127.0.0.1:1234/v1',
    defaultModel: '',
    requiresApiKey: false,
    description: 'Local LM Studio server. No API key required.',
  },
  {
    id: CUSTOM_PROVIDER_ID,
    name: 'Custom',
    baseUrl: '',
    defaultModel: '',
    requiresApiKey: true,
    description: 'Any OpenAI-compatible endpoint. Enter the Base URL and model yourself.',
  },
];

/** Presets that are not the Custom entry. */
export const NAMED_PRESETS: readonly ProviderPreset[] = PROVIDER_PRESETS.filter(
  (p) => p.id !== CUSTOM_PROVIDER_ID,
);

export function getProviderPreset(id: string | undefined): ProviderPreset | undefined {
  if (!id) return undefined;
  return PROVIDER_PRESETS.find((p) => p.id === id);
}

export function isCustomPreset(preset: ProviderPreset): boolean {
  return preset.id === CUSTOM_PROVIDER_ID;
}

/* ------------------------------------------------------------------ */
/* Base URL matching                                                   */
/* ------------------------------------------------------------------ */

/**
 * Normalizes a base URL for provider matching: lowercases the host, drops
 * default ports, trailing slashes and a `/chat/completions` suffix (the
 * request client appends it to every endpoint). Returns undefined when the
 * input is not a parseable http(s) URL.
 */
export function normalizeBaseUrlForMatch(raw: string): string | undefined {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
  const isDefaultPort =
    (url.protocol === 'https:' && url.port === '443') || (url.protocol === 'http:' && url.port === '80');
  let path = url.pathname.replace(/\/+$/, '');
  if (path.endsWith('/chat/completions')) {
    path = path.slice(0, -'/chat/completions'.length) || '/';
  }
  const host = url.hostname.toLowerCase();
  const port = url.port && !isDefaultPort ? `:${url.port}` : '';
  return `${url.protocol}//${host}${port}${path}`;
}

/** Tolerates one side having a trailing `/v1` that the other lacks. */
function sameBasePath(a: string, b: string): boolean {
  if (a === b) return true;
  const stripV1 = (p: string): string => (p.endsWith('/v1') ? p.slice(0, -3) || '/' : p);
  return stripV1(a) === b || a === stripV1(b);
}

/**
 * Identifies the provider for a configured API base URL. Returns undefined
 * when the URL does not match any built-in preset (the caller then treats
 * the configuration as Custom). Tolerates trailing slashes, an explicit
 * `/chat/completions` suffix and a missing/extra `/v1`.
 */
export function matchProviderByBaseUrl(baseUrl: string): ProviderPreset | undefined {
  const normalized = normalizeBaseUrlForMatch(baseUrl);
  if (!normalized) return undefined;
  for (const preset of NAMED_PRESETS) {
    const presetUrl = normalizeBaseUrlForMatch(preset.baseUrl);
    if (presetUrl !== undefined && sameBasePath(normalized, presetUrl)) {
      return preset;
    }
  }
  return undefined;
}

/**
 * Resolves the effective provider for the current configuration: the preset
 * matched by the API base URL, or the Custom preset when nothing matches.
 */
export function resolveProviderPreset(baseUrl: string): ProviderPreset {
  return matchProviderByBaseUrl(baseUrl) ?? getProviderPreset(CUSTOM_PROVIDER_ID)!;
}

/** Whether an endpoint URL (possibly with `/chat/completions` appended) needs an API key. */
export function endpointRequiresApiKey(endpoint: string): boolean {
  return matchProviderByBaseUrl(endpoint)?.requiresApiKey ?? true;
}
