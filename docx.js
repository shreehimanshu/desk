/* Adjudication Desk – small Word (.docx) writer that works offline.
   Blocks:
     {p:"text with **bold** and __underline__", align:"center|right|both|left", bold, size, indent, hanging, before, after, pageBreakBefore, keepNext}
     {table:[[cell,...],...], widths:[%...], header:true, size}   cell = "text" or {text, bold, align, shade}
     {pagebreak:true}
*/
"use strict";
const DocX = (() => {
  const xe = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  function runs(text, base) {
    base = base || {}; const out = []; const parts = String(text == null ? "" : text).split(/(\*\*[^*]+\*\*|__[^_]+__)/);
    for (const part of parts) {
      if (!part) continue;
      let t = part, b = !!base.bold, u = false;
      if (/^\*\*[^*]+\*\*$/.test(part)) { t = part.slice(2, -2); b = true; }
      else if (/^__[^_]+__$/.test(part)) { t = part.slice(2, -2); u = true; }
      const lines = t.split("\n");
      lines.forEach((ln, i) => {
        let rp = (b ? "<w:b/>" : "") + (u ? '<w:u w:val="single"/>' : "") + (base.italic ? "<w:i/>" : "") + (base.size ? '<w:sz w:val="' + Math.round(base.size * 2) + '"/><w:szCs w:val="' + Math.round(base.size * 2) + '"/>' : "");
        out.push("<w:r>" + (rp ? "<w:rPr>" + rp + "</w:rPr>" : "") + (i > 0 ? "<w:br/>" : "") + '<w:t xml:space="preserve">' + xe(ln) + "</w:t></w:r>");
      });
    }
    return out.join("");
  }
  function para(b, inCell) {
    const jc = { center: "center", right: "right", both: "both", left: "left", justify: "both" }[b.align || (inCell ? "left" : "both")];
    let ppr = '<w:jc w:val="' + jc + '"/>';
    const after = b.after != null ? b.after : (inCell ? 0 : 160), before = b.before || 0;
    ppr += '<w:spacing w:before="' + before + '" w:after="' + after + '" w:line="' + (inCell ? 240 : 276) + '" w:lineRule="auto"/>';
    if (b.indent || b.hanging) ppr += '<w:ind w:left="' + (b.indent || 0) + '"' + (b.hanging ? ' w:hanging="' + b.hanging + '"' : "") + "/>";
    if (b.keepNext) ppr += "<w:keepNext/>";
    if (b.pageBreakBefore) ppr += "<w:pageBreakBefore/>";
    return "<w:p><w:pPr>" + ppr + "</w:pPr>" + runs(b.p, { bold: b.bold, size: b.size, italic: b.italic }) + "</w:p>";
  }
  function table(b) {
    const W = 9026, widths = (b.widths || b.table[0].map(() => 100 / b.table[0].length)).map(p => Math.round(W * p / 100));
    const bd = '<w:tblBorders>' + ["top", "left", "bottom", "right", "insideH", "insideV"].map(s => '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="808080"/>').join("") + '</w:tblBorders>';
    let x = '<w:tbl><w:tblPr><w:tblW w:w="' + W + '" w:type="dxa"/>' + bd + '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' + widths.map(w => '<w:gridCol w:w="' + w + '"/>').join("") + "</w:tblGrid>";
    // Page breaking: a row never splits across pages and the header row repeats. A table that fits on one page
    // is kept together (Word moves it to the next page only if it does not fit where it falls); a longer table
    // flows on from where it starts, so no page is left half empty in front of it.
    const fs = b.size || 10, rowPts = row => Math.max(...row.map((cell, ci) => {
      const t = String(typeof cell === "object" && cell !== null ? (cell.text == null ? "" : cell.text) : (cell == null ? "" : cell));
      const cpl = Math.max(4, Math.floor((widths[ci] - 160) / (fs * 10)));
      return t.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / cpl)), 0);
    })) * fs * 1.2 + 5;
    const together = b.keepTogether !== false && b.table.reduce((h, r) => h + rowPts(r), 0) <= 640;
    b.table.forEach((row, ri) => {
      const hdr = b.header && ri === 0, keep = together && ri < b.table.length - 1;
      x += "<w:tr><w:trPr><w:cantSplit/>" + (hdr ? "<w:tblHeader/>" : "") + "</w:trPr>";
      row.forEach((cell, ci) => {
        const c = typeof cell === "object" && cell !== null ? cell : { text: cell };
        const shade = c.shade || (hdr ? "E7ECF3" : null);
        x += '<w:tc><w:tcPr><w:tcW w:w="' + widths[ci] + '" w:type="dxa"/>' + (shade ? '<w:shd w:val="clear" w:color="auto" w:fill="' + shade + '"/>' : "") + "</w:tcPr>" +
          para({ p: c.text == null ? "" : String(c.text), bold: c.bold || hdr, align: c.align || "left", size: b.size || 10, keepNext: keep || hdr }, true) + "</w:tc>";
      });
      x += "</w:tr>";
    });
    return x + "</w:tbl>" + para({ p: "", after: 120 });
  }
  function documentXml(blocks, opt) {
    blocks.forEach((b, i) => { const n = blocks[i + 1]; if (b.p != null && n && n.table) b.keepNext = true; }); // a heading stays with its table
    const body = blocks.map(b => b.table ? table(b) : b.pagebreak ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : para(b)).join("");
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>' + body +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1440" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
  }
  function stylesXml(opt) {
    const f = xe(opt.font || "Times New Roman"), sz = Math.round((opt.size || 12) * 2);
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' + f + '" w:hAnsi="' + f + '" w:cs="' + f + '" w:eastAsia="' + f + '"/><w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/><w:lang w:val="en-IN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>';
  }
  const CT = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';
  const RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
  const DOCRELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  /* --- minimal ZIP (stored) --- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const te = new TextEncoder(), chunks = [], central = []; let off = 0;
    const d = new Date(), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    for (const [name, content] of files) {
      const nb = te.encode(name), data = typeof content === "string" ? te.encode(content) : content, crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
      chunks.push(new Uint8Array(h.buffer), nb, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, tm, true); c.setUint16(14, dt, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nb);
      off += 30 + nb.length + data.length;
    }
    const csize = central.reduce((s, x) => s + x.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...chunks, ...central, new Uint8Array(e.buffer)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  }
  function build(blocks, opt) {
    opt = opt || {};
    return zip([["[Content_Types].xml", CT], ["_rels/.rels", RELS], ["word/_rels/document.xml.rels", DOCRELS], ["word/document.xml", documentXml(blocks, opt)], ["word/styles.xml", stylesXml(opt)]]);
  }
  /* Simple template text -> blocks.
     Blank line = new paragraph. "# " centred bold, "## " bold, "> " right-aligned, "- " indented item,
     a paragraph that is exactly {{block_name}} is replaced by blocks from `blocksFor`. */
  function fromTemplate(text, vars, blocksFor) {
    const optional = (vars && vars.__optional) || [];
    const fill = s => s.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (m, k) => (vars[k] != null && vars[k] !== "" ? String(vars[k]) : optional.includes(k) ? "" : "[" + k.replace(/_/g, " ") + "]")).replace(/[ \t]+$/gm, "");
    const mark = l => (l.match(/^(## |# |> |< |- )/) || [""])[0];
    const out = [];
    String(text || "").replace(/\r/g, "").split(/\n\s*\n/).forEach(chunk => {
      const raw0 = chunk.trim(); if (!raw0) return;
      const m = raw0.match(/^\{\{\s*([a-z0-9_]+)\s*\}\}$/i);
      if (m && blocksFor && blocksFor[m[1]]) { out.push(...blocksFor[m[1]]()); return; }
      // split a block where the line marker changes (e.g. "# Office" then "# Address", or "< F. No." then "> Date")
      const groups = []; raw0.split("\n").forEach(l => { const k = mark(l); const g = groups[groups.length - 1];
        if (g && (k === "" || k === g.k) && !(k === "# " || k === "## ")) g.lines.push(l); else groups.push({ k, lines: [l] }); });
      groups.forEach(g => { const raw = g.lines.join("\n");
        if (raw.startsWith("# ")) out.push({ p: fill(raw.slice(2)), align: "center", bold: true, after: 0 });
        else if (raw.startsWith("## ")) out.push({ p: fill(raw.slice(3)), bold: true, align: "left", keepNext: true });
        else if (raw.startsWith("> ")) out.push({ p: fill(raw.replace(/^> /gm, "")), align: "right" });
        else if (raw.startsWith("- ")) raw.split("\n").forEach(l => out.push({ p: fill(l.replace(/^- /, "")), indent: 567, after: 60 }));
        else if (raw.startsWith("< ")) out.push({ p: fill(raw.replace(/^< /gm, "")), align: "left" });
        else { const t = fill(raw); if (t.trim() || !g.lines.some(l => /\{\{/.test(l))) out.push({ p: t }); } });
      // last centred heading line of a block gets normal spacing after it
      for (let i = out.length - 1; i >= 0 && out[i].align === "center" && out[i].after === 0; i--) { out[i].after = 160; break; }
    });
    return out;
  }
  return { build, fromTemplate };
})();
