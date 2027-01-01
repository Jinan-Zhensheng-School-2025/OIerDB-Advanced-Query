import type { Contest, OIerDbData } from '@/libs/OIerDb';
import type { QueryCondition, QuerySpec, QuerySort } from './engine';
import { formatContestName, getContestAwards } from './model';
import type { QueryDataIndex } from './model';
import type { IconName } from './icons';

export type PresetAccent = 'cobalt' | 'amber' | 'rose' | 'violet' | 'teal';

export interface QueryPreset {
  id: string;
  kicker: string;
  title: string;
  description: string;
  icon: IconName;
  accent: PresetAccent;
  isDefault?: boolean;
  query: QuerySpec;
}

function normalizeName(name: string): string {
  return name.replace(/\s+/g, '').toLowerCase();
}

function sortContests(contests: Contest[]): Contest[] {
  return [...contests].sort((a, b) => b.year - a.year || b.id - a.id);
}

function resolveContest(
  dataset: OIerDbData,
  exactNames: string[],
  fallback: (contest: Contest) => boolean
): Contest | undefined {
  for (const name of exactNames) {
    const exact = dataset.contests.find(contest => normalizeName(contest.name) === normalizeName(name));
    if (exact) return exact;
  }
  return sortContests(dataset.contests.filter(fallback))[0];
}

function makeAwardCondition(
  id: string,
  contest: Contest,
  index: QueryDataIndex,
  preferredAwards: string[]
): QueryCondition {
  const available = getContestAwards(index, contest.id);
  const chosen = preferredAwards.filter(award => available.includes(award));
  const awards = chosen.length ? chosen : available.slice(0, 1);
  return { id, type: 'contest-award', contestId: contest.id, awards };
}

function makeQuery(
  conditions: QueryCondition[],
  sort: QuerySort,
  mode: 'all' | 'any' | 'atLeast' = 'all',
  atLeast = 1
): QuerySpec {
  return { version: 1, mode, atLeast, conditions, sort };
}

const SCORE_DESC: QuerySort = { field: 'oierdb-score', direction: 'desc' };

export function buildQueryPresets(dataset: OIerDbData, index: QueryDataIndex): QueryPreset[] {
  // Fallbacks are scoped to the same year so a renamed contest never silently
  // changes the meaning of a preset (e.g. a 2025 card turning into 2026 data).
  const csp2025 = resolveContest(
    dataset,
    ['CSP2025提高'],
    contest => contest.type === 'CSP提高' && contest.year === 2025
  );
  const noip2025 = resolveContest(
    dataset,
    ['NOIP2025'],
    contest => contest.type === 'NOIP' && contest.year === 2025
  );
  const noi2026 = resolveContest(
    dataset,
    ['NOI2026'],
    contest => contest.type === 'NOI' && contest.year === 2026
  );

  const presets: QueryPreset[] = [];

  if (csp2025 && noip2025) {
    const cspName = formatContestName(csp2025.name);
    const noipName = formatContestName(noip2025.name);
    presets.push({
      id: 'double-first',
      kicker: '高分双料',
      title: '双料一等',
      description: `${cspName} 与 ${noipName} 均获一等奖，且 ${noipName} 达 300 分。`,
      icon: 'trophy',
      accent: 'cobalt',
      isDefault: true,
      query: makeQuery([
        makeAwardCondition('double-csp-award', csp2025, index, ['一等奖']),
        makeAwardCondition('double-noip-award', noip2025, index, ['一等奖']),
        { id: 'double-noip-score', type: 'contest-score', contestId: noip2025.id, min: 300 },
      ], SCORE_DESC),
    });
  }

  if (noi2026) {
    presets.push({
      id: 'noi-medal',
      kicker: '国赛奖牌',
      title: 'NOI 2026 奖牌得主',
      description: '在 NOI 2026 中摘得金、银、铜牌的选手，按 OIerDb 分数排序。',
      icon: 'medal',
      accent: 'amber',
      query: makeQuery([
        makeAwardCondition('noi-medal-award', noi2026, index, ['金牌', '银牌', '铜牌']),
      ], SCORE_DESC),
    });
  }

  if (csp2025) {
    presets.push({
      id: 'csp-girls',
      kicker: '她力量',
      title: 'CSP-S 女生一等奖',
      description: `${formatContestName(csp2025.name)} 一等奖，登记性别为女。`,
      icon: 'sparkles',
      accent: 'rose',
      query: makeQuery([
        makeAwardCondition('girls-csp-award', csp2025, index, ['一等奖']),
        { id: 'girls-gender', type: 'gender', value: -1 },
      ], SCORE_DESC),
    });
  }

  if (csp2025 && noip2025 && noi2026) {
    const conditions: QueryCondition[] = [
      makeAwardCondition('atleast-csp-award', csp2025, index, ['一等奖']),
      {
        id: 'atleast-noip-score',
        type: 'contest-score',
        contestId: noip2025.id,
        min: 300,
      },
      makeAwardCondition('atleast-noi-award', noi2026, index, ['金牌', '银牌', '铜牌']),
    ];
    presets.push({
      id: 'at-least-two',
      kicker: 'N 中取 2',
      title: '至少两项硬核履历',
      description: 'CSP-S 一等奖、NOIP 300+、NOI 奖牌，三项中至少满足两项。',
      icon: 'target',
      accent: 'violet',
      query: makeQuery(conditions, { field: 'matches', direction: 'desc' }, 'atLeast', 2),
    });
  }

  presets.push({
    id: 'high-achievers',
    kicker: '综合画像',
    title: '十级高分选手',
    description: 'CCF 等级达到 10 级，同时 OIerDb 分数不低于 5000。',
    icon: 'hash',
    accent: 'teal',
    query: makeQuery([
      { id: 'high-ccf-level', type: 'ccf-level', min: 10, max: 10 },
      { id: 'high-oierdb-score', type: 'oierdb-score', min: 5000 },
    ], SCORE_DESC),
  });

  if (!presets.length) {
    const fallbackContest = sortContests(dataset.contests)[0];
    if (fallbackContest) {
      presets.push({
        id: 'fallback',
        kicker: '快速开始',
        title: '从一场比赛开始',
        description: '选择一场比赛的获奖选手，再继续添加条件。',
        icon: 'trophy',
        accent: 'cobalt',
        isDefault: true,
        query: makeQuery([
          makeAwardCondition('fallback-award', fallbackContest, index, ['一等奖']),
        ], SCORE_DESC),
      });
    }
  }

  return presets;
}

export function getDefaultPreset(presets: QueryPreset[]): QueryPreset | null {
  return presets.find(preset => preset.isDefault) ?? presets[0] ?? null;
}

export function queriesEqual(a: QuerySpec, b: QuerySpec): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
