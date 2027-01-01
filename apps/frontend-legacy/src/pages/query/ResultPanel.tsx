import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { QueryEvidence, QueryResult, QueryResultRow, QuerySort, QuerySortField, QuerySpec } from './engine';
import Icon from './icons';
import {
  CONDITION_META,
  MODE_META,
  PAGE_SIZE,
  SORT_OPTIONS,
  compactConditionText,
  describeCondition,
  formatContestName,
  formatInteger,
  formatScore,
  getAwardColor,
  getLatestSchool,
} from './model';
import type { QueryDataIndex } from './model';
import styles from './index.module.less';

interface ResultPanelProps {
  applied: QuerySpec;
  index: QueryDataIndex;
  result: QueryResult;
  page: number;
  onPageChange: (page: number) => void;
  onSortChange: (sort: QuerySort) => void;
  onShare: () => void;
  onExport: (format: 'csv' | 'json') => void;
  onRelax: () => void;
  onReset: () => void;
  onEdit: () => void;
}

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg, #2757e8 0%, #15349f 100%)',
  'linear-gradient(135deg, #0b8a72 0%, #075b4d 100%)',
  'linear-gradient(135deg, #b45b2e 0%, #83411f 100%)',
  'linear-gradient(135deg, #7051cb 0%, #48339f 100%)',
  'linear-gradient(135deg, #b34d6d 0%, #82344f 100%)',
  'linear-gradient(135deg, #2a687b 0%, #194655 100%)',
];

function getAvatarGradient(row: QueryResultRow): string {
  let hash = row.oier.uid * 17;
  for (const char of row.oier.name) hash = (hash * 31 + char.charCodeAt(0)) % 100003;
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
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

function paginationItems(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);

  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach(page => pages.add(page));
  if (current >= total - 2) [total - 3, total - 2, total - 1].forEach(page => pages.add(page));

  const sorted = [...pages].filter(page => page >= 1 && page <= total).sort((a, b) => a - b);
  const items: Array<number | 'ellipsis'> = [];
  let previous = 0;
  for (const page of sorted) {
    if (previous && page - previous > 1) items.push('ellipsis');
    items.push(page);
    previous = page;
  }
  return items;
}

function provinceText(row: QueryResultRow): string {
  const provinces = row.oier.provinces;
  if (!provinces.length) return '省份不详';
  if (provinces.length <= 2) return provinces.join('、');
  return `${provinces.slice(0, 2).join('、')} 等 ${provinces.length} 地`;
}

