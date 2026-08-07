'use server';

import { db } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { getUserById } from './auth';
import { delCachePattern, publishEvent } from '@/lib/redis';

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

    await delCachePattern('dashboard:*');
    await publishEvent('INCIDENT_REPORTED', {
      id: incident.id,
      title: incident.title,
      severity: incident.severity,
      user: { id: user.id, name: user.name },
      createdAt: incident.createdAt,
    });

    revalidatePath('/admin');
    return { success: true, incident };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al reportar incidencia.';
    return { success: false, error: message };
  }
}

export async function getIncidentsAction() {
  try {
    const incidents = await db.incident.findMany({
      orderBy: { createdAt: 'desc' },
      include: { user: true },
    });
    return { success: true, incidents };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener incidencias';
    return { success: false, error: message, incidents: [] };
  }
}

export async function getIncidentDetailAction(id: string) {
  try {
    const incident = await db.incident.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!incident) return { success: false, error: 'Incidencia no encontrada' };
    return { success: true, incident };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener incidencia';
    return { success: false, error: message };
  }
}

export async function reviewIncidentAction(id: string, reviewNotes: string) {
  try {
    const incident = await db.incident.update({
      where: { id },
      data: { reviewed: true, reviewNotes, reviewedAt: new Date() },
    });
    await delCachePattern('dashboard:*');
    revalidatePath('/admin');
    return { success: true, incident };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al revisar incidencia';
    return { success: false, error: message };
  }
}

export async function unreviewIncidentAction(id: string) {
  try {
    const incident = await db.incident.update({
      where: { id },
      data: { reviewed: false, reviewNotes: null, reviewedAt: null },
    });
    await delCachePattern('dashboard:*');
    revalidatePath('/admin');
    return { success: true, incident };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al desmarcar incidencia';
    return { success: false, error: message };
  }
}
