/* =====================================================================
   TrazaPlanta · GENERADOR DE EXCEL (.xlsx) SIN DEPENDENCIAS
   ---------------------------------------------------------------------
   Construye archivos OOXML (.xlsx) válidos 100 % en el navegador:
   - Encabezado institucional (#E1F0EC / #0A544E) con fila inmovilizada
   - Autofiltro activo en todas las columnas
   - Detección automática de números vs texto (conserva códigos y ceros)
   - Ancho automático de columnas
   ===================================================================== */
var TPXLSX = (function () {
  'use strict';

  var CRC_TAB = (function () {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC_TAB[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    var s = unescape(encodeURIComponent(str)), out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  function u16(v) { return [v & 0xFF, (v >>> 8) & 0xFF]; }
  function u32(v) { return [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF]; }

  function zipStore(entries) {
    var files = [], offset = 0, cd = [];
    entries.forEach(function (e) {
      var name = utf8Bytes(e.name), data = typeof e.data === 'string' ? utf8Bytes(e.data) : e.data;
      var crc = crc32(data), len = data.length;
      var lfh = new Uint8Array([
        0x50, 0x4B, 0x03, 0x04, 20, 0, 0x00, 0x08, 0, 0, 0, 0, 0, 0
      ].concat(u32(crc), u32(len), u32(len), u16(name.length), [0, 0]));
      files.push(lfh, name, data);

      var cdh = new Uint8Array([
        0x50, 0x4B, 0x01, 0x02, 20, 0, 20, 0, 0x00, 0x08, 0, 0, 0, 0, 0, 0
      ].concat(u32(crc), u32(len), u32(len), u16(name.length), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], u32(offset)));
      cd.push(cdh, name);
      offset += lfh.length + name.length + len;
    });
    var cdSize = cd.reduce(function (s, a) { return s + a.length; }, 0);
    var eocd = new Uint8Array([
      0x50, 0x4B, 0x05, 0x06, 0, 0, 0, 0
    ].concat(u16(entries.length), u16(entries.length), u32(cdSize), u32(offset), [0, 0]));

    var total = offset + cdSize + eocd.length, out = new Uint8Array(total), pos = 0;
    files.concat(cd, [eocd]).forEach(function (chunk) { out.set(chunk, pos); pos += chunk.length; });
    return out;
  }

  function xmlEsc(s) {
    return String(s == null ? '' : s)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function colRef(n) {
    var s = '';
    while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }

  function parseNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v == null ? '' : v).trim();
    if (!s || /^0\d/.test(s)) return null;
    // Formato es-CO: 1.234,56 -> 1234.56; solo si es estrictamente número
    if (/^-?\d{1,3}(\.\d{3})*(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d+(,\d+)?$/.test(s)) s = s.replace(',', '.');
    else if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    var n = Number(s);
    return isFinite(n) ? n : null;
  }

  function construir(filas, opts) {
    opts = opts || {};
    var hoja = String(opts.hoja || 'Reporte').replace(/[\\/*?:[\]]/g, ' ').slice(0, 31) || 'Reporte';
    var titulo = opts.titulo || '';
    var subtitulo = opts.subtitulo || '';
    var allRows = [], headerIdx = 0;
    if (titulo) { allRows.push({ vals: [titulo], style: 2 }); headerIdx++; }
    if (subtitulo) { allRows.push({ vals: [subtitulo], style: 3 }); headerIdx++; }
    if (titulo || subtitulo) { allRows.push({ vals: [], style: 0 }); headerIdx++; }
    (filas || []).forEach(function (r, idx) {
      allRows.push({ vals: r, style: idx === 0 ? 1 : 0, esHeader: idx === 0 });
    });

    var maxCols = allRows.reduce(function (m, r) { return Math.max(m, r.vals.length); }, 1);
    var widths = new Array(maxCols).fill(12);
    allRows.forEach(function (r) {
      if (r.style === 2 || r.style === 3) return;
      r.vals.forEach(function (v, ci) {
        var len = String(v == null ? '' : v).split('\n').reduce(function (mx, ln) { return Math.max(mx, ln.length); }, 0);
        widths[ci] = Math.min(48, Math.max(widths[ci], len + 3));
      });
    });

    var colsXml = '<cols>' + widths.map(function (w, i) {
      return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
    }).join('') + '</cols>';

    var rowsXml = allRows.map(function (r, ri) {
      var rNum = ri + 1;
      if (!r.vals.length) return '<row r="' + rNum + '"/>';
      var ht = r.esHeader ? ' ht="26" customHeight="1"' : '';
      var cells = r.vals.map(function (v, ci) {
        var ref = colRef(ci + 1) + rNum, sAttr = r.style ? ' s="' + r.style + '"' : '';
        if (!r.esHeader && r.style === 0) {
          var numVal = parseNum(v);
          if (numVal !== null) return '<c r="' + ref + '"' + sAttr + '><v>' + numVal + '</v></c>';
        }
        return '<c r="' + ref + '" t="inlineStr"' + sAttr + '><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
      }).join('');
      return '<row r="' + rNum + '"' + ht + '>' + cells + '</row>';
    }).join('');

    var hRowNum = headerIdx + 1;
    var freeze = '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + hRowNum + '" topLeftCell="A' + (hRowNum + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
    var autoFilter = filas && filas.length > 1 ? '<autoFilter ref="A' + hRowNum + ':' + colRef(maxCols) + (headerIdx + filas.length) + '"/>' : '';

    var sheetXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      freeze + colsXml + '<sheetData>' + rowsXml + '</sheetData>' + autoFilter + '</worksheet>';

    var stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="4">' +
      '<font><sz val="11"/><color rgb="FF16252C"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><color rgb="FF0A544E"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="13"/><color rgb="FF0D6A62"/><name val="Calibri"/></font>' +
      '<font><i/><sz val="10"/><color rgb="FF56676C"/><name val="Calibri"/></font>' +
      '</fonts>' +
      '<fills count="3">' +
      '<fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFE1F0EC"/></patternFill></fill>' +
      '</fills>' +
      '<borders count="2">' +
      '<border><left/><right/><top/><bottom/><diagonal/></border>' +
      '<border><left style="thin"><color rgb="FFC3CFCB"/></left><right style="thin"><color rgb="FFC3CFCB"/></right><top style="thin"><color rgb="FFC3CFCB"/></top><bottom style="thin"><color rgb="FF0D6A62"/></bottom><diagonal/></border>' +
      '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="4">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="top" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
      '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '</cellXfs></styleSheet>';

    var wbXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets><sheet name="' + xmlEsc(hoja) + '" sheetId="1" r:id="rId1"/></sheets></workbook>';

    var wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>';

    var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    var ctXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>';

    return zipStore([
      { name: '[Content_Types].xml', data: ctXml },
      { name: '_rels/.rels', data: rootRels },
      { name: 'xl/workbook.xml', data: wbXml },
      { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
      { name: 'xl/styles.xml', data: stylesXml },
      { name: 'xl/worksheets/sheet1.xml', data: sheetXml }
    ]);
  }

  return { construir: construir };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = TPXLSX;
