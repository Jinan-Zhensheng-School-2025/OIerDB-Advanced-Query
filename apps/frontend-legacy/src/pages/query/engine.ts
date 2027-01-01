import type { OIerDbData, OIer, Record as OIerRecord } from '../../libs/OIerDb';

export type QueryMode = 'all' | 'any' | 'atLeast';
export type QuerySortField = 'oierdb-score' | 'ccf-score' | 'enroll-middle' | 'name' | 'matches';
export type QuerySortDirection = 'asc' | 'desc';
export interface QuerySort {
  field: QuerySortField;
  direction: QuerySortDirection;
}
export type QueryCondition
  = | { id: string; type: 'contest-award'; contestId: number; awards: string[] }
    | { id: string; type: 'contest-score'; contestId: number; min?: number; max?: number }
    | { id: string; type: 'contest-rank'; contestId: number; maxRank: number }
    | { id: string; type: 'province'; values: string[] }
    | { id: string; type: 'school'; schoolId: number; schoolName?: string }
    | { id: string; type: 'enroll-middle'; min?: number; max?: number }
    | { id: string; type: 'gender'; value: -1 | 0 | 1 }
    | { id: string; type: 'ccf-level'; min?: number; max?: number }
    | { id: string; type: 'oierdb-score'; min?: number; max?: number }
    | { id: string; type: 'ccf-score'; min?: number; max?: number }
    | { id: string; type: 'name'; value: string };
export interface QuerySpec {
  version: 1;
  mode: QueryMode;
  atLeast: number; // 仅 mode==='atLeast' 时生效
  conditions: QueryCondition[];
  sort: QuerySort;
}
export interface QueryEvidence {
  conditionId: string;
  contestId: number;
  contestName: string;
  contestYear: number;
  contestType: string;
  fullScore: number;
  award: string;
  rank: number;
  score?: number;
  schoolId: number;
  schoolName: string;
  schoolProvince: string;
  schoolCity: string;
  province: string;
}
export interface QueryResultRow {
  oier: OIer;
  matchedConditionIds: string[]; // 按 spec.conditions 顺序
  matchedCount: number;
  evidence: QueryEvidence[]; // 所有命中的比赛类条件证据，按条件顺序、再按 record 顺序
}
export interface ConditionStat {
  conditionId: string;
  matchedCount: number;
}
export interface QueryResult {
  rows: QueryResultRow[];
  matchedCount: number;
  evaluatedCount: number;
  elapsedMs: number;
  conditionStats: ConditionStat[]; // 每个条件单独命中的人数（独立于根模式），按 conditions 顺序
}
export interface QueryValidationError {
  conditionId: string | null;
  message: string;
}

type UnknownObject = Record<string, unknown>;

const QUERY_MODES: readonly QueryMode[] = ['all', 'any', 'atLeast'];
const QUERY_SORT_FIELDS: readonly QuerySortField[] = [
  'oierdb-score',
  'ccf-score',
  'enroll-middle',
  'name',
  'matches',
];
const QUERY_SORT_DIRECTIONS: readonly QuerySortDirection[] = ['asc', 'desc'];
const CONDITION_TYPES = [
  'contest-award',
  'contest-score',
  'contest-rank',
  'province',
  'school',
  'enroll-middle',
  'gender',
  'ccf-level',
  'oierdb-score',
  'ccf-score',
  'name',
] as const;

type ConditionType = (typeof CONDITION_TYPES)[number];

const ENROLL_MIDDLE_MIN_YEAR = 1900;
const ENROLL_MIDDLE_MAX_YEAR = 2100;
const CCF_LEVEL_MIN = 0;
const CCF_LEVEL_MAX = 10;

const isUnknownObject = (value: unknown): value is UnknownObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value);

const isOneOf = <T extends string>(value: unknown, choices: readonly T[]): value is T =>
  typeof value === 'string' && choices.includes(value as T);

const describeChoices = (choices: readonly string[]): string => choices.join('、');

interface RangeRules {
  integer?: boolean;
  minValue?: number;
  maxValue?: number;
  rangeText: string;
}

