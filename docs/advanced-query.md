# OIerDb 高级查询（Query Studio）设计说明

> 适用版本：2027-01-01 数据快照 · 入口：`/query` · 代码模式：`/query/code`
>
> 数据口径、预设复算与边界事实见 [query-data-notes.md](./query-data-notes.md)。本文描述产品设计、查询语义、工程实现与验证结果。

![高级查询总览](screenshots/01-overview.png)

## 1. 背景与目标

OIerDb 原有的「自定义搜索」是一个 Monaco JavaScript 编辑器：用户直接写 `OIerDb.oiers.filter(...)`。它足够灵活，却有三个门槛：

1. **要会写代码**：教练和选手常常只想表达「CSP-S 2025 一等奖、NOIP 2025 300 分以上，再叠加省份或学校」，不想处理 `oier.records` 的数据结构。
2. **结果不可解释**：一段 `filter` 返回数组，却说不出每个人究竟命中了哪条规则、哪条记录。
3. **难以复用和复核**：代码不便于分享成稳定链接，也无法把「条件」和「证据」一起导出给他人检查。

高级查询（Query Studio）把这件事变成一套**可视化的、证据驱动的查询工作台**：

- 支持多场比赛的**奖项、分数、名次**条件，以及省份、学校、入学年份、性别、CCF 等级、OIerDb 分数、CCF 分数、姓名等画像条件；
- 条件之间支持 **全部满足（AND）/ 任一满足（OR）/ 至少 N 项（N-of-M）**；
- 每个结果都能展开查看逐条条件判定和对应的参赛记录证据；
- 查询可以复制为 URL、导出 CSV / JSON，并保留五种可直接运行的模板；
- 旧版 JavaScript 编辑器不删除，改为 `/query/code`，同时被首页搜索框图标和本页面入口引用。

**非目标**：不改变数据生成器、不修改 `@oierdb/core` 的数据契约、不引入服务端查询或新数据库。整个查询在浏览器内完成，复用现有 `OIerDbData`。

## 2. 设计原则

### 2.1 条件即证据

一条条件不是一次「模糊搜索」，而是一个可判定的命题：

- 比赛类条件在选手的 `records[]` 中查找，**任意一条记录满足即命中**；同一条条件命中多条记录时，所有匹配记录都作为证据保留。
- 画像类条件直接读取选手档案（学校按 `record.school.id`，省份按 `oier.provinces`，入学年份按 `oier.enroll_middle`）。
- 结果中的每一枚证据标签都能对应到条件、比赛、奖项、分数/名次与学校；展开行还能看到条件未命中的情况（尤其在 OR / N-of-M 模式下）。

### 2.2 草稿与已应用分离

编辑条件不会立刻重算 147,407 名选手；只有点击「执行查询」（或 `Ctrl / ⌘ + Enter`）才把草稿变成已应用查询。这样既避免输入数字时反复计算，也让「当前结果对应哪一版条件」始终明确：

- 编辑器头部、底部和右侧摘要卡都会显示「待运行 / 已同步」；
- 有未应用修改时，摘要卡保留上一次查询的结果，并提供「立即运行」；
- 条件不合法时按钮禁用、具体条件下方给出中文错误文案；
- 模板点击、排序切换、空结果里的「改为任一满足」等动作会立即应用并更新 URL。

### 2.3 透明，而不是「黑盒漏斗」

右侧的「单项命中」显示的是**每条条件独立统计**的人数，不是逐条叠加的累计交集。这一点在界面、帮助区和文档中都明确写出。原因见 [query-data-notes.md](./query-data-notes.md) 的 3.1：默认查询的单项命中是 6,194 / 1,545 / 135，而最终是 120；如果把它画成 6,194 → 1,545 → 120 的顺序漏斗，就是在暗示一个不存在的递进关系。

### 2.4 模板是「可解释的样例」，不是魔法

5 张模板卡覆盖不同查询能力，且都能在页面上看到完整条件、逐条修改：

