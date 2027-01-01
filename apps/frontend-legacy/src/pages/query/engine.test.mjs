import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { deserializeQuery, evaluateQuery, serializeQuery, validateQuery } from './engine.ts';

const csp = { id: 1, name: '2025 CSP-S', year: 2025, type: 'CSP-S', full_score: 400 };
const noip = { id: 2, name: '2025 NOIP', year: 2025, type: 'NOIP', full_score: 400 };
const provincial = { id: 3, name: '2026 省选', year: 2026, type: '省选', full_score: 600 };

const s1 = { id: 10, name: '甲中学', province: '浙江', city: '杭州' };
const s2 = { id: 20, name: '乙中学', province: '广东', city: '广州' };
const s3 = { id: 30, name: '丙中学', province: '四川', city: '成都' };

const makeRecord = (contest, level, rank, school, province, score) => {
  const record = { contest, school, level, rank, province };
  if (score !== undefined) record.score = score;
  return record;
};

const makeOier = ({
  uid,
  name,
  gender,
  enrollMiddle,
  ccfLevel,
  ccfScore,
  oierdbScore,
  provinces,
  records,
  loweredName,
}) => ({
  uid,
  name,
  lowered_name: loweredName ?? name.toLowerCase(),
  initials: '',
  ccf_level: ccfLevel,
  ccf_score: ccfScore,
  enroll_middle: enrollMiddle,
  oierdb_score: oierdbScore,
  provinces,
  rank: 0,
  gender,
  records,
});

const o1 = makeOier({
  uid: 101,
  name: 'Alice Chen',
  gender: 1,
  enrollMiddle: 2021,
  ccfLevel: 7,
  ccfScore: 300,
  oierdbScore: 900.5,
  provinces: ['浙江'],
  records: [
    makeRecord(csp, '金牌', 1, s1, '浙江', 400),
    makeRecord(noip, '一等奖', 10, s1, '浙江', 320),
  ],
});

const o2 = makeOier({
  uid: 102,
  name: 'Bob Li',
  gender: 1,
  enrollMiddle: 2020,
  ccfLevel: 5,
  ccfScore: 200,
  oierdbScore: 800,
  provinces: ['广东'],
  records: [
    makeRecord(csp, '银牌', 5, s2, '广东', 360),
    makeRecord(noip, '一等奖', 20, s2, '广东'),
  ],
});

const o3 = makeOier({
  uid: 103,
  name: '张三',
  gender: 0,
  enrollMiddle: 2022,
  ccfLevel: 10,
  ccfScore: 400,
  oierdbScore: 900.5,
  provinces: ['浙江', '四川'],
  records: [
    makeRecord(csp, '金牌', 2, s1, '浙江', 380),
    makeRecord(provincial, '一等奖', 1, s3, '四川', 500),
    makeRecord(provincial, '二等奖', 3, s3, '四川', 550),
  ],
});

const o4 = makeOier({
  uid: 104,
  name: '王 小明',
  gender: 1,
  enrollMiddle: 2021,
  ccfLevel: 6,
  ccfScore: 200,
  oierdbScore: 800,
  provinces: ['广东'],
  records: [
    makeRecord(csp, '铜牌', 30, s2, '广东', 200),
    makeRecord(noip, '二等奖', 40, s2, '广东'),
  ],
});

const o5 = makeOier({
  uid: 105,
  name: '赵敏',
  gender: -1,
  enrollMiddle: 2019,
  ccfLevel: 0,
  ccfScore: 0,
  oierdbScore: 0,
  provinces: ['四川'],
  records: [
    makeRecord(noip, '三等奖', 100, s3, '四川', 0),
    makeRecord(provincial, '二等奖', 50, s3, '四川', 100),
    makeRecord(csp, '银牌', 3, s3, '四川', 350),
  ],
});

const o6 = makeOier({
  uid: 106,
  name: 'ALICE ZHANG',
  gender: -1,
  enrollMiddle: 2022,
  ccfLevel: 8,
  ccfScore: 300,
  oierdbScore: 700,
  provinces: ['浙江'],
  records: [
    makeRecord(provincial, '一等奖', 2, s1, '浙江', 600),
    makeRecord(csp, '铜牌', 60, s1, '浙江', 150),
  ],
});

const o7 = makeOier({
  uid: 107,
  name: '陈一',
  gender: 1,
  enrollMiddle: 2023,
  ccfLevel: 9,
  ccfScore: 500,
  oierdbScore: 600,
  provinces: ['广东', '浙江'],
  records: [
    makeRecord(noip, '一等奖', 1, s2, '广东', 400),
    makeRecord(noip, '二等奖', 15, s1, '浙江', 320),
  ],
});

const o8 = makeOier({
  uid: 108,
  name: '李四',
  gender: 0,
  enrollMiddle: 2024,
  ccfLevel: 4,
  ccfScore: 0,
  oierdbScore: 500,
  provinces: [],
  records: [],
});

const oiers = [o1, o2, o3, o4, o5, o6, o7, o8];

const dataset = {
  oiers,
  schools: [s1, s2, s3],
  contests: [csp, noip, provincial],
  enroll_middle_years: [2019, 2020, 2021, 2022, 2023, 2024],
};

const makeSpec = (conditions, overrides = {}) => ({
  version: 1,
  mode: 'all',
  atLeast: 1,
  conditions,
  sort: { field: 'oierdb-score', direction: 'desc' },
  ...overrides,
});

const run = (conditions, overrides) => evaluateQuery(dataset, makeSpec(conditions, overrides));

const uids = result => result.rows.map(row => row.oier.uid);

const rowOf = (result, uid) => result.rows.find(row => row.oier.uid === uid);

const errorsFor = (errors, conditionId) => errors.filter(error => error.conditionId === conditionId);

const allLevels = [{ id: 'all-levels', type: 'ccf-level', min: 0, max: 10 }];

test('contest-award：按比赛精确匹配奖项，awards 取并集', () => {
  const gold = run([{ id: 'award-gold', type: 'contest-award', contestId: csp.id, awards: ['金牌'] }]);
  assert.deepEqual(uids(gold), [101, 103]);
  assert.equal(gold.matchedCount, 2);
  assert.deepEqual(gold.conditionStats, [{ conditionId: 'award-gold', matchedCount: 2 }]);

  const medal = run([{ id: 'award-medal', type: 'contest-award', contestId: csp.id, awards: ['金牌', '银牌'] }]);
  assert.deepEqual(uids(medal), [101, 103, 102, 105]);
  assert.equal(medal.matchedCount, 4);

  const silver = run([{ id: 'award-silver', type: 'contest-award', contestId: csp.id, awards: ['银牌'] }]);
  assert.deepEqual(uids(silver), [102, 105]);
});

test('contest-award：奖项名必须完整匹配，不会命中其他比赛或其他奖项', () => {
  const otherAward = run([{ id: 'x', type: 'contest-award', contestId: csp.id, awards: ['一等奖'] }]);
  assert.deepEqual(uids(otherAward), []);

  const trailingSpace = run([{ id: 'x', type: 'contest-award', contestId: csp.id, awards: ['金牌 '] }]);
  assert.deepEqual(uids(trailingSpace), []);

  const otherContest = run([{ id: 'x', type: 'contest-award', contestId: noip.id, awards: ['金牌'] }]);
  assert.deepEqual(uids(otherContest), []);
});

test('contest-score：闭区间包含两端，缺分记录不算', () => {
  const range = run([{ id: 'score-range', type: 'contest-score', contestId: csp.id, min: 360, max: 380 }]);
  assert.deepEqual(uids(range), [103, 102]);
  assert.equal(rowOf(range, 102).evidence[0].score, 360);
  assert.equal(rowOf(range, 103).evidence[0].score, 380);

  const zero = run([{ id: 'zero', type: 'contest-score', contestId: noip.id, min: 0, max: 0 }]);
  assert.deepEqual(uids(zero), [105]);
  const zeroEvidence = rowOf(zero, 105).evidence[0];
  assert.equal(zeroEvidence.score, 0);
  assert.ok('score' in zeroEvidence);

  const hasScore = run([{ id: 'has-score', type: 'contest-score', contestId: noip.id, min: 0 }]);
  assert.deepEqual(uids(hasScore), [101, 107, 105]);
  assert.equal(rowOf(hasScore, 102), undefined);
  assert.equal(rowOf(hasScore, 104), undefined);

  const maxOnly = run([{ id: 'max-only', type: 'contest-score', contestId: csp.id, max: 200 }]);
  assert.deepEqual(uids(maxOnly), [104, 106]);
  assert.equal(rowOf(maxOnly, 104).evidence[0].score, 200);

  const full = run([{ id: 'full', type: 'contest-score', contestId: provincial.id, min: 500, max: 600 }]);
  assert.deepEqual(uids(full), [103, 106]);
  assert.deepEqual(rowOf(full, 103).evidence.map(item => item.score), [500, 550]);
  assert.deepEqual(rowOf(full, 106).evidence.map(item => item.score), [600]);
});

