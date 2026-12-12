import { Prisma } from '@prisma/client';
import { HttpError } from '../../lib/http-error.js';
import { prisma } from '../../lib/prisma.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import { hashPassword, verifyPassword } from './password.js';

// Used when the email doesn't exist, so login takes about as long either way.
const DUMMY_HASH = hashPassword('not-a-real-password');

export async function registerUser({ email, password }: RegisterInput) {
  const passwordHash = await hashPassword(password);
  try {
    return await prisma.user.create({
      data: { email, passwordHash },
      select: { id: true, email: true },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new HttpError(409, 'Email already registered');
    }
    throw err;
  }
}

export async function authenticateUser({ email, password }: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email } });
  const hash = user?.passwordHash ?? (await DUMMY_HASH);
  const ok = await verifyPassword(hash, password);
  if (!user || !ok) {
    throw new HttpError(401, 'Invalid email or password');
  }
  return { id: user.id, email: user.email };
}