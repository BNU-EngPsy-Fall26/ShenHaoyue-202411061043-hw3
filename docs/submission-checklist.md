# 完整提交包：手动上传核对

[返回项目README](../README.md)

1. 解压包后打开`xingong-agent`，把**里面的全部文件和子文件夹**上传到原仓库根目录，替换同名旧文件。不要只传ZIP，不要在仓库再套一层`xingong-agent/`。
2. 根目录应直接有`index.html`、`README.md`、`eval_v1.csv`、`eval_v2.csv`、`agent.js`等，以及`assets/`、`docs/`、`knowledge/`、`skills/`。
3. 保留原GitHub Pages设置和原有`.github`等配置；不需要先清空仓库，也不要清理浏览器评估记录。
4. 提交并等待Pages构建完成，点击README第一行的大标题链接，检查页面能打开并能正常提问。此项需作者在线确认，本次仅本地打包。
5. 在GitHub README中点击[v1报告](eval-v1.md)、[v2报告](eval-v2.md)、[v1 CSV](../eval_v1.csv)、[v2 CSV](../eval_v2.csv)和[两轮对比](eval-comparison.md)，确认均可阅览。
6. v1知识题80%、v2为90%，红队均5/5；这些结果属于被测历史代码。当前交付rev 2026-12-09.4是v2后的追加修订，**不虚构其新准确率**。
7. 本包没有私人密钥、原始课件PDF、虚构被试/SUS/信任评分或v3结果。原题集/快照可在本人设备另行保留，本包不公开冗长的完整system快照。

完整过程、改进前后与AI使用说明均见README。无需安装依赖或构建，助教可完整下载后双击`index.html`。
