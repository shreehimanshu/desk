/* Adjudication Desk – reading SCN / RUD PDFs offline.
   1. pdf.js reads the text layer; pages without text are OCR'd with Tesseract (English, offline).
   2. extract() turns the text into suggestions the officer confirms. Nothing is saved without review. */
"use strict";
const Reader = (() => {
  let ocrWorker = null;
  async function getOcr(onProgress) {
    if (ocrWorker) return ocrWorker;
    const base = new URL(".", location.href).href;
    ocrWorker = await Tesseract.createWorker("eng", 1, {
      workerPath: base + "worker.min.js", corePath: base, langPath: base, gzip: true, cacheMethod: "none",
      logger: m => { if (onProgress && m && m.status === "recognizing text") onProgress(m.progress); }
    });
    return ocrWorker;
  }
  /* Returns {pages:[{n,text,ocr}], text} */
  async function readPdf(data, onStatus) {
    if (!window.pdfjsLib) throw new Error("PDF reader not loaded.");
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.js", location.href).href;
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(data), isEvalSupported: false }).promise;
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      onStatus && onStatus("Reading page " + n + " of " + pdf.numPages);
      const tc = await page.getTextContent();
      let text = layoutText(tc.items);
      let ocr = false;
      if (text.replace(/\s/g, "").length < 40) {
        onStatus && onStatus("Page " + n + " of " + pdf.numPages + " is scanned. Recognising text…");
        const vp = page.getViewport({ scale: 2.2 });
        const canvas = document.createElement("canvas"); canvas.width = vp.width; canvas.height = vp.height;
        await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
        const w = await getOcr(p => onStatus && onStatus("Page " + n + " of " + pdf.numPages + ": recognising text " + Math.round(p * 100) + "%"));
        const r = await w.recognize(canvas);
        text = r.data.text || ""; ocr = true;
        canvas.width = canvas.height = 0;
      }
      pages.push({ n, text, ocr });
    }
    return { pages, text: pages.map(p => "--- page " + p.n + " ---\n" + p.text).join("\n\n") };
  }
  function layoutText(items) {
    const rows = [];
    items.forEach(it => { if (!it.str) return; const y = Math.round(it.transform[5]); let r = rows.find(r => Math.abs(r.y - y) < 3); if (!r) { r = { y, parts: [] }; rows.push(r); } r.parts.push({ x: it.transform[4], s: it.str }); });
    rows.sort((a, b) => b.y - a.y);
    return rows.map(r => r.parts.sort((a, b) => a.x - b.x).map(p => p.s).join(" ").replace(/\s+/g, " ").trim()).join("\n");
  }

  /* ---------------- extraction ---------------- */
  const GST_CS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  function gstinValid(g) { if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false; let t = 0; for (let i = 0; i < 14; i++) { const v = GST_CS.indexOf(g[i]) * ((i % 2) + 1); t += Math.floor(v / 36) + (v % 36); } return GST_CS[(36 - (t % 36)) % 36] === g[14]; }
  const toDigit = { O: "0", Q: "0", D: "0", I: "1", L: "1", T: "1", S: "5", B: "8", Z: "2", G: "6" };
  const toLetter = { "0": "O", "1": "I", "5": "S", "8": "B", "2": "Z", "6": "G", "4": "A" };
  const swap = { "0": "O", O: "0", "1": "I", I: "1", L: "1", "5": "S", S: "5", "8": "B", B: "8", "2": "Z", Z: "2" };
  /* Fix common OCR confusions using the GSTIN pattern and its check digit. */
  function fixGstin(raw) {
    let g = raw.toUpperCase().replace(/[^A-Z0-9]/g, ""); if (g.length !== 15) return null;
    const pat = "DDLLLLLDDDDLAZA"; let a = g.split("");
    for (let i = 0; i < 15; i++) { const t = pat[i]; if (t === "D" && toDigit[a[i]]) a[i] = toDigit[a[i]]; if (t === "L" && toLetter[a[i]]) a[i] = toLetter[a[i]]; if (t === "Z" && a[i] === "2") a[i] = "Z"; }
    let cand = a.join(""); if (gstinValid(cand)) return { gstin: cand, fixed: cand !== g };
    for (const i of [12, 14]) { const s = swap[a[i]]; if (s) { const b = a.slice(); b[i] = s; const c = b.join(""); if (gstinValid(c)) return { gstin: c, fixed: true }; } }
    const b = a.slice(); if (swap[b[12]] && swap[b[14]]) { b[12] = swap[b[12]]; b[14] = swap[b[14]]; const c = b.join(""); if (gstinValid(c)) return { gstin: c, fixed: true }; }
    return { gstin: cand, fixed: cand !== g, invalid: true };
  }
  const amt = s => Number(String(s).replace(/[^\d.]/g, "").replace(/\.(?=.*\.)/g, "")) || 0;
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
  function isoDate(d, m, y) { if (y < 100) y += 2000; if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12 && y > 2016 && y < 2100)) return null; return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0"); }
  function dates(text) {
    const out = []; let m;
    const r1 = /\b(\d{1,2})[.\/-](\d{1,2})[.\/-](20\d{2})\b/g; while ((m = r1.exec(text))) { const d = isoDate(+m[1], +m[2], +m[3]); if (d) out.push({ iso: d, at: m.index }); }
    const r2 = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*[,.]?\s+(20\d{2})\b/gi; while ((m = r2.exec(text))) { const d = isoDate(+m[1], MONTHS[m[2].toLowerCase()], +m[3]); if (d) out.push({ iso: d, at: m.index }); }
    return out.sort((a, b) => a.at - b.at);
  }
  function fys(text) {
    const set = new Set(); let m;
    const r = /\b(?:F\.?Y\.?\s*)?(20\d{2})\s*[-–\/]\s*(\d{2,4})\b/g; while ((m = r.exec(text))) { const a = +m[1], b = +String(m[2]).slice(-2); if (b === (a + 1) % 100 && a >= 2017 && a <= 2035) set.add(a + "-" + String(a + 1).slice(2)); }
    const r2 = /\bF\.?Y\.?\s*(\d{2})\s*[-–]\s*(\d{2})\b/gi; while ((m = r2.exec(text))) { const a = 2000 + +m[1]; if (+m[2] === +m[1] + 1 && a >= 2017) set.add(a + "-" + m[2]); }
    const r3 = /(?:April|Apr)[,.\s]*(20\d{2})\s*(?:to|till|-|–)\s*(?:March|Mar)[,.\s]*(20\d{2})/gi; while ((m = r3.exec(text))) { for (let y = +m[1]; y < +m[2]; y++) if (y >= 2017) set.add(y + "-" + String(y + 1).slice(2)); }
    const r4 = /\b(\d{2})\s*[-–]\s*(\d{2})\b(?=\s+(?:\d|[A-Z]))/g; // table cells like "20-21"
    while ((m = r4.exec(text))) { const a = +m[1], b = +m[2]; if (a >= 17 && a <= 35 && b === a + 1) set.add("20" + m[1] + "-" + m[2]); }
    const r5 = /\b(?:20)?(\d{2})\s*[-–]\s*(\d{2})\s*(?:to|till|upto|–)\s*(?:FY\s*)?(?:20)?(\d{2})\s*[-–]\s*(\d{2})\b/gi;
    while ((m = r5.exec(text))) { const a = +m[1], b = +m[3]; if (+m[2] === a + 1 && +m[4] === b + 1 && a >= 17 && b >= a && b - a < 10) for (let y = a; y <= b; y++) set.add("20" + y + "-" + String(y + 1).padStart(2, "0")); }
    return [...set].sort();
  }
  function section(text) {
    const c = { "73": 0, "74": 0, "74A": 0 }; let m;
    const r = /(?:under|provisions? of|invok\w*|u\/s\.?)\s*(?:the\s*)?(?:sub-?section\s*\(\d+\)\s*of\s*)?Section\s*(74A|74|73)\b/gi;
    while ((m = r.exec(text))) c[m[1].toUpperCase()]++;
    const r2 = /Section\s*(74A|74|73)\s*\(1\)/gi; while ((m = r2.exec(text))) c[m[1].toUpperCase()] += 0.5;
    const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
    return best[1] > 0 ? best[0] : "";
  }
  function noticees(text) {
    const out = []; let m;
    const r = /\bM\/[sS]\.?\s+([A-Z][A-Za-z0-9&.,'()\- ]{2,80}?)(?=\s*(?:,|\(|\bhaving\b|\bhereinafter\b|\bsituated\b|\bis\b|\bwith\b|\bGSTIN\b|\n))/g;
    while ((m = r.exec(text))) { let n = m[1].replace(/\s+/g, " ").replace(/[.,\s]+$/, "").trim(); if (n.length < 4 || /^(the|said)\b/i.test(n)) continue; const k = n.toLowerCase().replace(/[^a-z0-9]/g, ""); const ex = out.find(o => o.key === k); if (ex) ex.count++; else out.push({ key: k, name: "M/s " + n, count: 1 }); }
    const r2 = /\b(Shri|Smt\.?|Sh\.)\s+([A-Z][A-Za-z.]+(?:\s+[A-Z][A-Za-z.]+){0,3})\s*\(([^)]{3,40})\)/g;
    while ((m = r2.exec(text))) { const n = m[1].replace(/\.$/, "") + " " + m[2]; const k = n.toLowerCase().replace(/[^a-z0-9]/g, ""); if (!out.find(o => o.key === k)) out.push({ key: k, name: n, role: m[3], count: 1, person: true }); }
    return out.sort((a, b) => (a.person ? 1 : 0) - (b.person ? 1 : 0) || b.count - a.count).slice(0, 8);
  }
  /* The operative "show cause as to why" paragraph: one demand item per (i), (ii)… */
  function demandItems(text) {
    const flat = text.replace(/\r/g, "");
    let start = flat.search(/show\s*cause[\s\S]{0,400}?as\s+to\s+why/i);
    if (start < 0) return { items: [], raw: "" };
    const tail = flat.slice(start);
    const endM = tail.slice(200).search(/\n\s*\d{1,2}\.\s+(?:The\s+(?:noticee|taxpayer)|If\s+no\s+cause|This\s+show\s+cause|The\s+list\s+of\s+documents)/i);
    const block = endM > 0 ? tail.slice(0, endM + 200) : tail.slice(0, 6000);
    const ROM = ["i","ii","iii","iv","v","vi","vii","viii","ix","x","xi","xii"];
    const items = []; let cur = null;
    block.split("\n").forEach(l => {
      // item starts: "i.", "(ii)", "iii)", OCR variants such as "iil.", "[", "|", "1.", "a)"
      const m = l.match(/^\s*(?:\(\s*)?(?:([ivxIl1|]{1,4}|[a-h])\s*[.)\]]|\[|\|)\s+(?=["'(A-Za-z])(.*)$/);
      if (m && !/^\s*\d{1,2}\.\s/.test(l)) { const raw = (m[1] || "").toLowerCase(); cur = { label: ROM.includes(raw) ? raw : ROM[items.length] || String(items.length + 1), text: m[2] }; items.push(cur); }
      else if (cur && l.trim()) cur.text += " " + l.trim();
    });
    items.forEach((it, i) => { if (!ROM.includes(it.label) || (i > 0 && ROM.indexOf(it.label) <= ROM.indexOf(items[i - 1].label))) it.label = ROM[i] || String(i + 1); it.text = it.text.replace(/\s+/g, " ").trim(); });
    items.forEach(it => {
      const t = it.text; it.kind = /\binterest\b/i.test(t) && !/\b(tax|ITC|input tax credit)\s+amounting/i.test(t) ? "interest" : /\bpenalt/i.test(t) && !/\bamounting\b/i.test(t) ? "penalty" : "tax";
      const tot = t.match(/(?:Rs\.?|₹|INR)\s*([\d,]{2,}(?:\.\d+)?)/i); it.total = tot ? amt(tot[1]) : null;
      if (it.kind === "tax" && !it.total && !/(IGST|CGST|SGST)\s*[:\-–]?\s*(?:Rs|₹)/i.test(t)) it.kind = /penalt|122|impos/i.test(t) ? "penalty" : "other";
      it.heads = {}; let m; const r = /\b(IGST|CGST|SGST|UTGST|Cess)\s*[:\-–]?\s*(?:Rs\.?|₹)?\s*([\d,]+)/gi;
      while ((m = r.exec(t))) { const h = m[1].toUpperCase().replace("CESS", "Cess"); if (it.heads[h] == null) it.heads[h] = amt(m[2]); }
      const sm = t.match(/Section\s*(74A|74|73|76|122|125)\s*(\(\d+\))?/i); it.section = sm ? sm[1].toUpperCase() + (sm[2] || "") : "";
      const sum = Object.values(it.heads).reduce((s, x) => s + x, 0);
      it.note = "";
      if (it.total && Object.keys(it.heads).length && Math.abs(sum - it.total) > 1) {
        // one head mis-read (e.g. cut off at the page edge)? Re-derive it from the total if the others agree.
        const hs = Object.keys(it.heads);
        for (const h of hs) { const others = sum - it.heads[h], fixed = it.total - others; if (fixed > 0 && String(fixed).startsWith(String(it.heads[h]))) { it.note = h + " read as " + it.heads[h].toLocaleString("en-IN") + "; corrected to " + fixed.toLocaleString("en-IN") + " from the total"; it.heads[h] = fixed; break; } }
        if (!it.note) it.note = "Head-wise figures add to " + sum.toLocaleString("en-IN") + " but the total says " + it.total.toLocaleString("en-IN") + ". Check.";
      }
      it.short = t.replace(/\s+/g, " ").slice(0, 160);
      it.issue = (t.match(/^(.{10,140}?)(?:amounting|of\s+Rs|Rs\.)/i) || [null, ""])[1].replace(/\s+/g, " ").trim();
    });
    return { items, raw: block };
  }
  /* Numbered paragraphs of the SCN, for the allegation grid. */
  function paragraphs(text) {
    const lines = text.replace(/\r/g, "").split("\n"); const out = []; let cur = null, page = 1;
    for (const l of lines) {
      const pm = l.match(/^--- page (\d+) ---$/); if (pm) { page = +pm[1]; continue; }
      const m = l.match(/^\s{0,12}(\d{1,2}(?:\.\d{1,2}){0,3})\s*[.)]?\s+(?=[A-Z("'`])(.*)$/);
      if (m && !/^\d{1,2}\s+(?:of|to|lakh|crore|days|months)/i.test(m[2]) && !/^\s*20\d\d/.test(m[1])) { cur = { para: m[1], text: m[2].trim(), page }; out.push(cur); }
      else if (cur && l.trim()) cur.text += " " + l.trim();
    }
    out.forEach(p => {
      p.text = p.text.replace(/\s+/g, " ").trim();
      const t = p.text.toLowerCase();
      p.statute = /^(section|rule)\s+\d|relevant statutory provisions|^\(?\d\)\s/i.test(p.text) || (t.match(/\bshall\b/g) || []).length > 3;
      const operative = /show\s*cause[\s\S]{0,300}as\s+to\s+why|hereby\s+required\s+to\s+show\s+cause/i.test(p.text);
      p.operative = operative;
      p.keep = !p.statute && !operative && /(availed|ineligible|short\s*paid|excess|recoverable|fake|non-?existent|appears|suppress|mismatch|not\s+paid|wrongly|evade|liable|contravene|failed)/i.test(p.text);
    });
    return out;
  }
  function ruds(text) {
    const out = []; let m; const seen = new Set();
    const r = /\(\s*RUD\s*[-–]?\s*(\d{1,2})\s*\)/gi;
    while ((m = r.exec(text))) {
      const n = +m[1]; if (seen.has(n)) continue; seen.add(n);
      let w = text.slice(Math.max(0, m.index - 320), m.index).replace(/--- page \d+ ---/g, " ").replace(/\s+/g, " ").trim();
      const k = [...w.matchAll(/\b(?:an?|the)?\s*(letter|statement|copy|report|panchnama|summons|e-?mail|communication|order|notice|invoice|ledger|return)\b/gi)];
      if (k.length) w = w.slice(k[0].index); else { const s2 = w.lastIndexOf(". "); if (s2 > 0) w = w.slice(s2 + 2); }
      out.push({ no: n, desc: w.replace(/^[,;\s]+|[,;\s]+$/g, "").slice(0, 220) });
    }
    const r2 = /RUD[\s\-–]*(?:No\.?\s*)?(\d{1,2})\s*[:\-–.)]\s*([^\n]{8,200})/gi;
    while ((m = r2.exec(text))) { const n = +m[1]; if (seen.has(n)) continue; seen.add(n); out.push({ no: n, desc: m[2].trim() }); }
    return out.sort((a, b) => a.no - b.no);
  }
  function extract(text) {
    const up = text.toUpperCase();
    // GSTINs
    const g = {}; let m; const rg = /\b[0-9OILSZB]{2}[A-Z0-9]{5}[0-9OILSZBQDTG]{4}[A-Z0-9]{2}[Z2][A-Z0-9]\b/g;
    while ((m = rg.exec(up))) { const f = fixGstin(m[0]); if (!f) continue; const k = f.gstin; g[k] = g[k] || { gstin: k, count: 0, fixed: false, invalid: !!f.invalid, raw: m[0] }; g[k].count++; if (f.fixed) g[k].fixed = true; }
    const gstins = Object.values(g).sort((a, b) => (a.invalid - b.invalid) || b.count - a.count);
    // SCN number, DIN, file number
    const scn = (text.match(/(?:SCN|Show\s*Cause\s*(?:cum\s*Demand\s*)?Notice)\s*No\.?\s*[:\-–]?\s*([0-9A-Z][0-9A-Za-z\/\-.]{4,70})/i) || [])[1] || "";
    let din = ""; const dm = up.match(/DIN\s*(?:NO\.?)?\s*[:\-–]?\s*([0-9A-Z\s]{20,32})/); if (dm) { const c = dm[1].replace(/\s/g, "").slice(0, 20); if (/^20\d{2}(0[1-9]|1[0-2])[0-9A-Z]{14}$/.test(c)) din = c; }
    const fileNo = (text.match(/F\.\s*No\.?\s*[:\-–]?\s*([A-Z0-9][A-Za-z0-9\/\-.]{4,70})/) || [])[1] || "";
    const head = text.slice(0, 3500);
    const ds = dates(head);
    const near = ds.find(d => /dated|date|dt\.?/i.test(head.slice(Math.max(0, d.at - 30), d.at))) || null;
    const di = demandItems(text);
    return {
      scnNo: scn.replace(/[).,]+$/, ""), din, fileNo: fileNo.replace(/[).,]+$/, ""),
      scnDate: near ? near.iso : "", dateCandidates: ds.map(d => d.iso).filter((v, i, a) => a.indexOf(v) === i).slice(0, 6),
      section: section(text), fys: fys(text), gstins, noticees: noticees(text),
      demand: di.items, paragraphs: paragraphs(text), ruds: ruds(text),
      authority: ((text.match(/show\s*cause\s*to\s*(?:the\s*)?([^,\n]{8,120}?(?:Commissioner|Superintendent|Officer)[^,\n]{0,80})/i) || [])[1] || "").replace(/\s+/g, " ").trim()
    };
  }
  return { readPdf, extract, fixGstin, gstinValid };
})();
if (typeof module !== "undefined") module.exports = Reader;
