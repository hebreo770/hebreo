# Español para viajeros · ספרדית למטיילים

Academia de español para hebreohablantes: cursos, juego, personajes con IA, comunidad y profesor real.

**Estado actual: Etapa 8, lista para lanzar.** Además de las cuentas, los roles, los dos idiomas y la página pública, ya funcionan:

- Cursos organizados por nivel, semana y lección.
- Videos protegidos que se suben desde el panel.
- Evaluaciones corregidas en el servidor, con explicaciones cuando el alumno se equivoca.
- Progreso y desbloqueo de semanas.
- Informe del profesor y editores del administrador.
- Una ciudad 2D con creador de personaje y las misiones del Día 1 (Rosa, la encargada) y el Día 2 (Marta, la cajera del supermercado).
- Conversación libre por escrito, con correcciones amables, experiencia, niveles, insignias y lugares que se van abriendo.

- Personajes con IA que entienden respuestas libres, micrófono con transcripción y voz argentina, todo en tu PC y gratis.
- La plaza, una comunidad solo para mayores de 18: publicaciones en español, comentarios, aplausos, logros compartidos y desafíos que dan puntos.
- Invitaciones para practicar y mensajes privados, que solo se habilitan si las dos personas aceptan.
- Bloqueos, reportes, límites contra el spam y un panel de moderación para el profesor y el administrador.
- Agenda del profesor con horarios individuales y encuentros grupales. El alumno reserva, cancela o cambia el horario, y cada uno ve las horas en su zona horaria.
- Videollamadas con el enlace de Google Meet o Zoom del profesor, que se entrega solo a quien reservó y desde 15 minutos antes. También se pueden agregar al calendario con recordatorios.
- Informe previo a cada llamada (nivel, habilidades, última misión, objetivo sugerido), observaciones después de la llamada y actividades de refuerzo personalizadas.
- Planes editables desde el panel (nombre, precio, moneda, beneficios y límites). El plan gratuito abre la primera semana, los dos primeros días de la ciudad y algunas conversaciones con IA.
- Compra de planes por WhatsApp: el pago se coordina por transferencia y el administrador genera un código que el alumno canjea en Mi plan. No hay un servicio de pagos conectado; la estructura está lista para sumarlo.
- Avisos en el sitio (campana) y por correo, con preferencias por tipo, más tareas diarias: recordatorio de llamadas, plan por vencer y recordatorio de práctica.
- Certificados de finalización con código verificable y página pública para comprobarlos.
- Estadísticas para el administrador: alumnos, actividad, planes, ingreso estimado y consumo de IA.

Si la IA está apagada o falla, los personajes siguen funcionando con reglas.

## Probar en tu computadora

Necesitás Node.js 24 y Java 21, que ya están instalados en esta PC. No hace falta ninguna cuenta: todo corre con el simulador oficial de Firebase.

1. Abrí una terminal en esta carpeta.
2. Ejecutá:

   ```bash
   npm run local
   ```

3. Esperá el mensaje `Cuentas de prueba listas` y abrí <http://localhost:3000>.
4. Para apagarlo, presioná `Ctrl + C` en la terminal.

### Cuentas de prueba

Solo existen en el simulador. La contraseña de las tres es `Prueba1234`.

| Rol | Correo |
|---|---|
| Administrador | `admin@prueba.local` |
| Profesor | `profesor@prueba.local` |
| Alumno | `alumno@prueba.local` |

Las cuentas que crees mientras probás se borran al apagar el simulador. En modo de prueba no se envían correos: al recuperar una contraseña aparece un botón con el enlace.

Al arrancar se carga el curso **A1 · Primeros pasos**: la Semana 1 tiene tres lecciones con sus evaluaciones y la Semana 2 tiene una lección para probar el desbloqueo. Las lecciones arrancan sin video.

### Probar un video

1. Entrá como administrador y abrí **Videos**.
2. Subí un archivo. Al terminar aparece "Video listo".
3. Abrí **Cursos**, elegí la lección y seleccioná el video en "Video de la lección".
4. Entrá como alumno: la evaluación se habilita recién después de mirar el video.

