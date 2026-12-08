export const SKILL_DEFINITIONS = [
  { id: 'acrobatics', name: 'Acrobatics', ability: 'dex' },
  { id: 'animal_handling', name: 'Animal Handling', ability: 'wis' },
  { id: 'arcana', name: 'Arcana', ability: 'int' },
  { id: 'athletics', name: 'Athletics', ability: 'str' },
  { id: 'deception', name: 'Deception', ability: 'cha' },
  { id: 'history', name: 'History', ability: 'int' },
  { id: 'insight', name: 'Insight', ability: 'wis' },
  { id: 'intimidation', name: 'Intimidation', ability: 'cha' },
  { id: 'investigation', name: 'Investigation', ability: 'int' },
  { id: 'medicine', name: 'Medicine', ability: 'wis' },
  { id: 'nature', name: 'Nature', ability: 'int' },
  { id: 'perception', name: 'Perception', ability: 'wis' },
  { id: 'performance', name: 'Performance', ability: 'cha' },
  { id: 'persuasion', name: 'Persuasion', ability: 'cha' },
  { id: 'religion', name: 'Religion', ability: 'int' },
  { id: 'sleight_of_hand', name: 'Sleight of Hand', ability: 'dex' },
  { id: 'stealth', name: 'Stealth', ability: 'dex' },
  { id: 'survival', name: 'Survival', ability: 'wis' },
] as const;

export function createStarterSheet(name: string, ruleset: '2014' | '2024' | 'homebrew') {
  const skills: Record<
    string,
    { ability: string; proficiency: 'none' | 'half' | 'proficient' | 'expertise'; bonus: number; override: number | null }
  > = {};
  for (const s of SKILL_DEFINITIONS) {
    skills[s.id] = { ability: s.ability, proficiency: 'none', bonus: 0, override: null };
  }

  return {
    identity: {
      name,
      race: 'Human',
      classSummary: 'Adventurer',
      subclass: '',
      background: 'Wanderer',
      level: 1,
      alignment: 'Neutral',
      crest: 'd20',
      portraitUrl: '',
      experience: 0,
      milestoneMode: true,
    },
    abilities: {
      str: { base: 10, bonus: 0, override: null },
      dex: { base: 10, bonus: 0, override: null },
      con: { base: 10, bonus: 0, override: null },
      int: { base: 10, bonus: 0, override: null },
      wis: { base: 10, bonus: 0, override: null },
      cha: { base: 10, bonus: 0, override: null },
    },
    savingThrows: {
      str: { proficient: false, bonus: 0, override: null },
      dex: { proficient: false, bonus: 0, override: null },
      con: { proficient: false, bonus: 0, override: null },
      int: { proficient: false, bonus: 0, override: null },
      wis: { proficient: false, bonus: 0, override: null },
      cha: { proficient: false, bonus: 0, override: null },
    },
    skills,
    combat: {
      acOverride: null,
      acBonus: 0,
      initiativeBonus: 0,
      initiativeOverride: null,
      speedWalk: 30,
      speedOverride: null,
      proficiencyOverride: null,
      hpCurrent: 10,
      hpMaxBase: 10,
      hpMaxBonus: 0,
      hpMaxOverride: null,
      hpTemp: 0,
      hitDice: '1d8',
      deathSaves: { successes: 0, failures: 0 },
      inspiration: false,
    },
    modifiers: [],
    conditions: [],
    notes: {
      backstory: '',
      sessionNotes: '',
    },
    meta: {
      ruleset,
    },
  };
}
