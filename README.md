# Dumat Character Codex

An interactive dark-fantasy D&D 5e (2014, 2024, and extensive homebrew) character sheet and campaign companion designed for the **Dumat** campaign.

## Completed Phases

### Phase 1 — "The Living Sheet"
- **Zero-password Player Access**: Players enter their name once, receive a device verification code, and gain automatic access on future visits once approved by the Dungeon Master.
- **Secure Dungeon Master Mode**: Protected by `DM_SECRET_KEY` stored exclusively inside Supabase Edge Function Secrets (never in frontend code or Git).
- **Modular Rules Engine**: Auto-calculates ability modifiers, saving throws, all 18 skills, proficiency bonus, passive perceptions, Armor Class, Initiative, and Max HP—with modular homebrew modifiers (`Add` / `Set`) and DM manual overrides.
- **Interactive Dice Tray & History**: Click any stat or skill to roll d20 with Advantage/Normal/Disadvantage, plus revision history snapshots, 1-click DM restore, and JSON campaign backups.

### Phase 2 — "Complete Character Sheet"
- **Combat & Resources**: Weapons, attacks, bonus actions, reactions (1-click To-Hit and Damage rolls into the Dice Tray), plus custom resource counters (`Short Rest`, `Long Rest`, `Dawn`, `Manual`).
- **Spells & Grimoire**: Spellcasting ability, auto-calculated Spell Save DC & Spell Attack bonus, Level 1–9 + Pact Magic slots, Concentration banner, prepared toggles, and homebrew spell support.
- **Inventory & Wealth**: Coin pouch (`PP/GP/EP/SP/CP`), equipment/magic items, carried weight, and Attunement slot tracker (`X / 3` or DM override).
- **Conditions & Exhaustion**: Standard + custom conditions and 2014/2024 Exhaustion (0–6, automatically applying 2024 `-2/level` d20 & `-5 ft/level` speed penalties).
- **Short & Long Rests**: 1-click recovery of HP, Death Saves, Spell Slots, Pact Slots, and Custom Resources.
- **Features, Blessings, Curses & Hidden Abilities**: Track class/race traits, feats, divine blessings, patron gifts, primordial powers, curses, and permanent injuries—with server-enforced DM hidden abilities.
- **Companions, Alternative Forms & Multiclassing**: Track familiars/summons/undead HP, activate/revert transformations (`Wild Shape`, `Primordial Aspect`, etc. applying AC & physical stat overrides live), and manage multiclass allocations & XP/Milestone progression.

## Running Locally
```powershell
npm.cmd install
npm.cmd run dev
```

## Running Tests & Production Build
```powershell
npm.cmd test
npm.cmd run build
```
