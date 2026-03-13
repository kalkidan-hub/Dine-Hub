import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import multer from 'multer';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  // Multer errors (file too large, wrong type, etc.)
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'File too large (max 5 MB)' });
      return;
    }
    res.status(400).json({ error: err.message });
    return;
  }

  // Custom multer filter errors come through as plain Error
  if (err instanceof Error && err.message.includes('Only JPEG')) {
    res.status(400).json({ error: err.message });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
    });
    return;
  }

  if (err instanceof Error) {
    // SQLite constraint errors
    if (err.message.includes('UNIQUE constraint failed')) {
      res.status(409).json({ error: 'Resource already exists' });
      return;
    }
    if (err.message.includes('FOREIGN KEY constraint failed')) {
      res.status(400).json({ error: 'Referenced resource does not exist' });
      return;
    }
    if (err.message.includes('CHECK constraint failed')) {
      res.status(400).json({ error: 'Invalid data: constraint violation' });
      return;
    }

    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
    return;
  }

  console.error('Unknown error:', err);
  res.status(500).json({ error: 'Internal server error' });
}
