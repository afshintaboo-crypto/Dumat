import type { RollMode } from '../types/codex';

export interface DiceRollOutcome {
  expression: string;
  mode: RollMode;
  rolls: number[];
  modifier: number;
  total: number;
  keptRoll: number;
}

function randomDieFace(sides: number): number {
  const cleanSides = Math.max(2, Math.trunc(sides));
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return (arr[0] % cleanSides) + 1;
  }
  return Math.floor(Math.random() * cleanSides) + 1;
}

export function rollD20(modifier: number, mode: RollMode = 'normal'): DiceRollOutcome {
  const first = randomDieFace(20);
  if (mode === 'normal') {
    return {
      expression: `1d20${modifier >= 0 ? `+${modifier}` : modifier}`,
      mode,
      rolls: [first],
      modifier,
      total: first + modifier,
      keptRoll: first,
    };
  }
  const second = randomDieFace(20);
  const kept = mode === 'advantage' ? Math.max(first, second) : Math.min(first, second);
  return {
    expression: `2d20(${mode === 'advantage' ? 'adv' : 'dis'})${modifier >= 0 ? `+${modifier}` : modifier}`,
    mode,
    rolls: [first, second],
    modifier,
    total: kept + modifier,
    keptRoll: kept,
  };
}

export function rollDiceExpression(
  rawExpression: string,
  mode: RollMode = 'normal',
): DiceRollOutcome {
  const cleaned = rawExpression.replace(/\s+/g, '').toLowerCase();
  const match = cleaned.match(/^(\d*)d(\d+)([+-]\d+)?$/);
  if (!match) {
    return rollD20(0, mode);
  }

  const count = Math.max(1, Math.min(20, Number(match[1] || '1')));
  const sides = Math.max(2, Math.min(1000, Number(match[2])));
  const modifier = Number(match[3] || '0');

  if (count === 1 && sides === 20 && mode !== 'normal') {
    return rollD20(modifier, mode);
  }

  const rolls: number[] = [];
  for (let i = 0; i < count; i++) {
    rolls.push(randomDieFace(sides));
  }
  const sum = rolls.reduce((acc, n) => acc + n, 0);

  return {
    expression: `${count}d${sides}${modifier === 0 ? '' : modifier > 0 ? `+${modifier}` : modifier}`,
    mode: 'normal',
    rolls,
    modifier,
    total: sum + modifier,
    keptRoll: sum,
  };
}
