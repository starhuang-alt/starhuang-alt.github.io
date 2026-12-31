# 青山校區水上運動會戰情板

網址：https://starhuang-alt.github.io/qingshan-swim/

- 資料來源：Google 試算表「青山校區水上運動會_成績登錄」，每列一個水道。
  老師在「比賽成績」填時間（例如 18.62、1:05.30），「名次」欄可填 DQ、棄權；接力抽籤後在「班級」填班級、「選手」可填棒次名單。
- 試算表發佈到網路（CSV）的網址貼到 `config.js` 的 `csvUrl`。沒有設定時用 `snapshot.csv`（分組表原始資料）。
- `records.js`：大會紀錄（秩序冊第 5 頁），破紀錄會自動標示。
- 積分規則在 `config.js`：`points`（第 1–8 名）與 `relayEntry`（接力參賽分）。
