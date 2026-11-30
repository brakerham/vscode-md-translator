/**
 * Lightweight connection test for the configured provider. Sends a tiny
 * "ping" Chat Completions request (no Markdown content, capped output) so
 * users can verify their provider, key and model without spending tokens on
 * real translation work.
 *
 * Free of any `vscode` import so it can be unit tested with a fake fetch.
 */
import { completionEndpoint } from './openaiProvider';

export interface ConnectionTestOptions {
  baseUrl: string;
  model: string;
  /** Omitted for local providers; the Authorization header is then not sent. */
  apiKey?: string;
  timeoutMs: number;
  /** Injectable fetch for tests. Defaults to global fetch. */
  fetchImpl?: typeof fetch;
}

export type ConnectionTestResult =
  | { ok: true; status: number; message: string }
  | {
      ok: false;
      kind: 'auth' | 'config' | 'http' | 'network' | 'timeout';
      status?: number;
      message: string;
    };

const PING_PROMPT = 'Reply with exactly: OK';
/** Keeps the test request cheap: ~10 output tokens at most. */
const MAX_TOKENS = 8;

export async function testConnection(options: ConnectionTestOptions): Promise<ConnectionTestResult> {
  let url: string;
  try {
    url = completionEndpoint(options.baseUrl);
  } catch (err) {
    return { ok: false, kind: 'config', message: err instanceof Error ? err.message : 'Enter a valid API base URL.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.apiKey) headers.Authorization = `Bearer ${options.apiKey}`;

  const fetchImpl = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: options.model,
        messages: [{ role: 'user', content: PING_PROMPT }],
        max_tokens: MAX_TOKENS,
        stream: false,
        temperature: 0,
      }),
      signal: controller.signal,
      redirect: 'error',
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (response.status === 401 || response.status === 403) {
        return {
          ok: false,
          kind: 'auth',
          status: response.status,
          message: `Authentication failed (HTTP ${response.status}). Check the API key for this provider.`,
        };
      }
      if (response.status === 404) {
        return {
          ok: false,
          kind: 'config',
          status: response.status,
          message: 'Endpoint not found (HTTP 404). Check the API base URL.',
        };
      }
      return {
        ok: false,
        kind: 'http',
        status: response.status,
        message: `The provider returned HTTP ${response.status}. Check the model name and the endpoint.`,
      };
    }
    // A 2xx means the endpoint accepted the request; skip the response body.
    await response.body?.cancel();
    return {
      ok: true,
      status: response.status,
      message: 'Connection successful: the provider accepted a test request.',
    };
  } catch (err) {
    if (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError')) {
      return { ok: false, kind: 'timeout', message: `No response within ${options.timeoutMs} ms.` };
    }
    return {
      ok: false,
      kind: 'network',
      message: 'Could not reach the endpoint. Check the base URL, the network and your firewall.',
    };
  } finally {
    clearTimeout(timer);
  }
}
