'use server';

import { db } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { hashPassword, verifyPassword, signJwt, verifyJwt, setAuthCookie, clearAuthCookie, getAuthCookie } from '@/lib/auth';

// Helper to get user by id (no auto creation)
async function getUserById(userId: string) {
  const user = await db.user.findUnique({
    where: { id: userId },
  });
  if (!user) {
    throw new Error('User not found');
  }
  return user;
}

// --- ACCIONES DE AUTENTICACIÓN ---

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

    // Create JWT
    const token = signJwt({
      id: user.id,
      role: user.role,
      email: user.email,
    });

    // Set auth cookie and return the redirect target to the client
    await setAuthCookie(token);
    const redirectUrl = user.role === 'ADMIN' ? '/admin' : '/guard';
    return { success: true, redirectUrl };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al iniciar sesión' };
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
  } catch (error) {
    return { success: false };
  }
}

// Helper to get current user from token (server side)
export async function getCurrentUserAction() {
  try {
    const result = await validateSessionAction();
    if (result.success) {
      return { success: true, user: result.user };
    }
    return { success: false };
  } catch (error) {
    return { success: false, error: 'Error al validar sesión' };
  }
}

// --- ACCIONES DE GUARDIA (updated to use getUserById) ---

export async function logPatrolScanAction(data: {
  userId: string;
  checkpointCode: string;
  latitude: number;
  longitude: number;
}) {
  try {
    const user = await getUserById(data.userId); // throws if not found

    // 1. Buscar o crear checkpoint por código QR
    let checkpoint = await db.checkpoint.findUnique({
      where: { code: data.checkpointCode },
    });

    if (!checkpoint) {
      checkpoint = await db.checkpoint.create({
        data: {
          code: data.checkpointCode,
          name: `Checkpoint ${data.checkpointCode}`,
          latitude: data.latitude,
          longitude: data.longitude,
        },
      });
    }

    // 2. Buscar turno activo del guardia o crear uno
    let activeShift = await db.shift.findFirst({
      where: { userId: user.id, status: 'ACTIVE' },
    });

    if (!activeShift) {
      activeShift = await db.shift.create({
        data: {
          userId: user.id,
          status: 'ACTIVE',
        },
      });
    }

    // 3. Registrar log de patrulla
    const patrolLog = await db.patrolLog.create({
      data: {
        shiftId: activeShift.id,
        userId: user.id,
        checkpointId: checkpoint.id,
        latitude: data.latitude,
        longitude: data.longitude,
      },
    });

    revalidatePath('/admin');
    revalidatePath('/guard');
    return { success: true, log: patrolLog, checkpointName: checkpoint.name };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al registrar escaneo.' };
  }
}

export async function createIncidentAction(data: {
  userId: string;
  title: string;
  description: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  latitude?: number;
  longitude?: number;
}) {
  try {
    const user = await getUserById(data.userId);

    const incident = await db.incident.create({
      data: {
        userId: user.id,
        title: data.title,
        description: data.description,
        severity: data.severity,
        latitude: data.latitude,
        longitude: data.longitude,
      },
    });

    revalidatePath('/admin');
    return { success: true, incident };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al reportar incidencia.' };
  }
}

export async function logAssetTransferAction(data: {
  userId: string;
  assetSerialNumber: string;
  action: 'CHECK_IN' | 'CHECK_OUT';
  signatureBase64: string;
}) {
  try {
    const user = await getUserById(data.userId);

    // Buscar o crear activo
    let asset = await db.asset.findUnique({
      where: { serialNumber: data.assetSerialNumber },
    });

    if (!asset) {
      asset = await db.asset.create({
        data: {
          name: `Equipo ${data.assetSerialNumber}`,
          serialNumber: data.assetSerialNumber,
          category: 'Equipo General',
          status: data.action === 'CHECK_OUT' ? 'ASSIGNED' : 'AVAILABLE',
        },
      });
    } else {
      await db.asset.update({
        where: { id: asset.id },
        data: {
          status: data.action === 'CHECK_OUT' ? 'ASSIGNED' : 'AVAILABLE',
        },
      });
    }

    const assetLog = await db.assetLog.create({
      data: {
        assetId: asset.id,
        userId: user.id,
        action: data.action,
        signature: data.signatureBase64,
      },
    });

    revalidatePath('/admin');
    return { success: true, assetLog };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al registrar entrega de activo.' };
  }
}

// --- CONSULTAS DIRECTIVAS (ADMIN) ---

export async function getAdminDashboardData() {
  try {
    const [
      activeGuardsCount,
      completedShiftsCount,
      openIncidentsCount,
      totalScansCount,
      recentPatrolLogs,
      recentIncidents,
    ] = await Promise.all([
      db.shift.count({ where: { status: 'ACTIVE' } }),
      db.shift.count({ where: { status: 'COMPLETED' } }),
      db.incident.count(),
      db.patrolLog.count(),
      db.patrolLog.findMany({
        take: 10,
        orderBy: { scannedAt: 'desc' },
        include: { user: true, checkpoint: true },
      }),
      db.incident.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: { user: true },
      }),
    ]);

    return {
      activeGuardsCount,
      completedShiftsCount,
      openIncidentsCount,
      totalScansCount,
      recentPatrolLogs,
      recentIncidents,
    };
  } catch (error) {
    return {
      activeGuardsCount: 0,
      completedShiftsCount: 0,
      openIncidentsCount: 0,
      totalScansCount: 0,
      recentPatrolLogs: [],
      recentIncidents: [],
    };
  }
}

// --- LISTADO DE GUARDIAS CON ESTADO (usado por el panel de admin) ---

export async function getGuardsWithStatus() {
  try {
    const guards = await db.user.findMany({
      where: { role: 'GUARD' },
      include: {
        shifts: { where: { status: 'ACTIVE' }, take: 1 },
        patrolLogs: { orderBy: { scannedAt: 'desc' }, take: 1 },
      },
    });

    const result = guards.map((g) => ({
      id: g.id,
      name: g.name,
      email: g.email,
      isOnDuty: g.shifts.length > 0,
      lastKnownLocation: g.patrolLogs[0]
        ? { latitude: g.patrolLogs[0].latitude, longitude: g.patrolLogs[0].longitude }
        : null,
      lastKnownLocationTime: g.patrolLogs[0]?.scannedAt ?? null,
    }));

    return { success: true, guards: result };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Error al obtener guardias',
      guards: [],
    };
  }
}