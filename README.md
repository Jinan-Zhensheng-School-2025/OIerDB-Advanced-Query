<p align="center"><img src="apps/frontend-legacy/public/logo.png"></p>

<h1 align="center">OIerDb</h1>

> 下一代的 OIerDb。

OIerDb 可以通过 [oier.baoshuo.dev](https://oier.baoshuo.dev) 在线使用。

## 高级查询（Query Studio）

新的可视化高级查询入口位于 `/query`（导航栏「高级查询」）。它把「写一段 JavaScript 过滤」升级为可组合、可解释、可分享的查询工作台：

- **11 种条件**：多场比赛的奖项、分数、名次，以及省份、学校、入学年份、性别、CCF 等级、OIerDb 分数、CCF 分数、姓名；
- **3 种组合方式**：全部满足（AND）、任一满足（OR）、至少 N 项（N-of-M）；
- **证据化结果**：每条结果展开后可查看逐条条件判定，以及比赛、奖项、分数、名次、学校证据；
- **可复现**：查询编码在 URL 中，一键复制分享链接；全部命中结果可导出 CSV / JSON；
- **有起点**：内置 5 个经过真实数据核验的查询模板；默认「双料一等」命中 120 人；
- **向下兼容**：旧版 JavaScript 自定义搜索保留在 `/query/code`，`/custom-search` 会重定向到 `/query`。

![高级查询总览](docs/screenshots/01-overview.png)

设计说明、查询语义、数据边界与验证记录：

- [高级查询设计说明](docs/advanced-query.md)
- [真实数据核验与预设说明](docs/query-data-notes.md)

### 本地开发与测试

```bash
cd OIerDb-master
corepack yarn install
corepack yarn workspace frontend-legacy dev --host 127.0.0.1 --port 5173
# 打开 http://127.0.0.1:5173/query

corepack yarn workspace frontend-legacy test
corepack yarn workspace frontend-legacy build
```

查询引擎位于 `apps/frontend-legacy/src/pages/query/`，不依赖第三方运行时库；单元测试使用 Node 24 内置测试运行器（51 个用例）。

### 部署到 GitHub Pages

仓库已包含 [Deploy to GitHub Pages](.github/workflows/pages.yml) 工作流，支持项目子路径、SPA 深链接回退与自定义域名，**不需要配置 Secrets**。

只需三步：

1. 把项目推送到 GitHub 仓库（当前快照未带 `.git`，初始化与推送命令见下方文档）；
2. 在仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**；
3. 推送后等待 **Deploy to GitHub Pages** 完成（也可以在 Actions 页面手动运行）。项目站点的访问地址通常是 `https://<user>.github.io/<repo>/query`。

详细步骤、自定义域名、数据/网络说明与排错见 [部署到 GitHub Pages](docs/github-pages.md)。

## 开源许可

本项目基于 [GNU Affero General Public License v3.0](./LICENSE) 许可协议开源。

根据许可协议，您如果使用本项目的数据、代码或衍生作品，需要遵守 AGPL-3.0 许可协议的相关规定，包括但不限于使用相同的许可证公开源代码、保留作者信息等义务。您在使用本项目或在进行对本项目衍生内容的处理或再发布时，不可移除、隐藏、遮挡本项目的版权声明与作者/来源署名信息。

本项目的开源许可不授予对「OIerDb」名称、商标、徽标及其他品牌标识的使用权。未经授权，不得将上述名称或标识用于衍生项目的品牌宣传，不得冒充本项目官方版本，亦不得暗示衍生项目获得了原项目或其维护者的认可。衍生版本应采用具有明显区分度的名称和标识，并明确说明其与原项目的关系。为合理署名、标注来源或履行开源许可义务而提及本项目名称的，不受此限制。

额外地，使用生成式人工智能、自动化工具或其他技术手段处理本项目的代码及其他内容，并不改变相关内容的权利归属，也不免除依法适用的开源许可义务。本项目反对通过 AI 改写、自动化转换、重新编排等方式，未经适当授权复制或改编本项目中受著作权保护的内容，删除应当保留的署名及许可信息，或将相关成果冒充为完全独立的原创作品。

欢迎在研究、教育及其他合法场景中使用和引用本项目。引用本项目整理的数据或研究成果时，建议注明来源、项目仓库地址及所使用的数据版本，以便他人追溯和核验。（项目地址：<https://github.com/OIerDb-ng/OIerDb>）

## Author

**OIerDb** © [Baoshuo](https://github.com/renbaoshuo), Released under the [AGPL-3.0](./LICENSE) License.<br>
Authored and maintained by Baoshuo with help from [contributors](https://github.com/renbaoshuo/OIerDb/contributors).

> [Personal Website](https://baoshuo.ren) · [Blog](https://blog.baoshuo.ren) · GitHub [@renbaoshuo](https://github.com/renbaoshuo) · Twitter [@renbaoshuo](https://twitter.com/renbaoshuo)
