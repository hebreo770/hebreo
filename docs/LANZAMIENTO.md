# Lanzamiento: guía paso a paso

Esta guía lleva la academia de tu PC a internet. Los pasos que dicen **vos** necesitan tus cuentas o tu firma; el resto se puede hacer juntos en una sesión. Todo tiene plan gratuito, salvo lo que está marcado como pago.

Cuando termines, abrí el panel del administrador: el recuadro **Estado de la configuración** muestra qué está listo y qué falta.

## 0. Antes de empezar

- [ ] **Vos:** elegí el nombre definitivo y comprá el dominio (unos 10 dólares por año).
- [ ] **Vos:** pedile a un abogado que revise `/terminos` y `/privacidad`. Cuando estén aprobados, cambiá `LEGAL_REVIEWED` a `true` en `src/modules/legal/version.ts` para quitar el aviso de borrador.
- [ ] **Vos:** un hablante nativo de hebreo revisa los textos (ver `docs/PENDIENTES.md`).
- [ ] Mientras no cobres, Vercel Hobby (gratis) alcanza. Para cobrar, hay que pasar a Vercel Pro (unos 20 dólares por mes) u otro hosting.

## 1. Firebase (base de datos y cuentas)

1. **Vos:** creá un proyecto nuevo en <https://console.firebase.google.com>, separado de tus otros proyectos. El plan gratuito (Spark) alcanza.
2. *Authentication* → activá **Correo electrónico/contraseña**. En *Configuración → Política de contraseñas*, mínimo 8 caracteres.
3. *Authentication → Plantillas → Restablecimiento de contraseña*: URL de acción `https://TU-DOMINIO/he/nueva-clave`.
4. *Authentication → Configuración → Dominios autorizados*: agregá tu dominio y el de Vercel.
5. *Firestore* → crear base. Elegí una ubicación cercana a los alumnos (por ejemplo `me-west1`, Tel Aviv). La ubicación no se puede cambiar después.
6. *Configuración del proyecto → Cuentas de servicio* → **Generar clave privada**. Es un archivo secreto: no lo compartas ni lo subas a GitHub.
7. Publicá las reglas y los índices (en la terminal, con tu cuenta de Google):

   ```bash
   npx firebase login
   ```

   ```bash
   npx firebase deploy --only firestore --project TU-PROYECTO
   ```

8. Cargá el contenido inicial (curso A1, misiones, primer desafío y planes). Antes, creá en tu PC el archivo `.env.produccion.local` con las variables `FIREBASE_*` (las mismas que vas a cargar en Vercel en el paso 3). Ese archivo no se sube a GitHub.

   ```bash
   npm run contenido:a1 -- --produccion
   ```

## 2. Cloudflare R2 (videos)

Gratis hasta 10 GB, sin costo por reproducción. Los pasos detallados (depósito privado, token y regla CORS) están en el README, sección *Videos en Cloudflare R2*.

## 3. Vercel (el sitio)

1. **Vos:** entrá a <https://vercel.com> con la cuenta de GitHub **hebreo770** e importá el repositorio `hebreo770/hebreo`.
2. Cargá estas variables en *Settings → Environment Variables* (las secretas no van nunca a GitHub):

| Variable | Valor |
|---|---|
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase → Configuración del proyecto → Tus apps → Web |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | Del archivo de la cuenta de servicio (**secretas**) |
| `APP_SECRET` | Una frase larga y única, inventada por vos (**secreta**) |
| `CRON_SECRET` | Otra frase larga distinta (**secreta**) |
| `APP_URL` | `https://TU-DOMINIO` |
| `CONTACT_EMAIL` | El correo de contacto que aparece en la privacidad |
| `MEDIA_STORAGE`, `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Paso 2 (`MEDIA_STORAGE=r2`) |
| `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM` | Paso 4 |
| `AI_PROVIDER=off`, `STT_PROVIDER=off`, `TTS_PROVIDER=browser` | La IA local no corre en Vercel: los personajes usan reglas y la voz del navegador |

   **No** cargues `NEXT_PUBLIC_USE_FIREBASE_EMULATORS`, `FIRESTORE_EMULATOR_HOST` ni `FIREBASE_AUTH_EMULATOR_HOST`: son solo para tu PC.

3. *Settings → Domains*: conectá tu dominio.
4. Las tareas diarias ya están configuradas en `vercel.json`: Vercel las ejecuta una vez por día con `CRON_SECRET`.

## 4. Correos (Resend)

1. **Vos:** creá la cuenta en <https://resend.com> (gratis: 3.000 correos por mes).
2. Verificá tu dominio: Resend te da unos registros DNS para copiar en tu proveedor de dominio.
3. Creá una clave de API y cargala en Vercel como `RESEND_API_KEY`. `EMAIL_FROM`, por ejemplo: `Español para viajeros <avisos@TU-DOMINIO>`. `EMAIL_PROVIDER=resend`.

## 5. Primer administrador y puesta en marcha

1. Registrate en el sitio publicado con tu correo.
2. Hacé tu cuenta administradora:

   ```bash
   npm run admin:crear -- tu@correo.com --produccion
   ```

3. En el panel: revisá **Estado de la configuración**, cargá el enlace de Meet en **Agenda**, poné precios y publicá los planes en **Planes**, y subí los videos de la Semana 1 en **Videos**.
4. Probalo desde el celular, en hebreo y en español: registro, una lección, la ciudad, la plaza y una reserva.

## 6. Después de lanzar

- **Copias de seguridad:** `npm run backup -- --produccion` (manual). Las automáticas requieren el plan pago de Firebase.
- **Errores:** el panel del administrador muestra los últimos errores del servidor y de los navegadores.
- **Consumo:** con el plan gratuito de Firebase entran unos 50.000 lecturas y 20.000 escrituras por día. Si la academia crece, *Estadísticas* y la consola de Firebase muestran cuándo conviene pasar a pago.
- **IA en la nube:** para que los personajes conversen con IA en el sitio publicado hay que elegir un proveedor. Los pasos están en `docs/ARQUITECTURA.md`, sección *IA y voz*.
