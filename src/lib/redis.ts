import Redis from 'ioredis';
import { EventEmitter } from 'events';

const REDIS_URL = process.env.REDIS_URL;

// Event emitter local de respaldo para tiempo real en entorno sin Redis
const localEmitter = new EventEmitter();

let redisClient: Redis | null = null;
let redisSubClient: Redis | null = null;

if (REDIS_URL) {
  try {
    redisClient = new Redis(REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy(times) {
        if (times > 3) return null; // No intentar indefinidamente
        return Math.min(times * 100, 1000);
      },
    });

    redisClient.on('error', (err) => {
      console.warn('[Redis] Error de conexión (Fallback activo):', err.message);
    });

    redisSubClient = new Redis(REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });

    redisSubClient.on('error', (_err) => {
      // Ignorar errores silenciosamente en canal de suscripción
    });
  } catch (err) {
    console.warn('[Redis] No se pudo inicializar la conexión. Usando fallback en memoria.');
  }
}

/**
 * Obtiene un valor en caché desde Redis
 */
export async function getCache<T>(key: string): Promise<T | null> {
  if (!redisClient) return null;
  try {
    const data = await redisClient.get(key);
    if (!data) return null;
    return JSON.parse(data) as T;
  } catch (err) {
    return null;
  }
}

/**
 * Guarda un valor en caché con TTL en segundos
 */
export async function setCache<T>(key: string, value: T, ttlSeconds = 60): Promise<void> {
  if (!redisClient) return;
  try {
    await redisClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch (err) {
    // Ignorar fallo de caché en modo degrado
  }
}

/**
 * Elimina llaves que coincidan con un patrón (p. ej. "dashboard:*")
 */
export async function delCachePattern(pattern: string): Promise<void> {
  if (!redisClient) return;
  try {
    const keys = await redisClient.keys(pattern);
    if (keys.length > 0) {
      await redisClient.del(...keys);
    }
  } catch (err) {
    // Ignorar fallo de borrado de caché
  }
}

/**
 * Publica un evento en tiempo real en el canal Pub/Sub de Redis y EventEmitter local
 */
export async function publishEvent(channel: string, payload: unknown): Promise<void> {
  const eventData = JSON.stringify(payload);
  
  // Publicar localmente
  localEmitter.emit(channel, payload);

  // Publicar en Redis si está disponible
  if (redisClient) {
    try {
      await redisClient.publish(channel, eventData);
    } catch (err) {
      // Fallback local continuo
    }
  }
}

/**
 * Suscribe un listener a eventos en tiempo real
 */
export function subscribeEvent(channel: string, listener: (payload: unknown) => void): () => void {
  localEmitter.on(channel, listener);

  if (redisSubClient) {
    try {
      redisSubClient.subscribe(channel);
      const redisHandler = (chan: string, message: string) => {
        if (chan === channel) {
          try {
            listener(JSON.parse(message));
          } catch (_e) {
            listener(message);
          }
        }
      };
      redisSubClient.on('message', redisHandler);

      return () => {
        localEmitter.off(channel, listener);
        redisSubClient?.off('message', redisHandler);
      };
    } catch (_err) {
      // Ignorar fallback local
    }
  }

  return () => {
    localEmitter.off(channel, listener);
  };
}
