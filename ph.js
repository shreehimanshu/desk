/* Adjudication Desk – PH Desk: fixing personal hearings for all noticees, tracking outcomes and
   submissions, cause lists, and the personal hearing history used in the draft order. (v2.1) */
"use strict";

/* ---------------- status of the hearing for each noticee ---------------- */
const PH_DONE_STATUSES = ["Attended","Adjourned at noticee's request","Not attended","Waived by noticee"];
function phOpportunities(c,nid){ const t=todayIso(); return hearingsFor(c,nid).filter(h=>h.date&&h.date<=t&&PH_DONE_STATUSES.includes(h.status)).length; }
function phStatus(c,n){
  const t=todayIso(), hs=hearingsFor(c,n.id);
  const base={opp:phOpportunities(c,n.id),adj:adjournments(c,n.id),hs};
  const R=(key,label,cls,h)=>Object.assign(base,{key,label,cls,h});
  if(!hs.length) return R("notfixed","PH not fixed","b-red");
  const pending=hs.filter(h=>h.status==="Fixed"&&h.date&&h.date<t);
  if(pending.length) return R("outcome","Outcome of "+fmtD(pending[pending.length-1].date)+" not recorded","b-amber",pending[pending.length-1]);
  const future=hs.filter(h=>h.status==="Fixed"&&(!h.date||h.date>=t));
  if(future.length) return R("fixed","PH fixed for "+fmtD(future[0].date)+(future[0].time?" "+future[0].time:""),"b-blue",future[0]);
  const heard=hs.filter(h=>h.status==="Attended"), last=hs[hs.length-1];
  const owed=heard.filter(h=>h.promisedBy&&!promiseMet(c,h));
  if(owed.length){ const h=owed[owed.length-1]; return h.promisedBy<t?R("promised","Heard; submission overdue since "+fmtD(h.promisedBy),"b-amber",h):R("heard","Heard; submission due by "+fmtD(h.promisedBy),"b-green",h); }
  if(heard.length) return R("heard","Heard on "+fmtD(heard[heard.length-1].date),"b-green",heard[heard.length-1]);
  if(hs.some(h=>h.status==="Waived by noticee")) return R("waived","PH waived by noticee","b-green",last);
  if(/^Adjourned/.test(last.status)) return R("adjourned","Adjourned on "+fmtD(last.date)+": fix next date","b-amber",last);
  if(last.status==="Not attended") return base.opp>=3?R("exparte","Not attended ("+base.opp+" opportunities given)","b-grey",last):R("absent","Not attended on "+fmtD(last.date)+": fix next date","b-amber",last);
  return R("fixed",last.status,"b-blue",last);
}
function phSummary(cases){
  const t=todayIso(), w=addDays(t,7), out={today:[],week:[],outcome:[],notFixed:[],promised:[],nextNeeded:[],rows:[]};
  cases.forEach(c=>{
    c.hearings.forEach(h=>{ if(h.status==="Fixed"&&h.date===t) out.today.push({c,h}); if(h.status==="Fixed"&&h.date&&h.date>=t&&h.date<=w) out.week.push({c,h}); if(h.status==="Fixed"&&h.date&&h.date<t) out.outcome.push({c,h}); if(h.status==="Attended"&&h.promisedBy&&h.promisedBy<t&&!promiseMet(c,h)) out.promised.push({c,h}); });
    if(isDisposed(c)||inCallBook(c)) return;
    c.noticees.forEach(n=>{ if(n.stage>=ORDER_STAGE) return; const st=phStatus(c,n); out.rows.push({c,n,st}); if(st.key==="notfixed") out.notFixed.push({c,n}); if(st.key==="adjourned"||st.key==="absent") out.nextNeeded.push({c,n}); });
  });
  return out;
}
function phBadge(st){ return '<span class="badge '+st.cls+'">'+esc(st.label)+'</span>'; }
function outcomeBadge(h){ return '<span class="badge '+(h.status==="Attended"||h.status==="Waived by noticee"?"b-green":h.status==="Fixed"?(h.date&&h.date<todayIso()?"b-amber":"b-blue"):h.status==="Not attended"?"b-red":"b-amber")+'">'+esc(h.status==="Fixed"&&h.date&&h.date<todayIso()?"Outcome not recorded":h.status)+'</span>'; }
function addMin(tm,m){ const x=String(tm||"").match(/^(\d{1,2})[:.](\d{2})$/); if(!x) return tm; const v=(+x[1])*60+(+x[2])+m; return String(Math.floor(v/60)%24).padStart(2,"0")+":"+String(v%60).padStart(2,"0"); }

/* ---------------- after a hearing is saved: stages, submissions, next date ---------------- */
function phAfterSave(c,h){
  const targets=h.noticeeId==="ALL"?c.noticees:c.noticees.filter(n=>n.id===h.noticeeId);
  targets.forEach(n=>{ if(n.stage>=ORDER_STAGE) return; if(h.status==="Fixed"&&n.stage<1) n.stage=1; if((h.status==="Attended"||h.status==="Waived by noticee")&&n.stage<2) n.stage=2; });
  // documents handed over at the hearing become a submission, so they are counted and dealt with in the order
  const docs=String(h.docsSubmitted||"").trim(); const ex=c.submissions.find(s=>s.atHearingId===h.id);
  if(docs&&h.status==="Attended"){ const sub=ex||{id:uid(),atHearingId:h.id,pages:null}; Object.assign(sub,{noticeeId:h.noticeeId,date:h.date,type:"Submission at hearing",summary:"Handed over at the personal hearing: "+docs}); if(!ex) c.submissions.push(sub); }
  else if(ex&&!docs) c.submissions=c.submissions.filter(s=>s!==ex);
  // adjourned or not attended with a next date: create the next hearing once
  if(h.nextDate&&h.status!=="Fixed"&&h.status!=="Attended"&&!(h.nextHearingId&&c.hearings.some(x=>x.id===h.nextHearingId))){
    const nh={id:uid(),noticeeId:h.noticeeId,letterDate:todayIso(),date:h.nextDate,time:h.nextTime||h.time||"",mode:h.mode||"Physical",venue:h.venue||"",status:"Fixed",sentVia:"",prevHearingId:h.id};
    c.hearings.push(nh); h.nextHearingId=nh.id;
    setTimeout(()=>toast("Next hearing fixed for "+fmtD(nh.date)+". Download the next-date letter from the Personal hearing tab.",5000),300);
  }
}