test('contest-rank：rank 从 1 起且包含 maxRank 边界', () => {
  const first = run([{ id: 'rank', type: 'contest-rank', contestId: csp.id, maxRank: 1 }]);
  assert.deepEqual(uids(first), [101]);

  const topTwo = run([{ id: 'rank', type: 'contest-rank', contestId: csp.id, maxRank: 2 }]);
  assert.deepEqual(uids(topTwo), [101, 103]);

  const topThree = run([{ id: 'rank', type: 'contest-rank', contestId: csp.id, maxRank: 3 }]);
  assert.deepEqual(uids(topThree), [101, 103, 105]);

  const noip = run([{ id: 'rank', type: 'contest-rank', contestId: 2, maxRank: 20 }]);
  assert.deepEqual(uids(noip), [101, 102, 107]);

  const provincialFirst = run([{ id: 'rank', type: 'contest-rank', contestId: provincial.id, maxRank: 1 }]);
  assert.deepEqual(uids(provincialFirst), [103]);
  assert.deepEqual(rowOf(provincialFirst, 103).evidence.map(item => item.rank), [1]);
});

test('province：多选省份取交集命中，支持多省份选手', () => {
  const zhejiang = run([{ id: 'p', type: 'province', values: ['浙江'] }]);
  assert.deepEqual(uids(zhejiang), [101, 103, 106, 107]);

  const sichuan = run([{ id: 'p', type: 'province', values: ['四川'] }]);
  assert.deepEqual(uids(sichuan), [103, 105]);

  const both = run([{ id: 'p', type: 'province', values: ['浙江', '四川'] }]);
  assert.deepEqual(uids(both), [101, 103, 106, 107, 105]);

  const shanghai = run([{ id: 'p', type: 'province', values: ['上海'] }]);
  assert.deepEqual(uids(shanghai), []);
});

test('school：任一 record 命中学校即可，schoolName 不参与判定', () => {
  const firstSchool = run([{ id: 's', type: 'school', schoolId: s1.id }]);
  assert.deepEqual(uids(firstSchool), [101, 103, 106, 107]);

  const thirdSchool = run([{ id: 's', type: 'school', schoolId: s3.id }]);
  assert.deepEqual(uids(thirdSchool), [103, 105]);

  const missing = run([{ id: 's', type: 'school', schoolId: 999 }]);
  assert.deepEqual(uids(missing), []);

  const withName = run([{ id: 's', type: 'school', schoolId: s1.id, schoolName: '甲中学' }]);
  assert.deepEqual(uids(withName), [101, 103, 106, 107]);

  const wrongName = run([{ id: 's', type: 'school', schoolId: s1.id, schoolName: '这所学校不存在' }]);
  assert.deepEqual(uids(wrongName), [101, 103, 106, 107]);
});

test('enroll-middle：闭区间与单侧边界', () => {
  const bothSides = run([{ id: 'e', type: 'enroll-middle', min: 2021, max: 2022 }]);
  assert.deepEqual(uids(bothSides), [101, 103, 104, 106]);

  const minOnly = run([{ id: 'e', type: 'enroll-middle', min: 2024 }]);
  assert.deepEqual(uids(minOnly), [108]);

  const maxOnly = run([{ id: 'e', type: 'enroll-middle', max: 2019 }]);
  assert.deepEqual(uids(maxOnly), [105]);

  const exact = run([{ id: 'e', type: 'enroll-middle', min: 2020, max: 2020 }]);
  assert.deepEqual(uids(exact), [102]);
});

test('gender：-1、0、1 分别严格匹配', () => {
  const female = run([{ id: 'g', type: 'gender', value: -1 }]);
  assert.deepEqual(uids(female), [106, 105]);

  const unknown = run([{ id: 'g', type: 'gender', value: 0 }]);
  assert.deepEqual(uids(unknown), [103, 108]);

  const male = run([{ id: 'g', type: 'gender', value: 1 }]);
  assert.deepEqual(uids(male), [101, 102, 104, 107]);
});

test('ccf-level：闭区间、0 与 10 边界', () => {
  const high = run([{ id: 'l', type: 'ccf-level', min: 9 }]);
  assert.deepEqual(uids(high), [103, 107]);

  const zero = run([{ id: 'l', type: 'ccf-level', max: 0 }]);
  assert.deepEqual(uids(zero), [105]);

  const middle = run([{ id: 'l', type: 'ccf-level', min: 5, max: 8 }]);
  assert.deepEqual(uids(middle), [101, 102, 104, 106]);

  const all = run([{ id: 'l', type: 'ccf-level', min: 0, max: 10 }]);
  assert.deepEqual(uids(all), [101, 103, 102, 104, 106, 107, 108, 105]);
});

test('oierdb-score：闭区间、单侧与 0 值', () => {
  const top = run([{ id: 'd', type: 'oierdb-score', min: 900.5 }]);
  assert.deepEqual(uids(top), [101, 103]);

  const band = run([{ id: 'd', type: 'oierdb-score', min: 800, max: 900.5 }]);
  assert.deepEqual(uids(band), [101, 103, 102, 104]);

  const low = run([{ id: 'd', type: 'oierdb-score', max: 500 }]);
  assert.deepEqual(uids(low), [108, 105]);

  const zero = run([{ id: 'd', type: 'oierdb-score', min: 0, max: 0 }]);
  assert.deepEqual(uids(zero), [105]);
});

test('ccf-score：闭区间与 0 值边界', () => {
  const band = run([{ id: 'c', type: 'ccf-score', min: 300, max: 400 }]);
  assert.deepEqual(uids(band), [101, 103, 106]);

  const zero = run([{ id: 'c', type: 'ccf-score', min: 0, max: 0 }]);
  assert.deepEqual(uids(zero), [108, 105]);

  const low = run([{ id: 'c', type: 'ccf-score', max: 200 }]);
  assert.deepEqual(uids(low), [102, 104, 108, 105]);

  const high = run([{ id: 'c', type: 'ccf-score', min: 400 }]);
  assert.deepEqual(uids(high), [103, 107]);
});

test('name：大小写不敏感子串匹配，支持中文与姓名中的空格，并 trim 查询值', () => {
  const aliceLower = run([{ id: 'n', type: 'name', value: 'alice' }]);
  assert.deepEqual(uids(aliceLower), [101, 106]);

  const aliceUpper = run([{ id: 'n', type: 'name', value: 'ALICE' }]);
  assert.deepEqual(uids(aliceUpper), [101, 106]);

  const zhang = run([{ id: 'n', type: 'name', value: 'ZHANG' }]);
  assert.deepEqual(uids(zhang), [106]);

  const chen = run([{ id: 'n', type: 'name', value: 'chen' }]);
  assert.deepEqual(uids(chen), [101]);

  const spaced = run([{ id: 'n', type: 'name', value: '王 小明' }]);
  assert.deepEqual(uids(spaced), [104]);

  const padded = run([{ id: 'n', type: 'name', value: '  赵敏  ' }]);
  assert.deepEqual(uids(padded), [105]);

  const missing = run([{ id: 'n', type: 'name', value: '不存在的人' }]);
  assert.deepEqual(uids(missing), []);
});

test('name：同时检查 oier.name 与 oier.lowered_name', () => {
  const nameOnlyMatch = makeOier({
    uid: 201,
    name: 'Alpha Name',
    loweredName: 'zzz',
    gender: 0,
    enrollMiddle: 2021,
    ccfLevel: 1,
    ccfScore: 0,
    oierdbScore: 100,
    provinces: [],
    records: [],
  });
  const loweredOnlyMatch = makeOier({
    uid: 202,
    name: '贝塔',
    loweredName: 'alpha pinyin',
    gender: 0,
    enrollMiddle: 2021,
    ccfLevel: 1,
    ccfScore: 0,
    oierdbScore: 100,
    provinces: [],
    records: [],
  });
  const miniDataset = { oiers: [nameOnlyMatch, loweredOnlyMatch], schools: [], contests: [], enroll_middle_years: [] };

  const result = evaluateQuery(
    miniDataset,
    makeSpec([{ id: 'n', type: 'name', value: 'ALPHA' }])
  );
  assert.deepEqual(uids(result), [201, 202]);
  assert.equal(result.rows[0].matchedConditionIds.length, 1);
});

