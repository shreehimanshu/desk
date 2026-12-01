/* Adjudication Desk – drafting: letters, draft order, checklist, reading PDFs into a case. */
"use strict";
function officerOf(c){ const o=S().officers.find(x=>x.name===c.officer)||S().officers.find(x=>x.name===me())||{}; return {name:o.name||c.officer||"[Name]",designation:o.designation||c.adjDesignation||"[Designation]"}; }
function varsFor(c,n,h){
  const off=officerOf(c); n=n||c.noticees[0]||{};
  const prev=h?c.hearings.filter(x=>x.id!==h.id&&(x.noticeeId===h.noticeeId||x.noticeeId==="ALL"||h.noticeeId==="ALL")&&x.date&&x.date<(h.date||"9999")).sort((a,b)=>b.date.localeCompare(a.date))[0]:null;
  const subs=c.submissions.filter(s=>s.noticeeId===n.id||s.noticeeId==="ALL");
  const T=demandTotals(c,d=>d.noticeeId===n.id);
  return {office_name:S().officeName,office_address:S().officeAddress,file_no:c.fileNo,scn_no:c.scnNo,scn_date:fmtD(c.scnDate),scn_din:c.din,section:c.section,fys:c.fys,
    noticee_name:n.name,noticee_address:n.address,noticee_gstin:n.gstin,officer_name:off.name,officer_designation:off.designation,today:fmtD(todayIso()),
    letter_date:fmtD((h&&h.letterDate)||todayIso()),ph_date:h?fmtD(h.date):"",ph_time:h?h.time:"",ph_mode:h?h.mode:"",ph_venue:h?(h.venue||(h.mode==="Virtual"?"through video conference":"this office")):"",
    ph_mode_text:h&&h.mode==="Virtual"?"The hearing will be held by video conference; the link will be sent to your registered email address.":"",
    prev_ph_date:prev?fmtD(prev.date):"",adjournments:String(adjournments(c,n.id)),attendees:h?h.attendees:"",ph_notes:h?h.notes:"",
    reply_dates:subs.map(s=>fmtD(s.date)).join(", "),order_no:n.orderNo,order_date:fmtD(n.orderDate),order_din:n.orderDin,
    total_tax:inrPlain(T.tax),total_tax_words:inWords(T.tax)+" only",adjudicating_authority:c.adjudicatingAuthority};
}
function docOpts(){ return {font:S().font,size:S().fontSize}; }
function saveDocx(name,blocks){ downloadBlob(safeName(name)+".docx",DocX.build(blocks,docOpts())); toast("Word file created: "+safeName(name)+".docx"); }
function docLetter(cid,kind,hid,nid){
  const c=getCase(cid); const h=hid?c.hearings.find(x=>x.id===hid):null;
  let targets=nid?c.noticees.filter(n=>n.id===nid):h&&h.noticeeId!=="ALL"?c.noticees.filter(n=>n.id===h.noticeeId):c.noticees;
  if(!targets.length){ alert("Add a noticee first."); return; }
  const blocks=[]; targets.forEach((n,i)=>{ if(i) blocks.push({pagebreak:true}); blocks.push(...DocX.fromTemplate(S().templates[kind],varsFor(c,n,h))); });
  const label={ph:"PH letter",adj:"Next PH date letter",phrec:"Record of PH",cover:"Covering letter",corr:"Corrigendum"}[kind];
  saveDocx(label+" - "+(c.scnNo||"SCN"),blocks);
}
function pickNoticeeThen(cid,kind){
  const c=getCase(cid); if(c.noticees.length<=1){ docLetter(cid,kind,null,c.noticees[0]&&c.noticees[0].id); return; }
  const bg=modal('<h2>For which noticee?</h2>'+c.noticees.map(n=>'<div style="margin:6px 0"><button class="btn sec" data-n="'+n.id+'">'+esc(n.name)+'</button></div>').join("")+'<div style="margin:6px 0"><button class="btn sec" data-n="">All noticees (one page each)</button></div><button class="btn sec" data-x>Cancel</button>');
  bg.querySelectorAll("[data-n]").forEach(b=>b.onclick=()=>{ bg.remove(); docLetter(cid,kind,null,b.dataset.n||null); });
}

