export const MAX_AUDIO_BYTES = 20 * 1024 * 1024; // 20 MB
export const MIN_AUDIO_BYTES = 256;

export interface ValidatedAudioBuffer {
  buffer: Buffer;
  mimeType: string;
  byteLength: number;
}

const ALLOWED_MIME_PREFIXES = [
  'audio/webm',
  'audio/ogg',
  'application/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/flac',
  'video/webm', // MediaRecorder sometimes emits video/webm for audio-only WebM containers
];

function detectAudioMimeByMagicBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;

  // WebM / Matroska EBML header: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return 'audio/webm';
  }

  // Ogg container: "OggS"
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') {
    return 'audio/ogg';
  }

  // RIFF WAVE: "RIFF" ... "WAVE"
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return 'audio/wav';
  }

  // FLAC: "fLaC"
  if (buf.subarray(0, 4).toString('ascii') === 'fLaC') {
    return 'audio/flac';
  }

  // MP3 with ID3 tag
  if (buf.subarray(0, 3).toString('ascii') === 'ID3') {
    return 'audio/mp3';
  }

  // Raw AAC ADTS frame sync: 0xFFF with layer bits == 00 ((byte1 & 0xF6) === 0xF0)
  if (buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0) {
    return 'audio/aac';
  }

  // Raw MP3 MPEG-1/2 Layer III frame sync (layer bits == 01, i.e. (byte1 & 0x06) === 0x02)
  if (buf[0] === 0xff && (buf[1] & 0xe6) === 0xe2) {
    return 'audio/mp3';
  }

  // MP4 / M4A container: bytes 4..7 == "ftyp"
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return 'audio/mp4';
  }

  return null;
}

export function validateAudioUpload(
  file: Express.Multer.File | undefined
): ValidatedAudioBuffer {
  if (!file || !file.buffer) {
    throw new AudioValidationError('No audio file was provided.');
  }

  if (file.size < MIN_AUDIO_BYTES || file.buffer.length < MIN_AUDIO_BYTES) {
    throw new AudioValidationError(
      'Recording is empty or too short. Please record at least 1 second of speech.'
    );
  }

  if (file.size > MAX_AUDIO_BYTES || file.buffer.length > MAX_AUDIO_BYTES) {
    throw new AudioValidationError(
      'Audio file exceeds the 20 MB upload limit. Please split very long recordings.'
    );
  }

  const clientMime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
  const magicMime = detectAudioMimeByMagicBytes(file.buffer);

  if (!magicMime) {
    throw new AudioValidationError(
      'Unsupported or corrupted audio format. Please upload WebM, WAV, MP3, OGG, M4A, or FLAC audio.'
    );
  }

  if (clientMime && !ALLOWED_MIME_PREFIXES.includes(clientMime)) {
    throw new AudioValidationError(`Unsupported audio MIME type: ${clientMime}`);
  }

  return {
    buffer: file.buffer,
    mimeType: magicMime,
    byteLength: file.buffer.length,
  };
}

export class AudioValidationError extends Error {
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'AudioValidationError';
  }
}
