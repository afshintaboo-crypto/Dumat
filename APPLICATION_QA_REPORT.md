# Dumat Character Codex — Application QA, Cleanup & Companion System Report

**Date:** 2026-12-09  
**Application URL:** https://afshintaboo-crypto.github.io/Dumat/  
**Backend:** Supabase Project `hftodwpucbxneuukxjrw` (`codex` Edge Function v7, RLS-enforced tables, private `codex-assets` Storage bucket)

---

## 1. Application Architecture Summary

- **Frontend / PWA:** React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + `vite-plugin-pwa`, deployed to GitHub Pages via `.github/workflows/deploy.yml`.
- **Backend / Security:** Supabase Postgres with Row-Level Security (RLS) enabled across all public tables (`anon` and `authenticated` have zero direct table access). All reads and writes go through the `codex` Edge Function (`supabase/functions/codex/index.ts`) using `service_role`, with opaque hashed DM session tokens (`x-dumat-dm-token`) and device-bound player tokens (`x-dumat-device-token`).
- **Protected Storage:** Private Supabase Storage bucket `codex-assets` (`public: false`) storing 21 WebP artwork & stat-card images (19 for Melly's summons, 2 for Seren's companions), accessed exclusively via short-lived signed URLs (`asset.getSignedUrls`) issued to the DM or the owning approved player.

---

## 2. Final Character Roster & Player-Character Assignments

Exactly **7 authorized playable characters** and **7 authorized players** exist in the live database:

| Stable ID (`codex_id`) | Character Name | Assigned Player | Notes |
|---|---|---|---|
| `seren` | Seren Thaliel | Sadi | Includes **2 companions** (*Hunty*, *Fey Blink Dog*) |
| `melly` | Melly Calovino | Reyhaneh | Includes **7 undead summons** (*Will-of-Many*, *Elaria Calovino*, *Amairy Holt*, *Bront*, *Fen Quillbite*, *Click*, *Lyra Thistlehorn*) |
| `jake-pale` | Jake Pale | MohammadAli | Separate player from `Mohammad` (exact match enforced) |
| `vex-tallowmark` | Vex Tallowmark | Hadi | Cleric (Time Domain) |
| `emma-farsong` | Emma of the Farsong | Elahe | Sorcerer (Farseer) |
| `jhon-swan` | Jhon Swan | Amir | Warlock / Sorcerer with separate Pact Magic pool |
| `verdi` | Verdi | Mohammad | Separate player from `MohammadAli` (exact match enforced) |

---

## 3. Characters Removed & Backup Information

- **Pre-Cleanup Backup:** Saved locally outside the Git repository (`pre_cleanup_supabase_backup.json`) prior to any deletions.
- **Removed Demo / Test Records (with DM approval):**
  - Characters: `Kaelen Voss`, `Lyra Starweaver`, `Thrain Ironvein`, `Nyx Shadowthorn` (`codex_id IS NULL`).
  - Test player & device: `Seren` (`normalized_name = 'seren'`) and its test device `DN2-L4X`.
- **Preserved:** All 7 official characters, all 7 of Melly's undead summons, and shared `homebrew_entries`.

---

## 4. Bugs Discovered, Root Causes & Fixes

1. **Unknown Player Auto-Registration (Security Bug)**
   - **Root Cause:** `player.requestAccess` in `supabase/functions/codex/index.ts` previously inserted a new row into `public.players` whenever an unrecognized name was submitted.
   - **Fix:** Removed auto-creation; `player.requestAccess` now performs an exact `normalized_name` lookup (`rawName.toLowerCase().replace(/\s+/g, ' ').trim()`) and returns HTTP `403` for unknown names. Added `player.roster` returning only the 7 authorized player names (`PlayerPortal.tsx`) with one-tap selection chips.
2. **Companion Artwork Signing Gap**
   - **Root Cause:** `asset.getSignedUrls` only checked `sheet.summons` for player-owned asset paths, omitting `sheet.companions`.
   - **Fix:** Extended `asset.getSignedUrls` to authorize `sheet.companions` asset paths (`statBlockPath`, `portraitPath`, `sheetPath`) for the owning player.