const validateRange = (
  errors: QueryValidationError[],
  conditionId: string | null,
  condition: UnknownObject,
  label: string,
  rules: RangeRules
): void => {
  const hasMin = condition.min !== undefined;
  const hasMax = condition.max !== undefined;

  if (!hasMin && !hasMax) {
    errors.push({ conditionId, message: `${label} 至少需要提供 min 或 max 之一` });
    return;
  }

  let min: number | null = null;
  let max: number | null = null;
  const sides: Array<{ key: 'min' | 'max'; provided: boolean }> = [
    { key: 'min', provided: hasMin },
    { key: 'max', provided: hasMax },
  ];

  for (const side of sides) {
    if (!side.provided) continue;

    const value = condition[side.key];
    if (!isFiniteNumber(value)) {
      errors.push({ conditionId, message: `${label} 的 ${side.key} 必须为有限数值` });
      continue;
    }
    if (rules.integer && !Number.isInteger(value)) {
      errors.push({ conditionId, message: `${label} 的 ${side.key} 必须为整数` });
      continue;
    }

    const belowMin = rules.minValue !== undefined && value < rules.minValue;
    const aboveMax = rules.maxValue !== undefined && value > rules.maxValue;
    if (belowMin || aboveMax) {
      errors.push({ conditionId, message: `${label} 的 ${side.key} 必须为${rules.rangeText}` });
      continue;
    }

    if (side.key === 'min') min = value;
    else max = value;
  }

  if (min !== null && max !== null && min > max) {
    errors.push({ conditionId, message: `${label} 的 min 不能大于 max` });
  }
};

const validateContestId = (
  errors: QueryValidationError[],
  conditionId: string | null,
  condition: UnknownObject
): void => {
  const contestId = condition.contestId;
  if (!isInteger(contestId) || contestId < 0) {
    errors.push({ conditionId, message: 'contestId 必须为不小于 0 的整数' });
  }
};

const validateNonEmptyStringArray = (
  errors: QueryValidationError[],
  conditionId: string | null,
  value: unknown,
  label: string,
  itemLabel: string
): void => {
  if (!Array.isArray(value) || value.length === 0) {
    errors.push({ conditionId, message: `${label} 必须为非空字符串数组` });
    return;
  }

  const items: unknown[] = value;
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    if (typeof item !== 'string' || item.trim() === '') {
      errors.push({ conditionId, message: `${label} 第 ${index + 1} 项${itemLabel}必须为非空字符串` });
    }
  }
};