const ResultPanel: React.FC<ResultPanelProps> = ({
  applied,
  index,
  result,
  page,
  onPageChange,
  onSortChange,
  onShare,
  onExport,
  onRelax,
  onReset,
  onEdit,
}) => {
  const [expandedUid, setExpandedUid] = useState<number | null>(null);
  const totalPages = Math.max(1, Math.ceil(result.matchedCount / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const visibleEnd = Math.min(startIndex + PAGE_SIZE, result.matchedCount);
  const pageRows = result.rows.slice(startIndex, startIndex + PAGE_SIZE);
  const pageNumbers = useMemo(() => paginationItems(safePage, totalPages), [safePage, totalPages]);
  const mode = MODE_META[applied.mode];
  const modeLabel = applied.mode === 'atLeast'
    ? `${mode.label} · ${applied.atLeast}/${applied.conditions.length}`
    : mode.label;

  useEffect(() => {
    setExpandedUid(null);
  }, [applied, safePage]);

  const handleFieldChange = (field: QuerySortField) => {
    onSortChange({
      field,
      direction: field === 'name' ? 'asc' : 'desc',
    });
  };

  const toggleDirection = () => {
    onSortChange({
      field: applied.sort.field,
      direction: applied.sort.direction === 'desc' ? 'asc' : 'desc',
    });
  };

  return (
    <section id="query-results" className={styles.resultsSection} aria-labelledby="query-results-title">
      <div className={styles.resultsHeading}>
        <div>
          <div className={styles.sectionEyebrow}>
            <span>04</span>
            RESULTS
          </div>
          <h2 id="query-results-title" className={styles.resultsTitle}>
            查询结果
            <span className={styles.resultsCountBadge}>
              {formatInteger(result.matchedCount)}
              <small>位</small>
            </span>
          </h2>
        </div>
        <div className={styles.resultActions}>
          <button type="button" className={styles.actionButton} onClick={onShare}>
            <Icon name="share" size={16} />
            <span>分享</span>
          </button>
          <button
            type="button"
            className={styles.actionButton}
            onClick={() => onExport('csv')}
            disabled={!result.matchedCount}
            title="导出当前查询的全部命中结果"
          >
            <Icon name="download" size={16} />
            <span>CSV</span>
          </button>
          <button
            type="button"
            className={styles.actionButton}
            onClick={() => onExport('json')}
            disabled={!result.matchedCount}
            title="导出查询定义与全部命中结果"
          >
            <Icon name="download" size={16} />
            <span>JSON</span>
          </button>
        </div>
      </div>

      <div className={styles.resultsCard}>
        {result.matchedCount > 0
          ? (
              <>
                <div className={styles.resultsToolbar}>
                  <div className={styles.toolbarSummary}>
                    <span className={styles.toolbarMode}>
                      <Icon name="sliders" size={15} />
                      {modeLabel}
                    </span>
                    <span className={styles.toolbarDivider} aria-hidden="true" />
                    <span>{applied.conditions.length} 项条件</span>
                    <span className={styles.toolbarMuted}>· 已评估 {formatInteger(result.evaluatedCount)} 位选手</span>
                  </div>
                  <div className={styles.sortControls}>
                    <label htmlFor="result-sort-field">排序</label>
                    <div className={`${styles.selectWrap} ${styles.selectWrapSmall}`}>
                      <select
                        id="result-sort-field"
                        className={styles.select}
                        value={applied.sort.field}
                        onChange={event => handleFieldChange(event.target.value as QuerySortField)}
                      >
                        {SORT_OPTIONS.map(option => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                      <Icon name="chevron-down" size={14} className={styles.selectChevron} />
                    </div>
                    <button
                      type="button"
                      className={styles.sortDirectionButton}
                      onClick={toggleDirection}
                      aria-label={applied.sort.direction === 'desc' ? '当前降序，点击切换为升序' : '当前升序，点击切换为降序'}
                      title={applied.sort.direction === 'desc' ? '切换为升序' : '切换为降序'}
                    >
                      <Icon name={applied.sort.direction === 'desc' ? 'arrow-down' : 'arrow-up'} size={15} />
                      {applied.sort.direction === 'desc' ? '降序' : '升序'}
                    </button>
                  </div>
                </div>

                <div className={styles.resultsTable} role="table" aria-label="查询结果列表">
                  <div className={styles.tableHead} role="row">
                    <span role="columnheader">#</span>
                    <span role="columnheader">选手</span>
                    <span role="columnheader">命中证据</span>
                    <span role="columnheader">OIerDb 分数</span>
                    <span role="columnheader">CCF 等级</span>
                    <span aria-hidden="true" />
                  </div>
                  <div
                    className={styles.resultRows}
                    key={`${applied.sort.field}-${applied.sort.direction}-${safePage}`}
                  >
                    {pageRows.map((row, position) => {
                      const expanded = expandedUid === row.oier.uid;
                      const evidence = uniqueEvidence(row.evidence);
                      const matchedProfileConditions = applied.conditions.filter(
                        condition => CONDITION_META[condition.type].group === 'profile'
                          && row.matchedConditionIds.includes(condition.id)
                      );
                      const matchedRankContestIds = new Set(
                        applied.conditions.flatMap(condition => (
                          condition.type === 'contest-rank' && row.matchedConditionIds.includes(condition.id)
                            ? [condition.contestId]
                            : []
                        ))
                      );
                      const latestSchool = getLatestSchool(row.oier);
                      return (
                        <div className={styles.resultItem} key={row.oier.uid}>
                          <div
                            className={`${styles.resultRow} ${expanded ? styles.resultRowExpanded : ''}`}
                            role="row"
                          >
                            <span className={styles.rowIndex} role="cell">
                              {String(startIndex + position + 1).padStart(2, '0')}
                            </span>

                            <div className={styles.playerCell} role="cell">
                              <span
                                className={styles.avatar}
                                style={{ background: getAvatarGradient(row) }}
                                aria-hidden="true"
                              >
                                {row.oier.name.slice(0, 1)}
                              </span>
                              <div className={styles.playerInfo}>
                                <div className={styles.playerNameRow}>
                                  <Link to={`/oier/${row.oier.uid}`} className={styles.playerName}>
                                    {row.oier.name}
                                  </Link>
                                  {applied.mode !== 'all' && (
                                    <span
                                      className={styles.matchFraction}
                                      title={`命中 ${row.matchedCount} 项，共 ${applied.conditions.length} 项条件`}
                                    >
                                      <Icon name="check" size={11} strokeWidth={2.4} />
                                      {row.matchedCount}/{applied.conditions.length}
                                    </span>
                                  )}
                                </div>
                                <div className={styles.playerMeta}>
                                  <span>{row.oier.enroll_middle} 级</span>
                                  <span className={styles.metaDot} />
                                  <span>{provinceText(row)}</span>
                                  {latestSchool && latestSchool.name && (
                                    <>
                                      <span className={styles.metaDot} />
                                      <span className={styles.playerSchool} title={latestSchool.name}>
                                        {latestSchool.name}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className={styles.evidenceCell} role="cell">
                              {evidence.map((item, evidenceIndex) => (
                                <span
                                  key={`${item.contestId}-${item.award}-${item.rank}-${evidenceIndex}`}
                                  className={styles.evidenceBadge}
                                  style={{ '--award-color': getAwardColor(item.award) } as React.CSSProperties}
                                  title={`${formatContestName(item.contestName)} · ${item.award}${item.score !== undefined ? ` · ${formatScore(item.score)} 分` : ''} · 第 ${item.rank} 名`}
                                >
                                  <span className={styles.evidenceBadgeTop}>
                                    <span className={styles.evidenceAwardDot} />
                                    <strong>{formatContestName(item.contestName)}</strong>
                                  </span>
                                  <small>
                                    {item.award}
                                    {item.score !== undefined ? ` · ${formatScore(item.score)} 分` : ''}
                                    {matchedRankContestIds.has(item.contestId) ? ` · 第 ${formatInteger(item.rank)} 名` : ''}
                                  </small>
                                </span>
                              ))}
                              {matchedProfileConditions.map(condition => (
                                <span key={condition.id} className={styles.profileTag}>
                                  {compactConditionText(condition, index)}
                                </span>
                              ))}
                            </div>

                            <div className={styles.scoreCell} role="cell">
                              <strong>{formatScore(row.oier.oierdb_score)}</strong>
                              <small>全国 #{formatInteger(row.oier.rank + 1)}</small>
                            </div>

                            <div className={styles.levelCell} role="cell">
                              <span className={styles.levelValue}>
                                {row.oier.ccf_level}
                                <small>级</small>
                              </span>
                              <span className={styles.levelMeter} aria-hidden="true">
                                {Array.from({ length: 10 }, (_, tick) => (
                                  <i
                                    key={tick}
                                    className={tick < row.oier.ccf_level ? styles.levelTickOn : styles.levelTick}
                                  />
                                ))}
                              </span>
                              {row.oier.ccf_score > 0 && (
                                <small className={styles.ccfScore}>CCF {formatScore(row.oier.ccf_score)}</small>
                              )}
                            </div>

                            <button
                              type="button"
                              className={`${styles.expandButton} ${expanded ? styles.expandButtonOpen : ''}`}
                              aria-label={expanded ? `收起 ${row.oier.name} 的命中详情` : `展开 ${row.oier.name} 的命中详情`}
                              aria-expanded={expanded}
                              title={expanded ? '收起详情' : '查看条件判定与成绩证据'}
                              onClick={() => setExpandedUid(expanded ? null : row.oier.uid)}
                            >
                              <Icon name="chevron-down" size={17} />
                            </button>
                          </div>

                          {expanded && (
                            <div className={styles.detailPanel} role="region" aria-label={`${row.oier.name} 的命中详情`}>
                              <div className={styles.detailColumn}>
                                <div className={styles.detailHeading}>
                                  <span>条件判定</span>
                                  <small>{row.matchedCount} / {applied.conditions.length} 项命中</small>
                                </div>
                                <ul className={styles.conditionChecklist}>
                                  {applied.conditions.map((condition, conditionIndex) => {
                                    const matched = row.matchedConditionIds.includes(condition.id);
                                    return (
                                      <li
                                        key={condition.id}
                                        className={matched ? styles.conditionCheckMatched : styles.conditionCheckMissed}
                                      >
                                        <span className={styles.conditionCheckIcon}>
                                          <Icon name={matched ? 'check' : 'close'} size={13} strokeWidth={2.2} />
                                        </span>
                                        <span className={styles.conditionCheckNumber}>
                                          {String(conditionIndex + 1).padStart(2, '0')}
                                        </span>
                                        <span className={styles.conditionCheckText}>
                                          {describeCondition(condition, index)}
                                        </span>
                                        <span className={styles.conditionCheckStatus}>{matched ? '命中' : '未命中'}</span>
                                      </li>
                                    );
                                  })}
                                </ul>
                              </div>

                              <div className={styles.detailColumn}>
                                <div className={styles.detailHeading}>
                                  <span>成绩证据</span>
                                  <small>{evidence.length ? `${evidence.length} 条匹配记录` : '来自选手画像'}</small>
                                </div>
                                {evidence.length > 0
                                  ? (
                                      <div className={styles.evidenceTable}>
                                        <div className={styles.evidenceTableHead}>
                                          <span>比赛</span>
                                          <span>奖项</span>
                                          <span>分数</span>
                                          <span>名次</span>
                                          <span>学校</span>
                                        </div>
                                        {evidence.map((item, evidenceIndex) => (
                                          <div
                                            className={styles.evidenceTableRow}
                                            key={`${item.contestId}-${item.rank}-${evidenceIndex}`}
                                          >
                                            <span>{formatContestName(item.contestName)}</span>
                                            <span>
                                              <i style={{ background: getAwardColor(item.award) }} />
                                              {item.award}
                                            </span>
                                            <span>{item.score !== undefined ? `${formatScore(item.score)} 分` : '—'}</span>
                                            <span>{formatInteger(item.rank)}</span>
                                            <span title={item.schoolName}>{item.schoolName || '—'}</span>
                                          </div>
                                        ))}
                                      </div>
                                    )
                                  : (
                                      <p className={styles.noEvidence}>
                                        这次命中只来自选手画像条件，没有特定的比赛记录作为证据。
                                      </p>
                                    )}
                                <div className={styles.detailFooter}>
                                  <span>
                                    {row.oier.gender !== 0 && applied.conditions.some(condition => condition.type === 'gender')
                                      ? '性别条件已命中；为保护隐私，列表不直接展示性别。'
                                      : `参赛记录共 ${row.oier.records.length} 条，完整档案包含所有比赛与学校信息。`}
                                  </span>
                                  <Link to={`/oier/${row.oier.uid}`} className={styles.detailLink}>
                                    打开完整档案
                                    <Icon name="arrow-up-right" size={14} />
                                  </Link>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className={styles.paginationBar}>
                  <span className={styles.paginationSummary}>
                    第 {formatInteger(startIndex + 1)}–{formatInteger(visibleEnd)} 条
                    <span className={styles.metaDot} />
                    共 {formatInteger(result.matchedCount)} 条
                  </span>
                  <div className={styles.paginationControls}>
                    <button
                      type="button"
                      className={styles.pageButton}
                      disabled={safePage <= 1}
                      onClick={() => onPageChange(safePage - 1)}
                    >
                      <Icon name="chevron-left" size={15} />
                      上一页
                    </button>
                    <div className={styles.pageNumbers}>
                      {pageNumbers.map((item, itemIndex) => item === 'ellipsis'
                        ? <span key={`ellipsis-${itemIndex}`} className={styles.pageEllipsis}>…</span>
                        : (
                            <button
                              key={item}
                              type="button"
                              className={`${styles.pageNumber} ${item === safePage ? styles.pageNumberActive : ''}`}
                              aria-current={item === safePage ? 'page' : undefined}
                              aria-label={`第 ${item} 页`}
                              onClick={() => onPageChange(item)}
                            >
                              {item}
                            </button>
                          ))}
                    </div>
                    <button
                      type="button"
                      className={styles.pageButton}
                      disabled={safePage >= totalPages}
                      onClick={() => onPageChange(safePage + 1)}
                    >
                      下一页
                      <Icon name="chevron-right" size={15} />
                    </button>
                  </div>
                </div>
              </>
            )
          : (
              <div className={styles.emptyState}>
                <div className={styles.emptyGraphic} aria-hidden="true">
                  <span className={styles.emptyRingOuter} />
                  <span className={styles.emptyRingInner} />
                  <span className={styles.emptyCrosshairHorizontal} />
                  <span className={styles.emptyCrosshairVertical} />
                  <span className={styles.emptyCenter}><Icon name="search" size={22} /></span>
                </div>
                <div className={styles.emptyEyebrow}>NO MATCHES / 0 RESULTS</div>
                <h3>这组条件暂时没有交集</h3>
                <p>
                  已评估 {formatInteger(result.evaluatedCount)} 位选手，没有发现满足当前规则的人。
                  可以放宽某条限制，或切换条件之间的关系。
                </p>
                <div className={styles.emptyActions}>
                  {applied.mode !== 'any' && applied.conditions.length > 1 && (
                    <button type="button" className={styles.primaryButton} onClick={onRelax}>
                      改为「任一满足」
                      <Icon name="arrow-right" size={15} />
                    </button>
                  )}
                  <button type="button" className={styles.secondaryButton} onClick={onEdit}>
                    修改条件
                  </button>
                  <button type="button" className={styles.ghostButton} onClick={onReset}>
                    恢复默认示例
                  </button>
                </div>
              </div>
            )}
      </div>
    </section>
  );
};

export default ResultPanel;
