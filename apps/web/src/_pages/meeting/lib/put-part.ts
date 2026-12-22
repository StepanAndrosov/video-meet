/** A part `PUT` that failed for good: network error or storage refusal. */
export class PartUploadError extends Error {
  constructor(
    readonly partNumber: number,
    message: string,
  ) {
    super(message);
    this.name = 'PartUploadError';
  }
}

/** Times a failed part is sent again (NFR: up to 3 retries). */
export const PART_RETRIES = 3;
const RETRY_DELAYS_MS = [1_000, 2_000, 4_000];

function abortError(): DOMException {
  return new DOMException('The upload was cancelled', 'AbortError');
}

/**
 * Sends one part with `XMLHttpRequest`, since `fetch` reports no upload
 * progress, and resolves with the `ETag` the storage answered with (the
 * bucket's CORS exposes it).
 */
function putOnce(
  url: string,
  body: Blob,
  partNumber: number,
  onProgress: (loaded: number) => void,
  signal: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }
    const xhr = new XMLHttpRequest();
    const onAbort = () => xhr.abort();
    signal.addEventListener('abort', onAbort, { once: true });
    const settle = () => signal.removeEventListener('abort', onAbort);

    xhr.open('PUT', url);
    xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onload = () => {
      settle();
      const etag = xhr.getResponseHeader('ETag');
      if (xhr.status >= 200 && xhr.status < 300 && etag) {
        onProgress(body.size);
        resolve(etag);
      } else {
        reject(
          new PartUploadError(
            partNumber,
            `The storage answered ${xhr.status} to part ${partNumber}`,
          ),
        );
      }
    };
    xhr.onerror = () => {
      settle();
      reject(new PartUploadError(partNumber, `Part ${partNumber} failed`));
    };
    xhr.onabort = () => {
      settle();
      reject(abortError());
    };
    xhr.send(body);
  });
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Sends a part to its presigned URL, again up to `PART_RETRIES` times after a
 * failure, and resolves with its `ETag`. `onProgress` gets the bytes of this
 * part sent so far (back to 0 on a retry). Rejects with an `AbortError` once
 * `signal` aborts.
 */
export async function putPart(
  url: string,
  body: Blob,
  partNumber: number,
  onProgress: (loaded: number) => void,
  signal: AbortSignal,
): Promise<string> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await putOnce(url, body, partNumber, onProgress, signal);
    } catch (error) {
      if (signal.aborted || attempt >= PART_RETRIES) throw error;
      onProgress(0);
      await wait(RETRY_DELAYS_MS[attempt], signal);
    }
  }
}