const validateCondition = (
  errors: QueryValidationError[],
  item: unknown,
  index: number,
  seenIds: Set<string>
): void => {
  if (!isUnknownObject(item)) {
    errors.push({ conditionId: null, message: `第 ${index + 1} 个查询条件必须为对象` });
    return;
  }

  const rawId = item.id;
  let conditionId: string | null = null;
  if (typeof rawId !== 'string' || rawId.trim() === '') {
    errors.push({ conditionId: null, message: `第 ${index + 1} 个查询条件缺少非空的字符串 id` });
  } else {
    conditionId = rawId;
    if (seenIds.has(rawId)) {
      errors.push({ conditionId: rawId, message: `查询条件 id「${rawId}」重复` });
    } else {
      seenIds.add(rawId);
    }
  }

  const rawType = item.type;
  if (!isOneOf(rawType, CONDITION_TYPES)) {
    errors.push({
      conditionId,
      message: `条件 type 不合法，必须为 ${describeChoices(CONDITION_TYPES)} 之一`,
    });
    return;
  }

  const type: ConditionType = rawType;
  switch (type) {
    case 'contest-award': {
      validateContestId(errors, conditionId, item);
      validateNonEmptyStringArray(errors, conditionId, item.awards, 'awards', '奖项');
      break;
    }
    case 'contest-score': {
      validateContestId(errors, conditionId, item);
      validateRange(errors, conditionId, item, 'contest-score', {
        minValue: 0,
        rangeText: '非负有限数值',
      });
      break;
    }
    case 'contest-rank': {
      validateContestId(errors, conditionId, item);
      if (!isInteger(item.maxRank) || item.maxRank < 1) {
        errors.push({ conditionId, message: 'maxRank 必须为不小于 1 的整数' });
      }
      break;
    }
    case 'province': {
      validateNonEmptyStringArray(errors, conditionId, item.values, 'province 的 values', '省份');
      break;
    }
    case 'school': {
      if (!isInteger(item.schoolId) || item.schoolId < 0) {
        errors.push({ conditionId, message: 'schoolId 必须为不小于 0 的整数' });
      }
      if (item.schoolName !== undefined && typeof item.schoolName !== 'string') {
        errors.push({ conditionId, message: 'schoolName 若提供必须为字符串' });
      }
      break;
    }
    case 'enroll-middle': {
      validateRange(errors, conditionId, item, 'enroll-middle', {
        integer: true,
        minValue: ENROLL_MIDDLE_MIN_YEAR,
        maxValue: ENROLL_MIDDLE_MAX_YEAR,
        rangeText: `${ENROLL_MIDDLE_MIN_YEAR} 到 ${ENROLL_MIDDLE_MAX_YEAR} 之间的整数`,
      });
      break;
    }
    case 'gender': {
      if (item.value !== -1 && item.value !== 0 && item.value !== 1) {
        errors.push({ conditionId, message: 'gender 的 value 必须为 -1、0 或 1' });
      }
      break;
    }
    case 'ccf-level': {
      validateRange(errors, conditionId, item, 'ccf-level', {
        integer: true,
        minValue: CCF_LEVEL_MIN,
        maxValue: CCF_LEVEL_MAX,
        rangeText: `${CCF_LEVEL_MIN} 到 ${CCF_LEVEL_MAX} 之间的整数`,
      });
      break;
    }
    case 'oierdb-score': {
      validateRange(errors, conditionId, item, 'oierdb-score', {
        minValue: 0,
        rangeText: '非负有限数值',
      });
      break;
    }
    case 'ccf-score': {
      validateRange(errors, conditionId, item, 'ccf-score', {
        minValue: 0,
        rangeText: '非负有限数值',
      });
      break;
    }
    case 'name': {
      if (typeof item.value !== 'string' || item.value.trim() === '') {
        errors.push({ conditionId, message: 'name 的 value 必须为非空字符串' });
      }
      break;
    }
  }
};

export const validateQuery = (spec: unknown): QueryValidationError[] => {
  const errors: QueryValidationError[] = [];

  if (!isUnknownObject(spec)) {
    errors.push({ conditionId: null, message: '查询定义必须为一个对象' });
    return errors;
  }

  if (spec.version !== 1) {
    errors.push({ conditionId: null, message: 'version 必须为 1' });
  }

  const mode = spec.mode;
  if (!isOneOf(mode, QUERY_MODES)) {
    errors.push({ conditionId: null, message: 'mode 必须为 all、any 或 atLeast 之一' });
  }

  const sort = spec.sort;
  if (!isUnknownObject(sort)) {
    errors.push({ conditionId: null, message: 'sort 必须为一个包含 field 与 direction 的对象' });
  } else {
    if (!isOneOf(sort.field, QUERY_SORT_FIELDS)) {
      errors.push({
        conditionId: null,
        message: `sort.field 必须为 ${describeChoices(QUERY_SORT_FIELDS)} 之一`,
      });
    }
    if (!isOneOf(sort.direction, QUERY_SORT_DIRECTIONS)) {
      errors.push({ conditionId: null, message: 'sort.direction 必须为 asc 或 desc' });
    }
  }

  const conditionList: unknown[] | null = Array.isArray(spec.conditions) ? spec.conditions : null;
  if (conditionList === null) {
    errors.push({ conditionId: null, message: 'conditions 必须为数组' });
  } else if (conditionList.length === 0) {
    errors.push({ conditionId: null, message: '至少需要提供一个查询条件' });
  }

  if (mode === 'atLeast') {
    const atLeast = spec.atLeast;
    if (
      !isInteger(atLeast)
      || atLeast < 1
      || (conditionList !== null && atLeast > conditionList.length)
    ) {
      errors.push({
        conditionId: null,
        message: 'atLeast 模式下 atLeast 必须为不小于 1 且不超过查询条件数量的整数',
      });
    }
  }

  if (conditionList !== null) {
    const seenIds = new Set<string>();
    for (let index = 0; index < conditionList.length; index++) {
      validateCondition(errors, conditionList[index], index, seenIds);
    }
  }

  return errors;
};

const encodeBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  const chunkSize = 0x2000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const decodeBase64Url = (encoded: string): Uint8Array => {
  const paddingLength = (4 - (encoded.length % 4)) % 4;
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(paddingLength);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
};

export const serializeQuery = (spec: QuerySpec): string => {
  const errors = validateQuery(spec);
  if (errors.length > 0) {
    throw new Error(`查询定义不合法：${errors.map(error => error.message).join('；')}`);
  }

  const json = JSON.stringify(spec);
  if (typeof json !== 'string') {
    throw new Error('查询定义无法序列化');
  }
  return encodeBase64Url(new TextEncoder().encode(json));
};

export const deserializeQuery = (encoded: string): QuerySpec | null => {
  try {
    if (typeof encoded !== 'string' || encoded.length === 0) return null;
    if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
    if (encoded.length % 4 === 1) return null;

    const bytes = decodeBase64Url(encoded);
    if (encodeBase64Url(bytes) !== encoded) return null;

    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const parsed: unknown = JSON.parse(json);
    if (validateQuery(parsed).length > 0) return null;
    return parsed as QuerySpec;
  } catch {
    return null;
  }
};

type OierPredicate = (oier: OIer) => boolean;
type RecordMatcher = (record: OIerRecord) => boolean;

interface CompiledCondition {
  id: string;
  test: OierPredicate;
  // 只有比赛类条件（award/score/rank）才会产生 evidence；画像条件为 null。
  evidenceMatcher: RecordMatcher | null;
}

const hasMatchingRecord = (oier: OIer, matcher: RecordMatcher): boolean => {
  const records = oier.records;
  if (!Array.isArray(records)) return false;
  for (let index = 0; index < records.length; index++) {
    if (matcher(records[index])) return true;
  }
  return false;
};

const lowerBound = (value: number | undefined): number =>
  value === undefined ? Number.NEGATIVE_INFINITY : value;

const upperBound = (value: number | undefined): number =>
  value === undefined ? Number.POSITIVE_INFINITY : value;

