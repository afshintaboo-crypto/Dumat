import type {
  AbilityKey,
  ActionActivation,
  ActionCategory,
  CompanionKind,
  FeatureKind,
  FormKind,
  ItemCategory,
  ProficiencyTier,
  ResourceRecovery,
  SkillId,
} from '../types/codex';

export type Language = 'en' | 'fa';

export const ABILITY_FA: Record<AbilityKey, { label: string; short: string; tagline: string }> = {
  str: { label: 'قدرت', short: 'قدرت', tagline: 'توان و نیروی بدنی' },
  dex: { label: 'چابکی', short: 'چابکی', tagline: 'واکنش، تعادل و دقت' },
  con: { label: 'بنیه', short: 'بنیه', tagline: 'استقامت و سرزندگی' },
  int: { label: 'هوش', short: 'هوش', tagline: 'دانش، منطق و حافظه' },
  wis: { label: 'خرد', short: 'خرد', tagline: 'ادراک و اراده' },
  cha: { label: 'کاریزما', short: 'کاریزما', tagline: 'جذبه و متقاعدسازی' },
};

export const SKILL_FA: Record<SkillId, string> = {
  acrobatics: 'آکروباتیک',
  animal_handling: 'رام کردن حیوانات',
  arcana: 'علوم غریبه',
  athletics: 'ورزشکاری',
  deception: 'فریب',
  history: 'تاریخ',
  insight: 'بینش',
  intimidation: 'ارعاب',
  investigation: 'تحقیق',
  medicine: 'پزشکی',
  nature: 'طبیعت',
  perception: 'ادراک',
  performance: 'اجرا',
  persuasion: 'متقاعدسازی',
  religion: 'دین',
  sleight_of_hand: 'تردستی',
  stealth: 'مخفی‌کاری',
  survival: 'بقا',
};

export const CONDITION_FA: Record<string, string> = {
  Blinded: 'نابینا',
  Charmed: 'افسون‌شده',
  Deafened: 'ناشنوا',
  Frightened: 'وحشت‌زده',
  Grappled: 'گرفتارشده',
  Incapacitated: 'ناتوان',
  Invisible: 'نامرئی',
  Paralyzed: 'فلج',
  Petrified: 'سنگ‌شده',
  Poisoned: 'مسموم',
  Prone: 'به زمین افتاده',
  Restrained: 'مقید',
  Stunned: 'گیج و مبهوت',
  Unconscious: 'بیهوش',
  Exhaustion: 'فرسودگی',
};

export const EXHAUSTION_2014_FA = [
  'هیچ',
  'نامساعدی در آزمون‌های توانایی',
  'نصف شدن سرعت',
  'نامساعدی در پرتاب‌های حمله و نجات',
  'نصف شدن حداکثر امتیاز جان',
  'کاهش سرعت به ۰',
  'مرگ',
];

export const SCHOOL_FA: Record<string, string> = {
  abjuration: 'بازدارندگی',
  conjuration: 'احضار',
  divination: 'پیشگویی',
  enchantment: 'افسونگری',
  evocation: 'برون‌فکنی',
  illusion: 'توهم',
  necromancy: 'مرده‌احضاری',
  transmutation: 'دگرگونی',
  arcane: 'جادویی',
};

export const DAMAGE_TYPE_FA: Record<string, string> = {
  slashing: 'برشی',
  piercing: 'نافذ',
  bludgeoning: 'کوبنده',
  fire: 'آتش',
  cold: 'سرما',
  lightning: 'صاعقه',
  thunder: 'تندر',
  acid: 'اسید',
  poison: 'سم',
  necrotic: 'نکروتیک',
  radiant: 'تابان',
  force: 'نیرو',
  psychic: 'روانی',
  physical: 'فیزیکی',
  untyped: 'بدون نوع',
};

export const ACTIVATION_FA: Record<ActionActivation, string> = {
  action: 'کنش',
  bonus: 'کنش فرعی',
  reaction: 'واکنش',
  special: 'ویژه',
};

export const ACTION_CATEGORY_FA: Record<ActionCategory, string> = {
  weapon: 'سلاح',
  spell: 'حمله جادویی',
  feature: 'ویژگی کلاس',
  homebrew: 'قدرت سفارشی',
};

