/**
 * "Configure AI Service" flow: provider QuickPick → API key input (when
 * required) → atomic settings write. All inputs are collected before
 * anything is written, so cancelling at any step leaves the previous
 * configuration untouched.
 *
 * This module is free of any `vscode` import; the extension host supplies
 * QuickPick/InputBox adapters, the settings writer and the key store, which
 * keeps the whole flow unit-testable with fakes.
 */
import { getProviderPreset, isCustomPreset, PROVIDER_PRESETS, type ProviderPreset } from './providers';
import { completionEndpoint } from '../translation/openaiProvider';

/** UI primitives used by the flow (backed by vscode.window in production). */
export interface FlowQuickPickItem {
  /** Stable id; must be unique within one pick. */
  id: string;
  label: string;
  description?: string;
  detail?: string;
  picked?: boolean;
}

export interface FlowInputBoxOptions {
  title?: string;
  prompt?: string;
  value?: string;
  placeHolder?: string;
  password?: boolean;
  ignoreFocusOut?: boolean;
  validateInput?(value: string): string | undefined;
}

export interface FlowUI {
  showQuickPick<T extends FlowQuickPickItem>(
    items: readonly T[],
    options: { title?: string; placeHolder?: string },
  ): Promise<T | undefined>;
  showInputBox(options: FlowInputBoxOptions): Promise<string | undefined>;
  showInformationMessage(message: string): Promise<void>;
  showErrorMessage(message: string): Promise<void>;
}

/** Settings writes performed at the end of a successful flow run. */
export interface ServiceSettingsWriter {
  updateProvider(id: string): Promise<void>;
  updateApiBaseUrl(baseUrl: string): Promise<void>;
  updateModel(model: string): Promise<void>;
}

/** Snapshot of the current service configuration used to preselect values. */
export interface ServiceState {
  providerId: string;
  baseUrl: string;
  model: string;
}

export type KeyAction = 'kept' | 'updated' | 'saved' | 'none';

export type ConfigureResult =
  | {
      kind: 'applied';
      preset: ProviderPreset;
      baseUrl: string;
      model: string;
      keyAction: KeyAction;
    }
  | { kind: 'cancelled' };

export interface ServiceConfiguratorDeps {
  ui: FlowUI;
  settings: ServiceSettingsWriter;
  readState(): ServiceState;
  /** Reads the saved key for one completion endpoint. */
  getApiKey(endpoint: string): Promise<string | undefined>;
  setApiKey(key: string, endpoint: string): Promise<void>;
  /** Called after a successful apply (e.g. to refresh sidebar state). */
  onApplied?(): void;
}

const INPUT_ATTEMPTS = 3;

export class ServiceConfigurator {
  constructor(private readonly deps: ServiceConfiguratorDeps) {}

  /**
   * Runs the interactive configuration flow. Returns `cancelled` — without
   * writing anything — when the user dismisses any step.
   */
  async run(): Promise<ConfigureResult> {
    const state = this.deps.readState();

    const choice = await this.deps.ui.showQuickPick<FlowQuickPickItem>(
      PROVIDER_PRESETS.map((p) => ({
        id: p.id,
        label: p.name,
        description: p.description,
        detail: this.providerDetail(p),
        picked: p.id === state.providerId,
      })),
      {
        title: 'Markdown AI Translator: Configure AI Service',
        placeHolder: 'Select your AI service provider',
      },
    );
    if (!choice) return { kind: 'cancelled' };
    const preset = getProviderPreset(choice.id);
    if (!preset) return { kind: 'cancelled' };

    // Base URL: preset value, or typed by the user for the Custom entry.
    let baseUrl: string;
    if (isCustomPreset(preset)) {
      const entered = await this.promptBaseUrl(state.baseUrl);
      if (entered === undefined) return { kind: 'cancelled' };
      baseUrl = entered;
    } else {
      baseUrl = preset.baseUrl;
    }

    // Model: preset default, or typed when the preset has none (local servers, Custom).
    let model: string;
    if (preset.defaultModel) {
      model = preset.defaultModel;
    } else {
      const entered = await this.promptModel(preset, state.model);
      if (entered === undefined) return { kind: 'cancelled' };
      model = entered;
    }

    // Validate the endpoint before touching anything.
    let endpoint: string;
    try {
      endpoint = completionEndpoint(baseUrl);
    } catch (err) {
      await this.deps.ui.showErrorMessage(err instanceof Error ? err.message : 'Enter a valid API base URL.');
      return { kind: 'cancelled' };
    }

    // API key. Local providers skip this step entirely.
    let keyAction: KeyAction = 'none';
    let newKey: string | undefined;
    if (preset.requiresApiKey) {
      const existing = await this.deps.getApiKey(endpoint);
      if (existing) {
        const action = await this.deps.ui.showQuickPick<FlowQuickPickItem>(
          [
            {
              id: 'keep',
              label: 'Keep the existing API key',
              description: 'Leave the key saved for this provider unchanged.',
              picked: true,
            },
            {
              id: 'update',
              label: 'Enter a new API key',
              description: 'Replace the saved key for this provider.',
            },
          ],
          {
            title: `API key for ${preset.name}`,
            placeHolder: 'An API key is already saved for this provider.',
          },
        );
        if (!action) return { kind: 'cancelled' };
        if (action.id === 'update') {
          newKey = await this.promptApiKey();
          if (newKey === undefined) return { kind: 'cancelled' };
          keyAction = 'updated';
        } else {
          keyAction = 'kept';
        }
      } else {
        newKey = await this.promptApiKey();
        if (newKey === undefined) return { kind: 'cancelled' };
        keyAction = 'saved';
      }
    }

    // Commit. The key is stored first: if a settings write fails afterwards,
    // the previous provider configuration stays intact and only an unused
    // (endpoint-scoped) key was added — no working setup is broken.
    if (newKey !== undefined) {
      await this.deps.setApiKey(newKey, endpoint);
    }
    await this.deps.settings.updateProvider(preset.id);
    await this.deps.settings.updateApiBaseUrl(baseUrl);
    await this.deps.settings.updateModel(model);

    this.deps.onApplied?.();
    return { kind: 'applied', preset, baseUrl, model, keyAction };
  }

