# Arquitectura

Un solo proyecto web dividido en módulos. Es más barato y simple que varios sistemas separados, y un módulo se puede separar más adelante si crece mucho.

## Tecnologías

| Pieza | Para qué | Por qué |
|---|---|---|
| Next.js, React y TypeScript | Sitio, paneles y servidor | Un solo proyecto, con errores detectados antes de publicar |
| Tailwind CSS | Diseño | Maneja bien RTL y LTR con propiedades lógicas (`ms-`, `me-`, `start-`) |
| Firebase Auth | Cuentas y contraseñas | Gratis y seguro; no guardamos contraseñas |
| Firestore | Base de datos | Plan gratuito y sin servidor que mantener |
| Vercel | Publicación | Simple de operar |
| Cloudflare R2 | Videos | 10 GB gratis y sin costo por reproducción; enlaces firmados que vencen |

## Carpetas

```
src/app/[lang]/     Páginas. Todas cuelgan del idioma: /he/... o /es/...
src/app/api/        Puntos de entrada del servidor (hoy, la sesión)
src/proxy.ts        Elige el idioma y frena el acceso al panel sin sesión
src/modules/
  auth/             Sesión, roles y formularios de ingreso
  academy/          Cursos, lecciones, videos, evaluaciones, progreso e informes
  game/             Ciudad, personaje, misiones, motor de conversación y recompensas
  ai/               Conector de IA, personajes con IA, voz y control de consumo
  media/            Almacenamiento de videos (R2 o carpeta local) y enlaces firmados
  users/            Datos de usuarios
  admin/            Acciones del administrador
  i18n/             Idiomas y traducciones
  firebase/         Conexión con Firebase
  observability/    Registro de errores
src/components/     Piezas visuales compartidas
tests/              unit, rules (reglas de base) y e2e (de punta a punta)
scripts/            Cuentas de prueba, primer administrador y copias
```

Los módulos futuros (academia, juego, IA, comunidad, profesor, pagos) se agregan como carpetas nuevas dentro de `src/modules`.

## Seguridad

- **La base no se toca desde el navegador.** `firestore.rules` rechaza todo. Las lecturas y escrituras pasan por el servidor.
- **Sesión en cookie protegida.** La contraseña se verifica con Firebase y el navegador recibe una cookie `httpOnly`, que los scripts de la página no pueden leer.
- **Permisos en el servidor.** Cada página y acción llama a `requireRole`. El `proxy` solo hace una revisión rápida; no es la barrera de seguridad.
- **Toda cuenta nueva es alumno.** El rol solo lo cambia un administrador o el script inicial.
- **Suspensión inmediata.** Suspender desactiva la cuenta y revoca sus sesiones abiertas.
- **Auditoría.** Las acciones del administrador quedan registradas en `auditLog`.
- **Sin autodestitución.** Un administrador no puede quitarse su propio rol ni suspenderse.

## Datos

