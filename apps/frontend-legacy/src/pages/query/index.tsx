import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useSearchParams } from 'react-router-dom';
import type { OIerDbData } from '@/libs/OIerDb';
import { absoluteUrl, publicUrl } from '@/utils/publicUrl';
import ConditionCard from './ConditionCard';
import {
  deserializeQuery,
  evaluateQuery,
  serializeQuery,
  validateQuery,
} from './engine';
import type {
  QueryCondition,
  QueryEvidence,
  QueryMode,
  QueryResult,
  QuerySort,
  QuerySpec,
} from './engine';
import Icon from './icons';
import {
  CONDITION_GROUPS,
  CONDITION_META,
  MODE_META,
  PAGE_SIZE,
  buildDataIndex,
  cloneCondition,
  createCondition,
  describeCondition,
  formatContestName,
  formatInteger,
  formatScore,
  friendlyValidationMessage,
  getDatasetStats,
  getLatestSchool,
} from './model';
import type { ConditionType, DatasetStats, QueryDataIndex } from './model';
import { buildQueryPresets, getDefaultPreset, queriesEqual } from './presets';
import type { QueryPreset } from './presets';
import ResultPanel from './ResultPanel';
import SummaryPanel from './SummaryPanel';
import styles from './index.module.less';

const MAX_CONDITIONS = 12;
const DEFAULT_SORT: QuerySort = { field: 'oierdb-score', direction: 'desc' };

interface InitialState {
  draft: QuerySpec;
  applied: QuerySpec;
  result: QueryResult;
  page: number;
  presetId: string | null;
  presetCounts: Record<string, number>;
}

function cloneQuery(spec: QuerySpec): QuerySpec {
  return {
    ...spec,
    conditions: spec.conditions.map(condition => cloneCondition(condition, condition.id)),
    sort: { ...spec.sort },
  };
}

function emptyQuery(): QuerySpec {
  return {
    version: 1,
    mode: 'all',
    atLeast: 1,
    conditions: [],
    sort: { ...DEFAULT_SORT },
  };
}

function buildSearchParams(spec: QuerySpec, page: number): URLSearchParams {
  const params = new URLSearchParams();
  params.set('q', serializeQuery(spec));
  if (page > 1) params.set('page', String(page));
  return params;
}

function findPresetId(spec: QuerySpec, presets: QueryPreset[]): string | null {
  return presets.find(preset => queriesEqual(preset.query, spec))?.id ?? null;
}

function isCompatibleQuery(spec: QuerySpec, index: QueryDataIndex): boolean {
  for (const condition of spec.conditions) {
    if (
      (condition.type === 'contest-award' || condition.type === 'contest-score' || condition.type === 'contest-rank')
      && !index.contestsById.has(condition.contestId)
    ) {
      return false;
    }
    if (condition.type === 'school' && !index.sortedSchools.some(school => school.id === condition.schoolId)) {
      return false;
    }
  }
  return true;
}

