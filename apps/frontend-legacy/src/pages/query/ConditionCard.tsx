import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { School } from '@/libs/OIerDb';
import type { QueryCondition } from './engine';
import Icon from './icons';
import {
  CONDITION_META,
  GENDER_LABELS,
  formatContestName,
  formatInteger,
  formatScore,
  getContestAwards,
  getContestStats,
  getAwardColor,
  updateAwardContest,
} from './model';
import type { QueryDataIndex } from './model';
import styles from './index.module.less';

interface ConditionCardProps {
  condition: QueryCondition;
  position: number;
  index: QueryDataIndex;
  errors: string[];
  onChange: (condition: QueryCondition) => void;
  onRemove: () => void;
  onDuplicate: (condition: QueryCondition) => void;
}

function useOutsideDismiss(
  open: boolean,
  onClose: () => void,
  rootRef: React.RefObject<HTMLDivElement>
) {
  useEffect(() => {
    if (!open) return undefined;
    const handlePointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onClose();
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose, rootRef]);
}

interface ContestSelectProps {
  id: string;
  value: number;
  index: QueryDataIndex;
  onChange: (contestId: number) => void;
}

const ContestSelect: React.FC<ContestSelectProps> = ({ id, value, index, onChange }) => {
  const groups = useMemo(() => {
    const byYear = new Map<number, typeof index.sortedContests>();
    for (const contest of index.sortedContests) {
      const list = byYear.get(contest.year);
      if (list) list.push(contest);
      else byYear.set(contest.year, [contest]);
    }
    return [...byYear.entries()];
  }, [index.sortedContests]);

  return (
    <div className={styles.selectWrap}>
      <select
        id={id}
        className={styles.select}
        value={value}
        onChange={event => onChange(Number(event.target.value))}
      >
        {groups.map(([year, contests]) => (
          <optgroup key={year} label={`${year} 年`}>
            {contests.map(contest => (
              <option key={contest.id} value={contest.id}>
                {formatContestName(contest.name)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <Icon name="chevron-down" size={15} className={styles.selectChevron} />
    </div>
  );
};

interface ScoreRangeFieldsProps {
  idPrefix: string;
  min: number | undefined;
  max: number | undefined;
  onChange: (min: number | undefined, max: number | undefined) => void;
  lowLabel?: string;
  highLabel?: string;
  unit?: string;
  step?: 'any' | number;
}

function parseNumberInput(raw: string): number | undefined {
  if (raw.trim() === '') return undefined;
  const value = Number(raw);
  return Number.isFinite(value) ? value : undefined;
}

const ScoreRangeFields: React.FC<ScoreRangeFieldsProps> = ({
  idPrefix,
  min,
  max,
  onChange,
  lowLabel = '最低',
  highLabel = '最高',
  unit = '分',
  step = 'any',
}) => (
  <div className={styles.rangeRow}>
    <div className={styles.field}>
      <label className={styles.fieldLabel} htmlFor={`${idPrefix}-min`}>{lowLabel}</label>
      <div className={styles.inputAffix}>
        <input
          id={`${idPrefix}-min`}
          className={styles.textInput}
          type="number"
          inputMode="decimal"
          min={0}
          step={step}
          placeholder="不限"
          value={min ?? ''}
          onChange={event => onChange(parseNumberInput(event.target.value), max)}
        />
        <span>{unit}</span>
      </div>
    </div>
    <span className={styles.rangeDash} aria-hidden="true">—</span>
    <div className={styles.field}>
      <label className={styles.fieldLabel} htmlFor={`${idPrefix}-max`}>{highLabel}</label>
      <div className={styles.inputAffix}>
        <input
          id={`${idPrefix}-max`}
          className={styles.textInput}
          type="number"
          inputMode="decimal"
          min={0}
          step={step}
          placeholder="不限"
          value={max ?? ''}
          onChange={event => onChange(min, parseNumberInput(event.target.value))}
        />
        <span>{unit}</span>
      </div>
    </div>
  </div>
);

interface ProvincePickerProps {
  id: string;
  values: string[];
  options: string[];
  onChange: (values: string[]) => void;
}

const ProvincePicker: React.FC<ProvincePickerProps> = ({ id, values, options, onChange }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useOutsideDismiss(open, () => setOpen(false), rootRef);

  const summary = values.length > 3
    ? `${values.slice(0, 3).join('、')} 等 ${values.length} 个省份`
    : values.join('、');

  const toggleValue = (province: string) => {
    onChange(values.includes(province) ? values.filter(value => value !== province) : [...values, province]);
  };

  return (
    <div className={styles.popoverRoot} ref={rootRef}>
      <button
        id={id}
        type="button"
        className={`${styles.pickerTrigger} ${open ? styles.pickerTriggerOpen : ''}`}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen(previous => !previous)}
      >
        <span className={values.length ? '' : styles.placeholderText}>
          {summary || '选择省份，可多选'}
        </span>
        <Icon name="chevron-down" size={15} />
      </button>
      {open && (
        <div className={styles.popoverPanel}>
          <div className={styles.popoverHeader}>
            <span>选择省份 · 可多选</span>
            <button
              type="button"
              className={styles.textButton}
              onClick={() => onChange([])}
              disabled={!values.length}
            >
              清空
            </button>
          </div>
          <div className={styles.provinceGrid} role="listbox" aria-multiselectable="true" aria-label="省份">
            {options.map((province) => {
              const selected = values.includes(province);
              return (
                <button
                  key={province}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`${styles.provinceOption} ${selected ? styles.provinceOptionSelected : ''}`}
                  onClick={() => toggleValue(province)}
                >
                  <span className={styles.optionCheck}>{selected && <Icon name="check" size={12} strokeWidth={2.4} />}</span>
                  {province}
                </button>
              );
            })}
          </div>
          <div className={styles.popoverFooter}>已选 {values.length} 个省份 · 点击空白处收起</div>
        </div>
      )}
    </div>
  );
};

interface SchoolPickerProps {
  id: string;
  schoolId: number;
  schoolName: string;
  index: QueryDataIndex;
  onChange: (schoolId: number, schoolName: string) => void;
}

const SchoolPicker: React.FC<SchoolPickerProps> = ({ id, schoolId, schoolName, index, onChange }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  useOutsideDismiss(open, () => setOpen(false), rootRef);

  const selectedSchool = useMemo(
    () => index.sortedSchools.find(school => school.id === schoolId),
    [index.sortedSchools, schoolId]
  );

  const results = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return index.sortedSchools.slice(0, 10);
    const matched: School[] = [];
    for (const school of index.sortedSchools) {
      if (
        school.name.toLowerCase().includes(keyword)
        || school.province.toLowerCase().includes(keyword)
        || school.city.toLowerCase().includes(keyword)
      ) {
        matched.push(school);
        if (matched.length >= 24) break;
      }
    }
    return matched;
  }, [index.sortedSchools, query]);

  const choose = (school: School) => {
    onChange(school.id, school.name);
    setQuery('');
    setOpen(false);
  };

  if (schoolId >= 0) {
    return (
      <div className={styles.schoolSelected}>
        <span className={styles.schoolSelectedIcon}><Icon name="school" size={19} /></span>
        <span className={styles.schoolSelectedText}>
          <strong>{selectedSchool?.name ?? schoolName ?? '已选学校'}</strong>
          <small>
            {selectedSchool
              ? `${selectedSchool.province}${selectedSchool.city ? ` · ${selectedSchool.city}` : ''}`
              : '已选学校'}
          </small>
        </span>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="清除学校"
          title="清除学校"
          onClick={() => onChange(-1, '')}
        >
          <Icon name="close" size={16} />
        </button>
      </div>
    );
  }

  return (
    <div className={styles.popoverRoot} ref={rootRef}>
      <div className={`${styles.searchField} ${open ? styles.searchFieldOpen : ''}`}>
        <Icon name="search" size={17} className={styles.searchFieldIcon} />
        <input
          id={id}
          className={styles.searchInput}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
          placeholder="输入学校、城市或省份名称..."
          autoComplete="off"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && open && results.length) {
              event.preventDefault();
              choose(results[0]);
            }
            if (event.key === 'Escape') setOpen(false);
          }}
        />
      </div>
      {open && (
        <div className={styles.popoverPanel} id={`${id}-listbox`} role="listbox" aria-label="学校">
          <div className={styles.popoverHeader}>
            <span>{query.trim() ? '匹配到的学校' : '学校评分靠前'}</span>
            <span className={styles.popoverHint}>{query.trim() ? `${results.length} 条` : '输入以搜索'}</span>
          </div>
          {results.length
            ? (
                <div className={styles.schoolList}>
                  {results.map(school => (
                    <button
                      key={school.id}
                      type="button"
                      role="option"
                      aria-selected={false}
                      className={styles.schoolOption}
                      onClick={() => choose(school)}
                    >
                      <span className={styles.schoolOptionIcon}><Icon name="school" size={16} /></span>
                      <span className={styles.schoolOptionText}>
                        <strong>{school.name}</strong>
                        <small>
                          {school.province}{school.city ? ` · ${school.city}` : ''}
                          {' · '}
                          {formatInteger(school.members?.length ?? 0)} 位选手
                        </small>
                      </span>
                      <Icon name="arrow-up-right" size={15} className={styles.optionArrow} />
                    </button>
                  ))}
                </div>
              )
            : (
                <div className={styles.popoverEmpty}>
                  <Icon name="search" size={20} />
                  <span>没有找到“{query.trim()}”，试试学校简称或所在城市。</span>
                </div>
              )}
        </div>
      )}
    </div>
  );
};

