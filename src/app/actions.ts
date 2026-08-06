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

// --- ACCIONES ADICIONALES ---

// Obtener turno activo del guardia actual
export async function getActiveShiftAction(userId: string) {
  try {
    const shift = await db.shift.findFirst({
      where: { userId, status: 'ACTIVE' },
      include: { patrolLogs: { orderBy: { scannedAt: 'desc' }, take: 1 } },
    });
    return { success: true, shift };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al obtener turno activo', shift: null };
  }
}

// Iniciar turno explícitamente (sin escanear QR)
export async function startShiftAction(userId: string) {
  try {
    const user = await getUserById(userId);
    // Verificar si ya hay turno activo
    const existing = await db.shift.findFirst({ where: { userId: user.id, status: 'ACTIVE' } });
    if (existing) {
      return { success: false, error: 'Ya tienes un turno activo', shift: existing };
    }
    const shift = await db.shift.create({ data: { userId: user.id, status: 'ACTIVE' } });
    revalidatePath('/admin');
    revalidatePath('/guard');
    return { success: true, shift };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al iniciar turno' };
  }
}

// Finalizar turno activo del guardia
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

    revalidatePath('/admin');
    revalidatePath('/guard');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al finalizar turno' };
  }
}

// Detalles de un guardia (para "Ver Perfil" en admin)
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
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al obtener detalles' };
  }
}

// Listar todas las incidencias (admin)
export async function getIncidentsAction() {
  try {
    const incidents = await db.incident.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: true },
    });
    return { success: true, incidents };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al obtener incidencias', incidents: [] };
  }
}

// Listar todos los activos (admin)
export async function getAssetsAction() {
  try {
    const assets = await db.asset.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        assetLogs: { orderBy: { createdAt: 'desc' }, take: 5, include: { user: true } },
      },
    });
    return { success: true, assets };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al obtener activos', assets: [] };
  }
}

// Listar todos los checkpoints (admin)
export async function getCheckpointsAction() {
  try {
    const checkpoints = await db.checkpoint.findMany({
      orderBy: { createdAt: 'desc' },
      include: { patrolLogs: { orderBy: { scannedAt: 'desc' }, take: 1 } },
    });
    return { success: true, checkpoints };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al obtener checkpoints', checkpoints: [] };
  }
}

// Lista de turnos (admin) con filtros
export async function getShiftsAction(filter: { status?: string; userId?: string } = {}) {
  try {
    const where: any = {};
    if (filter.status) where.status = filter.status;
    if (filter.userId) where.userId = filter.userId;

    const shifts = await db.shift.findMany({
      where,
      orderBy: { startTime: 'desc' },
      include: { user: true, patrolLogs: { include: { checkpoint: true } } },
    });
    return { success: true, shifts };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al obtener turnos', shifts: [] };
  }
}

// Actualizar createIncidentAction para aceptar foto (base64 → subir a storage o guardar como data URL)
// Por simplicidad guardamos base64 en imageUrl (o podrías integrar S3/Cloudinary)
export async function createIncidentAction(data: {
  userId: string;
  title: string;
  description: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  latitude?: number;
  longitude?: number;
  imageBase64?: string;
}) {
  try {
    const user = await getUserById(data.userId);

    // Si hay imagen base64, la guardamos como data URL (o podrías subir a storage)
    // Nota: para producción, usa S3/Cloudinary y guarda la URL
    const imageUrl = data.imageBase64 || undefined;

    const incident = await db.incident.create({
      data: {
        userId: user.id,
        title: data.title,
        description: data.description,
        severity: data.severity,
        latitude: data.latitude,
        longitude: data.longitude,
        imageUrl,
      },
    });

    revalidatePath('/admin');
    return { success: true, incident };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al reportar incidencia.' };
  }
}

// --- LISTADO DE GUARDIAS CON ESTADO (usado por el panel de admin) ---

export async function getGuardsWithStatus() {
  try {
    const guards = await db.user.findMany({
      include: {
        shifts: { where: { status: 'ACTIVE' }, take: 1 },
        patrolLogs: { orderBy: { scannedAt: 'desc' }, take: 1 },
      },
    });

    const result = guards.map((g) => ({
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

    return { success: true, guards: result };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Error al obtener guardias',
      guards: [],
    };
  }
}

// --- ACCIONES DE PROPIEDADES ---

// Listar todas las propiedades con sus checkpoints
export async function getPropertiesAction() {
  try {
    const properties = await db.property.findMany({
      orderBy: { createdAt: 'desc' },
      include: { checkpoints: { orderBy: { createdAt: 'desc' } } },
    });
    return { success: true, properties };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al obtener propiedades', properties: [] };
  }
}

// Obtener una propiedad por ID
export async function getPropertyAction(id: string) {
  try {
    const property = await db.property.findUnique({
      where: { id },
      include: { checkpoints: { orderBy: { createdAt: 'desc' } } },
    });
    if (!property) return { success: false, error: 'Propiedad no encontrada' };
    return { success: true, property };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al obtener propiedad' };
  }
}

// Crear propiedad
export async function createPropertyAction(data: {
  name: string;
  description?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
}) {
  try {
    const property = await db.property.create({ data });
    revalidatePath('/admin');
    return { success: true, property };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al crear propiedad' };
  }
}

// Actualizar propiedad
export async function updatePropertyAction(id: string, data: {
  name?: string;
  description?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
}) {
  try {
    const property = await db.property.update({ where: { id }, data });
    revalidatePath('/admin');
    return { success: true, property };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al actualizar propiedad' };
  }
}

// Eliminar propiedad
export async function deletePropertyAction(id: string) {
  try {
    // Desvincular checkpoints antes de eliminar
    await db.checkpoint.updateMany({ where: { propertyId: id }, data: { propertyId: null } });
    await db.property.delete({ where: { id } });
    revalidatePath('/admin');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al eliminar propiedad' };
  }
}

// --- ACCIONES DE CHECKPOINTS ---

// Crear checkpoint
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
    revalidatePath('/admin');
    return { success: true, checkpoint };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al crear checkpoint' };
  }
}