| Colección | Contenido |
|---|---|
| `users` | Nombre, correo, rol, estado e idioma |
| `translations` | Un documento por idioma con los textos editados |
| `auditLog` | Quién hizo qué y cuándo |
| `errorLogs` | Errores del servidor |
| `courses` y `courses/{id}/weeks` | Cursos y sus semanas |
| `lessons` | Lecciones, con su video y su evaluación |
| `videos` | Biblioteca de videos subidos |
| `progress` | Avance de cada alumno en cada lección |
| `attempts` | Cada intento de evaluación, pregunta por pregunta |
| `access` | Semanas abiertas o cerradas a mano por el profesor |
| `notes` | Observaciones del profesor |
| `game` | Personaje, experiencia, insignias, misiones hechas y posición |
| `missions` | Guiones de las misiones |
| `missionRuns` | Cada conversación, turno por turno, con el tipo de error, si fue por voz y su claridad |
| `aiUsage` | Consumo de IA por día: conversaciones, audios, tokens, tiempo y costo estimado |
| `community` | Perfil social: nombre visible, presentación, privacidad, personas bloqueadas y límites de moderación |
| `posts`, con `comments` y `reactions` | Publicaciones de la plaza, logros compartidos y respuestas a desafíos |
| `challenges` | Desafíos de la comunidad |
| `practiceRequests` | Invitaciones para practicar y su respuesta |
| `conversations`, con `messages` | Mensajes privados entre dos personas que aceptaron practicar |
| `reports` | Reportes de publicaciones, comentarios o personas |
| `rateLimits` | Contadores contra el spam |
| `teachers` | Enlace de la sala de videollamada y zona horaria de cada profesor |
| `slots` | Horarios que ofrece el profesor, individuales o grupales |
| `bookings` | Reservas: alumno, horario, objetivo, estado, observaciones |
| `assignments` | Actividades de refuerzo asignadas por el profesor |
| `settings/calls` | Condiciones para reservar que elige el administrador |
| `plans` | Planes: nombre, precio, moneda, período, beneficios y límites |
| `subscriptions` | Plan vigente de cada alumno y hasta cuándo |
| `planCodes` | Códigos de canje: plan, días, nota, estado (disponible, usado, anulado) y quién lo usó |
| `settings/billing` | Número de WhatsApp de la academia para consultas y pagos |
| `planRequests` | Pedidos de plan del sistema anterior (solo se leen al exportar o borrar una cuenta) |
| `notifications` | Avisos del sitio (la campana) |
| `certificates` | Certificados emitidos, con su código verificable |

## Traducciones

Los textos originales están en `src/modules/i18n/messages/`. Lo editado desde el panel se guarda en Firestore y se aplica encima. Se guarda en la caché de Next.js para no leer la base en cada visita, y esa caché se renueva al editar. Para sumar un idioma: agregalo en `config.ts` y creá su archivo de textos. Una prueba automática verifica que todos los idiomas tengan las mismas claves.

## Decisiones a revisar más adelante

- **IA:** local en la PC para el prototipo; en la nube para alumnos pagos. Se usará un conector intercambiable.
- **Videos:** YouTube oculto en el prototipo; Bunny Stream para cursos pagos, porque YouTube no impide compartir el enlace.
- **Firestore:** los informes y estadísticas requieren más trabajo que en una base relacional.
- **Next.js:** `cacheComponents` está desactivado porque todas las páginas son dinámicas. La documentación anuncia que será obligatorio en la próxima versión mayor.

## Academia

- **Desbloqueo:** `src/modules/academy/access.ts` calcula qué ve cada alumno. Es una función sin base de datos, con pruebas propias.
- **Evaluaciones:** el navegador nunca recibe las respuestas correctas. Cada respuesta se corrige en el servidor, una sola vez por intento, y con control de tiempo.
- **Videos:** el panel sube el archivo directo al almacenamiento, sin pasar por el servidor. El navegador mide la duración y saca la miniatura, así que no hace falta instalar nada. Para reproducir, el servidor entrega un enlace que vence a los 15 minutos, solo si la lección está abierta para ese usuario.
- **Tiempo mirado:** el reproductor avisa cada 15 segundos cuánto se vio. El servidor nunca suma más tiempo que el que pasó realmente, así que adelantar el video no cuenta.
- **Caché:** la estructura de los cursos y las traducciones se guarda en la caché de Next.js y se renueva al editar, o cada 10 minutos como máximo. Con el simulador no se usa caché.

## Juego

