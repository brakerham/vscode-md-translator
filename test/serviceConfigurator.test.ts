import { describe, expect, it, vi } from 'vitest';
import {
  ServiceConfigurator,
  type ConfigureResult,
  type FlowInputBoxOptions,
  type FlowQuickPickItem,
  type FlowUI,
  type ServiceSettingsWriter,
  type ServiceState,
} from '../src/config/serviceConfigurator';

const OPENAI_ENDPOINT = 'https://api.openai.com/v1/chat/completions';
const DEEPSEEK_ENDPOINT = 'https://api.deepseek.com/chat/completions';

/** Scripted UI: answers are consumed in call order. */
class FakeUI implements FlowUI {
  pickAnswers: Array<FlowQuickPickItem | undefined> = [];
  inputAnswers: Array<string | undefined> = [];
  readonly pickCalls: FlowQuickPickItem[][] = [];
  readonly inputCalls: FlowInputBoxOptions[] = [];
  readonly errors: string[] = [];
  readonly infos: string[] = [];

  async showQuickPick<T extends FlowQuickPickItem>(
    items: readonly T[],
    _options: { title?: string; placeHolder?: string },
  ): Promise<T | undefined> {
    this.pickCalls.push([...items]);
    return this.pickAnswers.shift() as T | undefined;
  }

  async showInputBox(options: FlowInputBoxOptions): Promise<string | undefined> {
    this.inputCalls.push(options);
    return this.inputAnswers.shift();
  }

  async showInformationMessage(message: string): Promise<void> {
    this.infos.push(message);
  }

  async showErrorMessage(message: string): Promise<void> {
    this.errors.push(message);
  }
}

class FakeSettings implements ServiceSettingsWriter {
  provider?: string;
  baseUrl?: string;
  model?: string;
  readonly calls: string[] = [];

  async updateProvider(id: string): Promise<void> {
    this.calls.push(`provider:${id}`);
    this.provider = id;
  }

  async updateApiBaseUrl(baseUrl: string): Promise<void> {
    this.calls.push(`baseUrl:${baseUrl}`);
    this.baseUrl = baseUrl;
  }

  async updateModel(model: string): Promise<void> {
    this.calls.push(`model:${model}`);
    this.model = model;
  }
}

function pick(id: string): FlowQuickPickItem {
  return { id, label: id };
}

function setup(initial: Partial<ServiceState> = {}, keys: Record<string, string> = {}) {
  const ui = new FakeUI();
  const settings = new FakeSettings();
  const keyStore = new Map<string, string>(Object.entries(keys));
  const onApplied = vi.fn();
  const configurator = new ServiceConfigurator({
    ui,
    settings,
    readState: () => ({
      providerId: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-5.6-mini',
      ...initial,
    }),
    getApiKey: async (endpoint) => keyStore.get(endpoint),
    setApiKey: async (key, endpoint) => {
      keyStore.set(endpoint, key);
    },
    onApplied,
  });
  return { ui, settings, keyStore, onApplied, configurator };
}

