const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) || '/api/v1';

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  phase: number;
  supabaseConfigured: boolean;
  timestamp: string;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string } = {}
): Promise<T> {
  const { token, headers, ...rest } = options;
  const response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : { Authorization: 'Bearer demo-session-token' }),
      ...headers,
    },
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(errBody.error || `Request failed (${response.status})`);
  }

  return response.json() as Promise<T>;
}

export async function checkApiHealth(): Promise<HealthResponse | null> {
  try {
    return await apiFetch<HealthResponse>('/health');
  } catch {
    return null;
  }
}
