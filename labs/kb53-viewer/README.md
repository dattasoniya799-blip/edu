# 53 初中知识清单 · 图谱与母题查看器

零依赖实验室查看器（非 npm workspace，不影响根 lockfile 与 Docker 构建）。

## 数据源与使用

- 唯一事实数据：`../../data/kb53/book.json` 与 `../../data/kb53/relations.json`
- 更新 `data/kb53/*.json` 后执行：
  ```bash
  node labs/kb53-viewer/sync.mjs
  ```
- 直接在浏览器打开 `知识清单.html` 即可查看三科全景环、章节先修流向图（DAG）、公式角标批注、侧栏悬浮联动、图示结构化转写与自测题。