test('all：所有条件必须同时命中', () => {
  const result = run([
    { id: 'csp-gold', type: 'contest-award', contestId: csp.id, awards: ['金牌'] },
    { id: 'noip-first', type: 'contest-award', contestId: noip.id, awards: ['一等奖'] },
  ]);
  assert.deepEqual(uids(result), [101]);
  assert.equal(result.matchedCount, 1);
  assert.deepEqual(result.rows[0].matchedConditionIds, ['csp-gold', 'noip-first']);
  assert.deepEqual(result.conditionStats, [
    { conditionId: 'csp-gold', matchedCount: 2 },
    { conditionId: 'noip-first', matchedCount: 3 },
  ]);
});

test('any：至少命中一项，matchedConditionIds 只含命中项且保持条件顺序', () => {
  const conditions = [
    { id: 'csp-gold', type: 'contest-award', contestId: csp.id, awards: ['金牌'] },
    { id: 'female', type: 'gender', value: -1 },
    { id: 'sichuan', type: 'province', values: ['四川'] },
  ];
  const result = run(conditions, { mode: 'any' });
  assert.deepEqual(uids(result), [101, 103, 106, 105]);
  assert.equal(result.matchedCount, 4);
  assert.deepEqual(result.conditionStats, [
    { conditionId: 'csp-gold', matchedCount: 2 },
    { conditionId: 'female', matchedCount: 2 },
    { conditionId: 'sichuan', matchedCount: 2 },
  ]);
  assert.deepEqual(rowOf(result, 101).matchedConditionIds, ['csp-gold']);
  assert.deepEqual(rowOf(result, 103).matchedConditionIds, ['csp-gold', 'sichuan']);
  assert.deepEqual(rowOf(result, 106).matchedConditionIds, ['female']);
  assert.deepEqual(rowOf(result, 105).matchedConditionIds, ['female', 'sichuan']);
  assert.deepEqual(result.rows.map(row => row.matchedCount), [1, 2, 1, 2]);
});

test('atLeast：1 到 conditions.length 的边界值', () => {
  const conditions = [
    { id: 'sichuan', type: 'province', values: ['四川'] },
    { id: 'male', type: 'gender', value: 1 },
    { id: 'ccf-high', type: 'ccf-level', min: 9 },
  ];

  const one = run(conditions, { mode: 'atLeast', atLeast: 1 });
  assert.deepEqual(uids(one), [101, 103, 102, 104, 107, 105]);

  const two = run(conditions, { mode: 'atLeast', atLeast: 2 });
  assert.deepEqual(uids(two), [103, 107]);
  assert.deepEqual(rowOf(two, 103).matchedConditionIds, ['sichuan', 'ccf-high']);
  assert.deepEqual(rowOf(two, 107).matchedConditionIds, ['male', 'ccf-high']);

  const three = run(conditions, { mode: 'atLeast', atLeast: 3 });
  assert.deepEqual(uids(three), []);
  assert.equal(three.matchedCount, 0);

  const stats = [
    { conditionId: 'sichuan', matchedCount: 2 },
    { conditionId: 'male', matchedCount: 4 },
    { conditionId: 'ccf-high', matchedCount: 2 },
  ];
  assert.deepEqual(one.conditionStats, stats);
  assert.deepEqual(two.conditionStats, stats);
  assert.deepEqual(three.conditionStats, stats);

  const pairConditions = [
    { id: 'csp-gold', type: 'contest-award', contestId: csp.id, awards: ['金牌'] },
    { id: 'enroll-2021', type: 'enroll-middle', min: 2021, max: 2021 },
  ];
  const bothRequired = run(pairConditions, { mode: 'atLeast', atLeast: 2 });
  assert.deepEqual(uids(bothRequired), [101]);
  const oneOfPair = run(pairConditions, { mode: 'atLeast', atLeast: 1 });
  assert.deepEqual(uids(oneOfPair), [101, 103, 104]);
});

test('atLeast：命中数不足时返回空结果，统计仍独立计算', () => {
  const result = run(
    [
      { id: 'female', type: 'gender', value: -1 },
      { id: 'ccf-high', type: 'ccf-level', min: 9 },
    ],
    { mode: 'atLeast', atLeast: 2 }
  );
  assert.deepEqual(result.rows, []);
  assert.equal(result.matchedCount, 0);
  assert.equal(result.evaluatedCount, 8);
  assert.deepEqual(result.conditionStats, [
    { conditionId: 'female', matchedCount: 2 },
    { conditionId: 'ccf-high', matchedCount: 2 },
  ]);
});

test('无 conditions：无论模式如何都返回空结果', () => {
  const specs = [
    makeSpec([], { mode: 'all' }),
    makeSpec([], { mode: 'any' }),
    makeSpec([], { mode: 'atLeast', atLeast: 0 }),
    { version: 1, mode: 'all', atLeast: 1, sort: { field: 'matches', direction: 'desc' } },
  ];

  for (const spec of specs) {
    const result = evaluateQuery(dataset, spec);
    assert.deepEqual(result.rows, []);
    assert.equal(result.matchedCount, 0);
    assert.equal(result.evaluatedCount, 8);
    assert.deepEqual(result.conditionStats, []);
    assert.ok(Number.isFinite(result.elapsedMs));
    assert.ok(result.elapsedMs >= 0);
  }

  const emptyErrors = validateQuery(makeSpec([]));
  assert.ok(emptyErrors.some(error => error.conditionId === null && error.message.includes('至少需要')));
});

test('空数据集：返回空结果且 evaluatedCount 为 0', () => {
  const emptyDataset = { oiers: [], schools: [], contests: [], enroll_middle_years: [] };
  const result = evaluateQuery(
    emptyDataset,
    makeSpec([{ id: 'p', type: 'province', values: ['浙江'] }])
  );
  assert.deepEqual(result.rows, []);
  assert.equal(result.matchedCount, 0);
  assert.equal(result.evaluatedCount, 0);
  assert.deepEqual(result.conditionStats, [{ conditionId: 'p', matchedCount: 0 }]);
  assert.ok(Number.isFinite(result.elapsedMs));
  assert.ok(result.elapsedMs >= 0);
});

test('空结果：没有选手命中时仍返回完整统计与非负耗时', () => {
  const single = run([{ id: 'nobody', type: 'province', values: ['上海'] }]);
  assert.deepEqual(single.rows, []);
  assert.equal(single.matchedCount, 0);
  assert.equal(single.evaluatedCount, 8);
  assert.deepEqual(single.conditionStats, [{ conditionId: 'nobody', matchedCount: 0 }]);
  assert.ok(single.elapsedMs >= 0);

  const noneBoth = run([
    { id: 'female', type: 'gender', value: -1 },
    { id: 'ccf-high', type: 'ccf-level', min: 9 },
  ]);
  assert.deepEqual(noneBoth.rows, []);
  assert.equal(noneBoth.matchedCount, 0);
  assert.equal(noneBoth.evaluatedCount, 8);
  assert.deepEqual(noneBoth.conditionStats, [
    { conditionId: 'female', matchedCount: 2 },
    { conditionId: 'ccf-high', matchedCount: 2 },
  ]);

  const noAward = run([{ id: 'gold', type: 'contest-award', contestId: csp.id, awards: ['不存在的奖项'] }]);
  assert.deepEqual(noAward.rows, []);
  assert.deepEqual(noAward.conditionStats, [{ conditionId: 'gold', matchedCount: 0 }]);
});

