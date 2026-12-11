/* Adjudication Desk – screens: navigation, dashboard, case list, case file. */
"use strict";
const NAV=[["dash","Dashboard"],["cases","Cases"],["ph","PH Desk"],["calendar","Calendar"],["reports","Reports"],["library","Library"],["data","Data & phone"],["settings","Settings"],["help","Help"]];
const NAV_M=[["dash","Home"],["cases","Cases"],["ph","PH"],["calendar","Calendar"],["more","More"]];
function renderNav(){
  const v=state.route.view==="case"?"cases":state.route.view;
  $("#nav-side").innerHTML=NAV.map(([k,l])=>'<a href="#/'+k+'" class="'+(v===k?"on":"")+'">'+l+'</a>').join("");
  $("#nav-bottom").innerHTML=NAV_M.map(([k,l])=>'<a href="#/'+k+'" class="'+(v===k||(k==="more"&&["reports","library","data","settings","help","more"].includes(v))?"on":"")+'">'+l+'</a>').join("");
  let m;
  if(state.store===ServerStore) m="Live on Wi-Fi · "+esc(me()||"no name set");
  else { const M=FileStore.meta; m="Phone mode · "+(M.dirty?"<b>not saved to pen drive</b>":"saved"); }
  $("#mode-line").innerHTML=m+'<br><span style="opacity:.7">v'+APP_VERSION+'</span>';
}
function visibleCases(){ return state.db.cases.filter(c=>!state.officerFilter||c.officer===state.officerFilter); }
function officerFilterHtml(){ const o=S().officers; if(!o.length) return ""; return '<select id="officer-filter" style="width:auto"><option value="">Whole section</option>'+o.map(x=>'<option'+(x.name===state.officerFilter?" selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select>'; }
const H1=(t,right)=>'<div class="row" style="margin-bottom:10px"><h1 class="grow">'+t+'</h1>'+(right||"")+'</div>';

/* ---------------- dashboard ---------------- */
function viewDash(){
  const cs=visibleCases(), pend=cs.filter(c=>!isDisposed(c)&&!inCallBook(c)), t=todayIso(), s=S();
  const R=k=>pend.filter(c=>rag(c)===k).length;
  const next7=[]; cs.forEach(c=>c.hearings.forEach(h=>{ if(h.date&&h.date>=t&&h.date<=addDays(t,7)&&h.status==="Fixed") next7.push({c,h}); }));
  const withApprover=pend.filter(c=>c.approvals.some(a=>a.status==="Pending")).length;
  const approvedNotUp=pend.filter(c=>c.approvals.some(a=>a.status==="Approved")).length;
  const month=t.slice(0,7); const dispM=cs.filter(c=>isDisposed(c)&&(disposedOn(c)||"").startsWith(month)).length;
  const prop=sum(pend,c=>demandTotals(c).tax), conf=sum(cs.filter(isDisposed),c=>demandTotals(c).confTax);
  const errs=pend.filter(c=>checks(c).some(x=>x.l==="error")).length;
  const cb=cs.filter(c=>inCallBook(c)&&!isDisposed(c));
  const cbDue=cb.filter(c=>c.callBookReview&&c.callBookReview<=addDays(t,15)).length;
  const urgent=pend.map(c=>({c,L:limitation(c)})).sort((a,b)=>(a.L.days==null?1e9:a.L.days)-(b.L.days==null?1e9:b.L.days)).slice(0,10);
  const stageCounts=STAGES.slice(0,ORDER_STAGE).map((n,i)=>pend.filter(c=>caseStage(c)===i).length); const maxSC=Math.max(1,...stageCounts);
  const P=phSummary(cs);
  const tile=(n,l,cls,href)=>'<div class="tile '+cls+'" onclick="go(\''+href+'\')"><div class="n">'+n+'</div><div class="l">'+l+'</div></div>';
  const targets=(state.officerFilter?s.officers.filter(o=>o.name===state.officerFilter):s.officers).filter(o=>num(o.target));
  return H1(esc(s.sectionName),officerFilterHtml()+'<button class="btn sec" onclick="newCaseFromPdf()">Read SCN PDF</button><button class="btn" onclick="newCase()">+ New SCN</button>')+
  (s.rulesVerified?'':'<div class="banner warn">Limitation rules, annual-return due dates and officer limits in Settings are defaults. Verify them, then tick "verified" in Settings.</div>')+
  '<div class="tiles">'+tile(pend.length,"SCNs pending","blue","#/cases")+tile(R("lapsed")+R("red"),"Under "+s.redDays+" days or time-barred","red","#/cases?rag=red")+tile(R("amber"),s.redDays+"–"+s.amberDays+" days left","amber","#/cases?rag=amber")+tile(R("green"),"More than "+s.amberDays+" days","green","#/cases?rag=green")+
  tile(next7.length,"Hearings in next 7 days","blue","#/calendar")+tile(withApprover,"With approving officer","blue","#/cases?stage=6")+tile(approvedNotUp,"Approved, not yet issued","amber","#/cases")+tile(dispM,"Disposed this month","green","#/cases?rag=done")+
  tile(errs,"Cases with errors to fix","red","#/cases?rag=errors")+tile(P.today.length,"Hearings today","blue","#/ph")+tile(P.outcome.length,"PH outcome not recorded",P.outcome.length?"amber":"green","#/ph?f=outcome")+tile(P.notFixed.length,"Noticees not yet given PH",P.notFixed.length?"red":"green","#/ph?f=notfixed")+tile(P.promised.length,"Promised submissions overdue",P.promised.length?"amber":"green","#/ph?f=promised")+
  tile(cb.length+(cbDue?' <span class="small" style="color:var(--amber)">'+cbDue+' review due</span>':''),"In call book / stayed","grey","#/cases?rag=callbook")+'</div>'+
  (targets.length?'<div class="card"><h2>Disposal against monthly target</h2>'+targets.map(o=>{ const d=cs.filter(c=>c.officer===o.name&&isDisposed(c)&&(disposedOn(c)||"").startsWith(month)).length; const pct=Math.min(100,Math.round(d/num(o.target)*100)); return '<div class="pipe"><div class="r"><span>'+esc(o.name)+'</span><div><div class="bar" style="width:'+pct+'%;background:'+(pct>=100?"var(--green)":"var(--brand2)")+'"></div></div><b>'+d+'/'+o.target+'</b></div></div>'; }).join("")+'</div>':'')+
  '<div class="row" style="align-items:stretch"><div class="card grow" style="min-width:300px"><h2>Next to go time-barred</h2>'+
  (urgent.length?'<table class="resp"><thead><tr><th>SCN</th><th>Noticee</th><th class="num">Tax proposed</th><th>Stage</th><th>Limitation</th></tr></thead><tbody>'+urgent.map(({c,L})=>'<tr class="click" onclick="go(\'#/case/'+c.id+'\')"><td data-l="SCN">'+esc(c.scnNo||"(no number)")+'</td><td data-l="Noticee">'+esc((c.noticees[0]||{}).name||"–")+(c.noticees.length>1?' <span class="muted">+'+(c.noticees.length-1)+'</span>':'')+'</td><td data-l="Tax" class="num">'+inr(demandTotals(c).tax)+'</td><td data-l="Stage">'+esc(STAGES[caseStage(c)])+'</td><td data-l="Limitation">'+fmtD(L.date)+' '+ragBadge(c)+'</td></tr>').join("")+'</tbody></table>':'<p class="muted">No pending SCNs.</p>')+'</div>'+
  '<div class="card" style="min-width:280px;flex:0 1 380px"><h2>Pending SCNs by stage</h2><div class="pipe">'+stageCounts.map((n,i)=>'<div class="r click" onclick="go(\'#/cases?stage='+i+'\')"><span>'+STAGES[i]+'</span><div><div class="bar" style="width:'+(n/maxSC*100)+'%"></div></div><b>'+n+'</b></div>').join("")+'</div>'+
  '<h3>Amounts</h3><div class="kv"><div>Tax proposed (pending)</div><div><b>'+inr(prop)+'</b></div><div>Tax confirmed (disposed)</div><div><b>'+inr(conf)+'</b></div></div>'+
  '<h3>Hearings in next 7 days</h3>'+(next7.length?next7.sort((a,b)=>a.h.date.localeCompare(b.h.date)).map(({c,h})=>'<div class="small"><a href="#/case/'+c.id+'/ph">'+fmtD(h.date)+(h.time?" "+esc(h.time):"")+' · '+esc(c.scnNo)+' · '+esc(noticeeName(c,h.noticeeId))+'</a></div>').join(""):'<p class="muted small">None.</p>')+'</div></div>';
}

/* ---------------- case list ---------------- */
function viewCases(){
  const q=(state.search||"").toLowerCase().trim();
  let cs=visibleCases().filter(c=>{
    if(q){ const hay=[c.scnNo,c.din,c.fileNo,c.issues,c.fys,c.notes,c.officer].concat(c.noticees.map(n=>n.name+" "+n.gstin+" "+(n.orderNo||""))).join(" ").toLowerCase(); if(!hay.includes(q)) return false; }
    const r=rag(c), f=state.filterRag;
    if(f==="red"){ if(!(r==="red"||r==="lapsed")) return false; }
    else if(f==="errors"){ if(isDisposed(c)||!checks(c).some(x=>x.l==="error")) return false; }
    else if(f==="all"){ }
    else if(f){ if(r!==f) return false; }
    else if(r==="done"||r==="callbook") return false;
    if(state.filterStage!==""&&String(caseStage(c))!==state.filterStage) return false;
    return true; });
  cs.sort((a,b)=>{ const A=limitation(a).days, B=limitation(b).days; return (isDisposed(a)-isDisposed(b))||((A==null?1e9:A)-(B==null?1e9:B)); });
  return H1("Cases",'<button class="btn sec" onclick="newCaseFromPdf()">Read SCN PDF</button><button class="btn" onclick="newCase()">+ New SCN</button>')+
  '<div class="card"><div class="row"><input type="search" id="q" placeholder="Search SCN no., DIN, noticee, GSTIN, issue, order no." value="'+esc(state.search)+'" style="min-width:220px;flex:1">'+officerFilterHtml()+
  '<select id="f-rag" style="width:auto"><option value="">Pending (all)</option>'+[["red","Red: under "+S().redDays+" days / barred"],["amber","Amber"],["green","Green"],["unknown","Limitation not set"],["errors","With errors"],["callbook","Call book / stayed"],["done","Disposed"],["all","Everything"]].map(([v,l])=>'<option value="'+v+'"'+(state.filterRag===v?" selected":"")+'>'+l+'</option>').join("")+'</select>'+
  '<select id="f-stage" style="width:auto"><option value="">Any stage</option>'+STAGES.map((s,i)=>'<option value="'+i+'"'+(state.filterStage===String(i)?" selected":"")+'>'+s+'</option>').join("")+'</select></div></div>'+
  '<div class="card">'+(cs.length?'<div class="small muted" style="margin-bottom:6px">'+cs.length+' case(s)</div><table class="resp"><thead><tr><th>SCN no. / date</th><th>Noticee(s)</th><th>Section</th><th class="num">Tax proposed</th><th>Stage</th><th>Officer</th><th>Limitation</th></tr></thead><tbody>'+
  cs.map(c=>{ const L=limitation(c); return '<tr class="click" onclick="go(\'#/case/'+c.id+'\')"><td data-l="SCN"><b>'+esc(c.scnNo||"(no number)")+'</b><br><span class="muted small">'+fmtD(c.scnDate)+'</span></td><td data-l="Noticee">'+esc((c.noticees[0]||{}).name||"–")+(c.noticees.length>1?' <span class="muted">+'+(c.noticees.length-1)+' more</span>':'')+'</td><td data-l="Section">'+esc(c.section)+'</td><td data-l="Tax" class="num">'+inr(demandTotals(c).tax)+'</td><td data-l="Stage">'+esc(STAGES[caseStage(c)])+'</td><td data-l="Officer">'+esc(c.officer||"–")+'</td><td data-l="Limitation">'+fmtD(L.date)+'<br>'+ragBadge(c)+'</td></tr>'; }).join("")+'</tbody></table>':'<p class="muted">No cases match. '+(state.db.cases.length?'':'Add your first SCN with "+ New SCN" or "Read SCN PDF", or import your Excel register under Data.')+'</p>')+'</div>';
}

/* ---------------- case file ---------------- */
const SPEC={
  caseMain:()=>[
    {k:"scnNo",label:"SCN number"},{k:"din",label:"DIN of SCN",upper:true},
    {k:"scnDate",label:"SCN date",type:"date"},{k:"receivedDate",label:"Received in section on",type:"date"},
    {k:"section",label:"Section invoked",type:"select",options:SECTIONS},{k:"fys",label:"Financial year(s)",ph:"2020-21, 2021-22"},
    {k:"issues",label:"Issues (short tags)",ph:"Fake ITC, 2A/2B mismatch",full:true},
    {k:"officer",label:"Officer handling",type:"select",blank:true,options:S().officers.map(o=>[o.name,o.name+(o.designation?" ("+o.designation+")":"")])},{k:"fileNo",label:"File number"},
    {k:"issuingAuthority",label:"Issued by"},{k:"adjudicatingAuthority",label:"Adjudicating authority (as in SCN)"},
    {k:"adjDesignation",label:"Adjudicating officer level",type:"select",blank:true,options:(S().officerLimits||[]).map(l=>l.designation)},
    {k:"scnSummary",label:"Brief facts (used in the draft order)",type:"textarea",rows:5},
    {k:"rud",label:"RUDs (one per line)",type:"textarea",ph:"RUD-1: Letter of CGST Raigad dt 21.12.2021"},
    {k:"notes",label:"Notes",type:"textarea"}],
  caseLimit:()=>[
    {k:"limitationManual",label:"Limitation date (manual override)",type:"date",help:"Leave blank to calculate automatically."},
    {k:"extensionTo",label:"s.74A: period extended to",type:"date"},
    {k:"stayDays",label:"Days of stay to exclude (s.75(1))",type:"number"},
    {k:"remandDate",label:"Remand: direction communicated on",type:"date"},
    {k:"callBook",label:"Kept in call book / stayed?",type:"select",options:["No","Yes"]},{k:"callBookReview",label:"Review the call book status on",type:"date"},
    {k:"callBookReason",label:"Reason (court stay, pending decision, etc.)",full:true}],
  noticee:()=>[
    {k:"name",label:"Name of noticee",full:true},{k:"gstin",label:"GSTIN / PAN",upper:true},{k:"role",label:"Role",type:"select",options:ROLES},
    {k:"address",label:"Address",full:true},{k:"email",label:"Email"},{k:"phone",label:"Phone"},
    {k:"representative",label:"Authorised representative"},{k:"stage",label:"Stage",type:"select",options:STAGES.map((s,i)=>[i,s])},
    {k:"replyDue",label:"Reply due on",type:"date"},{k:"orderNo",label:"Order (OIO) number"},
    {k:"orderDin",label:"Order DIN",upper:true},{k:"orderDate",label:"Order date",type:"date"},
    {k:"drc07Arn",label:"DRC-07 reference / ARN"},{k:"uploadDate",label:"Uploaded on portal on",type:"date"},
    {k:"servedDate",label:"Served on",type:"date"},{k:"postOrder",label:"Post-order status",ph:"Appeal filed / rectification / recovery"}],
  demand:c=>[
    {k:"noticeeId",label:"Noticee",type:"select",options:c.noticees.map(n=>[n.id,n.name])},{k:"scnPara",label:"SCN para",ph:"8(i)"},
    {k:"issue",label:"Issue",full:true},{k:"fy",label:"Financial year",ph:"2020-21"},{k:"head",label:"Tax head",type:"select",options:HEADS},
    {k:"section",label:"Demand under section",ph:"74(1)"},{k:"penaltySection",label:"Penalty under section",ph:"74(1) r/w 122(2)(b)"},
    {k:"tax",label:"Tax proposed (₹)",type:"number"},{k:"interest",label:"Interest proposed (₹, blank = as applicable)",type:"number"},
    {k:"penalty",label:"Penalty proposed (₹)",type:"number"},{k:"decision",label:"Decision",type:"select",options:["Pending","Confirmed","Partly confirmed","Dropped"]},
    {k:"confTax",label:"Tax confirmed (₹)",type:"number"},{k:"confInterest",label:"Interest confirmed (₹, blank = as applicable)",type:"number"},
    {k:"confPenalty",label:"Penalty imposed (₹)",type:"number"},
    {k:"interestFrom",label:"Interest from (date tax became due)",type:"date"},{k:"interestTo",label:"Interest up to (blank = order date / today)",type:"date"},
    {k:"interestRate",label:"Interest rate % a year (blank = Settings)",type:"number"}],
  hearing:c=>[
    {k:"noticeeId",label:"For",type:"select",options:[["ALL","All noticees"]].concat(c.noticees.map(n=>[n.id,n.name]))},{k:"letterDate",label:"PH letter dated",type:"date"},
    {k:"date",label:"Hearing date",type:"date"},{k:"time",label:"Time",ph:"11:00"},
    {k:"mode",label:"Mode",type:"select",options:["Physical","Virtual"]},{k:"venue",label:"Venue / link",ph:"Office chamber / video link"},
    {k:"sentVia",label:"PH letter sent by",type:"select",options:PH_SENT_VIA},{k:"dispatchRef",label:"Dispatch proof (speed post no. / email date)"},
    {k:"deliveredOn",label:"Delivered to the noticee on",type:"date"},
    {k:"status",label:"Outcome",type:"select",options:PH_OUTCOMES},
    {k:"attendees",label:"Who appeared",ph:"Shri A.B., CA, authorised representative"},{k:"adjReason",label:"Reason for adjournment (if adjourned)"},
    {k:"nextDate",label:"If adjourned / not attended: next hearing on",type:"date",help:"A new hearing entry is created for this date."},{k:"nextTime",label:"Next hearing time",ph:"11:00"},
    {k:"notes",label:"What was said at the hearing (record)",type:"textarea",rows:4},
    {k:"pointsText",label:"Points raised at the hearing (one per line; start a line with the SCN para in brackets, e.g. [4.1], to link it to that allegation)",type:"textarea",rows:5},
    {k:"docsSubmitted",label:"Documents handed over at the hearing",full:true,ph:"Copy of e-way bills, ledger extracts (12 pages)"},
    {k:"promisedBy",label:"Additional submission promised by",type:"date"},{k:"promisedWhat",label:"What was promised",ph:"Reconciliation statement for 2019-20"},
    {k:"recordSigned",label:"Record",type:"check",text:"Record of PH signed by the noticee / representative"}],
  submission:c=>[
    {k:"noticeeId",label:"From",type:"select",options:[["ALL","All noticees"]].concat(c.noticees.map(n=>[n.id,n.name]))},{k:"date",label:"Received on",type:"date"},
    {k:"type",label:"Type",type:"select",options:["DRC-06 reply","Written submission","Additional submission","Documents / evidence","Submission at hearing","Other"]},
    {k:"pages",label:"Pages",type:"number"},{k:"summary",label:"Main points of the reply",type:"textarea",rows:6}],
  approval:()=>[
    {k:"submittedOn",label:"Submitted on",type:"date"},{k:"to",label:"Submitted to",type:"select",options:S().approvers},
    {k:"status",label:"Status",type:"select",options:["Pending","Returned with remarks","Approved"]},{k:"decidedOn",label:"Returned / approved on",type:"date"},
    {k:"remarks",label:"Remarks",type:"textarea"}],
  payment:c=>[
    {k:"noticeeId",label:"Paid by",type:"select",options:c.noticees.map(n=>[n.id,n.name])},{k:"date",label:"Date",type:"date"},
    {k:"form",label:"Mode",type:"select",options:["DRC-03","Cash ledger","Credit ledger","Other"]},{k:"arn",label:"ARN / reference"},
    {k:"tax",label:"Tax (₹)",type:"number"},{k:"interest",label:"Interest (₹)",type:"number"},{k:"penalty",label:"Penalty (₹)",type:"number"},
    {k:"beforeScn",label:"When",type:"select",options:["After SCN","Before SCN"]}],
  allegation:c=>[
    {k:"scnPara",label:"SCN para",ph:"4.1"},{k:"page",label:"SCN page",type:"number"},
    {k:"title",label:"Short title of the issue",full:true,ph:"ITC from suppliers cancelled ab initio"},
    {k:"noticeeIds",label:"Against",type:"multi",options:c.noticees.map(n=>[n.id,n.name]),help:"Tick none if it applies to all noticees."},
    {k:"text",label:"Allegation in the SCN",type:"textarea",rows:5},
    {k:"replyText",label:"Noticee's reply on this point",type:"textarea",rows:5},
    {k:"evidence",label:"Evidence produced by the noticee",type:"textarea",rows:3},
    {k:"finding",label:"Discussion and finding",type:"textarea",rows:8},
    {k:"decision",label:"Allegation is",type:"select",options:["Pending","Sustained","Partly sustained","Not sustained"]}],
  attachment:c=>[
    {k:"kind",label:"Type of document",type:"select",options:DOC_KINDS},{k:"noticeeId",label:"Relates to",type:"select",options:[["","Whole case"],["ALL","All noticees"]].concat(c.noticees.map(n=>[n.id,n.name]))},
    {k:"date",label:"Document date",type:"date"},{k:"name",label:"File name"},{k:"note",label:"Note",full:true}]
};
async function editSub(caseId,key,specName,itemId,label){
  const c=clone(getCase(caseId)); const list=c[key];
  const item=itemId?list.find(x=>x.id===itemId):{id:uid()};
  if(!itemId){
    if(specName==="demand"){ if(c.noticees[0]) item.noticeeId=c.noticees[0].id; item.decision="Pending"; item.section=c.section?c.section+"(1)":""; }
    if(specName==="hearing"){ item.noticeeId=c.noticees.length===1?c.noticees[0].id:"ALL"; item.status="Fixed"; item.mode="Physical"; item.letterDate=todayIso(); item.sentVia=""; }
    if(specName==="noticee"){ item.stage=0; item.role=c.noticees.length?"Co-noticee":"Main taxpayer"; }
    if(specName==="submission"){ item.noticeeId=c.noticees.length===1?c.noticees[0].id:"ALL"; item.date=todayIso(); item.type="DRC-06 reply"; }
    if(specName==="allegation"){ item.decision="Pending"; item.noticeeIds=[]; }
    if(specName==="payment"){ if(c.noticees[0]) item.noticeeId=c.noticees[0].id; item.form="DRC-03"; item.beforeScn="After SCN"; }
  }
  openForm((itemId?"Edit ":"Add ")+label,SPEC[specName](c),item,async out=>{
    if(specName==="noticee") out.stage=Number(out.stage)||0;
    if(specName==="allegation" && window.__pendingLibs){ out.libraryRefs=[...new Set([...(out.libraryRefs||[]),...window.__pendingLibs])]; window.__pendingLibs=null; }
    const i=list.findIndex(x=>x.id===out.id); if(i>=0) list[i]=out; else list.push(out);
    if(/^hearing/.test(specName)) phAfterSave(c,out);
    const ok=await saveCase(c,(itemId?"Edited ":"Added ")+label.toLowerCase()+(out.name?": "+out.name:out.scnPara?" (para "+out.scnPara+")":""));
    if(ok && specName==="noticee" && !itemId && out.gstin && out.gstin.length===15 && !gstinOk(out.gstin)) toast("Check the GSTIN: its check digit does not match.",4000);
    if(ok && specName==="approval" && out.status==="Pending" && !itemId) preApprovalChecklist(caseId);
  },{wide:specName==="allegation",onDelete:itemId?async()=>{ c[key]=list.filter(x=>x.id!==itemId); if(key==="noticees") c.demands=c.demands.filter(d=>d.noticeeId!==itemId); if(key==="attachments"&&state.store===ServerStore) await ServerStore.deleteFile(caseId,itemId); await saveCase(c,"Deleted "+label.toLowerCase()); }:null,
    validate:specName==="noticee"?(o=>!o.name?"Enter the noticee's name.":null):null,
    extra:specName==="allegation"?phPointsPickerHtml(c)+libraryPickerHtml():""});
}
function stageSelect(c,n){ return '<select class="stage-sel" onchange="setStage(\''+c.id+'\',\''+n.id+'\',this.value,this)">'+STAGES.map((s,i)=>'<option value="'+i+'"'+(Number(n.stage)===i?" selected":"")+'>'+s+'</option>').join("")+'</select>'; }
async function setStage(cid,nid,v,el){
  v=Number(v); const c0=getCase(cid); const n0=c0.noticees.find(x=>x.id===nid);
  if(v===APPROVER_STAGE && n0.stage<APPROVER_STAGE){ const ok=await preApprovalChecklist(cid,true); if(!ok){ if(el) el.value=n0.stage; return; } }
  const c=clone(getCase(cid)); const n=c.noticees.find(x=>x.id===nid); n.stage=v; await saveCase(c,n.name+": stage → "+STAGES[v]);
}
function editCaseMain(id){ const c=clone(getCase(id)); openForm("SCN details",SPEC.caseMain(),c,async out=>{ await saveCase(normCase(out),"Edited SCN details"); },{wide:true}); }
function editCaseLimit(id){ const c=clone(getCase(id)); openForm("Limitation and status",SPEC.caseLimit(),c,async out=>{ await saveCase(out,"Adjusted limitation / status"); },{intro:"The limitation date is calculated from the section, financial years and SCN date. Use these fields only for extensions, stays, remands, the call book or a manual date."}); }
function newCase(prefill){
  const c=normCase(Object.assign({id:uid(),receivedDate:todayIso(),officer:S().officers.some(o=>o.name===me())?me():""},prefill||{}));
  openForm("New SCN",SPEC.caseMain(),c,async out=>{ out=normCase(out); out.noticees=c.noticees||[]; if(await saveCase(out,"Created case")){ go("#/case/"+out.id+"/overview"); if(!out.noticees.length) setTimeout(()=>editSub(out.id,"noticees","noticee",null,"Noticee"),150); } },{wide:true,intro:"Enter what you have now; you can add the rest later."});
}
async function deleteCase(id){ const c=getCase(id); if(!confirm("Delete SCN "+(c.scnNo||"")+" and everything recorded under it, including its documents? This cannot be undone.")) return; if(prompt('Type DELETE to confirm')!=="DELETE") return; try{ const r=await state.store.deleteItem("cases",id,c.rev||0); state.db.cases=state.db.cases.filter(x=>x.id!==id); if(r&&r.rev) state.db.rev=r.rev; go("#/cases"); }catch(e){ alert("Could not delete: "+e.message); } }
function decisionBadge(d){ d=d||"Pending"; const cls={Pending:"b-grey",Confirmed:"b-red","Partly confirmed":"b-amber",Dropped:"b-green",Sustained:"b-red","Partly sustained":"b-amber","Not sustained":"b-green"}[d]||"b-grey"; return '<span class="badge '+cls+'">'+esc(d)+'</span>'; }
function headTable(c){
  const rows=HEADS.map(h=>({h,T:demandTotals(c,d=>d.head===h)})).filter(r=>r.T.tax||r.T.penalty||r.T.interest||r.T.confTax);
  if(!rows.length) return '<p class="muted small">No demand entered yet. Add rows under the Demand tab.</p>';
  const A=demandTotals(c);
  return '<table class="resp"><thead><tr><th>Head</th><th class="num">Tax proposed</th><th class="num">Interest</th><th class="num">Penalty proposed</th><th class="num">Tax confirmed</th><th class="num">Penalty imposed</th></tr></thead><tbody>'+
  rows.map(({h,T})=>'<tr><td data-l="Head">'+h+'</td><td class="num" data-l="Tax proposed">'+inr(T.tax)+'</td><td class="num" data-l="Interest">'+(T.interest?inr(T.interest):'<span class="muted small">as applicable</span>')+'</td><td class="num" data-l="Penalty proposed">'+inr(T.penalty)+'</td><td class="num" data-l="Tax confirmed">'+inr(T.confTax)+'</td><td class="num" data-l="Penalty imposed">'+inr(T.confPenalty)+'</td></tr>').join("")+
  '<tr class="tot"><td><b>Total</b></td><td class="num" data-l="Total tax"><b>'+inr(A.tax)+'</b></td><td class="num" data-l="Interest">'+(A.interest?inr(A.interest):"–")+'</td><td class="num" data-l="Total penalty"><b>'+inr(A.penalty)+'</b></td><td class="num" data-l="Confirmed tax"><b>'+inr(A.confTax)+'</b></td><td class="num" data-l="Penalty imposed"><b>'+inr(A.confPenalty)+'</b></td></tr></tbody></table>';
}
const kv=rows=>'<div class="kv">'+rows.map(([k,v])=>'<div>'+k+'</div><div>'+(v==null||v===""?"–":v)+'</div>').join("")+'</div>';
const btn=(label,js,cls)=>'<button class="btn '+(cls||"sec")+' sm" onclick="'+js.replace(/"/g,"&quot;")+'">'+label+'</button>';

function viewCase(){
  const c=getCase(state.route.id); if(!c) return '<div class="card">Case not found. <a href="#/cases">Back to cases</a></div>';
  const L=limitation(c), tab=state.route.tab, T=demandTotals(c), cid=c.id;
  const tabs=[["overview","Overview"],["noticees","Noticees ("+c.noticees.length+")"],["demand","Demand"],["paras","Para-wise ("+c.allegations.length+")"],["ph","Personal hearing ("+c.hearings.length+")"],["replies","Replies ("+c.submissions.length+")"],["docs","Documents ("+c.attachments.length+")"],["order","Approval & order"],["log","History"]];
  let body="";
  if(tab==="overview"){
    const ch=checks(c), lk=linkedCases(c), po=properOfficer(c);
    body='<div class="row" style="align-items:stretch"><div class="card grow" style="min-width:300px"><div class="row"><h2 class="grow">SCN details</h2>'+btn("Case summary (Word)","docCaseSummary('"+cid+"')")+btn("Edit","editCaseMain('"+cid+"')")+'</div>'+
    kv([["SCN number",esc(c.scnNo)],["DIN",esc(c.din)],["SCN date",fmtD(c.scnDate)],["Received on",fmtD(c.receivedDate)],["Section",esc(c.section)],["Financial year(s)",esc(c.fys)],["Issues",esc(c.issues)],["Officer",esc(c.officer)],["File no.",esc(c.fileNo)],["Issued by",esc(c.issuingAuthority)],["Adjudicating authority",esc(c.adjudicatingAuthority)],["Officer level",esc(c.adjDesignation)+(po?'<div class="small muted">By amount: '+esc(po.designation)+'</div>':'')]])+
    (c.scnSummary?'<h3>Brief facts</h3><div class="small pre">'+esc(c.scnSummary)+'</div>':'')+(c.rud?'<h3>RUDs</h3><div class="small pre">'+esc(c.rud)+'</div>':'')+(c.notes?'<h3>Notes</h3><div class="small pre">'+esc(c.notes)+'</div>':'')+'</div>'+
    '<div style="flex:0 1 400px;min-width:280px"><div class="card"><div class="row"><h2 class="grow">Limitation</h2>'+btn("Adjust","editCaseLimit('"+cid+"')")+'</div><div style="font-size:22px;font-weight:700">'+fmtD(L.date)+'</div><div>'+ragBadge(c)+'</div><p class="small muted">'+esc(L.basis||"")+'</p>'+(L.target?'<div class="small">Internal target: <b>'+fmtD(L.target)+'</b> ('+S().bufferDays+' days before)</div>':'')+(inCallBook(c)?'<div class="small" style="margin-top:6px"><b>Call book:</b> '+esc(c.callBookReason||"")+(c.callBookReview?" · review on "+fmtD(c.callBookReview):"")+'</div>':'')+'</div>'+
    '<div class="card"><h2>Checks</h2><ul class="checks small">'+ch.map(x=>'<li class="chk-'+x.l+'">'+esc(x.t)+'</li>').join("")+'</ul></div>'+
    (lk.length?'<div class="card"><h2>Other SCNs against the same GSTIN</h2>'+lk.map(x=>'<div class="small"><a href="#/case/'+x.c.id+'">'+esc(x.c.scnNo||"(no number)")+'</a> · '+esc(x.c.fys)+(x.overlap.length?' <span class="badge b-amber">same period</span>':'')+' · '+esc(STAGES[caseStage(x.c)])+'</div>').join("")+'</div>':'')+'</div></div>'+
    '<div class="card"><h2>Demand summary</h2>'+headTable(c)+'</div>'+
    '<div class="card"><h2>Noticees</h2>'+c.noticees.map(n=>'<div class="row small" style="padding:5px 0;border-bottom:1px solid var(--line)"><span class="grow"><b>'+esc(n.name)+'</b> <span class="muted">'+esc(n.role||"")+'</span></span>'+stageSelect(c,n)+'</div>').join("")+(c.noticees.length?'':'<p class="muted">No noticee yet.</p>')+'<div style="margin-top:8px">'+btn("+ Add noticee","editSub('"+cid+"','noticees','noticee',null,'Noticee')")+'</div></div>';
  } else if(tab==="noticees"){
    body='<div class="row" style="margin-bottom:8px"><span class="grow muted small">Each noticee has its own stage, hearing, reply and order.</span>'+btn("+ Add noticee","editSub('"+cid+"','noticees','noticee',null,'Noticee')","")+'</div>'+
    c.noticees.map(n=>{ const NT=demandTotals(c,d=>d.noticeeId===n.id); const paid=c.payments.filter(p=>p.noticeeId===n.id); return '<div class="list-card"><div class="row"><b class="grow">'+esc(n.name)+'</b>'+stageSelect(c,n)+btn("Edit","editSub('"+cid+"','noticees','noticee','"+n.id+"','Noticee')")+'</div><div class="small" style="margin-top:6px">'+
      kv([["Role",esc(n.role)],["GSTIN / PAN",esc(n.gstin||"–")+(n.gstin&&n.gstin.length===15?(gstinOk(n.gstin)?" ✓":' <span class="chk-error">⚠ check digit fails</span>'):"")],["Address",esc(n.address)],["Contact",esc([n.email,n.phone].filter(Boolean).join(" · "))],["Representative",esc(n.representative)],["Reply due",fmtD(n.replyDue)],["Tax / penalty proposed",inr(NT.tax)+" / "+inr(NT.penalty)],["Paid so far",paid.length?inr(sum(paid,p=>p.tax))+" tax":"–"],["Adjournments at request",adjournments(c,n.id)+" of 3"],["Order",esc([n.orderNo,n.orderDate?fmtD(n.orderDate):"",n.orderDin].filter(Boolean).join(" · "))],["DRC-07 / upload",esc([n.drc07Arn,n.uploadDate?fmtD(n.uploadDate):""].filter(Boolean).join(" · "))],["Served on",fmtD(n.servedDate)],["Post-order",esc(n.postOrder)]])+'</div></div>'; }).join("")+(c.noticees.length?'':'<div class="card muted">No noticee yet.</div>');
  } else if(tab==="demand"){
    const toDef=c.noticees.map(n=>n.orderDate).filter(Boolean).sort()[0]||todayIso();
    body='<div class="row" style="margin-bottom:8px"><span class="grow muted small">One row per SCN para, financial year, tax head and noticee. Click a row to record the decision and interest dates.</span>'+(c.noticees.length?btn("+ Add demand row","editSub('"+cid+"','demands','demand',null,'Demand row')",""):'')+'</div>'+
    '<div class="card"><h2>By tax head</h2>'+headTable(c)+'</div>'+
    c.noticees.map(n=>{ const ds=c.demands.filter(d=>d.noticeeId===n.id); const X=demandTotals(c,d=>d.noticeeId===n.id); return '<div class="card"><h2>'+esc(n.name)+'</h2>'+(ds.length?'<table class="resp"><thead><tr><th>Para</th><th>Issue</th><th>FY</th><th>Head</th><th class="num">Tax</th><th class="num">Interest</th><th class="num">Penalty</th><th>Decision</th><th class="num">Tax confirmed</th><th class="num">Penalty imposed</th></tr></thead><tbody>'+
      ds.map(d=>{ const ci=computeInterest(d,toDef); return '<tr class="click" onclick="editSub(\''+cid+'\',\'demands\',\'demand\',\''+d.id+'\',\'Demand row\')"><td data-l="Para">'+esc(d.scnPara||"–")+'</td><td data-l="Issue">'+esc(d.issue||"–")+'<div class="small muted">'+esc([d.section&&("s."+d.section),d.penaltySection&&("penalty s."+d.penaltySection)].filter(Boolean).join(" · "))+'</div></td><td data-l="FY" class="nw">'+esc(d.fy||"–")+'</td><td data-l="Head">'+esc(d.head)+'</td><td data-l="Tax" class="num">'+inr(d.tax)+'</td><td data-l="Interest" class="num">'+(d.interest!=null?inr(d.interest):ci?'<span title="Calculated '+ci.rate+'% for '+ci.days+' days">'+inr(ci.amount)+'*</span>':'<span class="muted small">as applicable</span>')+'</td><td data-l="Penalty" class="num">'+inr(d.penalty)+'</td><td data-l="Decision">'+decisionBadge(d.decision)+'</td><td data-l="Confirmed" class="num">'+(d.confTax==null?"–":inr(d.confTax))+'</td><td data-l="Penalty imposed" class="num">'+(d.confPenalty==null?"–":inr(d.confPenalty))+'</td></tr>'; }).join("")+
      '<tr class="tot"><td></td><td><b>Total</b></td><td></td><td></td><td class="num" data-l="Total tax"><b>'+inr(X.tax)+'</b></td><td class="num" data-l="Total interest">'+(X.interest?inr(X.interest):"–")+'</td><td class="num" data-l="Total penalty"><b>'+inr(X.penalty)+'</b></td><td></td><td class="num" data-l="Total confirmed"><b>'+inr(X.confTax)+'</b></td><td class="num" data-l="Penalty imposed"><b>'+inr(X.confPenalty)+'</b></td></tr></tbody></table>':'<p class="muted small">No demand rows for this noticee.</p>')+'</div>'; }).join("")+
    '<p class="small muted">* Interest calculated under s.50 from the "interest from" date to the order date (or today) on the tax confirmed (or proposed). It is shown as a working; enter a figure in "Interest confirmed" only if the order quantifies it.</p>';
  } else if(tab==="paras"){
    body=viewParas(c);
  } else if(tab==="ph"||tab==="hearings"){
    body=viewCasePH(c);
  } else if(tab==="replies"){
    const ss=c.submissions.slice().sort((a,b)=>(b.date||"").localeCompare(a.date||""));
    body='<div class="row" style="margin-bottom:8px"><span class="grow muted small">Record each reply here. Attach the scanned copy under Documents.</span>'+btn("+ Add reply / submission","editSub('"+cid+"','submissions','submission',null,'Submission')","")+'</div>'+
    (ss.length?ss.map(x=>'<div class="list-card click" onclick="editSub(\''+cid+'\',\'submissions\',\'submission\',\''+x.id+'\',\'Submission\')"><div class="row"><b class="grow">'+fmtD(x.date)+' · '+esc(x.type)+'</b><span class="small muted">'+esc(noticeeName(c,x.noticeeId))+(x.pages?" · "+x.pages+" pages":"")+(x.atHearingId?" · handed over at hearing":"")+'</span></div>'+(x.summary?'<div class="small pre" style="margin-top:4px">'+esc(x.summary)+'</div>':'')+'</div>').join(""):'<div class="card muted">No reply or submission recorded.</div>');
  } else if(tab==="docs"){
    body=viewDocs(c);
  } else if(tab==="order"){
    body='<div class="card"><div class="row"><h2 class="grow">Drafting</h2></div><div class="row">'+btn("Pre-approval checklist","preApprovalChecklist('"+cid+"')")+btn("Draft Order-in-Original (Word)","docOIO('"+cid+"')","")+btn("Covering letter (Word)","pickNoticeeThen('"+cid+"','cover')")+btn("Corrigendum (Word)","pickNoticeeThen('"+cid+"','corr')")+'</div><p class="small muted">The draft order is built from the SCN details, brief facts, the personal hearing history, replies, the para-wise findings and the decisions on the Demand tab. Edit it in Word before submitting.</p></div>'+phOrderCard(c)+
    '<div class="card"><div class="row"><h2 class="grow">Approval</h2>'+btn("+ Add","editSub('"+cid+"','approvals','approval',null,'Approval step')","")+'</div>'+
    (c.approvals.length?'<table class="resp"><thead><tr><th>Submitted</th><th>To</th><th>Status</th><th>Decided</th><th>Remarks</th></tr></thead><tbody>'+c.approvals.map(a=>'<tr class="click" onclick="editSub(\''+cid+'\',\'approvals\',\'approval\',\''+a.id+'\',\'Approval step\')"><td data-l="Submitted">'+fmtD(a.submittedOn)+'</td><td data-l="To">'+esc(a.to)+'</td><td data-l="Status">'+esc(a.status)+(a.status==="Pending"&&a.submittedOn?' <span class="muted small">('+daysBetween(a.submittedOn,todayIso())+' days)</span>':'')+'</td><td data-l="Decided">'+fmtD(a.decidedOn)+'</td><td data-l="Remarks">'+esc(a.remarks||"")+'</td></tr>').join("")+'</tbody></table>':'<p class="muted small">Not yet submitted for approval.</p>')+'</div>'+
    '<div class="card"><h2>Orders by noticee</h2><table class="resp"><thead><tr><th>Noticee</th><th>Order no. / date</th><th>DIN</th><th>DRC-07</th><th>Served</th><th>Post-order</th></tr></thead><tbody>'+c.noticees.map(n=>'<tr class="click" onclick="editSub(\''+cid+'\',\'noticees\',\'noticee\',\''+n.id+'\',\'Noticee\')"><td data-l="Noticee">'+esc(n.name)+'</td><td data-l="Order">'+esc(n.orderNo||"–")+'<br><span class="small muted">'+fmtD(n.orderDate)+'</span></td><td data-l="DIN">'+esc(n.orderDin||"–")+'</td><td data-l="DRC-07">'+esc(n.drc07Arn||"–")+'<br><span class="small muted">'+fmtD(n.uploadDate)+'</span></td><td data-l="Served">'+fmtD(n.servedDate)+'</td><td data-l="Post-order">'+esc(n.postOrder||"–")+'</td></tr>').join("")+'</tbody></table></div>'+
    '<div class="card"><div class="row"><h2 class="grow">Payments by noticee</h2>'+(c.noticees.length?btn("+ Add","editSub('"+cid+"','payments','payment',null,'Payment')",""):'')+'</div>'+
    (c.payments.length?'<table class="resp"><thead><tr><th>Date</th><th>By</th><th>Mode / ARN</th><th class="num">Tax</th><th class="num">Interest</th><th class="num">Penalty</th></tr></thead><tbody>'+c.payments.map(p=>'<tr class="click" onclick="editSub(\''+cid+'\',\'payments\',\'payment\',\''+p.id+'\',\'Payment\')"><td data-l="Date">'+fmtD(p.date)+' <span class="small muted">'+esc(p.beforeScn||"")+'</span></td><td data-l="By">'+esc(noticeeName(c,p.noticeeId))+'</td><td data-l="Mode">'+esc(p.form||"")+' '+esc(p.arn||"")+'</td><td class="num" data-l="Tax">'+inr(p.tax)+'</td><td class="num" data-l="Interest">'+inr(p.interest)+'</td><td class="num" data-l="Penalty">'+inr(p.penalty)+'</td></tr>').join("")+'</tbody></table>':'<p class="muted small">No payment recorded.</p>')+'</div>';
  } else if(tab==="log"){
    body='<div class="card"><table class="resp"><thead><tr><th>When</th><th>Who</th><th>What</th></tr></thead><tbody>'+c.log.slice().reverse().map(l=>'<tr><td data-l="When" class="nw">'+esc(fmtDT(l.at))+'</td><td data-l="Who">'+esc(l.by)+'</td><td data-l="What">'+esc(l.what)+'</td></tr>').join("")+'</tbody></table></div><div class="row"><span class="grow"></span><button class="btn danger sm" onclick="deleteCase(\''+cid+'\')">Delete this case</button></div>';
  }
  return '<div class="small"><a href="#/cases">← Cases</a></div><div class="row" style="margin:6px 0 10px"><div class="grow"><h1 style="margin:0">'+esc(c.scnNo||"(no SCN number)")+'</h1><div class="muted small">'+esc((c.noticees[0]||{}).name||"")+(c.noticees.length>1?" and "+(c.noticees.length-1)+" more":"")+' · s.'+esc(c.section)+' · '+esc(c.fys||"")+' · Tax '+inr(T.tax)+'</div></div><div style="text-align:right">'+ragBadge(c)+'<div class="small muted">'+esc(STAGES[caseStage(c)])+'</div></div></div>'+
  '<div class="tabs">'+tabs.map(([k,l])=>'<a href="#/case/'+cid+'/'+k+'" class="'+(tab===k?"on":"")+'">'+l+'</a>').join("")+'</div>'+body;
}

/* ---------------- para-wise grid ---------------- */
function viewParas(c){
  const cid=c.id; const done=c.allegations.filter(a=>String(a.finding||"").trim()).length;
  return '<div class="row" style="margin-bottom:8px"><span class="grow muted small">One row per allegation: what the SCN says, what the noticee replied, the evidence, and your finding. The draft order is written from these rows. '+done+' of '+c.allegations.length+' have a finding.</span>'+btn("+ Add allegation","editSub('"+cid+"','allegations','allegation',null,'Allegation')","")+'</div>'+
  (c.allegations.length?c.allegations.map((a,i)=>{ const libs=(a.libraryRefs||[]).map(id=>state.db.library.find(l=>l.id===id)).filter(Boolean);
    return '<div class="list-card"><div class="row"><b class="grow click" onclick="editSub(\''+cid+'\',\'allegations\',\'allegation\',\''+a.id+'\',\'Allegation\')">'+(i+1)+'. '+(a.scnPara?"Para "+esc(a.scnPara)+" · ":"")+esc(a.title||"(untitled)")+'</b>'+decisionBadge(a.decision)+'</div>'+
    '<div class="pgrid"><div><div class="lbl">SCN says'+(a.page?" (p."+a.page+")":"")+'</div><div class="pre small">'+esc(a.text||"–")+'</div></div><div><div class="lbl">Noticee replied</div><div class="pre small">'+(a.replyText?esc(a.replyText):'<span class="chk-warn">Not recorded</span>')+'</div>'+(a.evidence?'<div class="lbl" style="margin-top:6px">Evidence</div><div class="pre small">'+esc(a.evidence)+'</div>':'')+'</div><div><div class="lbl">Finding</div><div class="pre small">'+(a.finding?esc(a.finding):'<span class="chk-warn">No finding yet</span>')+'</div>'+(libs.length?'<div class="small muted" style="margin-top:4px">Relied on: '+libs.map(l=>esc(l.title)).join("; ")+'</div>':'')+'</div></div>'+
    '<div class="row" style="margin-top:6px">'+btn("Edit","editSub('"+cid+"','allegations','allegation','"+a.id+"','Allegation')")+(a.finding?btn("Save finding to library","findingToLibrary('"+cid+"','"+a.id+"')"):'')+(i>0?btn("↑","moveAllegation('"+cid+"','"+a.id+"',-1)"):'')+'</div></div>'; }).join(""):'<div class="card muted">No allegations yet. Use "Read SCN PDF" under Documents to pull the SCN\'s paragraphs here, or add them one by one.</div>');
}
async function moveAllegation(cid,aid,d){ const c=clone(getCase(cid)); const i=c.allegations.findIndex(a=>a.id===aid); const j=i+d; if(j<0||j>=c.allegations.length) return; [c.allegations[i],c.allegations[j]]=[c.allegations[j],c.allegations[i]]; await saveCase(c,"Reordered allegations"); }
function libraryPickerHtml(){
  const L=state.db.library; if(!L.length) return "";
  return '<div style="margin-top:10px"><label class="f">Insert a judgment, circular or earlier finding from the library into the finding</label><div class="row"><select id="lib-pick" style="flex:1"><option value="">Choose…</option>'+L.map(l=>'<option value="'+l.id+'">'+esc((l.type?l.type+": ":"")+l.title+(l.citation?" – "+l.citation:""))+(l.verified?"":" (not verified)")+'</option>').join("")+'</select><button type="button" class="btn sec sm" onclick="insertLibrary()">Insert</button></div></div>';
}
function insertLibrary(){
  const id=$("#lib-pick").value; if(!id) return; const l=state.db.library.find(x=>x.id===id); const ta=document.querySelector('.modal textarea[name="finding"]'); if(!ta||!l) return;
  const txt=(l.type==="Finding"?l.summary:("Reliance is placed on "+l.title+(l.citation?", "+l.citation:"")+(l.summary?", wherein "+l.summary:"")+"."))+(l.verified?"":" [verify before use]");
  ta.value=(ta.value?ta.value.trim()+"\n\n":"")+txt;
  const form=ta.closest("form"); let h=form.querySelector('input[name="__libs"]'); if(!h){ h=document.createElement("input"); h.type="hidden"; h.name="__libs"; form.appendChild(h); } h.value=(h.value?h.value+",":"")+id;
  toast("Inserted. Edit the wording as needed.");
}
/* keep library references from the picker */
document.addEventListener("submit",e=>{ const h=e.target.querySelector&&e.target.querySelector('input[name="__libs"]'); if(h&&h.value){ window.__pendingLibs=h.value.split(","); } },true);

/* ---------------- documents ---------------- */
function viewDocs(c){
  const cid=c.id, server=state.store===ServerStore;
  const list=c.attachments.slice().sort((a,b)=>(b.addedAt||"").localeCompare(a.addedAt||""));
  return '<div class="card"><div class="row"><h2 class="grow">Documents</h2>'+(server?'<label class="btn sm" style="cursor:pointer">+ Add files<input type="file" multiple style="display:none" onchange="uploadDocs(\''+cid+'\',this)"></label>':'')+btn("Read an SCN / RUD PDF","readPdfIntoCase('"+cid+"')")+'</div>'+
  (server?'<p class="small muted">Scanned SCN, RUDs, replies, PH records and orders. They are stored locked (encrypted) on the pen drive, with a copy in the computer backup.</p>':'<div class="banner info">Documents are stored on the pen drive and open when you use the tool on the computer, or on the phone over Wi-Fi. In phone-only mode you can still read a PDF from the phone to fill in the case.</div>')+
  (list.length?'<table class="resp"><thead><tr><th>Document</th><th>Type</th><th>Relates to</th><th>Date</th><th>Size</th><th></th></tr></thead><tbody>'+list.map(a=>'<tr><td data-l="Document">'+(server?'<a href="'+ServerStore.fileUrl(cid,a)+'" target="_blank" rel="noopener">'+esc(a.name)+'</a>':esc(a.name))+(a.note?'<div class="small muted">'+esc(a.note)+'</div>':'')+'</td><td data-l="Type">'+esc(a.kind||"")+'</td><td data-l="Relates to">'+esc(a.noticeeId?noticeeName(c,a.noticeeId):"Whole case")+'</td><td data-l="Date">'+fmtD(a.date)+'</td><td data-l="Size" class="nw">'+(a.size?(a.size/1048576).toFixed(a.size>1048576?1:2)+" MB":"")+'</td><td class="nw">'+(server&&/pdf/i.test(a.type||a.name)?btn("Read","readAttachment('"+cid+"','"+a.id+"')"):'')+btn("Edit","editSub('"+cid+"','attachments','attachment','"+a.id+"','Document')")+'</td></tr>').join("")+'</tbody></table>':'<p class="muted small">No documents attached.</p>')+'</div>';
}
async function uploadDocs(cid,input){
  const files=Array.from(input.files||[]); input.value=""; if(!files.length) return;
  const added=[];
  for(const f of files){
    toast("Uploading "+f.name+"…",1500);
    try{ const r=await ServerStore.upload(cid,f); added.push({id:r.id,name:f.name,type:f.type||"",size:r.size,kind:/reply|submission/i.test(f.name)?"Reply / submission":/rud/i.test(f.name)?"RUD":/scn|notice/i.test(f.name)?"SCN":/order|oio/i.test(f.name)?"Order (signed)":"Other",noticeeId:"",date:"",addedBy:me(),addedAt:new Date().toISOString()}); }
    catch(e){ if(e.auth){ showLogin(); return; } alert("Could not upload "+f.name+": "+e.message); }
  }
  if(!added.length) return;
  const c=clone(getCase(cid)); c.attachments.push(...added); await saveCase(c,"Attached "+added.map(a=>a.name).join(", "));
}