/* ---------------- pre-approval checklist ---------------- */
function preApprovalChecklist(cid,gate){
  return new Promise(resolve=>{
    const c=getCase(cid); const L=limitation(c);
    const auto=[];
    const add=(ok,t)=>auto.push({ok,t});
    add(!!c.din,"DIN of the SCN is recorded");
    add(L.date && L.days>=0,"Order is within the limitation date ("+fmtD(L.date)+")");
    c.noticees.forEach(n=>{ add(c.hearings.some(h=>h.noticeeId===n.id||h.noticeeId==="ALL"),n.name+": personal hearing offered (s.75(4))"); add(adjournments(c,n.id)<=3,n.name+": adjournments within the limit of three (s.75(5))"); });
    add(c.allegations.length>0 && c.allegations.every(a=>String(a.finding||"").trim()),"Every allegation has a finding (Para-wise tab)");
    const replied=c.submissions.length>0; add(!replied||c.allegations.every(a=>String(a.replyText||"").trim()),"The noticee's reply is recorded against every allegation");
    add(c.demands.length>0 && c.demands.every(d=>(d.decision||"Pending")!=="Pending"),"A decision is recorded on every demand row");
    add(!checks(c).some(x=>/exceeds/.test(x.t)),"Nothing confirmed beyond the SCN (s.75(7))");
    const po=properOfficer(c); add(!po||!c.adjDesignation||po.designation===c.adjDesignation,"The adjudicating officer is within the monetary limits");
    const manual=["Relied-upon documents (RUDs) were supplied to every noticee","The order deals with limitation and with every submission made","Case law relied on in the order has been checked from an authentic source","The order specifies tax, interest and penalty separately for each noticee"];
    const failed=auto.filter(a=>!a.ok).length;
    const bg=modal('<h2>Pre-approval checklist</h2><p class="small muted">Checked from the case record. Tick the items below to confirm them.</p><ul class="checks">'+auto.map(a=>'<li class="'+(a.ok?"chk-ok":"chk-error")+'">'+(a.ok?"✓ ":"✗ ")+esc(a.t)+'</li>').join("")+'</ul><h3>Confirm</h3>'+manual.map((m,i)=>'<label class="small" style="display:block;margin:4px 0"><input type="checkbox" class="mchk"> '+esc(m)+'</label>').join("")+
      (failed?'<label class="f">'+failed+' item(s) above are not met. To proceed anyway, record the reason:</label><input type="text" id="ovr">':'')+
      '<div class="row" style="margin-top:14px">'+(gate?'<button class="btn" id="go-on">Send to approver</button>':'<button class="btn" id="go-on">Done</button>')+'<button class="btn sec" data-x id="cancel">Cancel</button></div>',true);
    bg.querySelector("#cancel").onclick=()=>{ bg.remove(); resolve(false); };
    bg.querySelector("#go-on").onclick=async()=>{
      if(!gate){ bg.remove(); resolve(true); return; }
      const allManual=$$(".mchk").every(x=>x.checked); const ovr=failed?($("#ovr").value||"").trim():"";
      if(!allManual){ alert("Tick each item under Confirm."); return; }
      if(failed&&!ovr){ alert("Record the reason for proceeding although some checks are not met."); return; }
      bg.remove(); if(ovr){ const cc=clone(getCase(cid)); await saveCase(cc,"Sent to approver although "+failed+" check(s) not met. Reason: "+ovr,true); }
      resolve(true);
    };
  });
}