- **Ciudad 3D:** `three/City3D.tsx` usa three.js con React Three Fiber y modelos gratuitos de Kenney (CC0) guardados en `public/game3d` (solo las piezas que se usan, unos 6 MB). Una avenida a lo largo del eje X: los lugares de la historia de un lado y casas del otro; las medidas y el orden están en `places.ts` y qué modelo usa cada lugar, en `three/assets.ts`. Los personajes (`three/Character.tsx`) tienen animaciones reales (quieto, caminar, correr, gestos). Se camina con el joystick (`three/Joystick.tsx`), el teclado o tocando un lugar; la cámara sigue al personaje. El personaje de cada misión espera en su puerta y saluda. Los carteles se dibujan en un lienzo y se pegan a cada fachada. En el celular el juego ocupa toda la pantalla y la flecha «atrás» cierra la conversación. La escena se carga solo en el navegador.
- **Misiones como datos:** cada misión tiene personaje, pasos, objetivos y recompensas. Hay dos fuentes: las escritas a mano (historia principal, colección `missions`, guion en `scripts/content/missions.ts`) y las que el juego arma solo con las lecciones.
- **Misiones desde las lecciones:** en el editor de cada lección, el recuadro **En la ciudad** guarda el lugar, el personaje, la situación y de 1 a 4 intercambios (lo que dice el personaje y una respuesta posible). `lessonMissions.ts` arma con eso la conversación, los reintentos, la ayuda y las palabras clave; el motor de siempre corrige la gramática. `listMissions()` junta las dos fuentes en orden (curso, semana, lección), numera los días y hace que cada misión abra el lugar de la siguiente. La misión de una lección se juega después de aprobar esa lección.
- **Motor de conversación:** `engine.ts` decide si se cumplió el objetivo y clasifica cada respuesta en uno de estos tipos: bien, gramática, vocabulario, comprensión, escrito en hebreo, o correcto pero poco natural. Tiene pruebas propias. En la Etapa 4 la IA conversa, pero estas reglas siguen controlando objetivos y puntos.
- **Seguridad:** el navegador no recibe las palabras esperadas. El servidor evalúa cada mensaje, abre los lugares y da la experiencia una sola vez por misión.

## IA y voz

- **Reglas + IA:** para cada mensaje, primero evalúan las reglas y después la IA. La IA solo puede dar por cumplido un objetivo con datos válidos: por ejemplo, productos que existen. Los precios los calcula siempre el servidor. Si la IA no responde en 20 segundos, devuelve algo inválido o escribe en hebreo, se usa la respuesta de las reglas.
- **Protección:** lo que escribe el alumno va separado y entre comillas, y el personaje tiene la orden de no salirse de la situación.
- **Nivel:** cada misión indica su nivel (A1 a C1) y el personaje adapta el largo y la dificultad de sus frases.
- **Micrófono:** el navegador graba y convierte el audio a WAV de 16 kHz; whisper lo transcribe con el vocabulario de la misión como ayuda. El alumno ve lo que se entendió y puede corregirlo antes de enviar. Si el sistema tiene poca seguridad y no se cumplió el objetivo, el personaje pide repetir: eso queda como "pronunciación poco clara". El acento no se penaliza.
- **Voz del personaje:** Piper genera el audio en el servidor y se guarda para reutilizarlo. Solo puede leer frases que el personaje dijo de verdad en esa conversación. Sin Piper se usa la voz del navegador.
- **Consumo:** hay límites por alumno y totales por día (`AI_DAILY_*`). Al pasarlos, el juego sigue con reglas y avisa una vez. Cada llamada registra tokens, tiempo y costo estimado.
- **Pasar a la nube:** basta con agregar un proveedor en `src/modules/ai/llm.ts` y cambiar `AI_PROVIDER`. Vercel no puede ejecutar Ollama, whisper ni Piper: para alumnos reales hay que usar servicios en la nube o un túnel seguro hacia tu PC.

## Comunidad

