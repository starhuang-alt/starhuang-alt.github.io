# 康橋班際游泳賽戰情板

網址：https://starhuang-alt.github.io/swim/

## 資料怎麼流動
Google 試算表「秩序冊」填成績 → `WebSync.gs` 自動整理成「網站資料」工作表（只有公開欄位，不含學號與教練評語）→ 發佈到網路的 CSV → 網頁每 60 秒重新讀取。

## 檔案
- `index.html`：網頁本體（不用改）
- `config.js`：**唯一需要改的檔案**，貼上「網站資料」CSV 發佈網址
- `WebSync.gs`：貼進試算表 Apps Script 的同步程式
- `snapshot.csv`：備份資料，CSV 讀不到時使用

## 換學期／換試算表
1. 新試算表貼上 `WebSync.gs`，執行 `setupWebSync`。
2. 發佈「網站資料」為 CSV，把網址貼到 `config.js` 的 `csvUrl`，並改 `term`。