| 模板 | 条件 | 模式 / 排序 | 命中 |
|---|---|---|---:|
| **双料一等**（默认） | CSP2025提高 一等奖；NOIP2025 一等奖；NOIP2025 ≥ 300 分 | all / OIerDb 分降序 | 120 |
| **NOI 2026 奖牌得主** | NOI2026 金 / 银 / 铜牌 | all / OIerDb 分降序 | 283 |
| **CSP-S 女生一等奖** | CSP2025提高 一等奖；性别女 | all / OIerDb 分降序 | 300 |
| **至少两项硬核履历** | CSP2025提高 一等奖；NOIP2025 ≥ 300；NOI2026 奖牌 | atLeast 2 / 命中条件数降序 | 306 |
| **十级高分选手** | CCF 等级 10 级；OIerDb ≥ 5000 | all / OIerDb 分降序 | 642 |

比赛通过**精确名称 + 同年类型兜底**解析，不硬编码比赛 ID，也不会把 2025 的卡悄悄换成 2026 的比赛；某个年份的比赛缺失时，对应卡片会跳过，而不是改变语义。

默认查询 `double-first` 有一个已知且可见的冗余：NOIP2025 的 135 名 ≥300 分选手全部是一等奖，因此「NOIP2025 一等奖」并不独立缩小结果。这不妨碍它完整表达「双料一等 + 高分」，但文案不会声称三个条件层层筛到 120；详见数据说明 3.1。

## 3. 信息架构与界面

页面按「模板 → 构建 → 摘要 → 结果 → 语义说明」组织，编号 `01`–`05` 作为轻量的阅读线索。

### 3.1 Hero：先告诉用户「这里能做什么」

- 大标题「把条件，写成答案。」点明从筛选到证据的叙事；
- 右侧数据快照使用实时 `getDatasetStats()`：147,407 位选手、146 场比赛、350,815 条获奖与成绩记录、15,682 所（有校名）学校，年份 2004–2026；
- 主按钮滚动到构建器，副入口是代码模式；
- 背景网格、冷色光晕与暖金标题建立「查询实验室」的识别度，而不是普通表单页。

### 3.2 模板区

五张卡片横排（窄屏响应式改为 3 / 2 / 1 列），每张卡包含：

- 编号、短标签（高分双料 / 国赛奖牌 / 她力量 / N 中取 2 / 综合画像）、图标；
- 标题与一句说明；
- 动态计算出的命中人数；统计在后台按帧填充，不阻塞首屏；
- 当前激活态（载入或匹配某个模板时出现勾选）。

### 3.3 条件构建器

![查询条件构建器](screenshots/02-query-builder.png)

**条件关系**位于编辑器最上方：三个分段按钮 `全部满足 AND`、`任一满足 OR`、`至少 N 项 N OF M`。选择 N-of-M 时，出现独立的步进器（`至少满足 − 2 + 项 / 共 3 项`）与说明文案。

条件卡按「比赛表现 / 选手画像」两族着色（蓝 / 绿）。每张卡都有编号、图标、类型名称、英文代码、复制和删除按钮；内容区随类型变化：

| 条件 | 输入与行为 |
|---|---|
| 比赛奖项 | 比赛选择（按年份分组）+ 该比赛实际出现过的奖项胶囊（带人数，可多选，同一条件内为 OR） |
| 比赛分数 | 比赛选择 + 闭区间最低/最高分（留空表示不限）+ 该比赛有分数记录数、最高分、满分；提供「满分的 80%」快捷填充 |
| 比赛名次 | 比赛选择 + 前 N 名，提示「名次 ≤ N、含边界与并列」 |
| 省份 | 可多选弹层（34 个省级行政区），展示已选摘要 |
| 学校 | 可搜索选择器：按学校名 / 城市 / 省份过滤，显示省份、城市和选手数；选中后按 `schoolId` 匹配 |
| 入学年份 | 最早/最晚年份下拉，提示使用选手登记的 `enroll_middle`，不读取记录级留级覆盖值 |
| 性别 | 女 / 男 / 不详 三选一；「不详」不等同于女 |
| CCF 等级 | 0–10 级区间；0 是最低/未知档，1、2 级无数据 |
| OIerDb 分数 | 分数区间 + 解释文案 |
| CCF 分数 | 分数区间 + 明确提示「0 通常表示无数据」 |
| 姓名 | 姓名关键词子串，大小写不敏感 |