El juego está en **Ciudad**, en el menú del alumno: una ciudad 3D con personajes animados. Se camina con el joystick (celular), con el teclado (flechas o WASD) o tocando un lugar. En el celular ocupa toda la pantalla y la flecha «atrás» cierra la conversación.

**Agregar misiones sin programar:** en el editor de una lección, completá **En la ciudad** (lugar, personaje, situación y 2 a 4 intercambios). El juego arma solo la misión y la ubica en la historia; el alumno la juega después de aprobar la lección.

Los videos subidos quedan en la carpeta `.media/` de tu PC, pero las lecciones se reinician al apagar el simulador. Para no tener que volver a subir tu video, elegilo de nuevo en la lección.

### Probar la comunidad

Hacen falta dos alumnos. Usá una ventana normal y otra privada para tener dos sesiones a la vez.

1. Con cada alumno, abrí **Comunidad** y sumate a la plaza.
2. Publicá algo, respondé el desafío «Presentate» y aplaudí o comentá lo que publicó el otro.
3. Desde el perfil de uno, invitá al otro a practicar. El otro acepta en **Compañeros** y ya pueden escribirse en **Mensajes**.
4. Reportá una publicación y entrá como profesor a **Moderación** para ocultarla o limitar la cuenta.

### Probar las videollamadas

1. Entrá como profesor y abrí **Agenda**. Pegá el enlace de tu sala de Google Meet y ofrecé uno o más horarios.
2. Un alumno nuevo primero tiene que completar una semana del curso. Para probar rápido, entrá como administrador a **Agenda** y desmarcá esa condición.
3. Entrá como alumno, abrí **Videollamadas** y reservá. Desde ahí también podés cambiar el horario, cancelar o agregarlo a tu calendario.
4. Como profesor, tocá **Preparar** para ver el informe. Cuando la llamada empieza, aparece el botón para entrar; al terminar, cargá las observaciones y una actividad de refuerzo.

### Probar planes, avisos y certificados

1. Entrá como administrador y abrí **Planes**. Los planes pagos vienen en borrador y sin precio: poné un precio y publicá el que quieras. La página pública lo muestra al instante.
2. Como alumno, abrí **Mi plan** y pedí ese plan. El administrador recibe el aviso, lo activa desde **Planes** y el alumno recibe el suyo.
3. Mientras no haya un dominio para los correos, se guardan en la carpeta `.media/outbox`: abrí cualquiera con el navegador para ver cómo llegan.
4. Con un plan que incluya certificados, completá todas las lecciones del curso A1: el certificado se emite solo y se puede verificar en su dirección pública.
5. Para correr las tareas diarias a mano (con el sitio prendido): `npm run avisos`.

### Cambiar el nombre de la academia

Entrá como administrador, abrí **Traducciones**, buscá `brand.name` y editalo.

## IA local

Corre en tu PC, gratis y sin enviar datos afuera:

| Pieza | Para qué | Dónde está |
|---|---|---|
| Ollama + Gemma 3 12B | Conversación de los personajes | Programa Ollama |
| whisper.cpp (placa de video) | Entender lo que dice el alumno | `C:UsersChapoia-localwhisper-cuda` |
| Piper + voz Daniela (es_AR) | Voz de los personajes | `C:UsersChapoia-localpiper` y `voces` |

Para probar con IA y micrófono, en lugar de `npm run local` usá:

```bash
npm run local:ia
```

La primera vez que habla el micrófono puede tardar unos 30 segundos, mientras la placa de video prepara sus componentes. Después tarda menos de un segundo.

- **Apagar la IA:** poné `AI_PROVIDER=off` en `.env.local`.
- **Comparar modelos:** `npm run ia:evaluar -- gemma3:12b qwen3:8b`.
- **Consumo y límites:** se ven en el panel del administrador, en "Inteligencia artificial hoy".

La voz Daniela usa un conjunto de datos con licencia CC BY-SA 4.0 (openslr.org/61): para uso comercial hay que mencionar la fuente.

## Comandos

