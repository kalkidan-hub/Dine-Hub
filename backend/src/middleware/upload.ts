import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { config } from '../config';

const ALLOWED_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    ensureDir(config.uploadsDir);
    cb(null, config.uploadsDir);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const name = crypto.randomBytes(16).toString('hex') + ext;
    cb(null, name);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: config.maxImageSize },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIMES.includes(file.mimetype)) {
      cb(new Error('Only JPEG, PNG, WebP, and GIF images are allowed'));
      return;
    }
    cb(null, true);
  },
});

/** Delete a previously-uploaded file (ignores errors if already gone). */
export function deleteUpload(filename: string): void {
  const filepath = path.join(config.uploadsDir, filename);
  try {
    fs.unlinkSync(filepath);
  } catch {
    // already deleted or never existed — fine
  }
}
