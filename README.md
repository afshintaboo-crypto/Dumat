# Dumat Character Codex

An interactive dark-fantasy D&D 5e (2014, 2024, and extensive homebrew) character sheet and campaign companion designed for the **Dumat** campaign.

## Current Status: Phase 1 ("The Living Sheet")
- **Zero-password Player Access**: Players enter their name once, receive a device verification code, and gain automatic access on future visits once approved by the Dungeon Master.
- **Secure Dungeon Master Mode**: Protected by `DM_SECRET_KEY` stored exclusively inside Supabase Edge Function Secrets (never in frontend code or Git).
- **Modular Rules Engine**: Automatic calculation of modifiers, saving throws, all 18 skills, proficiency bonus, passive perceptions, Armor Class, Initiative, and Max HP—with modular homebrew modifiers (`Add` / `Set`) and DM manual overrides that always take precedence.
- **Interactive Dice Tray**: Click any ability, saving throw, skill, or initiative to cast a d20 roll with Advantage/Normal/Disadvantage, plus custom dice expressions and DM-only secret rolls.
- **Live Sync & History**: Real-time table updates via Supabase Realtime Broadcast, automatic revision history snapshots, 1-click DM restore, and JSON campaign backups.

## Tech Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, `vite-plugin-pwa`
- **Backend**: Supabase (PostgreSQL with Row Level Security, Edge Functions, Realtime Broadcast)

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
