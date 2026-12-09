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

function isValidAssetPath(path: string): boolean {
  return (
    path.length > 0 &&
    path.length <= 200 &&
    !path.includes('..') &&
    /^[a-z0-9/_-]+\.(webp|png|jpe?g)$/i.test(path)
  );
}

function decodeBase64Bytes(base64: string): Uint8Array {
  const clean = base64.includes(',') ? base64.split(',')[1] ?? '' : base64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

const DEFAULT_STANDARD_PERMISSIONS = {
  preset: 'standard',
  canEditAbilities: false,
  canEditLevelsAndClasses: false,
  canEditIdentity: true,
  canEditProficiencies: false,
  canEditStatOverrides: false,
  canEditCustomFeatures: true,
  canEditInventory: true,
  canEditSpells: true,
  canEditResourcesAndHp: true,
  canEditNotesAndPortrait: true,
  canCustomizeDashboard: true,
  requireApprovalFor: ['ability_scores', 'class_levels', 'max_hp_override', 'stat_overrides'],
};

async function getGlobalPlayerPermissions(supabase: ReturnType<typeof createAdminClient>) {
  const { data } = await supabase
    .from('campaign_settings')
    .select('value')
    .eq('key', 'player_permissions')
    .maybeSingle();
  if (data?.value && typeof data.value === 'object') {
    return { ...DEFAULT_STANDARD_PERMISSIONS, ...(data.value as Record<string, unknown>) };
  }
  return DEFAULT_STANDARD_PERMISSIONS;
}

function checkSignificantPlayerEdits(
  existingSheet: Record<string, unknown>,
  nextSheet: Record<string, unknown>,
  perms: typeof DEFAULT_STANDARD_PERMISSIONS,
): { blocked: boolean; needsApproval: boolean; reasons: string[] } {
  const reasons: string[] = [];
  let blocked = false;
  let needsApproval = false;
  const reqList = Array.isArray(perms.requireApprovalFor) ? perms.requireApprovalFor : [];

  if (
    JSON.stringify(existingSheet.abilities ?? null) !== JSON.stringify(nextSheet.abilities ?? null) &&
    !perms.canEditAbilities
  ) {
    reasons.push('ability_scores');
    if (reqList.includes('ability_scores')) needsApproval = true;
    else blocked = true;
  }

  const exId = (existingSheet.identity ?? {}) as Record<string, unknown>;
  const nxId = (nextSheet.identity ?? {}) as Record<string, unknown>;
  if (
    (exId.level !== nxId.level ||
      JSON.stringify(exId.classes ?? null) !== JSON.stringify(nxId.classes ?? null)) &&
    !perms.canEditLevelsAndClasses
  ) {
    reasons.push('class_levels');
    if (reqList.includes('class_levels')) needsApproval = true;
    else blocked = true;
  }

  if ((exId.race !== nxId.race || exId.subclass !== nxId.subclass) && !perms.canEditIdentity) {
    reasons.push('race_or_subclass');
    if (reqList.includes('race_or_subclass')) needsApproval = true;
    else blocked = true;
  }

  const exCbt = (existingSheet.combat ?? {}) as Record<string, unknown>;
  const nxCbt = (nextSheet.combat ?? {}) as Record<string, unknown>;
  if (
    (exCbt.hpMaxBase !== nxCbt.hpMaxBase ||
      exCbt.hpMaxBonus !== nxCbt.hpMaxBonus ||
      exCbt.hpMaxOverride !== nxCbt.hpMaxOverride) &&
    !perms.canEditStatOverrides
  ) {
    reasons.push('max_hp_override');
    if (reqList.includes('max_hp_override')) needsApproval = true;
    else blocked = true;
  }

  const exSc = (existingSheet.spellcasting ?? {}) as Record<string, unknown>;
  const nxSc = (nextSheet.spellcasting ?? {}) as Record<string, unknown>;
  if (
    (exCbt.acOverride !== nxCbt.acOverride ||
      exCbt.initiativeOverride !== nxCbt.initiativeOverride ||
      exCbt.speedOverride !== nxCbt.speedOverride ||
      exCbt.proficiencyOverride !== nxCbt.proficiencyOverride ||
      exSc.saveDcOverride !== nxSc.saveDcOverride ||
      exSc.attackOverride !== nxSc.attackOverride) &&
    !perms.canEditStatOverrides
  ) {
    reasons.push('stat_overrides');
    if (reqList.includes('stat_overrides')) needsApproval = true;
    else blocked = true;
  }

  if (
    JSON.stringify(existingSheet.features ?? null) !== JSON.stringify(nextSheet.features ?? null) &&
    !perms.canEditCustomFeatures
  ) {
    reasons.push('custom_features');
    if (reqList.includes('custom_features')) needsApproval = true;
    else blocked = true;
  }

  return { blocked, needsApproval, reasons };
}

const RETIRED_MELLY_REGEX = /undead\s*servant|ashen\s*bond|dust\s*skeleton/i;

function mergeSheetsPreservingProgress(
  existing: Record<string, unknown>,
  imported: Record<string, unknown>,
  codexId: string,
): Record<string, unknown> {
  const existingCombat = (existing.combat ?? {}) as Record<string, unknown>;
  const importedCombat = (imported.combat ?? {}) as Record<string, unknown>;

  const existingSc = (existing.spellcasting ?? {}) as Record<string, unknown>;
  const importedSc = (imported.spellcasting ?? {}) as Record<string, unknown>;
  const existingSlots = (existingSc.slots ?? {}) as Record<string, { used?: number; max?: number }>;
  const importedSlots = (importedSc.slots ?? {}) as Record<string, { used?: number; max?: number }>;
  const mergedSlots: Record<string, { used: number; max: number }> = {};
  for (const [lvl, pool] of Object.entries(importedSlots)) {
    const max = Math.max(0, Math.trunc(pool?.max ?? 0));
    const prevUsed = Math.max(0, Math.trunc(existingSlots[lvl]?.used ?? 0));
    mergedSlots[lvl] = { max, used: Math.min(max, prevUsed) };
  }

  const existingPact = (existingSc.pactSlots ?? {}) as { used?: number; max?: number };
  const importedPact = (importedSc.pactSlots ?? {}) as { level?: number; used?: number; max?: number };
  const pactMax = Math.max(0, Math.trunc(importedPact.max ?? 0));

  const existingResources = Array.isArray(existing.resources) ? existing.resources : [];
  const importedResources = Array.isArray(imported.resources) ? imported.resources : [];
  const mergedResources = importedResources.map((r) => {
    const resObj = r as Record<string, unknown>;
    const prev = existingResources.find((p) => {
      const po = p as Record<string, unknown>;
      return (
        po.id === resObj.id ||
        String(po.name ?? '').toLowerCase() === String(resObj.name ?? '').toLowerCase()
      );
    }) as Record<string, unknown> | undefined;
    const maxVal = Math.max(1, Math.trunc(Number(resObj.max ?? 1)));
    return prev
      ? { ...resObj, current: Math.min(maxVal, Math.max(0, Math.trunc(Number(prev.current ?? maxVal)))) }
      : resObj;
  });

  const existingSummons = Array.isArray(existing.summons) ? existing.summons : [];
  const importedSummons = Array.isArray(imported.summons) ? imported.summons : [];
  const mergedSummons = importedSummons.map((s) => {
    const sumObj = s as Record<string, unknown>;
    const prev = existingSummons.find(
      (p) => (p as Record<string, unknown>).id === sumObj.id,
    ) as Record<string, unknown> | undefined;
    if (!prev) return sumObj;
    const prevSummoning = (prev.summoning ?? {}) as Record<string, unknown>;
    const impSummoning = (sumObj.summoning ?? {}) as Record<string, unknown>;
    const hpMax = Math.max(1, Math.trunc(Number(sumObj.hpMax ?? 10)));
    return {
      ...sumObj,
      hpCurrent: Math.min(hpMax, Math.max(0, Math.trunc(Number(prev.hpCurrent ?? hpMax)))),
      hpTemp: Math.max(0, Math.trunc(Number(prev.hpTemp ?? 0))),
      conditions: Array.isArray(prev.conditions) ? prev.conditions : [],
      appearance: prev.appearance === 'living' ? 'living' : 'undead',
      summoning: {
        ...impSummoning,
        active: Boolean(prevSummoning.active),
        initiativeRoll: prevSummoning.initiativeRoll ?? null,
      },
    };
  });

  const importedFeatures = Array.isArray(imported.features) ? imported.features : [];
  const filteredFeatures =
    codexId === 'melly'
      ? importedFeatures.filter((f) => {
          const fo = f as Record<string, unknown>;
          return !RETIRED_MELLY_REGEX.test(`${fo.name ?? ''} ${fo.description ?? ''}`);
        })
      : importedFeatures;

  const existingNotes = (existing.notes ?? {}) as Record<string, unknown>;
  const importedNotes = (imported.notes ?? {}) as Record<string, unknown>;

  return {
    ...imported,
    combat: {
      ...importedCombat,
      hpCurrent: existingCombat.hpCurrent ?? importedCombat.hpCurrent,
      hpTemp: existingCombat.hpTemp ?? importedCombat.hpTemp,
      deathSaves: existingCombat.deathSaves ?? importedCombat.deathSaves,
      inspiration: existingCombat.inspiration ?? importedCombat.inspiration,
      exhaustion: existingCombat.exhaustion ?? importedCombat.exhaustion,
    },
    conditions: Array.isArray(existing.conditions) ? existing.conditions : [],
    resources: mergedResources,
    spellcasting: {
      ...importedSc,
      concentratingOn: existingSc.concentratingOn ?? '',
      slots: mergedSlots,
      pactSlots: {
        level: importedPact.level ?? 1,
        max: pactMax,
        used: Math.min(pactMax, Math.max(0, Math.trunc(existingPact.used ?? 0))),
      },
    },
    currency: existing.currency ?? imported.currency,
    companions: codexId === 'melly' ? [] : Array.isArray(existing.companions) ? existing.companions : [],
    features: filteredFeatures,
    summons: importedSummons.length > 0 ? mergedSummons : existing.summons,
    summonControlRules: existing.summonControlRules ?? imported.summonControlRules,
    notes: {
      backstory: existingNotes.backstory || importedNotes.backstory || '',
      sessionNotes: existingNotes.sessionNotes || importedNotes.sessionNotes || '',
    },
  };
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
    if (action === 'player.roster') {
      const { data: players, error: rosterErr } = await supabase
        .from('players')
        .select('id, display_name')
        .order('display_name', { ascending: true });

      if (rosterErr) {
        return errorResponse('Could not load player roster.', 500);
      }
      return jsonResponse({ players: players ?? [] });
    }

    if (action === 'player.requestAccess') {
      const rawName = typeof body.playerName === 'string' ? body.playerName.trim() : '';
      const deviceLabel =
        typeof body.deviceLabel === 'string' && body.deviceLabel.trim()
          ? body.deviceLabel.trim().slice(0, 80)
          : 'Adventurer Device';

      if (rawName.length < 2 || rawName.length > 40) {
        return errorResponse('Please enter a player name between 2 and 40 characters.', 400);
      }

      const normalizedName = rawName.toLowerCase().replace(/\s+/g, ' ').trim();

      const { data: player } = await supabase
        .from('players')
        .select('id, display_name, normalized_name')
        .eq('normalized_name', normalizedName)
        .maybeSingle();

      if (!player) {
        return errorResponse(
          'Player name not recognized. Please enter one of the 7 authorized campaign player names.',
          403,
        );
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

      const [
        { data: chars },
        { data: rolls },
        { data: homebrew },
        { data: notifications },
        globalPermissions,
        { data: changeRequests },
      ] = await Promise.all([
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
        getGlobalPlayerPermissions(supabase),
        supabase
          .from('character_change_requests')
          .select('*')
          .eq('player_id', device.playerId)
          .order('created_at', { ascending: false })
          .limit(15),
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
        globalPermissions,
        changeRequests: changeRequests ?? [],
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
        const [
          { data: players },
          { data: devices },
          { data: characters },
          { data: rolls },
          { data: homebrew },
          globalPermissions,
          { data: changeRequests },
        ] = await Promise.all([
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
          getGlobalPlayerPermissions(supabase),
          supabase
            .from('character_change_requests')
            .select('*')
            .eq('status', 'pending')
            .order('created_at', { ascending: false })
            .limit(40),
        ]);

        return jsonResponse({
          players: players ?? [],
          devices: devices ?? [],
          characters: characters ?? [],
          rolls: rolls ?? [],
          homebrew: homebrew ?? [],
          globalPermissions,
          changeRequests: changeRequests ?? [],
        });
      }

      if (action === 'dm.saveGlobalPermissions') {
        const perms = body.permissions && typeof body.permissions === 'object' ? body.permissions : null;
        if (!perms) return errorResponse('Missing permissions object.', 400);
        const merged = { ...DEFAULT_STANDARD_PERMISSIONS, ...(perms as Record<string, unknown>) };
        const { error: permErr } = await supabase
          .from('campaign_settings')
          .upsert({ key: 'player_permissions', value: merged });
        if (permErr) return errorResponse('Failed to save global permissions.', 500);
        await broadcastSync('settings', 'player_permissions');
        return jsonResponse({ permissions: merged });
      }

      if (action === 'dm.setCharacterPermissions') {
        const characterId = typeof body.characterId === 'string' ? body.characterId : '';
        if (!characterId) return errorResponse('Missing characterId', 400);
        const perms = body.permissions && typeof body.permissions === 'object' ? body.permissions : null;
        const { data: updated, error: updErr } = await supabase
          .from('characters')
          .update({ player_permissions: perms })
          .eq('id', characterId)
          .select('*')
          .single();
        if (updErr || !updated) return errorResponse('Failed to update character permissions.', 500);
        await broadcastSync('characters', characterId);
        return jsonResponse({ character: updated });
      }

      if (action === 'dm.reviewChangeRequest') {
        const requestId = typeof body.requestId === 'string' ? body.requestId : '';
        const decision = body.decision === 'approved' || body.decision === 'rejected' ? body.decision : null;
        const reviewerNote = typeof body.reviewerNote === 'string' ? body.reviewerNote.trim() : '';
        if (!requestId || !decision) return errorResponse('Invalid requestId or decision.', 400);

        const { data: reqRow } = await supabase
          .from('character_change_requests')
          .select('*')
          .eq('id', requestId)
          .single();
        if (!reqRow) return errorResponse('Change request not found.', 404);

        if (decision === 'approved') {
          const { data: charRow } = await supabase
            .from('characters')
            .select('*')
            .eq('id', reqRow.character_id)
            .single();
          if (charRow) {
            const nextRev = (charRow.revision ?? 1) + 1;
            const { data: updatedChar } = await supabase
              .from('characters')
              .update({ sheet: reqRow.proposed_sheet, revision: nextRev })
              .eq('id', charRow.id)
              .select('*')
              .single();
            if (updatedChar) {
              await supabase.from('character_history').insert({
                character_id: charRow.id,
                revision: nextRev,
                actor_role: 'dm',
                actor_name: 'Dungeon Master',
                summary: `Approved player change: ${reqRow.summary}`,
                snapshot: {
                  name: updatedChar.name,
                  ruleset: updatedChar.ruleset,
                  player_id: updatedChar.player_id,
                  sheet: updatedChar.sheet,
                },
              });
              await broadcastSync('characters', charRow.id);
            }
          }
        }

        await supabase
          .from('character_change_requests')
          .update({
            status: decision,
            reviewer_note: reviewerNote,
            reviewed_at: new Date().toISOString(),
          })
          .eq('id', requestId);

        await supabase.from('player_notifications').insert({
          player_id: reqRow.player_id,
          character_id: reqRow.character_id,
          character_name: reqRow.character_name,
          title: decision === 'approved' ? 'Change Approved by DM' : 'Change Declined by DM',
          message: reviewerNote ? `${reqRow.summary} — ${reviewerNote}` : reqRow.summary,
          kind: 'grant',
        });
        await broadcastSync('notifications', reqRow.player_id);
        return jsonResponse({ ok: true });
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

      if (action === 'dm.uploadAsset') {
        const path = typeof body.path === 'string' ? body.path.trim().replace(/^\/+/, '') : '';
        const contentType =
          typeof body.contentType === 'string' && body.contentType.trim()
            ? body.contentType.trim()
            : 'image/webp';
        const base64Data = typeof body.base64Data === 'string' ? body.base64Data : '';

        if (!isValidAssetPath(path) || !base64Data) {
          return errorResponse('Invalid asset path or empty file data.', 400);
        }

        const bytes = decodeBase64Bytes(base64Data);
        const { error: uploadErr } = await supabase.storage
          .from('codex-assets')
          .upload(path, bytes, { contentType, upsert: true });

        if (uploadErr) {
          return errorResponse(`Asset upload failed: ${uploadErr.message}`, 500);
        }

        return jsonResponse({ ok: true, path });
      }

      if (action === 'dm.importCodex') {
        const items = Array.isArray(body.characters) ? body.characters : [];
        const mode =
          body.mode === 'create_missing' ||
          body.mode === 'merge_preserve_progress' ||
          body.mode === 'overwrite_all'
            ? body.mode
            : 'merge_preserve_progress';

        if (items.length === 0) {
          return errorResponse('No characters provided for import.', 400);
        }

        const results: Array<{ codexId: string; name: string; status: 'created' | 'updated' | 'skipped'; id: string }> = [];

        for (const rawItem of items) {
          if (!rawItem || typeof rawItem !== 'object') continue;
          const item = rawItem as Record<string, unknown>;
          const codexId = typeof item.codexId === 'string' ? item.codexId.trim() : '';
          const name = typeof item.name === 'string' ? item.name.trim() : '';
          const ruleset =
            item.ruleset === '2014' || item.ruleset === '2024' || item.ruleset === 'homebrew'
              ? item.ruleset
              : 'homebrew';
          const incomingSheet =
            item.sheet && typeof item.sheet === 'object'
              ? (item.sheet as Record<string, unknown>)
              : null;
          const dmNotes = typeof item.dmNotes === 'string' ? item.dmNotes : '';

          if (!codexId || !name || !incomingSheet) continue;

          // 1. Find existing by stable codex_id first, then fallback by case-insensitive name
          let { data: existing } = await supabase
            .from('characters')
            .select('*')
            .eq('codex_id', codexId)
            .maybeSingle();

          if (!existing) {
            const { data: byName } = await supabase
              .from('characters')
              .select('*')
              .eq('archived', false)
              .ilike('name', name)
              .limit(1)
              .maybeSingle();
            existing = byName ?? null;
          }

          if (!existing) {
            const { data: created, error: createErr } = await supabase
              .from('characters')
              .insert({
                codex_id: codexId,
                name,
                ruleset,
                sheet: incomingSheet,
                dm_notes: dmNotes,
                revision: 1,
                archived: false,
              })
              .select('*')
              .single();

            if (createErr || !created) {
              return errorResponse(`Failed to create ${name}: ${createErr?.message ?? 'unknown error'}`, 500);
            }

            await supabase.from('character_history').insert({
              character_id: created.id,
              revision: 1,
              actor_role: 'dm',
              actor_name: 'Dungeon Master',
              summary: `Imported ${created.name} from Dumat Codex (${codexId})`,
              snapshot: {
                name: created.name,
                ruleset: created.ruleset,
                player_id: created.player_id,
                sheet: created.sheet,
              },
            });

            results.push({ codexId, name: created.name, status: 'created', id: created.id });
            continue;
          }

          if (mode === 'create_missing') {
            results.push({ codexId, name: existing.name, status: 'skipped', id: existing.id });
            continue;
          }

          const existingSheet = (existing.sheet ?? {}) as Record<string, unknown>;
          const nextSheet =
            mode === 'overwrite_all'
              ? incomingSheet
              : mergeSheetsPreservingProgress(existingSheet, incomingSheet, codexId);
          const nextRevision = (existing.revision ?? 1) + 1;
          const nextDmNotes =
            existing.dm_notes && mode !== 'overwrite_all'
              ? existing.dm_notes
              : dmNotes || existing.dm_notes || '';

          const { data: updated, error: updErr } = await supabase
            .from('characters')
            .update({
              codex_id: codexId,
              name,
              ruleset,
              sheet: nextSheet,
              dm_notes: nextDmNotes,
              revision: nextRevision,
              archived: false,
            })
            .eq('id', existing.id)
            .select('*')
            .single();

          if (updErr || !updated) {
            return errorResponse(`Failed to update ${name}: ${updErr?.message ?? 'unknown error'}`, 500);
          }

          await supabase.from('character_history').insert({
            character_id: updated.id,
            revision: nextRevision,
            actor_role: 'dm',
            actor_name: 'Dungeon Master',
            summary: `Idempotent Codex import (${mode}) for ${updated.name}`,
            snapshot: {
              name: updated.name,
              ruleset: updated.ruleset,
              player_id: updated.player_id,
              sheet: updated.sheet,
            },
          });

          results.push({ codexId, name: updated.name, status: 'updated', id: updated.id });
        }

        await broadcastSync('characters');
        return jsonResponse({ results });
      }

      if (action === 'dm.importSerenCompanions') {
        const incoming = Array.isArray(body.companions) ? body.companions : [];
        if (incoming.length === 0) {
          return errorResponse('No companions provided.', 400);
        }

        const { data: serenRow, error: fetchErr } = await supabase
          .from('characters')
          .select('*')
          .eq('codex_id', 'seren')
          .eq('archived', false)
          .single();

        if (fetchErr || !serenRow) {
          return errorResponse('Seren character record (codex_id = seren) not found.', 404);
        }

        const existingSheet = (serenRow.sheet ?? {}) as Record<string, unknown>;
        const existingCompanions = Array.isArray(existingSheet.companions)
          ? ([...existingSheet.companions] as Array<Record<string, unknown>>)
          : [];

        for (const rawImp of incoming) {
          if (!rawImp || typeof rawImp !== 'object') continue;
          const imp = rawImp as Record<string, unknown>;
          const impId = String(imp.id ?? '');
          const impName = String(imp.name ?? '').trim().toLowerCase();
          const impStatName = String(imp.statBlockName ?? '').trim().toLowerCase();

          const matchIdx = existingCompanions.findIndex((c) => {
            const cId = String(c.id ?? '');
            const cName = String(c.name ?? '').trim().toLowerCase();
            return (
              (impId && cId === impId) ||
              (impName && cName === impName) ||
              (impStatName && cName === impStatName)
            );
          });

          if (matchIdx === -1) {
            existingCompanions.push(imp);
          } else {
            const prev = existingCompanions[matchIdx];
            const hpMax = Math.max(1, Math.trunc(Number(imp.hpMax ?? 10)));
            const prevHp = Math.trunc(Number(prev.hpCurrent ?? hpMax));
            existingCompanions[matchIdx] = {
              ...imp,
              hpCurrent: Math.min(hpMax, Math.max(0, prevHp)),
              hpTemp: Math.max(0, Math.trunc(Number(prev.hpTemp ?? 0))),
              conditions: Array.isArray(prev.conditions) ? prev.conditions : [],
              active: prev.active !== undefined ? Boolean(prev.active) : Boolean(imp.active),
              controlRules: prev.controlRules ?? imp.controlRules ?? null,
            };
          }
        }

        const nextSheet = { ...existingSheet, companions: existingCompanions };
        const nextRevision = (serenRow.revision ?? 1) + 1;

        const { data: updated, error: updErr } = await supabase
          .from('characters')
          .update({ sheet: nextSheet, revision: nextRevision })
          .eq('id', serenRow.id)
          .select('*')
          .single();

        if (updErr || !updated) {
          return errorResponse('Failed to save Seren companions.', 500);
        }

        await supabase.from('character_history').insert({
          character_id: serenRow.id,
          revision: nextRevision,
          actor_role: 'dm',
          actor_name: 'Dungeon Master',
          summary: `Imported/updated ${incoming.length} companions for ${serenRow.name}`,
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
        const existingSheet = (existing.sheet ?? {}) as Record<string, unknown>;
        const globalPerms = await getGlobalPlayerPermissions(supabase);
        const charPerms =
          existing.player_permissions && typeof existing.player_permissions === 'object'
            ? { ...globalPerms, ...(existing.player_permissions as Record<string, unknown>) }
            : globalPerms;

        const permCheck = checkSignificantPlayerEdits(existingSheet, nextSheet, charPerms);
        if (permCheck.blocked) {
          return errorResponse(
            `Permission denied for editing: ${permCheck.reasons.join(', ')}. Ask the Dungeon Master to enable Advanced permissions.`,
            403,
          );
        }
        if (permCheck.needsApproval) {
          const summary =
            typeof body.summary === 'string' && body.summary.trim()
              ? body.summary.trim().slice(0, 120)
              : `Requested update (${permCheck.reasons.join(', ')})`;
          const { data: reqCreated, error: reqErr } = await supabase
            .from('character_change_requests')
            .insert({
              character_id: characterId,
              player_id: playerDevice!.playerId,
              player_name: playerDevice!.displayName,
              character_name: existing.name,
              change_type: permCheck.reasons.join(','),
              summary,
              proposed_sheet: nextSheet,
              status: 'pending',
            })
            .select('*')
            .single();
          if (reqErr || !reqCreated) {
            return errorResponse('Failed to submit change request for DM approval.', 500);
          }
          await broadcastSync('approvals', reqCreated.id);
          return jsonResponse({
            approvalRequired: true,
            request: reqCreated,
            character: stripDmOnlyFields(existing),
          });
        }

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

    if (action === 'asset.getSignedUrls') {
      const rawPaths = Array.isArray(body.paths) ? body.paths : [];
      const requested = rawPaths
        .map((p) => (typeof p === 'string' ? p.trim().replace(/^\/+/, '') : ''))
        .filter((p) => isValidAssetPath(p));

      if (requested.length === 0) {
        return jsonResponse({ urls: {} });
      }

      let allowedPaths = requested;
      if (!dmSession && playerDevice) {
        const { data: playerChars } = await supabase
          .from('characters')
          .select('sheet')
          .eq('player_id', playerDevice.playerId)
          .eq('archived', false);

        const ownedSet = new Set<string>();
        for (const row of playerChars ?? []) {
          const sheetObj = row.sheet as Record<string, unknown> | undefined;
          const summons = Array.isArray(sheetObj?.summons) ? sheetObj.summons : [];
          for (const s of summons) {
            const assets = ((s as Record<string, unknown>)?.assets ?? {}) as Record<string, unknown>;
            for (const key of ['statBlockPath', 'livingPath', 'undeadPath', 'sheetPath']) {
              if (typeof assets[key] === 'string') {
                ownedSet.add(assets[key].trim().replace(/^\/+/, ''));
              }
            }
          }
          const companions = Array.isArray(sheetObj?.companions) ? sheetObj.companions : [];
          for (const c of companions) {
            const assets = ((c as Record<string, unknown>)?.assets ?? {}) as Record<string, unknown>;
            for (const key of ['statBlockPath', 'portraitPath', 'sheetPath']) {
              if (typeof assets[key] === 'string') {
                ownedSet.add(assets[key].trim().replace(/^\/+/, ''));
              }
            }
          }
        }
        allowedPaths = requested.filter((p) => ownedSet.has(p));
      }

      if (allowedPaths.length === 0) {
        return jsonResponse({ urls: {} });
      }

      const { data: signedList, error: signErr } = await supabase.storage
        .from('codex-assets')
        .createSignedUrls(allowedPaths, 3600);

      if (signErr) {
        return errorResponse(`Failed to sign asset URLs: ${signErr.message}`, 500);
      }

      const urls: Record<string, string> = {};
      for (const entry of signedList ?? []) {
        if (entry.path && entry.signedUrl) {
          urls[entry.path] = entry.signedUrl;
        }
      }

      return jsonResponse({ urls });
    }

    return errorResponse(`Unknown action: ${action}`, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return errorResponse(message, 500);
  }
});
