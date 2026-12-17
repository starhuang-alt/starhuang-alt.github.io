/**
 * 班際游泳賽｜網站同步（WebSync.gs）
 * 把「賽程結果」＋「秩序冊」裡填好的比賽成績，整理成只含公開欄位的「網站資料」工作表。
 * 網站讀取的是「網站資料」發佈到網路的 CSV，不含學號與教練評語。
 *
 * 安裝：擴充功能 → Apps Script → 新增檔案 WebSync.gs → 貼上本檔 → 上方選 setupWebSync → 執行（授權一次）。
 * 之後老師只要在「秩序冊」填「比賽成績」「名次／備註」，約 1 分鐘內網站就會更新。
 */

var WEB_SHEET = '網站資料';
var WEB_HEADER = ['時段', '項目', '組別', '場次', '水道', '班級', '選手', '級數', '報名成績', '比賽成績', '名次', '同步時間'];

/** 不用 onOpen 名稱，避免和原本 Code.gs 的選單衝突 */
function addWebMenu() {
  SpreadsheetApp.getUi().createMenu('🌐 網站同步')
    .addItem('立即同步到網站', 'syncWebData')
    .addItem('安裝自動同步（只需一次）', 'setupWebSync')
    .addToUi();
}

/** 安裝觸發器：編輯秩序冊時同步＋每 5 分鐘備援同步 */
function setupWebSync() {
  syncWebData(); // 先產生「網站資料」，就算下面的觸發器失敗也看得到結果
  var ss = SpreadsheetApp.getActive();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === 'onWebEdit' || f === 'syncWebData' || f === 'addWebMenu') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('addWebMenu').forSpreadsheet(ss).onOpen().create();
  ScriptApp.newTrigger('onWebEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('syncWebData').timeBased().everyMinutes(5).create();
  ss.setActiveSheet(ss.getSheetByName(WEB_SHEET));
  var msg = '已安裝自動同步，並完成第一次同步。下一步：檔案 → 共用 → 發佈到網路 → 只選「網站資料」→ 逗號分隔值 (.csv)。';
  try { SpreadsheetApp.getUi().alert(msg); } catch (err) { Logger.log(msg); }
}

function onWebEdit(e) {
  var name = e && e.range ? e.range.getSheet().getName() : '';
  if (name === '秩序冊' || name === '賽程結果') syncWebData();
}

function syncWebData() {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) return;
  Logger.log('開始同步網站資料');
  try {
    var ss = SpreadsheetApp.getActive();
    var results = readResults_(ss.getSheetByName('秩序冊'));
    var rows = ss.getSheetByName('賽程結果').getDataRange().getValues();
    var out = [WEB_HEADER];
    var stamp = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd HH:mm');
    for (var i = 1; i < rows.length; i++) {
      var r = rows[i];
      if (!r[0]) continue;
      var slot = String(r[1]).trim(), ev = String(r[2]).trim();
      var g = parseInt(String(r[3]).replace(/\D/g, ''), 10), lane = Number(r[4]);
      var cls = clean_(r[5]);
      var seed = parseSeed_(r[8]);
      var res = results[[slot, ev, g, lane].join('|')] || ['', ''];
      out.push([slot, ev, g, String(r[0]), lane, cls, String(r[7]).replace(/\s+/g, ' ').trim(),
        seed[0], seed[1], res[0], res[1], out.length === 1 ? stamp : '']);
    }
    var sh = ss.getSheetByName(WEB_SHEET) || ss.insertSheet(WEB_SHEET);
    sh.getRange(1, 1, out.length, WEB_HEADER.length).setNumberFormat('@').setValues(out);
    var extra = sh.getLastRow() - out.length;
    if (extra > 0) sh.getRange(out.length + 1, 1, extra, sh.getMaxColumns()).clearContent();
    sh.setFrozenRows(1);
    Logger.log('網站資料已更新：' + (out.length - 1) + ' 列');
  } finally {
    lock.releaseLock();
  }
}

/** 讀秩序冊：🚩 比賽時段 → 第 N 項 項目 (第g組) → 水道列的 F 比賽成績、G 名次／備註 */
function readResults_(sh) {
  var map = {};
  if (!sh) return map;
  var v = sh.getDataRange().getDisplayValues();
  var slot = '', ev = '', g = 0;
  for (var i = 0; i < v.length; i++) {
    var a = String(v[i][0]).trim();
    if (a.indexOf('🚩') === 0) { slot = a.split('：').slice(1).join('：').trim(); continue; }
    var m = a.match(/^第\s*\d+\s*項\s+(.+?)\s*\(第(\d+)組\)/);
    if (m) { ev = m[1].trim(); g = Number(m[2]); continue; }
    if (/^\d+$/.test(a) && slot && ev) {
      var f = String(v[i][5] || '').trim(), rk = String(v[i][6] || '').trim();
      if (f || rk) map[[slot, ev, g, Number(a)].join('|')] = [f, rk];
    }
  }
  return map;
}

/** 報名成績只留級數與秒數，去掉教練評語 */
function parseSeed_(t) {
  t = String(t || '');
  if (!t || t === 'NT') return ['', ''];
  var lv = (t.match(/^(\d+)級/) || [])[1] || '';
  var m = t.match(/速度：(\d+)m自(\d+):(\d+\.\d+)/);
  if (!m) return [lv, ''];
  var mm = Number(m[2]);
  return [lv, m[1] + 'm ' + (mm ? mm + ':' + m[3] : m[3])];
}

function clean_(c) {
  if (typeof c === 'number') return String(Math.round(c));
  return String(c || '').trim();
}
