// src/shared/api/client.ts
export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
).replace(/\/+$/, '');

export const apiClient = async <T = unknown>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> => {
  const token = localStorage.getItem('access_token');

  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (import.meta.env.VITE_STAND_ENABLED === 'true' && !endpoint.startsWith('/stand/')) {
    window.dispatchEvent(new CustomEvent('stand-response', {
      detail: `${options.method ?? 'GET'} ${endpoint.split('?')[0]} · ${response.status}`,
    }));
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const rawDetail = errorData.detail;
    const detail = Array.isArray(rawDetail)
      ? rawDetail.map((item: { msg?: string }) => item.msg).join(', ')
      : typeof rawDetail === 'string'
        ? rawDetail
        : rawDetail?.message || rawDetail?.code;
    throw new Error(detail || 'Ошибка запроса');
  }

  return response.json() as Promise<T>;
};