test('evidence：所有字段完整，包含比赛、学校、省份与分数', () => {
  const result = run([{ id: 'gold', type: 'contest-award', contestId: csp.id, awards: ['金牌'] }]);
  assert.deepEqual(uids(result), [101, 103]);

  const o1Row = rowOf(result, 101);
  assert.deepEqual(o1Row.evidence, [
    {
      conditionId: 'gold',
      contestId: 1,
      contestName: '2025 CSP-S',
      contestYear: 2025,
      contestType: 'CSP-S',
      fullScore: 400,
      award: '金牌',
      rank: 1,
      score: 400,
      schoolId: 10,
      schoolName: '甲中学',
      schoolProvince: '浙江',
      schoolCity: '杭州',
      province: '浙江',
    },
  ]);

  const o3Row = rowOf(result, 103);
  assert.deepEqual(o3Row.evidence, [
    {
      conditionId: 'gold',
      contestId: 1,
      contestName: '2025 CSP-S',
      contestYear: 2025,
      contestType: 'CSP-S',
      fullScore: 400,
      award: '金牌',
      rank: 2,
      score: 380,
      schoolId: 10,
      schoolName: '甲中学',
      schoolProvince: '浙江',
      schoolCity: '杭州',
      province: '浙江',
    },
  ]);
  assert.equal(o1Row.matchedCount, 1);
  assert.deepEqual(o1Row.matchedConditionIds, ['gold']);
});

test('evidence：缺分记录没有 score 字段，但其余字段完整', () => {
  const result = run([{ id: 'first', type: 'contest-award', contestId: noip.id, awards: ['一等奖'] }]);
  assert.deepEqual(uids(result), [101, 102, 107]);

  const o2Row = rowOf(result, 102);
  assert.equal('score' in o2Row.evidence[0], false);
  assert.deepEqual(o2Row.evidence, [
    {
      conditionId: 'first',
      contestId: 2,
      contestName: '2025 NOIP',
      contestYear: 2025,
      contestType: 'NOIP',
      fullScore: 400,
      award: '一等奖',
      rank: 20,
      schoolId: 20,
      schoolName: '乙中学',
      schoolProvince: '广东',
      schoolCity: '广州',
      province: '广东',
    },
  ]);

  const o1Row = rowOf(result, 101);
  assert.equal(o1Row.evidence[0].score, 320);
  assert.equal(o1Row.evidence[0].rank, 10);
  assert.equal(o1Row.evidence[0].schoolName, '甲中学');

  const o7Row = rowOf(result, 107);
  assert.equal(o7Row.evidence.length, 1);
  assert.equal(o7Row.evidence[0].award, '一等奖');
  assert.equal(o7Row.evidence[0].score, 400);
});

test('evidence：同一条件多条 record 命中时全部收入且按 record 顺序', () => {
  const result = run([
    { id: 'c3-awards', type: 'contest-award', contestId: provincial.id, awards: ['一等奖', '二等奖'] },
  ]);
  assert.deepEqual(uids(result), [103, 106, 105]);
  assert.equal(result.matchedCount, 3);
  assert.deepEqual(result.conditionStats, [{ conditionId: 'c3-awards', matchedCount: 3 }]);

  const o3Row = rowOf(result, 103);
  assert.deepEqual(o3Row.matchedConditionIds, ['c3-awards']);
  assert.equal(o3Row.matchedCount, 1);
  assert.equal(o3Row.evidence.length, 2);
  assert.deepEqual(o3Row.evidence.map(item => item.conditionId), ['c3-awards', 'c3-awards']);
  assert.deepEqual(o3Row.evidence.map(item => item.award), ['一等奖', '二等奖']);
  assert.deepEqual(o3Row.evidence.map(item => item.rank), [1, 3]);
  assert.deepEqual(o3Row.evidence.map(item => item.score), [500, 550]);
  assert.deepEqual(o3Row.evidence[0], {
    conditionId: 'c3-awards',
    contestId: 3,
    contestName: '2026 省选',
    contestYear: 2026,
    contestType: '省选',
    fullScore: 600,
    award: '一等奖',
    rank: 1,
    score: 500,
    schoolId: 30,
    schoolName: '丙中学',
    schoolProvince: '四川',
    schoolCity: '成都',
    province: '四川',
  });

  const o6Row = rowOf(result, 106);
  assert.equal(o6Row.evidence.length, 1);
  assert.equal(o6Row.evidence[0].award, '一等奖');
  assert.equal(o6Row.evidence[0].score, 600);
  assert.equal(o6Row.evidence[0].schoolId, 10);
  assert.equal(o6Row.evidence[0].schoolName, '甲中学');

  const o5Row = rowOf(result, 105);
  assert.equal(o5Row.evidence.length, 1);
  assert.equal(o5Row.evidence[0].award, '二等奖');
  assert.equal(o5Row.evidence[0].rank, 50);
  assert.equal(o5Row.evidence[0].score, 100);
});

test('evidence：只收集真正满足该条件的 record', () => {
  const scoreMax = run([{ id: 'score', type: 'contest-score', contestId: provincial.id, max: 500 }]);
  assert.deepEqual(uids(scoreMax), [103, 105]);
  assert.equal(rowOf(scoreMax, 103).evidence.length, 1);
  assert.deepEqual(rowOf(scoreMax, 103).evidence[0].score, 500);
  assert.equal(rowOf(scoreMax, 103).evidence[0].rank, 1);
  assert.equal(rowOf(scoreMax, 103).matchedCount, 1);
  assert.deepEqual(rowOf(scoreMax, 105).evidence.map(item => item.score), [100]);

  const rankMax = run([{ id: 'rank', type: 'contest-rank', contestId: provincial.id, maxRank: 1 }]);
  assert.deepEqual(uids(rankMax), [103]);
  assert.equal(rowOf(rankMax, 103).evidence.length, 1);
  assert.equal(rowOf(rankMax, 103).evidence[0].rank, 1);
  assert.equal(rowOf(rankMax, 103).evidence[0].score, 500);
});

test('evidence：先按条件顺序，再按 record 顺序', () => {
  const conditions = [
    { id: 'c2-second', type: 'contest-award', contestId: noip.id, awards: ['二等奖'] },
    { id: 'c1-bronze', type: 'contest-award', contestId: csp.id, awards: ['铜牌'] },
  ];
  const result = run(conditions);
  assert.deepEqual(uids(result), [104]);
  const row = rowOf(result, 104);
  assert.deepEqual(row.matchedConditionIds, ['c2-second', 'c1-bronze']);
  assert.deepEqual(row.evidence.map(item => item.conditionId), ['c2-second', 'c1-bronze']);
  assert.deepEqual(row.evidence.map(item => item.award), ['二等奖', '铜牌']);
  assert.equal(row.evidence[0].contestId, 2);
  assert.equal(row.evidence[0].rank, 40);
  assert.equal('score' in row.evidence[0], false);
  assert.equal(row.evidence[1].contestId, 1);
  assert.equal(row.evidence[1].rank, 30);
  assert.equal(row.evidence[1].score, 200);

  // o4 的 record 顺序是 CSP 在前、NOIP 在后，上面仍应先输出 NOIP 条件证据。
  assert.equal(o4.records[0].contest.id, 1);
  assert.equal(o4.records[1].contest.id, 2);
});

test('evidence：画像条件不产生证据，只有命中的比赛类条件产生证据', () => {
  const result = run([
    { id: 'male', type: 'gender', value: 1 },
    { id: 'gold', type: 'contest-award', contestId: csp.id, awards: ['金牌'] },
    { id: 'zhejiang', type: 'province', values: ['浙江'] },
    { id: 'school', type: 'school', schoolId: s1.id },
  ]);
  assert.deepEqual(uids(result), [101]);
  const row = rowOf(result, 101);
  assert.deepEqual(row.matchedConditionIds, ['male', 'gold', 'zhejiang', 'school']);
  assert.equal(row.matchedCount, 4);
  assert.equal(row.evidence.length, 1);
  assert.equal(row.evidence[0].conditionId, 'gold');
  assert.equal(row.evidence[0].award, '金牌');

  const profileOnly = run([
    { id: 'female', type: 'gender', value: -1 },
    { id: 'ccf-high', type: 'ccf-level', min: 8 },
  ]);
  assert.deepEqual(uids(profileOnly), [106]);
  assert.deepEqual(rowOf(profileOnly, 106).matchedConditionIds, ['female', 'ccf-high']);
  assert.deepEqual(rowOf(profileOnly, 106).evidence, []);
});

