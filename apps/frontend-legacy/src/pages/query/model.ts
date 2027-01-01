import { awardColors, awards as awardOrder, provinces as provinceOrder } from '@oierdb/core/constants';
import type { Contest, OIer, OIerDbData, Record as OIerRecord, School } from '@/libs/OIerDb';
import fixChineseSpace from '@/utils/fixChineseSpace';
import fixContestName from '@/utils/fixContestName';
import type { QueryCondition, QuerySortField } from './engine';
import type { QueryMode, QuerySpec } from './engine';
import type { IconName } from './icons';

export type ConditionType = QueryCondition['type'];

export interface ConditionMeta {
  label: string;
  code: string;
  icon: IconName;
  group: 'contest' | 'profile';
  hint: string;
}

export const CONDITION_META: Record<ConditionType, ConditionMeta> = {
  'contest-award': {
    label: '比赛奖项',
    code: 'CONTEST AWARD',
    icon: 'medal',
    group: 'contest',
    hint: '在指定比赛中获得所选奖项',
  },
  'contest-score': {
    label: '比赛分数',
    code: 'CONTEST SCORE',
    icon: 'chart',
    group: 'contest',
    hint: '指定比赛的得分落在分数区间内',
  },
  'contest-rank': {
    label: '比赛名次',
    code: 'CONTEST RANK',
    icon: 'flag',
    group: 'contest',
    hint: '在指定比赛中进入前 N 名',
  },
  'province': {
    label: '省份',
    code: 'PROVINCE',
    icon: 'map-pin',
    group: 'profile',
    hint: '选手的获奖记录中出现过所选省份',
  },
  'school': {
    label: '学校',
    code: 'SCHOOL',
    icon: 'school',
    group: 'profile',
    hint: '选手曾在指定学校参赛',
  },
  'enroll-middle': {
    label: '入学年份',
    code: 'COHORT',
    icon: 'calendar',
    group: 'profile',
    hint: '初中入学年份落在指定区间',
  },
  'gender': {
    label: '性别',
    code: 'GENDER',
    icon: 'user',
    group: 'profile',
    hint: '按选手登记的性别筛选',
  },
  'ccf-level': {
    label: 'CCF 等级',
    code: 'CCF LEVEL',
    icon: 'layers',
    group: 'profile',
    hint: '按 CCF 等级区间筛选',
  },
  'oierdb-score': {
    label: 'OIerDb 分数',
    code: 'DB SCORE',
    icon: 'hash',
    group: 'profile',
    hint: '按 OIerDb 综合评分区间筛选',
  },
  'ccf-score': {
    label: 'CCF 分数',
    code: 'CCF SCORE',
    icon: 'zap',
    group: 'profile',
    hint: '按 CCF 分数区间筛选',
  },
  'name': {
    label: '姓名',
    code: 'NAME',
    icon: 'text',
    group: 'profile',
    hint: '按姓名中的关键词查找',
  },
};

export const CONDITION_GROUPS: {
  key: 'contest' | 'profile';
  title: string;
  description: string;
  types: ConditionType[];
}[] = [
  {
    key: 'contest',
    title: '比赛表现',
    description: '从参赛记录里找证据',
    types: ['contest-award', 'contest-score', 'contest-rank'],
  },
  {
    key: 'profile',
    title: '选手画像',
    description: '缩小到具体的人',
    types: ['province', 'school', 'enroll-middle', 'gender', 'ccf-level', 'oierdb-score', 'ccf-score', 'name'],
  },
];

export const GENDER_LABELS: Record<-1 | 0 | 1, string> = {
  [-1]: '女',
  0: '不详',
  1: '男',
};

export interface ContestScoreStats {
  total: number;
  scored: number;
  min: number;
  max: number;
}

export interface QueryDataIndex {
  dataset: OIerDbData;
  contestsById: Map<number, Contest>;
  sortedContests: Contest[];
  sortedSchools: School[];
  contestAwards: Map<number, string[]>;
  contestScoreStats: Map<number, ContestScoreStats>;
  enrollYears: number[];
  provinces: string[];
}

export const PAGE_SIZE = 20;

export const SORT_OPTIONS: { value: QuerySortField; label: string }[] = [
  { value: 'oierdb-score', label: 'OIerDb 分数' },
  { value: 'ccf-score', label: 'CCF 分数' },
  { value: 'enroll-middle', label: '入学年份' },
  { value: 'name', label: '姓名' },
  { value: 'matches', label: '命中条件数' },
];

