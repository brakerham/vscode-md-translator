/**
 * Reads extension configuration from VS Code settings and manages the API
 * key via SecretStorage. The API key is never persisted to settings.json and
 * never sent to webviews. Keys are stored per normalized completion endpoint
 * (see ApiKeyStore), so every provider keeps its own key.
 */
import * as vscode from 'vscode';
import { completionEndpoint } from '../translation/openaiProvider';
import { CONFIG_KEYS, CONFIG_SECTION, DEFAULTS, DEFAULT_SYSTEM_PROMPT } from '../common/constants';
import type { TranslationMode } from '../common/types';
import type { TranslationCache, TranslateOptions } from '../translation/types';
import { ApiKeyStore } from './apiKeyStore';
import {
  endpointRequiresApiKey,
  resolveProviderPreset,
  type ProviderPreset,
} from './providers';

export interface AppConfig {
  /** Last provider preset selected in the Configure AI Service flow ('' = never). */
  provider: string;
  apiBaseUrl: string;
  model: string;
  sourceLanguage: string;
  targetLanguage: string;
  systemPrompt: string;
  temperature: number;
  translationMode: TranslationMode;
  requestTimeout: number;
  maxConcurrency: number;
  maxTokensPerRequest: number;
  maxRetries: number;
  cacheEnabled: boolean;
  cacheTtlDays: number;
}

export interface TranslateOptionsExtra {
  cache?: TranslationCache;
  forceRefresh?: boolean;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

const MODES: readonly TranslationMode[] = ['source', 'translated', 'bilingual'];

function normalizeMode(value: unknown): TranslationMode {
  return MODES.includes(value as TranslationMode) ? (value as TranslationMode) : (DEFAULTS.translationMode as TranslationMode);
}

export class ConfigProvider {
  private readonly onDidChangeEmitter = new vscode.EventEmitter<AppConfig>();
  readonly onDidChange = this.onDidChangeEmitter.event;

  private readonly onDidChangeSecretsEmitter = new vscode.EventEmitter<void>();
  readonly onDidChangeSecrets = this.onDidChangeSecretsEmitter.event;

  private readonly disposables: vscode.Disposable[] = [];
  private readonly keys: ApiKeyStore;

  constructor(private readonly secrets: vscode.SecretStorage) {
    this.keys = new ApiKeyStore(secrets, () => completionEndpoint(this.read().apiBaseUrl));
    this.disposables.push(
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration(CONFIG_SECTION)) {
          this.onDidChangeEmitter.fire(this.read());
        }
      }),
        this.secrets.onDidChange(() => this.onDidChangeSecretsEmitter.fire()),
    );
  }

  /** Reads the current configuration (always live). */
  read(): AppConfig {
    const cfg = vscode.workspace.getConfiguration(CONFIG_SECTION);
    return {
      provider: cfg.get<string>(CONFIG_KEYS.provider) || '',
      apiBaseUrl: cfg.get<string>(CONFIG_KEYS.apiBaseUrl) || DEFAULTS.apiBaseUrl,
      model: cfg.get<string>(CONFIG_KEYS.model) || DEFAULTS.model,
      sourceLanguage: cfg.get<string>(CONFIG_KEYS.sourceLanguage) || DEFAULTS.sourceLanguage,
      targetLanguage: cfg.get<string>(CONFIG_KEYS.targetLanguage) || DEFAULTS.targetLanguage,
      systemPrompt: cfg.get<string>(CONFIG_KEYS.systemPrompt) ?? DEFAULT_SYSTEM_PROMPT,
      temperature: cfg.get<number>(CONFIG_KEYS.temperature) ?? DEFAULTS.temperature,
      translationMode: normalizeMode(cfg.get<string>(CONFIG_KEYS.translationMode)),
      requestTimeout: cfg.get<number>(CONFIG_KEYS.requestTimeout) ?? DEFAULTS.requestTimeout,
      maxConcurrency: cfg.get<number>(CONFIG_KEYS.maxConcurrency) ?? DEFAULTS.maxConcurrency,
      maxTokensPerRequest: cfg.get<number>(CONFIG_KEYS.maxTokensPerRequest) ?? DEFAULTS.maxTokensPerRequest,
      maxRetries: cfg.get<number>(CONFIG_KEYS.maxRetries) ?? DEFAULTS.maxRetries,
      cacheEnabled: cfg.get<boolean>(CONFIG_KEYS.cacheEnabled) ?? DEFAULTS.cacheEnabled,
      cacheTtlDays: cfg.get<number>(CONFIG_KEYS.cacheTtlDays) ?? DEFAULTS.cacheTtlDays,
    };
  }

  /** Maps an AppConfig to translation service options. */
  toTranslateOptions(config: AppConfig, extra: TranslateOptionsExtra = {}): TranslateOptions {
    return {
      apiBaseUrl: config.apiBaseUrl,
      systemPrompt: config.systemPrompt,
      sourceLanguage: config.sourceLanguage,
      targetLanguage: config.targetLanguage,
      model: config.model,
      temperature: config.temperature,
      timeoutMs: config.requestTimeout,
      maxConcurrency: config.maxConcurrency,
      maxTokensPerRequest: config.maxTokensPerRequest,
      retries: config.maxRetries,
      cache: config.cacheEnabled ? extra.cache : undefined,
      forceRefresh: extra.forceRefresh,
      signal: extra.signal,
      onProgress: extra.onProgress,
    };
  }

  /**
   * The effective provider for the current configuration: identified from
   * the API base URL (legacy configurations migrate for free), falling back
   * to the Custom preset when the URL does not match any built-in provider.
   */
  resolveProvider(): ProviderPreset {
    return resolveProviderPreset(this.read().apiBaseUrl);
  }

  /** Whether the current provider requires an API key at all. */
  isApiKeyRequired(): boolean {
    return this.resolveProvider().requiresApiKey;
  }

  /**
   * Whether an endpoint (possibly the completion URL) needs an API key.
   * Used by the request client: local Ollama/LM Studio servers get requests
   * without an Authorization header.
   */
  providerRequiresApiKey(endpoint: string): boolean {
    return endpointRequiresApiKey(endpoint);
  }

  async getApiKey(endpoint?: string): Promise<string | undefined> {
    return this.keys.get(endpoint);
  }

  /** True when an API key is saved for the current endpoint. */
  async hasApiKey(): Promise<boolean> {
    try {
      return Boolean(await this.getApiKey());
    } catch {
      return false;
    }
  }

  /**
   * True when the current provider is ready to send requests: either a key
   * is saved, or the provider is a local server that needs no key.
   */
  async hasUsableApiKey(): Promise<boolean> {
    if (!this.isApiKeyRequired()) return true;
    return this.hasApiKey();
  }

  async setApiKey(key: string, endpoint: string): Promise<void> {
    await this.keys.set(key, endpoint);
  }

  /** Removes the key of the current endpoint (other providers keep theirs). */
  async clearApiKey(): Promise<void> {
    await this.keys.clear();
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.onDidChangeEmitter.dispose();
    this.onDidChangeSecretsEmitter.dispose();
  }
}
