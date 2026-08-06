'use server';

import { db } from '@/lib/db';
import { revalidatePath } from 'next/cache';
import { getUserById } from './auth';

export async function logAssetTransferAction(data: {
  userId: string;
  assetSerialNumber: string;
  action: 'CHECK_IN' | 'CHECK_OUT';
  signatureBase64: string;
}) {
  try {
    const user = await getUserById(data.userId);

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
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al registrar entrega de activo.';
    return { success: false, error: message };
  }
}

export async function getAssetsAction() {
  try {
    const assets = await db.asset.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        assetLogs: { orderBy: { createdAt: 'desc' }, take: 5, include: { user: true } },
      },
    });
    return { success: true, assets };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error al obtener activos';
    return { success: false, error: message, assets: [] };
  }
}
