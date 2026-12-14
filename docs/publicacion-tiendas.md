# Publicar en Google Play y App Store

Qué falta para subir Cuentas Claras a las tiendas y qué medidas de seguridad tomar antes de tener usuarios reales.

- **Quién lo hace:**
  - **(código):** se resuelve en el repo.
  - **(vos):** necesita tus cuentas, pagos o paneles (Supabase, Google, Apple, Vercel).
- **Prioridad:**
  - **🔴** bloquea la publicación o es un riesgo real.
  - **🟡** muy recomendable antes de lanzar.
  - **⚪** puede esperar.

Las reglas de las tiendas cambian seguido: antes de enviar, revisá las guías vigentes de [App Review](https://developer.apple.com/app-store/review/guidelines/) y de [Google Play](https://play.google.com/about/developer-content-policy/).

## 1. Cuentas y costos

- [ ] 🔴 **Apple Developer Program**: US$ 99 por año (vos). Sin esto no hay App Store ni "Iniciar sesión con Apple".
- [ ] 🔴 **Google Play Console**: US$ 25, pago único (vos). Hay que verificar la identidad.
- [ ] 🔴 **Prueba cerrada en Google Play**: las cuentas personales nuevas tienen que hacer una prueba cerrada con al menos **12 personas durante 14 días seguidos** antes de poder publicar en producción (vos). Conviene empezar cuanto antes: es lo que más tarda.
- [ ] 🟡 **Plan Pro de Supabase**: US$ 25 por mes (vos). Con el plan gratis:
  - el proyecto se pausa si no tiene actividad;
  - no hay copias de seguridad descargables.

  Para producción no sirve.
- [ ] 🟡 **Dominio propio**: lo necesitan el mail, los links de invitación, la política de privacidad y el soporte (vos, y después el código).

## 2. Lo que piden las dos tiendas

- [ ] 🔴 **Borrar la cuenta desde la app** (código):
  - Apple y Google lo exigen si la app permite crear cuentas.
  - Google además pide un link web para pedir el borrado sin instalar la app.
  - Hay que decidir qué pasa con los grupos: lo razonable es que la persona quede como "invitado" con su nombre, para no romper los balances de los demás, y que se borren su email, su usuario, su alias y sus tokens.
- [ ] 🔴 **Política de privacidad y Términos**:
  - Tienen que ser páginas públicas, por ejemplo `/privacidad` y `/terminos` en la web (código, y el texto lo revisás vos).
  - La bienvenida dice "Al continuar aceptás los Términos y la Política de privacidad", pero hoy no son links ni existen.
  - Tienen que explicar qué datos se guardan: email, nombre, usuario, alias bancario, gastos y montos.
- [ ] 🔴 **Cuenta de prueba para la revisión**: Apple (y a veces Google) necesitan un usuario y una contraseña que funcionen, con un grupo de ejemplo cargado (vos).
- [ ] 🔴 **Íconos y pantalla de inicio propios** (vos con diseño, código para configurarlos). Los de `assets/images` parecen los del template de Expo: fondo `#E6F4FE` y splash `#208AEF`. Tienen que ser el logo de Cuentas Claras.
- [ ] 🔴 **Capturas de pantalla y textos de la ficha** (vos):
  - nombre, subtítulo, descripción, palabras clave y categoría (Finanzas);
  - capturas en los tamaños que pide cada tienda.
- [ ] 🟡 **Mail y página de soporte**: las dos tiendas piden un contacto (vos).

## 3. App Store (iPhone)

- [ ] 🔴 **Regla de "Iniciar sesión con Apple"**:
  - Si en el iPhone se ofrece Google, Apple exige ofrecer también un ingreso equivalente que cuide la privacidad. En la práctica: "Iniciar sesión con Apple".
  - Con solo email y contraseña no hace falta.
  - El código ya lo soporta; falta activarlo en Supabase (vos).
- [ ] 🔴 **Privacidad en App Store Connect** ("App Privacy"): declarar qué datos se juntan y para qué (vos). Tiene que coincidir con la política de privacidad.
- [ ] 🟡 **Cifrado para exportación**: agregar `ios.config.usesNonExemptEncryption: false` en `app.json`, así no lo pregunta en cada versión (código).
- [ ] 🟡 **iPad**: hoy la app es solo para iPhone, porque no tiene `supportsTablet`. Si se activa, Apple pide capturas de iPad.
- [ ] ⚪ **TestFlight**: probar con amigos antes de enviar a revisión.

## 4. Google Play (Android)

- [ ] 🔴 **Formulario "Seguridad de los datos"** (Data safety) (vos): qué datos, si se cifran en tránsito (sí) y cómo pedir el borrado.
- [ ] 🔴 **Clasificación de contenido** (cuestionario IARC) y **público objetivo** (vos). La app no es para menores de 13.
- [ ] 🔴 **Formato `.aab` y firma**: EAS genera el bundle y guarda la clave de firma; activar *Play App Signing* (código y vos).
- [ ] 🟡 **Página de borrado de cuenta** (link web): ver la parte 2.

## 5. Configuración de la app para compilar y publicar

- [ ] 🔴 **EAS**:
  - `eas init` y un `eas.json` con los perfiles `development`, `preview` y `production` (código y vos para el login).
  - Hoy no existe `eas.json`.
- [ ] 🔴 **Variables de entorno en EAS**: `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`eas env:create`) (vos). Solo la clave publicable.
- [ ] 🔴 **Números de versión**: `autoIncrement` en el perfil de producción, para no repetir `buildNumber` ni `versionCode` (código).
- [ ] 🔴 **Probar en teléfonos reales**: hasta ahora solo se probó la web. Falta un build de desarrollo en Android y en iPhone, y repasar todas las pantallas (vos y código).
- [ ] 🟡 **Links de invitación que abran la app** (código, y vos para el dominio):
  - iPhone: `associatedDomains` y `apple-app-site-association`;
  - Android: `intentFilters` con `autoVerify` y `assetlinks.json`.
- [ ] 🟡 **Redirect URLs de Supabase**: agregar `cuentasclaras://**`. Lo necesitan "Me olvidé la contraseña" y Google y Apple en el teléfono (vos).
- [ ] 🟡 **Aviso de "sin conexión"** y mensajes de error si se corta internet (código).
- [ ] 🟡 **Publicar las Edge Functions** (`api` y `fetch-rates`) y programar las cotizaciones (vos con `supabase login`, después código). Sin `fetch-rates`, la app usa cotizaciones de referencia fijas.
- [ ] ⚪ **Actualizaciones sin pasar por la tienda** (`eas update`) para arreglos chicos.

## 6. Seguridad

### Lo que ya está

- Permisos por fila (RLS) en todas las tablas: cada persona ve solo sus grupos.
- Los gastos, pagos y miembros se escriben solo con funciones de la base que validan que seas miembro y que los montos sumen bien; no se puede escribir directo en las tablas.
- La app usa solo la clave publicable; la secreta está solo en el servidor.
- Tokens de la API:
  - se guarda solo su hash;
  - tienen permisos por tipo de acción;
  - se pueden revocar;
  - tienen un límite de 60 pedidos por minuto.
- Pruebas automáticas de la base y la API en cada PR (CI).

### Urgente (antes de cualquier usuario real)

- [ ] 🔴 **Cambiar la contraseña de la base** (vos): se mostró parcialmente en una sesión de trabajo. Está en Supabase → Project Settings → Database → Reset database password. Después hay que actualizarla en `.env.local` y en Vercel.
- [ ] 🔴 **Limpiar el modo prueba** (vos):
  - borrar la variable `EXPO_PUBLIC_INGRESO_SIN_VERIFICAR` en Vercel;
  - borrar los usuarios creados con ese modo, porque su contraseña se deduce del email.
- [ ] 🔴 **Prender "Confirm email" y configurar SMTP propio** (vos): sin confirmación, cualquiera puede crear una cuenta con el email de otra persona. Con SMTP propio también se pueden editar las plantillas de los mails.
- [ ] 🔴 **Largo mínimo de contraseña en Supabase: 8** (vos). La app pide 8, pero Supabase acepta 6 si alguien llama directo a la API.
- [ ] 🔴 **Guardar la sesión cifrada en el teléfono** (código):
  - hoy el token de sesión queda en SQLite sin cifrar;
  - hay que pasarlo a `expo-secure-store` (Keychain o Keystore) con el patrón que recomienda Supabase para sesiones grandes.

### Antes de lanzar

- [ ] 🟡 **CAPTCHA** en registro, ingreso y recuperación (Cloudflare Turnstile o hCaptcha), para frenar bots y la creación masiva de cuentas. Se activa en Supabase (vos) y se integra en la app (código).
- [ ] 🟡 **Límites de pedidos de Auth** en Supabase (Rate Limits): revisarlos para registro, ingreso y mails (vos).
- [ ] 🟡 **No revelar si un email está registrado** (código): hoy el registro dice "Ya hay una cuenta con ese email". Con "Confirm email" prendido conviene un mensaje neutro ("Si el email es nuevo, te llega un mail para confirmar").
- [ ] 🟡 **Security Advisor y Performance Advisor de Supabase** (vos los corrés y código arregla lo que marquen).
- [ ] 🟡 **Protección contra contraseñas filtradas** (Pro de Supabase, vos).
- [ ] 🟡 **Encabezados de seguridad en la web** (`vercel.json`) (código):
  - `Content-Security-Policy`;
  - `X-Frame-Options` o `frame-ancestors`;
  - `Referrer-Policy`;
  - `Permissions-Policy`.
- [ ] 🟡 **Errores y caídas** (código y vos para la cuenta): Sentry (tiene integración con Expo), para enterarse de los errores en los teléfonos.
- [ ] 🟡 **Dependencias** (código): Dependabot en GitHub y `npm audit` en CI.
- [ ] 🟡 **Copias de seguridad**: con el plan Pro hay copias diarias. Conviene probar una restauración una vez (vos).
- [ ] 🟡 **Secretos sin usar en Vercel** (vos): la integración cargó la service role key, la secret key, el JWT secret y la contraseña de Postgres. La web no los usa, porque solo se incluyen las variables `EXPO_PUBLIC_`. Si no los va a usar ninguna función de Vercel, se pueden sacar para reducir riesgos.

### Datos personales

- [ ] 🟡 **Ley 25.326 de Protección de Datos Personales**: la política de privacidad tiene que cumplirla. Además, revisá con un abogado si corresponde inscribir la base en la AAIP (vos). Si va a haber usuarios de Europa, también aplica el RGPD.
- [ ] 🟡 **Alias bancario**: lo ven los miembros de tus grupos. Decirlo claramente en la app y en la política de privacidad.
- [ ] ⚪ **Tokens de la API**: fecha de vencimiento opcional y registro de uso (quién cargó qué y cuándo).

## Orden sugerido

1. Lo urgente de seguridad (parte 6) y borrar la cuenta desde la app.
2. EAS, un build de desarrollo y pruebas en teléfonos reales.
3. Dominio, SMTP, privacidad y términos, íconos.
4. Prueba cerrada en Google Play: arrancarla apenas haya un build estable, porque son 14 días.
5. TestFlight, fichas de las tiendas y envío a revisión.