export const MODE_META: Record<QueryMode, { label: string; shortLabel: string; code: string; description: string }> = {
  all: {
    label: '全部满足',
    shortLabel: '全部满足',
    code: 'AND',
    description: '选手必须同时满足下面每一条条件。适合精确筛选。',
  },
  any: {
    label: '任一满足',
    shortLabel: '任一满足',
    code: 'OR',
    description: '选手满足任意一条条件即可。适合放宽范围、发现更多可能。',
  },
  atLeast: {
    label: '至少 N 项',
    shortLabel: '至少 N 项',
    code: 'N OF M',
    description: '选手需要满足指定数量的条件，兼顾多重经历与灵活度。',
  },
};

export function describeMatchRule(query: QuerySpec): string {
  const count = query.conditions.length;
  switch (query.mode) {
    case 'all':
      return `同时满足全部 ${count} 项条件`;
    case 'any':
      return `满足 ${count} 项条件中的任意一项`;
    case 'atLeast':
      return `${count} 项条件中，至少满足 ${query.atLeast} 项`;
  }
}

export function formatContestName(name: string): string {
  return fixChineseSpace(fixContestName(name)).trim();
}

export function getAwardColor(award: string): string {
  return (awardColors as Record<string, string>)[award] ?? '#78818c';
}

export function formatInteger(value: number): string {
  return Math.round(value).toLocaleString('zh-CN');
}

export function formatScore(value: number | null | undefined, maxDigits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return value.toLocaleString('zh-CN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDigits,
  });
}

export function formatPercent(part: number, total: number): string {
  if (!total) return '0%';
  const percent = (part / total) * 100;
  if (percent > 0 && percent < 0.01) return '<0.01%';
  return `${percent.toFixed(2)}%`;
}

export function formatElapsed(milliseconds: number): string {
  if (!Number.isFinite(milliseconds)) return '—';
  if (milliseconds >= 1000) return `${(milliseconds / 1000).toFixed(2)} s`;
  return `${Math.max(0, Math.round(milliseconds))} ms`;
}

export function formatRange(min: number | undefined, max: number | undefined, unit = ''): string {
  const hasMin = typeof min === 'number' && Number.isFinite(min);
  const hasMax = typeof max === 'number' && Number.isFinite(max);

  if (hasMin && hasMax) {
    if (min === max) return `${formatScore(min)}${unit}`;
    return `${formatScore(min)}–${formatScore(max)}${unit}`;
  }
  if (hasMin) return `≥ ${formatScore(min)}${unit}`;
  if (hasMax) return `≤ ${formatScore(max)}${unit}`;
  return '不限';
}

export function buildDataIndex(dataset: OIerDbData): QueryDataIndex {
  const contestsById = new Map<number, Contest>();
  const contestAwards = new Map<number, string[]>();
  const contestScoreStats = new Map<number, ContestScoreStats>();

  for (const contest of dataset.contests) {
    contestsById.set(contest.id, contest);

    const presentAwards = awardOrder.filter(award => contest.level_counts?.get(award) > 0);
    if (presentAwards.length === 0) {
      for (const record of contest.contestants) {
        if (record.level && !presentAwards.includes(record.level)) presentAwards.push(record.level);
      }
    }
    contestAwards.set(contest.id, [...presentAwards]);

    let scored = 0;
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const record of contest.contestants) {
      if (typeof record.score === 'number' && Number.isFinite(record.score)) {
        scored += 1;
        min = Math.min(min, record.score);
        max = Math.max(max, record.score);
      }
    }
    contestScoreStats.set(contest.id, {
      total: contest.contestants.length,
      scored,
      min: scored ? min : Number.NaN,
      max: scored ? max : Number.NaN,
    });
  }

  return {
    dataset,
    contestsById,
    sortedContests: [...dataset.contests].sort((a, b) => b.year - a.year || b.id - a.id),
    sortedSchools: dataset.schools.filter(school => school.name).sort((a, b) => a.rank - b.rank),
    contestAwards,
    contestScoreStats,
    enrollYears: [...new Set(dataset.enroll_middle_years)].sort((a, b) => a - b),
    provinces: [...provinceOrder],
  };
}

export function getContestAwards(index: QueryDataIndex, contestId: number): string[] {
  return index.contestAwards.get(contestId) ?? [];
}

export function getContestStats(index: QueryDataIndex, contestId: number): ContestScoreStats | undefined {
  return index.contestScoreStats.get(contestId);
}

export function getContestDisplayName(index: QueryDataIndex, contestId: number): string {
  const contest = index.contestsById.get(contestId);
  if (!contest) return `比赛 #${contestId}`;
  return formatContestName(contest.name);
}

