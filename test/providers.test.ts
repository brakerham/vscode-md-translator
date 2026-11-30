import { describe, expect, it } from 'vitest';
import {
  CUSTOM_PROVIDER_ID,
  endpointRequiresApiKey,
  getProviderPreset,
  matchProviderByBaseUrl,
  normalizeBaseUrlForMatch,
  PROVIDER_PRESETS,
  resolveProviderPreset,
} from '../src/config/providers';

const EXPECTED_IDS = [
  'openai',
  'deepseek',
  'kimi-cn',
  'kimi-intl',
  'aliyun-bailian',
  'siliconflow',
  'openrouter',
  'ollama',
  'lmstudio',
  'custom',
];

describe('provider presets', () => {
  it('declares exactly the expected provider ids, each unique', () => {
    expect(PROVIDER_PRESETS.map((p) => p.id).sort()).toEqual([...EXPECTED_IDS].sort());
    expect(new Set(PROVIDER_PRESETS.map((p) => p.id)).size).toBe(PROVIDER_PRESETS.length);
  });

  it('gives every preset a non-empty name and description', () => {
    for (const preset of PROVIDER_PRESETS) {
      expect(preset.name.trim()).not.toBe('');
      expect(preset.description.trim()).not.toBe('');
    }
  });

  it('uses parseable http(s) base URLs except for the Custom preset', () => {
    for (const preset of PROVIDER_PRESETS) {
      if (preset.id === CUSTOM_PROVIDER_ID) {
        expect(preset.baseUrl).toBe('');
        continue;
      }
      const url = new URL(preset.baseUrl);
      expect(['http:', 'https:']).toContain(url.protocol);
    }
  });

  it('maps the built-in base URLs of the task specification onto the right providers', () => {
    const expected: Array<[string, string]> = [
      ['https://api.openai.com/v1', 'openai'],
      ['https://api.deepseek.com', 'deepseek'],
      ['https://api.moonshot.cn/v1', 'kimi-cn'],
      ['https://api.moonshot.ai/v1', 'kimi-intl'],
      ['https://dashscope.aliyuncs.com/compatible-mode/v1', 'aliyun-bailian'],
      ['https://api.siliconflow.cn/v1', 'siliconflow'],
      ['https://openrouter.ai/api/v1', 'openrouter'],
      ['http://127.0.0.1:11434/v1', 'ollama'],
      ['http://127.0.0.1:1234/v1', 'lmstudio'],
    ];
    for (const [baseUrl, id] of expected) {
      expect(matchProviderByBaseUrl(baseUrl)?.id, baseUrl).toBe(id);
    }
  });

  it('requires an API key for remote providers but not for local servers', () => {
    for (const preset of PROVIDER_PRESETS) {
      if (preset.id === 'ollama' || preset.id === 'lmstudio') {
        expect(preset.requiresApiKey).toBe(false);
        expect(preset.baseUrl.startsWith('http://127.0.0.1:')).toBe(true);
      } else {
        expect(preset.requiresApiKey).toBe(true);
      }
    }
  });

  it('ships a current, non-empty default model for remote providers only', () => {
    for (const preset of PROVIDER_PRESETS) {
      if (preset.id === CUSTOM_PROVIDER_ID || !preset.requiresApiKey) {
        expect(preset.defaultModel).toBe('');
      } else {
        expect(preset.defaultModel.trim()).not.toBe('');
      }
    }
  });

  it('does not use retired model ids as defaults', () => {
    const models = PROVIDER_PRESETS.map((p) => p.defaultModel).filter(Boolean);
    expect(models).not.toContain('gpt-4o-mini');
    expect(models).not.toContain('deepseek-chat');
    expect(models).not.toContain('moonshot-v1-8k');
  });

  it('returns undefined for unknown ids and the preset for known ids', () => {
    expect(getProviderPreset('openai')?.name).toBe('OpenAI');
    expect(getProviderPreset('does-not-exist')).toBeUndefined();
    expect(getProviderPreset(undefined)).toBeUndefined();
  });
});

describe('provider matching by base URL', () => {
  it('normalizes trailing slashes, default ports and the /chat/completions suffix', () => {
    expect(normalizeBaseUrlForMatch('https://api.openai.com/v1/')).toBe('https://api.openai.com/v1');
    expect(normalizeBaseUrlForMatch('https://api.openai.com:443/v1')).toBe('https://api.openai.com/v1');
    expect(normalizeBaseUrlForMatch('https://api.openai.com/v1/chat/completions')).toBe(
      'https://api.openai.com/v1',
    );
    expect(normalizeBaseUrlForMatch('not a url')).toBeUndefined();
    expect(normalizeBaseUrlForMatch('ftp://api.example.com')).toBeUndefined();
  });

  it('matches legacy variants with or without a trailing /v1', () => {
    expect(matchProviderByBaseUrl('https://api.deepseek.com/v1')?.id).toBe('deepseek');
    expect(matchProviderByBaseUrl('https://api.openai.com')?.id).toBe('openai');
    expect(matchProviderByBaseUrl('http://127.0.0.1:11434')?.id).toBe('ollama');
  });

  it('does not match a foreign host or a foreign port to a local preset', () => {
    expect(matchProviderByBaseUrl('http://localhost:11434/v1')).toBeUndefined();
    expect(matchProviderByBaseUrl('http://127.0.0.1:9999/v1')).toBeUndefined();
  });

  it('leaves unknown URLs unmatched', () => {
    expect(matchProviderByBaseUrl('https://api.example.com/v1')).toBeUndefined();
    expect(matchProviderByBaseUrl('https://my.openai.example.com/v1')).toBeUndefined();
    expect(matchProviderByBaseUrl('')).toBeUndefined();
  });

  it('resolves unmatched URLs to the Custom preset', () => {
    const custom = resolveProviderPreset('https://api.example.com/v1');
    expect(custom.id).toBe(CUSTOM_PROVIDER_ID);
    expect(resolveProviderPreset('https://api.deepseek.com').id).toBe('deepseek');
  });

  it('reports the key requirement for completion endpoints', () => {
    expect(endpointRequiresApiKey('https://api.deepseek.com/chat/completions')).toBe(true);
    expect(endpointRequiresApiKey('http://127.0.0.1:11434/v1/chat/completions')).toBe(false);
    expect(endpointRequiresApiKey('https://unknown.example.com/chat/completions')).toBe(true);
  });
});