- **Entrada:** para ver la plaza hay que sumarse, confirmar que se tiene 18 años o más y aceptar las reglas. Cada persona elige un nombre visible; el correo y el nombre completo nunca se muestran.
- **Todo pasa por el servidor:** como en el resto del sitio, el navegador no lee la base. El chat pregunta por mensajes nuevos cada 5 segundos en lugar de usar una conexión en tiempo real.
- **Aceptación de las dos partes:** los mensajes privados existen solo después de que la otra persona acepta la invitación. Si alguien dijo que no, hay que esperar 7 días para volver a invitarlo.
- **Bloqueos:** cortan el contacto en las dos direcciones. Ninguna de las dos personas ve lo que publica la otra, no pueden escribirse y se cancelan las invitaciones pendientes.
- **Contra el spam:** `src/modules/community/rules.ts` rechaza enlaces, teléfonos y correos en lo público, textos solo en hebreo en la plaza, letras repetidas y el mismo texto enviado dos veces. También limita cuántas acciones se hacen por hora o por día. Tiene pruebas propias.
- **Moderación:** con 3 reportes de personas distintas, el contenido se oculta solo hasta que lo revise el profesor o el administrador. Pueden ocultar contenido o limitar una cuenta por 7 días, y cada decisión queda en `auditLog`.
- **Desafíos:** los publica el profesor en los dos idiomas. Cada alumno responde una vez por desafío y gana 10 puntos; el primero le da una insignia. Compartir logros solo funciona con insignias que la persona tiene de verdad.
- **Plaza de la ciudad:** está abierta desde el principio y su puerta lleva a la comunidad.

## Profesor y videollamadas

- **Zonas horarias:** todo se guarda en hora universal. El navegador informa su zona en una cookie y cada persona ve los horarios en su hora local. El profesor carga los horarios en su propia hora; `zonedToUtc` tiene en cuenta el horario de verano y rechaza las horas que no existen.
- **Sala:** el profesor carga un enlace fijo de Google Meet, Zoom, Teams o Jitsi. La página nunca lo muestra: el botón pasa por `/api/llamadas/[id]/entrar`, que lo entrega solo a quien reservó (o a su profesor) y solo desde 15 minutos antes hasta el final. Crear un enlace distinto por llamada requiere conectar la API de Google Calendar.
- **Reservas:** se hacen en una transacción, así dos alumnos no pueden quedarse con el mismo horario. Reglas en `src/modules/calls/rules.ts`, con pruebas propias: una llamada individual pendiente a la vez, anticipación mínima, cancelación y cambio hasta unas horas antes y, si el administrador lo pide, una semana completa del curso antes de la primera llamada.
- **Recordatorios:** el alumno puede agregar la llamada a su calendario (archivo .ics) con avisos un día antes y 30 minutos antes. El menú del profesor muestra las llamadas de las próximas 24 horas. Los avisos por correo llegan en la Etapa 7.
- **Informe previo:** `src/modules/calls/skills.ts` calcula comprensión, vocabulario, construcción de frases y pronunciación a partir de las preguntas de las evaluaciones y de los turnos del juego. La habilidad más floja (con al menos 5 datos) es el objetivo sugerido de la llamada.
- **Después de la llamada:** el profesor marca la asistencia, escribe observaciones (que también quedan en el seguimiento del alumno) y elige una actividad de refuerzo. El alumno la ve en su inicio y en Videollamadas; las actividades automáticas salen del mismo cálculo.
## Negocio: planes, avisos y certificados

