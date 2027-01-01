import React from 'react';
import type { QueryResult, QuerySpec } from './engine';
import Icon from './icons';
import {
  MODE_META,
  SORT_OPTIONS,
  compactConditionText,
  describeCondition,
  describeMatchRule,
  formatElapsed,
  formatInteger,
  formatPercent,
} from './model';
import type { DatasetStats, QueryDataIndex } from './model';
import styles from './index.module.less';

interface SummaryPanelProps {
  applied: QuerySpec;
  index: QueryDataIndex;
  result: QueryResult;
  stats: DatasetStats;
  dirty: boolean;
  canRun: boolean;
  onRun: () => void;
  onShare: () => void;
}

const SummaryPanel: React.FC<SummaryPanelProps> = ({
  applied,
  index,
  result,
  stats,
  dirty,
  canRun,
  onRun,
  onShare,
}) => {
  const mode = MODE_META[applied.mode];
  const sortLabel = SORT_OPTIONS.find(option => option.value === applied.sort.field)?.label ?? 'OIerDb 分数';
  const sortDirection = applied.sort.direction === 'desc' ? '降序' : '升序';
  const maxConditionCount = Math.max(1, ...result.conditionStats.map(stat => stat.matchedCount));

  return (
    <aside className={styles.summaryCard} aria-label="查询摘要">
      <div className={styles.summaryGlow} aria-hidden="true" />
      <div className={styles.summaryHeader}>
        <div>
          <div className={styles.darkEyebrow}>QUERY SUMMARY</div>
          <h2 className={styles.summaryTitle}>本次查询</h2>
        </div>
        <span className={`${styles.statusPill} ${dirty ? styles.statusPillDirty : ''}`}>
          <span className={styles.statusDot} />
          {dirty ? '草案待运行' : '结果已同步'}
        </span>
      </div>

      {dirty && (
        <div className={styles.dirtyNotice} role="status">
          <span className={styles.dirtyNoticeIcon}><Icon name="info" size={16} /></span>
          <span>条件有改动，右侧结果仍来自上一次运行。</span>
          <button
            type="button"
            className={styles.dirtyRunButton}
            onClick={onRun}
            disabled={!canRun}
            title={canRun ? '应用当前草案' : '请先补全条件'}
          >
            {canRun ? '立即运行' : '先补全条件'}
            <Icon name="arrow-right" size={14} />
          </button>
        </div>
      )}

      <div className={styles.ruleCard}>
        <span className={styles.ruleCode}>{mode.code}</span>
        <div className={styles.ruleText}>
          <strong>{describeMatchRule(applied)}</strong>
          <small>按 {sortLabel} {sortDirection}</small>
        </div>
      </div>

      <ol className={styles.summaryConditions}>
        {applied.conditions.map((condition, position) => (
          <li key={condition.id}>
            <span className={styles.summaryConditionNumber}>{String(position + 1).padStart(2, '0')}</span>
            <span className={styles.summaryConditionText}>{describeCondition(condition, index)}</span>
          </li>
        ))}
      </ol>

      <div className={styles.summaryDivider} aria-hidden="true" />

      <div className={styles.metricBlock} aria-live="polite">
        <div className={styles.metricMain}>
          <strong>{formatInteger(result.matchedCount)}</strong>
          <span>位选手命中</span>
        </div>
        <div className={styles.metricMeta}>
          <span>
            <b>{formatPercent(result.matchedCount, result.evaluatedCount)}</b>
            命中率
          </span>
          <span>
            <b>{formatElapsed(result.elapsedMs)}</b>
            计算耗时
          </span>
        </div>
      </div>

      <div className={styles.funnelBlock}>
        <div className={styles.funnelHeading}>
          <span>单项命中</span>
          <small>每条条件独立统计，不是顺序叠加</small>
        </div>
        <div className={styles.funnelList}>
          {applied.conditions.map((condition, position) => {
            const count = result.conditionStats[position]?.matchedCount ?? 0;
            const width = count === 0 ? 0 : Math.max(5, (count / maxConditionCount) * 100);
            return (
              <div className={styles.funnelRow} key={condition.id}>
                <div className={styles.funnelLabel}>
                  <span>{position + 1}</span>
                  <span title={describeCondition(condition, index)}>{compactConditionText(condition, index)}</span>
                </div>
                <div className={styles.funnelTrack} aria-hidden="true">
                  <span style={{ width: `${width}%` }} />
                </div>
                <span className={styles.funnelCount}>{formatInteger(count)}</span>
              </div>
            );
          })}
        </div>
        <p className={styles.funnelNote}>
          {applied.mode === 'all'
            ? '「全部满足」时，最终人数不会超过任一条的单项命中数；逐条叠加后的交集以结果列表为准。'
            : `「${mode.label}」下各项会相互补充，最终人数可能大于任何单项命中。`}
        </p>
      </div>

      <button type="button" className={styles.summaryShareButton} onClick={onShare}>
        <Icon name="share" size={17} />
        <span>复制本次查询的分享链接</span>
        <Icon name="arrow-up-right" size={15} className={styles.summaryShareArrow} />
      </button>

      <div className={styles.summaryFoot}>
        <span><span className={styles.liveDot} /> 实时计算</span>
        <span>全库 {formatInteger(stats.oierCount)} 位选手 · {formatInteger(stats.recordCount)} 条记录</span>
      </div>
    </aside>
  );
};

export default SummaryPanel;