export const ITEM_CATEGORY_FA: Record<ItemCategory, string> = {
  weapon: 'سلاح',
  armor: 'زره',
  magic: 'آیتم جادویی',
  consumable: 'مصرفی',
  gear: 'تجهیزات',
  treasure: 'گنجینه',
};

export const RARITY_FA: Record<string, string> = {
  common: 'معمولی',
  uncommon: 'نامعمول',
  rare: 'نادر',
  'very rare': 'بسیار نادر',
  legendary: 'افسانه‌ای',
  artifact: 'عتیقه',
  varies: 'متغیر',
};

export const FEATURE_KIND_FA: Record<FeatureKind, string> = {
  class: 'ویژگی کلاس',
  subclass: 'ویژگی زیرکلاس',
  race: 'نژاد / گونه',
  background: 'پیشینه',
  feat: 'استعداد (Feat)',
  passive: 'توانایی غیرفعال',
  custom: 'توانایی سفارشی',
  blessing: 'برکت الهی',
  patron: 'قدرت حامی',
  primordial: 'قدرت نخستین',
  curse: 'نفرین',
  injury: 'جراحت دائمی',
  transformation: 'دگرگونی',
  hidden: 'قدرت پنهان',
};

export const COMPANION_KIND_FA: Record<CompanionKind, string> = {
  familiar: 'آشنا (Familiar)',
  companion: 'همراه',
  summon: 'احضارشده',
  undead: 'نامرده',
  mount: 'مرکب',
};

export const FORM_KIND_FA: Record<FormKind, string> = {
  wildshape: 'تغییرشکل وحشی',
  transformation: 'دگرگونی',
  lycanthropy: 'گرگینه‌گی',
  primordial: 'فرم نخستین',
  disguise: 'تغییر چهره',
};

export const RECOVERY_FA: Record<ResourceRecovery, string> = {
  short: 'استراحت کوتاه',
  long: 'استراحت طولانی',
  dawn: 'سپیده‌دم',
  manual: 'دستی',
};

export const PROFICIENCY_TIER_FA: Record<ProficiencyTier, string> = {
  none: 'بدون تبحر',
  half: 'نیم‌تبحر',
  proficient: 'متبحر',
  expertise: 'استادی (۲ برابر)',
};

