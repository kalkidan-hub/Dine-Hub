import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const isTest = process.env.NODE_ENV === 'test';

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-do-not-use-in-production',
  jwtExpiresIn: '7d' as const,
  databasePath: isTest
    ? ':memory:'
    : process.env.DATABASE_PATH || path.join(__dirname, '../data/dinehub.db'),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  bcryptRounds: isTest ? 4 : 12,
  uploadsDir: isTest
    ? path.join(__dirname, '../test-uploads')
    : process.env.UPLOADS_DIR || path.join(__dirname, '../data/uploads'),
  maxImageSize: 5 * 1024 * 1024, // 5 MB
};

if (config.nodeEnv === 'production' && config.jwtSecret === 'dev-secret-do-not-use-in-production') {
  throw new Error('JWT_SECRET must be set in production');
}