/* ---------------- PH Desk (section-wide) ---------------- */
const PH_FILTERS=[["","All pending noticees"],["notfixed","PH not fixed"],["outcome","Outcome not recorded"],["next","Adjourned / absent: next date needed"],["promised","Submission promised, overdue"],["fixed","PH fixed (upcoming)"],["heard","Heard"],["exparte","Not attended, 3+ opportunities"]];
function viewPH(){
  const cs=visibleCases(), P=phSummary(cs), f=state.phFilter||"", d=state.phDate||todayIso();
  const tile=(n,l,cls,key)=>'<div class="tile '+cls+'" onclick="state.phFilter=\''+key+'\';render()"><div class="n">'+n+'</div><div class="l">'+l+'</div></div>';
  const rows=P.rows.filter(r=>!f||(f==="next"?(r.st.key==="adjourned"||r.st.key==="absent"):r.st.key===f)).sort((a,b)=>({outcome:0,notfixed:1,adjourned:2,absent:2,promised:3,fixed:4,heard:5,waived:5,exparte:6}[a.st.key]-{outcome:0,notfixed:1,adjourned:2,absent:2,promised:3,fixed:4,heard:5,waived:5,exparte:6}[b.st.key])||((limitation(a.c).date||"9")).localeCompare(limitation(b.c).date||"9"));
  const day=[]; cs.forEach(c=>c.hearings.forEach(h=>{ if(h.date===d) day.push({c,h}); })); day.sort((a,b)=>(a.h.time||"").localeCompare(b.h.time||""));
  const act=(r)=>{ const st=r.st, cid=r.c.id;
    if(st.key==="outcome") return btn("Record outcome","recordOutcome('"+cid+"','"+st.h.id+"')","");
    if(["notfixed","adjourned","absent"].includes(st.key)) return btn("Fix PH","fixPH('"+cid+"','"+r.n.id+"')","");
    return btn("Open","go('#/case/"+cid+"/ph')"); };
  return H1("PH Desk",officerFilterHtml()+'<button class="btn sec" onclick="phRegisterCsv()">PH register (Excel)</button><button class="btn" onclick="fixPH()">Fix PH for many noticees</button>')+
  '<div class="tiles">'+tile(P.today.length,"Hearings today","blue","fixed")+tile(P.week.length,"Hearings in next 7 days","blue","fixed")+tile(P.outcome.length,"Outcome not recorded",P.outcome.length?"amber":"green","outcome")+tile(P.notFixed.length,"Noticees not yet given PH",P.notFixed.length?"red":"green","notfixed")+tile(P.nextNeeded.length,"Adjourned / absent: next date needed",P.nextNeeded.length?"amber":"green","next")+tile(P.promised.length,"Promised submissions overdue",P.promised.length?"amber":"green","promised")+'</div>'+
  '<div class="card"><div class="row"><h2 class="grow">Cause list</h2><input type="date" id="ph-date" value="'+d+'" style="width:auto">'+btn("Cause list (Word)","docCauseList()")+btn("All PH letters for this day (Word)","docLettersForDay()")+'</div>'+
  (day.length?'<table class="resp"><thead><tr><th>Time</th><th>SCN</th><th>Noticee</th><th>Mode / venue</th><th>Status</th><th></th></tr></thead><tbody>'+day.map(({c,h})=>'<tr><td data-l="Time" class="nw">'+esc(h.time||"–")+'</td><td data-l="SCN"><a href="#/case/'+c.id+'/ph">'+esc(c.scnNo||"(no number)")+'</a></td><td data-l="Noticee">'+esc(noticeeName(c,h.noticeeId))+'</td><td data-l="Mode">'+esc(h.mode||"")+(h.venue?" · "+esc(h.venue):"")+'</td><td data-l="Status">'+outcomeBadge(h)+'</td><td class="nw">'+btn("Record outcome","recordOutcome('"+c.id+"','"+h.id+"')")+'</td></tr>').join("")+'</tbody></table>':'<p class="muted small">No hearing on '+fmtD(d)+'.</p>')+'</div>'+
  '<div class="card"><div class="row"><h2 class="grow">Hearing status of every pending noticee</h2><select id="ph-filter" style="width:auto">'+PH_FILTERS.map(([k,l])=>'<option value="'+k+'"'+(k===f?" selected":"")+'>'+l+'</option>').join("")+'</select></div>'+
  (rows.length?'<div class="small muted" style="margin:6px 0">'+rows.length+' noticee(s)</div><table class="resp"><thead><tr><th>SCN</th><th>Noticee</th><th>PH status</th><th class="num">Chances given</th><th class="num">Adjourned at request</th><th>Limitation</th><th></th></tr></thead><tbody>'+rows.map(r=>'<tr><td data-l="SCN"><a href="#/case/'+r.c.id+'/ph"><b>'+esc(r.c.scnNo||"(no number)")+'</b></a><br><span class="small muted">'+esc(r.c.officer||"")+'</span></td><td data-l="Noticee">'+esc(r.n.name)+'<br><span class="small muted">'+esc(r.n.role||"")+'</span></td><td data-l="PH status">'+phBadge(r.st)+'</td><td data-l="Chances given" class="num">'+r.st.opp+'</td><td data-l="Adjourned at request" class="num">'+r.st.adj+' of 3</td><td data-l="Limitation">'+fmtD(limitation(r.c).date)+'<br>'+ragBadge(r.c)+'</td><td class="nw">'+act(r)+'</td></tr>').join("")+'</tbody></table>':'<p class="muted small">Nothing in this list.</p>')+'</div>';
}

