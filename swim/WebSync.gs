/**
 * 班際游泳賽｜網站同步（WebSync.gs）
 * 把「賽程結果」＋「秩序冊」裡填好的比賽成績，整理成只含公開欄位的「網站資料」工作表。
 * 網站讀取的是「網站資料」發佈到網路的 CSV，不含學號與教練評語。
 *
 * 安裝：擴充功能 → Apps Script → 新增檔案 WebSync.gs → 貼上本檔 → 上方選 setupWebSync → 執行（授權一次）。
 * 之後老師只要在「秩序冊」填「比賽成績」「名次／備註」，約 1 分鐘內網站就會更新。
 * 臨時換人：在「秩序冊」該水道的「學號」欄填替補選手學號（建議，同名也不會錯），
 *   程式依學號從「學號名冊」帶出中文姓名、班級、英文姓名，並從「全體成績」帶出報名成績；網站標示「換人」。
 *   只改「姓名」也可以，但遇到同名時會標示「同名請填學號」。清空姓名＝該水道不出賽。
 * 學號名冊：存在另一個不公開的試算表（ROSTER_ID）；更新名冊後執行一次 importRoster。
 *   核對結果（查無學號、姓名或班級不符）寫在名冊檔的「核對結果」分頁。網站只公開英文姓名，不公開學號。
 */

var ROSTER_ID = '1Rh-ZrbM2VkLErmxNNA5GfeuR_ndfrNDPPSZ9_p9MuDc';

var WEB_SHEET = '網站資料';
var WEB_HEADER = ['時段', '項目', '組別', '場次', '水道', '班級', '選手', '級數', '報名成績', '比賽成績', '名次', '同步時間', '異動', '英文姓名'];

