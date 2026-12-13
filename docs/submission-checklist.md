# 完整提交包：手动上传核对

[返回项目README](../README.md)

1. 解压包后打开`xingong-agent`，把**里面的全部文件和子文件夹**上传到原仓库根目录，替换同名旧文件。不要只传ZIP，不要在仓库再套一层`xingong-agent/`。
2. 根目录应直接有 `index.html`、`README.md`、`eval_v1.csv`、`eval_v2.csv`、`agent.js`、`eval-store.js`、`feedback.js`、`feedback-data.js`、`feedback-report.js`、`feedback-cloud.js`、`feedback.css`、`course-preview.js`，以及 `assets/`、`collector/`、`docs/`、`knowledge/`、`skills/`。不要漏掉 `assets/feedback-icons.js`、`assets/page-index.js` 与 4 个 `assets/pages-*.js`。
3. 保留原GitHub Pages设置和原有`.github`等配置；不需要先清空仓库，也不要清理浏览器评估记录。
4. 公开前确认课程允许展示[这些原页节选](sources.md)。提交并等待部署后，点击 README 第一行，打开知识库搜索 `7±2`，进入“七与四的条件”。点击引用应直接出现原图，切换 P13、P15 并放大核对。手机上检查红色菜单与自测入口。
5. 在 GitHub README 中依次点击 [v1 报告](eval-v1.md)、[v2 报告](eval-v2.md)、[两轮对比](eval-comparison.md)、[可用性报告](usability-results.md)、[六份评分](usability-scores.csv)和[任务明细](usability-tasks.csv)。无需重跑模型、重新同步标签或导入历史报告。
6. v1 知识题 80%、v2 为 90%，红队均 5/5。六份问卷来自 `2026-12-13.3`，本次改后版本为 `2026-12-13.4`。[本地技术检查](usability-checks.json)与实测结果分开记录。公开报告不会自动填入任何人的本机收件箱。
7. 只上传包内材料。私人密钥、原始 PDF、反馈原件、原话、管理口令和带提交权限的链接不要上传公开仓库。快照和原始答卷请在本人设备另行保留。
8. 如另做复测，使用新版邀请；旧版答卷与新版隔离，先备份。默认私下回传，`collector/` 仅是可选服务的源代码，上传 GitHub 不会自动启用服务。见[回收说明](usability-protocol.md)。

完整过程、改进前后与AI使用说明均见README。无需安装依赖或构建，助教可完整下载后双击`index.html`。
