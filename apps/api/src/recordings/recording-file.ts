/** Extensions of the accepted files and the MIME types each may come with. */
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

export type FileTypeCheck =
  { ok: true; mimeType: string } | { ok: false; message: string };

/**
 * Checks the type of a recording by its extension and MIME type (FR-3).
 * Returns the MIME type without parameters, in lower case.
 */
export function checkFileType(
  fileName: string,
  mimeType: string,
): FileTypeCheck {
  const dot = fileName.lastIndexOf('.');
  const extension = dot > 0 ? fileName.slice(dot + 1).toLowerCase() : '';
  const accepted = ACCEPTED_TYPES[extension];
  const supported = `Supported: ${ACCEPTED_EXTENSIONS.join(', ')}`;
  if (!accepted) {
    return {
      ok: false,
      message: extension
        ? `Format .${extension} is not supported. ${supported}`
        : `The file name has no extension. ${supported}`,
    };
  }
  // `audio/webm;codecs=opus` → `audio/webm`
  const type = mimeType.split(';')[0].trim().toLowerCase();
  if (!accepted.includes(type)) {
    return {
      ok: false,
      message: `MIME type ${type || '(empty)'} does not match a .${extension} file`,
    };
  }
  return { ok: true, mimeType: type };
}

/** S3 limits: parts of at least 5 MiB (but the last), at most 10 000 parts. */
const MIN_PART_SIZE = 10 * 1024 * 1024;
const MAX_PARTS = 10_000;

export interface PartLayout {
  /** Bytes in each part; the last part holds the rest */
  partSize: number;
  partCount: number;
}

/**
 * How a file of `size` bytes is cut into multipart parts: 10 MiB parts, or
 * larger ones when 10 000 would not be enough. Start and complete both use it,
 * so the client has to upload exactly these parts.
 */
export function partLayout(size: number): PartLayout {
  const partSize = Math.max(MIN_PART_SIZE, Math.ceil(size / MAX_PARTS));
  return { partSize, partCount: Math.max(1, Math.ceil(size / partSize)) };
}

/** Number and size in bytes of every part of a file of `size` bytes. */
export function partSizes(
  size: number,
): { partNumber: number; size: number }[] {
  const { partSize, partCount } = partLayout(size);
  return Array.from({ length: partCount }, (_, i) => ({
    partNumber: i + 1,
    size: i < partCount - 1 ? partSize : size - partSize * (partCount - 1),
  }));
}
