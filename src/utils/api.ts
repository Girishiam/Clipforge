const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim();

/**
 * Normalizes the optional backend base URL (e.g. https://clipforge-api.onrender.com)
 * Falls back to same-origin relative paths when unset (local dev or full-stack Docker deploy).
 */
export const API_BASE_URL = RAW_API_BASE.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}