describe('ServiceConfigurator', () => {
  it('configures a built-in provider end-to-end: preset URL, default model and saved key', async () => {
    const { ui, settings, keyStore, onApplied, configurator } = setup();
    ui.pickAnswers = [pick('deepseek')];
    ui.inputAnswers = ['ds-key-123'];

    const result = (await configurator.run()) as Extract<ConfigureResult, { kind: 'applied' }>;
    expect(result.kind).toBe('applied');
    expect(result.preset.id).toBe('deepseek');
    expect(result.baseUrl).toBe('https://api.deepseek.com');
    expect(result.model).toBe('deepseek-flash');
    expect(result.keyAction).toBe('saved');

    expect(settings.provider).toBe('deepseek');
    expect(settings.baseUrl).toBe('https://api.deepseek.com');
    expect(settings.model).toBe('deepseek-flash');
    expect(keyStore.get(DEEPSEEK_ENDPOINT)).toBe('ds-key-123');
    expect(onApplied).toHaveBeenCalledOnce();

    // Exactly one key prompt (no base URL or model prompts for presets).
    expect(ui.inputCalls).toHaveLength(1);
    expect(ui.inputCalls[0].password).toBe(true);
  });

  it('keeps an existing key for the selected provider when the user chooses Keep', async () => {
    const { ui, settings, keyStore, configurator } = setup(
      { providerId: 'deepseek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash' },
      { [DEEPSEEK_ENDPOINT]: 'existing-key' },
    );
    ui.pickAnswers = [pick('deepseek'), pick('keep')];

    const result = (await configurator.run()) as Extract<ConfigureResult, { kind: 'applied' }>;
    expect(result.kind).toBe('applied');
    expect(result.keyAction).toBe('kept');
    expect(settings.baseUrl).toBe('https://api.deepseek.com');
    expect(keyStore.get(DEEPSEEK_ENDPOINT)).toBe('existing-key');
    expect(ui.inputCalls).toHaveLength(0); // no key input box opened
  });

  it('updates the key when the user chooses a new one', async () => {
    const { ui, keyStore, configurator } = setup(
      { providerId: 'deepseek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash' },
      { [DEEPSEEK_ENDPOINT]: 'existing-key' },
    );
    ui.pickAnswers = [pick('deepseek'), pick('update')];
    ui.inputAnswers = ['brand-new-key'];

    const result = (await configurator.run()) as Extract<ConfigureResult, { kind: 'applied' }>;
    expect(result.keyAction).toBe('updated');
    expect(keyStore.get(DEEPSEEK_ENDPOINT)).toBe('brand-new-key');
  });

  it('cancelling at the provider pick writes nothing at all', async () => {
    const { ui, settings, keyStore, onApplied, configurator } = setup();
    ui.pickAnswers = [undefined];

    const result = await configurator.run();
    expect(result.kind).toBe('cancelled');
    expect(settings.calls).toEqual([]);
    expect(keyStore.size).toBe(0);
    expect(onApplied).not.toHaveBeenCalled();
  });

  it('cancelling at the API key input leaves the previous configuration untouched', async () => {
    const { ui, settings, keyStore, configurator } = setup();
    ui.pickAnswers = [pick('deepseek')];
    ui.inputAnswers = [undefined];

    const result = await configurator.run();
    expect(result.kind).toBe('cancelled');
    expect(settings.calls).toEqual([]);
    expect(keyStore.size).toBe(0);
  });

  it('cancelling the keep/update choice for an existing key writes nothing', async () => {
    const { ui, settings, configurator } = setup(
      { providerId: 'deepseek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash' },
      { [DEEPSEEK_ENDPOINT]: 'existing-key' },
    );
    ui.pickAnswers = [pick('deepseek'), undefined];

    expect((await configurator.run()).kind).toBe('cancelled');
    expect(settings.calls).toEqual([]);
  });

  it('configures a local provider (Ollama) with a typed model and no API key at all', async () => {
    const { ui, settings, keyStore, configurator } = setup();
    ui.pickAnswers = [pick('ollama')];
    ui.inputAnswers = ['llama3.2'];

    const result = (await configurator.run()) as Extract<ConfigureResult, { kind: 'applied' }>;
    expect(result.kind).toBe('applied');
    expect(result.preset.requiresApiKey).toBe(false);
    expect(result.model).toBe('llama3.2');
    expect(result.keyAction).toBe('none');
    expect(settings.provider).toBe('ollama');
    expect(settings.baseUrl).toBe('http://127.0.0.1:11434/v1');
    expect(keyStore.size).toBe(0);
    expect(ui.inputCalls).toHaveLength(1); // model prompt only
    expect(ui.inputCalls[0].password).not.toBe(true);
  });

  it('configures a Custom provider from typed base URL, model and key', async () => {
    const { ui, settings, keyStore, configurator } = setup();
    ui.pickAnswers = [pick('custom')];
    ui.inputAnswers = ['https://api.example.com/v1', 'custom-model', 'custom-key'];

    const result = (await configurator.run()) as Extract<ConfigureResult, { kind: 'applied' }>;
    expect(result.kind).toBe('applied');
    expect(result.preset.id).toBe('custom');
    expect(result.baseUrl).toBe('https://api.example.com/v1');
    expect(result.model).toBe('custom-model');
    expect(result.keyAction).toBe('saved');
    expect(settings.provider).toBe('custom');
    expect(settings.baseUrl).toBe('https://api.example.com/v1');
    expect(settings.model).toBe('custom-model');
    expect(keyStore.get('https://api.example.com/v1/chat/completions')).toBe('custom-key');
  });

  it('rejects an invalid Custom base URL without writing anything', async () => {
    const { ui, settings, keyStore, configurator } = setup();
    ui.pickAnswers = [pick('custom')];
    ui.inputAnswers = ['not a url', 'custom-model', 'custom-key'];

    const result = await configurator.run();
    expect(result.kind).toBe('cancelled');
    expect(ui.errors.some((e) => e.includes('valid API base URL'))).toBe(true);
    expect(settings.calls).toEqual([]);
    expect(keyStore.size).toBe(0);
  });

  it('re-asks for the key after an empty input and accepts the next one', async () => {
    const { ui, keyStore, configurator } = setup();
    ui.pickAnswers = [pick('deepseek')];
    ui.inputAnswers = ['   ', 'final-key'];

    const result = (await configurator.run()) as Extract<ConfigureResult, { kind: 'applied' }>;
    expect(result.kind).toBe('applied');
    expect(keyStore.get(DEEPSEEK_ENDPOINT)).toBe('final-key');
    expect(ui.errors.some((e) => e.includes('empty'))).toBe(true);
  });

  it('switching providers keeps the previous provider key in storage', async () => {
    const { ui, keyStore, configurator } = setup(
      { providerId: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-5.6-mini' },
      { [OPENAI_ENDPOINT]: 'openai-key' },
    );
    ui.pickAnswers = [pick('deepseek')];
    ui.inputAnswers = ['ds-key'];

    const result = await configurator.run();
    expect(result.kind).toBe('applied');
    expect(keyStore.get(OPENAI_ENDPOINT)).toBe('openai-key');
    expect(keyStore.get(DEEPSEEK_ENDPOINT)).toBe('ds-key');
  });

  it('never exposes the saved key value in QuickPick items', async () => {
    const { ui, configurator } = setup(
      { providerId: 'deepseek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash' },
      { [DEEPSEEK_ENDPOINT]: 'super-secret-key' },
    );
    ui.pickAnswers = [pick('deepseek'), pick('keep')];
    await configurator.run();
    const serialized = JSON.stringify(ui.pickCalls);
    expect(serialized).not.toContain('super-secret-key');
  });
});
