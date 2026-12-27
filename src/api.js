const FALLBACK_API_URL =
  'https://script.google.com/macros/s/AKfycbwicqPZZ0s3X4bNIyAwAfnPAeRDRkEvbvAkibYNQKLH6yBs17jKkTi3gWh6LiCuhgM/exec';

const API_URL = (
  import.meta.env.VITE_GAS_API_URL ||
  import.meta.env.VITE_API_URL ||
  FALLBACK_API_URL
).trim();
const DEFAULT_TIMEOUT_MS = 20000;

async function fetchWithTimeout(
  url,
  options = {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
) {
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch (_) {
    throw new Error(
      'URL API Apps Script tidak valid. Cek VITE_GAS_API_URL / VITE_API_URL.',
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(parsedUrl.toString(), {
      ...options,
      signal: controller.signal,
    });

    const rawText = await res.text();
    let json = null;

    try {
      json = rawText ? JSON.parse(rawText) : null;
    } catch (_) {
      throw new Error(
        `Respons server tidak valid (HTTP ${res.status}). Coba muat ulang.`,
      );
    }

    if (!res.ok) {
      throw new Error(json?.error || `Permintaan gagal (HTTP ${res.status}).`);
    }

    if (json && json.ok === false) {
      throw new Error(
        json.error || 'Terjadi kesalahan pada server Apps Script.',
      );
    }

    return json && 'data' in json ? json.data : json;
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(
        `Koneksi ke Google Sheets melewati batas waktu (${Math.round(timeoutMs / 1000)} detik). Coba lagi.`,
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function apiGet(action, params = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const url = new URL(API_URL);
  url.searchParams.set('action', action);

  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      url.searchParams.set(k, String(v));
    }
  });

  return fetchWithTimeout(url.toString(), { method: 'GET' }, timeoutMs);
}

export function apiPost(action, payload = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return fetchWithTimeout(
    API_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, payload }),
    },
    timeoutMs,
  );
}

export async function fetchKurs() {
  try {
    const res = await apiGet('kurs');
    if (res && res.ratesIDR) return res;
  } catch (_) {
    // fallback ke cache lokal jika offline / endpoint belum di-deploy
  }
  return null;
}
