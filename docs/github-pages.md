# 部署到 GitHub Pages

可以。这个项目是纯静态的 Vite 单页应用，正好适合 GitHub Pages；新增的 [pages.yml](../.github/workflows/pages.yml) 会自动构建并部署，**不需要任何 Repository Secrets**。

当前工作区已经准备好：

- 支持子路径部署的 Vite `base`（`VITE_BASE_PATH`）；
- 路由 `basename`、Logo、导出链接等统一适配 Pages 的 `/<repo>/` 前缀；
- `build:pages` 额外生成 `404.html` 与 `.nojekyll`，让 `/query`、`/oier/123`、`/query/code` 等深链接可直接打开；
- `Deploy to GitHub Pages` workflow：`configure-pages → 测试 → 构建 → 上传 → 部署`；
- 已在本地模拟 `https://<user>.github.io/<repo>/query` 子路径完成验证（见文末）。

## 你需要做的三件事

### 1. 把项目推到 GitHub

当前快照里的 `OIerDb-master/` **没有 `.git` 目录**，所以先要有一个 GitHub 仓库并推上去。仓库建议设为 Public（私有仓库的 Pages 可用性取决于 GitHub 套餐）。

在 GitHub 新建一个空仓库（不要勾选 README / .gitignore / license），然后在 `G:\OI\oierdbquery\OIerDb-master` 下执行（把两处占位符换成你的信息）：

```powershell
cd G:\OI\oierdbquery\OIerDb-master

git init
git add .
git commit -m "Add advanced query studio and GitHub Pages deployment"
git branch -M main
git remote add origin https://github.com/<YOUR_GITHUB_USER>/<REPO>.git
git push -u origin main
```

`node_modules/`、`dist/` 已在 `.gitignore` 中，不会被提交；`docs/` 会随仓库一起提交。

> 如果你已经有 OIerDb 的 fork，或使用 GitHub Desktop，也可以直接提交本次改动并推到默认分支；workflow 同时监听 `main` 和 `master`，其他分支请修改 `pages.yml` 的 `on.push.branches` 或在 Actions 页面手动触发。

### 2. 在仓库设置里启用 Pages 的 GitHub Actions 来源

打开仓库：**Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。

这一步是必须的，且无法用当前的 `GITHUB_TOKEN` 自动完成（`actions/configure-pages` 的自动启用需要额外 PAT 权限，本项目没有要求）。如果这一步没做，日志里常见报错是 `Get Pages site failed` / `Ensure GitHub Pages has been enabled`。

### 3. 等 Actions 自动完成，或手动运行一次

推送到 `main` / `master` 后会自动触发 **Deploy to GitHub Pages**；也可以在仓库 **Actions → Deploy to GitHub Pages → Run workflow** 手动运行。

成功后，站点地址有两种常见形式（由 `configure-pages` 的输出自动决定，无需手填）：

| 仓库形式 | 地址 |
|---|---|
| 项目仓库 `https://github.com/<user>/<repo>` | `https://<user>.github.io/<repo>/query` |
| 用户主站仓库 `<user>.github.io` | `https://<user>.github.io/query` |

以后每次 push 到默认分支都会自动重新构建、部署。

## 不需要你配置的内容

- **Secrets**：不需要 PAT、SSH key、CDN token 或任何 Repository Secrets。workflow 使用 GitHub 自动提供的 `GITHUB_TOKEN`（权限写在 workflow 顶部的 `pages: write` / `id-token: write`）。
- **自定义 base path**：workflow 的 `Setup Pages` 步骤会输出 `base_path`（项目站点为 `/<repo>`，用户站点或自定义域名为空），并传给 Vite；不需要手改仓库名。
- **服务器 / 数据库**：查询数据仍由浏览器向 OIerDb 的公开数据接口请求；GitHub Pages 只托管静态前端。
- **数据文件**：`generator/dist/` 的数据不进入 Pages artifact；也不需要把 13MB 的结果数据提交到仓库。

