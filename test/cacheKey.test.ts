import { describe, expect, it } from 'vitest';
import { cacheKeyFor } from '../src/translation/prompts';
import type { ProviderContext } from '../src/translation/types';

const ctx: ProviderContext = {
  systemPrompt: 'Translate from {sourceLanguage} to {targetLanguage}.',
  sourceLanguage: 'en',
  targetLanguage: 'zh',
  model: 'deepseek-flash',
  temperature: 0.3,
};

describe('cacheKeyFor provider isolation', () => {
  it('never reuses cache entries across providers (different base URLs)', () => {
    const deepseek = cacheKeyFor('Same sentence', { ...ctx, apiBaseUrl: 'https://api.deepseek.com' }, 'paragraph');
    const openai = cacheKeyFor(
      'Same sentence',
      { ...ctx, apiBaseUrl: 'https://api.openai.com/v1', model: 'gpt-5.6-mini' },
      'paragraph',
    );
    expect(deepseek).not.toBe(openai);
  });

  it('never reuses cache entries across models of the same provider', () => {
    const flash = cacheKeyFor('Same sentence', { ...ctx, model: 'deepseek-flash' }, 'paragraph');
    const pro = cacheKeyFor('Same sentence', { ...ctx, model: 'deepseek-v4-pro' }, 'paragraph');
    expect(flash).not.toBe(pro);
  });

  it('is stable for the same provider configuration', () => {
    expect(cacheKeyFor('Same sentence', ctx, 'paragraph')).toBe(cacheKeyFor('Same sentence', ctx, 'paragraph'));
  });
});
