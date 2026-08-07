'use server';

import { db } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { hashPassword } from '@/lib/auth';
import { getCache, setCache, delCachePattern } from '@/lib/redis';

export async function getAdminDashboardData() {
  const cacheKey = 'dashboard:stats';
  const cached = await getCache<any>(cacheKey);
  if (cached) {
    return cached;
  }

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

    const result = {
      activeGuardsCount,
      completedShiftsCount,
      openIncidentsCount,
      totalScansCount,
      recentPatrolLogs,
      recentIncidents,
    };

    await setCache(cacheKey, result, 30); // Cache 30 segundos
    return result;
  } catch (_error: unknown) {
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

export async function getGuardDetailsAction(guardId: string) {
  try {
    const guard = await db.user.findUnique({
      where: { id: guardId },
      include: {
        shifts: { orderBy: { startTime: 'desc' }, take: 10, include: { patrolLogs: { include: { checkpoint: true } } } },
        patrolLogs: { orderBy: { scannedAt: 'desc' }, take: 20, include: { checkpoint: true } },
        incidents: { orderBy: { createdAt: 'desc' }, take: 20 },
        assetLogs: { orderBy: { createdAt: 'desc' }, take: 20, include: { asset: true } },
      },
    });

    if (!guard) {
      return { success: false, error: 'Guardia no encontrado' };
    }

    return { success: true, guard };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener detalles';
    return { success: false, error: message };
  }
}

export async function getGuardsWithStatus() {
  const cacheKey = 'guards:status';
  const cached = await getCache<any>(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const guards = await db.user.findMany({
      include: {
        shifts: { where: { status: 'ACTIVE' }, take: 1 },
        patrolLogs: { orderBy: { scannedAt: 'desc' }, take: 1 },
      },
    });

    const resultGuards = guards.map((g) => ({
      id: g.id,
      name: g.name,
      email: g.email,
      role: g.role,
      fotocheckUrl: g.fotocheckUrl,
      isOnDuty: g.shifts.length > 0,
      lastKnownLocation: g.patrolLogs[0]
        ? { latitude: g.patrolLogs[0].latitude, longitude: g.patrolLogs[0].longitude }
        : null,
      lastKnownLocationTime: g.patrolLogs[0]?.scannedAt ?? null,
    }));

    const response = { success: true, guards: resultGuards };
    await setCache(cacheKey, response, 15); // Cache 15 segundos
    return response;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener guardias';
    return {
      success: false,
      error: message,
      guards: [],
    };
  }
}

export async function getPropertiesAction() {
  const cacheKey = 'properties:all';
  const cached = await getCache<any>(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const properties = await db.property.findMany({
      orderBy: { createdAt: 'desc' },
      include: { checkpoints: { orderBy: { createdAt: 'desc' } } },
    });
    const response = { success: true, properties };
    await setCache(cacheKey, response, 600); // 10 minutos
    return response;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener propiedades';
    return { success: false, error: message, properties: [] };
  }
}

export async function getPropertyAction(id: string) {
  try {
    const property = await db.property.findUnique({
      where: { id },
      include: { checkpoints: { orderBy: { createdAt: 'desc' } } },
    });
    if (!property) return { success: false, error: 'Propiedad no encontrada' };
    return { success: true, property };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener propiedad';
    return { success: false, error: message };
  }
}

export async function createPropertyAction(data: {
  name: string;
  description?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
}) {
  try {
    const property = await db.property.create({ data });
    await delCachePattern('properties:*');
    revalidatePath('/admin');
    return { success: true, property };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al crear propiedad';
    return { success: false, error: message };
  }
}

export async function updatePropertyAction(id: string, data: {
  name?: string;
  description?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
}) {
  try {
    const property = await db.property.update({ where: { id }, data });
    await delCachePattern('properties:*');
    revalidatePath('/admin');
    return { success: true, property };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al actualizar propiedad';
    return { success: false, error: message };
  }
}

export async function deletePropertyAction(id: string) {
  try {
    await db.checkpoint.updateMany({ where: { propertyId: id }, data: { propertyId: null } });
    await db.property.delete({ where: { id } });
    await delCachePattern('properties:*');
    await delCachePattern('checkpoints:*');
    revalidatePath('/admin');
    return { success: true };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al eliminar propiedad';
    return { success: false, error: message };
  }
}

export async function getCheckpointsAction() {
  const cacheKey = 'checkpoints:all';
  const cached = await getCache<any>(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const checkpoints = await db.checkpoint.findMany({
      orderBy: { createdAt: 'desc' },
      include: { patrolLogs: { orderBy: { scannedAt: 'desc' }, take: 1 } },
    });
    const response = { success: true, checkpoints };
    await setCache(cacheKey, response, 600); // 10 minutos
    return response;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener checkpoints';
    return { success: false, error: message, checkpoints: [] };
  }
}

export async function createCheckpointAction(data: {
  code: string;
  name: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  propertyId?: string;
}) {
  try {
    const existing = await db.checkpoint.findUnique({ where: { code: data.code } });
    if (existing) return { success: false, error: 'Ya existe un checkpoint con ese código' };
    const checkpoint = await db.checkpoint.create({ data });
    await delCachePattern('checkpoints:*');
    await delCachePattern('properties:*');
    revalidatePath('/admin');
    return { success: true, checkpoint };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al crear checkpoint';
    return { success: false, error: message };
  }
}

export async function updateCheckpointAction(id: string, data: {
  code?: string;
  name?: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  propertyId?: string | null;
}) {
  try {
    if (data.code) {
      const existing = await db.checkpoint.findFirst({ where: { code: data.code, NOT: { id } } });
      if (existing) return { success: false, error: 'Ya existe otro checkpoint con ese código' };
    }
    const checkpoint = await db.checkpoint.update({ where: { id }, data });
    await delCachePattern('checkpoints:*');
    await delCachePattern('properties:*');
    revalidatePath('/admin');
    return { success: true, checkpoint };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al actualizar checkpoint';
    return { success: false, error: message };
  }
}

export async function deleteCheckpointAction(id: string) {
  try {
    await db.checkpoint.delete({ where: { id } });
    await delCachePattern('checkpoints:*');
    await delCachePattern('properties:*');
    revalidatePath('/admin');
    return { success: true };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al eliminar checkpoint';
    return { success: false, error: message };
  }
}

export async function linkCheckpointToPropertyAction(checkpointId: string, propertyId: string | null) {
  try {
    const checkpoint = await db.checkpoint.update({
      where: { id: checkpointId },
      data: { propertyId },
    });
    await delCachePattern('checkpoints:*');
    await delCachePattern('properties:*');
    revalidatePath('/admin');
    return { success: true, checkpoint };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al vincular checkpoint';
    return { success: false, error: message };
  }
}

export async function createGuardAction(data: {
  email: string;
  name: string;
  password?: string;
  pin?: string;
  role?: string;
  fotocheckUrl?: string;
}) {
  try {
    const existing = await db.user.findUnique({ where: { email: data.email } });
    if (existing) return { success: false, error: 'Ya existe un usuario con ese email' };
    const passwordHash = data.password ? await hashPassword(data.password) : null;
    const user = await db.user.create({
      data: {
        email: data.email,
        name: data.name,
        role: data.role || 'GUARD',
        passwordHash,
        pin: data.pin || null,
        fotocheckUrl: data.fotocheckUrl || null,
      },
    });
    await delCachePattern('guards:*');
    revalidatePath('/admin');
    return { success: true, user };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al crear guardia';
    return { success: false, error: message };
  }
}

export async function updateGuardAction(id: string, data: {
  email?: string;
  name?: string;
  password?: string;
  pin?: string;
  role?: string;
  fotocheckUrl?: string;
}) {
  try {
    if (data.email) {
      const existing = await db.user.findFirst({ where: { email: data.email, NOT: { id } } });
      if (existing) return { success: false, error: 'Ya existe otro usuario con ese email' };
    }
    const updateData: {
      email?: string;
      name?: string;
      role?: string;
      pin?: string | null;
      fotocheckUrl?: string | null;
      passwordHash?: string;
    } = {};
    if (data.email) updateData.email = data.email;
    if (data.name) updateData.name = data.name;
    if (data.role) updateData.role = data.role;
    if (data.pin !== undefined) updateData.pin = data.pin || null;
    if (data.fotocheckUrl !== undefined) updateData.fotocheckUrl = data.fotocheckUrl || null;
    if (data.password) updateData.passwordHash = await hashPassword(data.password);
    const user = await db.user.update({ where: { id }, data: updateData });
    await delCachePattern('guards:*');
    revalidatePath('/admin');
    return { success: true, user };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al actualizar guardia';
    return { success: false, error: message };
  }
}

export async function deleteGuardAction(id: string) {
  try {
    await db.user.delete({ where: { id } });
    await delCachePattern('guards:*');
    revalidatePath('/admin');
    return { success: true };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al eliminar guardia';
    return { success: false, error: message };
  }
}

export async function getRecentActivityAction(since?: string) {
  try {
    const sinceDate = since ? new Date(since) : new Date(Date.now() - 60 * 60 * 1000);
    const [patrolLogs, incidents, assetLogs] = await Promise.all([
      db.patrolLog.findMany({
        where: { scannedAt: { gte: sinceDate } },
        orderBy: { scannedAt: 'desc' },
        include: { user: true, checkpoint: true },
      }),
      db.incident.findMany({
        where: { createdAt: { gte: sinceDate } },
        orderBy: { createdAt: 'desc' },
        include: { user: true },
      }),
      db.assetLog.findMany({
        where: { createdAt: { gte: sinceDate } },
        orderBy: { createdAt: 'desc' },
        include: { user: true, asset: true },
      }),
    ]);

    const activity = [
      ...patrolLogs.map((p) => ({ type: 'SCAN', time: p.scannedAt, text: `${p.user.name} escaneó ${p.checkpoint.name}`, id: p.id })),
      ...incidents.map((i) => ({ type: 'INCIDENT', time: i.createdAt, text: `${i.user.name} reportó: ${i.title}`, id: i.id })),
      ...assetLogs.map((a) => ({ type: 'ASSET', time: a.createdAt, text: `${a.user.name} ${a.action === 'CHECK_OUT' ? 'entregó' : 'recibió'} ${a.asset.name}`, id: a.id })),
    ].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

    return { success: true, activity };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener actividad';
    return { success: false, error: message, activity: [] };
  }
}

/**
 * Precarga (Warmup) de datos esenciales en caché Redis
 */
export async function warmupCache(): Promise<{ success: boolean; warmedKeys: string[] }> {
  const warmedKeys: string[] = [];
  try {
    await getAdminDashboardData();
    warmedKeys.push('dashboard:stats');

    await getGuardsWithStatus();
    warmedKeys.push('guards:status');

    await getPropertiesAction();
    warmedKeys.push('properties:all');

    await getCheckpointsAction();
    warmedKeys.push('checkpoints:all');

    return { success: true, warmedKeys };
  } catch (error: unknown) {
    return { success: false, warmedKeys };
  }
}