const compileCondition = (condition: QueryCondition): CompiledCondition => {
  switch (condition.type) {
    case 'contest-award': {
      const contestId = condition.contestId;
      const awards = new Set<string>(Array.isArray(condition.awards) ? condition.awards : []);
      const recordMatcher: RecordMatcher = record =>
        record.contest.id === contestId && awards.has(record.level);
      return { id: condition.id, test: oier => hasMatchingRecord(oier, recordMatcher), evidenceMatcher: recordMatcher };
    }
    case 'contest-score': {
      const contestId = condition.contestId;
      const min = lowerBound(condition.min);
      const max = upperBound(condition.max);
      const recordMatcher: RecordMatcher = (record) => {
        const score = record.score;
        return record.contest.id === contestId
          && typeof score === 'number'
          && score >= min
          && score <= max;
      };
      return { id: condition.id, test: oier => hasMatchingRecord(oier, recordMatcher), evidenceMatcher: recordMatcher };
    }
    case 'contest-rank': {
      const contestId = condition.contestId;
      const maxRank = condition.maxRank;
      const recordMatcher: RecordMatcher = record =>
        record.contest.id === contestId && record.rank <= maxRank;
      return { id: condition.id, test: oier => hasMatchingRecord(oier, recordMatcher), evidenceMatcher: recordMatcher };
    }
    case 'province': {
      const values = new Set<string>(Array.isArray(condition.values) ? condition.values : []);
      const test: OierPredicate = (oier) => {
        const provinces = oier.provinces;
        if (!Array.isArray(provinces)) return false;
        for (let index = 0; index < provinces.length; index++) {
          if (values.has(provinces[index])) return true;
        }
        return false;
      };
      return { id: condition.id, test, evidenceMatcher: null };
    }
    case 'school': {
      const schoolId = condition.schoolId;
      const recordMatcher: RecordMatcher = record => record.school?.id === schoolId;
      // 学校属于选手画像条件：用 record 判定，但不产生 evidence。
      return { id: condition.id, test: oier => hasMatchingRecord(oier, recordMatcher), evidenceMatcher: null };
    }
    case 'enroll-middle': {
      const min = lowerBound(condition.min);
      const max = upperBound(condition.max);
      const test: OierPredicate = oier => oier.enroll_middle >= min && oier.enroll_middle <= max;
      return { id: condition.id, test, evidenceMatcher: null };
    }
    case 'gender': {
      const value = condition.value;
      const test: OierPredicate = oier => oier.gender === value;
      return { id: condition.id, test, evidenceMatcher: null };
    }
    case 'ccf-level': {
      const min = lowerBound(condition.min);
      const max = upperBound(condition.max);
      const test: OierPredicate = oier => oier.ccf_level >= min && oier.ccf_level <= max;
      return { id: condition.id, test, evidenceMatcher: null };
    }
    case 'oierdb-score': {
      const min = lowerBound(condition.min);
      const max = upperBound(condition.max);
      const test: OierPredicate = oier => oier.oierdb_score >= min && oier.oierdb_score <= max;
      return { id: condition.id, test, evidenceMatcher: null };
    }
    case 'ccf-score': {
      const min = lowerBound(condition.min);
      const max = upperBound(condition.max);
      const test: OierPredicate = oier => oier.ccf_score >= min && oier.ccf_score <= max;
      return { id: condition.id, test, evidenceMatcher: null };
    }
    case 'name': {
      const needle = condition.value.trim().toLowerCase();
      const test: OierPredicate = (oier) => {
        if (needle === '') return false;
        if (typeof oier.name === 'string' && oier.name.toLowerCase().includes(needle)) return true;
        return typeof oier.lowered_name === 'string'
          && oier.lowered_name.toLowerCase().includes(needle);
      };
      return { id: condition.id, test, evidenceMatcher: null };
    }
    default:
      return { id: '', test: () => false, evidenceMatcher: null };
  }
};

const toEvidence = (conditionId: string, record: OIerRecord): QueryEvidence => {
  const evidence: QueryEvidence = {
    conditionId,
    contestId: record.contest.id,
    contestName: record.contest.name,
    contestYear: record.contest.year,
    contestType: record.contest.type,
    fullScore: record.contest.full_score,
    award: record.level,
    rank: record.rank,
    schoolId: record.school.id,
    schoolName: record.school.name,
    schoolProvince: record.school.province,
    schoolCity: record.school.city,
    province: record.province,
  };
  if (typeof record.score === 'number') evidence.score = record.score;
  return evidence;
};

interface CandidateRow {
  oier: OIer;
  hits: number[];
}

const now = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

const compareNumbers = (left: number, right: number): number => {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
};

const nameCollator = typeof Intl !== 'undefined' && typeof Intl.Collator === 'function'
  ? new Intl.Collator('zh-Hans-CN')
  : null;

// 与 String.prototype.localeCompare(other, 'zh-Hans-CN') 使用同一套中文排序规则，
// 但复用一个 Collator 实例，避免在大量比较时反复构造排序器。
const compareNames = (left: string, right: string): number => {
  if (nameCollator) return nameCollator.compare(left, right);
  return left.localeCompare(right, 'zh-Hans-CN');
};

const compareCandidates = (
  left: CandidateRow,
  right: CandidateRow,
  field: QuerySortField,
  direction: QuerySortDirection
): number => {
  let primary = 0;
  if (field === 'matches') {
    primary = compareNumbers(left.hits.length, right.hits.length);
  } else if (field === 'name') {
    primary = compareNames(left.oier.name ?? '', right.oier.name ?? '');
  } else if (field === 'oierdb-score') {
    primary = compareNumbers(left.oier.oierdb_score, right.oier.oierdb_score);
  } else if (field === 'ccf-score') {
    primary = compareNumbers(left.oier.ccf_score, right.oier.ccf_score);
  } else {
    primary = compareNumbers(left.oier.enroll_middle, right.oier.enroll_middle);
  }

  if (primary !== 0) return direction === 'asc' ? primary : -primary;

  // 主键相等：OIerDb 分数降序，再 uid 升序；方向只作用于主键。
  const scoreOrder = compareNumbers(right.oier.oierdb_score, left.oier.oierdb_score);
  if (scoreOrder !== 0) return scoreOrder;
  return compareNumbers(left.oier.uid, right.oier.uid);
};

