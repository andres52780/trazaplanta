/* =====================================================================
   TrazaPlanta · EXCEL (.xlsx) Y CSV SIN DEPENDENCIAS (LECTURA Y ESCRITURA)
   ---------------------------------------------------------------------
   100 % en el navegador y Node.js:
   - construir(filas, opts): genera un .xlsx de una hoja (exportación de tablas)
   - construirLibro(hojas): genera un .xlsx con múltiples hojas (plantillas)
   - leer(arrayBuffer): lee cualquier .xlsx (Excel, Google Sheets, openpyxl, etc.)
     con soporte ZIP Stored + Deflate, sharedStrings, inlineStr y fechas Excel
   - leerCSV(texto): lee CSV/TSV con autodetección de separador y comillas
   - plantillaMigracion(): genera la plantilla oficial multi-hoja para migrar
     datos desde sistemas contables o Excel asistido por IA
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

  function bytesToUtf8(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes);
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('utf8');
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return decodeURIComponent(escape(s));
  }

  function u16(v) { return [v & 0xFF, (v >>> 8) & 0xFF]; }
  function u32(v) { return [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF]; }
  function r16(b, o) { return b[o] | (b[o + 1] << 8); }
  function r32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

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

  function inflateRaw(bytes) {
    if (typeof DecompressionStream !== 'undefined') {
      try {
        var ds = new DecompressionStream('deflate-raw');
        var writer = ds.writable.getWriter();
        writer.write(bytes);
        writer.close();
        return new Response(ds.readable).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
      } catch (e) { /* sigue a fallback Node */ }
    }
    if (typeof require === 'function') {
      try {
        var zlib = require('zlib');
        var out = zlib.inflateRawSync(Buffer.from(bytes));
        return Promise.resolve(new Uint8Array(out.buffer, out.byteOffset, out.byteLength));
      } catch (e2) {
        return Promise.reject(new Error('No se pudo descomprimir el archivo Excel: ' + e2.message));
      }
    }
    return Promise.reject(new Error('Su navegador no soporta descomprimir archivos .xlsx. Use Chrome, Edge o Safari actualizado, o suba el archivo en formato CSV.'));
  }

  function unzip(arrayBuffer) {
    var b = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
    // Buscar End of Central Directory (PK\x05\x06) desde el final
    var eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
      if (b[i] === 0x50 && b[i + 1] === 0x4B && b[i + 2] === 0x05 && b[i + 3] === 0x06) { eocd = i; break; }
    }
    if (eocd < 0) return Promise.reject(new Error('El archivo no es un Excel (.xlsx) válido.'));
    var totalEntries = r16(b, eocd + 10);
    var cdOffset = r32(b, eocd + 16);
    var pos = cdOffset, items = [];
    for (var n = 0; n < totalEntries; n++) {
      if (pos + 46 > b.length || r32(b, pos) !== 0x02014B50) break;
      var method = r16(b, pos + 10);
      var compSize = r32(b, pos + 20);
      var nameLen = r16(b, pos + 28);
      var extraLen = r16(b, pos + 30);
      var commLen = r16(b, pos + 32);
      var localOff = r32(b, pos + 42);
      var name = bytesToUtf8(b.subarray(pos + 46, pos + 46 + nameLen));
      pos += 46 + nameLen + extraLen + commLen;
      if (name.endsWith('/')) continue;
      if (localOff + 30 > b.length || r32(b, localOff) !== 0x04034B50) continue;
      var lNameLen = r16(b, localOff + 26);
      var lExtraLen = r16(b, localOff + 28);
      var dataStart = localOff + 30 + lNameLen + lExtraLen;
      var raw = b.subarray(dataStart, dataStart + compSize);
      items.push({ name: name.replace(/^\/+/, ''), method: method, raw: raw });
    }
    var map = {};
    var tareas = items.map(function (it) {
      if (it.method === 0) { map[it.name] = it.raw; return Promise.resolve(); }
      if (it.method === 8) return inflateRaw(it.raw).then(function (u) { map[it.name] = u; });
      return Promise.reject(new Error('Método de compresión ZIP no soportado (' + it.method + ').'));
    });
    return Promise.all(tareas).then(function () { return map; });
  }

  function xmlEsc(s) {
    return String(s == null ? '' : s)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function xmlUnesc(s) {
    return String(s == null ? '' : s)
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) { return String.fromCharCode(parseInt(h, 16)); })
      .replace(/&#(\d+);/g, function (_, d) { return String.fromCharCode(parseInt(d, 10)); })
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  }

  function colRef(n) {
    var s = '';
    while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }

  function colIdx(ref) {
    var m = /^([A-Za-z]+)/.exec(String(ref || ''));
    if (!m) return -1;
    var s = m[1].toUpperCase(), n = 0;
    for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
    return n - 1;
  }

  function parseNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v == null ? '' : v).trim();
    if (!s || /^0\d/.test(s)) return null;
    if (/^-?\d{1,3}(\.\d{3})*(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d+(,\d+)?$/.test(s)) s = s.replace(',', '.');
    else if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    var n = Number(s);
    return isFinite(n) ? n : null;
  }

  function buildSheetXml(filas, opts) {
    opts = opts || {};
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

    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      freeze + colsXml + '<sheetData>' + rowsXml + '</sheetData>' + autoFilter + '</worksheet>';
  }

  var STYLES_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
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

  function construirLibro(hojas) {
    var lista = (hojas && hojas.length ? hojas : [{ nombre: 'Reporte', filas: [] }]).map(function (h, i) {
      var nom = String(h.nombre || ('Hoja ' + (i + 1))).replace(/[\\/*?:[\]]/g, ' ').trim().slice(0, 31) || ('Hoja ' + (i + 1));
      return { nombre: nom, xml: buildSheetXml(h.filas || [], h) };
    });
    // Garantizar nombres únicos
    var usados = {};
    lista.forEach(function (h) {
      var base = h.nombre, k = base.toLowerCase(), n = 2;
      while (usados[k]) { h.nombre = (base.slice(0, 28) + ' ' + (n++)).slice(0, 31); k = h.nombre.toLowerCase(); }
      usados[k] = 1;
    });

    var sheetsXml = lista.map(function (h, i) {
      return '<sheet name="' + xmlEsc(h.nombre) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
    }).join('');
    var wbXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheets>' + sheetsXml + '</sheets></workbook>';

    var relsItems = lista.map(function (_, i) {
      return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
    });
    relsItems.push('<Relationship Id="rId' + (lista.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>');
    var wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + relsItems.join('') + '</Relationships>';

    var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>';

    var overrides = lista.map(function (_, i) {
      return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
    }).join('');
    var ctXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      overrides + '</Types>';

    var entries = [
      { name: '[Content_Types].xml', data: ctXml },
      { name: '_rels/.rels', data: rootRels },
      { name: 'xl/workbook.xml', data: wbXml },
      { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
      { name: 'xl/styles.xml', data: STYLES_XML }
    ];
    lista.forEach(function (h, i) { entries.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: h.xml }); });
    return zipStore(entries);
  }

  function construir(filas, opts) {
    opts = opts || {};
    return construirLibro([{ nombre: opts.hoja || 'Reporte', filas: filas || [], titulo: opts.titulo || '', subtitulo: opts.subtitulo || '' }]);
  }

  // ---------- Lectura de .xlsx
  function attr(tag, name) {
    var re = new RegExp('\\b' + name + '="([^"]*)"');
    var m = re.exec(tag);
    return m ? xmlUnesc(m[1]) : '';
  }

  function parseSharedStrings(xml) {
    if (!xml) return [];
    var out = [], reSi = /<si\b[^>]*>([\s\S]*?)<\/si>/g, m;
    while ((m = reSi.exec(xml))) {
      var body = m[1], txt = '', reT = /<t\b[^>]*>([\s\S]*?)<\/t>/g, mt;
      while ((mt = reT.exec(body))) txt += xmlUnesc(mt[1]);
      out.push(txt);
    }
    return out;
  }

  function esFormatoFecha(code) {
    var s = String(code || '').replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '');
    return /[ymd]/i.test(s) && !/^0*[#0.,%\sE+-]+$/i.test(s);
  }

  function parseDateStyles(xml) {
    var dateStyleIdx = {};
    if (!xml) return dateStyleIdx;
    var customFmts = {}, reFmt = /<numFmt\b([^>]*)\/?>/g, m;
    while ((m = reFmt.exec(xml))) {
      var id = Number(attr(m[1], 'numFmtId')), code = attr(m[1], 'formatCode');
      if (isFinite(id)) customFmts[id] = code;
    }
    var xfsMatch = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml);
    if (!xfsMatch) return dateStyleIdx;
    var reXf = /<xf\b([^>]*)(?:\/>|>[\s\S]*?<\/xf>)/g, idx = 0;
    while ((m = reXf.exec(xfsMatch[1]))) {
      var fid = Number(attr(m[1], 'numFmtId'));
      var esBuiltIn = (fid >= 14 && fid <= 22) || (fid >= 45 && fid <= 47);
      if (esBuiltIn || (customFmts[fid] && esFormatoFecha(customFmts[fid]))) dateStyleIdx[idx] = true;
      idx++;
    }
    return dateStyleIdx;
  }

  function excelSerialAFecha(n) {
    if (!(n >= 1 && n < 100000)) return String(n);
    // Época Excel 1900 (ajuste de día bisiesto fantasma 1900-02-29)
    var ms = Math.round((n - 25569) * 86400 * 1000);
    var d = new Date(ms);
    if (isNaN(d.getTime())) return String(n);
    var y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, day = d.getUTCDate();
    return y + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function parseSheetXml(xml, ss, dateStyles) {
    var rows = [], reRow = /<row\b[^>]*>([\s\S]*?)<\/row>/g, mr;
    while ((mr = reRow.exec(xml))) {
      var rXml = mr[1], row = [];
      var reCell = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g, mc;
      while ((mc = reCell.exec(rXml))) {
        var cAttr = mc[1], cBody = mc[2] || '';
        var ref = attr(cAttr, 'r'), t = attr(cAttr, 't'), s = attr(cAttr, 's');
        var ci = colIdx(ref);
        if (ci < 0) ci = row.length;
        while (row.length < ci) row.push('');
        var val = '';
        if (t === 'inlineStr') {
          var reT = /<t\b[^>]*>([\s\S]*?)<\/t>/g, mt;
          while ((mt = reT.exec(cBody))) val += xmlUnesc(mt[1]);
        } else {
          var mv = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(cBody);
          var raw = mv ? xmlUnesc(mv[1]) : '';
          if (t === 's') val = ss[Number(raw)] != null ? ss[Number(raw)] : '';
          else if (t === 'b') val = raw === '1' ? 'Sí' : 'No';
          else if (t === 'str' || t === 'e') val = raw;
          else if (raw !== '') {
            var num = Number(raw);
            if (isFinite(num) && s !== '' && dateStyles[Number(s)]) val = excelSerialAFecha(num);
            else val = raw;
          }
        }
        row[ci] = String(val == null ? '' : val).trim();
      }
      while (row.length && row[row.length - 1] === '') row.pop();
      if (row.some(function (x) { return x !== ''; })) rows.push(row);
    }
    return rows;
  }

  function leer(arrayBuffer) {
    return unzip(arrayBuffer).then(function (files) {
      var wbRaw = files['xl/workbook.xml'];
      if (!wbRaw) throw new Error('El archivo no contiene xl/workbook.xml.');
      var wbXml = bytesToUtf8(wbRaw);
      var relsXml = files['xl/_rels/workbook.xml.rels'] ? bytesToUtf8(files['xl/_rels/workbook.xml.rels']) : '';
      var ss = files['xl/sharedStrings.xml'] ? parseSharedStrings(bytesToUtf8(files['xl/sharedStrings.xml'])) : [];
      var dateStyles = files['xl/styles.xml'] ? parseDateStyles(bytesToUtf8(files['xl/styles.xml'])) : {};

      var rels = {}, reRel = /<Relationship\b([^>]*)\/?>/g, m;
      while ((m = reRel.exec(relsXml))) {
        var rid = attr(m[1], 'Id'), tgt = attr(m[1], 'Target');
        if (rid && tgt) {
          tgt = tgt.replace(/^\/+/, '');
          if (tgt.indexOf('xl/') !== 0) tgt = 'xl/' + tgt.replace(/^\.\.\//, '');
          rels[rid] = tgt;
        }
      }

      var hojas = [], porNombre = {}, reSh = /<sheet\b([^>]*)\/?>/g;
      while ((m = reSh.exec(wbXml))) {
        var nombre = attr(m[1], 'name');
        var rid2 = attr(m[1], 'r:id') || attr(m[1], 'id');
        var ruta = rels[rid2] || '';
        var bytes = files[ruta];
        if (!bytes && ruta) bytes = files[ruta.replace(/^xl\//, '')];
        var filas = bytes ? parseSheetXml(bytesToUtf8(bytes), ss, dateStyles) : [];
        hojas.push({ nombre: nombre, filas: filas });
        porNombre[nombre] = filas;
      }
      return { hojas: hojas, porNombre: porNombre };
    });
  }

  // ---------- Lectura de CSV / TSV
  function leerCSV(texto) {
    var s = String(texto || '').replace(/^\uFEFF/, '');
    if (!s.trim()) return [];
    var primera = s.split(/\r?\n/)[0] || '';
    var cPunto = (primera.match(/;/g) || []).length;
    var cComa = (primera.match(/,/g) || []).length;
    var cTab = (primera.match(/\t/g) || []).length;
    var sep = cTab > cPunto && cTab > cComa ? '\t' : (cPunto >= cComa && cPunto > 0 ? ';' : ',');
    var rows = [], row = [], cur = '', inQ = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i], nx = s[i + 1];
      if (inQ) {
        if (ch === '"' && nx === '"') { cur += '"'; i++; }
        else if (ch === '"') inQ = false;
        else cur += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === sep) { row.push(cur.trim()); cur = ''; }
        else if (ch === '\r' && nx === '\n') { row.push(cur.trim()); if (row.some(Boolean)) rows.push(row); row = []; cur = ''; i++; }
        else if (ch === '\n' || ch === '\r') { row.push(cur.trim()); if (row.some(Boolean)) rows.push(row); row = []; cur = ''; }
        else cur += ch;
      }
    }
    row.push(cur.trim());
    if (row.some(Boolean)) rows.push(row);
    return rows;
  }

  // ---------- Plantilla oficial multi-hoja para migración desde Excel / IA
  var PLANTILLA_ESQ = [
    {
      hoja: 'Insumos',
      cols: ['Nombre*', 'Tipo*', 'Unidad*', 'Stock mínimo', 'Almacenamiento', 'Alérgenos', 'Especificación', 'Categoría calidad'],
      ejemplo: [
        ['Harina de trigo fortificada', 'Materia prima', 'kg', 50, 'Ambiente seco (15–25 °C)', 'Gluten', 'Bulto x 50 kg, humedad máx. 14%', 'Granos, harinas y secos'],
        ['Bolsa polipropileno 20x30', 'Empaque primario', 'und', 500, 'Bodega de empaques', '', 'Calibre 2, apta para alimentos', 'Empaque primario']
      ]
    },
    {
      hoja: 'Proveedores',
      cols: ['Nombre*', 'NIT', 'Contacto', 'Teléfono', 'Correo', 'Ciudad', 'Estado', 'Observaciones'],
      ejemplo: [
        ['Molinos del Valle S.A.S.', '900.123.456-7', 'Carlos Pérez', '310 555 0101', 'ventas@molinos.co', 'Manizales', 'Aprobado', 'Entrega martes y viernes']
      ]
    },
    {
      hoja: 'Clientes',
      cols: ['Nombre*', 'NIT', 'Contacto', 'Teléfono', 'Correo', 'Dirección', 'Observaciones'],
      ejemplo: [
        ['Supermercado Central S.A.S.', '890.456.789-1', 'María Gómez', '312 444 0202', 'compras@central.co', 'Cra 23 # 18-40', 'Pedido habitual lunes']
      ]
    },
    {
      hoja: 'Recetas',
      cols: ['Producto*', 'Presentación', 'Destino', 'Unidad', 'Rinde por tanda*', 'Vida útil (días)', 'Almacenamiento', 'Ingredientes (Insumo: cantidad; ...)', 'Empaques (Empaque: und por empaque; ...)', 'Precio venta', 'IVA venta (%)', 'Observaciones'],
      ejemplo: [
        ['Empanada de carne x10', 'Bolsa x 10 und', 'PT', 'und', 100, 30, 'Congelación (-18 °C)', 'Harina de trigo fortificada: 3.5', 'Bolsa polipropileno 20x30: 10', 14500, 0, 'Fritura 180 °C']
      ]
    },
    {
      hoja: 'Recepciones',
      cols: ['Fecha*', 'Insumo*', 'Proveedor', 'Lote proveedor', 'Lote interno', 'Cantidad*', 'Fecha fabricación', 'Fecha vencimiento', 'Factura', 'Temperatura (°C)', 'Estado', 'Costo unitario', 'IVA (%)', 'Saldo inicial', 'Recibió', 'Observaciones'],
      ejemplo: [
        ['2026-12-01', 'Harina de trigo fortificada', 'Molinos del Valle S.A.S.', 'LT-2026-88', '', 100, '2026-11-15', '2027-05-15', 'FV-4501', '20', 'Aprobado', 4200, 5, 'No', 'Bodega', 'Migrado desde contabilidad'],
        ['2026-12-01', 'Bolsa polipropileno 20x30', '', 'SALDO-INI', '', 1000, '', '', '', '', 'Aprobado', 85, 19, 'Sí', 'Bodega', 'Inventario inicial']
      ]
    },
    {
      hoja: 'Produccion',
      cols: ['Fecha*', 'Producto*', 'Tandas*', 'Cantidad producida*', 'Merma', 'Lote', 'Fecha vencimiento', 'Saldo inicial', 'Costo unitario inicial', 'Responsable', 'Observaciones'],
      ejemplo: [
        ['2026-12-02', 'Empanada de carne x10', 2, 200, 0, '', '2027-01-01', 'No', 0, 'Planta', 'Consume insumos automáticamente por FEFO'],
        ['2026-12-01', 'Empanada de carne x10', 1, 50, 0, 'PT-INI-001', '2027-01-01', 'Sí', 6200, 'Planta', 'Saldo inicial de producto terminado (no descuenta MP)']
      ]
    },
    {
      hoja: 'Despachos',
      cols: ['Fecha*', 'Cliente*', 'Producto*', 'Cantidad*', 'Lote', 'Remisión', 'Factura venta', 'Tipo salida', 'Placa', 'Conductor', 'Temperatura (°C)', 'Responsable', 'Observaciones'],
      ejemplo: [
        ['2026-12-03', 'Supermercado Central S.A.S.', 'Empanada de carne x10', 40, '', 'REM-101', 'FE-8890', 'Venta', 'ABC123', 'Luis Ruiz', '-18', 'Despachos', 'Asigna lote FEFO si se deja Lote vacío']
      ]
    },
    {
      hoja: 'Pedidos',
      cols: ['Fecha pedido', 'Fecha entrega*', 'Cliente*', 'Producto*', 'Cantidad*', 'Nota', 'Recibió'],
      ejemplo: [
        ['2026-12-10', '2026-12-12', 'Supermercado Central S.A.S.', 'Empanada de carne x10', 60, 'Entregar antes de 10 am', 'Ventas']
      ]
    }
  ];

  function plantillaMigracion() {
    var inst = [
      ['Hoja', 'Qué se carga', 'Campos obligatorios (*)', 'Reglas clave para llenar o transformar con IA'],
      ['Insumos', 'Materias primas, aditivos, empaques y otros insumos', 'Nombre*, Tipo*, Unidad*', 'Tipo: Materia prima (o MP), Aditivo o ingrediente menor (AD), Empaque primario (EP), Empaque secundario (ES), Otro insumo (OI). Unidad: kg, g, L, mL, und. Si ya existe el nombre, no se duplica.'],
      ['Proveedores', 'Directorio de proveedores', 'Nombre*', 'Estado: Aprobado, En evaluación o Suspendido (por defecto Aprobado). Si ya existe el nombre, se reutiliza sin duplicar.'],
      ['Clientes', 'Directorio de clientes', 'Nombre*', 'Si ya existe el nombre, se reutiliza sin duplicar.'],
      ['Recetas', 'Productos terminados y semielaborados', 'Producto*, Rinde por tanda*', 'Destino: PT (Producto terminado), MP (Semielaborado) o AMBOS. Ingredientes: "Nombre insumo: cantidad; Otro: cantidad". Empaques: "Nombre empaque: und_por_empaque; ...".'],
      ['Recepciones', 'Compras / ingresos de insumos o saldos iniciales', 'Fecha*, Insumo*, Cantidad*', 'Fecha en formato AAAA-MM-DD. Insumo y Proveedor pueden ir por Nombre o Código. Si Saldo inicial = Sí, no exige Proveedor ni Lote proveedor.'],
      ['Produccion', 'Órdenes de producción o saldos iniciales de PT', 'Fecha*, Producto*, Tandas*, Cantidad producida*', 'Si Saldo inicial = Sí, carga existencias iniciales de producto terminado sin descontar insumos. Si es No, descuenta insumos automáticamente por FEFO según la receta.'],
      ['Despachos', 'Salidas / ventas a clientes', 'Fecha*, Cliente*, Producto*, Cantidad*', 'Si se deja Lote vacío, TrazaPlanta asigna automáticamente el lote más próximo a vencer (FEFO). Tipo salida: Venta, Cortesía, Muestra, Devolución o Traslado.'],
      ['Pedidos', 'Pedidos pendientes de clientes', 'Fecha entrega*, Cliente*, Producto*, Cantidad*', 'Fecha pedido y Fecha entrega en formato AAAA-MM-DD. Se pueden agrupar varias filas del mismo cliente/fecha o una por producto.'],
      ['', '', '', ''],
      ['CONSEJO', 'Puede dejar vacías las hojas que no necesite migrar.', 'Solo llene desde la fila 2 de cada hoja.', 'Las hojas de datos vienen SIN filas de ejemplo para que no cargue datos falsos por error; vea la pestaña «Ejemplos» como referencia.']
    ];

    var ej = [['Hoja', 'Columna 1', 'Columna 2', 'Columna 3', 'Columna 4', 'Columna 5', 'Columna 6', 'Columna 7', 'Columna 8', 'Columna 9', 'Columna 10', 'Columna 11', 'Columna 12']];
    PLANTILLA_ESQ.forEach(function (def) {
      ej.push(['>>> ' + def.hoja].concat(def.cols));
      def.ejemplo.forEach(function (r) { ej.push([def.hoja].concat(r)); });
      ej.push([]);
    });

    var hojas = [
      { nombre: 'Instrucciones', titulo: 'TrazaPlanta · Plantilla oficial de migración desde Excel', subtitulo: 'Llene solo las hojas que necesite (desde la fila 2) y súbala en TrazaPlanta → Importar Excel.', filas: inst },
      { nombre: 'Ejemplos', titulo: 'Ejemplos de referencia (esta hoja NO se importa)', subtitulo: 'Use estos ejemplos como guía para usted o para pedirle a una IA que adapte su Excel contable.', filas: ej }
    ];
    PLANTILLA_ESQ.forEach(function (def) {
      hojas.push({ nombre: def.hoja, filas: [def.cols] });
    });
    return construirLibro(hojas);
  }

  return {
    construir: construir,
    construirLibro: construirLibro,
    leer: leer,
    leerCSV: leerCSV,
    plantillaMigracion: plantillaMigracion,
    PLANTILLA_ESQ: PLANTILLA_ESQ
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = TPXLSX;
