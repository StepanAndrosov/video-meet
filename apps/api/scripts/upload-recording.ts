/**
 * Uploads a recording file through the API the way the web client does:
 * start → PUT the parts straight to the storage → complete. Registers a fresh
 * user and a meeting for it. With --api-pid it samples the resident memory of
 * the API process during the upload, to check that the file does not pass
 * through the API (NFR: under 50 MB of growth for a large file).
 *
 *   node scripts/upload-recording.ts <file> [--api http://localhost:3001]
 *     [--mime video/mp4] [--api-pid <pid>]
 *
 * Runs on Node 23.6+ (type stripping), no build step.
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { open, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';

const PARALLEL_PARTS = 4;
const ATTEMPTS_PER_PART = 3;

interface StartResponse {
  recording: { id: string };
  upload: {
    partSize: number;
    parts: { partNumber: number; url: string }[];
  };
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    api: { type: 'string', default: 'http://localhost:3001' },
    mime: { type: 'string', default: 'video/mp4' },
    'api-pid': { type: 'string' },
  },
});
const [filePath] = positionals;
if (!filePath) {
  console.error('Usage: node scripts/upload-recording.ts <file> [--api URL]');
  process.exit(1);
}
const api = values.api;
const apiPid = values['api-pid'];

async function call<T>(
  method: string,
  path: string,
  body?: unknown,
  token?: string,
): Promise<T> {
  const res = await fetch(`${api}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${method} ${path} → ${res.status} ${text}`);
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Resident memory of a process in MB, from `ps`. */
function rssMb(pid: string): number {
  const kb = execFileSync('ps', ['-o', 'rss=', '-p', pid], {
    encoding: 'utf8',
  });
  return Number(kb.trim()) / 1024;
}

const { size } = await stat(filePath);
const fileName = basename(filePath);

const { accessToken: token } = await call<{ accessToken: string }>(
  'POST',
  '/auth/register',
  { login: `upload-${randomUUID()}`, password: 'S3cret-password!' },
);
const { id: meetingId } = await call<{ id: string }>(
  'POST',
  '/meetings',
  {
    title: `Upload of ${fileName}`,
    date: new Date().toISOString(),
    participants: [],
  },
  token,
);

let peakRss = 0;
const baseRss = apiPid ? rssMb(apiPid) : 0;
const sampler = apiPid
  ? setInterval(() => {
      peakRss = Math.max(peakRss, rssMb(apiPid));
    }, 200)
  : undefined;

const started = Date.now();
const { recording, upload } = await call<StartResponse>(
  'POST',
  `/meetings/${meetingId}/recording`,
  { fileName, mimeType: values.mime, size },
  token,
);
console.log(
  `Meeting ${meetingId}, recording ${recording.id}: ${size} bytes in ${upload.parts.length} parts of ${upload.partSize}`,
);

const file = await open(filePath);
const etags: { partNumber: number; etag: string }[] = [];
let uploaded = 0;
const queue = [...upload.parts];

async function putPart({
  partNumber,
  url,
}: {
  partNumber: number;
  url: string;
}) {
  const start = (partNumber - 1) * upload.partSize;
  const length = Math.min(upload.partSize, size - start);
  const bytes = new Uint8Array(length);
  await file.read(bytes, 0, length, start);
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { method: 'PUT', body: bytes });
      if (!res.ok) {
        throw new Error(
          `part ${partNumber} → ${res.status} ${await res.text()}`,
        );
      }
      etags.push({ partNumber, etag: res.headers.get('etag') ?? '' });
      uploaded += length;
      process.stdout.write(`\r${((uploaded / size) * 100).toFixed(1)}%`);
      return;
    } catch (error) {
      if (attempt >= ATTEMPTS_PER_PART) {
        throw error;
      }
    }
  }
}

await Promise.all(
  Array.from({ length: PARALLEL_PARTS }, async () => {
    for (let part = queue.shift(); part; part = queue.shift()) {
      await putPart(part);
    }
  }),
);
await file.close();
process.stdout.write('\n');

const completed = await call<{ recording: { status: string; size: number } }>(
  'POST',
  `/meetings/${meetingId}/recording/complete`,
  { parts: etags },
  token,
);
clearInterval(sampler);

const seconds = (Date.now() - started) / 1000;
console.log(
  `Done in ${seconds.toFixed(1)} s: status ${completed.recording.status}, size ${completed.recording.size}`,
);
if (apiPid) {
  console.log(
    `API memory: ${baseRss.toFixed(1)} MB before, ${Math.max(peakRss, rssMb(apiPid)).toFixed(1)} MB at peak (+${(Math.max(peakRss, baseRss) - baseRss).toFixed(1)} MB)`,
  );
}
