/**
 * La API vive en el mismo origen que la web: en Netlify, /api/* lo atiende una función (netlify.toml);
 * en desarrollo, el proxy de Vite lo reenvía a `npm run api`.
 */
export function apiUrl(path: string): string {
  return path;
}