test('重复语义条件：每个条件独立计入 evidence 的 conditionId 与统计', () => {
  const conditions = [
    { id: 'a1', type: 'contest-award', contestId: csp.id, awards: ['金牌'] },
    { id: 'a2', type: 'contest-award', contestId: csp.id, awards: ['金牌'] },
    { id: 's1', type: 'contest-score', contestId: csp.id, min: 380 },
  ];
  const result = run(conditions);
  assert.deepEqual(uids(result), [101, 103]);
  assert.deepEqual(result.conditionStats, [
    { conditionId: 'a1', matchedCount: 2 },
    { conditionId: 'a2', matchedCount: 2 },
    { conditionId: 's1', matchedCount: 2 },
  ]);

  for (const uid of [101, 103]) {
    const row = rowOf(result, uid);
    assert.deepEqual(row.matchedConditionIds, ['a1', 'a2', 's1']);
    assert.equal(row.matchedCount, 3);
    assert.equal(row.evidence.length, 3);
    assert.deepEqual(row.evidence.map(item => item.conditionId), ['a1', 'a2', 's1']);
    assert.deepEqual(row.evidence.map(item => item.award), ['金牌', '金牌', '金牌']);
    assert.deepEqual(row.evidence.map(item => item.contestId), [1, 1, 1]);
    const expectedRank = uid === 101 ? 1 : 2;
    assert.deepEqual(row.evidence.map(item => item.rank), [expectedRank, expectedRank, expectedRank]);
  }
  assert.deepEqual(rowOf(result, 101).evidence.map(item => item.score), [400, 400, 400]);
  assert.deepEqual(rowOf(result, 103).evidence.map(item => item.score), [380, 380, 380]);
});

test('conditionStats：每个条件单独统计，独立于根模式', () => {
  const conditions = [
    { id: 'zhejiang', type: 'province', values: ['浙江'] },
    { id: 'male', type: 'gender', value: 1 },
  ];
  const expectedStats = [
    { conditionId: 'zhejiang', matchedCount: 4 },
    { conditionId: 'male', matchedCount: 4 },
  ];

  const anyResult = run(conditions, { mode: 'any' });
  assert.deepEqual(uids(anyResult), [101, 103, 102, 104, 106, 107]);
  assert.deepEqual(anyResult.conditionStats, expectedStats);

  const allResult = run(conditions, { mode: 'all' });
  assert.deepEqual(uids(allResult), [101, 107]);
  assert.deepEqual(allResult.conditionStats, expectedStats);

  const atLeastResult = run(conditions, { mode: 'atLeast', atLeast: 2 });
  assert.deepEqual(uids(atLeastResult), [101, 107]);
  assert.deepEqual(atLeastResult.conditionStats, expectedStats);

  const zeroStats = run(
    [
      { id: 'shanghai', type: 'province', values: ['上海'] },
      { id: 'male', type: 'gender', value: 1 },
    ],
    { mode: 'any' }
  );
  assert.deepEqual(zeroStats.conditionStats, [
    { conditionId: 'shanghai', matchedCount: 0 },
    { conditionId: 'male', matchedCount: 4 },
  ]);
  assert.deepEqual(uids(zeroStats), [101, 102, 104, 107]);
});

test('conditionStats：同一选手多条 record 命中同一条件只计一人', () => {
  const result = run([
    { id: 'c3', type: 'contest-award', contestId: provincial.id, awards: ['一等奖', '二等奖'] },
  ]);
  assert.equal(result.conditionStats[0].matchedCount, 3);
  assert.equal(rowOf(result, 103).evidence.length, 2);

  const twoConditions = run([
    { id: 'c1', type: 'contest-award', contestId: csp.id, awards: ['金牌', '银牌'] },
    { id: 'c3', type: 'contest-award', contestId: provincial.id, awards: ['一等奖', '二等奖'] },
  ]);
  assert.deepEqual(twoConditions.conditionStats, [
    { conditionId: 'c1', matchedCount: 4 },
    { conditionId: 'c3', matchedCount: 3 },
  ]);
  assert.deepEqual(uids(twoConditions), [103, 105]);
  assert.deepEqual(rowOf(twoConditions, 103).matchedConditionIds, ['c1', 'c3']);
  assert.equal(rowOf(twoConditions, 103).evidence.length, 3);
});

test('排序：oierdb-score 升降序，并列时 oierdb_score 降序再 uid 升序', () => {
  const desc = run(allLevels, { sort: { field: 'oierdb-score', direction: 'desc' } });
  assert.deepEqual(uids(desc), [101, 103, 102, 104, 106, 107, 108, 105]);

  const asc = run(allLevels, { sort: { field: 'oierdb-score', direction: 'asc' } });
  assert.deepEqual(uids(asc), [105, 108, 107, 106, 102, 104, 101, 103]);
});

test('排序：ccf-score 升降序，主键相等时仍按 oierdb_score 降序与 uid 升序', () => {
  const desc = run(allLevels, { sort: { field: 'ccf-score', direction: 'desc' } });
  assert.deepEqual(uids(desc), [107, 103, 101, 106, 102, 104, 108, 105]);

  const asc = run(allLevels, { sort: { field: 'ccf-score', direction: 'asc' } });
  // 108 与 105 的 CCF 分数都是 0；即使主键升序，并列回退仍是 oierdb_score 降序（108 在 105 前）。
  assert.deepEqual(uids(asc), [108, 105, 102, 104, 101, 106, 103, 107]);
});

test('排序：enroll-middle 升降序与并列回退', () => {
  const desc = run(allLevels, { sort: { field: 'enroll-middle', direction: 'desc' } });
  assert.deepEqual(uids(desc), [108, 107, 103, 106, 101, 104, 102, 105]);

  const asc = run(allLevels, { sort: { field: 'enroll-middle', direction: 'asc' } });
  assert.deepEqual(uids(asc), [105, 102, 101, 104, 103, 106, 107, 108]);
});

test('排序：name 使用 zh-Hans-CN localeCompare，方向只作用于姓名主键', () => {
  const desc = run(allLevels, { sort: { field: 'name', direction: 'desc' } });
  const asc = run(allLevels, { sort: { field: 'name', direction: 'asc' } });

  const expectedAscNames = [...oiers].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  assert.deepEqual(asc.rows.map(row => row.oier.name), expectedAscNames.map(oier => oier.name));
  assert.deepEqual(uids(asc), [107, 108, 104, 103, 105, 101, 106, 102]);
  assert.deepEqual(uids(desc), [102, 106, 101, 105, 103, 104, 108, 107]);
  assert.deepEqual(desc.rows.map(row => row.oier.name), [...expectedAscNames].reverse().map(oier => oier.name));
});

test('排序：姓名相同时按 oierdb_score 降序、uid 升序，升序降序结果一致', () => {
  const makeTieOier = (uid, oierdbScore) => makeOier({
    uid,
    name: '同名',
    gender: 0,
    enrollMiddle: 2021,
    ccfLevel: 5,
    ccfScore: 100,
    oierdbScore,
    provinces: [],
    records: [],
  });
  const tieDataset = {
    oiers: [makeTieOier(3, 700), makeTieOier(1, 700), makeTieOier(2, 900), makeTieOier(4, 900)],
    schools: [],
    contests: [],
    enroll_middle_years: [],
  };
  const expected = [2, 4, 1, 3];

  for (const direction of ['asc', 'desc']) {
    const result = evaluateQuery(tieDataset, makeSpec(
      [{ id: 'level', type: 'ccf-level', min: 0, max: 10 }],
      { sort: { field: 'name', direction } }
    ));
    assert.deepEqual(uids(result), expected);
  }
});

test('排序：matches 按命中数升降序，并列时按 oierdb_score 降序与 uid 升序', () => {
  const conditions = [
    { id: 'zhejiang', type: 'province', values: ['浙江'] },
    { id: 'ccf-high', type: 'ccf-level', min: 9 },
    { id: 'female', type: 'gender', value: -1 },
  ];

  const desc = run(conditions, { mode: 'any', sort: { field: 'matches', direction: 'desc' } });
  assert.deepEqual(uids(desc), [103, 106, 107, 101, 105]);
  assert.deepEqual(desc.rows.map(row => row.matchedCount), [2, 2, 2, 1, 1]);
  assert.deepEqual(desc.conditionStats, [
    { conditionId: 'zhejiang', matchedCount: 4 },
    { conditionId: 'ccf-high', matchedCount: 2 },
    { conditionId: 'female', matchedCount: 2 },
  ]);
  assert.deepEqual(rowOf(desc, 103).matchedConditionIds, ['zhejiang', 'ccf-high']);
  assert.deepEqual(rowOf(desc, 106).matchedConditionIds, ['zhejiang', 'female']);
  assert.deepEqual(rowOf(desc, 107).matchedConditionIds, ['zhejiang', 'ccf-high']);
  assert.deepEqual(rowOf(desc, 101).matchedConditionIds, ['zhejiang']);
  assert.deepEqual(rowOf(desc, 105).matchedConditionIds, ['female']);

  const asc = run(conditions, { mode: 'any', sort: { field: 'matches', direction: 'asc' } });
  assert.deepEqual(uids(asc), [101, 105, 103, 106, 107]);
  assert.deepEqual(asc.rows.map(row => row.matchedCount), [1, 1, 2, 2, 2]);
});

