import { loginUrl } from '@ipcharles/auth-client/react';

export const BASE = `${import.meta.env.VITE_API_URL ?? ''}/api`;

// Identity is the shared auth.ipcharles.com cookie; the API enforces access, so a 401 just means "sign in".
export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${BASE}${path}`, { ...init, credentials: 'include' }).then(res => {
    if (res.status === 401) location.assign(loginUrl());
    return res;
  });
}

export async function openCertificate(type: 'record' | 'staging', id: string) {
  const path = type === 'record' ? `/certificate/${id}` : `/staging/${id}/certificate`;
  // Open the tab synchronously so the popup blocker allows it, then point it at the signed URL.
  const tab = window.open('', '_blank');
  try {
    const res = await apiFetch(path);
    if (!res.ok) throw new Error('Certificate not found');
    const { url } = await res.json();
    if (tab) tab.location.href = url; else window.open(url, '_blank');
  } catch (e) {
    tab?.close();
    throw e;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(path, init);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? 'Request failed');
  }
  return res.json();
}

export const api = {
  upload: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{ results: any[]; count: number }>('/upload', {
      method: 'POST',
      body: fd,
    });
  },

  staging: {
    list: () => request<any[]>('/staging'),
    get: (id: string) => request<any>(`/staging/${id}`),
    accept: (id: string, overrides?: any) =>
      request(`/staging/${id}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(overrides ?? {}),
      }),
    reject: (id: string, reason?: string) =>
      request(`/staging/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      }),
    acceptAll: (year?: number) => request<{ accepted: number }>('/staging/accept-all', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ year }),
    }),
  },

  records: {
    list: () => request<any[]>('/records'),
    summary: () => request<{ rows: any[]; cisa_cycle: { start: number; end: number; hours: number; target: number } }>('/records/summary'),
    get: (id: string) => request<any>(`/records/${id}`),
    update: (id: string, data: any) =>
      request(`/records/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
  },
};