**添加条件**区按两族列出 11 个入口，并显示 `当前条件数 / 12` 上限；新条件添加后自动滚动到卡片。**清空**只清空草稿，不会改掉已应用的结果；摘要卡会显示「草案待运行」，并禁用运行按钮直到补全条件。

校验文案经过 UI 层映射，不直接把引擎的字段名抛给用户。例如：

- 奖项全不选 → 「请至少保留一个奖项。」
- 分数最低值高于最高值 → 「最低分不能高于最高分。」
- 尚未选择学校 → 「请选择一所学校。」
- 运行按钮禁用时，页脚与摘要卡同步显示原因。

### 3.4 查询摘要（深色常驻卡）

右侧摘要在桌面端 `sticky`，包含：

- 状态（已同步 / 草案待运行）；
- 根模式与排序的人类可读描述；
- 已应用条件的自然语言列表；
- 命中人数、命中率、计算耗时；
- 「单项命中」横条；
- 复制分享链接；
- 数据规模与实时计算标记。

### 3.5 查询结果

![结果与逐条证据](screenshots/04-evidence.png)

- 左侧结果列表每行：序号、头像色块、姓名（链接到 `/oier/:uid`）、初中入学年份、省份、最近学校、命中证据、OIerDb 分数与全国排名、CCF 等级刻度、展开按钮。
- 证据标签按奖项颜色着色，显示比赛、奖项、分数；若本次查询包含名次条件且该条件命中，会补充「第 N 名」。
- 非比赛类条件（省份、学校、性别、CCF 10 级等）以中性标签显示。
- OR / N-of-M 模式显示 `命中数 / 条件总数`（如 `2/3`）。
- 展开后有两栏：**条件判定**（逐条 ✓/×，含未命中项）与**成绩证据**（比赛、奖项、分数、名次、学校的表格），底部有「打开完整档案」。
- 排序：OIerDb 分数、CCF 分数、入学年份、姓名、命中条件数，支持升/降序，切换立即生效并回到第 1 页。
- 分页固定每页 20 条；翻页同步 `?page=`、滚动回结果区顶部；窄屏隐藏数字页码，只保留上一页/下一页。
- 空结果有独立插画、说明与三种修复动作（改为任一满足 / 修改条件 / 恢复默认示例）；无结果时禁用 CSV/JSON 导出。
- 顶部提供分享、CSV、JSON 三个动作。

![空结果状态](screenshots/10-empty-state.png)

![至少两项硬核履历](screenshots/06-at-least-two-results.png)

上图展示 N-of-M：顶部 `N 中取 2` 模板、`命中条件数` 排序、每行的 `3/3` 与多条证据。该模板命中 306 人，其中恰好 2 项 215 人、3 项全中 91 人。详情见数据说明 3.4。

### 3.6 帮助区与视觉主题

- 页面底部「读懂一次查询」用 A/B/C 三张卡解释：条件如何取证、三种组合方式、单项命中不是顺序漏斗；右下是代码模式入口。
- 响应式：1024px 以下单列，摘要不再 sticky；760px 以下结果行从表格网格改为卡片网格；540px 以下模板单列、页码收敛、操作按钮等宽。
- 暗色主题：跟随 `prefers-color-scheme`，页面局部 token 与摘要/英雄区固定深色保持对比；已用 1440×1000 视图验证无横向溢出。
- 动效尊重 `prefers-reduced-motion`。

![移动端总览](screenshots/08-mobile-overview.png)

## 4. 查询模型（规范）

### 4.1 QuerySpec

```ts
interface QuerySpec {
  version: 1;
  mode: 'all' | 'any' | 'atLeast';
  atLeast: number;          // 仅 atLeast 模式生效
  conditions: QueryCondition[];
  sort: { field: 'oierdb-score' | 'ccf-score' | 'enroll-middle' | 'name' | 'matches'; direction: 'asc' | 'desc' };
}
```

