# Cuentas Claras

App para dividir cualquier gasto compartido entre amigos: una salida de fin de semana, un asado, el departamento o un viaje. Todo gratis y sin límites.

Funciona en la web y en iPhone y Android, con una sola base de código ([Expo](https://expo.dev) + React Native). El alcance completo está en el documento de alcance del proyecto.

## Tecnología

- **App:** Expo (React Native + Expo Router), TypeScript.
- **Base de datos y usuarios:** [Supabase](https://supabase.com) (Postgres). El esquema está en `supabase/migrations/`.
- **Web:** se publica en Vercel (`vercel.json`).
- **Tiendas:** builds de iPhone y Android con EAS.

## Cómo correrla

```bash
npm install
cp .env.example .env.local   # completar con los datos de Supabase
npm run web                  # o npm run ios / npm run android
```

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run web` | Levanta la app en el navegador |
| `npm test` | Corre las pruebas de la lógica de balances |
| `npm run test:db` | Prueba las migraciones y los permisos en un Postgres en memoria |
| `npm run typecheck` | Revisa los tipos de TypeScript |
| `npm run lint` | Revisa el estilo del código |
| `npm run build:web` | Genera la web en `dist/` (lo usa Vercel) |

## Configurar Supabase

1. Crear un proyecto en Supabase (o desde el Marketplace de Vercel).
2. Correr las migraciones de `supabase/migrations/` en orden (`0001`, `0002`, ...) en el editor SQL.
3. Copiar la URL y la clave publicable en `.env.local` y en las variables de entorno de Vercel.

## Plan del MVP

1. Base del proyecto ← **acá estamos**
2. Ingreso (email, Google y Apple) y perfil con alias
3. Grupos e invitaciones (con invitados sin cuenta)
4. Gastos y formas de dividir
5. Balances, deudas simplificadas y saldar
6. Monedas (dólar oficial y blue)
7. Resumen del grupo
8. Publicación en las tiendas
