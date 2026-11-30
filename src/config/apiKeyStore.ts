/**
 * API key management on top of VS Code SecretStorage.
 *
 * Keys are stored per normalized completion endpoint (each provider gets its
 * own secret name), so switching providers never overwrites or deletes
 * another provider's key. A legacy unscoped entry from development builds is
 * migrated to the endpoint-scoped name on first read of the active endpoint.
 *
 * This module is free of any `vscode` import so the key logic can be unit
 * tested with a plain in-memory fake.
 */
import { createHash } from 'node:crypto';

/** Structural subset of vscode.SecretStorage so the store stays testable. */
export interface SecretStorageLike {
  get(key: string): Thenable<string | undefined>;
  store(key: string, value: string): Thenable<void>;
  delete(key: string): Thenable<void>;
}

/** Legacy key name used by development builds before endpoint scoping. */
export const LEGACY_SECRET_API_KEY = 'markdownAiTranslator.apiKey';

/** SecretStorage name for the API key of one normalized completion endpoint. */
export function apiKeySecretName(endpoint: string): string {
  return `${LEGACY_SECRET_API_KEY}.${createHash('sha256').update(endpoint).digest('hex')}`;
}

export class ApiKeyStore {
  constructor(
    private readonly secrets: SecretStorageLike,
    /** Resolves the current completion endpoint; may throw for an invalid base URL. */
    private readonly resolveCurrentEndpoint: () => string,
  ) {}

  private name(endpoint: string): string {
    return apiKeySecretName(endpoint);
  }

  private tryCurrentEndpoint(): string | undefined {
    try {
      return this.resolveCurrentEndpoint();
    } catch {
      return undefined;
    }
  }

  /**
   * Returns the key for the given endpoint. Without an argument the current
   * configured endpoint is used. A missing key for the *active* endpoint
   * falls back to the legacy unscoped entry, which is then migrated to the
   * endpoint-scoped name. Explicit other-endpoint lookups never read the
   * legacy key, so switching providers cannot silently reuse another
   * provider's old key.
   */
  async get(endpoint?: string): Promise<string | undefined> {
    const explicit = endpoint !== undefined;
    const target = explicit ? (endpoint as string) : this.tryCurrentEndpoint();
    if (target === undefined) return undefined;

    const stored = await this.secrets.get(this.name(target));
    if (stored) return stored;

    const current = this.tryCurrentEndpoint();
    if (current !== undefined && target === current) {
      const legacy = await this.secrets.get(LEGACY_SECRET_API_KEY);
      if (legacy) {
        await this.secrets.store(this.name(target), legacy);
        await this.secrets.delete(LEGACY_SECRET_API_KEY);
        return legacy;
      }
    }
    return undefined;
  }

  /** Saves the key for one normalized completion endpoint. */
  async set(key: string, endpoint: string): Promise<void> {
    await this.secrets.store(this.name(endpoint), key.trim());
  }

  /**
   * Removes the key for one endpoint (defaults to the current one) and the
   * legacy unscoped entry. Keys of other endpoints are left untouched.
   */
  async clear(endpoint?: string): Promise<void> {
    const target = endpoint ?? this.tryCurrentEndpoint();
    if (target !== undefined) {
      await this.secrets.delete(this.name(target));
    }
    await this.secrets.delete(LEGACY_SECRET_API_KEY);
  }
}