## 它是怎么工作的

### 子路径构建

`apps/frontend-legacy/vite.config.js` 读取 `VITE_BASE_PATH`，规范化后作为 Vite `base`。`main.tsx` 给 `BrowserRouter` 设置对应的 `basename`；Logo、导出档案链接等通过 [publicUrl.ts](../apps/frontend-legacy/src/utils/publicUrl.ts) 生成，因此：

- JS/CSS/图标从 `/<repo>/assets/...`、`/<repo>/logo.png` 加载；
- 页面内路由链接生成 `/<repo>/query` 这样的地址；
- 导出的 CSV/JSON 中「档案链接」指向 `/<repo>/oier/:uid`；
- `site.webmanifest` 的图标改为相对路径，安装在子路径下也成立。

### 深链接与 404 回退

GitHub Pages 没有 Nginx 的 `try_files` 或 Netlify 的 `_redirects`。`build:pages` 跑完后由 [prepare-pages.mjs](../apps/frontend-legacy/scripts/prepare-pages.mjs) 把 `dist/index.html` 复制为 `dist/404.html`：

1. 直接访问 `/<repo>/query` 时，Pages 返回 `404.html`（内容就是应用壳）；
2. 资源仍按 `/<repo>/assets/...` 加载；
3. `BrowserRouter` 按 `basename=/<repo>` 识别 `/query`，正常渲染高级查询页。

所以直接打开、刷新、分享 `/query`、`/query?q=...`、`/oier/123`、`/query/code`、`/school/...` 等路径都可以工作。`.nojekyll` 用于避免 Jekyll 处理构建产物。

### 数据与外部依赖

- 页面启动后由原有 [OIerDb.ts](../apps/frontend-legacy/src/libs/OIerDb.ts) 从 `https://oier.api.baoshuo.dev`（必要时尝试 CDN）加载数据。已从 `Origin: https://example.github.io` 验证 `result.info.json` 返回 `Access-Control-Allow-Origin: *`，因此 GitHub Pages 不需要改 CORS。
- 当前快照下 `cos-1.cdn.baoshuo.xyz` 对跨域请求返回 403，代码会自动回退到 API；首次加载在测试网络中约 6–16 秒，之后会走浏览器缓存/IndexedDB。
- 外部 React、Semantic UI 样式等仍由 cdnjs.cloudflare.com 提供（现有项目的加载方式）；网络环境无法访问该 CDN 时，需要改用其他 CDN 或自托管依赖，这与 Pages 无关。
- 数据更新由原 OIerDb 数据源决定；如果你要完全独立、离线或固定版本的数据，需要另外把 `static.json` 与 `result.txt` 托管到支持 CORS 的静态存储并修改 `OIerDb.ts` 中的数据 URL。本项目未改这一部分。

### 与现有官方部署的关系

仓库原有的 [deploy.yml](../.github/workflows/deploy.yml) 是 OIerDb 官方服务器 / CDN 的发布流程：其中 `sync-cdn`、`deploy-server` 只在 `github.repository == 'OIerDb-ng/OIerDb'` 时运行，fork 中会被跳过；`build-data` / `build-frontend` 在 push 到 `master` 时仍可能运行。新的 Pages 部署是独立的 workflow。

如果 fork 后只想要 Pages 部署，可以在 GitHub Actions 页面停用/删除旧的 `deploy` workflow，降低构建时间和噪音；不要删除官方 workflow 里的版权/许可内容。

## 可选：自定义域名

GitHub Pages 支持在 **Settings → Pages → Custom domain** 配置自己的域名，并按 GitHub 提示设置 DNS / CNAME。配置生效后重新运行一次 `Deploy to GitHub Pages`：

- `configure-pages` 会输出新的 `base_path` / `base_url`，workflow 自动把 base 切换为域名根路径并把 canonical 改为新域名，无需改代码；
- 启用 **Enforce HTTPS** 可避免混合内容。

