# Lineamientos de Diseño, UI y UX

## Objetivo Visual
Diseñar una interfaz operativa, rápida y confiable. La UI debe sentirse hecha para trabajar, no para lucirse. Debe priorizar legibilidad, velocidad de comprensión y ejecución con una sola mano.

## Sistema de Diseño
- CSS: Tailwind CSS.
- UI components: shadcn/ui.
- Iconografía: Lucide React.
- Temas: claro y oscuro nativos.
- Estilo general: limpio, funcional, sobrio, con jerarquía visual fuerte.

## Principios UX
- Mobile-first estricto para guardias.
- Botones grandes y separados.
- Tipografía legible en exteriores.
- Alto contraste.
- Flujo orientado a completar tareas rápidamente.
- Minimizar navegación profunda.
- Evitar formularios largos en móvil.
- Cada pantalla debe responder una pregunta operativa concreta.

## Experiencia de Campo
- Diseñar para uso con una mano.
- Evitar microinteracciones innecesarias.
- El escaneo QR, el check-in y la firma deben pedir el mínimo de pasos.
- Siempre mostrar estado actual, última acción y siguiente paso.
- Manejar pérdida de conectividad con mensajes claros y sin pánico visual.

## UI para Guardias
- Pantallas simples con una acción primaria dominante.
- Tabs o accesos directos a lo esencial.
- Tarjetas grandes, texto corto y estados muy visibles.
- Uso prudente de colores; rojo solo para urgencias reales.
- Evitar densidad visual alta.

## UI para Administración
- Layout de escritorio con sidebar colapsable.
- Tablas útiles, filtros claros y acciones visibles.
- Resúmenes KPI en la parte superior.
- Métricas operativas con lectura rápida.
- Listados y estados con trazabilidad.

## Componentes Clave
- Tarjetas de KPI.
- Lista de rondas activas.
- Estado de guardias.
- Historial de incidencias.
- Tabla de activos.
- Flujo de firma.
- Toasts y alerts bien definidos.
- Skeletons y loaders consistentes.

## Accesibilidad
- Cumplir criterios básicos WCAG.
- Usar etiquetas semánticas correctas.
- Mantener contraste suficiente.
- Soportar teclado donde aplique.
- No depender solo del color para comunicar estado.

## Reglas de Interacción
- Todo guardado crítico debe tener feedback inmediato.
- Toda acción que falle debe explicar por qué y qué hacer después.
- Confirmar acciones irreversibles.
- Evitar modales para tareas simples.
- Reducir texto de ayuda al mínimo necesario.

## Estética
- Priorizar orden, confianza y claridad.
- Nada ornamental que interfiera con operación.
- El sistema debe parecer robusto, serio y profesional.
- La UI debe facilitar auditoría y disciplina operativa.