/* ---------------- personal hearing tab of a case ---------------- */
function viewCasePH(c){
  const cid=c.id, hs=c.hearings.slice().sort((a,b)=>((b.date||"")+(b.time||"")).localeCompare((a.date||"")+(a.time||"")));
  const line=h=>'<div class="small" style="padding:3px 0;border-top:1px dashed var(--line)"><b>'+fmtD(h.date)+(h.time?" "+esc(h.time):"")+'</b> '+outcomeBadge(h)+(h.noticeeId==="ALL"?' <span class="muted">(all noticees)</span>':'')+
    (h.letterDate?' <span class="muted">· letter '+fmtD(h.letterDate)+(h.sentVia?" by "+esc(h.sentVia):"")+(h.deliveredOn?", delivered "+fmtD(h.deliveredOn):"")+'</span>':'')+
    (h.attendees?'<div>Appeared: '+esc(h.attendees)+'</div>':'')+(h.adjReason?'<div>Reason: '+esc(h.adjReason)+'</div>':'')+
    (phPoints(h).length?'<div>Points: '+phPoints(h).map(p=>esc((p.para?"["+p.para+"] ":"")+p.text)).join(" · ")+'</div>':'')+
    (h.docsSubmitted?'<div>Handed over: '+esc(h.docsSubmitted)+'</div>':'')+
    (h.promisedBy?'<div>Promised by '+fmtD(h.promisedBy)+(h.promisedWhat?": "+esc(h.promisedWhat):"")+' '+(promiseMet(c,h)?'<span class="badge b-green">received</span>':h.promisedBy<todayIso()?'<span class="badge b-red">overdue</span>':'<span class="badge b-grey">awaited</span>')+'</div>':'')+'</div>';
  return '<div class="row" style="margin-bottom:8px"><span class="grow muted small">Each noticee gets its own hearing record, so attendance, adjournments and submissions are tracked person by person. A hearing marked "All noticees" counts for everyone.</span>'+
    btn("Fix PH for all noticees","fixPH('"+cid+"')","")+btn("+ Add hearing","editSub('"+cid+"','hearings','hearing',null,'Hearing')")+btn("PH history (Word)","docPHHistory('"+cid+"')")+'</div>'+
    (c.noticees.length?c.noticees.map(n=>{ const st=phStatus(c,n); return '<div class="list-card"><div class="row"><b class="grow">'+esc(n.name)+' <span class="muted small">'+esc(n.role||"")+'</span></b>'+phBadge(st)+'</div><div class="small muted">Chances given: '+st.opp+' · Adjourned at request: '+st.adj+' of 3 (s.75(5))'+(n.representative?" · Representative: "+esc(n.representative):"")+'</div>'+
      (st.hs.length?st.hs.map(line).join(""):'<div class="small chk-warn" style="margin-top:4px">No hearing fixed yet. Section 75(4) requires an opportunity of hearing before an adverse order.</div>')+
      '<div class="row" style="margin-top:6px">'+(st.key==="outcome"?btn("Record outcome","recordOutcome('"+cid+"','"+st.h.id+"')",""):'')+(["notfixed","adjourned","absent"].includes(st.key)?btn("Fix PH","fixPH('"+cid+"','"+n.id+"')",""):'')+'</div></div>'; }).join(""):'<div class="card muted">Add the noticees first.</div>')+
    '<h3>All hearing entries</h3>'+
    (hs.length?hs.map(h=>'<div class="list-card"><div class="row"><b class="grow click" onclick="editSub(\''+cid+'\',\'hearings\',\'hearing\',\''+h.id+'\',\'Hearing\')">'+fmtD(h.date)+(h.time?" · "+esc(h.time):"")+' · '+esc(noticeeName(c,h.noticeeId))+'</b>'+outcomeBadge(h)+'</div><div class="small muted">'+esc(h.mode||"")+(h.venue?" · "+esc(h.venue):"")+(h.letterDate?" · PH letter dated "+fmtD(h.letterDate):"")+(h.sentVia?" · sent by "+esc(h.sentVia):"")+(h.dispatchRef?" ("+esc(h.dispatchRef)+")":"")+(h.attendees?" · Appeared: "+esc(h.attendees):"")+(h.recordSigned?" · record signed":"")+'</div>'+(h.notes?'<div class="small pre" style="margin-top:4px">'+esc(h.notes)+'</div>':'')+
      '<div class="row" style="margin-top:6px">'+btn("Record outcome","recordOutcome('"+cid+"','"+h.id+"')")+btn("PH letter (Word)","docLetter('"+cid+"','ph','"+h.id+"')")+(h.prevHearingId?btn("Next-date letter (Word)","docLetter('"+cid+"','adj','"+h.id+"')"):'')+btn("Record of PH (Word)","docLetter('"+cid+"','phrec','"+h.id+"')")+btn("Email / SMS text","phIntimation('"+cid+"','"+h.id+"')")+btn("Edit","editSub('"+cid+"','hearings','hearing','"+h.id+"','Hearing')")+'</div></div>').join(""):'<div class="card muted">No hearing recorded. Use "Fix PH for all noticees" to fix hearings and make the letters in one go.</div>');
}

/* quick form to record what happened at a hearing */
SPEC.hearingOutcome=c=>SPEC.hearing(c).filter(f=>["status","attendees","adjReason","nextDate","nextTime","notes","pointsText","docsSubmitted","promisedBy","promisedWhat","recordSigned"].includes(f.k));
function recordOutcome(cid,hid){ editSub(cid,"hearings","hearingOutcome",hid,"Hearing outcome"); }