| Comando | Para qué sirve |
|---|---|
| `npm run local` | Levanta el sitio, el simulador y las cuentas de prueba |
| `npm run local:ia` | Lo mismo, más la IA local, el micrófono y la voz |
| `npm test` | Pruebas rápidas de idiomas y permisos |
| `npm run test:e2e` | Prueba el sitio de punta a punta en computadora y celular |
| `npm run test:all` | Corre todos los controles |
| `npm run build` | Comprueba que se pueda publicar |
| `npm run admin:crear -- correo@ejemplo.com` | Convierte una cuenta en administrador |
| `npm run backup -- --produccion` | Guarda una copia de la base real en `backups/` |
| `npm run contenido:a1 -- --produccion` | Carga el curso A1 inicial en la base real, si no existe |

## Publicar en Vercel y Firebase

La guía completa, paso a paso y con todas las variables, está en [docs/LANZAMIENTO.md](docs/LANZAMIENTO.md). Abajo, el detalle de cada servicio.

Todos estos servicios tienen plan gratuito y no piden tarjeta. **Vercel Hobby no permite uso comercial:** cuando empieces a cobrar hay que pasar a Pro o cambiar de hosting.

**1. Firebase**

1. Creá un proyecto nuevo en <https://console.firebase.google.com>, separado de tus otros proyectos.
2. En *Authentication*, activá *Correo electrónico/contraseña*.
3. En *Authentication > Configuración > Política de contraseñas*, exigí un mínimo de 8 caracteres.
4. En *Authentication > Plantillas > Restablecimiento de contraseña*, personalizá la URL de acción con `https://TU-DOMINIO/nueva-clave`.
5. En *Authentication > Configuración > Dominios autorizados*, agregá tu dominio de Vercel.
6. Creá la base de *Firestore*.
7. En *Configuración del proyecto > Cuentas de servicio*, generá una clave privada. Es secreta: no la compartas ni la subas al proyecto.
8. Publicá las reglas de seguridad:

   ```bash
   npx firebase login
   ```

   ```bash
   npx firebase deploy --only firestore --project TU-PROYECTO
   ```

**2. Vercel**

1. Importá el proyecto. Si lo publicás desde Git con el plan Hobby, el autor de los commits tiene que ser el dueño de la cuenta.
2. Cargá las variables indicadas en `.env.example`, sección *Publicación*. No cargues las del simulador.

**3. Videos en Cloudflare R2** (gratis hasta 10 GB, sin costo por reproducción)

1. Creá una cuenta en Cloudflare y activá R2.
2. Creá un depósito (*bucket*) privado, por ejemplo `academia-videos`. No actives el acceso público.
3. En *R2 > Administrar tokens de API*, creá un token con permiso de lectura y escritura solo para ese depósito. Guardá el ID y la clave: son secretos.
4. En la configuración del depósito, agregá esta regla CORS para que el panel pueda subir y los alumnos puedan ver:

   ```json
   [{ "AllowedOrigins": ["https://TU-DOMINIO"], "AllowedMethods": ["GET", "PUT", "HEAD"], "AllowedHeaders": ["content-type", "range"], "MaxAgeSeconds": 3600 }]
   ```

5. En Vercel, cargá `MEDIA_STORAGE=r2` y las cuatro variables `R2_*` de `.env.example`.

Los enlaces de los videos vencen a los 15 minutos y solo se entregan a quien puede ver esa lección.

**4. Primer administrador**

1. Registrate en el sitio publicado.
2. Creá un archivo `.env.produccion.local` con las variables de Firebase.
3. Ejecutá:

   ```bash
   npm run admin:crear -- tu@correo.com --produccion
   ```

## Copias de seguridad

El plan gratuito de Firebase no incluye copias automáticas. Ejecutá `npm run backup -- --produccion` con regularidad. Los archivos contienen datos personales: guardalos en un lugar privado.

## Documentación

- [Arquitectura y decisiones](docs/ARQUITECTURA.md)
- [Qué falta y qué revisar antes de lanzar](docs/PENDIENTES.md)
