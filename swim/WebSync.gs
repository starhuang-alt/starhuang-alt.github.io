/**
 * 班際游泳賽｜網站同步（WebSync.gs）
 * 把「賽程結果」＋「秩序冊」裡填好的比賽成績，整理成只含公開欄位的「網站資料」工作表。
 * 網站讀取的是「網站資料」發佈到網路的 CSV，不含學號與教練評語。
 *
 * 安裝：擴充功能 → Apps Script → 新增檔案 WebSync.gs → 貼上本檔 → 上方選 setupWebSync → 執行（授權一次）。
 * 之後老師只要在「秩序冊」填「比賽成績」「名次／備註」，約 1 分鐘內網站就會更新。
 * 臨時換人：直接在「秩序冊」該水道的「姓名」欄改成替補選手（換班級時「班級」欄一起改），
 * 程式會自動到「全體成績」找他的級數與報名成績；網站上會標示「換人」。清空姓名＝該水道不出賽。
 */

var WEB_SHEET = '網站資料';
var WEB_HEADER = ['時段', '項目', '組別', '場次', '水道', '班級', '選手', '級數', '報名成績', '比賽成績', '名次', '同步時間', '異動'];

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
    var out = buildWebRows_(ss);
    out[1] && (out[1][11] = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd HH:mm'));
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

/** 以「秩序冊」為準（含臨時換人）；秩序冊裡沒有的時段才用「賽程結果」 */
function buildWebRows_(ss) {
  var norm = function (x) { return String(x || '').replace(/\s+/g, ''); };
  // 全體成績：時段|班級|姓名 → 成績原文
  var roster = {};
  var rs = ss.getSheetByName('全體成績');
  if (rs) rs.getDataRange().getValues().slice(1).forEach(function (r) {
    var c = clean_(r[1]), n = norm(r[3]);
    if (!n) return;
    roster[[String(r[0]).trim(), c, n].join('|')] = r[4];
    if (!((c + '|' + n) in roster)) roster[c + '|' + n] = r[4];
  });
  // 賽程結果：原始排程
  var sched = {}, groupM = {}, schedRows = [];
  ss.getSheetByName('賽程結果').getDataRange().getValues().slice(1).forEach(function (r) {
    if (!r[0]) return;
    var slot = String(r[1]).trim(), ev = String(r[2]).trim();
    var g = parseInt(String(r[3]).replace(/\D/g, ''), 10), lane = Number(r[4]);
    var o = { slot: slot, ev: ev, g: g, lane: lane, m: String(r[0]), cls: clean_(r[5]), name: String(r[7]).replace(/\s+/g, ' ').trim(), seed: r[8] };
    sched[[slot, ev, g, lane].join('|')] = o;
    groupM[[slot, ev, g].join('|')] = o.m;
    schedRows.push(o);
  });
  // 秩序冊
  var order = [], covered = {};
  var os = ss.getSheetByName('秩序冊');
  if (os) {
    var v = os.getDataRange().getDisplayValues(), slot = '', ev = '', g = 0;
    for (var i = 0; i < v.length; i++) {
      var a = String(v[i][0]).trim();
      if (a.indexOf('🚩') === 0) { slot = a.split('：').slice(1).join('：').trim(); covered[slot] = true; continue; }
      var m = a.match(/^第\s*\d+\s*項\s+(.+?)\s*\(第(\d+)組\)/);
      if (m) { ev = m[1].trim(); g = Number(m[2]); continue; }
      if (/^\d+$/.test(a) && slot && ev) {
        order.push({ slot: slot, ev: ev, g: g, lane: Number(a), cls: String(v[i][1] || '').trim(),
          name: String(v[i][3] || '').replace(/\s+/g, ' ').trim(), seedRaw: v[i][4], res: String(v[i][5] || '').trim(), rk: String(v[i][6] || '').trim() });
      }
    }
  }
  var out = [WEB_HEADER];
  order.forEach(function (o) {
    if (!o.name) return; // 姓名清空＝不出賽
    var key = [o.slot, o.ev, o.g, o.lane].join('|'), orig = sched[key];
    var cls = o.cls || (orig ? orig.cls : '');
    var changed = !orig || norm(orig.name) !== norm(o.name) || orig.cls !== cls;
    var seed;
    if (!changed) seed = parseSeed_(orig.seed);
    else if (o.ev.indexOf('接力') >= 0) seed = ['', ''];
    else {
      var raw = roster[[o.slot, cls, norm(o.name)].join('|')];
      if (raw === undefined) raw = roster[cls + '|' + norm(o.name)];
      seed = parseSeed_(raw);
    }
    out.push([o.slot, o.ev, o.g, groupM[[o.slot, o.ev, o.g].join('|')] || '', o.lane, cls, o.name,
      seed[0], seed[1], o.res, o.rk, '', changed ? (orig ? '換人' : '新增') : '']);
  });
  schedRows.forEach(function (o) {
    if (covered[o.slot]) return;
    var s = parseSeed_(o.seed);
    out.push([o.slot, o.ev, o.g, o.m, o.lane, o.cls, o.name, s[0], s[1], '', '', '', '']);
  });
  return out;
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