条件均带唯一 `id`，便于证据与 UI 对应：

| type | 字段 | 命中语义（存在任一 record / 档案满足） | 产生证据 |
|---|---|---|---|
| `contest-award` | `contestId, awards[]` | 该比赛某条记录 `level ∈ awards` | 是 |
| `contest-score` | `contestId, min?, max?` | 该比赛某条有分数记录落在闭区间；缺分不算 | 是 |
| `contest-rank` | `contestId, maxRank` | 该比赛某条记录 `rank ≤ maxRank` | 是 |
| `province` | `values[]` | `oier.provinces` 与所选省份有交集 | 否 |
| `school` | `schoolId, schoolName?` | 任一记录 `school.id === schoolId`；同名学校按 ID 区分 | 否 |
| `enroll-middle` | `min?, max?` | `oier.enroll_middle` 落在闭区间 | 否 |
| `gender` | `value: -1 \| 0 \| 1` | 严格等于（-1 女，1 男，0 不详） | 否 |
| `ccf-level` | `min?, max?` | `oier.ccf_level` 在闭区间 | 否 |
| `oierdb-score` | `min?, max?` | `oier.oierdb_score` 在闭区间 | 否 |
| `ccf-score` | `min?, max?` | `oier.ccf_score` 在闭区间 | 否 |
| `name` | `value` | `oier.name` / `lowered_name` 大小写不敏感子串，查询值 trim | 否 |

区间都是闭区间；至少填一侧。`awards: []`、空省份、`schoolId: -1`、空姓名都会被 `validateQuery` 拦下。

### 4.2 根模式与计数

设第 `i` 名选手命中的条件数为 `m_i`：

- `all`：`m_i = n`；
- `any`：`m_i ≥ 1`；
- `atLeast`：`m_i ≥ atLeast`（`1 ≤ atLeast ≤ n`）。

`matchedCount` 为结果行数；`conditionStats[i]` 是第 i 条条件在全体选手中**单独**命中的人数，独立于根模式。`evaluatedCount` 始终为 147,407（当前快照）。没有条件时结果为空。

### 4.3 证据与排序

- `matchedConditionIds` 按条件顺序保存命中项；
- `evidence` 只来自命中比赛的 award / score / rank 条件；同一条件多个记录全部保留，按条件顺序再按记录顺序；
- 页面展示前按「比赛、奖项、分数、名次、学校」去重，避免同一场比赛同时命中奖项条件与分数条件时重复显示；
- 排序主键相等时依次按 `oierdb-score` 降序、`uid` 升序兜底；`direction` 只作用于主键；
- `name` 排序使用 `Intl.Collator('zh-Hans-CN')`。

### 4.4 校验、序列化与兼容

- `validateQuery(unknown)` 返回全部可发现错误，关联 `conditionId` 或根级 `null`；
- `serializeQuery`：JSON → UTF-8 → base64url（无 padding，URL 安全）；
- `deserializeQuery`：严格校验字符集、规范编码、UTF-8、JSON 与结构；非法输入返回 `null`，不抛出；
- 加载 URL 时还会校验 `compatible`：引用了不存在的比赛或学校则回退默认示例，避免分享链接指向旧数据 ID 后静默变空；
- 选择模板、重新应用、排序切换、运行查询会把 `?q=` 替换为当前查询（第 1 页时省略 `page`）；翻页保留 `q` 并追加 `page`。

### 4.5 导出

- **CSV**：UTF-8 BOM，13 列——序号、姓名、OIerDb 分数、全国排名、CCF 等级、CCF 分数、初中入学年份、省份、最近学校、命中条件数、命中条件、成绩证据、档案链接。导出**全部命中结果**（不受当前页限制），带引号转义。为保护隐私，不含性别列。
- **JSON**：`exportedAt`、`query`、`summary`（评估数、命中数、耗时、单项统计）、`results[]`（选手摘要、命中条件 ID、证据、档案 URL）。
- 文件名带本地时间戳 `oierdb-query-YYYYMMDD-HHmm.{csv,json}`。