test('排序：不修改 dataset.oiers 的顺序，并保持结果不变量', () => {
  const before = oiers.map(oier => oier.uid);
  const result = run(allLevels, { sort: { field: 'enroll-middle', direction: 'asc' } });
  assert.deepEqual(oiers.map(oier => oier.uid), before);
  assert.equal(result.matchedCount, result.rows.length);
  assert.equal(result.evaluatedCount, oiers.length);
  assert.ok(Number.isFinite(result.elapsedMs));
  assert.ok(result.elapsedMs >= 0);
  for (const row of result.rows) {
    assert.equal(row.matchedCount, row.matchedConditionIds.length);
    assert.equal(row.matchedConditionIds.length, 1);
  }
});

test('validateQuery：全部 11 种条件的合法查询通过校验', () => {
  const spec = {
    version: 1,
    mode: 'atLeast',
    atLeast: 11,
    conditions: [
      { id: 'c-award', type: 'contest-award', contestId: csp.id, awards: ['金牌', '银牌'] },
      { id: 'c-score', type: 'contest-score', contestId: csp.id, min: 0, max: 400 },
      { id: 'c-rank', type: 'contest-rank', contestId: csp.id, maxRank: 1 },
      { id: 'c-province', type: 'province', values: ['浙江', '四川'] },
      { id: 'c-school', type: 'school', schoolId: s1.id, schoolName: '甲中学' },
      { id: 'c-enroll', type: 'enroll-middle', min: 2019, max: 2024 },
      { id: 'c-gender', type: 'gender', value: -1 },
      { id: 'c-level', type: 'ccf-level', min: 0, max: 10 },
      { id: 'c-db', type: 'oierdb-score', min: 0 },
      { id: 'c-ccf', type: 'ccf-score', max: 1000 },
      { id: 'c-name', type: 'name', value: '  王 小明  ' },
    ],
    sort: { field: 'name', direction: 'asc' },
  };
  assert.deepEqual(validateQuery(spec), []);
});

test('validateQuery：单侧区间、0 值 id 合法；非 atLeast 模式忽略 atLeast', () => {
  const conditions = [
    { id: 'score', type: 'contest-score', contestId: 0, min: 0 },
    { id: 'rank', type: 'contest-rank', contestId: 0, maxRank: 1 },
    { id: 'school', type: 'school', schoolId: 0 },
    { id: 'enroll', type: 'enroll-middle', max: 2024 },
    { id: 'level', type: 'ccf-level', max: 10 },
    { id: 'db', type: 'oierdb-score', max: 0 },
    { id: 'ccf', type: 'ccf-score', min: 0 },
    { id: 'province', type: 'province', values: ['浙江'] },
    { id: 'name', type: 'name', value: 'x' },
  ];
  for (const mode of ['all', 'any']) {
    for (const atLeast of [undefined, 0, -5, 1.5, NaN, Infinity, '2', null, 999]) {
      const spec = {
        version: 1,
        mode,
        conditions,
        sort: { field: 'matches', direction: 'asc' },
      };
      if (atLeast !== undefined) spec.atLeast = atLeast;
      assert.deepEqual(validateQuery(spec), [], `${mode} atLeast=${String(atLeast)}`);
    }
  }

  const atLeastBase = {
    version: 1,
    mode: 'atLeast',
    conditions: [
      { id: 'g', type: 'gender', value: 1 },
      { id: 'p', type: 'province', values: ['浙江'] },
    ],
    sort: { field: 'matches', direction: 'desc' },
  };
  assert.deepEqual(validateQuery({ ...atLeastBase, atLeast: 1 }), []);
  assert.deepEqual(validateQuery({ ...atLeastBase, atLeast: 2 }), []);
});

test('validateQuery：非对象以及 version、mode、sort、conditions 根级错误', () => {
  for (const input of [null, undefined, [], 'query', 42, true]) {
    const errors = validateQuery(input);
    assert.ok(errors.length > 0);
    assert.ok(errors.every(error => error.conditionId === null));
    assert.ok(errors.every(error => /[\u4e00-\u9fff]/.test(error.message)));
  }

  const rootErrors = validateQuery({
    version: 2,
    mode: 'some',
    sort: { field: 'bad', direction: 'up' },
    conditions: 'nope',
  });
  assert.equal(rootErrors.length, 5);
  assert.ok(rootErrors.every(error => error.conditionId === null));
  const rootText = rootErrors.map(error => error.message).join('\n');
  for (const fragment of ['version', 'mode', 'sort.field', 'sort.direction', 'conditions']) {
    assert.ok(rootText.includes(fragment), fragment);
  }

  const withoutConditions = {
    version: 1,
    mode: 'all',
    atLeast: 1,
    sort: { field: 'matches', direction: 'desc' },
  };
  const missingConditions = validateQuery(withoutConditions);
  assert.equal(missingConditions.length, 1);
  assert.ok(missingConditions[0].message.includes('conditions'));

  const emptyConditions = validateQuery({ ...withoutConditions, conditions: [] });
  assert.equal(emptyConditions.length, 1);
  assert.ok(emptyConditions[0].message.includes('至少需要'));

  const noSort = validateQuery({
    version: 1,
    mode: 'all',
    atLeast: 1,
    conditions: [{ id: 'g', type: 'gender', value: 1 }],
  });
  assert.equal(noSort.length, 1);
  assert.ok(noSort[0].message.includes('sort'));
  assert.equal(noSort[0].conditionId, null);

  const missingDirection = validateQuery({
    version: 1,
    mode: 'all',
    atLeast: 1,
    conditions: [{ id: 'g', type: 'gender', value: 1 }],
    sort: { field: 'matches' },
  });
  assert.equal(missingDirection.length, 1);
  assert.ok(missingDirection[0].message.includes('direction'));
});

test('validateQuery：条件 id 必须为非空字符串且互不重复', () => {
  const errors = validateQuery(makeSpec([
    { id: '', type: 'gender', value: 1 },
    { id: '   ', type: 'gender', value: 1 },
    { type: 'gender', value: 1 },
    { id: 123, type: 'gender', value: 1 },
    { id: 'dup', type: 'gender', value: 1 },
    { id: 'dup', type: 'gender', value: 0 },
    { id: 'ok', type: 'gender', value: -1 },
  ]));

  assert.deepEqual(errors.map(error => error.conditionId), [null, null, null, null, 'dup']);
  assert.ok(errors.slice(0, 4).every(error => error.message.includes('id')));
  assert.ok(errors[4].message.includes('重复'));
  assert.deepEqual(errorsFor(errors, 'ok'), []);
});

test('validateQuery：非对象条件与非法 type 报错，错误关联到具体条件', () => {
  const nonObjectErrors = validateQuery(makeSpec([
    null,
    'x',
    { id: 'ok', type: 'gender', value: 1 },
  ]));
  assert.equal(nonObjectErrors.length, 2);
  assert.ok(nonObjectErrors.every(error => error.conditionId === null));
  assert.ok(nonObjectErrors[0].message.includes('第 1 个'));
  assert.ok(nonObjectErrors[1].message.includes('第 2 个'));

  const errors = validateQuery(makeSpec([
    { id: 'bad-type', type: 'hobby' },
    { id: 'award-bad', type: 'contest-award', contestId: -1, awards: [] },
    { id: 'rank-bad', type: 'contest-rank', contestId: 1.5, maxRank: 0 },
    { id: 'score-bad', type: 'contest-score', contestId: '1', min: 10, max: 5 },
  ]));
  assert.equal(errors.length, 7);
  assert.equal(errorsFor(errors, 'bad-type').length, 1);
  assert.ok(errorsFor(errors, 'bad-type')[0].message.includes('type'));

  const awardErrors = errorsFor(errors, 'award-bad');
  assert.equal(awardErrors.length, 2);
  assert.ok(awardErrors.some(error => error.message.includes('contestId')));
  assert.ok(awardErrors.some(error => error.message.includes('awards')));

  const rankErrors = errorsFor(errors, 'rank-bad');
  assert.equal(rankErrors.length, 2);
  assert.ok(rankErrors.some(error => error.message.includes('contestId')));
  assert.ok(rankErrors.some(error => error.message.includes('maxRank')));

  const scoreErrors = errorsFor(errors, 'score-bad');
  assert.equal(scoreErrors.length, 2);
  assert.ok(scoreErrors.some(error => error.message.includes('contestId')));
  assert.ok(scoreErrors.some(error => error.message.includes('min') && error.message.includes('max')));
  assert.ok(errors.every(error => error.conditionId !== null && /[\u4e00-\u9fff]/.test(error.message)));
});