如果域名刚绑定、输出还没更新，先等 Pages 设置页面显示证书/域名验证完成，再手动重跑 workflow。

## 常见问题

| 现象 | 原因与处理 |
|---|---|
| Actions 报 `Get Pages site failed` / `Ensure GitHub Pages has been enabled` | 还没有把 Pages 的 Source 设为 **GitHub Actions**。完成上面第 2 步后重跑。 |
| 页面白屏，F12 里 `/assets/...` 或 `/logo.png` 404 | 用错误的 base 构建/上传了。请让 workflow 自行构建；手动构建时要设置 `VITE_BASE_PATH=/<repo>/`，并确认访问地址带 `/<repo>/`。 |
| 首页正常，直接打开或刷新 `/repo/query` 404 | 上传目录里缺少 `404.html`。使用 `build:pages`；如果自己跑 `vite build`，再执行 `node scripts/prepare-pages.mjs`。 |
| 页面一直转圈或提示加载失败 | 公开数据接口/网络不可达。检查 `https://oier.api.baoshuo.dev/result.info.json` 是否可访问；静态站点本身已加载。 |
| workflow 没有自动运行 | 当前分支不是 `main` / `master`，或 Actions 被组织策略禁用。修改 `on.push.branches` 或在 Actions 页面手动 Run workflow。 |
| 修改了浏览器路由但没有生效 | 浏览器/CDN 缓存了旧 `assets` 或部署未完成；等 Pages 部署状态变绿后硬刷新。 |
| 想本地复现 Pages 构建 | 见下面「本地构建」；`build` 是根路径构建，`build:pages` 才会生成 404 回退。 |

## 本地构建与验证

普通本地开发仍然直接使用根路径：

```powershell
cd G:\OI\oierdbquery\OIerDb-master
corepack yarn workspace frontend-legacy dev --host 127.0.0.1 --port 5173
# http://127.0.0.1:5173/query
```

模拟项目 Pages 的子路径构建：

```powershell
$env:VITE_BASE_PATH = '/oierdbquery/'
$env:SITE_URL = 'https://example.github.io/oierdbquery/'
corepack yarn workspace frontend-legacy build:pages
```

把 `apps/frontend-legacy/dist` 挂到一个带 `/<repo>/` 前缀的静态服务器上（缺省路径回退到 `404.html`）即可验证；本次已用等价的本地 Pages 模拟服务器验证：

- 直接打开 `/oierdbquery/query`：文档由 `404.html` 返回（HTTP 404），但页面正常启动，命中 **120** 人；
- 五个模板计数：120 / 283 / 300 / 306 / 642；
- 页面实际加载 `logo.png` 的地址为 `/oierdbquery/logo.png`，无根路径资源 404；
- 导航链接均为 `/oierdbquery/...`；manifest 图标解析到 `/oierdbquery/android-chrome-*.png`；
- 导出 JSON 的档案链接为 `/oierdbquery/oier/:uid`；分享链接以 `/oierdbquery/query?q=` 开头；
- 直接打开 `/oierdbquery/query/code` 也由 404 回退正常启动，返回高级查询的链接保留 `/oierdbquery/` 前缀；
- 页面错误 0。

## 许可与品牌

本项目基于 **AGPL-3.0**，并保留 OIerDb 的作者署名、LICENSE 与项目说明。公开部署时请：

- 保留 [LICENSE](../LICENSE)、[README](../README.md) 及页脚中的作者/来源信息；
- 不删除、遮挡原有版权声明，不让人误以为你的 Pages 站点是 OIerDb 官方版本；
- 如需改名为衍生项目，请遵循 README 中关于 OIerDb 名称、商标与徽标的说明，并明确标注与原项目的关系。

最后提醒：GitHub Pages 在中国大陆的访问速度/稳定性因网络环境差异较大。如果你的主要用户在中国大陆，仍可继续用 Pages 作为演示，同时考虑自定义域名 + CDN，或改用 Cloudflare Pages / 国内可访问的静态托管。前端构建与部署方式相同。