export function describeCondition(condition: QueryCondition, index: QueryDataIndex): string {
  switch (condition.type) {
    case 'contest-award': {
      const contest = getContestDisplayName(index, condition.contestId);
      return `${contest} · ${condition.awards.length ? condition.awards.join(' / ') : '未选择奖项'}`;
    }
    case 'contest-score': {
      const contest = getContestDisplayName(index, condition.contestId);
      return `${contest} · 分数 ${formatRange(condition.min, condition.max, ' 分')}`;
    }
    case 'contest-rank': {
      const contest = getContestDisplayName(index, condition.contestId);
      return `${contest} · 前 ${formatInteger(condition.maxRank)} 名`;
    }
    case 'province':
      return condition.values.length ? `省份：${condition.values.join('、')}` : '省份未选择';
    case 'school': {
      const school = condition.schoolName
        || (condition.schoolId >= 0 ? index.sortedSchools.find(item => item.id === condition.schoolId)?.name : '');
      return `就读于 ${school || '未选择学校'}`;
    }
    case 'enroll-middle':
      return `初中入学年份 ${formatRange(condition.min, condition.max)}`;
    case 'gender':
      return `性别：${GENDER_LABELS[condition.value] ?? '不详'}`;
    case 'ccf-level':
      return `CCF 等级 ${formatRange(condition.min, condition.max, ' 级')}`;
    case 'oierdb-score':
      return `OIerDb 分数 ${formatRange(condition.min, condition.max, ' 分')}`;
    case 'ccf-score':
      return `CCF 分数 ${formatRange(condition.min, condition.max, ' 分')}`;
    case 'name':
      return condition.value.trim() ? `姓名包含“${condition.value.trim()}”` : '姓名未填写';
  }
}

export function compactConditionText(condition: QueryCondition, index: QueryDataIndex): string {
  switch (condition.type) {
    case 'contest-award': {
      const contest = getContestDisplayName(index, condition.contestId);
      return `${contest} · ${condition.awards.join(' / ') || '奖项未选'}`;
    }
    case 'contest-score': {
      const contest = getContestDisplayName(index, condition.contestId);
      return `${contest} · ${formatRange(condition.min, condition.max, ' 分')}`;
    }
    case 'contest-rank': {
      const contest = getContestDisplayName(index, condition.contestId);
      return `${contest} · 前 ${formatInteger(condition.maxRank)} 名`;
    }
    case 'province':
      return condition.values.length ? condition.values.join(' / ') : '省份未选';
    case 'school': {
      const school = condition.schoolName
        || (condition.schoolId >= 0 ? index.sortedSchools.find(item => item.id === condition.schoolId)?.name : '');
      return `学校 · ${school || '未选'}`;
    }
    case 'enroll-middle':
      return `入学 ${formatRange(condition.min, condition.max)}`;
    case 'gender':
      return GENDER_LABELS[condition.value] ?? '性别';
    case 'ccf-level':
      return `CCF ${formatRange(condition.min, condition.max, ' 级')}`;
    case 'oierdb-score':
      return `OIerDb ${formatRange(condition.min, condition.max, ' 分')}`;
    case 'ccf-score':
      return `CCF ${formatRange(condition.min, condition.max, ' 分')}`;
    case 'name':
      return `姓名含“${condition.value.trim()}”`;
  }
}

export function friendlyValidationMessage(message: string, conditionType?: ConditionType): string {
  if (!conditionType) {
    if (message.includes('至少需要提供一个查询条件')) return '至少添加一条条件后才能查询。';
    if (message.includes('atLeast 模式下')) return '「至少满足」的项数不能超过当前条件总数。';
    return message;
  }

  if (conditionType === 'contest-award') {
    if (message.includes('awards')) return '请至少保留一个奖项。';
    if (message.includes('contestId')) return '请选择一场有效的比赛。';
  }
  if (conditionType === 'contest-score') {
    if (message.includes('至少需要提供 min 或 max')) return '请至少填写最低分或最高分。';
    if (message.includes('不能大于 max')) return '最低分不能高于最高分。';
    if (message.includes('非负有限数值')) return '分数需为不小于 0 的数字。';
    if (message.includes('contestId')) return '请选择一场有效的比赛。';
  }
  if (conditionType === 'contest-rank' && message.includes('maxRank')) {
    return '名次需为不小于 1 的整数。';
  }
  if (conditionType === 'province' && message.includes('values')) {
    return '请至少选择一个省份。';
  }
  if (conditionType === 'school' && message.includes('schoolId')) {
    return '请选择一所学校。';
  }
  if (conditionType === 'enroll-middle') {
    if (message.includes('至少需要提供 min 或 max')) return '请至少选择最早或最晚入学年份。';
    if (message.includes('不能大于 max')) return '最早入学年份不能晚于最晚入学年份。';
    if (message.includes('整数') || message.includes('有限数值')) return '入学年份需为有效年份。';
  }
  if (conditionType === 'ccf-level') {
    if (message.includes('至少需要提供 min 或 max')) return '请至少选择最低等级或最高等级。';
    if (message.includes('不能大于 max')) return '最低等级不能高于最高等级。';
    if (message.includes('整数') || message.includes('有限数值')) return 'CCF 等级需为 0 到 10 之间的整数。';
  }
  if (conditionType === 'oierdb-score' || conditionType === 'ccf-score') {
    if (message.includes('至少需要提供 min 或 max')) return '请至少填写最低分或最高分。';
    if (message.includes('不能大于 max')) return '最低分不能高于最高分。';
    if (message.includes('非负有限数值')) return '分数需为不小于 0 的数字。';
  }
  if (conditionType === 'name' && message.includes('value')) {
    return '请输入要匹配的姓名。';
  }
  if (conditionType === 'gender') {
    return '请选择一个有效的性别选项。';
  }
  return '请检查这条条件的填写。';
}