const ConditionCard: React.FC<ConditionCardProps> = ({
  condition,
  position,
  index,
  errors,
  onChange,
  onRemove,
  onDuplicate,
}) => {
  const meta = CONDITION_META[condition.type];
  const fieldId = (suffix: string) => `condition-${condition.id}-${suffix}`;
  const number = String(position + 1).padStart(2, '0');

  const renderFields = () => {
    switch (condition.type) {
      case 'contest-award': {
        const available = getContestAwards(index, condition.contestId);
        const contest = index.contestsById.get(condition.contestId);
        return (
          <>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor={fieldId('contest')}>比赛</label>
              <ContestSelect
                id={fieldId('contest')}
                value={condition.contestId}
                index={index}
                onChange={contestId => onChange(updateAwardContest(condition, contestId, index))}
              />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>奖项 · 可多选，命中任意一项即可</span>
              <div className={styles.awardRow}>
                {available.map((award) => {
                  const selected = condition.awards.includes(award);
                  const count = contest?.level_counts?.get(award) ?? 0;
                  return (
                    <button
                      key={award}
                      type="button"
                      aria-pressed={selected}
                      className={`${styles.awardChip} ${selected ? styles.awardChipSelected : ''}`}
                      style={{ '--award-color': getAwardColor(award) } as React.CSSProperties}
                      onClick={() => {
                        const awards = selected
                          ? condition.awards.filter(item => item !== award)
                          : [...condition.awards, award];
                        onChange({ ...condition, awards });
                      }}
                    >
                      <span className={styles.awardDot} />
                      <span>{award}</span>
                      {count > 0 && <small>{formatInteger(count)}</small>}
                    </button>
                  );
                })}
                {!available.length && <span className={styles.mutedInline}>该比赛暂无奖项数据</span>}
              </div>
            </div>
          </>
        );
      }

      case 'contest-score': {
        const stats = getContestStats(index, condition.contestId);
        const contest = index.contestsById.get(condition.contestId);
        const fullScore = contest?.full_score ?? 0;
        const quickScore = Math.round(fullScore * 0.8);
        return (
          <>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor={fieldId('contest')}>比赛</label>
              <ContestSelect
                id={fieldId('contest')}
                value={condition.contestId}
                index={index}
                onChange={contestId => onChange({ ...condition, contestId })}
              />
            </div>
            <div className={styles.field}>
              <span className={styles.fieldLabel}>分数区间 · 闭区间，留空表示不限</span>
              <ScoreRangeFields
                idPrefix={fieldId('score')}
                min={condition.min}
                max={condition.max}
                onChange={(min, max) => onChange({ ...condition, min, max })}
              />
              <div className={styles.fieldHintRow}>
                <span>
                  {stats && stats.scored > 0
                    ? `共 ${formatInteger(stats.scored)} 条成绩 · 最高 ${formatScore(stats.max)} 分${fullScore ? ` · 满分 ${formatScore(fullScore)}` : ''}`
                    : '该比赛暂无可用分数，分数条件不会命中。'}
                </span>
                {fullScore > 0 && stats && stats.scored > 0 && (
                  <button
                    type="button"
                    className={styles.quickButton}
                    onClick={() => onChange({ ...condition, min: quickScore, max: undefined })}
                  >
                    满分的 80% · ≥ {quickScore}
                  </button>
                )}
              </div>
            </div>
          </>
        );
      }

      case 'contest-rank':
        return (
          <>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor={fieldId('contest')}>比赛</label>
              <ContestSelect
                id={fieldId('contest')}
                value={condition.contestId}
                index={index}
                onChange={contestId => onChange({ ...condition, contestId })}
              />
            </div>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor={fieldId('rank')}>名次不高于</label>
              <div className={`${styles.inputAffix} ${styles.inputAffixNarrow}`}>
                <span className={styles.inputPrefix}>前</span>
                <input
                  id={fieldId('rank')}
                  className={styles.textInput}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={Number.isFinite(condition.maxRank) ? condition.maxRank : ''}
                  onChange={(event) => {
                    const value = parseNumberInput(event.target.value);
                    onChange({ ...condition, maxRank: value ?? Number.NaN });
                  }}
                />
                <span>名</span>
              </div>
              <div className={styles.fieldHintRow}>
                <span>按「名次 ≤ N」判断，含边界与并列名次；同分并列者会同时命中。</span>
              </div>
            </div>
          </>
        );

      case 'province':
        return (
          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor={fieldId('province')}>省份 · 可多选</label>
            <ProvincePicker
              id={fieldId('province')}
              values={condition.values}
              options={index.provinces}
              onChange={values => onChange({ ...condition, values })}
            />
            <div className={styles.fieldHintRow}>
              <span>以选手获奖记录中的省份为准；曾代表多个省份参赛时，命中任一即可。</span>
            </div>
          </div>
        );

      case 'school':
        return (
          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor={fieldId('school')}>学校</label>
            <SchoolPicker
              id={fieldId('school')}
              schoolId={condition.schoolId}
              schoolName={condition.schoolName ?? ''}
              index={index}
              onChange={(schoolId, schoolName) => onChange({ ...condition, schoolId, schoolName })}
            />
            <div className={styles.fieldHintRow}>
              <span>只要选手有任意一条获奖记录来自该校即算命中。</span>
            </div>
          </div>
        );

      case 'enroll-middle': {
        const yearOptions = [...index.enrollYears].reverse();
        return (
          <>
            <div className={styles.rangeRow}>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor={fieldId('min')}>最早入学年份</label>
                <div className={styles.selectWrap}>
                  <select
                    id={fieldId('min')}
                    className={styles.select}
                    value={condition.min ?? ''}
                    onChange={(event) => {
                      const raw = event.target.value;
                      onChange({ ...condition, min: raw === '' ? undefined : Number(raw) });
                    }}
                  >
                    <option value="">不限</option>
                    {yearOptions.map(year => <option key={year} value={year}>{year} 年</option>)}
                  </select>
                  <Icon name="chevron-down" size={15} className={styles.selectChevron} />
                </div>
              </div>
              <span className={styles.rangeDash} aria-hidden="true">—</span>
              <div className={styles.field}>
                <label className={styles.fieldLabel} htmlFor={fieldId('max')}>最晚入学年份</label>
                <div className={styles.selectWrap}>
                  <select
                    id={fieldId('max')}
                    className={styles.select}
                    value={condition.max ?? ''}
                    onChange={(event) => {
                      const raw = event.target.value;
                      onChange({ ...condition, max: raw === '' ? undefined : Number(raw) });
                    }}
                  >
                    <option value="">不限</option>
                    {yearOptions.map(year => <option key={year} value={year}>{year} 年</option>)}
                  </select>
                  <Icon name="chevron-down" size={15} className={styles.selectChevron} />
                </div>
              </div>
            </div>
            <div className={styles.fieldHintRow}>
              <span>使用选手登记的初中入学年份；包含历史批次，不读取记录级的留级或覆盖值。</span>
            </div>
          </>
        );
      }

      case 'gender':
        return (
          <div className={styles.field}>
            <span className={styles.fieldLabel}>登记性别</span>
            <div className={styles.segmentedRow} role="group" aria-label="性别">
              {([-1, 1, 0] as const).map(value => (
                <button
                  key={value}
                  type="button"
                  className={`${styles.choiceChip} ${condition.value === value ? styles.choiceChipSelected : ''}`}
                  aria-pressed={condition.value === value}
                  onClick={() => onChange({ ...condition, value })}
                >
                  {GENDER_LABELS[value]}
                </button>
              ))}
            </div>
            <div className={styles.fieldHintRow}>
              <span>「不详」是源数据中性别未能唯一确定或未登记的选手。</span>
            </div>
          </div>
        );

      case 'ccf-level': {
        const levels = Array.from({ length: 11 }, (_, level) => level);
        return (
          <div className={styles.rangeRow}>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor={fieldId('min')}>最低等级</label>
              <div className={styles.selectWrap}>
                <select
                  id={fieldId('min')}
                  className={styles.select}
                  value={condition.min ?? ''}
                  onChange={(event) => {
                    const raw = event.target.value;
                    onChange({ ...condition, min: raw === '' ? undefined : Number(raw) });
                  }}
                >
                  <option value="">不限</option>
                  {levels.map(level => <option key={level} value={level}>{level} 级</option>)}
                </select>
                <Icon name="chevron-down" size={15} className={styles.selectChevron} />
              </div>
            </div>
            <span className={styles.rangeDash} aria-hidden="true">—</span>
            <div className={styles.field}>
              <label className={styles.fieldLabel} htmlFor={fieldId('max')}>最高等级</label>
              <div className={styles.selectWrap}>
                <select
                  id={fieldId('max')}
                  className={styles.select}
                  value={condition.max ?? ''}
                  onChange={(event) => {
                    const raw = event.target.value;
                    onChange({ ...condition, max: raw === '' ? undefined : Number(raw) });
                  }}
                >
                  <option value="">不限</option>
                  {levels.map(level => <option key={level} value={level}>{level} 级</option>)}
                </select>
                <Icon name="chevron-down" size={15} className={styles.selectChevron} />
              </div>
            </div>
          </div>
        );
      }

      case 'oierdb-score':
      case 'ccf-score':
        return (
          <div className={styles.field}>
            <span className={styles.fieldLabel}>分数区间 · 闭区间，留空表示不限</span>
            <ScoreRangeFields
              idPrefix={fieldId(condition.type)}
              min={condition.min}
              max={condition.max}
              onChange={(min, max) => onChange({ ...condition, min, max })}
            />
            <div className={styles.fieldHintRow}>
              <span>
                {condition.type === 'oierdb-score'
                  ? 'OIerDb 分数综合历次比赛成绩计算，分数越高代表整体表现越强。'
                  : 'CCF 分数来自 CCF 认证；0 通常表示无数据，全库仅约 3.9% 的选手有正分。'}
              </span>
            </div>
          </div>
        );

      case 'name':
        return (
          <div className={styles.field}>
            <label className={styles.fieldLabel} htmlFor={fieldId('name')}>姓名中包含</label>
            <div className={styles.searchField}>
              <Icon name="text" size={17} className={styles.searchFieldIcon} />
              <input
                id={fieldId('name')}
                className={styles.searchInput}
                type="text"
                placeholder="输入姓名或姓名的一部分"
                autoComplete="off"
                value={condition.value}
                onChange={event => onChange({ ...condition, value: event.target.value })}
              />
            </div>
            <div className={styles.fieldHintRow}>
              <span>不区分大小写；例如输入「张」可匹配所有姓名中含「张」的选手。</span>
            </div>
          </div>
        );
    }
  };

  return (
    <article
      id={`condition-${condition.id}`}
      className={styles.conditionCard}
      data-group={meta.group}
      aria-label={`条件 ${number}：${meta.label}`}
    >
      <header className={styles.conditionHeader}>
        <div className={styles.conditionIdentity}>
          <span className={styles.conditionNumber}>{number}</span>
          <span className={styles.conditionIcon}><Icon name={meta.icon} size={18} /></span>
          <span className={styles.conditionHeading}>
            <strong>{meta.label}</strong>
            <small>{meta.code}</small>
          </span>
        </div>
        <div className={styles.conditionActions}>
          <button
            type="button"
            className={styles.iconButton}
            title="复制条件"
            aria-label="复制条件"
            onClick={() => onDuplicate(condition)}
          >
            <Icon name="copy" size={16} />
          </button>
          <button
            type="button"
            className={`${styles.iconButton} ${styles.iconButtonDanger}`}
            title="删除条件"
            aria-label="删除条件"
            onClick={onRemove}
          >
            <Icon name="trash" size={16} />
          </button>
        </div>
      </header>
      <div className={styles.conditionBody}>
        {renderFields()}
        {errors.length > 0 && (
          <div className={styles.conditionError} role="alert">
            <Icon name="info" size={15} />
            <span>{errors.join('；')}</span>
          </div>
        )}
      </div>
    </article>
  );
};

export default ConditionCard;