  private providerDetail(preset: ProviderPreset): string {
    const keyNote = preset.requiresApiKey ? 'requires an API key' : 'no API key required';
    if (isCustomPreset(preset)) return keyNote;
    const model = preset.defaultModel ? ` · ${preset.defaultModel}` : '';
    return `${preset.baseUrl}${model} · ${keyNote}`;
  }

  private async promptApiKey(): Promise<string | undefined> {
    for (let attempt = 0; attempt < INPUT_ATTEMPTS; attempt++) {
      const key = await this.deps.ui.showInputBox({
        title: 'Markdown AI Translator: API Key',
        prompt: 'Paste your API key. It is stored in VS Code SecretStorage and never written to settings.',
        password: true,
        ignoreFocusOut: true,
        placeHolder: 'sk-…',
      });
      if (key === undefined) return undefined;
      const trimmed = key.trim();
      if (trimmed) return trimmed;
      await this.deps.ui.showErrorMessage('API key cannot be empty.');
    }
    return undefined;
  }

  private async promptBaseUrl(current: string): Promise<string | undefined> {
    for (let attempt = 0; attempt < INPUT_ATTEMPTS; attempt++) {
      const value = await this.deps.ui.showInputBox({
        title: 'Markdown AI Translator: Custom API Base URL',
        prompt: 'Any OpenAI-compatible Chat Completions base URL, e.g. https://api.example.com/v1',
        value: current,
        placeHolder: 'https://…',
        ignoreFocusOut: true,
        validateInput: (v) => {
          try {
            completionEndpoint(v);
            return undefined;
          } catch {
            return 'Enter a valid HTTPS URL (HTTP is allowed only for localhost).';
          }
        },
      });
      if (value === undefined) return undefined;
      const trimmed = value.trim();
      if (trimmed) return trimmed;
      await this.deps.ui.showErrorMessage('Base URL cannot be empty.');
    }
    return undefined;
  }

  private async promptModel(preset: ProviderPreset, current: string): Promise<string | undefined> {
    const isLocal = !preset.requiresApiKey;
    for (let attempt = 0; attempt < INPUT_ATTEMPTS; attempt++) {
      const value = await this.deps.ui.showInputBox({
        title: `Markdown AI Translator: Model for ${preset.name}`,
        prompt: isLocal
          ? 'Enter the model available on your local server, e.g. the Ollama model tag.'
          : 'Enter the model name for this endpoint.',
        value: isCustomPreset(preset) ? current : '',
        placeHolder: isLocal ? 'e.g. llama3.2' : preset.defaultModel || 'model-name',
        ignoreFocusOut: true,
      });
      if (value === undefined) return undefined;
      const trimmed = value.trim();
      if (trimmed) return trimmed;
      await this.deps.ui.showErrorMessage('Model name cannot be empty.');
    }
    return undefined;
  }
}
