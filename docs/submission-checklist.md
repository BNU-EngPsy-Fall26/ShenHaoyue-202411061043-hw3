# 完整提交包：手动上传核对

[返回项目README](../README.md)

1. 解压包后打开`xingong-agent`，把**里面的全部文件和子文件夹**上传到原仓库根目录，替换同名旧文件。不要只传ZIP，不要在仓库再套一层`xingong-agent/`。
2. 根目录应直接有 `index.html`、`README.md`、`eval_v1.csv`、`eval_v2.csv`、`agent.js`、`eval-store.js`、`feedback.js`、`feedback-data.js`、`feedback-report.js`、`feedback-cloud.js`、`feedback.css`，以及 `assets/`、`collector/`、`docs/`、`knowledge/`、`skills/`。不要漏掉 `assets/feedback-icons.js`。
3. 保留原GitHub Pages设置和原有`.github`等配置；不需要先清空仓库，也不要清理浏览器评估记录。
4. 提交并等待部署完成，点击 README 第一行的在线入口。打开“知识库”中 W09 的“组块与专家”，点击页码应显示同名摘要。再打开“评估与迭代”确认题集加载，不需要重新跑题或同步标签。
5. 在GitHub README中点击[v1报告](eval-v1.md)、[v2报告](eval-v2.md)、[v1 CSV](../eval_v1.csv)、[v2 CSV](../eval_v2.csv)和[两轮对比](eval-comparison.md)，确认均可阅览。
6. v1 知识题 80%、v2 为 90%，红队均 5/5。当前代码 `2026-12-13.3` 的[本地技术检查](feedback-checks.json)与这两次正式评估分开记录。换浏览器后评估页没有本机记录属正常现象，正式结果在上方报告和 CSV 中。
7. 本包没有私人密钥、原始课件PDF、虚构被试/SUS/信任评分或v3结果。原题集/快照可在本人设备另行保留，本包不公开冗长的完整system快照。
8. 打开「可用性反馈 → 邀请与汇总」，确认有五个编号，每个编号都有 A、B、C 三个题号。用另一浏览器打开第一条邀请，核对编号后退出。请从同一个浏览器将五条不同链接各私发给一人，不沿用旧版链接。默认需私下回传；`collector/` 是可选服务的源代码，上传 GitHub 不会自动启用服务。见[回收说明](usability-protocol.md)。
9. 答卷、包含原话的 CSV、收件箱口令和带提交权限的邀请链接不要上传公开仓库。回收后核实参与情况，只公开去除身份信息的问题总结。

完整过程、改进前后与AI使用说明均见README。无需安装依赖或构建，助教可完整下载后双击`index.html`。
