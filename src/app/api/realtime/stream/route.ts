import { subscribeEvent } from '@/lib/redis';

export const dynamic = 'force-dynamic';

export async function GET() {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      // Enviar mensaje de bienvenida / handshake
      const initChunk = `event: connected\ndata: ${JSON.stringify({ timestamp: new Date().toISOString() })}\n\n`;
      controller.enqueue(encoder.encode(initChunk));

      // Suscribirse a eventos de rondas, incidentes y turnos
      const unsubScan = subscribeEvent('SCAN_LOGGED', (data) => {
        controller.enqueue(encoder.encode(`event: SCAN_LOGGED\ndata: ${JSON.stringify(data)}\n\n`));
      });

      const unsubIncident = subscribeEvent('INCIDENT_REPORTED', (data) => {
        controller.enqueue(encoder.encode(`event: INCIDENT_REPORTED\ndata: ${JSON.stringify(data)}\n\n`));
      });

      const unsubShift = subscribeEvent('SHIFT_CHANGED', (data) => {
        controller.enqueue(encoder.encode(`event: SHIFT_CHANGED\ndata: ${JSON.stringify(data)}\n\n`));
      });

      // Keepalive cada 20 segundos para evitar que la conexión expire
      const interval = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': keepalive\n\n'));
        } catch (_e) {
          clearInterval(interval);
        }
      }, 20000);

      // Limpieza cuando el cliente cierra la conexión SSE
      return () => {
        clearInterval(interval);
        unsubScan();
        unsubIncident();
        unsubShift();
      };
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