function createInitialState(
  rawQuery: string | null,
  rawPage: string | null,
  presets: QueryPreset[],
  dataset: OIerDbData,
  index: QueryDataIndex
): InitialState {
  const defaultPreset = getDefaultPreset(presets);
  let applied: QuerySpec | null = null;
  let presetId: string | null = null;

  if (rawQuery) {
    const decoded = deserializeQuery(rawQuery);
    if (decoded && validateQuery(decoded).length === 0 && isCompatibleQuery(decoded, index)) {
      applied = cloneQuery(decoded);
      presetId = findPresetId(applied, presets);
    }
  }

  if (!applied) {
    if (defaultPreset) {
      applied = cloneQuery(defaultPreset.query);
      presetId = defaultPreset.id;
    } else {
      applied = emptyQuery();
    }
  }

  const result = evaluateQuery(dataset, applied);
  const totalPages = Math.max(1, Math.ceil(result.matchedCount / PAGE_SIZE));
  const requestedPage = Number(rawPage);
  const page = Number.isFinite(requestedPage) ? Math.min(Math.max(1, Math.floor(requestedPage)), totalPages) : 1;

  return {
    draft: cloneQuery(applied),
    applied,
    result,
    page,
    presetId,
    presetCounts: presetId ? { [presetId]: result.matchedCount } : {},
  };
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function scrollToId(id: string) {
  window.setTimeout(() => {
    document.getElementById(id)?.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
  }, 60);
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy copy path.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

function csvCell(value: string | number): string {
  const text = String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function downloadFile(content: string, mime: string, filename: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function uniqueEvidence(evidence: QueryEvidence[]): QueryEvidence[] {
  const seen = new Set<string>();
  return evidence.filter((item) => {
    const key = [item.contestId, item.award, item.score ?? '', item.rank, item.schoolId].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function exportTimestamp(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}

const AdvancedQuery: React.FC = () => {
  const dataset = window.OIerDb;
  const [searchParams, setSearchParams] = useSearchParams();

  const index = useMemo(() => buildDataIndex(dataset), [dataset]);
  const presets = useMemo(() => buildQueryPresets(dataset, index), [dataset, index]);
  const stats = useMemo<DatasetStats>(() => getDatasetStats(dataset), [dataset]);
  const contestYearRange = useMemo(() => {
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const contest of dataset.contests) {
      min = Math.min(min, contest.year);
      max = Math.max(max, contest.year);
    }
    return Number.isFinite(min) ? `${min}–${max}` : '';
  }, [dataset]);

  const [initial] = useState<InitialState>(() =>
    createInitialState(searchParams.get('q'), searchParams.get('page'), presets, dataset, index)
  );
  const [draft, setDraft] = useState<QuerySpec>(initial.draft);
  const [applied, setApplied] = useState<QuerySpec>(initial.applied);
  const [result, setResult] = useState<QueryResult>(initial.result);
  const [page, setPage] = useState(initial.page);
  const [activePresetId, setActivePresetId] = useState<string | null>(initial.presetId);
  const [presetCounts, setPresetCounts] = useState<Record<string, number>>(initial.presetCounts);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const runRef = useRef<() => void>(() => {});

  const syncUrl = useCallback((spec: QuerySpec, nextPage: number, replace = true) => {
    setSearchParams(buildSearchParams(spec, nextPage), { replace });
  }, [setSearchParams]);

  const showToast = useCallback((message: string) => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
  }, []);

  // Put the initial, validated query into the address bar so it can be shared or reloaded.
  useEffect(() => {
    syncUrl(initial.applied, initial.page, true);
  }, [initial, syncUrl]);

  // Fill in preset hit counts in the background, one per tick, to keep first paint responsive.
  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    const pending = presets.filter(preset => initial.presetCounts[preset.id] === undefined);
    let cursor = 0;

    const step = () => {
      if (cancelled || cursor >= pending.length) return;
      const preset = pending[cursor];
      cursor += 1;
      const count = evaluateQuery(dataset, preset.query).matchedCount;
      if (cancelled) return;
      setPresetCounts(previous => ({ ...previous, [preset.id]: count }));
      timer = window.setTimeout(step, 36);
    };

    if (pending.length) timer = window.setTimeout(step, 180);
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [dataset, initial.presetCounts, presets]);

  const validationErrors = useMemo(() => validateQuery(draft), [draft]);
  const errorsByCondition = useMemo(() => {
    const map: Record<string, string[]> = {};
    const typeById = new Map(draft.conditions.map(condition => [condition.id, condition.type]));
    for (const error of validationErrors) {
      if (!error.conditionId) continue;
      if (!map[error.conditionId]) map[error.conditionId] = [];
      const friendly = friendlyValidationMessage(error.message, typeById.get(error.conditionId));
      if (!map[error.conditionId].includes(friendly)) map[error.conditionId].push(friendly);
    }
    return map;
  }, [draft.conditions, validationErrors]);
  const rootErrors = useMemo(
    () => validationErrors.filter(error => !error.conditionId).map(error => friendlyValidationMessage(error.message)),
    [validationErrors]
  );
  const draftValid = validationErrors.length === 0 && draft.conditions.length > 0;
  const dirty = !queriesEqual(draft, applied);
  const conditionErrorCount = Object.keys(errorsByCondition).length;

  const scrollToBuilder = () => scrollToId('query-builder');
  const scrollToResults = () => scrollToId('query-results');
  const scrollToPalette = () => scrollToId('condition-palette');

  const handleConditionChange = (next: QueryCondition) => {
    setDraft(previous => ({
      ...previous,
      conditions: previous.conditions.map(condition => (condition.id === next.id ? next : condition)),
    }));
    setActivePresetId(null);
  };

  const handleAddCondition = (type: ConditionType) => {
    if (draft.conditions.length >= MAX_CONDITIONS) {
      showToast(`最多添加 ${MAX_CONDITIONS} 条条件；可以先合并或删除部分条件`);
      return;
    }
    const condition = createCondition(type, index);
    setDraft((previous) => {
      const conditions = [...previous.conditions, condition];
      const atLeast = previous.mode === 'atLeast'
        ? Math.min(Math.max(1, previous.atLeast), conditions.length)
        : previous.atLeast;
      return { ...previous, conditions, atLeast };
    });
    setActivePresetId(null);
    scrollToId(`condition-${condition.id}`);
  };

  const handleDuplicateCondition = (source: QueryCondition) => {
    if (draft.conditions.length >= MAX_CONDITIONS) {
      showToast(`最多添加 ${MAX_CONDITIONS} 条条件；可以先合并或删除部分条件`);
      return;
    }
    const clone = cloneCondition(source);
    setDraft((previous) => {
      const sourceIndex = previous.conditions.findIndex(condition => condition.id === source.id);
      const conditions = [...previous.conditions];
      conditions.splice(sourceIndex >= 0 ? sourceIndex + 1 : conditions.length, 0, clone);
      return { ...previous, conditions };
    });
    setActivePresetId(null);
    scrollToId(`condition-${clone.id}`);
  };

  const handleRemoveCondition = (id: string) => {
    setDraft((previous) => {
      const conditions = previous.conditions.filter(condition => condition.id !== id);
      return {
        ...previous,
        conditions,
        atLeast: Math.min(Math.max(1, previous.atLeast), Math.max(1, conditions.length)),
      };
    });
    setActivePresetId(null);
  };

  const handleModeChange = (mode: QueryMode) => {
    setDraft((previous) => {
      const max = Math.max(1, previous.conditions.length);
      let atLeast = previous.atLeast;
      if (mode === 'atLeast') {
        atLeast = previous.mode !== 'atLeast' && previous.conditions.length > 1
          ? Math.min(2, max)
          : Math.min(Math.max(1, atLeast), max);
      }
      return { ...previous, mode, atLeast };
    });
    setActivePresetId(null);
  };

  const handleAtLeastChange = (delta: number) => {
    setDraft((previous) => {
      const max = Math.max(1, previous.conditions.length);
      return {
        ...previous,
        atLeast: Math.min(max, Math.max(1, previous.atLeast + delta)),
      };
    });
    setActivePresetId(null);
  };

  const handleClearConditions = () => {
    setDraft(previous => ({ ...previous, conditions: [], atLeast: 1 }));
    setActivePresetId(null);
  };

  const applyPreset = (preset: QueryPreset, afterScroll: 'builder' | 'results' | null = null) => {
    const next = cloneQuery(preset.query);
    const nextResult = evaluateQuery(dataset, next);
    setDraft(cloneQuery(next));
    setApplied(next);
    setResult(nextResult);
    setPage(1);
    setActivePresetId(preset.id);
    syncUrl(next, 1, true);
    if (afterScroll === 'results') scrollToResults();
    if (afterScroll === 'builder') scrollToBuilder();
  };

  const handleRun = () => {
    if (!draftValid) {
      const firstInvalid = Object.keys(errorsByCondition)[0];
      if (firstInvalid) scrollToId(`condition-${firstInvalid}`);
      else scrollToBuilder();
      showToast(rootErrors[0] ?? '还有条件未补全，请检查高亮提示');
      return;
    }

    const next = cloneQuery(draft);
    const nextResult = evaluateQuery(dataset, next);
    setApplied(next);
    setResult(nextResult);
    setPage(1);
    setActivePresetId(findPresetId(next, presets));
    syncUrl(next, 1, true);
    scrollToResults();
  };

  runRef.current = handleRun;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        runRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleReset = (afterScroll: 'results' | null = null) => {
    const defaultPreset = getDefaultPreset(presets);
    if (defaultPreset) {
      applyPreset(defaultPreset, afterScroll);
    }
  };

  const handleRelax = () => {
    const next: QuerySpec = { ...cloneQuery(applied), mode: 'any', atLeast: 1 };
    const nextResult = evaluateQuery(dataset, next);
    setDraft(cloneQuery(next));
    setApplied(next);
    setResult(nextResult);
    setPage(1);
    setActivePresetId(null);
    syncUrl(next, 1, true);
    showToast('已放宽为「任一满足」，结果已更新');
  };

  const handlePageChange = (requestedPage: number) => {
    const totalPages = Math.max(1, Math.ceil(result.matchedCount / PAGE_SIZE));
    const nextPage = Math.min(totalPages, Math.max(1, requestedPage));
    if (nextPage === page) return;
    setPage(nextPage);
    syncUrl(applied, nextPage, false);
    scrollToResults();
  };

  const handleSortChange = (sort: QuerySort) => {
    const nextApplied: QuerySpec = { ...cloneQuery(applied), sort: { ...sort } };
    const nextResult = evaluateQuery(dataset, nextApplied);
    setApplied(nextApplied);
    setResult(nextResult);
    setDraft(previous => ({ ...previous, sort: { ...sort } }));
    setPage(1);
    setActivePresetId(previous => (
      previous && presets.some(preset => preset.id === previous && queriesEqual(preset.query, nextApplied))
        ? previous
        : null
    ));
    syncUrl(nextApplied, 1, true);
  };

  const handleShare = async () => {
    const url = new URL(window.location.href);
    url.search = buildSearchParams(applied, 1).toString();
    url.hash = '';
    const copied = await copyText(url.toString());
    showToast(copied ? '分享链接已复制，打开即可复现这次查询' : '复制失败，请手动复制地址栏中的链接');
  };

  const handleExport = (format: 'csv' | 'json') => {
    const timestamp = exportTimestamp();

    if (format === 'csv') {
      const headers = [
        '序号',
        '姓名',
        'OIerDb 分数',
        'OIerDb 全国排名',
        'CCF 等级',
        'CCF 分数',
        '初中入学年份',
        '省份',
        '最近学校',
        '命中条件数',
        '命中条件',
        '成绩证据',
        '档案链接',
      ];
      const lines = result.rows.map((row, rowIndex) => {
        const matchedConditions = applied.conditions
          .filter(condition => row.matchedConditionIds.includes(condition.id))
          .map(condition => describeCondition(condition, index));
        const evidence = uniqueEvidence(row.evidence)
          .map((item) => {
            const score = item.score !== undefined ? ` ${formatScore(item.score)}分` : '';
            return `${formatContestName(item.contestName)} ${item.award}${score} 第${item.rank}名 @${item.schoolName}`;
          })
          .join(' | ');
        const latestSchool = getLatestSchool(row.oier);
        return [
          rowIndex + 1,
          row.oier.name,
          row.oier.oierdb_score,
          row.oier.rank + 1,
          row.oier.ccf_level,
          row.oier.ccf_score,
          row.oier.enroll_middle,
          row.oier.provinces.join('/'),
          latestSchool?.name ?? '',
          row.matchedCount,
          matchedConditions.join('；'),
          evidence,
          absoluteUrl(`oier/${row.oier.uid}`),
        ].map(csvCell).join(',');
      });
      downloadFile(
        `\uFEFF${[headers.map(csvCell).join(','), ...lines].join('\r\n')}`,
        'text/csv;charset=utf-8',
        `oierdb-query-${timestamp}.csv`
      );
      showToast(`已导出 ${formatInteger(result.matchedCount)} 条结果为 CSV`);
      return;
    }

    const payload = {
      exportedAt: new Date().toISOString(),
      query: applied,
      summary: {
        evaluatedCount: result.evaluatedCount,
        matchedCount: result.matchedCount,
        elapsedMs: result.elapsedMs,
        conditionStats: result.conditionStats,
      },
      results: result.rows.map((row, rowIndex) => {
        const latestSchool = getLatestSchool(row.oier);
        return {
          index: rowIndex + 1,
          uid: row.oier.uid,
          name: row.oier.name,
          oierdbScore: row.oier.oierdb_score,
          nationalRank: row.oier.rank + 1,
          ccfLevel: row.oier.ccf_level,
          ccfScore: row.oier.ccf_score,
          enrollMiddle: row.oier.enroll_middle,
          provinces: row.oier.provinces,
          latestSchool: latestSchool?.name ?? null,
          matchedCount: row.matchedCount,
          matchedConditionIds: row.matchedConditionIds,
          evidence: uniqueEvidence(row.evidence),
          profileUrl: absoluteUrl(`oier/${row.oier.uid}`),
        };
      }),
    };
    downloadFile(
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
      `oierdb-query-${timestamp}.json`
    );
    showToast(`已导出 ${formatInteger(result.matchedCount)} 条结果为 JSON`);
  };

  return (
    <div className={styles.page}>
      <Helmet>
        <title>高级查询</title>
        <meta
          name="description"
          content="OIerDb 高级查询：组合多场比赛的奖项、分数、名次及选手画像条件，支持全部满足、任一满足与至少 N 项，并展示每条结果的命中证据。"
        />
      </Helmet>

      <section className={styles.hero} aria-labelledby="query-hero-title">
        <div className={styles.heroGrid} aria-hidden="true" />
        <div className={styles.heroOrb} aria-hidden="true" />
        <div className={styles.heroContent}>
          <div className={styles.heroEyebrow}>
            <span className={styles.heroLogo}><img src={publicUrl('logo.png')} alt="" /></span>
            <span>OIERDB</span>
            <span className={styles.heroEyebrowSlash}>/</span>
            <span>QUERY STUDIO</span>
            <span className={styles.heroNew}>高级查询</span>
          </div>
          <h1 id="query-hero-title" className={styles.heroTitle}>
            <span>把条件，</span>
            <em>写成答案。</em>
          </h1>
          <p className={styles.heroLead}>
            同时筛选多场比赛的奖项、分数与名次，再叠加省份、学校、入学年份等画像条件。
            <br className={styles.heroLeadBreak} />
            让每一次命中，都有据可查。
          </p>
          <div className={styles.heroActions}>
            <button type="button" className={styles.heroPrimary} onClick={scrollToBuilder}>
              开始构建条件
              <Icon name="arrow-down" size={16} />
            </button>
            <Link to="/query/code" className={styles.heroGhost}>
              <Icon name="code" size={16} />
              代码模式
              <Icon name="arrow-up-right" size={14} />
            </Link>
          </div>
        </div>
        <div className={styles.heroPanel} aria-label="当前数据概览">
          <div className={styles.heroPanelTop}>
            <span className={styles.liveLabel}><span className={styles.liveDot} /> 数据已就绪</span>
            <span className={styles.heroPanelCode}>DATA / {contestYearRange}</span>
          </div>
          <div className={styles.heroStatsGrid}>
            <div className={styles.heroStat}>
              <strong>{formatInteger(stats.oierCount)}</strong>
              <span>位选手档案</span>
            </div>
            <div className={styles.heroStat}>
              <strong>{formatInteger(stats.contestCount)}</strong>
              <span>场比赛</span>
            </div>
            <div className={styles.heroStat}>
              <strong>{formatInteger(stats.recordCount)}</strong>
              <span>条获奖与成绩记录</span>
            </div>
            <div className={styles.heroStat}>
              <strong>{formatInteger(stats.schoolCount)}</strong>
              <span>所学校</span>
            </div>
          </div>
          <div className={styles.heroPanelFoot}>
            <Icon name="sparkles" size={14} />
            所有计算均在浏览器本地完成，条件与证据一一对应
          </div>
        </div>
      </section>

      <section className={styles.presetsSection} aria-labelledby="query-presets-title">
        <div className={styles.presetsHeading}>
          <div>
            <div className={styles.sectionEyebrow}><span>01</span> START HERE</div>
            <h2 id="query-presets-title" className={styles.sectionTitle}>从模板开始</h2>
          </div>
          <p>挑一个已经调好的查询，直接看结果；也可以载入后继续修改每一条条件。</p>
        </div>
        <div className={styles.presetGrid}>
          {presets.map((preset, presetIndex) => {
            const active = activePresetId === preset.id;
            const count = presetCounts[preset.id];
            return (
              <button
                key={preset.id}
                type="button"
                className={`${styles.presetCard} ${active ? styles.presetCardActive : ''}`}
                data-accent={preset.accent}
                aria-pressed={active}
                onClick={() => applyPreset(preset)}
              >
                <span className={styles.presetTop}>
                  <span className={styles.presetIndex}>{String(presetIndex + 1).padStart(2, '0')}</span>
                  <span className={styles.presetKicker}>{preset.kicker}</span>
                  <span className={styles.presetIcon}><Icon name={preset.icon} size={18} /></span>
                </span>
                <span className={styles.presetTitleRow}>
                  <strong className={styles.presetTitle}>{preset.title}</strong>
                  {active && <span className={styles.presetActiveMark}><Icon name="check" size={11} strokeWidth={2.6} /></span>}
                </span>
                <span className={styles.presetDescription}>{preset.description}</span>
                <span className={styles.presetFoot}>
                  <span className={styles.presetCount}>
                    {count === undefined ? '统计中…' : <><strong>{formatInteger(count)}</strong> 位命中</>}
                  </span>
                  <span className={styles.presetArrow}><Icon name="arrow-up-right" size={16} /></span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section id="query-builder" className={styles.workspace} aria-label="查询构建器">
        <div className={styles.editorCard}>
          <header className={styles.editorHeader}>
            <div>
              <div className={styles.sectionEyebrow}><span>02</span> QUERY BUILDER</div>
              <h2 className={styles.sectionTitle}>
                查询条件
                <span className={styles.conditionCountBadge}>{draft.conditions.length} 条</span>
              </h2>
            </div>
            <div className={styles.editorHeaderActions}>
              <span className={styles.editorDraftState}>
                {dirty ? <><span className={styles.draftDot} />草案待运行</> : <><Icon name="check" size={13} strokeWidth={2.3} />已应用</>}
              </span>
              <button
                type="button"
                className={styles.textButton}
                onClick={handleClearConditions}
                disabled={!draft.conditions.length}
                title="清空当前条件草稿，结果暂不更新"
              >
                清空
              </button>
            </div>
          </header>

          <div className={styles.modePanel}>
            <div className={styles.modeLabel}>
              <span className={styles.modeIcon}><Icon name="sliders" size={18} /></span>
              <div>
                <strong>条件之间的关系</strong>
                <small>决定哪些条件必须同时成立</small>
              </div>
            </div>
            <div className={styles.modeControl} role="group" aria-label="条件匹配方式">
              {(['all', 'any', 'atLeast'] as QueryMode[]).map(modeValue => (
                <button
                  key={modeValue}
                  type="button"
                  className={`${styles.modeButton} ${draft.mode === modeValue ? styles.modeButtonActive : ''}`}
                  aria-pressed={draft.mode === modeValue}
                  onClick={() => handleModeChange(modeValue)}
                >
                  <span className={styles.modeButtonLabel}>{MODE_META[modeValue].label}</span>
                  <span className={styles.modeButtonCode}>{MODE_META[modeValue].code}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={styles.modeHint}>
            <span>{MODE_META[draft.mode].description}</span>
            {draft.mode === 'atLeast' && (
              <div className={styles.atLeastControl}>
                <span>至少满足</span>
                <button
                  type="button"
                  className={styles.stepperButton}
                  aria-label="减少至少满足的项数"
                  disabled={draft.atLeast <= 1}
                  onClick={() => handleAtLeastChange(-1)}
                >
                  <Icon name="minus" size={12} />
                </button>
                <strong aria-live="polite">{draft.atLeast}</strong>
                <button
                  type="button"
                  className={styles.stepperButton}
                  aria-label="增加至少满足的项数"
                  disabled={draft.atLeast >= Math.max(1, draft.conditions.length)}
                  onClick={() => handleAtLeastChange(1)}
                >
                  <Icon name="plus" size={12} />
                </button>
                <span>项 <small>共 {draft.conditions.length} 项</small></span>
              </div>
            )}
          </div>

          <div className={styles.conditionList}>
            {draft.conditions.map((condition, conditionIndex) => (
              <ConditionCard
                key={condition.id}
                condition={condition}
                position={conditionIndex}
                index={index}
                errors={errorsByCondition[condition.id] ?? []}
                onChange={handleConditionChange}
                onRemove={() => handleRemoveCondition(condition.id)}
                onDuplicate={handleDuplicateCondition}
              />
            ))}
            {draft.conditions.length === 0 && (
              <div className={styles.noConditions}>
                <span className={styles.noConditionsIcon}><Icon name="filter" size={22} /></span>
                <div>
                  <strong>还没有条件</strong>
                  <p>从下面的条件面板添加一条约束，或先在上方模板里选一个起点。</p>
                </div>
                <button type="button" className={styles.noConditionsButton} onClick={scrollToPalette}>
                  从面板添加
                  <Icon name="arrow-down" size={14} />
                </button>
              </div>
            )}
          </div>

          <div id="condition-palette" className={styles.palette}>
            <div className={styles.paletteHeader}>
              <div>
                <strong className={styles.paletteTitle}>添加条件</strong>
                <span className={styles.paletteHint}>比赛表现来自参赛记录，选手画像直接匹配档案</span>
              </div>
              <span className={styles.paletteCount}>{draft.conditions.length} / {MAX_CONDITIONS}</span>
            </div>
            {CONDITION_GROUPS.map(group => (
              <div className={styles.paletteGroup} key={group.key}>
                <div className={styles.paletteGroupLabel}>
                  <span className={`${styles.groupDot} ${group.key === 'contest' ? styles.groupDotContest : styles.groupDotProfile}`} />
                  <div>
                    <strong>{group.title}</strong>
                    <small>{group.description}</small>
                  </div>
                </div>
                <div className={styles.paletteItems}>
                  {group.types.map(type => (
                    <button
                      key={type}
                      type="button"
                      className={styles.paletteItem}
                      data-group={group.key}
                      title={CONDITION_META[type].hint}
                      onClick={() => handleAddCondition(type)}
                    >
                      <Icon name={CONDITION_META[type].icon} size={15} />
                      <span>{CONDITION_META[type].label}</span>
                      <Icon name="plus" size={12} className={styles.palettePlus} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <footer className={styles.editorFooter}>
            <div className={styles.editorFooterStatus} role="status">
              {validationErrors.length > 0
                ? (
                    <span className={styles.statusWarning}>
                      <Icon name="info" size={15} />
                      {conditionErrorCount > 0
                        ? `${conditionErrorCount} 条条件需要补全${rootErrors.length ? `；${rootErrors[0]}` : ''}`
                        : rootErrors[0] ?? '请检查条件设置'}
                    </span>
                  )
                : dirty
                  ? (
                      <span className={styles.statusDirty}><span className={styles.draftDot} />有未应用的修改</span>
                    )
                  : (
                      <span className={styles.statusOk}><Icon name="check" size={14} strokeWidth={2.3} />条件已应用</span>
                    )}
              <span className={styles.shortcutHint}>Ctrl / ⌘ + Enter 运行</span>
            </div>
            <div className={styles.editorFooterActions}>
              <button type="button" className={styles.secondaryButton} onClick={() => handleReset()}>
                <Icon name="rotate" size={15} />
                恢复默认
              </button>
              <button
                type="button"
                className={styles.runButton}
                onClick={handleRun}
                disabled={!draftValid}
                title={draftValid ? '按当前条件重新计算（Ctrl / ⌘ + Enter）' : '请先补全条件'}
              >
                <Icon name="sparkles" size={16} />
                执行查询
                <span className={styles.runButtonKey}>↵</span>
              </button>
            </div>
          </footer>
        </div>

        <SummaryPanel
          applied={applied}
          index={index}
          result={result}
          stats={stats}
          dirty={dirty}
          canRun={draftValid}
          onRun={handleRun}
          onShare={handleShare}
        />
      </section>

      <ResultPanel
        applied={applied}
        index={index}
        result={result}
        page={page}
        onPageChange={handlePageChange}
        onSortChange={handleSortChange}
        onShare={handleShare}
        onExport={handleExport}
        onRelax={handleRelax}
        onReset={() => handleReset('results')}
        onEdit={scrollToBuilder}
      />

      <section className={styles.notesSection} aria-labelledby="query-notes-title">
        <div className={styles.notesHeading}>
          <div>
            <div className={styles.sectionEyebrow}><span>05</span> HOW TO READ</div>
            <h2 id="query-notes-title" className={styles.sectionTitle}>读懂一次查询</h2>
          </div>
          <p>条件怎么算命中、规则怎么组合、证据从哪里来——在开始筛选之前，先把这几件事说清楚。</p>
        </div>
        <div className={styles.notesGrid}>
          <article className={styles.noteCard}>
            <span className={styles.noteLetter}>A</span>
            <h3>一条条件，一次取证</h3>
            <p>
              奖项、分数和名次条件都会在选手的参赛记录中查找：只要有任意一条记录满足，这条条件就算命中。
              同一条件命中多条记录时，它们都会作为证据保留下来。
            </p>
          </article>
          <article className={styles.noteCard}>
            <span className={styles.noteLetter}>B</span>
            <h3>三种组合方式</h3>
            <p>
              <b>全部满足</b>要求每条都命中；<b>任一满足</b>只要一条成立；<b>至少 N 项</b>在多重经历之间取平衡。
              在非「全部满足」模式下，每个人会显示命中的条件数，如 3/5。
            </p>
          </article>
          <article className={styles.noteCard}>
            <span className={styles.noteLetter}>C</span>
            <h3>单项命中不是顺序漏斗</h3>
            <p>
              右侧的「单项命中」是每条条件在全体选手中<b>独立统计</b>的人数，不代表逐条叠加后的交集。
              最终命中人数与每个人的证据，以结果列表为准。
            </p>
          </article>
          <aside className={styles.codeAside}>
            <div className={styles.codeAsideIcon}><Icon name="code" size={20} /></div>
            <div>
              <div className={styles.codeAsideKicker}>FOR POWER USERS</div>
              <h3>还是习惯写代码？</h3>
              <p>旧版 JavaScript 过滤器仍然保留，可以读取完整 OIerDb 对象，做任意自定义筛选。</p>
              <Link to="/query/code" className={styles.codeAsideLink}>
                打开代码模式
                <Icon name="arrow-right" size={15} />
              </Link>
            </div>
          </aside>
        </div>
        <div className={styles.pageFootnote}>
          <span><Icon name="info" size={14} /> 数据来自 OIerDb 当前数据集；选手性别仅参与筛选，不在结果与导出中直接展示。</span>
          <a href="https://github.com/OIerDb-ng/OIerDb" target="_blank" rel="noreferrer noopener">
            OIerDb 开源项目
            <Icon name="arrow-up-right" size={13} />
          </a>
        </div>
      </section>

      {toast && (
        <div className={styles.toast} role="status" aria-live="polite">
          <span className={styles.toastIcon}><Icon name="check" size={14} strokeWidth={2.4} /></span>
          {toast}
        </div>
      )}
    </div>
  );
};

export default AdvancedQuery;
