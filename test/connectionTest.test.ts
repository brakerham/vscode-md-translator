import { describe, expect, it, vi } from 'vitest';
import { testConnection } from '../src/translation/connectionTest';

function jsonResponse(status = 200): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content: 'OK' } }] }), { status });
}

describe('testConnection', () => {
  it('sends a tiny ping request and reports success on 2xx', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse(200));
    const result = await testConnection({
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-5.6-mini',
      apiKey: 'test-key',
      timeoutMs: 5000,
      fetchImpl,
    });
    expect(result).toMatchObject({ ok: true, status: 200 });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect(init?.method).toBe('POST');
    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer test-key');
    expect(headers['Content-Type']).toBe('application/json');

    // Lightweight: no document content, capped output, no JSON-mode flag.
    const body = JSON.parse((init?.body ?? '') as string) as Record<string, unknown>;
    expect(body.model).toBe('gpt-5.6-mini');
    expect(body.max_tokens).toBeLessThanOrEqual(8);
    expect('response_format' in body).toBe(false);
    const content = (body.messages as Array<{ content: string }>)[0].content;
    expect(content.length).toBeLessThan(40);
    expect(content).not.toContain('# Hello');
  });

  it('omits the Authorization header when no API key is given (local servers)', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse(200));
    const result = await testConnection({
      baseUrl: 'http://127.0.0.1:11434/v1',
      model: 'llama3.2',
      timeoutMs: 5000,
      fetchImpl,
    });
    expect(result.ok).toBe(true);
    const init = fetchImpl.mock.calls[0][1] ?? {};
    const headers = (init.headers ?? {}) as Record<string, string>;
    expect('Authorization' in headers).toBe(false);
  });

  it('reports authentication failures without leaking the key', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse(401));
    const result = await testConnection({
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-5.6-mini',
      apiKey: 'super-secret-key',
      timeoutMs: 5000,
      fetchImpl,
    });
    expect(result).toMatchObject({ ok: false, kind: 'auth', status: 401 });
    if (!result.ok) expect(result.message).not.toContain('super-secret-key');
  });

  it('reports a 404 as an endpoint configuration problem', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse(404));
    const result = await testConnection({
      baseUrl: 'https://api.example.com/v1',
      model: 'm',
      timeoutMs: 5000,
      fetchImpl,
    });
    expect(result).toMatchObject({ ok: false, kind: 'config', status: 404 });
  });

  it('reports other HTTP statuses generically', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse(500));
    const result = await testConnection({
      baseUrl: 'https://api.example.com/v1',
      model: 'm',
      timeoutMs: 5000,
      fetchImpl,
    });
    expect(result).toMatchObject({ ok: false, kind: 'http', status: 500 });
  });

  it('reports unreachable endpoints as a network problem', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      throw new TypeError('fetch failed');
    });
    const result = await testConnection({
      baseUrl: 'https://api.example.com/v1',
      model: 'm',
      timeoutMs: 5000,
      fetchImpl,
    });
    expect(result).toMatchObject({ ok: false, kind: 'network' });
    if (!result.ok) expect(result.message).not.toContain('fetch failed');
  });

  it('reports timeouts separately from network errors', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (_input: RequestInfo | URL, init?: RequestInit) => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError');
      return jsonResponse(200);
    });
    const result = await testConnection({
      baseUrl: 'https://api.example.com/v1',
      model: 'm',
      timeoutMs: 25,
      fetchImpl,
    });
    expect(result).toMatchObject({ ok: false, kind: 'timeout' });
  });

  it('rejects an invalid base URL as a configuration problem without any request', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => jsonResponse(200));
    const result = await testConnection({
      baseUrl: 'not a url',
      model: 'm',
      timeoutMs: 5000,
      fetchImpl,
    });
    expect(result).toMatchObject({ ok: false, kind: 'config' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