const EXACT_PHRASE_FA: Record<string, string> = {
  // Alignments
  'lawful good': 'قانونمند نیک',
  'neutral good': 'بی‌طرف نیک',
  'chaotic good': 'آشوبگر نیک',
  'lawful neutral': 'قانونمند بی‌طرف',
  neutral: 'بی‌طرف',
  'true neutral': 'بی‌طرف محض',
  'chaotic neutral': 'آشوبگر بی‌طرف',
  'lawful evil': 'قانونمند شرور',
  'neutral evil': 'بی‌طرف شرور',
  'chaotic evil': 'آشوبگر شرور',
  unaligned: 'بی‌گرایش',
  // Sizes
  tiny: 'بسیار کوچک',
  small: 'کوچک',
  medium: 'متوسط',
  large: 'بزرگ',
  huge: 'عظیم',
  gargantuan: 'غول‌پیکر',
  // Creature types
  undead: 'نامرده',
  'undead (shapechanger)': 'نامرده (تغییرشکل‌دهنده)',
  'undead (spirit)': 'نامرده (روح)',
  'undead (human)': 'نامرده (انسان)',
  'undead (kenku)': 'نامرده (کنکو)',
  'beast (dinosaur)': 'جانور (دایناسور)',
  beast: 'جانور',
  fey: 'پری‌زاد',
  humanoid: 'انسان‌نما',
  // Races & Classes
  human: 'انسان',
  firbolg: 'فیربولگ',
  'wood elf': 'الف جنگلی',
  'feral tiefling': 'تیفلینگ وحشی',
  'dryad nymph': 'نیمف درایاد',
  'bell sprite': 'اسپرایت زنگوله‌ای',
  sprite: 'اسپرایت',
  paladin: 'پالادین',
  sorcerer: 'ساحر (Sorcerer)',
  warlock: 'وارلاک',
  cleric: 'روحانی (Cleric)',
  ranger: 'تکاور (Ranger)',
  wizard: 'جادوگر (Wizard)',
  'grave warden': 'نگهبان گور',
  fighter: 'مبارز',
  barbarian: 'بربر',
  bard: 'خنیاگر',
  druid: 'دروید',
  monk: 'راهب',
  rogue: 'یاغی (Rogue)',
  artificer: 'صنعتگر جادو',
  'blood hunter': 'شکارچی خون',
  // Subclasses & Backgrounds
  'oath of the giving grave': 'سوگند گور بخشنده',
  'draconic bloodline': 'تبار اژدها',
  'the shadow cabal': 'محفل سایه‌ها',
  deathtouched: 'مرگ‌زده',
  farseer: 'دوربین (Farseer)',
  'time domain': 'قلمرو زمان',
  'beast master': 'استاد جانوران',
  'forest soul': 'روح جنگل',
  'requiem of the ash': 'مرثیه خاکستر',
  'school of divination': 'مکتب پیشگویی',
  dead: 'مرده',
  'hillsfar smuggler': 'قاچاقچی هیلزفار',
  sage: 'حکیم',
  acolyte: 'شاگرد معبد',
  adventurer: 'ماجراجو',
  // Action economy & durations
  bonus_action: 'کنش فرعی',
  action: 'کنش',
  reaction: 'واکنش',
  free: 'کنش رایگان',
  '1 action': '۱ کنش',
  '1 bonus action': '۱ کنش فرعی',
  '1 reaction': '۱ واکنش',
  '1 minute': '۱ دقیقه',
  '10 minutes': '۱۰ دقیقه',
  '1 hour': '۱ ساعت',
  '8 hours': '۸ ساعت',
  '24 hours': '۲۴ ساعت',
  instantaneous: 'آنی',
  self: 'خود',
  touch: 'لمس',
  sight: 'در دیدرس',
  unlimited: 'نامحدود',
  special: 'ویژه',
  'until dispelled': 'تا زمان ابطال',
  '1 round': '۱ راند',
  unspecified: 'نامشخص',
  darkvision: 'دید در تاریکی',
  // Common defenses
  'bludgeoning/piercing/slashing from nonmagical attacks':
    'آسیب‌های کوبنده، نافذ و برشی از حملات غیرجادویی',
  'bludgeoning from nonmagical attacks': 'کوبنده از حملات غیرجادویی',
  'piercing from nonmagical attacks': 'نافذ از حملات غیرجادویی',
  'slashing from nonmagical attacks': 'برشی از حملات غیرجادویی',
};

export function translateCondition(cond: string, lang: Language): string {
  if (lang === 'en') return cond;
  const exact = CONDITION_FA[cond];
  if (exact) return exact;
  const lower = cond.trim().toLowerCase();
  const entry = Object.entries(CONDITION_FA).find(([k]) => k.toLowerCase() === lower);
  return entry ? entry[1] : cond;
}

export function translateSchool(school: string, lang: Language): string {
  if (lang === 'en') return school;
  return SCHOOL_FA[school.trim().toLowerCase()] ?? school;
}

export function translateDamageType(dmg: string, lang: Language): string {
  if (lang === 'en' || !dmg) return dmg;
  const lower = dmg.trim().toLowerCase();
  if (DAMAGE_TYPE_FA[lower]) return DAMAGE_TYPE_FA[lower];
  let result = dmg;
  for (const [en, fa] of Object.entries(DAMAGE_TYPE_FA)) {
    result = result.replace(new RegExp(`\\b${en}\\b`, 'gi'), fa);
  }
  return result;
}

export function translateRarity(rarity: string, lang: Language): string {
  if (lang === 'en' || !rarity) return rarity;
  return RARITY_FA[rarity.trim().toLowerCase()] ?? rarity;
}

