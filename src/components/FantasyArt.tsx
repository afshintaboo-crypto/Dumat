import React from 'react';
import {
  Activity,
  BookOpen,
  Compass,
  Crown,
  Dices,
  Eye,
  Feather,
  Flame,
  Ghost,
  Hammer,
  HeartPulse,
  Leaf,
  MessageCircle,
  Moon,
  Search,
  Shield,
  Skull,
  Sparkles,
  Stethoscope,
  Sun,
  Sword,
  Swords,
  Theater,
  Wand2,
} from 'lucide-react';
import type { AbilityKey, CrestKey, SkillId } from '../types/codex';

export function DumatLogo({ className = 'w-10 h-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 128 128" className={className} aria-label="Dumat Character Codex Crest">
      <defs>
        <linearGradient id="dumatGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f8e39b" />
          <stop offset="50%" stopColor="#d4af37" />
          <stop offset="100%" stopColor="#8d6a17" />
        </linearGradient>
        <linearGradient id="dumatGem" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>
      </defs>
      {/* Outer Ornamental Diamond-Hex */}
      <polygon
        points="64,6 116,36 116,92 64,122 12,92 12,36"
        fill="#10121a"
        stroke="url(#dumatGold)"
        strokeWidth="4"
      />
      <polygon
        points="64,18 104,41 104,87 64,110 24,87 24,41"
        fill="none"
        stroke="url(#dumatGold)"
        strokeWidth="1.6"
        strokeOpacity="0.6"
      />
      {/* Facet struts */}
      <line x1="64" y1="6" x2="64" y2="34" stroke="url(#dumatGold)" strokeWidth="2.2" />
      <line x1="64" y1="94" x2="64" y2="122" stroke="url(#dumatGold)" strokeWidth="2.2" />
      <line x1="12" y1="36" x2="36" y2="50" stroke="url(#dumatGold)" strokeWidth="2.2" />
      <line x1="116" y1="36" x2="92" y2="50" stroke="url(#dumatGold)" strokeWidth="2.2" />
      <line x1="12" y1="92" x2="36" y2="78" stroke="url(#dumatGold)" strokeWidth="2.2" />
      <line x1="116" y1="92" x2="92" y2="78" stroke="url(#dumatGold)" strokeWidth="2.2" />
      {/* Arcane Core */}
      <polygon
        points="64,34 90,64 64,94 38,64"
        fill="url(#dumatGem)"
        fillOpacity="0.25"
        stroke="url(#dumatGold)"
        strokeWidth="2.5"
      />
      <circle cx="64" cy="64" r="7" fill="url(#dumatGold)" />
      <circle cx="64" cy="14" r="2.5" fill="#10b981" />
      <circle cx="64" cy="114" r="2.5" fill="#a78bfa" />
    </svg>
  );
}

export const CREST_OPTIONS: Array<{
  key: CrestKey;
  label: string;
  accent: string;
}> = [
  { key: 'd20', label: 'Arcane D20', accent: 'text-amber-300' },
  { key: 'sword', label: 'Blade & Steel', accent: 'text-amber-200' },
  { key: 'arcane', label: 'Sorcerous Wand', accent: 'text-violet-300' },
  { key: 'crown', label: 'Royal Sovereign', accent: 'text-amber-300' },
  { key: 'shield', label: 'Bastion Ward', accent: 'text-emerald-300' },
  { key: 'flame', label: 'Primordial Flame', accent: 'text-orange-300' },
  { key: 'moon', label: 'Lunar Grove', accent: 'text-violet-200' },
  { key: 'sun', label: 'Radiant Dawn', accent: 'text-amber-200' },
  { key: 'skull', label: 'Grave & Shadow', accent: 'text-zinc-200' },
  { key: 'eye', label: 'Seer & Pact', accent: 'text-emerald-300' },
  { key: 'feather', label: 'Phantom Step', accent: 'text-emerald-200' },
  { key: 'axe', label: 'Stormbreaker', accent: 'text-amber-300' },
];

export function CharacterCrest({
  crest,
  className = 'w-7 h-7',
}: {
  crest: CrestKey;
  className?: string;
}) {
  switch (crest) {
    case 'sword':
      return <Swords className={className} />;
    case 'arcane':
      return <Wand2 className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'moon':
      return <Moon className={className} />;
    case 'sun':
      return <Sun className={className} />;
    case 'skull':
      return <Skull className={className} />;
    case 'eye':
      return <Eye className={className} />;
    case 'feather':
      return <Feather className={className} />;
    case 'axe':
      return <Hammer className={className} />;
    default:
      return <Dices className={className} />;
  }
}

export function AbilityIcon({
  ability,
  className = 'w-4 h-4',
}: {
  ability: AbilityKey;
  className?: string;
}) {
  switch (ability) {
    case 'str':
      return <Sword className={className} />;
    case 'dex':
      return <Feather className={className} />;
    case 'con':
      return <HeartPulse className={className} />;
    case 'int':
      return <BookOpen className={className} />;
    case 'wis':
      return <Eye className={className} />;
    case 'cha':
      return <Sparkles className={className} />;
  }
}

export function SkillIcon({
  skillId,
  className = 'w-4 h-4',
}: {
  skillId: SkillId;
  className?: string;
}) {
  switch (skillId) {
    case 'acrobatics':
      return <Feather className={className} />;
    case 'animal_handling':
      return <Leaf className={className} />;
    case 'arcana':
      return <Sparkles className={className} />;
    case 'athletics':
      return <Sword className={className} />;
    case 'deception':
      return <Ghost className={className} />;
    case 'history':
      return <BookOpen className={className} />;
    case 'insight':
      return <Eye className={className} />;
    case 'intimidation':
      return <Flame className={className} />;
    case 'investigation':
      return <Search className={className} />;
    case 'medicine':
      return <Stethoscope className={className} />;
    case 'nature':
      return <Leaf className={className} />;
    case 'perception':
      return <Eye className={className} />;
    case 'performance':
      return <Theater className={className} />;
    case 'persuasion':
      return <MessageCircle className={className} />;
    case 'religion':
      return <Sun className={className} />;
    case 'sleight_of_hand':
      return <Activity className={className} />;
    case 'stealth':
      return <Moon className={className} />;
    case 'survival':
      return <Compass className={className} />;
  }
}

export function OrnateCard({
  children,
  className = '',
  glow = 'none',
}: {
  children: React.ReactNode;
  className?: string;
  glow?: 'none' | 'gold' | 'emerald' | 'violet';
}) {
  const glowStyle =
    glow === 'emerald'
      ? 'ring-1 ring-emerald-500/20'
      : glow === 'violet'
        ? 'ring-1 ring-violet-500/25'
        : glow === 'gold'
          ? 'ring-1 ring-amber-400/25'
          : '';

  return (
    <div className={`codex-panel relative rounded-xl ${glowStyle} ${className}`}>
      {/* Subtle antique gold corner flourishes */}
      <span className="pointer-events-none absolute top-0 left-0 h-3 w-3 rounded-tl-xl border-t-2 border-l-2 border-amber-400/45" />
      <span className="pointer-events-none absolute top-0 right-0 h-3 w-3 rounded-tr-xl border-t-2 border-r-2 border-amber-400/45" />
      <span className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 rounded-bl-xl border-b-2 border-l-2 border-amber-400/45" />
      <span className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 rounded-br-xl border-b-2 border-r-2 border-amber-400/45" />
      {children}
    </div>
  );
}
