# Puesta en marcha del backend

Pasos para dejar Cuentas Claras funcionando con Supabase. Sin estos pasos, la app arranca en **modo local**: todo en memoria y sin cuentas.

## 1. Proyecto de Supabase

1. Crear el proyecto en [supabase.com](https://supabase.com). Conviene tener uno para desarrollo y otro para producción.
2. Instalar la CLI y vincular el repo:

   ```bash
   npx supabase login
   npx supabase link --project-ref <ref-del-proyecto>
   ```

3. Aplicar las migraciones (`supabase/migrations/0001` a `0005`):

   ```bash
   npx supabase db push
   ```

4. Generar los tipos de TypeScript (y regenerarlos con cada migración nueva):

   ```bash
   npx supabase gen types typescript --linked > src/lib/database.types.ts
   ```

## 2. Variables de entorno de la app

En `.env.local` (desarrollo), en Vercel (web) y en EAS (`eas env:create`, iPhone y Android):

```
EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Solo la clave **publicable**. La clave secreta nunca va en la app.

En Vercel, si la base se conectó con la integración de Supabase, no hace falta cargarlas a mano: el `buildCommand` de `vercel.json` usa `SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` cuando no hay variables `EXPO_PUBLIC_`.

## 3. Ingreso de usuarios (Authentication)

- **URL Configuration:**
  - Site URL: la URL de la web en Vercel.
  - Redirect URLs: esa misma URL, `cuentasclaras://**` (iPhone y Android) y, para desarrollo, `exp://**` y `http://localhost:8081`.
- **Email y contraseña** (el ingreso principal): registro con email, usuario y contraseña (migración `0006`).
  - Si *Confirm email* está apagado (*Sign In / Providers → Email*), se entra apenas se crea la cuenta. Si está prendido, Supabase manda un mail para confirmar y la app lo avisa.
  - "Me olvidé la contraseña" manda un link que vuelve a `/nueva-clave`: tiene que estar permitido en Redirect URLs.
  - Para producción, configurar un SMTP propio: el de Supabase manda muy pocos mails por hora y no deja editar las plantillas.
- **Google y Apple:** los botones aparecen solos en la bienvenida cuando el proveedor está activo en Supabase (la app lo consulta en `/auth/v1/settings`).
- **Google:**
  1. En [Google Cloud Console](https://console.cloud.google.com/apis/credentials): crear un proyecto, configurar la pantalla de consentimiento (externa) y crear un *OAuth Client ID* de tipo **Web application**.
  2. En *Authorized redirect URIs*, poner la *Callback URL* que muestra Supabase en *Providers → Google* (`https://<ref>.supabase.co/auth/v1/callback`).
  3. Copiar el Client ID y el Client Secret en *Providers → Google* y activarlo.
- **Apple** (necesita la cuenta paga de Apple Developer):
  - En iPhone se usa el inicio nativo: agregar el bundle id `com.franmezher.cuentasclaras` en *Providers → Apple → Client IDs*.
  - Para Android y web, configurar además un Services ID con su clave (`.p8`).

## 4. Edge Functions

```bash
npx supabase functions deploy api --no-verify-jwt
npx supabase functions deploy fetch-rates
```

- **`api`:** la API pública (ver [api.md](api.md)). Se publica sin verificación de JWT porque usa tokens propios; la configuración está en `supabase/config.toml`. Usa solo la clave publicable.
- **`fetch-rates`:** trae las cotizaciones de dolarapi.com y actualiza `exchange_rates`. Usa la clave secreta, que Supabase le inyecta en el servidor.

## 5. Cotizaciones automáticas (cada 30 minutos)

En el editor SQL, con las extensiones `pg_cron` y `pg_net` activadas (*Database → Extensions*):

```sql
-- Guardar la URL y una clave en Vault (una sola vez).
select vault.create_secret('https://<ref>.supabase.co', 'project_url');
select vault.create_secret('<clave anon o publicable>', 'functions_key');

select cron.schedule('cotizaciones', '*/30 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/fetch-rates',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'functions_key'),
      'Content-Type', 'application/json'),
    body := '{}'::jsonb
  );
$$);
```

Para cargar las primeras cotizaciones sin esperar: `npx supabase functions invoke fetch-rates` o un `curl` a la función.

## 6. Links de invitación

Los links tienen la forma `https://<dominio>/u/<código>`.

- Cambiar `WEB_URL` en `src/lib/links.ts` por el dominio real.
- En la web ya funcionan: `vercel.json` manda todas las rutas a la app.
- Para que en el teléfono abran la app y no el navegador, agregar en `app.json`:
  - en iPhone, `ios.associatedDomains: ["applinks:<dominio>"]`, y publicar el archivo `apple-app-site-association`;
  - en Android, un `intentFilters` con `autoVerify` y el archivo `assetlinks.json`.

## 7. Integración continua (GitHub Actions)

- **`.github/workflows/ci.yml`:** en cada PR corre lint, typecheck, las pruebas de la app y las de la base (`npm run test:db`).
- **`.github/workflows/deploy-supabase.yml`:** al hacer merge a `main`, aplica las migraciones y publica las funciones. Necesita estos secrets del repo:
  - `SUPABASE_ACCESS_TOKEN`
  - `SUPABASE_DB_PASSWORD`
  - `SUPABASE_PROJECT_REF`

  Si faltan, el workflow avisa y no hace nada.
