import { afterEach, describe, expect, it, vi } from 'vitest';
import { request } from './client';

function stubResponse(response: Response) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
}

function brokenBody() {
  return new ReadableStream({
    start: (controller) => controller.error(new TypeError('network error')),
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('request', () => {
  it('returns the parsed body', async () => {
    stubResponse(Response.json({ id: '1' }));

    await expect(request('/x', {})).resolves.toEqual({ id: '1' });
  });

  it('returns null for a successful response without a body', async () => {
    stubResponse(new Response(null, { status: 204 }));

    await expect(request('/x', {})).resolves.toBeNull();
  });

  it('fails when the connection drops while the body is read', async () => {
    stubResponse(new Response(brokenBody()));

    await expect(request('/x', {})).rejects.toThrow('network error');
  });

  it('keeps the status of an error whose body cannot be read', async () => {
    stubResponse(new Response(brokenBody(), { status: 401 }));

    await expect(request('/x', {})).rejects.toMatchObject({ status: 401 });
  });
});
