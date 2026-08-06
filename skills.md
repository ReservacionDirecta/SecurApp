# Stack Tecnológico y Buenas Prácticas

## Stack Principal
- Framework: Next.js con App Router.
- Lenguaje: TypeScript en modo estricto.
- Base de datos: PostgreSQL.
- ORM: Prisma o Drizzle, eligiendo el que mejor mantenga claridad y consultas eficientes.
- Cache / jobs: Redis solo si hay un caso real de sesión, colas, throttling o tareas diferidas.
- Despliegue: Railway.

## Reglas de Uso del Stack
- Usar Server Actions para mutaciones internas del producto.
- Usar React Server Components para lectura de datos cuando aporte simplicidad.
- Mantener el cliente lo más ligero posible.
- Evitar Redux salvo que el estado global realmente lo justifique.
- Preferir forms progresivos y validación server-side.

## Validación y Seguridad
- Validación con Zod en servidor y, cuando aporte UX, también en cliente.
- Toda entrada debe tratarse como no confiable.
- Toda acción protegida debe verificar autenticación y autorización.
- No exponer objetos de base de datos completos en respuestas.
- Evitar filtrar información sensible en logs o errores.
- Proteger acciones críticas contra doble envío y abuso.
- Aplicar rate limiting donde tenga sentido operativo.

## Funcionalidades Específicas
### Geolocalización
- Usar `navigator.geolocation` con consentimiento explícito.
- Capturar ubicación solo cuando el flujo lo requiera.
- Guardar timestamp, precisión y contexto operativo.
- No depender de ubicación continua si basta con eventos puntuales.

### QR
- Usar una librería ligera para lectura desde cámara.
- Diseñar el flujo para un solo escaneo por checkpoint.
- Manejar fallas de cámara, permisos y baja luz con mensajes claros.

### Firma digital
- Implementar con Canvas nativo o una librería mínima.
- Guardar la firma como imagen o trazo serializado según el caso.
- Incluir confirmación explícita antes de cerrar la operación.

### PWA
- Configurar manifest, iconos y service worker.
- Soportar instalación en dispositivos móviles.
- Priorizar arranque rápido y navegación fluida.
- No prometer offline total si no existe sincronización robusta.

## Patrón de Desarrollo
- Separar acciones, servicios y acceso a datos.
- Mantener las acciones del servidor delgadas.
- Encapsular reglas de negocio en funciones de dominio.
- Reutilizar esquemas Zod y tipos derivados.
- Usar nombres explícitos en lugar de abreviaturas crípticas.

## Railway
- Preparar la app para despliegue directo desde GitHub.
- Usar variables de entorno por servicio.
- Conectar PostgreSQL mediante `DATABASE_URL`.
- Usar Redis si hay jobs o cache que realmente lo requieran.
- Mantener un build reproducible y sencillo de operar.

## Buenas Prácticas
- Tipado estricto real, no decorativo.
- Componentes pequeños.
- Consultas DB predecibles y optimizadas.
- Evitar depender de APIs inestables.
- Escribir pensando en mantenimiento por otro desarrollador.
- Preferir simplicidad sobre sofisticación.