/* ---------------- draft Order-in-Original ---------------- */
function groupRows(rows){ const m={}; rows.forEach(d=>{ const k=(d.section||"")+"|"+(d.penaltySection||""); (m[k]=m[k]||[]).push(d); }); return Object.values(m); }
function headBreak(rows,f){ return HEADS.map(h=>{ const v=sum(rows.filter(d=>d.head===h),f); return v?h+" "+inr(v):null; }).filter(Boolean).join(", "); }
function docOIO(cid){
  const c=getCase(cid), s=S(), off=officerOf(c), B=[];
  const orderDate=c.noticees.map(n=>n.orderDate).filter(Boolean).sort()[0]||"";
  const P=(t,o)=>B.push(Object.assign({p:t},o||{}));
  let pn=0; const para=t=>{ pn++; P(pn+". "+t); };
  P("DRAFT – FOR APPROVAL",{align:"center",bold:true,size:10});
  String(s.officeName).split("\n").forEach(l=>P(l,{align:"center",bold:true,after:0}));
  String(s.officeAddress).split("\n").forEach(l=>P(l,{align:"center",after:0}));
  P("",{after:80});
  B.push({table:[["File No.",c.fileNo||""],["Order-in-Original No.",c.noticees.map(n=>n.orderNo).filter(Boolean).join(", ")||"[OIO No.]"],["DIN",c.noticees.map(n=>n.orderDin).filter(Boolean).join(", ")||"[DIN]"],["Date of order",orderDate?fmtD(orderDate):"[Date]"],["Passed by",off.name+", "+off.designation],["Show Cause Notice No. and date",(c.scnNo||"")+" dated "+fmtD(c.scnDate)+(c.din?" (DIN "+c.din+")":"")],["Noticee(s)",c.noticees.map(n=>n.name+(n.gstin?" (GSTIN "+n.gstin+")":"")).join("; ")],["Period",c.fys||""]],widths:[34,66],size:11});
  P("ORDER-IN-ORIGINAL",{align:"center",bold:true,size:13,before:120});
  String(s.oio.preamble||"").split("\n").filter(Boolean).forEach(l=>P(l,{size:10,align:"both",after:60}));
  P("**Brief facts of the case**",{before:160,keepNext:true});
  const facts=String(c.scnSummary||"").trim();
  if(facts) facts.split(/\n\s*\n/).forEach(t=>para(t.replace(/\n/g," ")));
  else para((c.noticees[0]?c.noticees[0].name:"The noticee")+" is registered under GST"+(c.noticees[0]&&c.noticees[0].gstin?" with GSTIN "+c.noticees[0].gstin:"")+". [Brief facts: enter them in SCN details → Brief facts.]");
  c.allegations.forEach(a=>{ if(a.text) para((a.scnPara?"As alleged at para "+a.scnPara+" of the SCN, ":"")+a.text.replace(/\s+/g," ")); });
  para("Accordingly, Show Cause Notice No. "+(c.scnNo||"")+" dated "+fmtD(c.scnDate)+" was issued under Section "+c.section+" of the CGST Act, 2017 read with the corresponding provisions of the SGST Act, 2017 and the IGST Act, 2017, calling upon the noticee(s) to show cause as to why:");
  c.noticees.forEach(n=>{ const rows=c.demands.filter(d=>d.noticeeId===n.id); if(!rows.length) return;
    if(c.noticees.length>1) P(n.name+":",{bold:true,indent:567,after:60});
    groupRows(rows).forEach(g=>{ const paras=[...new Set(g.map(d=>d.scnPara).filter(Boolean))].join(", ");
      P("("+String.fromCharCode(96+Math.min(26,B.filter(b=>b.__d===n.id).length+1))+") tax of "+inr(sum(g,d=>d.tax))+" ("+headBreak(g,d=>d.tax)+")"+(paras?" proposed at para "+paras:"")+" should not be demanded and recovered under Section "+(g[0].section||c.section)+", with interest under Section 50"+(sum(g,d=>d.penalty)?", and penalty of "+inr(sum(g,d=>d.penalty))+" should not be imposed"+(g[0].penaltySection?" under Section "+g[0].penaltySection:""):"")+";",{indent:567,after:60,__d:n.id});
      B[B.length-1].__d=n.id; });
  });
  P("**Personal hearing**",{before:160,keepNext:true});
  const hs=c.hearings.slice().sort((a,b)=>(a.date||"").localeCompare(b.date||""));
  if(hs.length) hs.forEach(h=>para("A personal hearing was fixed on "+fmtD(h.date)+" for "+noticeeName(c,h.noticeeId).replace("All noticees","all the noticees")+". "+({Attended:(h.attendees?h.attendees+" appeared":"The noticee appeared")+(h.notes?" and stated that "+h.notes.replace(/\s+/g," "):" and reiterated the written submissions")+".","Adjourned at noticee's request":"The hearing was adjourned at the request of the noticee.","Adjourned by department":"The hearing was adjourned.","Not attended":"No one appeared on behalf of the noticee.","Fixed":"[Record the outcome of this hearing.]"}[h.status]||"")));
  else para("[No personal hearing is recorded. Section 75(4) requires an opportunity of hearing where requested or where an adverse decision is contemplated.]");
  P("**Written submissions**",{before:160,keepNext:true});
  const subs=c.submissions.slice().sort((a,b)=>(a.date||"").localeCompare(b.date||""));
  if(subs.length) subs.forEach(x=>para(noticeeName(c,x.noticeeId).replace("All noticees","The noticees")+" filed "+(x.type||"a reply").replace("DRC-06 reply","a reply in Form GST DRC-06")+" dated "+fmtD(x.date)+(x.summary?", contending, inter alia, that "+x.summary.replace(/\s+/g," "):"")+"."));
  else para("No written reply has been received from the noticee(s) despite the opportunity given.");
  P("**Discussion and findings**",{before:160,keepNext:true});
  para(s.oio.findingsIntro);
  const L=limitation(c); if(L.date) para("The order is being passed within the time limit under "+(c.section==="74A"?"Section 74A(7)":"Section "+c.section+"(10)")+" of the CGST Act, 2017, which expires on "+fmtD(L.date)+". [Confirm.]");
  c.allegations.forEach((a,i)=>{
    P((a.scnPara?"Issue at para "+a.scnPara+": ":"Issue "+(i+1)+": ")+(a.title||""),{bold:true,keepNext:true,before:80});
    if(a.replyText) para("The noticee has submitted that "+a.replyText.replace(/\s+/g," ")+(/\.$/.test(a.replyText.trim())?"":"."));
    if(a.evidence) para("In support, the noticee has produced "+a.evidence.replace(/\s+/g," ")+(/\.$/.test(a.evidence.trim())?"":"."));
    para(a.finding?a.finding.replace(/\n\s*\n/g,"\n").replace(/\s*\n\s*/g," "):"[Finding to be recorded.]");
  });
  P("**Order**",{before:160,keepNext:true});
  P("In view of the above discussion and findings, I pass the following order:");
  c.noticees.forEach(n=>{
    const rows=c.demands.filter(d=>d.noticeeId===n.id); if(!rows.length) return;
    P("In respect of "+n.name+(n.gstin?" (GSTIN "+n.gstin+")":"")+":",{bold:true,keepNext:true});
    let k=0; const it=t=>{ k++; P("("+["i","ii","iii","iv","v","vi","vii","viii","ix","x","xi","xii"][k-1]+") "+t,{indent:567,after:80}); };
    const conf=rows.filter(d=>/Confirmed/.test(d.decision||"")), dropped=rows.filter(d=>d.decision==="Dropped"), pend=rows.filter(d=>(d.decision||"Pending")==="Pending");
    groupRows(conf).forEach(g=>{ const t=sum(g,d=>d.confTax!=null?d.confTax:d.tax); it("I confirm the demand of tax of "+inr(t)+" ("+inWords(t)+" only) ("+headBreak(g,d=>d.confTax!=null?d.confTax:d.tax)+") under Section "+(g[0].section||c.section)+" of the CGST Act, 2017 read with the corresponding provisions of the SGST Act, 2017 and Section 20 of the IGST Act, 2017, and order its recovery;"); });
    if(conf.length){ const qi=sum(conf,d=>d.confInterest); it("I order recovery of interest at the applicable rate under Section 50 of the CGST Act, 2017 on the tax confirmed above"+(qi?", amounting to "+inr(qi):", till the date of payment")+";"); }
    const pen=conf.filter(d=>d.confPenalty); groupRows(pen).forEach(g=>{ const t=sum(g,d=>d.confPenalty); it("I impose a penalty of "+inr(t)+" ("+inWords(t)+" only) under Section "+(g[0].penaltySection||g[0].section||c.section)+" of the CGST Act, 2017 read with the corresponding provisions of the SGST Act, 2017;"); });
    if(dropped.length){ const t=sum(dropped,d=>d.tax); it("I drop the demand of tax of "+inr(t)+" ("+headBreak(dropped,d=>d.tax)+")"+([...new Set(dropped.map(d=>d.scnPara).filter(Boolean))].length?" proposed at para "+[...new Set(dropped.map(d=>d.scnPara).filter(Boolean))].join(", ")+" of the SCN":"")+", along with the interest and penalty proposed on it;"); }
    const paid=c.payments.filter(p=>p.noticeeId===n.id); if(paid.length) it("The amount of "+inr(sum(paid,p=>(p.tax||0)+(p.interest||0)+(p.penalty||0)))+" already paid ("+paid.map(p=>(p.form||"")+" "+(p.arn||"")+" dated "+fmtD(p.date)).join("; ")+") is appropriated against the above dues;");
    if(pend.length) it("[Decision to be recorded on "+pend.length+" demand row(s).]");
  });
  P("This order is issued without prejudice to any other action that may be taken against the noticee(s) or any other person under the provisions of the CGST Act, 2017, the rules made thereunder or any other law for the time being in force.");
  P("("+off.name+")",{align:"right",before:400,after:0}); P(off.designation,{align:"right"});
  P("To,",{align:"left",after:0}); c.noticees.forEach(n=>P(n.name+(n.address?", "+n.address:""),{align:"left",after:0,indent:567}));
  P("Copy to:",{align:"left",before:200,after:0}); String(s.oio.copyTo||"").split("\n").filter(Boolean).forEach((l,i)=>P((i+1)+". "+l,{align:"left",after:0,indent:567}));
  // Annexure: demand table
  B.push({pagebreak:true}); P("ANNEXURE – DEMAND PROPOSED AND DECIDED",{align:"center",bold:true});
  const rows=[["Noticee","SCN para","FY","Head","Tax proposed","Tax confirmed","Penalty imposed","Decision"]];
  c.demands.forEach(d=>rows.push([noticeeName(c,d.noticeeId),d.scnPara||"",d.fy||"",d.head,inrPlain(d.tax),d.confTax!=null?inrPlain(d.confTax):"",d.confPenalty!=null?inrPlain(d.confPenalty):"",d.decision||"Pending"]));
  const A=demandTotals(c); rows.push([{text:"Total",bold:true},"","","",{text:inrPlain(A.tax),bold:true},{text:inrPlain(A.confTax),bold:true},{text:inrPlain(A.confPenalty),bold:true},""]);
  B.push({table:rows,widths:[20,8,9,8,14,14,14,13],header:true,size:9});
  const iw=c.demands.map(d=>({d,ci:computeInterest(d,orderDate||todayIso())})).filter(x=>x.ci&&x.ci.amount);
  if(iw.length){ P("Interest working under Section 50 (for information)",{bold:true,before:120}); const r2=[["Noticee","Head","FY","Tax","From","To","Days","Rate %","Interest"]]; iw.forEach(({d,ci})=>r2.push([noticeeName(c,d.noticeeId),d.head,d.fy||"",inrPlain(ci.base),fmtD(ci.from),fmtD(ci.to),String(ci.days),String(ci.rate),inrPlain(ci.amount)])); r2.push([{text:"Total",bold:true},"","","","","","","",{text:inrPlain(sum(iw,x=>x.ci.amount)),bold:true}]); B.push({table:r2,widths:[20,8,9,13,11,11,7,7,14],header:true,size:9}); }
  B.forEach(b=>delete b.__d);
  saveDocx("Draft OIO - "+(c.scnNo||"SCN"),B);
  const cc=clone(c); saveCase(cc,"Generated draft Order-in-Original",true);
}
function docCaseSummary(cid){
  const c=getCase(cid), L=limitation(c), B=[], P=(t,o)=>B.push(Object.assign({p:t},o||{}));
  P("CASE SUMMARY – "+(c.scnNo||""),{align:"center",bold:true});
  B.push({table:[["SCN no. / date",(c.scnNo||"")+" / "+fmtD(c.scnDate)],["DIN",c.din||""],["Section / period","s."+c.section+" / "+(c.fys||"")],["Officer",c.officer||""],["Limitation",fmtD(L.date)+(L.days!=null?" ("+L.days+" days left)":"")],["Stage",STAGES[caseStage(c)]],["Issues",c.issues||""]],widths:[30,70],size:10});
  P("Noticees",{bold:true}); B.push({table:[["Name","GSTIN","Role","Stage"]].concat(c.noticees.map(n=>[n.name,n.gstin||"",n.role||"",STAGES[n.stage]])),widths:[40,22,20,18],header:true,size:9});
  P("Demand",{bold:true}); B.push({table:[["Head","Tax proposed","Penalty proposed","Tax confirmed"]].concat(HEADS.map(h=>({h,T:demandTotals(c,d=>d.head===h)})).filter(x=>x.T.tax).map(x=>[x.h,inrPlain(x.T.tax),inrPlain(x.T.penalty),inrPlain(x.T.confTax)])),widths:[25,25,25,25],header:true,size:9});
  if(c.hearings.length){ P("Hearings",{bold:true}); B.push({table:[["Date","For","Outcome","Notes"]].concat(c.hearings.map(h=>[fmtD(h.date),noticeeName(c,h.noticeeId),h.status,h.notes||""])),widths:[14,26,22,38],header:true,size:9}); }
  if(c.submissions.length){ P("Replies",{bold:true}); B.push({table:[["Date","From","Type","Main points"]].concat(c.submissions.map(x=>[fmtD(x.date),noticeeName(c,x.noticeeId),x.type,x.summary||""])),widths:[14,22,18,46],header:true,size:9}); }
  P("Checks",{bold:true}); checks(c).forEach(x=>P("• "+x.t,{after:40,size:10}));
  saveDocx("Case summary - "+(c.scnNo||"SCN"),B);
}
async function findingToLibrary(cid,aid){
  const c=getCase(cid), a=c.allegations.find(x=>x.id===aid);
  const item={id:uid(),rev:0,type:"Finding",title:(a.title||"Finding")+" ("+(c.scnNo||"")+")",citation:"Finding in SCN "+(c.scnNo||""),date:todayIso(),issuer:S().sectionName,tags:c.issues||"",summary:a.finding,link:"",verified:true,usedIn:[cid]};
  if(await saveItem("library",item,"",true)) toast("Saved to the library. Reuse it in similar cases.");
}

