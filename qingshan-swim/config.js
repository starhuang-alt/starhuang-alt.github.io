// 青山校區水上運動會戰情板設定（接手老師只需要改這個檔案）
window.SWIM_CONFIG = {
  // Google 試算表「成績登錄」→ 檔案 → 共用 → 發佈到網路 → 選「成績登錄」工作表、逗號分隔值 (.csv) 後的網址
  csvUrl: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vR-kRv06Poe42U1hNl-P8Cef2wDZFIRQaKQCAGJsi3UBG_PunWEDkd1-_gknSzEouIwCHjixIbFj4gn/pub?output=csv',
  // 網頁每隔幾秒重新讀取一次（最少 30）
  refreshSeconds: 60,
  // 顯示在標題下的比賽名稱
  term: '小學中年級水上運動會',
  // 泳池水道數
  lanes: 8,
  // 名次積分（第 1 名到第 8 名）與接力參賽分
  points: [9, 7, 6, 5, 4, 3, 2, 1],
  relayEntry: 4,
  // 自動編排：個人賽水道（快→慢），組數依報名人數＝人數 ÷ 水道數（無條件進位）
  laneOrder: '4,5,3,6,2,1',
  // 接力水道（每班一隊，抽籤）
  relayLaneOrder: '4,5,3,6,2,7,1,8'
};
