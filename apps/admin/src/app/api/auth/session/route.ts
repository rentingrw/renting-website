import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { verifyAdminToken } from '@/lib/verify-admin-token';

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get('admin_session')?.value;
  const payload = await verifyAdminToken(token);

  if (!token || !payload) {
    return NextResponse.json({ message: 'Not authenticated.' }, { status: 401 });
  }

  const email = typeof payload.email === 'string' ? payload.email : '';
  const role = typeof payload.role === 'string' ? payload.role : '';
  return NextResponse.json({ token, email, role });
}
