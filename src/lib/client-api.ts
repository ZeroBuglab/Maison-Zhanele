export async function requestJson<T = void>(url: string, fallback: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...options }).catch(() => null);
  if (!response) throw new Error(fallback);
  if (response.status === 204) return undefined as T;

  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(typeof data?.error === 'string' ? data.error : fallback);
  return data as T;
}

export function jsonRequest(method: 'POST' | 'PATCH', data: object): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) };
}