// Actualizar checkpoint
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
    revalidatePath('/admin');
    return { success: true, checkpoint };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al actualizar checkpoint' };
  }
}

// Eliminar checkpoint
export async function deleteCheckpointAction(id: string) {
  try {
    await db.checkpoint.delete({ where: { id } });
    revalidatePath('/admin');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al eliminar checkpoint' };
  }
}

// Vincular checkpoint a propiedad
export async function linkCheckpointToPropertyAction(checkpointId: string, propertyId: string | null) {
  try {
    const checkpoint = await db.checkpoint.update({
      where: { id: checkpointId },
      data: { propertyId },
    });
    revalidatePath('/admin');
    return { success: true, checkpoint };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al vincular checkpoint' };
  }
}

// --- CRUD DE GUARDIAS ---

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
    revalidatePath('/admin');
    return { success: true, user };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al crear guardia' };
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
    const updateData: any = {};
    if (data.email) updateData.email = data.email;
    if (data.name) updateData.name = data.name;
    if (data.role) updateData.role = data.role;
    if (data.pin !== undefined) updateData.pin = data.pin || null;
    if (data.fotocheckUrl !== undefined) updateData.fotocheckUrl = data.fotocheckUrl || null;
    if (data.password) updateData.passwordHash = await hashPassword(data.password);
    const user = await db.user.update({ where: { id }, data: updateData });
    revalidatePath('/admin');
    return { success: true, user };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al actualizar guardia' };
  }
}

export async function deleteGuardAction(id: string) {
  try {
    await db.user.delete({ where: { id } });
    revalidatePath('/admin');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al eliminar guardia' };
  }
}

// --- INCIDENCIAS ---

export async function getIncidentDetailAction(id: string) {
  try {
    const incident = await db.incident.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!incident) return { success: false, error: 'Incidencia no encontrada' };
    return { success: true, incident };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al obtener incidencia' };
  }
}

export async function reviewIncidentAction(id: string, reviewNotes: string) {
  try {
    const incident = await db.incident.update({
      where: { id },
      data: { reviewed: true, reviewNotes, reviewedAt: new Date() },
    });
    revalidatePath('/admin');
    return { success: true, incident };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al revisar incidencia' };
  }
}

export async function unreviewIncidentAction(id: string) {
  try {
    const incident = await db.incident.update({
      where: { id },
      data: { reviewed: false, reviewNotes: null, reviewedAt: null },
    });
    revalidatePath('/admin');
    return { success: true, incident };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al desmarcar incidencia' };
  }
}

// --- NOTIFICACIONES / ACTIVIDAD RECIENTE ---

export async function getRecentActivityAction(since?: string) {
  try {
    const sinceDate = since ? new Date(since) : new Date(Date.now() - 60 * 60 * 1000); // última hora por defecto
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

    // Merge and sort by time
    const activity = [
      ...patrolLogs.map((p) => ({ type: 'SCAN', time: p.scannedAt, text: `${p.user.name} escaneó ${p.checkpoint.name}`, id: p.id })),
      ...incidents.map((i) => ({ type: 'INCIDENT', time: i.createdAt, text: `${i.user.name} reportó: ${i.title}`, id: i.id })),
      ...assetLogs.map((a) => ({ type: 'ASSET', time: a.createdAt, text: `${a.user.name} ${a.action === 'CHECK_OUT' ? 'entregó' : 'recibió'} ${a.asset.name}`, id: a.id })),
    ].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

    return { success: true, activity };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al obtener actividad', activity: [] };
  }
}

// --- UBICACIÓN GPS DEL GUARDIA ---
export async function getGuardLocationAction(userId: string) {
  try {
    const log = await db.patrolLog.findFirst({
      where: { userId },
      orderBy: { scannedAt: 'desc' },
    });
    return { success: true, location: log ? { lat: log.latitude, lng: log.longitude, time: log.scannedAt } : null };
  } catch (error: any) {
    return { success: false, error: error.message || 'Error al obtener ubicación' };
  }
}