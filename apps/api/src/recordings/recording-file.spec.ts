import { checkFileType, partLayout, partSizes } from './recording-file.js';

const MiB = 1024 * 1024;

describe('checkFileType', () => {
  it.each([
    ['Встреча.mp4', 'video/mp4'],
    ['call.WEBM', 'audio/webm;codecs=opus'],
    ['call.mov', 'video/quicktime'],
    ['call.mp3', 'audio/mpeg'],
    ['call.m4a', 'audio/x-m4a'],
    ['call.wav', 'audio/wav'],
    ['call.ogg', 'audio/ogg'],
  ])('accepts %s as %s', (fileName, mimeType) => {
    expect(checkFileType(fileName, mimeType)).toEqual({
      ok: true,
      mimeType: mimeType.split(';')[0],
    });
  });

  it('normalizes the MIME type', () => {
    expect(checkFileType('a.mp4', ' Video/MP4 ; foo=bar')).toEqual({
      ok: true,
      mimeType: 'video/mp4',
    });
  });

  it('rejects an unsupported extension with the list of formats', () => {
    expect(checkFileType('call.avi', 'video/x-msvideo')).toEqual({
      ok: false,
      message:
        'Format .avi is not supported. Supported: mp4, webm, mov, mp3, m4a, wav, ogg',
    });
  });

  it('rejects a file without an extension', () => {
    expect(checkFileType('mp4', 'video/mp4')).toMatchObject({ ok: false });
    expect(checkFileType('.mp4', 'video/mp4')).toMatchObject({ ok: false });
  });

  it('rejects a MIME type that does not match the extension', () => {
    expect(checkFileType('report.mp4', 'application/pdf')).toEqual({
      ok: false,
      message: 'MIME type application/pdf does not match a .mp4 file',
    });
  });
});

describe('partLayout', () => {
  it('uploads a small file as one part', () => {
    expect(partLayout(1)).toEqual({ partSize: 10 * MiB, partCount: 1 });
    expect(partLayout(10 * MiB)).toEqual({ partSize: 10 * MiB, partCount: 1 });
  });

  it('cuts a file into 10 MiB parts', () => {
    expect(partLayout(10 * MiB + 1)).toEqual({
      partSize: 10 * MiB,
      partCount: 2,
    });
    expect(partLayout(2 * 1024 * MiB)).toEqual({
      partSize: 10 * MiB,
      partCount: 205,
    });
  });

  it('makes parts larger rather than exceed 10 000 of them', () => {
    const { partSize, partCount } = partLayout(200 * 1024 * MiB);

    expect(partCount).toBeLessThanOrEqual(10_000);
    expect(partSize * partCount).toBeGreaterThanOrEqual(200 * 1024 * MiB);
  });
});

describe('partSizes', () => {
  it('gives every part its size, the rest to the last one', () => {
    expect(partSizes(21 * MiB + 5)).toEqual([
      { partNumber: 1, size: 10 * MiB },
      { partNumber: 2, size: 10 * MiB },
      { partNumber: 3, size: MiB + 5 },
    ]);
  });

  it('gives a whole last part when the size divides evenly', () => {
    expect(partSizes(20 * MiB).map((p) => p.size)).toEqual([
      10 * MiB,
      10 * MiB,
    ]);
    expect(partSizes(1)).toEqual([{ partNumber: 1, size: 1 }]);
  });
});
