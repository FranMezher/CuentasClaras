// Links públicos de la app. Cambiar WEB_URL cuando esté definido el dominio de Vercel.
export const WEB_URL = 'https://cuentasclaras.app';

export const inviteUrl = (code: string) => `${WEB_URL}/u/${code}`;