/* ---------------- fix PH for many noticees at once ---------------- */
function fixPH(onlyCase,onlyNoticee){
  const cases=onlyCase?[getCase(onlyCase)]:visibleCases().filter(c=>!isDisposed(c)&&!inCallBook(c));
  const cand=[]; cases.forEach(c=>c.noticees.forEach(n=>{ if(n.stage>=ORDER_STAGE) return; const st=phStatus(c,n); cand.push({c,n,st,on:onlyNoticee?n.id===onlyNoticee:onlyCase?true:["notfixed","adjourned","absent"].includes(st.key)}); }));
  if(!cand.length){ alert(onlyCase?"Add the noticees first.":"No pending noticee found."); return; }
  const off=S().officers;
  const bg=modal('<h2>Fix personal hearing</h2><p class="small muted">Tick the noticees. Each ticked noticee gets its own hearing entry and its own PH letter, so you can track each one separately.</p>'+
    '<div class="grid2"><div><label class="f">Hearing date</label><input type="date" id="fx-date" value="'+addDays(todayIso(),15)+'"></div><div><label class="f">Time of the first hearing</label><input type="text" id="fx-time" value="11:00"></div>'+
    '<div><label class="f">Minutes between cases (0 = all at the same time)</label><input type="text" id="fx-gap" value="'+(onlyCase?0:30)+'"></div><div><label class="f">PH letter date</label><input type="date" id="fx-letter" value="'+todayIso()+'"></div>'+
    '<div><label class="f">Mode</label><select id="fx-mode"><option>Physical</option><option>Virtual</option></select></div><div><label class="f">Venue / link</label><input type="text" id="fx-venue" placeholder="Office chamber / video link"></div>'+
    '<div><label class="f">Letter will be sent by</label><select id="fx-via">'+PH_SENT_VIA.map(v=>'<option>'+esc(v)+'</option>').join("")+'</select></div><div><label class="f">&nbsp;</label><label class="small"><input type="checkbox" id="fx-same" checked> Noticees of the same SCN at the same time</label></div></div>'+
    '<h3>Noticees ('+cand.length+')</h3><div class="xlist" style="max-height:340px">'+cand.map((x,i)=>'<label class="xrow"><input type="checkbox" class="fx-n" value="'+i+'"'+(x.on?" checked":"")+'> <b>'+esc(x.c.scnNo||"(no number)")+'</b> · '+esc(x.n.name)+' '+phBadge(x.st)+(off.length&&x.c.officer?' <span class="small muted">'+esc(x.c.officer)+'</span>':'')+'</label>').join("")+'</div>'+
    '<div class="row" style="margin-top:10px"><button class="btn sec sm" type="button" id="fx-all">Tick all</button><button class="btn sec sm" type="button" id="fx-none">Untick all</button></div>'+
    '<div class="row" style="margin-top:14px"><button class="btn" id="fx-go">Fix hearings</button><button class="btn sec" data-x>Cancel</button></div>',true);
  bg.querySelector("#fx-all").onclick=()=>bg.querySelectorAll(".fx-n").forEach(x=>x.checked=true);
  bg.querySelector("#fx-none").onclick=()=>bg.querySelectorAll(".fx-n").forEach(x=>x.checked=false);
  bg.querySelector("#fx-go").onclick=async()=>{
    const v=id=>bg.querySelector(id).value.trim(); const date=v("#fx-date"); if(!date){ alert("Choose the hearing date."); return; }
    const picked=Array.from(bg.querySelectorAll(".fx-n:checked")).map(x=>cand[+x.value]); if(!picked.length){ alert("Tick at least one noticee."); return; }
    if(date<todayIso()&&!confirm("The hearing date is in the past. Continue?")) return;
    const gap=num(v("#fx-gap"))||0, same=bg.querySelector("#fx-same").checked; let time=v("#fx-time"); bg.remove();
    const byCase={}; picked.forEach(x=>(byCase[x.c.id]=byCase[x.c.id]||[]).push(x));
    const made=[]; let first=true;
    for(const id of Object.keys(byCase)){
      const c=clone(getCase(id)); const names=[];
      byCase[id].forEach((x,k)=>{ if(!first&&(!same||k>0)) time=addMin(time,gap); first=false;
        const h={id:uid(),noticeeId:x.n.id,letterDate:v("#fx-letter")||todayIso(),date,time,mode:v("#fx-mode"),venue:v("#fx-venue"),sentVia:v("#fx-via"),status:"Fixed"};
        const prev=hearingsFor(c,x.n.id).filter(p=>p.status!=="Fixed").pop(); if(prev&&/Adjourned|Not attended/.test(prev.status)&&!prev.nextHearingId){ prev.nextHearingId=h.id; h.prevHearingId=prev.id; }
        c.hearings.push(h); phAfterSave(c,h); made.push({cid:id,hid:h.id}); names.push(x.n.name); });
      await saveCase(c,"Fixed personal hearing on "+fmtD(date)+" for "+names.join(", "),true);
    }
    render();
    const m=modal('<h2>'+made.length+' hearing(s) fixed for '+fmtD(date)+'</h2><p class="small">Make the letters now. Each noticee gets its own page; hearings that follow an adjournment get the next-date letter.</p><div class="row"><button class="btn" id="fx-letters">All PH letters (one Word file)</button><button class="btn sec" id="fx-cl">Cause list for '+fmtD(date)+'</button><button class="btn sec" data-x>Close</button></div>');
    m.querySelector("#fx-letters").onclick=()=>docLettersFor(made,"PH letters "+date);
    m.querySelector("#fx-cl").onclick=()=>{ state.phDate=date; docCauseList(date); };
  };
}