## 5. 数据事实如何影响界面

这些不是边角注释，而是会影响查询结果的真实约束（完整数据见 [query-data-notes.md](./query-data-notes.md)）：

| 事实 | 界面/语义处理 |
|---|---|
| 147,407 选手 / 350,815 记录 / 146 场比赛 / 15,682 所有校名学校 | Hero 与摘要使用同一份运行时统计，不写死 |
| 记录缺分 2,869 条，集中在 11 场旧比赛；2025–2026 无缺分 | 分数条件明确只匹配有分数记录；比赛分数卡显示该场有分数条数与最高分 |
| CSP2025提高 `rank=1` 并列 123 人（全 400 分）；NOIP2025 `rank=1` 11 人 | 名次条件写「名次 ≤ N，含并列」，不把它包装成「前 10 名正好 10 人」 |
| CCF 分数 96.08% 为 0，仅 5,783 人有正分 | CCF 分数 hint 明说 0 通常无数据；不用它当默认排序，也不把它当 0 分 |
| 性别 -1 女 13,224 人；0「不详」10,967 人不算女生 | 「女生」模板用 `value: -1`；文案写「登记性别为女」 |
| 同一学校名可能对应多个 ID（9 组同名） | 学校选择器每条结果独立，按 `schoolId` 匹配，不按名称文本 |
| 比赛近名多：`NOI2026` / `NOI2026夏令营`、`CSP2026提高` / `CSP2026入门` | 模板精确名解析 + 同年类型兜底；不按前缀或子串合并 |
| 多省选手 1,163 人 | 省份条件命中任意出现过的省份，省份之间可重叠 |
| 记录级 `enroll_middle` 有留级/覆盖值 | 当前 `enroll-middle` 只用选手级登记值；界面提示，不默默混用 |
| 默认查询含蕴含关系 | 不宣称顺序漏斗；保留三项是为了表达「双料一等+高分」的完整语义 |

## 6. 工程实现

### 6.1 文件

| 路径 | 职责 |
|---|---|
| `apps/frontend-legacy/src/pages/query/engine.ts` | 纯 TypeScript 查询引擎：11 种条件编译、根模式、证据、排序、校验、URL 编解码；无运行时第三方依赖 |
| `apps/frontend-legacy/src/pages/query/engine.test.mjs` | Node 24 内置测试，51 个用例，合成数据不依赖网络和本机缓存 |
| `.../query/model.ts` | 条件元数据、文案、数据索引（可选奖项/分数覆盖）、格式化、创建/复制条件、校验文案映射 |
| `.../query/presets.ts` | 5 个模板与默认查询；精确名 + 同年类型解析 |
| `.../query/ConditionCard.tsx` | 11 种条件编辑器、奖项/省份/学校选择器与错误的友好展示 |
| `.../query/SummaryPanel.tsx` | 深色查询摘要、单项命中、分享入口 |
| `.../query/ResultPanel.tsx` | 结果表格/卡片、证据、展开详情、排序、分页、空状态 |
| `.../query/index.tsx` | 页面状态机（草稿/已应用）、URL 同步、分享/导出、快捷键、模板、Hero 与帮助 |
| `.../query/index.module.less` | 完整视觉系统：布局、组件、动效、暗色、响应式（约 4,800 行，含各状态与断点） |
| `.../query/icons.tsx` | 内联 SVG 图标集（不依赖额外图标包） |
| `.../main.tsx`、`components/Header.tsx`、`components/CustomSearchIcon.tsx`、`pages/custom-search/index.tsx` | 新路由、导航、旧入口迁移与代码模式回链 |
| `apps/frontend-legacy/src/utils/publicUrl.ts` | 按部署 base 生成静态资源与档案绝对链接 |
| `apps/frontend-legacy/scripts/prepare-pages.mjs`、`.github/workflows/pages.yml` | GitHub Pages 深链接回退与自动部署 |
| `apps/frontend-legacy/package.json`、`vite.config.js`、`public/site.webmanifest` | `test` / `build:pages` 脚本、可配置 base 与子路径 manifest |
| `docs/query-data-notes.md`、`docs/github-pages.md`、`docs/screenshots/` | 数据核验报告、Pages 部署指南与设计截图 |

