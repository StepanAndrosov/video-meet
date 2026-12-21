/**
 * Extensions of the accepted recordings and the MIME types each may come
 * with: keep in sync with `ACCEPTED_TYPES` in
 * apps/api/src/recordings/recording-file.ts (FR-3).
 */
const ACCEPTED_TYPES: Readonly<Record<string, readonly string[]>> = {
  mp4: ['video/mp4'],
  webm: ['video/webm', 'audio/webm'],
  mov: ['video/quicktime'],
  mp3: ['audio/mpeg', 'audio/mp3'],
  m4a: ['audio/mp4', 'audio/x-m4a', 'audio/m4a'],
  wav: ['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave'],
  ogg: ['audio/ogg', 'video/ogg', 'application/ogg'],
};

export const ACCEPTED_EXTENSIONS = Object.keys(ACCEPTED_TYPES);

/** `accept` of the file input: the extensions and their MIME types. */
export const ACCEPT_ATTRIBUTE = [
  ...ACCEPTED_EXTENSIONS.map((extension) => `.${extension}`),
  ...new Set(Object.values(ACCEPTED_TYPES).flat()),
].join(',');

export type RecordingFileCheck =
  { ok: true; mimeType: string } | { ok: false; message: string };

/**
 * Checks a chosen file before anything is sent (FR-3, FR-4): the extension,
 * the MIME type that goes with it and the size. The API checks the same
 * (`checkFileType` and `RECORDING_MAX_SIZE_BYTES`) and answers `400`.
 */
export function checkRecordingFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
  maxSize: number,
): RecordingFileCheck {
  const supported = `Supported: ${ACCEPTED_EXTENSIONS.join(', ')}.`;
  const dot = file.name.lastIndexOf('.');
  const extension = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : '';
  const accepted = ACCEPTED_TYPES[extension];
  if (!accepted) {
    return {
      ok: false,
      message: extension
        ? `Format .${extension} is not supported. ${supported}`
        : `The file name has no extension. ${supported}`,
    };
  }

  // Some systems give no MIME type for media files: take the extension's own
  const type = file.type.split(';')[0].trim().toLowerCase() || accepted[0];
  if (!accepted.includes(type)) {
    return {
      ok: false,
      message: `The file type (${type}) does not match a .${extension} file. ${supported}`,
    };
  }

  if (file.size === 0) {
    return { ok: false, message: 'The file is empty.' };
  }
  if (file.size > maxSize) {
    return {
      ok: false,
      message: `The file is too large. The limit is ${formatLimit(maxSize)}.`,
    };
  }
  return { ok: true, mimeType: type };
}

/** The limit as people say it: 2 GB rather than 2 048 MB. */
export function formatLimit(bytes: number): string {
  const units = ['bytes', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${Number(value.toFixed(1))} ${units[unit]}`;
}
