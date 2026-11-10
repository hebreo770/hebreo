# Pendientes

## Antes de abrir al público

- [ ] Un hablante nativo debe revisar todos los textos en hebreo, incluido el curso A1 (`scripts/content/a1.ts`) y las misiones (`scripts/content/missions.ts`).
- [ ] Un abogado debe redactar o revisar los términos y la política de privacidad. Todavía no existen y el registro aún no los solicita.
- [ ] Elegir el nombre definitivo y comprobar que esté disponible.
- [ ] Crear el proyecto real de Firebase, la cuenta de Cloudflare R2 y publicar en Vercel (ver README).
- [ ] Revisar `npm audit`: la instalación informó avisos de dependencias.
- [ ] Grabar los videos de la Semana 1: 5 minutos o menos, en 720p.

## Pedidos del proyecto que dependen de etapas futuras

| Pedido | Estado hoy | Etapa |
|---|---|---|
| Botón para contratar un plan | Los planes pagos muestran "Próximamente" | 7 |
| Precios editables | La página no muestra precios | 7 |
| Cursos según el plan | Todo curso publicado está disponible para cualquier alumno | 7 |
| Misiones del juego como condición de avance en los cursos | Las condiciones hoy son video y evaluación | Fase B |
| Editor visual de misiones para el administrador | Las misiones se cargan desde `scripts/content/missions.ts` | Fase B |
| Días 3 a 7 de la primera temporada | Están el Día 1 y el Día 2; el café ya se abre pero su misión falta | Fase B |
| Arte definitivo del juego | Ilustración vectorial propia y figuras simples en el mapa | Al definir presupuesto |
| Cantidad de llamadas según el plan | Hoy alcanza con la semana completa (si el administrador la exige) y una llamada individual pendiente a la vez | 7 |
| Recordatorios de llamadas por correo o en el celular | Calendario (.ics) con avisos y número en el menú del profesor | 7 |
| Enlace de Meet distinto para cada llamada | El profesor usa un enlace fijo; hace falta conectar la API de Google Calendar | Al tener cuenta de Google Workspace |
| Duplicar cursos y evaluaciones | Pendiente | Fase B de la Etapa 2 |
| Niveles A2 a C1 con contenido | La estructura existe; falta cargar el contenido | Fase B |
| Audio en las preguntas de escuchar de las evaluaciones | Las lee la voz del navegador; falta usar la voz de Piper | Fase B |
| Opiniones de alumnos | No se muestran porque aún no hay opiniones reales | Al tener alumnos |
| Video de presentación | Hay una animación ilustrada | Cuando grabes uno |
| Presentación del profesor | Texto general, sin datos personales | Cuando definas quién enseña |
| Errores del navegador en el registro | Solo se guardan los del servidor | 8 |
| Copias automáticas | Copia manual con `npm run backup` | Al pasar a un plan pago |
| Eventos de la comunidad sin profesor | Los encuentros grupales con el profesor ya funcionan | Fase B |
| Misiones grupales | Pendiente: necesitan conexión en tiempo real entre jugadores | Fase B |
| Plaza 2D con otros jugadores caminando a la vez | La plaza de la ciudad lleva a la comunidad escrita | Fase B |
| Avisos de comunidad por correo o en el celular | Solo números en el menú (invitaciones, mensajes sin leer, reportes) | 7 |
| Chat en tiempo real | Los mensajes llegan cada 5 segundos | Al tener muchos alumnos |

## Comunidad: antes de abrir al público

- [ ] El abogado debe revisar la verificación de edad. Hoy alcanza con que la persona confirme que tiene 18 años o más.
- [ ] Definir quién modera y con qué frecuencia. Los reportes llegan al panel, pero no hay aviso por correo.
- [ ] Un hablante nativo debe revisar las reglas de la plaza en hebreo.

## IA: antes de tener alumnos reales

- [ ] Elegir el proveedor en la nube (o un túnel a tu PC): Vercel no puede ejecutar la IA local.
- [ ] Fijar los límites de IA de cada plan (Etapa 7).
- [ ] Probar el micrófono con hebreohablantes reales para ajustar el umbral de claridad.
- [ ] Mencionar la fuente de la voz Daniela (CC BY-SA 4.0) en la página de créditos.

## Límites conocidos de la protección de videos

- Los enlaces vencen a los 15 minutos y solo se entregan a quien tiene acceso a la lección.
- No hay botón de descarga ni menú del botón derecho sobre el video.
- Sin DRM, alguien con conocimientos técnicos podría guardar el video mientras el enlace sigue vigente.
- Ninguna plataforma puede impedir que se filme la pantalla.

El arte actual es ilustración vectorial propia. Para el juego (Etapa 3) hay que decidir entre arte con licencia comercial o encargar uno a un ilustrador.