- **Planes sin precios en el código:** `scripts/content/plans.ts` carga los cuatro planes del proyecto; los pagos quedan en borrador y sin precio. El administrador pone precio y publica. Un plan sin precio no se puede publicar.
- **Límites:** `src/modules/billing/rules.ts` (con pruebas). `entitlementsFor` calcula los límites de cada alumno: los de su plan vigente o, si no tiene, los del gratuito. Se aplican en el servidor: semanas de los cursos, días de la ciudad, conversaciones y audios de IA por día, llamadas individuales por mes, encuentros grupales y certificados. El profesor puede abrir una semana aunque el plan no la incluya.
- **Pagos por WhatsApp y códigos:** el interesado toca «Quiero este plan» y se abre WhatsApp con su pedido escrito (plan, precio y correo). La academia coordina el pago por transferencia y, cuando lo confirma, genera un código en Panel → Planes y se lo manda. El alumno lo canjea en Mi plan: en una sola transacción el código queda usado y el plan se activa por los días del código (`src/modules/billing/codes.ts`, `redeemCodeAction`). Los códigos tienen 12 caracteres al azar y el canje tiene un tope de 10 intentos por hora. Al borrar una cuenta, los códigos que canjeó quedan sin nombre ni correo.
- **Servicio de pagos (futuro):** `src/modules/billing/provider.ts` define el conector. Hoy es `none`. Con un servicio conectado, el plan se activa solo cuando llega el aviso firmado a `/api/pagos/aviso`, nunca porque el navegador diga que pagó. No se guardan datos de tarjetas.
- **Avisos:** `notify()` crea el aviso en el sitio y manda el correo según las preferencias de cada persona. Se ejecuta después de responder (`after`), así nunca demora ni hace fallar la acción. Los correos usan Resend; sin dominio se guardan en `.media/outbox`.
- **Tareas diarias:** `/api/cron/diario`, que Vercel Cron llama una vez por día con `CRON_SECRET` (ver `vercel.json`). Manda recordatorios de llamadas, avisa planes por vencer, da de baja los vencidos y recuerda practicar a quien no entra hace 3 días. Cada aviso se marca para no repetirse.
- **Certificados:** se emiten solos al completar el curso, si el plan los incluye; si no, el alumno los pide después desde el curso. El código es aleatorio (10 caracteres sin letras que se confundan) y la página `/certificado/[código]` es pública para verificarlo. El administrador puede anularlos. Aclaran que no son un título oficial.
## Lanzamiento: seguridad y privacidad

- **Cabeceras de seguridad** (`next.config.ts`): política de contenido que solo permite los servicios que la academia usa (Firebase, R2), sin marcos de otros sitios, micrófono solo para la propia academia y HTTPS obligatorio. Se probó con la versión compilada: la ciudad, el inicio de sesión y los videos funcionan.
- **Evaluaciones:** el navegador recibe códigos firmados en lugar de los identificadores de las opciones, distintos en cada intento (`opaqueId` en `public-quiz.ts`, con `APP_SECRET`). El servidor los traduce al corregir. Antes la opción correcta se podía deducir mirando el código de la página.
- **Límites contra el abuso:** además de los de la comunidad, `src/modules/security/limits.ts` limita intentos de evaluación, misiones nuevas, aplausos, reenvíos de verificación y reportes de errores del navegador. Los avisos del reproductor de video muy seguidos no escriben en la base.
- **Correo verificado:** al registrarse se manda un enlace de verificación (con el diseño de la academia, vía Resend). Los avisos por correo solo van a direcciones verificadas, y en los pedidos de plan se marca si el correo no está verificado.
- **Certificados:** el alumno confirma su nombre completo al emitirlo; ese nombre no cambia después.
- **Moderación:** un profesor solo puede limitar alumnos; nadie puede limitar a un administrador.
- **Privacidad:** desde Mi perfil se descargan todos los datos (`/api/mis-datos`) y se borra la cuenta (`deleteUserData`): perfil, progreso, juego, comunidad, mensajes, llamadas, plan, avisos y certificados. Quedan el registro de auditoría y los totales anónimos de uso.
- **Legal:** `/terminos`, `/privacidad` y `/creditos`, con el aviso de borrador hasta la revisión de un abogado. El registro pide aceptarlos y guarda la versión aceptada.
- **Errores del navegador:** se registran en `errorLogs` vía `/api/errores` (sin datos personales y con límite).
- **Dependencias:** `npm audit` sin avisos en el servidor. Quedan avisos altos en la parte de base de datos del paquete `firebase` para el navegador, que el sitio no usa (solo la prueba de reglas).