test('validateQuery：awards、province.values、schoolId/schoolName 校验', () => {
  const errors = validateQuery(makeSpec([
    { id: 'aw-missing', type: 'contest-award', contestId: 1 },
    { id: 'aw-empty', type: 'contest-award', contestId: 1, awards: [] },
    { id: 'aw-string', type: 'contest-award', contestId: 1, awards: '金牌' },
    { id: 'aw-blank', type: 'contest-award', contestId: 1, awards: ['金牌', '  '] },
    { id: 'aw-number', type: 'contest-award', contestId: 1, awards: ['金牌', 1] },
    { id: 'aw-ok', type: 'contest-award', contestId: 1, awards: ['金牌'] },
    { id: 'pv-missing', type: 'province' },
    { id: 'pv-empty', type: 'province', values: [] },
    { id: 'pv-string', type: 'province', values: '浙江' },
    { id: 'pv-blank', type: 'province', values: ['浙江', ''] },
    { id: 'pv-number', type: 'province', values: [1] },
    { id: 'pv-ok', type: 'province', values: ['浙江'] },
    { id: 'sc-missing', type: 'school' },
    { id: 'sc-negative', type: 'school', schoolId: -1, schoolName: '' },
    { id: 'sc-fraction', type: 'school', schoolId: 1.5 },
    { id: 'sc-string', type: 'school', schoolId: '10' },
    { id: 'sc-name-number', type: 'school', schoolId: 10, schoolName: 123 },
    { id: 'sc-name-null', type: 'school', schoolId: 10, schoolName: null },
    { id: 'sc-ok', type: 'school', schoolId: 10 },
    { id: 'sc-ok-name', type: 'school', schoolId: 10, schoolName: '甲中学' },
  ]));

  const expected = {
    'aw-missing': 1,
    'aw-empty': 1,
    'aw-string': 1,
    'aw-blank': 1,
    'aw-number': 1,
    'aw-ok': 0,
    'pv-missing': 1,
    'pv-empty': 1,
    'pv-string': 1,
    'pv-blank': 1,
    'pv-number': 1,
    'pv-ok': 0,
    'sc-missing': 1,
    'sc-negative': 1,
    'sc-fraction': 1,
    'sc-string': 1,
    'sc-name-number': 1,
    'sc-name-null': 1,
    'sc-ok': 0,
    'sc-ok-name': 0,
  };
  for (const [id, count] of Object.entries(expected)) {
    assert.equal(errorsFor(errors, id).length, count, id);
  }
  const expectedTotal = Object.values(expected).reduce((sum, count) => sum + count, 0);
  assert.equal(errors.length, expectedTotal);
  assert.ok(errors.every(error => error.conditionId !== null));
  assert.ok(errors.every(error => /[\u4e00-\u9fff]/.test(error.message)));
});

test('validateQuery：gender 与 name 取值校验', () => {
  const errors = validateQuery(makeSpec([
    { id: 'g-missing', type: 'gender' },
    { id: 'g-two', type: 'gender', value: 2 },
    { id: 'g-negative-two', type: 'gender', value: -2 },
    { id: 'g-string', type: 'gender', value: '1' },
    { id: 'g-null', type: 'gender', value: null },
    { id: 'g-fraction', type: 'gender', value: 1.5 },
    { id: 'g-ok-1', type: 'gender', value: 1 },
    { id: 'g-ok-0', type: 'gender', value: 0 },
    { id: 'g-ok-minus-one', type: 'gender', value: -1 },
    { id: 'n-missing', type: 'name' },
    { id: 'n-empty', type: 'name', value: '' },
    { id: 'n-blank', type: 'name', value: '   ' },
    { id: 'n-number', type: 'name', value: 1 },
    { id: 'n-null', type: 'name', value: null },
    { id: 'n-ok', type: 'name', value: ' 王 小明 ' },
  ]));

  const invalidIds = [
    'g-missing',
    'g-two',
    'g-negative-two',
    'g-string',
    'g-null',
    'g-fraction',
    'n-missing',
    'n-empty',
    'n-blank',
    'n-number',
    'n-null',
  ];
  for (const id of invalidIds) {
    assert.equal(errorsFor(errors, id).length, 1, id);
  }
  for (const id of ['g-ok-1', 'g-ok-0', 'g-ok-minus-one', 'n-ok']) {
    assert.equal(errorsFor(errors, id).length, 0, id);
  }
  assert.equal(errors.length, invalidIds.length);
});

test('validateQuery：所有 range 条件必须至少提供 min 或 max 之一', () => {
  const errors = validateQuery(makeSpec([
    { id: 'score', type: 'contest-score', contestId: 1 },
    { id: 'enroll', type: 'enroll-middle' },
    { id: 'level', type: 'ccf-level' },
    { id: 'db', type: 'oierdb-score' },
    { id: 'ccf', type: 'ccf-score' },
  ]));
  assert.deepEqual(errors.map(error => error.conditionId), ['score', 'enroll', 'level', 'db', 'ccf']);
  for (const error of errors) {
    assert.ok(error.message.includes('至少需要'));
    assert.ok(error.message.includes('min'));
    assert.ok(error.message.includes('max'));
  }
});

test('validateQuery：range 的有限性、整数、范围与 min<=max 校验', () => {
  const errors = validateQuery(makeSpec([
    { id: 'score-nan', type: 'contest-score', contestId: 1, min: NaN, max: Infinity },
    { id: 'score-string', type: 'contest-score', contestId: 1, min: '100' },
    { id: 'score-reversed', type: 'contest-score', contestId: 1, min: 10, max: 5 },
    { id: 'score-negative-min', type: 'contest-score', contestId: 1, min: -1 },
    { id: 'score-negative-max', type: 'contest-score', contestId: 1, max: -0.5 },
    { id: 'score-ok', type: 'contest-score', contestId: 1, min: 0, max: 0 },
    { id: 'level-low', type: 'ccf-level', min: -1 },
    { id: 'level-high', type: 'ccf-level', max: 11 },
    { id: 'level-fraction', type: 'ccf-level', min: 5.5 },
    { id: 'level-string', type: 'ccf-level', max: '10' },
    { id: 'level-reversed', type: 'ccf-level', min: 8, max: 7 },
    { id: 'level-ok', type: 'ccf-level', min: 0, max: 10 },
    { id: 'enroll-fraction', type: 'enroll-middle', min: 2020.5 },
    { id: 'enroll-low', type: 'enroll-middle', min: 1899 },
    { id: 'enroll-high', type: 'enroll-middle', max: 2101 },
    { id: 'enroll-nan', type: 'enroll-middle', max: NaN },
    { id: 'enroll-string', type: 'enroll-middle', min: '2020' },
    { id: 'enroll-reversed', type: 'enroll-middle', min: 2022, max: 2021 },
    { id: 'enroll-ok', type: 'enroll-middle', min: 1900, max: 2100 },
    { id: 'db-negative', type: 'oierdb-score', min: -1 },
    { id: 'db-infinity', type: 'oierdb-score', max: Infinity },
    { id: 'db-string', type: 'oierdb-score', min: '0' },
    { id: 'db-reversed', type: 'oierdb-score', min: 10, max: 0 },
    { id: 'db-ok', type: 'oierdb-score', min: 0, max: 0 },
    { id: 'ccf-negative', type: 'ccf-score', max: -0.01 },
    { id: 'ccf-nan', type: 'ccf-score', min: NaN },
    { id: 'ccf-ok', type: 'ccf-score', min: 0 },
  ]));

  const expected = {
    'score-nan': 2,
    'score-string': 1,
    'score-reversed': 1,
    'score-negative-min': 1,
    'score-negative-max': 1,
    'score-ok': 0,
    'level-low': 1,
    'level-high': 1,
    'level-fraction': 1,
    'level-string': 1,
    'level-reversed': 1,
    'level-ok': 0,
    'enroll-fraction': 1,
    'enroll-low': 1,
    'enroll-high': 1,
    'enroll-nan': 1,
    'enroll-string': 1,
    'enroll-reversed': 1,
    'enroll-ok': 0,
    'db-negative': 1,
    'db-infinity': 1,
    'db-string': 1,
    'db-reversed': 1,
    'db-ok': 0,
    'ccf-negative': 1,
    'ccf-nan': 1,
    'ccf-ok': 0,
  };
  for (const [id, count] of Object.entries(expected)) {
    assert.equal(errorsFor(errors, id).length, count, id);
  }
  const expectedTotal = Object.values(expected).reduce((sum, count) => sum + count, 0);
  assert.equal(errors.length, expectedTotal);
  assert.ok(errors.every(error => error.conditionId !== null && error.message.length > 0));
  for (const error of errors) {
    assert.ok(error.message.includes('min') || error.message.includes('max'), error.message);
  }
});