let conditionSerial = 0;

export function createConditionId(): string {
  conditionSerial += 1;
  return `c${Date.now().toString(36)}${conditionSerial.toString(36)}`;
}

function latestContestOfType(index: QueryDataIndex, type: string): Contest {
  return index.sortedContests.find(contest => contest.type === type) ?? index.sortedContests[0];
}

export function createCondition(type: ConditionType, index: QueryDataIndex, id = createConditionId()): QueryCondition {
  switch (type) {
    case 'contest-award': {
      const contest = latestContestOfType(index, 'CSP提高') ?? index.sortedContests[0];
      const awards = getContestAwards(index, contest.id);
      const preferred = awards.includes('一等奖') ? '一等奖' : awards[0] ?? '';
      return { id, type, contestId: contest.id, awards: preferred ? [preferred] : [] };
    }
    case 'contest-score': {
      const contest = latestContestOfType(index, 'NOIP') ?? index.sortedContests[0];
      return {
        id,
        type,
        contestId: contest.id,
        min: Math.round((contest.full_score ?? 0) * 0.75),
      };
    }
    case 'contest-rank': {
      const contest = latestContestOfType(index, 'CSP提高') ?? index.sortedContests[0];
      return { id, type, contestId: contest.id, maxRank: 100 };
    }
    case 'province':
      return { id, type, values: ['浙江'] };
    case 'school':
      return { id, type, schoolId: -1, schoolName: '' };
    case 'enroll-middle': {
      const currentYear = new Date().getFullYear();
      const pastYears = index.enrollYears.filter(year => year <= currentYear - 1);
      const max = pastYears.length ? pastYears[pastYears.length - 1] : index.enrollYears[index.enrollYears.length - 1];
      return { id, type, min: max - 2, max };
    }
    case 'gender':
      return { id, type, value: 1 };
    case 'ccf-level':
      return { id, type, min: 8, max: 10 };
    case 'oierdb-score':
      return { id, type, min: 5000 };
    case 'ccf-score':
      return { id, type, min: 500 };
    case 'name':
      return { id, type, value: '' };
  }
}

export function cloneCondition(condition: QueryCondition, id = createConditionId()): QueryCondition {
  switch (condition.type) {
    case 'contest-award':
      return { ...condition, id, awards: [...condition.awards] };
    case 'province':
      return { ...condition, id, values: [...condition.values] };
    default:
      return { ...condition, id };
  }
}

export function updateAwardContest(
  condition: Extract<QueryCondition, { type: 'contest-award' }>,
  contestId: number,
  index: QueryDataIndex
): QueryCondition {
  const available = getContestAwards(index, contestId);
  const kept = condition.awards.filter(award => available.includes(award));
  if (kept.length) return { ...condition, contestId, awards: kept };
  const preferred = available.includes('一等奖') ? '一等奖' : available[0];
  return { ...condition, contestId, awards: preferred ? [preferred] : [] };
}

export function getLatestSchool(oier: OIer): School | null {
  let latest: OIerRecord | null = null;
  for (const record of oier.records) {
    if (
      !latest
      || record.contest.year > latest.contest.year
      || (record.contest.year === latest.contest.year && record.contest.id > latest.contest.id)
    ) {
      latest = record;
    }
  }
  return latest?.school ?? null;
}

export interface DatasetStats {
  oierCount: number;
  contestCount: number;
  schoolCount: number;
  recordCount: number;
  provinceCount: number;
}

export function getDatasetStats(dataset: OIerDbData): DatasetStats {
  let recordCount = 0;
  const provinces = new Set<string>();
  for (const oier of dataset.oiers) {
    recordCount += oier.records.length;
    for (const province of oier.provinces) provinces.add(province);
  }
  return {
    oierCount: dataset.oiers.length,
    contestCount: dataset.contests.length,
    schoolCount: dataset.schools.filter(school => school.name).length,
    recordCount,
    provinceCount: provinces.size,
  };
}