/* ---------------- reading PDFs ---------------- */
function pickFile(accept){ return new Promise(res=>{ const i=document.createElement("input"); i.type="file"; i.accept=accept||""; i.onchange=()=>res(i.files[0]||null); i.click(); }); }
async function runReader(data,title){
  const bg=modal('<h2>'+esc(title)+'</h2><p id="rd-status">Opening…</p><div class="progress"><div id="rd-bar"></div></div><p class="small muted">Scanned pages are recognised on this device; nothing is sent anywhere. This can take a few seconds a page.</p>');
  try{ const r=await Reader.readPdf(data,s=>{ const el=bg.querySelector("#rd-status"); if(el) el.textContent=s; const m=s.match(/(\d+) of (\d+)/); if(m){ const b=bg.querySelector("#rd-bar"); if(b) b.style.width=(m[1]/m[2]*100)+"%"; } }); bg.remove(); return r; }
  catch(e){ bg.remove(); alert("Could not read this PDF: "+e.message); return null; }
}
async function newCaseFromPdf(){
  const f=await pickFile("application/pdf,.pdf"); if(!f) return;
  const r=await runReader(await f.arrayBuffer(),"Reading "+f.name); if(!r) return;
  reviewExtraction(r,null,f);
}
async function readPdfIntoCase(cid){ const f=await pickFile("application/pdf,.pdf"); if(!f) return; const r=await runReader(await f.arrayBuffer(),"Reading "+f.name); if(r) reviewExtraction(r,cid,null); }
async function readAttachment(cid,aid){
  const c=getCase(cid), a=c.attachments.find(x=>x.id===aid);
  const resp=await fetch(ServerStore.fileUrl(cid,a)); if(!resp.ok){ alert("Could not open the file."); return; }
  const r=await runReader(await resp.arrayBuffer(),"Reading "+a.name); if(r) reviewExtraction(r,cid,null);
}
function reviewExtraction(r,cid,file){
  const x=Reader.extract(r.text); const c=cid?getCase(cid):null;
  const ocrPages=r.pages.filter(p=>p.ocr).length;
  const chk=(name,val,on,label)=>'<label class="xrow"><input type="checkbox" name="'+name+'" value="'+esc(val)+'"'+(on?" checked":"")+'> '+label+'</label>';
  const fld=(k,label,v)=>'<div><label class="f">'+label+'</label><input type="text" name="'+k+'" value="'+esc(v||"")+'"></div>';
  const demandRows=[]; x.demand.filter(d=>d.kind==="tax").forEach(d=>Object.entries(d.heads).forEach(([h,v],j)=>demandRows.push({para:d.label,head:h,v,issue:d.issue||d.short,section:d.section,note:j===0?d.note:""})));
  const hasPenalty=x.demand.some(d=>d.kind==="penalty");
  const bg=modal('<h2>Check what was read'+(file?' from '+esc(file.name):'')+'</h2><p class="small muted">'+r.pages.length+' page(s) read'+(ocrPages?', '+ocrPages+' of them scanned (OCR)':'')+'. Everything below is a suggestion. Correct it, untick what is wrong, then save.</p>'+
    '<form id="xform">'+(c?'':'<h3>SCN</h3><div class="grid2">'+fld("scnNo","SCN number",x.scnNo)+fld("din","DIN",x.din)+'<div><label class="f">SCN date</label><input type="date" name="scnDate" value="'+esc(x.scnDate)+'">'+(x.dateCandidates.length?'<div class="small muted">Dates found: '+x.dateCandidates.map(fmtD).join(", ")+'</div>':'<div class="small chk-warn">No date found. Enter it.</div>')+'</div>'+fld("fileNo","File number",x.fileNo)+'<div><label class="f">Section</label><select name="section">'+SECTIONS.map(s=>'<option'+(s===(x.section||"74")?" selected":"")+'>'+s+'</option>').join("")+'</select></div>'+fld("fys","Financial years",x.fys.join(", "))+fld("adjudicatingAuthority","Adjudicating authority",x.authority)+'</div>')+
    '<h3>Noticees</h3>'+(x.noticees.length?x.noticees.map((n,i)=>chk("nt",i,i===0&&!c,esc(n.name)+(n.role?' <span class="muted">('+esc(n.role)+')</span>':''))).join(""):'<p class="small muted">No names found.</p>')+
    (x.gstins.length?'<div class="small" style="margin-top:6px">GSTINs found: '+x.gstins.map(g=>'<b>'+esc(g.gstin)+'</b>'+(g.fixed?' <span class="chk-warn">(corrected from '+esc(g.raw)+')</span>':'')+(g.invalid?' <span class="chk-error">(check digit fails)</span>':'')+' ×'+g.count).join("; ")+'<br>The first GSTIN is given to the first ticked noticee. Check it.</div>':'')+
    '<h3>Demand from the show-cause paragraph</h3>'+(demandRows.length?'<table class="small"><thead><tr><th></th><th>Item</th><th>Head</th><th class="num">Tax ₹</th><th>Section</th><th>Note</th></tr></thead><tbody>'+demandRows.map((d,i)=>'<tr><td><input type="checkbox" name="dm" value="'+i+'" checked></td><td>('+esc(d.para)+') '+esc(d.issue).slice(0,60)+'</td><td>'+d.head+'</td><td class="num"><input type="text" name="dmv'+i+'" value="'+d.v+'" style="width:110px;text-align:right"></td><td>'+esc(d.section)+'</td><td class="chk-warn">'+esc(d.note||"")+'</td></tr>').join("")+'</tbody></table>'+(hasPenalty?'<label class="small"><input type="checkbox" name="penEq" checked> Penalty is proposed: fill penalty equal to tax (s.74 / 122(2)(b)). Untick for s.73 / 74A.</label>':''):'<p class="small muted">The demand paragraph was not found. Enter the demand on the Demand tab.</p>')+
    '<h3>Paragraphs for the para-wise grid</h3><div class="xlist">'+x.paragraphs.map((p,i)=>chk("pg",i,p.keep,'<b>'+esc(p.para)+'</b> <span class="small">'+esc(p.text.slice(0,180))+(p.text.length>180?"…":"")+'</span>'+(p.statute?' <span class="muted small">(statute)</span>':''))).join("")+'</div>'+
    '<h3>RUDs</h3>'+(x.ruds.length?x.ruds.map((d,i)=>chk("rd",i,true,"RUD-"+d.no+": "+esc(d.desc))).join(""):'<p class="small muted">No RUD list found.</p>')+
    '<div class="row" style="margin-top:14px"><button class="btn" type="submit">'+(c?"Add to this case":"Create the case")+'</button><button class="btn sec" type="button" data-x>Cancel</button><span class="grow"></span><button class="btn sec sm" type="button" id="x-text">See full text</button></div></form>',true);
  bg.querySelector("#x-text").onclick=()=>{ const w=modal('<h2>Text read from the PDF</h2><textarea style="width:100%;height:60vh;font:12px monospace">'+esc(r.text)+'</textarea><div style="margin-top:8px"><button class="btn sec" data-x>Close</button></div>',true); };
  bg.querySelector("#xform").onsubmit=async ev=>{
    ev.preventDefault(); const f=ev.target; const val=n=>(f.elements[n]?f.elements[n].value.trim():"");
    const picked=n=>Array.from(f.querySelectorAll('input[name="'+n+'"]:checked')).map(i=>+i.value);
    const cc=c?clone(c):normCase({id:uid(),scnNo:val("scnNo"),din:val("din").toUpperCase(),scnDate:val("scnDate"),fileNo:val("fileNo"),section:val("section"),fys:val("fys"),adjudicatingAuthority:val("adjudicatingAuthority"),receivedDate:todayIso(),officer:S().officers.some(o=>o.name===me())?me():""});
    const nts=picked("nt").map(i=>x.noticees[i]);
    nts.forEach((n,i)=>{ if(!cc.noticees.some(e=>e.name.toLowerCase()===n.name.toLowerCase())) cc.noticees.push({id:uid(),name:n.name,gstin:(i===0&&!cc.noticees.length&&x.gstins[0]&&!x.gstins[0].invalid)?x.gstins[0].gstin:"",role:cc.noticees.length?(n.person?"Partner / Director (s.122(1A))":"Co-noticee"):"Main taxpayer",stage:0}); });
    const target=cc.noticees[0];
    if(target){ const pen=f.elements.penEq&&f.elements.penEq.checked; picked("dm").forEach(i=>{ const d=demandRows[i]; const v=num(f.elements["dmv"+i].value)||0; cc.demands.push({id:uid(),noticeeId:target.id,scnPara:d.para,issue:d.issue,fy:"",head:d.head,section:d.section?d.section+(/\(/.test(d.section)?"":"(1)"):"",penaltySection:pen?(cc.section==="74"?"74(1) r/w 122(2)(b)":""):"",tax:v,interest:null,penalty:pen?v:null,decision:"Pending",confTax:null,confInterest:null,confPenalty:null}); }); }
    picked("pg").forEach(i=>{ const p=x.paragraphs[i]; cc.allegations.push({id:uid(),scnPara:p.para,page:p.page,title:(t=>t.length>90?t.slice(0,t.lastIndexOf(" ",88))+"…":t)(p.text.replace(/^(?:Whereas|And whereas|Further,?|Thus,?|Consequently,?|In view of the (?:same|above),?)\s*/i,"").split(/[.;:]\s/)[0]),text:p.text,noticeeIds:[],replyText:"",evidence:"",finding:"",decision:"Pending",libraryRefs:[]}); });
    const rl=picked("rd").map(i=>"RUD-"+x.ruds[i].no+": "+x.ruds[i].desc); if(rl.length) cc.rud=(cc.rud?cc.rud+"\n":"")+rl.join("\n");
    if(!cc.issues && demandRows.length) cc.issues=[...new Set(demandRows.map(d=>d.issue).filter(Boolean))].slice(0,3).map(s=>s.slice(0,40)).join("; ");
    bg.remove();
    let ok=await saveCase(cc,c?"Added details read from a PDF":"Created from SCN PDF");
    if(ok && file && state.store===ServerStore){ try{ const up=await ServerStore.upload(cc.id,file); const c2=clone(getCase(cc.id)); c2.attachments.push({id:up.id,name:file.name,type:file.type||"application/pdf",size:up.size,kind:"SCN",noticeeId:"",date:cc.scnDate||"",addedBy:me(),addedAt:new Date().toISOString()}); await saveCase(c2,"Attached the SCN PDF",true); }catch(e){ console.warn(e); } }
    if(ok){ go("#/case/"+cc.id+"/overview"); toast("Saved. Check the Demand and Para-wise tabs.",4000); }
  };
}