/** 不用 onOpen 名稱，避免和原本 Code.gs 的選單衝突 */
function addWebMenu() {
  SpreadsheetApp.getUi().createMenu('🌐 網站同步')
    .addItem('立即同步到網站', 'syncWebData')
    .addItem('匯入學號名冊（更新名冊後執行）', 'importRoster')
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

/** 把不公開名冊讀進程式的屬性（不會出現在試算表或網站上） */
function importRoster() {
  var v = SpreadsheetApp.openById(ROSTER_ID).getSheets()[0].getDataRange().getDisplayValues();
  var map = {};
  v.slice(1).forEach(function (r) { var id = String(r[0]).trim(); if (id) map[id] = [String(r[1]).trim(), String(r[2]).trim(), String(r[3]).trim()]; });
  var json = JSON.stringify(map), props = PropertiesService.getScriptProperties(), n = Math.ceil(json.length / 8000);
  var old = Number(props.getProperty('roster_n') || 0);
  for (var i = 0; i < old; i++) props.deleteProperty('roster_' + i);
  for (var j = 0; j < n; j++) props.setProperty('roster_' + j, json.slice(j * 8000, (j + 1) * 8000));
  props.setProperty('roster_n', String(n));
  Logger.log('學號名冊已匯入：' + Object.keys(map).length + ' 人');
  syncWebData();
}

function loadRoster_() {
  var props = PropertiesService.getScriptProperties(), n = Number(props.getProperty('roster_n') || 0), s = '';
  for (var i = 0; i < n; i++) s += props.getProperty('roster_' + i) || '';
  try { return s ? JSON.parse(s) : {}; } catch (e) { return {}; }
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

/** 以「秩序冊」為準（含臨時換人，學號優先）；秩序冊裡沒有的時段才用「賽程結果」 */
function buildWebRows_(ss) {
  var norm = function (x) { return String(x || '').replace(/\s+/g, ''); };
  var roster = loadRoster_(), byName = {};
  Object.keys(roster).forEach(function (id) { var k = roster[id][0] + '|' + norm(roster[id][1]); (byName[k] = byName[k] || []).push(id); });
  // 全體成績：學號 → 成績原文；班級|姓名 → [學號...]
  var seedById = {}, seedByName = {};
  var rs = ss.getSheetByName('全體成績');
  if (rs) rs.getDataRange().getValues().slice(1).forEach(function (r) {
    var c = clean_(r[1]), n = norm(r[3]), id = String(r[2] || '').trim();
    if (!n) return;
    if (id) seedById[id] = r[4];
    var k = c + '|' + n; if (!(k in seedByName)) seedByName[k] = r[4];
    if (id) { (byName[k] = byName[k] || []); if (byName[k].indexOf(id) < 0) byName[k].push(id); }
  });
  var uniqueId = function (cls, name) { var l = byName[cls + '|' + norm(name)] || []; return l.length === 1 ? l[0] : (l.length > 1 ? 'MULTI' : ''); };
  var enOf = function (id) { return id && roster[id] ? roster[id][2] : ''; };
  // 賽程結果
  var sched = {}, groupM = {}, schedRows = [];
  ss.getSheetByName('賽程結果').getDataRange().getValues().slice(1).forEach(function (r) {
    if (!r[0]) return;
    var slot = String(r[1]).trim(), ev = String(r[2]).trim();
    var g = parseInt(String(r[3]).replace(/\D/g, ''), 10), lane = Number(r[4]);
    var o = { slot: slot, ev: ev, g: g, lane: lane, m: String(r[0]), cls: clean_(r[5]), sid: String(r[6] || '').trim(), name: String(r[7]).replace(/\s+/g, ' ').trim(), seed: r[8] };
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
        order.push({ slot: slot, ev: ev, g: g, lane: Number(a), cls: String(v[i][1] || '').trim(), sid: String(v[i][2] || '').trim(),
          name: String(v[i][3] || '').replace(/\s+/g, ' ').trim(), res: String(v[i][5] || '').trim(), rk: String(v[i][6] || '').trim() });
      }
    }
  }
  var out = [WEB_HEADER], check = [['時段', '項目', '組別', '水道', '班級', '學號', '姓名', '問題']];
  var flag = function (o, cls, sid, name, msg) { check.push([o.slot, o.ev, o.g, o.lane, cls, sid, name, msg]); };
  var emit = function (o, m, cls, name, seed, res, rk, note, en) {
    out.push([o.slot, o.ev, o.g, m, o.lane, cls, name, seed[0], seed[1], res, rk, '', note, en]);
  };
  order.forEach(function (o) {
    var orig = sched[[o.slot, o.ev, o.g, o.lane].join('|')], M = groupM[[o.slot, o.ev, o.g].join('|')] || '';
    if (!o.name && (!o.sid || (orig && o.sid === orig.sid))) return; // 姓名清空（學號沒換）＝不出賽
    var relay = o.ev.indexOf('接力') >= 0;
    var cls = o.cls || (orig ? orig.cls : ''), name = o.name, sid = o.sid, note = '', en = '';
    if (relay) {
      var changedR = !orig || norm(orig.name) !== norm(name) || orig.cls !== cls;
      emit(o, M, cls, name, ['', ''], o.res, o.rk, changedR ? (orig ? '換人' : '新增') : '', '');
      return;
    }
    var origSid = orig ? orig.sid : '';
    if (sid && sid !== origSid) {                       // 填了新學號：以學號為準
      var rec = roster[sid];
      if (rec) {
        if (name && norm(name) !== norm(rec[1])) flag(o, cls, sid, name, '姓名與名冊不符（名冊：' + rec[1] + '），已用名冊姓名');
        name = rec[1]; cls = rec[0];
      } else flag(o, cls, sid, name, '名冊查無此學號');
      note = orig ? '換人' : '新增';
    } else if (orig && norm(name) !== norm(orig.name)) { // 只改了姓名
      var u = uniqueId(cls, name);
      if (u === 'MULTI') { sid = ''; note = '同名請填學號'; flag(o, cls, '', name, '同班有同名學生，請在學號欄填學號'); }
      else { sid = u; note = '換人'; if (!u) flag(o, cls, '', name, '名冊查無此姓名，請填學號'); }
    } else if (!orig) {
      sid = sid || (uniqueId(cls, name) === 'MULTI' ? '' : uniqueId(cls, name)); note = '新增';
    } else {
      sid = origSid;
      if (!sid) { var u2 = uniqueId(cls, name); sid = u2 === 'MULTI' ? '' : u2; }
    }
    if (sid && roster[sid]) {
      if (norm(roster[sid][1]) !== norm(name)) flag(o, cls, sid, name, '姓名與名冊不符（名冊：' + roster[sid][1] + '）');
      else if (roster[sid][0] !== cls) flag(o, cls, sid, name, '班級與名冊不符（名冊：' + roster[sid][0] + '）');
    } else if (sid && Object.keys(roster).length) flag(o, cls, sid, name, '名冊查無此學號');
    else if (!sid) flag(o, cls, '', name, '沒有學號，英文獎狀將用中文姓名');
    en = enOf(sid);
    var seed = !note && orig ? parseSeed_(orig.seed)
      : parseSeed_(sid && seedById[sid] !== undefined ? seedById[sid] : seedByName[cls + '|' + norm(name)]);
    emit(o, M, cls, name, seed, o.res, o.rk, note, en);
  });
  schedRows.forEach(function (o) {
    if (covered[o.slot]) return;
    var s2 = parseSeed_(o.seed);
    out.push([o.slot, o.ev, o.g, o.m, o.lane, o.cls, o.name, s2[0], s2[1], '', '', '', '', o.ev.indexOf('接力') >= 0 ? '' : enOf(o.sid)]);
  });
  writeCheck_(check);
  return out;
}

/** 核對結果寫到不公開的名冊檔（沒有權限時略過，不影響網站同步） */
function writeCheck_(rows) {
  try {
    var f = SpreadsheetApp.openById(ROSTER_ID), sh = f.getSheetByName('核對結果') || f.insertSheet('核對結果');
    sh.clearContents();
    rows[0].push('核對時間：' + Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd HH:mm'));
    rows = rows.map(function (r) { while (r.length < rows[0].length) r.push(''); return r; });
    sh.getRange(1, 1, rows.length, rows[0].length).setNumberFormat('@').setValues(rows);
  } catch (e) { Logger.log('核對結果未寫入：' + e.message); }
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