export const evaluateQuery = (dataset: OIerDbData, spec: QuerySpec): QueryResult => {
  const startedAt = now();
  const oiers: OIer[] = Array.isArray(dataset?.oiers) ? dataset.oiers : [];
  const conditionList: QueryCondition[] = Array.isArray(spec?.conditions) ? spec.conditions : [];
  const conditionCount = conditionList.length;

  if (conditionCount === 0) {
    return {
      rows: [],
      matchedCount: 0,
      evaluatedCount: oiers.length,
      elapsedMs: Math.max(0, now() - startedAt),
      conditionStats: [],
    };
  }

  const compiled = conditionList.map(compileCondition);
  const statCounts = new Array<number>(conditionCount).fill(0);
  const candidates: CandidateRow[] = [];
  const hitIndices: number[] = [];
  const mode = spec.mode;
  const requiredAtLeast = isFiniteNumber(spec.atLeast) ? Math.max(1, Math.ceil(spec.atLeast)) : 1;

  for (let oierIndex = 0; oierIndex < oiers.length; oierIndex++) {
    const oier = oiers[oierIndex];
    hitIndices.length = 0;

    for (let conditionIndex = 0; conditionIndex < conditionCount; conditionIndex++) {
      if (compiled[conditionIndex].test(oier)) {
        hitIndices.push(conditionIndex);
        statCounts[conditionIndex] += 1;
      }
    }

    const matchedCount = hitIndices.length;
    let matchesRoot: boolean;
    if (mode === 'any') {
      matchesRoot = matchedCount >= 1;
    } else if (mode === 'atLeast') {
      matchesRoot = matchedCount >= requiredAtLeast;
    } else {
      matchesRoot = matchedCount === conditionCount;
    }

    if (matchesRoot) {
      candidates.push({ oier, hits: hitIndices.slice() });
    }
  }

  const rawSort = spec.sort;
  const sortField: QuerySortField = isOneOf(rawSort?.field, QUERY_SORT_FIELDS)
    ? rawSort.field
    : 'oierdb-score';
  const sortDirection: QuerySortDirection = isOneOf(rawSort?.direction, QUERY_SORT_DIRECTIONS)
    ? rawSort.direction
    : 'desc';

  candidates.sort((left, right) => compareCandidates(left, right, sortField, sortDirection));

  const rows: QueryResultRow[] = new Array<QueryResultRow>(candidates.length);
  for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex++) {
    const candidate = candidates[candidateIndex];
    const matchedConditionIds: string[] = [];
    const evidence: QueryEvidence[] = [];

    for (let hitIndex = 0; hitIndex < candidate.hits.length; hitIndex++) {
      const condition = compiled[candidate.hits[hitIndex]];
      matchedConditionIds.push(condition.id);

      const evidenceMatcher = condition.evidenceMatcher;
      if (!evidenceMatcher) continue;

      const records = candidate.oier.records;
      if (!Array.isArray(records)) continue;
      for (let recordIndex = 0; recordIndex < records.length; recordIndex++) {
        const record = records[recordIndex];
        if (evidenceMatcher(record)) evidence.push(toEvidence(condition.id, record));
      }
    }

    rows[candidateIndex] = {
      oier: candidate.oier,
      matchedConditionIds,
      matchedCount: candidate.hits.length,
      evidence,
    };
  }

  const conditionStats: ConditionStat[] = compiled.map((condition, index) => ({
    conditionId: condition.id,
    matchedCount: statCounts[index],
  }));

  return {
    rows,
    matchedCount: rows.length,
    evaluatedCount: oiers.length,
    elapsedMs: Math.max(0, now() - startedAt),
    conditionStats,
  };
};
