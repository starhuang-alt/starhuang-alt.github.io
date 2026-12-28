// 班際游泳賽戰情板設定（接手老師只需要改這個檔案）
window.SWIM_CONFIG = {
  // Google 試算表「網站資料」→ 檔案 → 共用 → 發佈到網路 → 逗號分隔值 (.csv) 後得到的網址，貼在引號中間
  csvUrl: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRoZX1q_7qyGeYaS_D1zqpx8JfT6hheDRoEgWWNt2hDcTkeFobpSx3pPFuNzdIqN3pV_ItUeDMvbx1p/pub?gid=1448242628&single=true&output=csv',
  // 網頁每隔幾秒重新讀取一次（最少 30）
  refreshSeconds: 60,
  // 顯示在標題下的學期
  term: '115學年度第1學期',
  // 獎狀：每個年級、每個項目頒到第幾名
  awardTop: 8,
  // 獎狀上的日期與英文學期
  awardDateZh: '中華民國 116 年 1 月 8 日',
  awardDateEn: 'Presented on January 8th, 2027',
  awardTermEn: 'in the 1st semester, 2026-2027.'
};
