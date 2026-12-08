import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.warn('Supabase environment variables are missing. Check .env configuration.');
}

export const supabase = createClient(SUPABASE_URL || '', SUPABASE_ANON_KEY || '', {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

const DM_TOKEN_KEY = 'dumat_dm_session_token';
const DEVICE_TOKEN_KEY = 'dumat_player_device_token';

export const tokenStore = {
  getDmToken: () => localStorage.getItem(DM_TOKEN_KEY),
  setDmToken: (token: string | null) => {
    if (token) localStorage.setItem(DM_TOKEN_KEY, token);
    else localStorage.removeItem(DM_TOKEN_KEY);
  },
  getDeviceToken: () => localStorage.getItem(DEVICE_TOKEN_KEY),
  setDeviceToken: (token: string | null) => {
    if (token) localStorage.setItem(DEVICE_TOKEN_KEY, token);
    else localStorage.removeItem(DEVICE_TOKEN_KEY);
  },
};

export interface CodexError extends Error {
  status?: number;
}

export async function callCodex<T = unknown>(
  action: string,
  payload: Record<string, unknown> = {},
  options: { useDmToken?: boolean; useDeviceToken?: boolean } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_ANON_KEY,
  };

  if (options.useDmToken !== false) {
    const dmToken = tokenStore.getDmToken();
    if (dmToken) headers['x-dumat-dm-token'] = dmToken;
  }

  if (options.useDeviceToken !== false) {
    const deviceToken = tokenStore.getDeviceToken();
    if (deviceToken) headers['x-dumat-device-token'] = deviceToken;
  }

  const response = await fetch(`${SUPABASE_URL}/functions/v1/codex`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action, ...payload }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err: CodexError = new Error(
      typeof data?.error === 'string' ? data.error : `Request failed (${response.status})`,
    );
    err.status = response.status;
    throw err;
  }
  return data as T;
}

export function subscribeToCodexSync(
  onSync: (payload: { scope?: string; id?: string | null }) => void,
): () => void {
  const channel = supabase
    .channel('dumat-sync')
    .on('broadcast', { event: 'sync' }, (message) => {
      onSync((message.payload as { scope?: string; id?: string | null }) ?? {});
    })
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export function detectDeviceLabel(): string {
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone (Safari)';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android Device';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Macintosh/i.test(ua)) return 'Mac';
  return 'Web Browser';
}