export function translateSkillKey(key: string, lang: Language): string {
  const norm = key.trim().toLowerCase().replace(/\s+/g, '_') as SkillId;
  if (lang === 'fa' && SKILL_FA[norm]) return SKILL_FA[norm];
  return key.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function translateShortField(text: string | null | undefined, lang: Language): string {
  if (!text) return '';
  if (lang === 'en') return text;
  const trimmed = text.trim();
  const exact = EXACT_PHRASE_FA[trimmed.toLowerCase()];
  if (exact) return exact;

  let out = trimmed;
  // Multi-word / composite translations for classes, subclasses, casting times, ranges, durations, weapon properties
  const replacements: Array<[RegExp, string]> = [
    [/\bConcentration,\s*up to\b/gi, 'تمرکز، تا'],
    [/\bUp to\b/gi, 'تا'],
    [/\bfeet\b|\bft\.?/gi, 'فوت'],
    [/\bmiles?\b/gi, 'مایل'],
    [/\bminutes?\b/gi, 'دقیقه'],
    [/\bhours?\b/gi, 'ساعت'],
    [/\bdays?\b/gi, 'روز'],
    [/\brounds?\b/gi, 'راند'],
    [/\bBonus Action\b/gi, 'کنش فرعی'],
    [/\bReaction\b/gi, 'واکنش'],
    [/\bAction\b/gi, 'کنش'],
    [/\bInstantaneous\b/gi, 'آنی'],
    [/\bTouch\b/gi, 'لمس'],
    [/\bSelf\b/gi, 'خود'],
    [/\bcone\b/gi, 'مخروط'],
    [/\bradius\b/gi, 'شعاع'],
    [/\bsphere\b/gi, 'کره'],
    [/\bline\b/gi, 'خط'],
    [/\bcube\b/gi, 'مکعب'],
    [/\bFinesse\b/gi, 'ظریف'],
    [/\bHeavy\b/gi, 'سنگین'],
    [/\bTwo-Handed\b/gi, 'دودستی'],
    [/\bLight\b/gi, 'سبک'],
    [/\bThrown\b/gi, 'پرتابی'],
    [/\bVersatile\b/gi, 'چندمنظوره'],
    [/\bAmmunition\b/gi, 'مهمات'],
    [/\bReach\b/gi, 'برد بلند'],
    [/\bLoading\b/gi, 'بارگذاری'],
    [/\bRange\b/gi, 'برد'],
    [/\bGrave Warden\b/gi, 'نگهبان گور'],
    [/\bPaladin\b/gi, 'پالادین'],
    [/\bSorcerer\b/gi, 'ساحر'],
    [/\bWarlock\b/gi, 'وارلاک'],
    [/\bCleric\b/gi, 'روحانی'],
    [/\bRanger\b/gi, 'تکاور'],
    [/\bWizard\b/gi, 'جادوگر'],
    [/\bOath of the Giving Grave\b/gi, 'سوگند گور بخشنده'],
    [/\bDraconic Bloodline\b/gi, 'تبار اژدها'],
    [/\bThe Shadow Cabal\b/gi, 'محفل سایه‌ها'],
    [/\bDeathtouched\b/gi, 'مرگ‌زده'],
    [/\bFarseer\b/gi, 'دوربین'],
    [/\bTime Domain\b/gi, 'قلمرو زمان'],
    [/\bBeast Master\b/gi, 'استاد جانوران'],
    [/\bForest Soul\b/gi, 'روح جنگل'],
    [/\bRequiem of the Ash\b/gi, 'مرثیه خاکستر'],
    [/\bSchool of Divination\b/gi, 'مکتب پیشگویی'],
    [/\bStudded Leather\b/gi, 'چرم میخ‌کوب'],
    [/\bNatural Armor\b/gi, 'زره طبیعی'],
    [/\bBreastplate\b/gi, 'سینه‌پوش'],
    [/\bUnarmored\b/gi, 'بدون زره'],
    [/\bDarkvision\b/gi, 'دید در تاریکی'],
    [/\bBlindsight\b/gi, 'بینایی کور'],
    [/\bCommon\b/gi, 'زبان مشترک'],
    [/\bSylvan\b/gi, 'سیلوان'],
    [/\bElvish\b/gi, 'الفی'],
    [/\bAbyssal\b/gi, 'آبیسال'],
    [/\bDraconic\b/gi, 'اژدهایی'],
    [/\bCelestial\b/gi, 'آسمانی'],
    [/\bGiant\b/gi, 'غول‌ها'],
    [/\bInfernal\b/gi, 'دوزخی'],
    [/\bAuran\b/gi, 'اوران'],
    [/\bThe Talking Dead\b/gi, 'زبان مردگان سخنگو'],
  ];

  for (const [pat, rep] of replacements) {
    out = out.replace(pat, rep);
  }
  out = translateDamageType(out, lang);
  for (const [en, fa] of Object.entries(CONDITION_FA)) {
    out = out.replace(new RegExp(`\\b${en}\\b`, 'gi'), fa);
  }
  return out;
}