3. **Seren's Companion Stat Blocks & Mechanics**
   - **Root Cause:** `CompanionCreature` only tracked basic summary fields (`ac`, `hpCurrent`, `hpMax`, `speed`, `attackSummary`).
   - **Fix:** Extended `CompanionCreature` (`src/types/codex.ts`, `rulesEngine.ts`), created `serenCompanionsImporter.ts`, `CompanionSheetCard.tsx`, and `CompanionEditorPanel.tsx` with:
     - Full independent sheets for **Hunty** (Triceratops, CR 5) and **Fey Blink Dog** (CR 6).
     - Hunty's **Multiattack** (2× independent Gore controls) and **Charging** toggle (`+2d8` piercing + Prone without saving throw).
     - Fey Blink Dog's **Multiattack**, **Rift Pounce** (Recharge 5–6), **Howl Between Places** (Recharge 6 + confirmed `2d6` Temp HP transfer to Seren), **Blink Step**, **Vanishing Snap**, and **Guardian of Seren** (preserving exact wording + DM-approved ruling badge: *Reroll Attack & Use Lower*).
4. **iOS Safari & Mobile Ergonomics**
   - **Root Cause:** `background-attachment: fixed` causes scroll jank on iOS Safari, `< 16px` inputs trigger iOS auto-zoom, safe-area insets were unused, and the Dice Tray sat below the entire sheet on mobile.
   - **Fix:** Updated `src/index.css` (`env(safe-area-inset-*)`, `16px` mobile inputs, `background-attachment: scroll` below `1024px`), made sheet tabs horizontally scrollable (`CharacterSheetView.tsx`), and added a floating **Quick Dice** drawer on mobile (`App.tsx`).
5. **Initial Bundle Size**
   - **Root Cause:** `CompendiumVault` and dependencies were bundled eagerly into the main entry chunk (~788 kB).
   - **Fix:** Lazy-loaded `CompendiumVault` via `React.lazy` and added `manualChunks` in `vite.config.ts`, reducing the main app chunk to `494.99 kB` (`126.53 kB` gzip).

---

## 5. Verification & Test Status

### Verified Working (Live Backend & Build)
- Live Supabase database contains exactly 7 official characters, 7 authorized players with exact assignments, Melly's 7 summons, Seren's 2 companions, and 21 private objects in `codex-assets`.
- Live Edge Function v7 security checks verified: unknown player rejected (`403`), invalid DM token rejected (`401`), `player.roster` returns 7 players (`200`), `dm.importSerenCompanions` is idempotent (`200`, 2 companions), `asset.getSignedUrls` returns signed URLs (`200`).
- `npm.cmd audit --omit=dev`: **0 vulnerabilities**.
- `npm.cmd run build`: TypeScript (`tsc -b`) and Vite production PWA build succeeded.

### Automated Testing Completed
- **Unit & Integration Tests (`npm.cmd test`):** 4 test files, **12/12 tests passed** (`codexImporter.test.ts`, `serenCompanionsImporter.test.ts`, `rulesEngine.test.ts`, `compendiumEngine.test.ts`).
- **Playwright Browser Automation (against local `vite preview` with mocked Edge Function responses):**
  - **Windows Desktop (1280×800):** Passed (`overflow=false`, `consoleErrors=0`, `pageErrors=0`).
  - **Android Mobile Viewport (Pixel 7, 412×915, touch):** Passed (`overflow=false`, `consoleErrors=0`, `pageErrors=0`).
  - **iOS Mobile Viewport (iPhone 14 Pro, 390×844, touch):** Passed (`overflow=false`, `consoleErrors=0`, `pageErrors=0`).
  - Verified unknown player rejection, case/whitespace-insensitive exact login (`Sadi`), Seren's Companions tab (Hunty Charge toggle + Fey Blink Dog + DM Ruling badge), and Melly's Summons tab.

### Physical-Device Testing Completed
- **None** in this session (physical Android phone, physical iPhone Safari / Add to Home Screen, and Windows 10/11 standalone PWA installation were not executed directly on hardware).

