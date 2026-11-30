import { describe, expect, it } from 'vitest';
import {
  ApiKeyStore,
  apiKeySecretName,
  LEGACY_SECRET_API_KEY,
  type SecretStorageLike,
} from '../src/config/apiKeyStore';

/** In-memory SecretStorage fake. */
class FakeSecrets implements SecretStorageLike {
  readonly map = new Map<string, string>();

  async get(key: string): Promise<string | undefined> {
    return this.map.get(key);
  }

  async store(key: string, value: string): Promise<void> {
    this.map.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.map.delete(key);
  }
}

function storeFor(currentEndpoint: () => string, secrets = new FakeSecrets()): {
  store: ApiKeyStore;
  secrets: FakeSecrets;
} {
  return { store: new ApiKeyStore(secrets, currentEndpoint), secrets };
}

const DEEPSEEK = 'https://api.deepseek.com/chat/completions';
const OPENAI = 'https://api.openai.com/v1/chat/completions';

describe('ApiKeyStore', () => {
  it('saves and reads a key for one endpoint', async () => {
    const { store, secrets } = storeFor(() => DEEPSEEK);
    await store.set('  ds-key  ', DEEPSEEK);
    expect(await store.get()).toBe('ds-key'); // trims on save
    expect(secrets.map.get(apiKeySecretName(DEEPSEEK))).toBe('ds-key');
  });

  it('isolates keys of different providers', async () => {
    const { store, secrets } = storeFor(() => DEEPSEEK);
    await store.set('ds-key', DEEPSEEK);
    await store.set('oa-key', OPENAI);
    expect(apiKeySecretName(DEEPSEEK)).not.toBe(apiKeySecretName(OPENAI));
    expect(await store.get(DEEPSEEK)).toBe('ds-key');
    expect(await store.get(OPENAI)).toBe('oa-key');
    expect(secrets.map.get(apiKeySecretName(OPENAI))).toBe('oa-key');
  });

  it('switching providers never deletes the previous provider key', async () => {
    const { store, secrets } = storeFor(() => DEEPSEEK);
    await store.set('ds-key', DEEPSEEK);
    await store.set('oa-key', OPENAI);
    await store.clear(); // clears only the current (DeepSeek) endpoint
    expect(await store.get(DEEPSEEK)).toBeUndefined();
    expect(await store.get(OPENAI)).toBe('oa-key');
    expect(secrets.map.has(apiKeySecretName(OPENAI))).toBe(true);
  });

  it('migrates a legacy unscoped key to the current endpoint on first read', async () => {
    const { store, secrets } = storeFor(() => DEEPSEEK);
    secrets.map.set(LEGACY_SECRET_API_KEY, 'legacy-key');
    expect(await store.get()).toBe('legacy-key');
    expect(secrets.map.get(apiKeySecretName(DEEPSEEK))).toBe('legacy-key');
    expect(secrets.map.has(LEGACY_SECRET_API_KEY)).toBe(false);
  });

  it('never uses the legacy key for a non-current endpoint', async () => {
    const { store, secrets } = storeFor(() => DEEPSEEK);
    secrets.map.set(LEGACY_SECRET_API_KEY, 'legacy-key');
    expect(await store.get(OPENAI)).toBeUndefined();
    expect(secrets.map.has(LEGACY_SECRET_API_KEY)).toBe(true); // untouched
  });

  it('returns undefined for an invalid current base URL without throwing', async () => {
    const { store } = storeFor(() => {
      throw new Error('invalid base url');
    });
    await expect(store.get()).resolves.toBeUndefined();
    await expect(store.clear()).resolves.toBeUndefined();
  });

  it('clear removes the legacy entry even when the current endpoint is invalid', async () => {
    const { store, secrets } = storeFor(() => {
      throw new Error('invalid base url');
    });
    secrets.map.set(LEGACY_SECRET_API_KEY, 'legacy-key');
    await store.clear();
    expect(secrets.map.has(LEGACY_SECRET_API_KEY)).toBe(false);
  });
});