/* ---------------- letters and lists ---------------- */
function letterBlocks(c,kind,h,nid){
  const targets=nid?c.noticees.filter(n=>n.id===nid):h&&h.noticeeId!=="ALL"?c.noticees.filter(n=>n.id===h.noticeeId):c.noticees;
  const B=[]; targets.forEach((n,i)=>{ if(i) B.push({pagebreak:true}); B.push(...DocX.fromTemplate(S().templates[kind],varsFor(c,n,h),phBlocksFor(c,n,h))); }); return B;
}
function docLettersFor(items,name){
  const B=[]; items.forEach(({cid,hid})=>{ const c=getCase(cid), h=c&&c.hearings.find(x=>x.id===hid); if(!h) return; const kind=h.prevHearingId?"adj":"ph"; const b=letterBlocks(c,kind,h); if(!b.length) return; if(B.length) B.push({pagebreak:true}); B.push(...b); });
  if(!B.length){ alert("No letters to make."); return; } saveDocx(name,B);
}
function docLettersForDay(){ const d=($("#ph-date")||{}).value||todayIso(); const items=[]; visibleCases().forEach(c=>c.hearings.forEach(h=>{ if(h.date===d&&h.status==="Fixed") items.push({cid:c.id,hid:h.id}); })); docLettersFor(items,"PH letters "+d); }
function docCauseList(date){
  const d=date||($("#ph-date")||{}).value||todayIso(); const list=[]; visibleCases().forEach(c=>c.hearings.forEach(h=>{ if(h.date===d) list.push({c,h}); }));
  list.sort((a,b)=>(a.h.time||"").localeCompare(b.h.time||""));
  const B=[]; String(S().officeName).split("\n").forEach(l=>B.push({p:l,align:"center",bold:true,after:0})); B.push({p:"CAUSE LIST OF PERSONAL HEARINGS – "+fmtD(d)+" ("+new Date(isoToUTC(d)).toLocaleDateString("en-IN",{weekday:"long",timeZone:"UTC"})+")",align:"center",bold:true,before:120});
  B.push({table:[["No.","Time","SCN no. / date","Noticee","Representative","Mode / venue","Officer","Outcome"]].concat(list.map(({c,h},i)=>{ const ns=h.noticeeId==="ALL"?c.noticees:c.noticees.filter(n=>n.id===h.noticeeId); return [String(i+1),h.time||"",(c.scnNo||"")+"\n"+fmtD(c.scnDate),ns.map(n=>n.name).join("; "),ns.map(n=>n.representative).filter(Boolean).join("; "),(h.mode||"")+(h.venue?"\n"+h.venue:""),c.officer||"",h.status==="Fixed"?"":h.status]; })),widths:[5,8,16,20,14,14,11,12],header:true,size:9});
  if(!list.length) B.push({p:"No hearing is fixed for this date."});
  saveDocx("Cause list "+d,B);
}
function phRegisterCsv(){
  const head=["SCN no","SCN date","Officer","Noticee","PH letter date","Sent by","Dispatch proof","Delivered on","Hearing date","Time","Mode","Venue","Outcome","Who appeared","Adjournment reason","Points raised","Documents handed over","Promised by","Promised what","Promise status","Record signed"];
  const rows=[head]; visibleCases().forEach(c=>hearingsFor(c,"ALL").forEach(h=>rows.push([c.scnNo,c.scnDate,c.officer,noticeeName(c,h.noticeeId),h.letterDate,h.sentVia,h.dispatchRef,h.deliveredOn,h.date,h.time,h.mode,h.venue,h.status,h.attendees,h.adjReason,phPoints(h).map(p=>(p.para?"["+p.para+"] ":"")+p.text).join(" | "),h.docsSubmitted,h.promisedBy,h.promisedWhat,h.promisedBy?(promiseMet(c,h)?"Received":"Awaited"):"",h.recordSigned?"Yes":""])));
  downloadText("ph-register-"+todayIso()+".csv","﻿"+rows.map(r=>r.map(v=>'"'+String(v==null?"":v).replace(/"/g,'""')+'"').join(",")).join("\r\n"),"text/csv");
}
function phIntimation(cid,hid){
  const c=getCase(cid), h=c.hearings.find(x=>x.id===hid); const ns=h.noticeeId==="ALL"?c.noticees:c.noticees.filter(n=>n.id===h.noticeeId);
  const txt="Personal hearing: Show Cause Notice No. "+(c.scnNo||"")+" dated "+fmtD(c.scnDate)+". The personal hearing is fixed on "+fmtD(h.date)+(h.time?" at "+h.time:"")+(h.mode==="Virtual"?" by video conference"+(h.venue?" ("+h.venue+")":""):" at "+(h.venue||"this office"))+". You may appear in person or through an authorised representative and produce any further submissions. The formal letter dated "+fmtD(h.letterDate)+" follows. – "+String(S().officeName).split("\n")[0];
  const subj="Personal hearing on "+fmtD(h.date)+" – SCN No. "+(c.scnNo||"");
  const bg=modal('<h2>Email / SMS text</h2><p class="small muted">An informal reminder to go with the PH letter. The letter remains the formal notice.</p><textarea id="pi-t" rows="7" style="width:100%">'+esc(txt)+'</textarea><div class="row" style="margin-top:8px"><button class="btn sec sm" id="pi-copy">Copy text</button>'+ns.map(n=>(n.email?'<a class="btn sec sm" href="mailto:'+encodeURIComponent(n.email)+'?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(txt)+'">Email '+esc(n.name)+'</a>':'')+(n.phone?'<a class="btn sec sm" href="sms:'+encodeURIComponent(n.phone)+'?body='+encodeURIComponent(txt)+'">SMS '+esc(n.name)+'</a>':'')).join("")+'<button class="btn sec sm" data-x>Close</button></div>'+(ns.some(n=>n.email||n.phone)?'':'<p class="small muted">Add the email or phone on the Noticees tab to send from here.</p>'));
  bg.querySelector("#pi-copy").onclick=async()=>{ const t=bg.querySelector("#pi-t"); try{ await navigator.clipboard.writeText(t.value); toast("Copied"); }catch(e){ t.select(); document.execCommand("copy"); toast("Copied"); } };
}

/* ---------------- points raised at a hearing ---------------- */
function lcFirst(t){ t=String(t||"").trim(); return /^[A-Z][a-z]/.test(t)?t.charAt(0).toLowerCase()+t.slice(1):t; }
const PARA_RE=/^\s*(?:\[\s*([^\]]+?)\s*\]|para(?:graph)?\s+([0-9][\w.()]*)\s*[:\-–])\s*/i;
function normPara(p){ return String(p||"").toLowerCase().replace(/^para(graph)?\s*/,"").replace(/\s+/g,"").replace(/\.$/,""); }
function phPoints(h){ return String(h.pointsText||"").split(/\n+/).map(l=>l.trim()).filter(Boolean).map(l=>{ const m=l.match(PARA_RE); return m?{para:(m[1]||m[2]).replace(/^para(graph)?\s*/i,""),text:l.replace(PARA_RE,"").trim()}:{para:"",text:l.replace(/^[-•*]\s*/,"")}; }).filter(p=>p.text); }
function phPointsFor(c,scnPara){ const k=normPara(scnPara); if(!k) return []; const out=[]; hearingsFor(c,"ALL").forEach(h=>phPoints(h).forEach(p=>{ if(normPara(p.para)===k) out.push({h,text:p.text}); })); return out; }
function phPointsPickerHtml(c){
  if(!c.hearings.some(h=>phPoints(h).length)) return "";
  return '<div style="margin-top:10px"><label class="f">Bring in what was said at the personal hearing (goes into "Noticee\'s reply on this point")</label><div class="row"><button type="button" class="btn sec sm" onclick="insertPhPoints(\''+c.id+'\',false)">Points linked to this para</button><button type="button" class="btn sec sm" onclick="insertPhPoints(\''+c.id+'\',true)">All points from the hearings</button></div></div>';
}
function insertPhPoints(cid,all){
  const c=getCase(cid), form=document.querySelector("form.modal"); if(!form) return; const ta=form.querySelector('textarea[name="replyText"]'); const para=(form.elements.scnPara||{}).value||"";
  let pts=all?[].concat(...hearingsFor(c,"ALL").map(h=>phPoints(h).map(p=>({h,text:p.text})))):phPointsFor(c,para);
  if(!pts.length){ toast(all?"No points recorded at any hearing.":"No hearing point is linked to para "+(para||"(blank)")+". Start a point with ["+(para||"4.1")+"] in the hearing record to link it.",4500); return; }
  const by={}; pts.forEach(p=>(by[p.h.date||""]=by[p.h.date||""]||[]).push(p.text));
  const txt=Object.keys(by).sort().map(d=>"At the personal hearing on "+fmtD(d)+", it was submitted that "+by[d].map(t=>lcFirst(t).replace(/\.$/,"")).join("; ")+".").join("\n");
  if(ta.value.includes(txt)){ toast("Already inserted."); return; }
  ta.value=(ta.value.trim()?ta.value.trim()+"\n\n":"")+txt; toast("Inserted. Edit the wording as needed.");
}

/* ---------------- PH history: the paragraphs that go into the order ---------------- */
function listDates(ds){ ds=ds.filter(Boolean); return ds.length<=1?(ds[0]||""):ds.slice(0,-1).join(", ")+" and "+ds[ds.length-1]; }
function phNarrative(c){
  const out=[], t=todayIso();
  const groups=(c.noticees.length<=1||c.hearings.every(h=>h.noticeeId==="ALL"))?[{nid:"ALL",who:c.noticees.length>1?"the noticees":"the noticee",Who:c.noticees.length>1?"The noticees":"The noticee",plural:c.noticees.length>1}]:c.noticees.map(n=>({nid:n.id,who:n.name,Who:n.name,plural:false}));
  groups.forEach(g=>{
    const hs=g.nid==="ALL"?hearingsFor(c,"ALL"):hearingsFor(c,g.nid);
    if(!hs.length){ out.push("[No personal hearing is recorded for "+g.who+". Section 75(4) of the CGST Act, 2017 requires an opportunity of hearing where requested or where an adverse decision is contemplated.]"); return; }
    const given=hs.filter(h=>h.status!=="Fixed"||(h.date&&h.date>=t));
    out.push("In terms of Section 75(4) of the CGST Act, 2017, "+(g.plural?"the noticees were":g.who+" was")+" given an opportunity of personal hearing on "+listDates(given.map(h=>fmtD(h.date)+(h.letterDate?" (letter dated "+fmtD(h.letterDate)+(h.sentVia?", sent by "+h.sentVia.toLowerCase():"")+")":"")))+".");
    let adjK=0; const linked=[];
    hs.forEach(h=>{
      const on="On "+fmtD(h.date)+", ", forWhom=(g.nid==="ALL"&&h.noticeeId!=="ALL"&&c.noticees.length>1)?" ("+noticeeName(c,h.noticeeId)+")":"";
      const pts=phPoints(h), free=pts.filter(p=>!p.para); pts.filter(p=>p.para).forEach(p=>linked.push(p));
      let s="";
      if(h.status==="Attended"){
        s=on+(h.attendees||g.who)+forWhom+" appeared"+(h.mode==="Virtual"?" through video conference":"")+" for the hearing";
        const said=String(h.notes||"").trim().replace(/\s+/g," ");
        s+=said?(/^(and|he|she|they|it|the|reiterat|submit|stat|request)/i.test(said)?" and "+said.replace(/^and\s+/i,""):". "+said):" and reiterated the written submissions";
        if(!/[.!?]$/.test(s)) s+=".";
        if(free.length) s+=" "+(free.length===1?"It was submitted that "+lcFirst(free[0].text).replace(/\.$/,"")+".":"The following submissions were made: "+free.map((p,i)=>"("+["i","ii","iii","iv","v","vi","vii","viii","ix","x"][i]+") "+p.text.replace(/\.$/,"")).join("; ")+".");
        if(h.docsSubmitted) s+=" Copies of "+h.docsSubmitted.replace(/\.$/,"")+" were handed over during the hearing.";
        if(h.promisedBy){ s+=" Time was sought till "+fmtD(h.promisedBy)+" to file "+(h.promisedWhat?h.promisedWhat.replace(/\.$/,""):"additional submissions")+".";
          const got=c.submissions.filter(x=>(x.noticeeId===h.noticeeId||x.noticeeId==="ALL"||h.noticeeId==="ALL")&&x.date&&x.date>=h.date&&x.atHearingId!==h.id).sort((a,b)=>a.date.localeCompare(b.date))[0];
          s+=got?" The additional submission was received on "+fmtD(got.date)+".":(h.promisedBy<t?" No further submission has been received till date.":""); }
      } else if(h.status==="Adjourned at noticee's request"){ adjK++; s=on+g.who+forWhom+" sought an adjournment"+(h.adjReason?" on the ground that "+h.adjReason.replace(/\.$/,""):"")+", which was granted (adjournment "+adjK+" of the three permissible under Section 75(5))."; }
      else if(h.status==="Adjourned by department") s="The hearing fixed on "+fmtD(h.date)+" was rescheduled"+(h.adjReason?" as "+h.adjReason.replace(/\.$/,""):" for administrative reasons")+".";
      else if(h.status==="Not attended") s=on+"no one appeared on behalf of "+g.who+forWhom+", and no request for adjournment was received.";
      else if(h.status==="Waived by noticee") s=g.Who+forWhom+(h.notes?" "+h.notes.replace(/\s+/g," ").replace(/\.$/,""):" waived the personal hearing in writing")+".";
      else if(h.status==="Fixed") s=h.date&&h.date<t?"[Record the outcome of the hearing fixed on "+fmtD(h.date)+".]":"A further hearing is fixed on "+fmtD(h.date)+". [Record its outcome before finalising the order.]";
      if(s) out.push(s);
    });
    if(linked.length) out.push("The submissions made at the hearing on specific allegations are dealt with under those allegations in the discussion below.");
    const heard=hs.some(h=>h.status==="Attended"||h.status==="Waived by noticee"), last=hs[hs.length-1];
    if(!heard&&last&&(last.status==="Not attended"||/^Adjourned/.test(last.status))){ const opp=hs.filter(h=>h.date&&h.date<=t&&PH_DONE_STATUSES.includes(h.status)).length;
      out.push("Thus, "+(g.plural?"the noticees were":g.who+" was")+" given "+(opp===1?"an opportunity":["","one","two","three","four","five","six"][opp]?(["","one","two","three","four","five","six"][opp]+" opportunities"):opp+" opportunities")+" of personal hearing but did not avail "+(opp===1?"it":"them")+". The principles of natural justice having been complied with, I proceed to decide the case on the basis of the records available. [Confirm that enough opportunities were given before proceeding ex parte.]"); }
  });
  return out;
}
function phOrderParas(c){ const t=String(c.phOrderText||"").trim(); return t?t.split(/\n\s*\n/).map(x=>x.replace(/\s*\n\s*/g," ").trim()).filter(Boolean):phNarrative(c); }
function phOrderCard(c){
  const cid=c.id, paras=phOrderParas(c), custom=!!String(c.phOrderText||"").trim();
  return '<div class="card"><div class="row"><h2 class="grow">Personal hearing history for the order</h2>'+(custom?'<span class="badge b-amber">wording edited by hand</span>':'<span class="badge b-green">built from the hearing record</span>')+'</div>'+
  '<p class="small muted">These paragraphs go into the "Personal hearing" part of the draft order. Points that start with an SCN para, e.g. [4.1], also appear under that allegation in the findings.</p>'+
  '<ol class="small" style="padding-left:20px">'+paras.map(p=>'<li style="margin:4px 0">'+esc(p)+'</li>').join("")+'</ol>'+
  '<div class="row">'+btn("Edit wording for the order","editPhOrderText('"+cid+"')")+(custom?btn("Rebuild from the hearing record","resetPhOrderText('"+cid+"')"):'')+btn("Copy text","copyPhHistory('"+cid+"')")+btn("PH history (Word)","docPHHistory('"+cid+"')")+'</div>'+
  (custom?'<p class="small chk-warn">The edited wording is used as it is. If you record more hearings, press "Rebuild" (and re-edit) so the order is complete.</p>':'')+'</div>';
}
function editPhOrderText(cid){ const c=clone(getCase(cid)); const v={phOrderText:String(c.phOrderText||"").trim()||phNarrative(c).join("\n\n")};
  openForm("Personal hearing paragraphs for the order",[{k:"phOrderText",label:"One paragraph per block; leave a blank line between paragraphs",type:"textarea",rows:16}],v,async o=>{ c.phOrderText=o.phOrderText; await saveCase(c,"Edited the personal hearing paragraphs for the order"); },{wide:true}); }
async function resetPhOrderText(cid){ if(!confirm("Discard the edited wording and rebuild the paragraphs from the hearing record?")) return; const c=clone(getCase(cid)); c.phOrderText=""; await saveCase(c,"Rebuilt the personal hearing paragraphs from the hearing record"); }
async function copyPhHistory(cid){ const t=phOrderParas(getCase(cid)).join("\n\n"); try{ await navigator.clipboard.writeText(t); toast("Copied. Paste it into your order."); }catch(e){ const m=modal('<h2>PH history</h2><textarea style="width:100%;height:50vh">'+esc(t)+'</textarea><div style="margin-top:8px"><button class="btn sec" data-x>Close</button></div>',true); m.querySelector("textarea").select(); } }
function docPHHistory(cid){
  const c=getCase(cid), B=[], P=(t,o)=>B.push(Object.assign({p:t},o||{}));
  P("PERSONAL HEARING HISTORY",{align:"center",bold:true}); P("Show Cause Notice No. "+(c.scnNo||"")+" dated "+fmtD(c.scnDate)+(c.din?" (DIN "+c.din+")":""),{align:"center"});
  c.noticees.forEach(n=>{ const st=phStatus(c,n); P(n.name+" – "+st.label+" · chances given "+st.opp+" · adjourned at request "+st.adj+" of 3",{bold:true,before:120,keepNext:true});
    const hs=st.hs; if(!hs.length){ P("No hearing fixed.",{size:10}); return; }
    B.push({table:[["Hearing","PH letter / dispatch","Outcome","Who appeared / reason","Points, documents, promises"]].concat(hs.map(h=>[fmtD(h.date)+(h.time?"\n"+h.time:"")+"\n"+(h.mode||"")+(h.noticeeId==="ALL"?"\n(all noticees)":""),(h.letterDate?fmtD(h.letterDate):"")+(h.sentVia?"\n"+h.sentVia:"")+(h.dispatchRef?"\n"+h.dispatchRef:"")+(h.deliveredOn?"\nDelivered "+fmtD(h.deliveredOn):""),h.status+(h.recordSigned?"\n(record signed)":""),[h.attendees,h.adjReason].filter(Boolean).join("\n"),[phPoints(h).map(p=>"• "+(p.para?"["+p.para+"] ":"")+p.text).join("\n"),h.docsSubmitted?"Handed over: "+h.docsSubmitted:"",h.promisedBy?"Promised by "+fmtD(h.promisedBy)+(h.promisedWhat?": "+h.promisedWhat:"")+" – "+(promiseMet(c,h)?"received":"not received"):""].filter(Boolean).join("\n")])),widths:[14,18,16,20,32],header:true,size:9}); });
  P("Paragraphs for the order",{bold:true,before:200,keepNext:true}); phOrderParas(c).forEach((t,i)=>P((i+1)+". "+t));
  saveDocx("PH history - "+(c.scnNo||"SCN"),B);
}

/* values for the Record of PH template */
function phBlocksFor(c,n,h){
  const v=phVars(c,n,h); const one=k=>()=>v[k]?String(v[k]).split("\n").map(l=>({p:l,after:60})):[];
  return {ph_points:one("ph_points"),ph_docs:one("ph_docs"),ph_promise:one("ph_promise")};
}
function phVars(c,n,h){
  if(!h) return {ph_points:"",ph_docs:"",ph_promise:"",ph_sent_via:"",adj_reason:"",ph_opportunities:""};
  const subs=c.submissions.filter(s=>s.noticeeId===(n||{}).id||s.noticeeId==="ALL"); const pts=phPoints(h);
  return {ph_points:pts.length?"The following submissions were made at the hearing:\n"+pts.map((p,i)=>"("+(i+1)+") "+(p.para?"On SCN para "+p.para+": ":"")+p.text).join("\n"):(h.status==="Attended"?"The noticee / authorised representative reiterated the written submissions"+(subs.length?" dated "+subs.map(s=>fmtD(s.date)).join(", "):"")+" and requested that the proceedings be dropped. [Edit this paragraph to record what was actually said.]":""),
    ph_docs:h.docsSubmitted?"Documents handed over at the hearing: "+h.docsSubmitted:"",
    ph_promise:h.promisedBy?"The noticee / authorised representative undertook to file "+(h.promisedWhat||"additional submissions")+" by "+fmtD(h.promisedBy)+".":"",
    ph_sent_via:h.sentVia||"",adj_reason:h.adjReason||"",ph_opportunities:n?String(phOpportunities(c,n.id)):""};
}

/* ---------------- in-app help ---------------- */
function viewHelp(){
  const sec=(t,items)=>'<div class="card"><h2>'+t+'</h2><ol class="small" style="padding-left:20px;margin:0">'+items.map(i=>'<li style="margin:4px 0">'+i+'</li>').join("")+'</ol></div>';
  return H1("Help")+
  '<div class="card"><h2>What is new in version '+APP_VERSION+'</h2><ul class="small" style="padding-left:20px;margin:0">'+[
    "<b>PH Desk</b> (top menu): every pending noticee with its hearing status, today\'s cause list, outcomes still to record, noticees never given a hearing and promised submissions that are overdue.",
    "<b>Fix PH for many noticees</b> in one go: pick the date and first time, tick the noticees, and get all the PH letters in one Word file.",
    "<b>Record outcome</b> of a hearing in one small form: who appeared, what was said, points raised (linked to SCN paras), documents handed over, time sought, and the next date if adjourned.",
    "<b>PH history in the order</b>: the draft order now writes the personal hearing paragraphs from the record, and points linked to an SCN para appear under that allegation.",
    "Proof of dispatch of PH letters (speed post / email), Email / SMS reminder text, cause list in Word, PH register in Excel, and new checks for outcomes not recorded."].map(x=>'<li style="margin:4px 0">'+x+'</li>').join("")+'</ul></div>'+
  sec("Fix a personal hearing",["Open <b>PH Desk</b> → <b>Fix PH for many noticees</b> (or open a case → <b>Personal hearing</b> tab → <b>Fix PH for all noticees</b>).","Choose the date, the time of the first hearing and the gap between cases.","Tick the noticees. Each noticee gets its own hearing entry.","Press <b>Fix hearings</b>, then <b>All PH letters</b>. Sign and send the letters.","Open the hearing → <b>Edit</b> and enter how the letter was sent and the speed post number or email date."])+
  sec("On the day of the hearing",["PH Desk → <b>Cause list (Word)</b> for the day.","After each hearing press <b>Record outcome</b>.","Write each point raised on its own line. Start the line with the SCN para in brackets, e.g. <b>[4.1]</b>, to link it to that allegation.","If adjourned, enter the reason and the next date: the next hearing is created for you. Print the <b>Next-date letter</b>.","Print the <b>Record of PH (Word)</b> and have it signed."])+
  sec("Using the PH history in the order",["Case → <b>Para-wise</b> → edit an allegation → <b>Points linked to this para</b> brings the hearing points into the reply column.","Case → <b>Approval &amp; order</b>: check the <b>Personal hearing history</b> paragraphs. Edit the wording if needed.","Press <b>Draft Order-in-Original (Word)</b>. The hearing paragraphs and the points under each allegation are already in it."])+
  sec("Working without internet",["On the computer, the app never needs the internet: start it from the pen drive and work.","On the phone without the computer, open from the home-screen icon, <b>Open from pen drive</b>, work, then <b>Save to pen drive</b> before you unplug.","See the staff manual for the full steps."])+
  '<p class="small muted">Always read and correct every letter and draft order before signing. The tool drafts; the officer decides.</p>';
}
