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

### Phase 3 — "Grand Compendium & Homebrew Forge"
- **2,745+ Interactive Entries**: Combines the Open5e CC-BY/OGL 5e catalog (12 core classes + archetypes, 20 races, 1,122 spells, 68 weapons, 23 armors, 74 feats, 1,388 magic items) with a curated Unofficial & Wiki-Balanced Pack (Artificer, Blood Hunter, Pugilist, Warlord, Psion, Runeblade, Chronomancer, Warden; Aasimar, Goliath, Tabaxi, Warforged, Dhampir, Kitsune, Shadowkin, Half-Dragon, Stoneborn; balanced homebrew spells; exotic melee weapons + **limited firearms** with Misfire/Loading properties).
- **Cross-System Interactions**: Applying a race updates speed, ASIs, skills, and traits; applying a class sets hit die, saving throws, resources, and spell slots; equipping a weapon creates a linked rollable combat attack; equipping armor updates AC dynamically; and DM grants send **real-time player notifications**.
- **DM Homebrew Forge**: Create, save, and manage custom classes, races, spells, weapons, limited firearms, armor, items, blessings, and curses directly inside Supabase without touching source code.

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
