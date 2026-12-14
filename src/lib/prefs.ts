// Preferencias guardadas en el dispositivo (tema, últimas cotizaciones, invitación pendiente).
// En iPhone y Android, localStorage lo provee expo-sqlite; en la web, el navegador.
import 'expo-sqlite/localStorage/install';

export function getPref<T>(key: string, fallback: T): T {
  try {
    const raw = globalThis.localStorage?.getItem(`cc.${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function setPref(key: string, value: unknown): void {
  try {
    if (value === null || value === undefined) globalThis.localStorage?.removeItem(`cc.${key}`);
    else globalThis.localStorage?.setItem(`cc.${key}`, JSON.stringify(value));
  } catch {
    // Sin almacenamiento disponible: la preferencia dura hasta cerrar la app.
  }
}
