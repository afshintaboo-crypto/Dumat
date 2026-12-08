import {
  broadcastSync,
  constantTimeEqual,
  corsHeaders,
  createAdminClient,
  errorResponse,
  jsonResponse,
  randomToken,
  randomVerificationCode,
  resolveDmSession,
  resolvePlayerDevice,
  sha256Hex,
} from '../_shared/auth.ts';
import { createStarterSheet } from '../_shared/starterSheet.ts';

function stripDmOnlyFields<T extends Record<string, unknown>>(charRow: T): Omit<T, 'dm_notes'> {
  const { dm_notes: _omit, ...rest } = charRow;
  const rawSheet = rest.sheet as Record<string, unknown> | undefined;
  if (rawSheet && Array.isArray(rawSheet.features)) {
    const visibleFeatures = rawSheet.features.filter(
      (f) => !(f && typeof f === 'object' && (f as { hiddenFromPlayer?: boolean }).hiddenFromPlayer),
    );
    return { ...rest, sheet: { ...rawSheet, features: visibleFeatures } };
  }
  return rest;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return errorResponse('Invalid JSON payload', 400);
  }

  const action = typeof body.action === 'string' ? body.action : '';
  if (!action) {
    return errorResponse('Missing action', 400);
  }

  try {
    const supabase = createAdminClient();
    const dmToken = req.headers.get('x-dumat-dm-token');
    const deviceToken = req.headers.get('x-dumat-device-token');

    // ------------------------------------------------------------------
    // 1. DM AUTHENTICATION
    // ------------------------------------------------------------------
    if (action === 'dm.login') {
      const secretKey = typeof body.secretKey === 'string' ? body.secretKey : '';
      const expectedSecret = Deno.env.get('DM_SECRET_KEY') ?? '';
      if (!expectedSecret) {
        return errorResponse('DM_SECRET_KEY is not configured on the server.', 500);
      }

      const clientIp =
        req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        req.headers.get('cf-connecting-ip') ||
        'unknown';

      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const { count: failCount } = await supabase
        .from('dm_login_attempts')
        .select('id', { count: 'exact', head: true })
        .eq('client_key', clientIp)
        .eq('success', false)
        .gte('attempted_at', tenMinutesAgo);

      if ((failCount ?? 0) >= 5) {
        return errorResponse(
          'Too many failed DM login attempts. Please wait 10 minutes before trying again.',
          429,
        );
      }

      const matches = secretKey.length > 0 && constantTimeEqual(secretKey, expectedSecret);
      await supabase.from('dm_login_attempts').insert({
        client_key: clientIp,
        success: matches,
      });

      if (!matches) {
        return errorResponse('Invalid DM secret key.', 401);
      }

      const rawSessionToken = randomToken(32);
      const tokenHash = await sha256Hex(rawSessionToken);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim() : 'DM Console';

      const { error: insertErr } = await supabase.from('dm_sessions').insert({
        token_hash: tokenHash,
        label,
        expires_at: expiresAt,
      });

      if (insertErr) {
        return errorResponse('Failed to create DM session.', 500);
      }

      return jsonResponse({ dmToken: rawSessionToken, expiresAt });
    }

    if (action === 'dm.logout') {
      if (dmToken) {
        const tokenHash = await sha256Hex(dmToken);
        await supabase
          .from('dm_sessions')
          .update({ revoked_at: new Date().toISOString() })
          .eq('token_hash', tokenHash);
      }
      return jsonResponse({ ok: true });
    }

    // ------------------------------------------------------------------
    // 2. PLAYER DEVICE REQUEST & STATUS
    // ------------------------------------------------------------------
    if (action === 'player.requestAccess') {
      const rawName = typeof body.playerName === 'string' ? body.playerName.trim() : '';
      const deviceLabel =
        typeof body.deviceLabel === 'string' && body.deviceLabel.trim()
          ? body.deviceLabel.trim().slice(0, 80)
          : 'Adventurer Device';

      if (rawName.length < 2 || rawName.length > 40) {
        return errorResponse('Please enter a player name between 2 and 40 characters.', 400);
      }

      const normalizedName = rawName.toLowerCase().replace(/\s+/g, ' ');

      let { data: player } = await supabase
        .from('players')
        .select('id, display_name, normalized_name')
        .eq('normalized_name', normalizedName)
        .maybeSingle();

      if (!player) {
        const { data: createdPlayer, error: createPlayerErr } = await supabase
          .from('players')
          .insert({ display_name: rawName, normalized_name: normalizedName })
          .select('id, display_name, normalized_name')
          .single();

        if (createPlayerErr || !createdPlayer) {
          return errorResponse('Could not register player profile.', 500);
        }
        player = createdPlayer;
      }

      const rawDeviceToken = randomToken(32);
      const tokenHash = await sha256Hex(rawDeviceToken);
      const verificationCode = randomVerificationCode();

      const { data: device, error: deviceErr } = await supabase
        .from('player_devices')
        .insert({
          player_id: player.id,
          device_label: deviceLabel,
          token_hash: tokenHash,
          verification_code: verificationCode,
          status: 'pending',
        })
        .select('id, status, verification_code, device_label, created_at')
        .single();

      if (deviceErr || !device) {
        return errorResponse('Could not register this device.', 500);
      }

      await broadcastSync('devices', device.id);

      return jsonResponse({
        deviceToken: rawDeviceToken,
        status: device.status,
        verificationCode: device.verification_code,
        player: { id: player.id, displayName: player.display_name },
      });
    }

    if (action === 'player.status') {
      const device = await resolvePlayerDevice(supabase, deviceToken);
      if (!device) {
        return jsonResponse({ recognized: false });
      }

      if (device.status !== 'approved') {
        return jsonResponse({
          recognized: true,
          status: device.status,
          verificationCode: device.verificationCode,
          player: { id: device.playerId, displayName: device.displayName },
          characters: [],
          rolls: [],
        });
      }

      const [{ data: chars }, { data: rolls }, { data: homebrew }, { data: notifications }] =
        await Promise.all([
          supabase
            .from('characters')
            .select('*')
            .eq('player_id', device.playerId)
            .eq('archived', false)
            .order('updated_at', { ascending: false }),
          supabase
            .from('dice_rolls')
            .select('*')
            .eq('is_secret', false)
            .order('created_at', { ascending: false })
            .limit(30),
          supabase
            .from('homebrew_entries')
            .select('*')
            .eq('is_public_to_players', true)
            .order('updated_at', { ascending: false }),
          supabase
            .from('player_notifications')
            .select('*')
            .eq('player_id', device.playerId)
            .order('created_at', { ascending: false })
            .limit(25),
        ]);

      return jsonResponse({
        recognized: true,
        status: device.status,
        verificationCode: device.verificationCode,
        player: { id: device.playerId, displayName: device.displayName },
        characters: (chars ?? []).map((c) => stripDmOnlyFields(c)),
        rolls: rolls ?? [],
        homebrew: homebrew ?? [],
        notifications: notifications ?? [],
      });
    }

    // ------------------------------------------------------------------
    // 3. DM-ONLY OPERATIONS
    // ------------------------------------------------------------------
    const dmSession = await resolveDmSession(supabase, dmToken);

    if (action.startsWith('dm.')) {
      if (!dmSession) {
        return errorResponse('DM authorization required.', 401);
      }

      if (action === 'dm.verify') {
        return jsonResponse({ valid: true, expiresAt: dmSession.expiresAt });
      }

      if (action === 'dm.dashboard') {
        const [{ data: players }, { data: devices }, { data: characters }, { data: rolls }, { data: homebrew }] =
          await Promise.all([
            supabase.from('players').select('*').order('display_name', { ascending: true }),
            supabase
              .from('player_devices')
              .select('id, player_id, device_label, verification_code, status, last_seen_at, approved_at, created_at, players(display_name)')
              .order('created_at', { ascending: false }),
            supabase
              .from('characters')
              .select('*')
              .eq('archived', false)
              .order('updated_at', { ascending: false }),
            supabase
              .from('dice_rolls')
              .select('*')
              .order('created_at', { ascending: false })
              .limit(40),
            supabase
              .from('homebrew_entries')
              .select('*')
              .order('updated_at', { ascending: false }),
          ]);

        return jsonResponse({
          players: players ?? [],
          devices: devices ?? [],
          characters: characters ?? [],
          rolls: rolls ?? [],
          homebrew: homebrew ?? [],
        });
      }

      if (action === 'dm.approveDevice') {
        const deviceId = typeof body.deviceId === 'string' ? body.deviceId : '';
        const status = body.status === 'approved' || body.status === 'revoked' ? body.status : null;
        if (!deviceId || !status) {
          return errorResponse('Invalid deviceId or status.', 400);
        }

        const { data: updated, error: updErr } = await supabase
          .from('player_devices')
          .update({
            status,
            approved_at: status === 'approved' ? new Date().toISOString() : null,
          })
          .eq('id', deviceId)
          .select('id, status')
          .single();

        if (updErr || !updated) {
          return errorResponse('Device not found.', 404);
        }

        await broadcastSync('devices', deviceId);
        return jsonResponse({ device: updated });
      }

      if (action === 'dm.createCharacter') {
        const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'Unnamed Hero';
        const ruleset =
          body.ruleset === '2014' || body.ruleset === '2024' || body.ruleset === 'homebrew'
            ? body.ruleset
            : '2014';
        const playerId = typeof body.playerId === 'string' && body.playerId ? body.playerId : null;
        const starter = createStarterSheet(name, ruleset);
        const customSheet =
          body.sheet && typeof body.sheet === 'object' ? body.sheet : starter;

        const { data: created, error: createErr } = await supabase
          .from('characters')
          .insert({
            name,
            ruleset,
            player_id: playerId,
            sheet: customSheet,
            dm_notes: typeof body.dmNotes === 'string' ? body.dmNotes : '',
            revision: 1,
          })
          .select('*')
          .single();

        if (createErr || !created) {
          return errorResponse('Failed to create character.', 500);
        }

        await supabase.from('character_history').insert({
          character_id: created.id,
          revision: 1,
          actor_role: 'dm',
          actor_name: 'Dungeon Master',
          summary: `Created ${created.name} (${created.ruleset} rules)`,
          snapshot: {
            name: created.name,
            ruleset: created.ruleset,
            player_id: created.player_id,
            sheet: created.sheet,
          },
        });

        await broadcastSync('characters', created.id);
        return jsonResponse({ character: created });
      }

      if (action === 'dm.assignCharacter') {
        const characterId = typeof body.characterId === 'string' ? body.characterId : '';
        const playerId = typeof body.playerId === 'string' && body.playerId ? body.playerId : null;
        if (!characterId) return errorResponse('Missing characterId', 400);

        const { data: current } = await supabase
          .from('characters')
          .select('*')
          .eq('id', characterId)
          .single();
        if (!current) return errorResponse('Character not found', 404);

        const nextRevision = (current.revision ?? 1) + 1;
        const { data: updated, error: updErr } = await supabase
          .from('characters')
          .update({ player_id: playerId, revision: nextRevision })
          .eq('id', characterId)
          .select('*')
          .single();

        if (updErr || !updated) return errorResponse('Failed to assign character.', 500);

        await supabase.from('character_history').insert({
          character_id: updated.id,
          revision: nextRevision,
          actor_role: 'dm',
          actor_name: 'Dungeon Master',
          summary: playerId ? 'Assigned character to player' : 'Unassigned character',
          snapshot: {
            name: updated.name,
            ruleset: updated.ruleset,
            player_id: updated.player_id,
            sheet: updated.sheet,
          },
        });

        await broadcastSync('characters', updated.id);
        return jsonResponse({ character: updated });
      }

      if (action === 'dm.deleteCharacter') {
        const characterId = typeof body.characterId === 'string' ? body.characterId : '';
        if (!characterId) return errorResponse('Missing characterId', 400);

        const { error: delErr } = await supabase
          .from('characters')
          .update({ archived: true })
          .eq('id', characterId);

        if (delErr) return errorResponse('Failed to archive character.', 500);
        await broadcastSync('characters', characterId);
        return jsonResponse({ ok: true });
      }

      if (action === 'dm.getHistory') {
        const characterId = typeof body.characterId === 'string' ? body.characterId : '';
        if (!characterId) return errorResponse('Missing characterId', 400);

        const { data: history, error: histErr } = await supabase
          .from('character_history')
          .select('*')
          .eq('character_id', characterId)
          .order('created_at', { ascending: false })
          .limit(30);

        if (histErr) return errorResponse('Failed to load history.', 500);
        return jsonResponse({ history: history ?? [] });
      }

      if (action === 'dm.restoreHistory') {
        const characterId = typeof body.characterId === 'string' ? body.characterId : '';
        const historyId = typeof body.historyId === 'string' ? body.historyId : '';
        if (!characterId || !historyId) return errorResponse('Missing characterId or historyId', 400);

        const { data: entry } = await supabase
          .from('character_history')
          .select('*')
          .eq('id', historyId)
          .eq('character_id', characterId)
          .single();

        if (!entry || !entry.snapshot) return errorResponse('History snapshot not found.', 404);

        const { data: current } = await supabase
          .from('characters')
          .select('revision')
          .eq('id', characterId)
          .single();

        const nextRevision = ((current?.revision as number | undefined) ?? 1) + 1;
        const snap = entry.snapshot as {
          name?: string;
          ruleset?: string;
          player_id?: string | null;
          sheet?: unknown;
        };

        const { data: restored, error: restErr } = await supabase
          .from('characters')
          .update({
            name: snap.name ?? 'Restored Hero',
            ruleset: snap.ruleset ?? '2014',
            player_id: snap.player_id ?? null,
            sheet: snap.sheet,
            revision: nextRevision,
          })
          .eq('id', characterId)
          .select('*')
          .single();

        if (restErr || !restored) return errorResponse('Failed to restore snapshot.', 500);

        await supabase.from('character_history').insert({
          character_id: characterId,
          revision: nextRevision,
          actor_role: 'dm',
          actor_name: 'Dungeon Master',
          summary: `Restored to revision #${entry.revision}`,
          snapshot: {
            name: restored.name,
            ruleset: restored.ruleset,
            player_id: restored.player_id,
            sheet: restored.sheet,
          },
        });

        await broadcastSync('characters', characterId);
        return jsonResponse({ character: restored });
      }

      if (action === 'dm.exportBackup') {
        const [{ data: players }, { data: characters }, { data: history }, { data: rolls }, { data: homebrew }] =
          await Promise.all([
            supabase.from('players').select('*'),
            supabase.from('characters').select('*'),
            supabase.from('character_history').select('*').order('created_at', { ascending: false }).limit(500),
            supabase.from('dice_rolls').select('*').order('created_at', { ascending: false }).limit(500),
            supabase.from('homebrew_entries').select('*'),
          ]);

        return jsonResponse({
          exportedAt: new Date().toISOString(),
          campaign: 'Dumat',
          players: players ?? [],
          characters: characters ?? [],
          characterHistory: history ?? [],
          diceRolls: rolls ?? [],
          homebrewEntries: homebrew ?? [],
        });
      }

      if (action === 'dm.saveHomebrew') {
        const id = typeof body.id === 'string' && body.id ? body.id : null;
        const kind = typeof body.kind === 'string' ? body.kind : 'item';
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        const source = typeof body.source === 'string' && body.source.trim() ? body.source.trim() : 'Dumat Homebrew';
        const ruleset = typeof body.ruleset === 'string' ? body.ruleset : '2014';
        const summary = typeof body.summary === 'string' ? body.summary : '';
        const isPublic = body.isPublicToPlayers !== false;
        const data = body.data && typeof body.data === 'object' ? body.data : {};

        if (!name) return errorResponse('Homebrew entry requires a name.', 400);

        if (id) {
          const { data: updated, error: updErr } = await supabase
            .from('homebrew_entries')
            .update({ kind, name, source, ruleset, summary, data, is_public_to_players: isPublic })
            .eq('id', id)
            .select('*')
            .single();
          if (updErr || !updated) return errorResponse('Failed to update homebrew entry.', 500);
          await broadcastSync('homebrew', updated.id);
          return jsonResponse({ entry: updated });
        }

        const { data: created, error: insErr } = await supabase
          .from('homebrew_entries')
          .insert({ kind, name, source, ruleset, summary, data, is_public_to_players: isPublic })
          .select('*')
          .single();
        if (insErr || !created) return errorResponse('Failed to create homebrew entry.', 500);
        await broadcastSync('homebrew', created.id);
        return jsonResponse({ entry: created });
      }

      if (action === 'dm.deleteHomebrew') {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!id) return errorResponse('Missing homebrew entry id.', 400);
        const { error: delErr } = await supabase.from('homebrew_entries').delete().eq('id', id);
        if (delErr) return errorResponse('Failed to delete homebrew entry.', 500);
        await broadcastSync('homebrew', id);
        return jsonResponse({ ok: true });
      }

      if (action === 'dm.grantToCharacter') {
        const characterId = typeof body.characterId === 'string' ? body.characterId : '';
        if (!characterId) return errorResponse('Missing characterId', 400);

        const { data: existing, error: fetchErr } = await supabase
          .from('characters')
          .select('*')
          .eq('id', characterId)
          .eq('archived', false)
          .single();
        if (fetchErr || !existing) return errorResponse('Character not found.', 404);

        const nextSheet = body.sheet && typeof body.sheet === 'object' ? body.sheet : existing.sheet;
        const nextRevision = (existing.revision ?? 1) + 1;
        const summary =
          typeof body.summary === 'string' && body.summary.trim()
            ? body.summary.trim().slice(0, 120)
            : 'DM granted content';

        const { data: updated, error: updErr } = await supabase
          .from('characters')
          .update({ sheet: nextSheet, revision: nextRevision })
          .eq('id', characterId)
          .select('*')
          .single();
        if (updErr || !updated) return errorResponse('Failed to grant to character.', 500);

        await supabase.from('character_history').insert({
          character_id: characterId,
          revision: nextRevision,
          actor_role: 'dm',
          actor_name: 'Dungeon Master',
          summary,
          snapshot: {
            name: updated.name,
            ruleset: updated.ruleset,
            player_id: updated.player_id,
            sheet: updated.sheet,
          },
        });

        if (updated.player_id) {
          const grantTitle =
            typeof body.grantTitle === 'string' && body.grantTitle.trim()
              ? body.grantTitle.trim()
              : 'Gift from the Dungeon Master';
          const grantMessage =
            typeof body.grantMessage === 'string' && body.grantMessage.trim()
              ? body.grantMessage.trim()
              : `${summary} on ${updated.name}`;
          await supabase.from('player_notifications').insert({
            player_id: updated.player_id,
            character_id: updated.id,
            character_name: updated.name,
            title: grantTitle,
            message: grantMessage,
            kind: 'grant',
          });
          await broadcastSync('notifications', updated.player_id);
        }

        await broadcastSync('characters', updated.id);
        return jsonResponse({ character: updated });
      }

      return errorResponse('Unknown DM action', 400);
    }

    // ------------------------------------------------------------------
    // 4. SHARED CHARACTER & DICE ROLL OPERATIONS (DM or Approved Player)
    // ------------------------------------------------------------------
    const playerDevice = dmSession ? null : await resolvePlayerDevice(supabase, deviceToken);
    const isApprovedPlayer = Boolean(playerDevice && playerDevice.status === 'approved');

    if (!dmSession && !isApprovedPlayer) {
      return errorResponse('Authorization required. Wait for DM approval or sign in as DM.', 401);
    }

    if (action === 'character.update') {
      const characterId = typeof body.characterId === 'string' ? body.characterId : '';
      if (!characterId) return errorResponse('Missing characterId', 400);

      const { data: existing, error: fetchErr } = await supabase
        .from('characters')
        .select('*')
        .eq('id', characterId)
        .eq('archived', false)
        .single();

      if (fetchErr || !existing) return errorResponse('Character not found.', 404);

      if (!dmSession && existing.player_id !== playerDevice?.playerId) {
        return errorResponse('You can only edit characters assigned to you.', 403);
      }

      const nextName =
        typeof body.name === 'string' && body.name.trim() ? body.name.trim() : existing.name;
      const nextRuleset =
        body.ruleset === '2014' || body.ruleset === '2024' || body.ruleset === 'homebrew'
          ? body.ruleset
          : existing.ruleset;
      let nextSheet =
        body.sheet && typeof body.sheet === 'object' ? (body.sheet as Record<string, unknown>) : existing.sheet;
      if (!dmSession && nextSheet && typeof nextSheet === 'object') {
        const existingSheet = existing.sheet as Record<string, unknown> | undefined;
        const existingHidden = Array.isArray(existingSheet?.features)
          ? existingSheet.features.filter(
              (f) => f && typeof f === 'object' && (f as { hiddenFromPlayer?: boolean }).hiddenFromPlayer,
            )
          : [];
        const incomingVisible = Array.isArray(nextSheet.features)
          ? nextSheet.features.filter(
              (f) => !(f && typeof f === 'object' && (f as { hiddenFromPlayer?: boolean }).hiddenFromPlayer),
            )
          : [];
        nextSheet = { ...nextSheet, features: [...incomingVisible, ...existingHidden] };
      }
      const nextDmNotes =
        dmSession && typeof body.dmNotes === 'string' ? body.dmNotes : existing.dm_notes;
      const nextRevision = (existing.revision ?? 1) + 1;

      const { data: updated, error: updErr } = await supabase
        .from('characters')
        .update({
          name: nextName,
          ruleset: nextRuleset,
          sheet: nextSheet,
          dm_notes: nextDmNotes,
          revision: nextRevision,
        })
        .eq('id', characterId)
        .select('*')
        .single();

      if (updErr || !updated) return errorResponse('Failed to save character changes.', 500);

      const summary =
        typeof body.summary === 'string' && body.summary.trim()
          ? body.summary.trim().slice(0, 120)
          : 'Updated character sheet';

      await supabase.from('character_history').insert({
        character_id: characterId,
        revision: nextRevision,
        actor_role: dmSession ? 'dm' : 'player',
        actor_name: dmSession ? 'Dungeon Master' : playerDevice?.displayName ?? 'Player',
        summary,
        snapshot: {
          name: updated.name,
          ruleset: updated.ruleset,
          player_id: updated.player_id,
          sheet: updated.sheet,
        },
      });

      await broadcastSync('characters', characterId);
      return jsonResponse({
        character: dmSession ? updated : stripDmOnlyFields(updated),
      });
    }

    if (action === 'dice.roll') {
      const characterId =
        typeof body.characterId === 'string' && body.characterId ? body.characterId : null;
      const characterName =
        typeof body.characterName === 'string' && body.characterName.trim()
          ? body.characterName.trim()
          : dmSession
            ? 'Dungeon Master'
            : playerDevice?.displayName ?? 'Adventurer';
      const label =
        typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 80) : 'Roll';
      const expression =
        typeof body.expression === 'string' && body.expression.trim()
          ? body.expression.trim().slice(0, 40)
          : '1d20';
      const mode =
        body.mode === 'advantage' || body.mode === 'disadvantage' ? body.mode : 'normal';
      const rolls = Array.isArray(body.rolls)
        ? body.rolls.map((n) => Math.trunc(Number(n))).filter((n) => Number.isFinite(n))
        : [10];
      const modifier = Number.isFinite(Number(body.modifier)) ? Math.trunc(Number(body.modifier)) : 0;
      const total = Number.isFinite(Number(body.total)) ? Math.trunc(Number(body.total)) : 10;
      const isSecret = Boolean(dmSession && body.isSecret);

      const { data: createdRoll, error: rollErr } = await supabase
        .from('dice_rolls')
        .insert({
          character_id: characterId,
          character_name: characterName,
          roller_name: dmSession ? 'Dungeon Master' : playerDevice?.displayName ?? 'Player',
          roller_role: dmSession ? 'dm' : 'player',
          label,
          expression,
          mode,
          rolls,
          modifier,
          total,
          is_secret: isSecret,
        })
        .select('*')
        .single();

      if (rollErr || !createdRoll) {
        return errorResponse('Failed to save dice roll.', 500);
      }

      if (!isSecret) {
        await broadcastSync('rolls', createdRoll.id);
      }
      return jsonResponse({ roll: createdRoll });
    }

    if (action === 'dice.list') {
      let query = supabase
        .from('dice_rolls')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(30);

      if (!dmSession) {
        query = query.eq('is_secret', false);
      }

      const { data: rolls, error: listErr } = await query;
      if (listErr) return errorResponse('Failed to fetch dice rolls.', 500);
      return jsonResponse({ rolls: rolls ?? [] });
    }

    if (action === 'homebrew.list') {
      let query = supabase
        .from('homebrew_entries')
        .select('*')
        .order('updated_at', { ascending: false });
      if (!dmSession) {
        query = query.eq('is_public_to_players', true);
      }
      const { data: entries, error: hbErr } = await query;
      if (hbErr) return errorResponse('Failed to load homebrew entries.', 500);
      return jsonResponse({ homebrew: entries ?? [] });
    }

    if (action === 'notifications.markRead' && playerDevice) {
      const id = typeof body.notificationId === 'string' ? body.notificationId : null;
      const nowIso = new Date().toISOString();
      if (id) {
        await supabase
          .from('player_notifications')
          .update({ read_at: nowIso })
          .eq('id', id)
          .eq('player_id', playerDevice.playerId);
      } else {
        await supabase
          .from('player_notifications')
          .update({ read_at: nowIso })
          .eq('player_id', playerDevice.playerId)
          .is('read_at', null);
      }
      return jsonResponse({ ok: true });
    }

    return errorResponse(`Unknown action: ${action}`, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return errorResponse(message, 500);
  }
});