### 6.2 状态与数据流

```
window.OIerDb ──buildDataIndex──▶ 条件可选值 / 分数覆盖 / 排序索引
      │
      ├─ buildQueryPresets ──▶ 5 个 QuerySpec
      │
draft ──validateQuery──▶ 错误映射 ──▶ 条件卡 + 页脚状态
  │
  ├─(执行 / 模板 / 排序 / 放宽)──▶ applied ──evaluateQuery──▶ QueryResult
  │                                  │
  │                                  ├─▶ URL ?q=base64url
  │                                  ├─▶ 摘要统计
  │                                  └─▶ 结果页（分页/展开/导出）
```

- 初始化时 `deserializeQuery` 还原 URL；校验 + 数据兼容后采用，否则回退默认示例。
- 模板命中数在后台逐个计算（约每 36ms 一次，首帧后 180ms 开始），不卡住首屏；默认模板直接用初始查询的计数。
- `ResultPanel` 每次排序/翻页/应用查询只渲染当前页 20 行；全量 `rows` 用于导出。
- 页面内所有查询均同步执行；实测默认查询约 60ms 浏览器端到端（含 React 渲染与 URL 更新），引擎在缓存数据上约 13–25ms（数据说明第 3 节）。

### 6.3 为什么没有新增运行时依赖

- 查询引擎用纯 TS + 浏览器/Node 共有 API（`TextEncoder`、`btoa/atob`、`Intl.Collator`）；Node 24 直接运行 `.ts` 测试，不需要 Vitest/Jest。
- 选择器、弹层、图标、分页、Toast 都是组件内实现，不引入 UI 库或图标包；与现有 Semantic UI 页面仅在 Header/Footer 共存。
- 代码模式继续使用原有 Monaco 配置与依赖；新页面与它通过路由互通。

### 6.4 可访问性

- 所有输入都有 label / aria-label；弹层触发按钮带 `aria-expanded`，省份选项带 `role=option` + `aria-selected`，学校输入为 `role=combobox` + `listbox`；
- 根模式分段按钮 `aria-pressed`；模板卡 `aria-pressed`；展开按钮 `aria-expanded`；
- 错误块 `role=alert`；Toast `role=status` / `aria-live=polite`；
- 可见焦点环、键盘 Escape 关闭弹层、`Ctrl/⌘ + Enter` 运行、`prefers-reduced-motion` 关闭动画；
- 颜色不是唯一信息载体：命中/未命中同时用 ✓/× 与文字。

### 6.5 GitHub Pages 部署

高级查询是纯浏览器端计算，不依赖服务端接口之外的自有后端。项目已补充 GitHub Pages 部署支持：`VITE_BASE_PATH` 驱动的子路径构建、`BrowserRouter` basename、`publicUrl`/`absoluteUrl` 资源与导出链接适配，以及 `build:pages` 生成的 `404.html` SPA 回退。工作流与操作步骤见 [github-pages.md](./github-pages.md)。

## 7. 验证记录

在 2027-01-01 的当前工作区执行：

