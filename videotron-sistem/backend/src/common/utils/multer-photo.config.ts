import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { diskStorage } from 'multer';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import sharp from 'sharp';

export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // 5MB sesuai PRD v1.1
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

export function getUploadsRootDir(): string {
  return path.join(process.cwd(), 'uploads');
}

export function createPhotoMulterOptions(subFolder = 'tickets'): MulterOptions {
  return {
    storage: diskStorage({
      destination: (_req, _file, cb) => {
        const uploadPath = path.join(getUploadsRootDir(), subFolder);
        fs.mkdirSync(uploadPath, { recursive: true });
        cb(null, uploadPath);
      },
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        const uniqueName = `${Date.now()}-${randomUUID()}${ext}`;
        cb(null, uniqueName);
      },
    }),
    limits: {
      fileSize: MAX_PHOTO_SIZE_BYTES,
    },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const mime = file.mimetype.toLowerCase();

      if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(mime)) {
        return cb(
          new BadRequestException(
            'Format berkas ditolak. Hanya menerima foto berformat .jpg, .jpeg, atau .png (maksimal 5MB).',
          ),
          false,
        );
      }

      cb(null, true);
    },
  };
}

export function buildUploadedPhotoPath(
  filename: string,
  subFolder = 'tickets',
): string {
  return `/uploads/${subFolder}/${filename}`;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const DANGEROUS_HEADER_PREFIXES: Array<{ label: string; bytes: Buffer }> = [
  { label: 'PE/MZ executable', bytes: Buffer.from('MZ') },
  { label: 'ELF executable', bytes: Buffer.from([0x7f, 0x45, 0x4c, 0x46]) },
  { label: 'ZIP/JAR/DOCX archive', bytes: Buffer.from([0x50, 0x4b, 0x03, 0x04]) },
  { label: 'PDF document', bytes: Buffer.from('%PDF') },
  { label: 'Shell/script shebang', bytes: Buffer.from('#!') },
];
const SUSPICIOUS_PAYLOAD_REGEX =
  /<\?php|<script\b|<svg\b|<html\b|<iframe\b|onerror\s*=|onload\s*=|powershell|cmd\.exe|\beval\s*\(/i;

function deleteFileSafely(filePath: string | undefined): void {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors so original validation error is preserved
  }
}

function isValidPngBuffer(buffer: Buffer): boolean {
  if (buffer.length < 33) return false;
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return false;

  // First chunk must be IHDR at offset 12..16, followed by width (16..20) and height (20..24)
  const ihdrTag = buffer.subarray(12, 16).toString('ascii');
  if (ihdrTag !== 'IHDR') return false;

  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width === 0 || height === 0) return false;

  // Must contain an IEND chunk
  return buffer.includes(Buffer.from('IEND'));
}

function isValidJpegBuffer(buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  // SOI marker: FF D8 FF
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
    return false;
  }
  // EOI marker: FF D9 (usually at the very end, allow trailing padding/bytes within last 64 bytes)
  const tailStart = Math.max(0, buffer.length - 64);
  return buffer.subarray(tailStart).includes(Buffer.from([0xff, 0xd9]));
}

export async function assertValidUploadedImageFile(
  file?: Express.Multer.File,
): Promise<void> {
  if (!file) return;

  const reject = (message: string): never => {
    deleteFileSafely(file.path);
    throw new BadRequestException(message);
  };

  if (!file.path || !fs.existsSync(file.path)) {
    throw new BadRequestException('Berkas gambar yang diunggah tidak ditemukan di server.');
  }

  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    reject('Ekstensi berkas tidak diizinkan. Hanya .jpg, .jpeg, dan .png yang diterima.');
  }

  let buffer: Buffer;
  try {
    buffer = fs.readFileSync(file.path);
  } catch {
    reject('Gagal membaca berkas gambar yang diunggah.');
    return;
  }

  if (buffer.length < 12) {
    reject('Berkas gambar kosong atau rusak.');
  }

  for (const sig of DANGEROUS_HEADER_PREFIXES) {
    if (buffer.subarray(0, sig.bytes.length).equals(sig.bytes)) {
      reject(
        `Berkas ditolak: terdeteksi signature non-gambar (${sig.label}) yang disamarkan sebagai gambar.`,
      );
    }
  }

  if (ext === '.png') {
    if (!isValidPngBuffer(buffer)) {
      reject(
        'Berkas .png tidak valid: header biner atau struktur PNG (IHDR/IEND) tidak sesuai.',
      );
    }
  } else if (ext === '.jpg' || ext === '.jpeg') {
    if (!isValidJpegBuffer(buffer)) {
      reject(
        'Berkas .jpg/.jpeg tidak valid: signature SOI/EOI JPEG tidak ditemukan.',
      );
    }
  }

  // Scan decoded latin1 text for embedded script/malware polyglot payloads
  const rawText = buffer.toString('latin1');
  if (SUSPICIOUS_PAYLOAD_REGEX.test(rawText)) {
    reject(
      'Berkas ditolak: terdeteksi pola skrip atau payload berbahaya di dalam isi berkas.',
    );
  }

  // Re-encode with sharp to strip EXIF metadata (GPS, device info) and any trailing polyglot bytes
  try {
    const pipeline = sharp(buffer, { failOn: 'error' }).rotate();
    const sanitizedBuffer =
      ext === '.png'
        ? await pipeline.png({ compressionLevel: 9 }).toBuffer()
        : await pipeline.jpeg({ quality: 90 }).toBuffer();

    fs.writeFileSync(file.path, sanitizedBuffer);
    file.size = sanitizedBuffer.length;
  } catch {
    reject('Berkas gambar rusak atau tidak dapat diproses ulang dengan aman.');
  }
}
