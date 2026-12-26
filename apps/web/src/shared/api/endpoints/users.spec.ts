import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getProfile, updateProfile } from './users';

const fetchMock = vi.fn<typeof fetch>();
const sentMethods = () => fetchMock.mock.calls.map(([, init]) => init?.method);

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('localStorage', { getItem: () => 'token' });
});

afterEach(() => vi.unstubAllGlobals());

it('reads the profile only after a save in progress, so it is not stale', async () => {
  let finishSave: (response: Response) => void = () => undefined;
  fetchMock.mockReturnValueOnce(
    new Promise((resolve) => (finishSave = resolve)),
  );
  fetchMock.mockResolvedValueOnce(Response.json({ name: 'Maria' }));

  const saving = updateProfile({ name: 'Maria' });
  const reading = getProfile();
  await new Promise((resolve) => setTimeout(resolve));
  expect(sentMethods()).toEqual(['PATCH']);

  finishSave(Response.json({ name: 'Maria' }));
  await saving;
  await expect(reading).resolves.toEqual({ name: 'Maria' });
  expect(sentMethods()).toEqual(['PATCH', 'GET']);
});

it('gives up a hanging save, so it does not block reading the profile', async () => {
  const timeout = new AbortController();
  const timeoutSpy = vi
    .spyOn(AbortSignal, 'timeout')
    .mockReturnValue(timeout.signal);
  fetchMock.mockImplementationOnce(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Timed out', 'TimeoutError')),
        );
      }),
  );
  fetchMock.mockResolvedValueOnce(Response.json({ name: 'Anna' }));

  const saving = updateProfile({ name: 'Maria' });
  const reading = getProfile();
  timeout.abort();

  await expect(saving).rejects.toThrow('Timed out');
  await expect(reading).resolves.toEqual({ name: 'Anna' });
  timeoutSpy.mockRestore();
});

it('gives up reading a profile that never comes', async () => {
  const timeout = new AbortController();
  const timeoutSpy = vi
    .spyOn(AbortSignal, 'timeout')
    .mockReturnValue(timeout.signal);
  fetchMock.mockResolvedValueOnce(Response.json({ name: 'Anna' }));

  await getProfile(new AbortController().signal);
  const signal = fetchMock.mock.calls[0]?.[1]?.signal;
  expect(signal?.aborted).toBe(false);
  timeout.abort();
  expect(signal?.aborted).toBe(true);
  timeoutSpy.mockRestore();
});

it('reads the profile after a failed save', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('network error'));
  fetchMock.mockResolvedValueOnce(Response.json({ name: 'Anna' }));

  await expect(updateProfile({ name: 'Maria' })).rejects.toThrow();
  await expect(getProfile()).resolves.toEqual({ name: 'Anna' });
});