### Not Yet Verified / Required Manual Tests
- **Physical iPhone (iOS Safari):** Verify "Add to Home Screen", notch/Dynamic Island safe areas, and persistent `localStorage` device token across app restarts.
- **Physical Android (Chrome):** Verify "Install App" PWA prompt, home-screen icon, virtual keyboard behavior, and one-handed combat tapping.
- **Live Multi-Device Sync:** Approve a real player device (e.g., Sadi on phone) from DM Mode on Windows and confirm real-time sync of HP, dice rolls, and companion updates.
- **Revoke Temporary Supabase Token:** Delete the temporary `sbp_...` access token at https://supabase.com/dashboard/account/tokens.

---

## 6. Bilingual Persian (Farsi) Localization & Character Sheet Accessibility Retouch

### Accessibility & Clarity Retouches (All Existing Tabs & Features Preserved)
- **Play Mode vs Edit Stats Toggle (`CharacterSheetView.tsx`):** Defaults to clean **Play Mode**, turning the 6 ability score cards into uncluttered 1-click d20 roll buttons and collapsing the raw Base/Bonus/Override micro-inputs and modifier creation form until toggled into **Edit Stats** mode.
- **Quick Combat Bar:** Added directly above the sheet tabs so players have 1-click access to their primary weapon Hit & Damage rolls, Spell Save DC / Spell Attack rolls, and 1-click shortcuts to **Melly's Summons** or **Seren's Companions**.
- **Plain-Language Tab Helper Bar:** Displays a concise 1-line guide beneath the tabs in both English and Persian explaining what each tab does.
- **Combat, Spell & Save Polish:**
  - Removed dead dice computation running on every render in `DiceTray.tsx`.
  - Added 1-click **Crit** damage button and Extra Attack pill in `CombatActionsPanel.tsx`.
  - Added **Upcast slot-level picker**, friendly empty-slot warning banner, and collapsible long spell/feature descriptions in `SpellsGrimoirePanel.tsx` & `FeaturesLorePanel.tsx`.
  - Added **0 HP Death Saves pulsing alert + 1-click d20 roll**, **Retry Save** button on network failure, and a global **Offline Status Banner** (`App.tsx`).

### Full English / Persian (فارسی) Support
- **Language Switcher Tab (`EN` | `فارسی`):** Placed in the top header bar, persisted in `localStorage` (`dumat_codex_lang`), automatically switches `<html lang="fa" dir="rtl">`, loads the **Vazirmatn** Persian font, and isolates dice formulas & signed modifiers in LTR (`direction: ltr; unicode-bidi: isolate`).
- **Open-Licensed Compendium (`src/i18n/faCompendium.json`):** Translated **2,849 entries** (all SRD/Open5e classes, subclasses, races, spells, weapons, armors, magic items, feats, and homebrew vault entries), code-split into its own lazy Vite chunk (`faCompendium-*.js`) loaded only when Persian is active, supporting search in both English and Persian.
- **Protected Private Campaign Data (`sheet.fa` in Supabase):** Translated **656 entries** covering all 7 live characters (proficiencies, armor, attacks, resources, inventory, features, spells, Melly's 7 summons, and Seren's 2 companions) and merged directly into each character's protected `sheet.fa` JSONB field in Supabase without committing private campaign data to GitHub or altering live gameplay progress.

### Bilingual QA Results
- **Unit & Integration Tests (`npm.cmd test`):** 5 test files, **17/17 tests passed** (including `src/i18n/i18n.test.ts` verifying 100% EN/FA key & variable parity, D&D term mappings, and `faCompendium.json` integrity).
- **Bilingual Playwright E2E (EN LTR + FA RTL):** Passed on Windows Desktop (1280×800), Android Pixel 7 (412×915), and iPhone 14 Pro (390×844) with **`EN_overflow=false`, `FA_RTL_overflow=false`, `consoleErrors=0`, `pageErrors=0`**.
- **Security Scan:** Confirmed `0` private campaign files, `0` `.webp` assets, `0` private campaign name leaks in `src/i18n/`, and `0` secrets/tokens inside the repository.

---

## 7. Deployment Status

- **Supabase Database & Edge Function (`codex` v7 + `sheet.fa`):** Deployed and verified live.
- **Frontend (GitHub Pages):** Committed and pushed to `main` for automatic GitHub Actions deployment.