test('validateQuery：atLeast 模式要求 atLeast 为 1..conditions.length 的整数', () => {
  const base = {
    version: 1,
    mode: 'atLeast',
    conditions: [
      { id: 'g', type: 'gender', value: 1 },
      { id: 'p', type: 'province', values: ['浙江'] },
    ],
    sort: { field: 'matches', direction: 'desc' },
  };
  for (const value of [undefined, 0, -1, 1.5, 2.5, '2', null, NaN, Infinity, 3]) {
    const spec = { ...base };
    if (value !== undefined) spec.atLeast = value;
    const errors = validateQuery(spec);
    assert.equal(errors.length, 1, String(value));
    assert.equal(errors[0].conditionId, null);
    assert.ok(errors[0].message.includes('atLeast'));
  }
  assert.deepEqual(validateQuery({ ...base, atLeast: 1 }), []);
  assert.deepEqual(validateQuery({ ...base, atLeast: 2 }), []);

  const emptyAtLeast = validateQuery({ ...base, atLeast: 1, conditions: [] });
  assert.ok(emptyAtLeast.some(error => error.message.includes('至少需要')));
  assert.ok(emptyAtLeast.some(error => error.message.includes('atLeast')));
});

test('validateQuery：一次返回全部可发现的错误，并正确关联 conditionId', () => {
  const errors = validateQuery({
    version: 2,
    mode: 'invalid',
    atLeast: 0,
    sort: { field: 'wrong', direction: 'sideways' },
    conditions: [
      { id: 'dup', type: 'contest-award', contestId: -1, awards: [] },
      { id: 'dup', type: 'contest-rank', contestId: 1, maxRank: 0 },
      { id: '', type: 'gender', value: 9 },
      { id: 'good', type: 'gender', value: 1 },
    ],
  });

  assert.equal(errors.length, 10);
  assert.equal(errors.filter(error => error.conditionId === null).length, 6);
  assert.equal(errorsFor(errors, 'dup').length, 4);
  assert.equal(errorsFor(errors, 'good').length, 0);
  const text = errors.map(error => error.message).join('\n');
  for (const fragment of [
    'version',
    'mode',
    'sort.field',
    'sort.direction',
    '重复',
    'contestId',
    'awards',
    'maxRank',
    'gender',
  ]) {
    assert.ok(text.includes(fragment), fragment);
  }
  assert.ok(errors.every(error => /[\u4e00-\u9fff]/.test(error.message)));
});

test('serializeQuery：校验失败时抛出 Error', () => {
  assert.throws(
    () => serializeQuery({
      version: 2,
      mode: 'all',
      atLeast: 1,
      conditions: [{ id: 'g', type: 'gender', value: 1 }],
      sort: { field: 'matches', direction: 'desc' },
    }),
    /version/
  );
  assert.throws(
    () => serializeQuery(makeSpec([{ id: 'g', type: 'gender', value: 5 }])),
    /gender/
  );
  assert.throws(() => serializeQuery(null), Error);
  assert.throws(() => serializeQuery({ ...makeSpec([]) }), Error);
});

test('serializeQuery/deserializeQuery：全条件、中文与姓名空格的 base64url 往返', () => {
  const spec = {
    version: 1,
    mode: 'atLeast',
    atLeast: 5,
    conditions: [
      { id: 'rt-award', type: 'contest-award', contestId: csp.id, awards: ['金牌', '银牌'] },
      { id: 'rt-score', type: 'contest-score', contestId: csp.id, min: 360, max: 400 },
      { id: 'rt-rank', type: 'contest-rank', contestId: noip.id, maxRank: 20 },
      { id: 'rt-province', type: 'province', values: ['浙江', '四川'] },
      { id: 'rt-school', type: 'school', schoolId: s1.id, schoolName: '甲中学' },
      { id: 'rt-enroll', type: 'enroll-middle', min: 2019, max: 2024 },
      { id: 'rt-gender', type: 'gender', value: -1 },
      { id: 'rt-level', type: 'ccf-level', min: 0, max: 10 },
      { id: 'rt-db', type: 'oierdb-score', min: 0, max: 900.5 },
      { id: 'rt-ccf', type: 'ccf-score', min: 0, max: 500 },
      { id: 'rt-name', type: 'name', value: '  王 小明  ' },
    ],
    sort: { field: 'name', direction: 'asc' },
  };
  assert.deepEqual(validateQuery(spec), []);

  const token = serializeQuery(spec);
  assert.match(token, /^[A-Za-z0-9_-]+$/);
  assert.equal(token.includes('='), false);
  assert.equal(token.includes('+'), false);
  assert.equal(token.includes('/'), false);

  const decodedJson = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
  assert.deepEqual(decodedJson, spec);
  const decodedName = decodedJson.conditions.find(condition => condition.type === 'name');
  assert.equal(decodedName.value, '  王 小明  ');

  const restored = deserializeQuery(token);
  assert.deepEqual(restored, spec);
  assert.deepEqual(validateQuery(restored), []);

  const minimal = makeSpec([{ id: 'g', type: 'gender', value: 0 }], {
    sort: { field: 'matches', direction: 'asc' },
  });
  assert.deepEqual(deserializeQuery(serializeQuery(minimal)), minimal);
});

test('deserializeQuery：非法 token、非字符串与结构不合法均返回 null 且不抛出', () => {
  const spec = makeSpec([{ id: 'g', type: 'gender', value: 1 }]);
  const token = serializeQuery(spec);
  const raw = value => Buffer.from(value, 'utf8').toString('base64url');

  const invalidTokens = [
    '',
    ' ',
    'a',
    'abc',
    '!!!!',
    'e30=',
    `${token}=`,
    'not a token',
    '____',
    '----',
    'e30',
    raw('not json'),
    raw('null'),
    raw('[]'),
    raw('"x"'),
    raw(JSON.stringify({ ...spec, version: 2 })),
    raw(JSON.stringify({ ...spec, conditions: [] })),
    raw(JSON.stringify({ ...spec, conditions: [{ id: 'g', type: 'gender', value: 9 }] })),
    token.slice(0, -1),
    token.slice(0, -2),
    token.slice(0, 4),
  ];
  for (const invalid of invalidTokens) {
    assert.equal(deserializeQuery(invalid), null, `token ${JSON.stringify(invalid)}`);
  }

  for (const value of [undefined, null, 42, true, {}, [], Symbol('token'), () => {}]) {
    assert.equal(deserializeQuery(value), null);
  }
});

test('evaluateQuery：可直接使用 deserializeQuery 还原的查询并得到一致结果', () => {
  const spec = makeSpec([
    { id: 'csp-gold', type: 'contest-award', contestId: csp.id, awards: ['金牌'] },
    { id: 'zhejiang', type: 'province', values: ['浙江'] },
  ], { sort: { field: 'matches', direction: 'desc' } });
  const restored = deserializeQuery(serializeQuery(spec));
  assert.ok(restored);
  const originalResult = evaluateQuery(dataset, spec);
  const restoredResult = evaluateQuery(dataset, restored);
  assert.deepEqual(uids(restoredResult), uids(originalResult));
  assert.deepEqual(uids(restoredResult), [101, 103]);
  assert.deepEqual(restoredResult.conditionStats, originalResult.conditionStats);
});
