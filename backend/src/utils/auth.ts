import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import type { AuthPayload, UserRole } from '../types';

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, config.bcryptRounds);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function signToken(payload: AuthPayload): string {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

export function verifyToken(token: string): AuthPayload {
  const decoded = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload & {
    userId: number;
    role: UserRole;
  };
  return { userId: decoded.userId, role: decoded.role };
}
