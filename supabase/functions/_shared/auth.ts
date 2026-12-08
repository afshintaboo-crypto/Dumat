import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-dumat-dm-token, x-dumat-device-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}

export function createAdminClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !serviceKey) {
    throw new Error('Missing Supabase environment configuration.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function randomToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function randomVerificationCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes).map((b) => alphabet[b % alphabet.length]);
  return `${chars.slice(0, 3).join('')}-${chars.slice(3, 6).join('')}`;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

export type Actor =
  | { role: 'dm'; sessionId: string; displayName: string }
  | {
      role: 'player';
      playerId: string;
      deviceId: string;
      status: 'pending' | 'approved' | 'revoked';
      displayName: string;
    };

export async function resolveDmSession(
  supabase: SupabaseClient,
  dmToken: string | null,
): Promise<{ sessionId: string; expiresAt: string } | null> {
  if (!dmToken) return null;
  const tokenHash = await sha256Hex(dmToken);
  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('dm_sessions')
    .select('id, expires_at, revoked_at')
    .eq('token_hash', tokenHash)
    .is('revoked_at', null)
    .gt('expires_at', nowIso)
    .maybeSingle();

  if (error || !data) return null;
  return { sessionId: data.id, expiresAt: data.expires_at };
}

export async function resolvePlayerDevice(
  supabase: SupabaseClient,
  deviceToken: string | null,
): Promise<{
  deviceId: string;
  playerId: string;
  displayName: string;
  status: 'pending' | 'approved' | 'revoked';
  verificationCode: string;
} | null> {
  if (!deviceToken) return null;
  const tokenHash = await sha256Hex(deviceToken);
  const { data, error } = await supabase
    .from('player_devices')
    .select('id, player_id, status, verification_code, players(id, display_name)')
    .eq('token_hash', tokenHash)
    .maybeSingle();

  if (error || !data || !data.players) return null;
  const playerObj = Array.isArray(data.players) ? data.players[0] : data.players;
  if (!playerObj) return null;

  await supabase
    .from('player_devices')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('id', data.id);

  return {
    deviceId: data.id,
    playerId: data.player_id,
    displayName: playerObj.display_name,
    status: data.status,
    verificationCode: data.verification_code,
  };
}

export async function broadcastSync(
  scope: 'characters' | 'devices' | 'rolls' | 'homebrew' | 'notifications',
  id?: string,
): Promise<void> {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) return;

  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            topic: 'realtime:dumat-sync',
            event: 'sync',
            payload: { scope, id: id ?? null, ts: Date.now() },
          },
        ],
      }),
    });
  } catch {
    // Best-effort live ping; client still persists and refreshes normally
  }
}
