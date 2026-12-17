/**
 * Nối Google Sheet của phòng vào web Thực Chiến Hàng Hoá.
 * Chỉ ĐỌC các file có trong trang "NGUON", không sửa gì trong sheet.
 *
 * Cài một lần:
 * 1. Tạo một Google Sheet mới (chỉ mình bạn mở được), vào Tiện ích mở rộng > Apps Script, dán toàn bộ mã này, bấm Lưu.
 * 2. Chọn hàm caiDat ở thanh trên, bấm Chạy, cho phép quyền. Trang NGUON được tạo sẵn và mã khoá hiện ở Nhật ký thực thi.
 * 3. Bấm Triển khai > Tuỳ chọn triển khai mới > Ứng dụng web. Thực thi: Tôi. Người có quyền truy cập: Bất kỳ ai. Bấm Triển khai.
 * 4. Chép đường dẫn kết thúc bằng /exec và mã khoá vào mục Nguồn dữ liệu trên web.
 * Sang tháng mới: thay link trong trang NGUON, không cần triển khai lại.
 */
var MAC_DINH = [
];

function caiDat() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var P = PropertiesService.getScriptProperties();
  P.setProperty('SS', ss.getId());
  if (!P.getProperty('KHOA')) P.setProperty('KHOA', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().slice(0, 8));
  var sh = ss.getSheetByName('NGUON');
  if (!sh) {
    sh = ss.insertSheet('NGUON');
    var R = [['Loại', 'Nhân viên (chỉ cho file QLTD)', 'Link Google Sheet']].concat(MAC_DINH.length ? MAC_DINH : [['Data lead', '', '']]);
    sh.getRange(1, 1, R.length, 3).setValues(R);
    sh.getRange(1, 1, 1, 3).setFontWeight('bold');
    sh.setColumnWidths(1, 3, 260);
  }
  Logger.log('MÃ KHOÁ: ' + P.getProperty('KHOA'));
}

/** Đổi mã khoá khi nghi bị lộ, sau đó dán mã mới vào web. */
function doiMaKhoa() {
  PropertiesService.getScriptProperties().deleteProperty('KHOA');
  caiDat();
}

function doPost(e) {
  var P = PropertiesService.getScriptProperties(), out;
  try {
    var q = JSON.parse(e.postData.contents);
    if (!P.getProperty('KHOA') || q.key !== P.getProperty('KHOA')) return traVe({ error: 'Sai mã khoá' });
    var names = (q.names || []).map(tu_);
    var rows = SpreadsheetApp.openById(P.getProperty('SS')).getSheetByName('NGUON').getDataRange().getValues().slice(1);
    out = { books: rows.filter(function (r) { return String(r[2]).trim(); }).map(function (r) { return docFile_(r, names); }) };
  } catch (err) { out = { error: String(err.message || err) }; }
  return traVe(out);
}
function doGet() { return traVe({ error: 'Trang này chỉ nhận yêu cầu từ web Thực Chiến Hàng Hoá' }); }
function traVe(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function docFile_(r, names) {
  try {
    var link = String(r[2]).trim(), m = link.match(/\/d\/([\w-]+)/);
    var ss = SpreadsheetApp.openById(m ? m[1] : link), tz = ss.getSpreadsheetTimeZone();
    var tabs = ss.getSheets().filter(function (s) { return !s.isSheetHidden() && s.getLastRow() > 0; }).map(function (s) {
      var v = s.getRange(1, 1, s.getLastRow(), Math.min(26, s.getLastColumn())).getValues().map(function (R) {
        return R.map(function (c) { return c instanceof Date ? Utilities.formatDate(c, tz, 'dd/MM/yyyy') : c; });
      });
      while (v.length && v[v.length - 1].every(function (c) { return c === '' || c === false; })) v.pop();
      return { t: s.getName(), rows: locLead_(v, names) };
    });
    return { name: ss.getName(), nv: String(r[1] || '').trim(), tabs: tabs };
  } catch (err) { return { name: String(r[0] || 'File') + (r[1] ? ' ' + r[1] : ''), err: String(err.message || err), tabs: [] }; }
}
/** File data lead của cả khối: chỉ gửi về các dòng của nhân sự trong phòng. */
function locLead_(v, names) {
  var h = -1, c = -1;
  for (var i = 0; i < Math.min(8, v.length) && h < 0; i++) for (var j = 0; j < Math.min(14, v[i].length); j++) if (/^nvkd$/i.test(String(v[i][j]).trim())) { h = i; c = j; break; }
  if (h < 0) return v;
  return v.slice(0, h + 1).concat(v.slice(h + 1).filter(function (R) { var a = tu_(R[c]); return names.some(function (b) { return trung_(a, b); }); }).map(function (R) { return R.slice(0, 14); }));
}
function tu_(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().split(/[^a-z0-9]+/).filter(String); }
function trung_(a, b) {
  if (!a.length || !b.length) return false;
  if (a.join(' ') === b.join(' ')) return true;
  var s = a.length <= b.length ? a : b, l = s === a ? b : a;
  return s.length >= 2 && s.every(function (t) { return l.indexOf(t) >= 0; });
}
