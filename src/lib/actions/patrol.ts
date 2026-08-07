'use server';

import { db } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { getUserById } from './auth';
import { delCachePattern, publishEvent } from '@/lib/redis';

export async function logPatrolScanAction(data: {
  userId: string;
  checkpointCode: string;
  latitude: number;
  longitude: number;
}) {
  try {
    const user = await getUserById(data.userId);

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

    const patrolLog = await db.patrolLog.create({
      data: {
        shiftId: activeShift.id,
        userId: user.id,
        checkpointId: checkpoint.id,
        latitude: data.latitude,
        longitude: data.longitude,
      },
    });

    // Invalidar caché de estadísticas y estado de guardias
    await delCachePattern('dashboard:*');
    await delCachePattern('guards:*');

    // Publicar evento en tiempo real
    await publishEvent('SCAN_LOGGED', {
      user: { id: user.id, name: user.name },
      checkpoint: { id: checkpoint.id, name: checkpoint.name },
      latitude: data.latitude,
      longitude: data.longitude,
      scannedAt: patrolLog.scannedAt,
    });

    revalidatePath('/admin');
    revalidatePath('/guard');
    return { success: true, log: patrolLog, checkpointName: checkpoint.name };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al registrar escaneo.';
    return { success: false, error: message };
  }
}

export async function getActiveShiftAction(userId: string) {
  try {
    const shift = await db.shift.findFirst({
      where: { userId, status: 'ACTIVE' },
      include: { patrolLogs: { orderBy: { scannedAt: 'desc' }, take: 1 } },
    });
    return { success: true, shift };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener turno activo';
    return { success: false, error: message, shift: null };
  }
}

export async function startShiftAction(userId: string) {
  try {
    const user = await getUserById(userId);
    const existing = await db.shift.findFirst({ where: { userId: user.id, status: 'ACTIVE' } });
    if (existing) {
      return { success: false, error: 'Ya tienes un turno activo', shift: existing };
    }
    const shift = await db.shift.create({ data: { userId: user.id, status: 'ACTIVE' } });
    
    await delCachePattern('dashboard:*');
    await delCachePattern('guards:*');
    await publishEvent('SHIFT_CHANGED', { userId: user.id, action: 'START', shiftId: shift.id });

    revalidatePath('/admin');
    revalidatePath('/guard');
    return { success: true, shift };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al iniciar turno';
    return { success: false, error: message };
  }
}

export async function endShiftAction(userId: string) {
  try {
    const user = await getUserById(userId);
    const activeShift = await db.shift.findFirst({
      where: { userId: user.id, status: 'ACTIVE' },
    });

    if (!activeShift) {
      return { success: false, error: 'No hay turno activo para finalizar' };
    }

    await db.shift.update({
      where: { id: activeShift.id },
      data: { status: 'COMPLETED', endTime: new Date() },
    });

    await delCachePattern('dashboard:*');
    await delCachePattern('guards:*');
    await publishEvent('SHIFT_CHANGED', { userId: user.id, action: 'END', shiftId: activeShift.id });

    revalidatePath('/admin');
    revalidatePath('/guard');
    return { success: true };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al finalizar turno';
    return { success: false, error: message };
  }
}

export async function getShiftsAction(filter: { status?: string; userId?: string } = {}) {
  try {
    const where: { status?: string; userId?: string } = {};
    if (filter.status) where.status = filter.status;
    if (filter.userId) where.userId = filter.userId;

    const shifts = await db.shift.findMany({
      where,
      orderBy: { startTime: 'desc' },
      include: { user: true, patrolLogs: { include: { checkpoint: true } } },
    });
    return { success: true, shifts };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener turnos';
    return { success: false, error: message, shifts: [] };
  }
}

export async function getGuardLocationAction(userId: string) {
  try {
    const log = await db.patrolLog.findFirst({
      where: { userId },
      orderBy: { scannedAt: 'desc' },
    });
    return { success: true, location: log ? { lat: log.latitude, lng: log.longitude, time: log.scannedAt } : null };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener ubicación';
    return { success: false, error: message };
  }
}
