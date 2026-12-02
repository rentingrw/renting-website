import { jwtVerify, type JWTPayload } from 'jose';

export async function verifyAdminToken(token: string | undefined | null): Promise<JWTPayload | null> {
  if (!token) return null;

  const secret = process.env.ADMIN_JWT_SECRET;
  if (!secret) return null;

  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret));
    if (payload.role !== 'admin') return null;
    return payload;
  } catch {
    return null;
  }
}
