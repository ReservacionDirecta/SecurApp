'use server';

import { db } from '@/lib/db';
import { revalidatePath } from 'next/cache';

// Helper para garantizar que el usuario exista en la base de datos antes de enlazar llaves foráneas
async function ensureUserExists(userId: string, name = 'Anthony Leon', email = 'anthony.leon@secureapp.com') {
  let user = await db.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    user = await db.user.create({
      data: {
        id: userId,
        name,
        email,
        role: 'GUARD',
      },
    });
  }
  return user;
}

// --- ACCIONES DE GUARDIA ---

export async function logPatrolScanAction(data: {
  userId: string;
  checkpointCode: string;
  latitude: number;
  longitude: number;
}) {
  try {
    const user = await ensureUserExists(data.userId);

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
    const user = await ensureUserExists(data.userId);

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
    const user = await ensureUserExists(data.userId);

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
    const [activeGuardsCount, completedShiftsCount, openIncidentsCount, totalScansCount, recentPatrolLogs, recentIncidents] =
      await Promise.all([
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
