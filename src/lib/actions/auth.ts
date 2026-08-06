'use server';

import { db } from '@/lib/db';
import { verifyPassword, signJwt, verifyJwt, setAuthCookie, clearAuthCookie, getAuthCookie } from '@/lib/auth';

export async function getUserById(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
  });
  if (!user) {
    throw new Error('User not found');
  }
  return user;
}

export async function loginAction(data: {
  email?: string;
  password?: string;
  pin?: string;
}) {
  try {
    let user;
    if (data.email && data.password) {
      user = await db.user.findUnique({
        where: { email: data.email },
      });
      if (!user || !(await verifyPassword(data.password, user.passwordHash || ''))) {
        return { success: false, error: 'Credenciales inválidas' };
      }
    } else if (data.pin) {
      user = await db.user.findFirst({
        where: { pin: data.pin },
      });
      if (!user) {
        return { success: false, error: 'PIN inválido' };
      }
    } else {
      return { success: false, error: 'Se requiere email/contraseña o PIN' };
    }

    const token = signJwt({
      id: user.id,
      role: user.role,
      email: user.email,
    });

    await setAuthCookie(token);
    const redirectUrl = user.role === 'ADMIN' ? '/admin' : '/guard';
    return { success: true, redirectUrl };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al iniciar sesión';
    return { success: false, error: message };
  }
}

export async function logoutAction() {
  await clearAuthCookie();
  return { success: true, redirectUrl: '/login' };
}

export async function validateSessionAction() {
  try {
    const token = await getAuthCookie();
    if (!token) {
      return { success: false };
    }
    const payload = verifyJwt(token);
    if (!payload) {
      return { success: false };
    }
    const user = await getUserById(payload.id);
    return { success: true, user: { id: user.id, name: user.name, role: user.role, email: user.email } };
  } catch (_error: unknown) {
    return { success: false };
  }
}

export async function getCurrentUserAction() {
  try {
    const result = await validateSessionAction();
    if (result.success) {
      return { success: true, user: result.user };
    }
    return { success: false };
  } catch (_error: unknown) {
    return { success: false, error: 'Error al validar sesión' };
  }
}