| 项目 | 结果 |
|---|---|
| `node --test src/pages/query/engine.test.mjs` | **51 / 51 通过**，约 0.2s（11 种条件、三种根模式、证据、排序、校验、序列化） |
| `corepack yarn workspace frontend-legacy exec tsc --noEmit` | 通过，无输出 |
| 新增/触及文件 ESLint | 通过，无 error / warning |
| `corepack yarn workspace frontend-legacy build` | 通过，Vite 产物正常（新增页面 chunk 约 103KB JS，gzip 29.6KB；样式 74KB，gzip 13.7KB） |
| 浏览器端到端（Playwright + 本机 Chrome，1440×1000 / 1120 / 390×844） | 默认 120；模板 283 / 300 / 306 / 642；分页第 2 页从 21 开始；按姓名升序首行正确；至少两项首行 `3/3`；省份多选 34 项；学校搜索 24 条并选中「绍兴市第一中学」；CSV 121 行（表头 + 120 人）；JSON 120 条；分享链接回开恢复 120；空状态、暗色主题、代码模式均可到达；**0 个 page error** |
| 移动端 390px | 修复前 `scrollWidth=486`，原因是摘要光晕绝对定位溢出；在 ≤1024 将摘要卡设为 relative + `top: auto` + overflow hidden 后 `scrollWidth=390`，无横向滚动；同时修复了小屏摘要卡因残留 `top: 68px` 而遮挡结果标题的问题，执行查询后会准确滚到结果区顶部 |
| 边界交互 | 取消全部奖项 → 「请至少保留一个奖项。」；分数 500–100 → 「最低分不能高于最高分。」；清空条件 → 禁用运行、摘要「先补全条件」且保留旧结果；11 种条件全部可渲染、空学校/空姓名分别报错，补全后运行成功；任一模式 11 条条件（含不存在姓名）129,320 人、无异常 |
| GitHub Pages 子路径模拟（`/oierdbquery/` + `404.html` 回退） | 直接打开 `/oierdbquery/query`：应用启动并命中 120 人；模板 283 / 300 / 306 / 642；Logo、导航、manifest 图标均解析到 `/oierdbquery/...`；导出档案 URL 与分享 URL 带子路径；`/oierdbquery/query/code` 深链接正常；除初始文档按 Pages 语义返回 404 外，无本地资源 404，0 个 page error |

> 浏览器端到端为一次性验收脚本（Playwright 仅作为本机工具，不进入仓库依赖）；可复现的核心自动化测试是 51 个引擎单测。

## 8. 局限与下一步

1. **逻辑表达**：当前是根级三模式 + 条件列表，不支持嵌套分组、取反（「未获得一等奖」）与条件内不同字段的混合 OR。需要时可把 `conditions` 升级为递归 `groups`，并保持 v1 反序列化兼容。
2. **名次的并列语义**：`rank ≤ N` 在 CSP 提高组满分并列时会把 123 人都算作「前 10」。数据报告建议保留透明提示，而不是编造「去重后的名次」。
3. **年级口径**：`enroll-middle` 只读选手级值；记录级的留级/覆盖（4,319 条）尚未作为条件类型开放。
4. **结果规模**：OR / 多条件宽松查询可能命中 10 万+，目前引擎会生成全部行（证据）再分页；页面只渲染 20 行，表现可接受，但导出超大 CSV 会占内存。后续可给 `evaluateQuery` 增加 `countOnly` / 只返回摘要的快速路径，以及虚拟滚动。
5. **数据加载**：页面仍依赖现有 `initDb()` 远程加载（CDN 失败时回退 API）；首屏加载时间由原项目决定。离线/本地数据源不在本次范围。
6. **保存查询**：模板是内置的，URL 可分享；尚未做「保存我的查询到本地 / 命名收藏」。在 URL token 之上增加 localStorage 列表是低风险后续项。
7. **模板随数据更新**：当前 5 张卡绑定 2025/2026 的关键比赛；数据版本更新后若精确名不在，将按年份跳过而不是降级到错误场次。后续可增加「最新赛季」动态模板。
8. **隐私**：结果与导出不展示性别，只有用户主动构造性别条件时用于筛选；如果后续开放性别列，应沿用现有「配置 → 性别显示」偏好。

## 9. 复现

```bash
cd OIerDb-master
corepack yarn install
corepack yarn workspace frontend-legacy dev --host 127.0.0.1 --port 5173
# 打开 http://127.0.0.1:5173/query

corepack yarn workspace frontend-legacy test
corepack yarn workspace frontend-legacy exec tsc --noEmit
corepack yarn workspace frontend-legacy build
```

原始数据核验与所有预设前 3 名、单项命中、分数区间、数据陷阱见 [query-data-notes.md](./query-data-notes.md)。
