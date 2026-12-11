/* Adjudication Desk – calendar, reports, library, data & backups, settings, sign-in, start-up. */
"use strict";
/* ---------------- calendar ---------------- */
function calendarEvents(days){
  const t=todayIso(), end=addDays(t,days), ev=[];
  visibleCases().forEach(c=>{
    c.hearings.forEach(h=>{ if(h.date&&h.date>=t&&h.date<=end&&h.status==="Fixed") ev.push({d:h.date,c,kind:"Hearing",text:(h.time?h.time+" · ":"")+noticeeName(c,h.noticeeId)+" ("+(h.mode||"")+")",cls:"b-blue",time:h.time});
      if(h.status==="Fixed"&&h.date&&h.date<t&&days<=90) ev.push({d:t,c,kind:"PH outcome to record",text:fmtD(h.date)+" · "+noticeeName(c,h.noticeeId),cls:"b-amber",noIcs:true});
      if(h.status==="Attended"&&h.promisedBy&&h.promisedBy>=t&&h.promisedBy<=end&&!promiseMet(c,h)) ev.push({d:h.promisedBy,c,kind:"Submission promised",text:noticeeName(c,h.noticeeId)+(h.promisedWhat?": "+h.promisedWhat:""),cls:"b-grey"}); });
    if(isDisposed(c)) return;
    c.noticees.forEach(n=>{ if(n.replyDue&&n.replyDue>=t&&n.replyDue<=end&&n.stage<3) ev.push({d:n.replyDue,c,kind:"Reply due",text:n.name,cls:"b-grey"}); });
    if(inCallBook(c)){ if(c.callBookReview&&c.callBookReview>=t&&c.callBookReview<=end) ev.push({d:c.callBookReview,c,kind:"Call book review",text:c.callBookReason||"",cls:"b-grey"}); return; }
    const L=limitation(c);
    if(L.target&&L.target>=t&&L.target<=end) ev.push({d:L.target,c,kind:"Internal target",text:"Order should be ready",cls:"b-amber"});
    if(L.date&&L.date>=t&&L.date<=end) ev.push({d:L.date,c,kind:"LIMITATION",text:"Last date to issue the order",cls:"b-red"});
    c.approvals.filter(a=>a.status==="Pending"&&a.submittedOn&&daysBetween(a.submittedOn,t)>=7).forEach(a=>ev.push({d:t,c,kind:"With approver",text:daysBetween(a.submittedOn,t)+" days with "+a.to,cls:"b-amber"}));
  });
  return ev.sort((a,b)=>a.d.localeCompare(b.d));
}
function viewCalendar(){
  const ev=calendarEvents(90); const groups={}; ev.forEach(e=>(groups[e.d]=groups[e.d]||[]).push(e));
  return H1("Next 90 days",officerFilterHtml())+
  '<div class="card"><div class="row"><span class="grow small">Put these dates in your phone or Outlook calendar. With privacy on, events show only the SCN number, not the noticee\'s name.</span><label class="small"><input type="checkbox" id="ics-private" checked> Privacy</label><button class="btn sm" onclick="exportIcs()">Export calendar (.ics)</button></div></div>'+
  (ev.length?Object.keys(groups).map(d=>'<div class="card"><h2>'+fmtD(d)+' <span class="muted small">'+new Date(isoToUTC(d)).toLocaleDateString("en-IN",{weekday:"long",timeZone:"UTC"})+(d===todayIso()?" · today":"")+'</span></h2>'+groups[d].map(e=>'<div class="row small" style="padding:3px 0"><span class="badge '+e.cls+'">'+e.kind+'</span><a href="#/case/'+e.c.id+'">'+esc(e.c.scnNo||"(no number)")+'</a><span>'+esc(e.text)+'</span></div>').join("")+'</div>').join(""):'<div class="card muted">Nothing scheduled in the next 90 days.</div>');
}
function exportIcs(){
  const priv=$("#ics-private").checked; const ev=calendarEvents(365).filter(e=>e.kind!=="With approver"&&!e.noIcs); const stamp=new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d+/,"");
  const ie=s=>String(s).replace(/\\/g,"\\\\").replace(/[,;]/g,m=>"\\"+m).replace(/\n/g,"\\n");
  let out="BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//AdjudicationDesk//EN\r\nCALSCALE:GREGORIAN\r\n";
  ev.forEach((e,i)=>{ const d=e.d.replace(/-/g,""); const s=e.kind+" · SCN "+(e.c.scnNo||"")+(priv?"":" · "+e.text);
    out+="BEGIN:VEVENT\r\nUID:"+e.c.id+"-"+e.kind.replace(/\W/g,"")+"-"+d+"@adjdesk\r\nDTSTAMP:"+stamp+"\r\n";
    const tm=(e.time||"").match(/^(\d{1,2})[:.](\d{2})$/);
    if(tm) out+="DTSTART:"+d+"T"+String(tm[1]).padStart(2,"0")+tm[2]+"00\r\nDURATION:PT1H\r\n"; else out+="DTSTART;VALUE=DATE:"+d+"\r\nDTEND;VALUE=DATE:"+addDays(e.d,1).replace(/-/g,"")+"\r\n";
    out+="SUMMARY:"+ie(s)+"\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:"+ie(s)+"\r\nTRIGGER:-P1D\r\nEND:VALARM\r\nEND:VEVENT\r\n"; });
  downloadText("adjudication-calendar.ics",out+"END:VCALENDAR\r\n","text/calendar");
}

/* ---------------- reports ---------------- */
function mpr(month){
  const start=month+"-01", end=addDays(addMonths(start,1),-1);
  const officers=[...new Set(state.db.cases.map(c=>c.officer||"(not assigned)"))].sort();
  const row=list=>{
    const pendingAt=d=>list.filter(c=>receivedOn(c)<d && !(isDisposed(c)&&disposedOn(c)&&disposedOn(c)<d));
    const opening=pendingAt(start), received=list.filter(c=>receivedOn(c)>=start&&receivedOn(c)<=end), disposed=list.filter(c=>isDisposed(c)&&disposedOn(c)&&disposedOn(c)>=start&&disposedOn(c)<=end);
    const closing=pendingAt(addDays(end,1));
    const age=c=>{ const m=daysBetween(c.scnDate||receivedOn(c),end)/30.4; return m<3?0:m<6?1:m<12?2:3; };
    const ages=[0,0,0,0]; closing.forEach(c=>ages[age(c)]++);
    return {opening:opening.length,received:received.length,disposed:disposed.length,closing:closing.length,callbook:closing.filter(inCallBook).length,ages,
      propClosing:sum(closing,c=>demandTotals(c).tax),confirmed:sum(disposed,c=>demandTotals(c).confTax),dropped:sum(disposed,c=>sum(c.demands.filter(d=>d.decision==="Dropped"),d=>d.tax)),
      barred:closing.filter(c=>{ const L=limitation(c); return L.date&&L.date<=end; }).length};
  };
  const rows=officers.map(o=>({name:o,r:row(state.db.cases.filter(c=>(c.officer||"(not assigned)")===o))}));
  return {start,end,rows,total:row(state.db.cases)};
}
function viewReports(){
  const m=state.reportMonth||todayIso().slice(0,7); const R=mpr(m);
  const tr=(n,r,b)=>'<tr'+(b?' class="tot"':'')+'><td data-l="Officer">'+(b?"<b>"+n+"</b>":esc(n))+'</td>'+[r.opening,r.received,r.disposed,r.closing,r.callbook].map((v,i)=>'<td class="num" data-l="'+["Opening","Received","Disposed","Closing","Of which call book"][i]+'">'+v+'</td>').join("")+r.ages.map((v,i)=>'<td class="num" data-l="'+["< 3 months","3–6 months","6–12 months","> 1 year"][i]+'">'+v+'</td>').join("")+'<td class="num" data-l="Tax in closing">'+inr(r.propClosing)+'</td><td class="num" data-l="Confirmed">'+inr(r.confirmed)+'</td><td class="num" data-l="Dropped">'+inr(r.dropped)+'</td></tr>';
  const returned=[]; state.db.cases.forEach(c=>c.approvals.filter(a=>a.status==="Returned with remarks"&&a.remarks).forEach(a=>returned.push({c,a})));
  return H1("Reports")+
  '<div class="card"><div class="row"><h2 class="grow">Monthly progress report</h2><input type="month" id="rep-month" value="'+m+'" style="width:auto">'+btn("Word","docMPR()")+btn("Excel (CSV)","csvMPR()")+'</div>'+
  '<p class="small muted">'+fmtD(R.start)+' to '+fmtD(R.end)+'. Opening = pending on the first day; received = received in the section during the month; disposed = all orders issued during the month. Age is counted from the SCN date.</p>'+
  '<div class="scrollx"><table class="resp"><thead><tr><th>Officer</th><th class="num">Opening</th><th class="num">Received</th><th class="num">Disposed</th><th class="num">Closing</th><th class="num">Call book</th><th class="num">&lt; 3 m</th><th class="num">3–6 m</th><th class="num">6–12 m</th><th class="num">&gt; 1 yr</th><th class="num">Tax in closing</th><th class="num">Confirmed</th><th class="num">Dropped</th></tr></thead><tbody>'+R.rows.map(x=>tr(x.name,x.r)).join("")+tr("Total",R.total,true)+'</tbody></table></div>'+
  (R.total.barred?'<p class="chk-error small">'+R.total.barred+' pending case(s) reach the limitation date by the end of this month.</p>':'')+'</div>'+
  '<div class="card"><div class="row"><h2 class="grow">Handover note</h2><select id="ho-officer" style="width:auto">'+[...new Set(state.db.cases.map(c=>c.officer).filter(Boolean))].map(o=>'<option>'+esc(o)+'</option>').join("")+'<option value="">All officers</option></select>'+btn("Make handover note (Word)","docHandover()")+'</div><p class="small muted">For a transfer or leave: every pending case of the officer with its stage, next date, limitation and open points.</p></div>'+
  '<div class="card"><h2>Remarks on files returned by approving officers</h2>'+(returned.length?'<p class="small muted">Recurring remarks are worth turning into a habit before the next draft goes up.</p>'+returned.sort((a,b)=>(b.a.decidedOn||"").localeCompare(a.a.decidedOn||"")).map(({c,a})=>'<div class="small" style="padding:4px 0;border-bottom:1px solid var(--line)"><a href="#/case/'+c.id+'/order">'+esc(c.scnNo)+'</a> · '+fmtD(a.decidedOn)+' · '+esc(a.to)+': '+esc(a.remarks)+'</div>').join(""):'<p class="muted small">None recorded.</p>')+'</div>';
}
function mprRows(){ const R=mpr(state.reportMonth||todayIso().slice(0,7)); const h=["Officer","Opening","Received","Disposed","Closing","Call book","< 3 months","3-6 months","6-12 months","> 1 year","Tax in closing (Rs)","Confirmed (Rs)","Dropped (Rs)"]; const f=(n,r)=>[n,r.opening,r.received,r.disposed,r.closing,r.callbook,...r.ages,Math.round(r.propClosing),Math.round(r.confirmed),Math.round(r.dropped)]; return {R,h,rows:R.rows.map(x=>f(x.name,x.r)).concat([f("Total",R.total)])}; }
function docMPR(){ const {R,h,rows}=mprRows(); const B=[{p:S().sectionName,align:"center",bold:true},{p:"Monthly progress report: "+fmtD(R.start)+" to "+fmtD(R.end),align:"center"},{table:[h].concat(rows.map(r=>r.map((v,i)=>i>=10?inrPlain(v):String(v)))),header:true,size:8}]; saveDocx("Monthly report "+R.start.slice(0,7),B); }
function csvMPR(){ const {R,h,rows}=mprRows(); downloadText("monthly-report-"+R.start.slice(0,7)+".csv","﻿"+[h].concat(rows).map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(",")).join("\r\n"),"text/csv"); }
function nextDate(c){ const t=todayIso(); const ds=[]; c.hearings.forEach(h=>{ if(h.status==="Fixed"&&h.date>=t) ds.push(h.date+" hearing"); }); c.noticees.forEach(n=>{ if(n.replyDue&&n.replyDue>=t&&n.stage<3) ds.push(n.replyDue+" reply due"); }); ds.sort(); return ds[0]?fmtD(ds[0].slice(0,10))+ds[0].slice(10):""; }
function docHandover(){
  const o=$("#ho-officer").value; const cs=state.db.cases.filter(c=>!isDisposed(c)&&(!o||c.officer===o)).sort((a,b)=>(limitation(a).date||"9").localeCompare(limitation(b).date||"9"));
  const B=[{p:"HANDOVER NOTE"+(o?" – "+o:""),align:"center",bold:true},{p:S().sectionName+" · prepared on "+fmtD(todayIso())+" · "+cs.length+" pending case(s)",align:"center"},
    {table:[["SCN / date","Noticee(s)","Tax proposed","Stage","Next date","Limitation","Open points"]].concat(cs.map(c=>[(c.scnNo||"")+"\n"+fmtD(c.scnDate),c.noticees.map(n=>n.name).join("; "),inrPlain(demandTotals(c).tax),STAGES[caseStage(c)]+(inCallBook(c)?" (call book)":""),nextDate(c),fmtD(limitation(c).date),checks(c).filter(x=>x.l!=="ok").map(x=>x.t).slice(0,4).join("\n")])),widths:[15,17,11,11,11,10,25],header:true,size:8}];
  saveDocx("Handover note "+(o||"section")+" "+todayIso(),B);
}

/* ---------------- library ---------------- */
const LIB_SPEC=()=>[{k:"type",label:"Type",type:"select",options:["Judgment","Circular","Notification","Instruction","Order of this section","Finding","Note"]},{k:"date",label:"Date",type:"date"},
  {k:"title",label:"Title / parties",full:true},{k:"citation",label:"Citation / number"},{k:"issuer",label:"Court / issued by"},
  {k:"tags",label:"Issues (tags)",full:true,ph:"fake ITC, s.16(2)(c), limitation"},{k:"summary",label:"Ratio / summary (what it decides)",type:"textarea",rows:6},
  {k:"link",label:"Link to the official source",full:true},{k:"verified",label:"Verified",type:"check",text:"I have checked this against an authentic source"}];
function viewLibrary(){
  const q=(state.libSearch||"").toLowerCase(), tf=state.libType||"";
  const L=state.db.library.filter(l=>(!tf||l.type===tf)&&(!q||[l.title,l.citation,l.tags,l.summary,l.issuer].join(" ").toLowerCase().includes(q))).sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  return H1("Library",btn("+ Add","editLib()",""))+
  '<div class="card"><div class="row"><input type="search" id="lib-q" placeholder="Search judgments, circulars, findings…" value="'+esc(state.libSearch||"")+'" style="flex:1;min-width:200px"><select id="lib-t" style="width:auto"><option value="">All types</option>'+["Judgment","Circular","Notification","Instruction","Order of this section","Finding","Note"].map(t=>'<option'+(t===tf?" selected":"")+'>'+t+'</option>').join("")+'</select></div><p class="small muted">Keep the judgments, circulars and earlier findings the section relies on. Insert them into findings from the Para-wise tab. Mark an entry verified only after checking it at an authentic source.</p></div>'+
  (L.length?L.map(l=>'<div class="list-card click" onclick="editLib(\''+l.id+'\')"><div class="row"><b class="grow">'+esc(l.title||"(untitled)")+'</b><span class="badge b-blue">'+esc(l.type)+'</span>'+(l.verified?'<span class="badge b-green">verified</span>':'<span class="badge b-amber">not verified</span>')+'</div><div class="small muted">'+esc([l.citation,l.issuer,l.date?fmtD(l.date):""].filter(Boolean).join(" · "))+(l.tags?" · "+esc(l.tags):"")+'</div>'+(l.summary?'<div class="small pre" style="margin-top:4px">'+esc(l.summary.slice(0,500))+(l.summary.length>500?"…":"")+'</div>':'')+(l.link?'<div class="small"><a href="'+esc(l.link)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">Open source</a></div>':'')+'</div>').join(""):'<div class="card muted">Nothing in the library yet.</div>');
}
function editLib(id){ const l=id?clone(state.db.library.find(x=>x.id===id)):{id:uid(),rev:0,type:"Judgment",verified:false,usedIn:[]}; openForm(id?"Edit library entry":"Add to library",LIB_SPEC(),l,async out=>{ await saveItem("library",out); },{wide:true,onDelete:id?async()=>{ const r=await state.store.deleteItem("library",id,l.rev||0); state.db.library=state.db.library.filter(x=>x.id!==id); if(r&&r.rev) state.db.rev=r.rev; render(); }:null}); }

/* ---------------- more (phone menu) ---------------- */
function viewMore(){ return H1("More")+'<div class="card">'+[["reports","Reports: monthly progress, handover note"],["library","Library of judgments, circulars and findings"],["data","Data, phone, backups and password"],["settings","Settings, templates and rules"],["help","Help and what is new"]].map(([k,l])=>'<div style="padding:10px 0;border-bottom:1px solid var(--line)"><a href="#/'+k+'">'+l+'</a></div>').join("")+'</div>'; }

/* ---------------- data, phone, backups ---------------- */
function viewData(){
  const isServer=state.store===ServerStore; let h=H1("Data & phone");
  if(isServer){
    const urls=(state.status&&state.status.urls)||[];
    h+='<div class="card"><h2>Use this on your phone (same Wi-Fi)</h2>'+(urls.length?'<p class="small">Scan this with the phone camera, or type the address in Safari or Chrome. Then Share → <b>Add to Home Screen</b>.</p><div class="row" style="align-items:flex-start"><div class="qr" id="qr"></div><div>'+urls.map(u=>'<div style="font-size:18px;font-weight:700;margin:4px 0">'+esc(u)+'</div>').join("")+'<p class="small muted">If the phone cannot open it, the Wi-Fi may block devices from seeing each other. Turn on the phone\'s hotspot, connect this computer to it and restart the app.</p></div></div>':'<p class="muted">No Wi-Fi address found on this computer. Connect it to Wi-Fi or to the phone\'s hotspot and restart the app.</p>')+'</div>'+
    '<div class="card"><h2>Where the data is</h2>'+kv([["Database (locked)",esc((state.status&&state.status.dataPath)||"")],["Backups on the pen drive","data/backups: one a day, last 30"],["Backups on this computer",esc((state.status&&state.status.pcBackupPath)||"–")+(S().computerBackup===false?" (turned off in Settings)":"")],["Cases / library entries",state.db.cases.length+" / "+state.db.library.length]])+
    '<div class="row" style="margin-top:10px">'+btn("Download a backup copy","location.href='api/export'")+btn("Restore from a backup","showBackups()")+btn("Change password","changePassword()")+btn("Lock now","logout()")+'</div></div>'+
    '<div class="card"><h2>Bring data in or out</h2><div class="row">'+btn("Import cases from a database file","$('#file-import').click()")+btn("Import your Excel register (CSV)","importCsv()")+btn("Export register to Excel (CSV)","exportCsv()")+'</div><p class="small muted">In Excel, save your register with File → Save As → CSV, then import it here.</p></div>';
  } else {
    const M=FileStore.meta;
    h+='<div class="banner info">Phone mode: the database is on your pen drive. Open it at the start, work, then save it back. Your work is kept on this phone (locked) in between.</div>'+
    '<div class="card"><h2>Pen drive</h2>'+kv([["Opened from",esc(M.fileName||"–")+(M.openedAt?" at "+fmtDT(M.openedAt):"")],["Last saved to pen drive",M.savedAt?fmtDT(M.savedAt):"not yet"],["Unsaved changes",M.dirty?'<b class="chk-error">Yes – save before you unplug</b>':"No"],["Cases",state.db.cases.length]])+
    '<div class="row" style="margin-top:12px"><button class="btn" onclick="openFromPen()">Open from pen drive</button><button class="btn" onclick="saveToPen()">Save to pen drive</button></div>'+
    '<p class="small muted">To open: choose <b>AdjudicationDesk → data → db.json</b> on the pen drive. To save: choose <b>Save to Files</b>, go to the same <b>data</b> folder and tap <b>Replace</b>.</p></div>'+
    '<div class="card"><h2>Other</h2><div class="row">'+btn("Change password","changePassword()")+btn("Import cases from a file","$('#file-import').click()")+btn("Import Excel register (CSV)","importCsv()")+btn("Export register (CSV)","exportCsv()")+btn("Lock now","lockPhone()")+'<button class="btn danger sm" onclick="newEmptyDb()">Start a new empty database</button></div></div>';
  }
  h+='<div class="card"><h2>Who is using this device</h2><p class="small muted">Your name is recorded against every change you make.</p><div class="row"><input type="text" id="me-name" value="'+esc(me())+'" style="max-width:300px" list="officer-list"><datalist id="officer-list">'+S().officers.map(o=>'<option value="'+esc(o.name)+'">').join("")+'</datalist>'+btn("Save","setMe($('#me-name').value.trim());renderNav();toast('Saved')")+'</div></div>';
  return h;
}
async function showBackups(){
  let list; try{ list=(await ServerStore.j("api/backups")).backups; }catch(e){ alert(e.message); return; }
  const bg=modal('<h2>Restore from a backup</h2><p class="small muted">Restoring replaces the current data with the backup. A safety copy of the current data is kept first, so this can be undone by restoring that copy.</p>'+(list.length?'<table class="resp small"><thead><tr><th>Saved</th><th>Where</th><th>Version</th><th></th></tr></thead><tbody>'+list.map((b,i)=>'<tr><td data-l="Saved">'+esc(fmtDT(b.updatedAt))+'<div class="muted">'+esc(b.name)+'</div></td><td data-l="Where">'+(b.source==="computer"?"This computer":"Pen drive")+'</td><td data-l="Version">'+b.rev+'</td><td><button class="btn sec sm" data-i="'+i+'">Restore</button></td></tr>').join("")+'</tbody></table>':'<p class="muted">No backups yet.</p>')+'<div style="margin-top:10px"><button class="btn sec" data-x>Close</button></div>',true);
  bg.querySelectorAll("[data-i]").forEach(b=>b.onclick=async()=>{ const x=list[+b.dataset.i]; if(!confirm("Replace the current data with the backup saved "+fmtDT(x.updatedAt)+"?")) return; try{ await ServerStore.post("api/restore",{source:x.source,name:x.name}); bg.remove(); await reload(); toast("Restored."); }catch(e){ alert("Could not restore: "+e.message); } });
}
function changePassword(){
  openForm("Change password",[{k:"old",label:"Current password",type:"password",full:true},{k:"n1",label:"New password (at least 8 characters)",type:"password"},{k:"n2",label:"Repeat new password",type:"password"}],{},async o=>{
    try{
      if(state.store===ServerStore) await ServerStore.post("api/password",{password:o.old,newPassword:o.n1});
      else { await AdCrypto.unlock(await AdCrypto.lock(state.db,FileStore.header,FileStore.key),o.old,false); FileStore.header=await AdCrypto.changePassword(FileStore.header,FileStore.raw,o.n1); await FileStore.persist(); render(); }
      toast("Password changed. Everyone in the section needs the new password."+(state.store===FileStore?" Save to the pen drive to apply it there.":""),5000);
    }catch(e){ alert(e.message); }
  },{validate:o=>o.n1.length<8?"Use at least 8 characters.":o.n1!==o.n2?"The new passwords do not match.":null});
}
async function logout(){ await fetch("api/logout",{method:"POST"}); showLogin(); }
async function importFile(file){
  let inc; try{ inc=JSON.parse(await file.text()); }catch(e){ alert("Could not read this file."); return; }
  if(AdCrypto.isEncrypted(inc)){ if(!AdCrypto.available()){ alert("Open the app on the computer (or the phone app) to import a locked file."); return; } const pw=prompt("This file is locked. Enter its password:"); if(!pw) return; try{ inc=(await AdCrypto.unlock(inc,pw,false)).inner; }catch(e){ alert(e.message); return; } }
  const res={added:0,updated:0,skipped:0};
  for(const coll of ["cases","library"]){ for(const raw of (inc[coll]||[])){ const it=coll==="cases"?normCase(raw):raw; const ex=state.db[coll].find(x=>x.id===it.id);
    if(ex && (ex.rev||0)>=(it.rev||0)){ res.skipped++; continue; } const copy=clone(it); if(coll==="cases") copy.log.push({at:new Date().toISOString(),by:me()||"?",what:"Imported from "+file.name});
    try{ const r=await state.store.saveItem(coll,copy,ex?(ex.rev||0):0); const nc=r.item||copy; const i=state.db[coll].findIndex(x=>x.id===it.id); if(i>=0){ state.db[coll][i]=nc; res.updated++; } else { state.db[coll].push(nc); res.added++; } }catch(e){ res.skipped++; } } }
  render(); alert("Import finished: "+res.added+" added, "+res.updated+" updated, "+res.skipped+" skipped (already up to date).");
}
function exportCsv(){
  const head=["SCN no","DIN","SCN date","Section","FY","Noticee","GSTIN","Role","Stage","Tax proposed","Penalty proposed","Tax confirmed","Penalty imposed","Officer","Limitation date","Days left","Call book","Order no","Order date","DRC-07"];
  const rows=[head];
  state.db.cases.forEach(c=>{ const L=limitation(c); (c.noticees.length?c.noticees:[{}]).forEach(n=>{ const T=demandTotals(c,d=>d.noticeeId===n.id); rows.push([c.scnNo,c.din,c.scnDate,c.section,c.fys,n.name||"",n.gstin||"",n.role||"",STAGES[n.stage||0],T.tax,T.penalty,T.confTax,T.confPenalty,c.officer,L.date||"",L.days==null?"":L.days,c.callBook,n.orderNo||"",n.orderDate||"",n.drc07Arn||""]); }); });
  downloadText("adjudication-register-"+todayIso()+".csv","﻿"+rows.map(r=>r.map(v=>'"'+String(v==null?"":v).replace(/"/g,'""')+'"').join(",")).join("\r\n"),"text/csv");
}
function parseCsv(t){ const rows=[]; let r=[],f="",q=false; t=t.replace(/^﻿/,""); for(let i=0;i<t.length;i++){ const ch=t[i]; if(q){ if(ch==='"'){ if(t[i+1]==='"'){ f+='"'; i++; } else q=false; } else f+=ch; } else if(ch==='"') q=true; else if(ch===","||ch===";"&&!t.includes(",")){ r.push(f); f=""; } else if(ch==="\n"){ r.push(f); rows.push(r); r=[]; f=""; } else if(ch!=="\r") f+=ch; } if(f||r.length){ r.push(f); rows.push(r); } return rows.filter(x=>x.some(v=>String(v).trim())); }
function parseAnyDate(v){ v=String(v||"").trim(); if(!v) return ""; let m; if((m=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0"); if((m=v.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})$/))){ const y=m[3].length===2?"20"+m[3]:m[3]; return y+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0"); } if(/^\d{5}$/.test(v)) return utcToIso(Date.UTC(1899,11,30)+Number(v)*864e5); return ""; }
async function importCsv(){
  const f=await pickFile(".csv,text/csv"); if(!f) return; const rows=parseCsv(await f.text()); if(rows.length<2){ alert("The file has no rows."); return; }
  const head=rows[0]; const fields=[["scnNo","SCN number",/scn.*no|notice.*no/i],["scnDate","SCN date",/scn.*date|date.*scn|^date$/i],["din","DIN",/din/i],["section","Section",/sec/i],["fys","Financial year / period",/f\.?y|year|period/i],["name","Noticee name",/name|noticee|taxpayer|party/i],["gstin","GSTIN",/gstin/i],["tax","Tax / amount proposed",/tax|amount|demand/i],["officer","Officer",/officer|dealing/i],["receivedDate","Received on",/receiv/i]];
  const guess=re=>{ const i=head.findIndex(h=>re.test(h)); return i; };
  const bg=modal('<h2>Import '+esc(f.name)+'</h2><p class="small muted">'+(rows.length-1)+' row(s). Match your columns to the fields. Each row becomes one SCN with one noticee and one demand row "as per SCN".</p><div class="grid2">'+fields.map(([k,l,re])=>{ const g=guess(re); return '<div><label class="f">'+l+'</label><select data-k="'+k+'"><option value="-1">(not in file)</option>'+head.map((h,i)=>'<option value="'+i+'"'+(i===g?" selected":"")+'>'+esc(h)+'</option>').join("")+'</select></div>'; }).join("")+'</div><div class="row" style="margin-top:14px"><button class="btn" id="csv-go">Import</button><button class="btn sec" data-x>Cancel</button></div>',true);
  bg.querySelector("#csv-go").onclick=async()=>{
    const map={}; bg.querySelectorAll("[data-k]").forEach(s=>map[s.dataset.k]=+s.value); bg.remove();
    const get=(r,k)=>map[k]>=0?String(r[map[k]]||"").trim():""; let n=0;
    for(const r of rows.slice(1)){ const scnNo=get(r,"scnNo"); if(!scnNo&&!get(r,"name")) continue;
      const sec=(get(r,"section").match(/74A|74|73|76|122|125|129|130/i)||["74"])[0].toUpperCase();
      const c=normCase({id:uid(),scnNo,scnDate:parseAnyDate(get(r,"scnDate")),din:get(r,"din").toUpperCase(),section:sec,fys:get(r,"fys"),officer:get(r,"officer"),receivedDate:parseAnyDate(get(r,"receivedDate"))||parseAnyDate(get(r,"scnDate"))});
      const nt={id:uid(),name:get(r,"name")||"(name)",gstin:get(r,"gstin").toUpperCase(),role:"Main taxpayer",stage:0}; c.noticees.push(nt);
      const tax=num(get(r,"tax")); if(tax) c.demands.push({id:uid(),noticeeId:nt.id,scnPara:"",issue:"As per SCN (imported)",fy:"",head:"CGST",section:sec+"(1)",penaltySection:"",tax,interest:null,penalty:null,decision:"Pending"});
      if(await saveCase(c,"Imported from "+f.name,true)) n++; }
    render(); alert(n+" case(s) imported. Imported demand is put under CGST as one figure; split it by head on each case's Demand tab.");
  };
}

/* ---------------- settings ---------------- */
function viewSettings(){
  const s=S(); const t=s.templates, o=s.oio;
  const ta=(id,label,v,rows)=>'<label class="f">'+label+'</label><textarea id="'+id+'" rows="'+(rows||10)+'" style="font:13px/1.4 ui-monospace,Menlo,Consolas,monospace">'+esc(v)+'</textarea>';
  return H1("Settings",'<button class="btn" onclick="saveSettingsForm()">Save settings</button>')+
  '<div class="card"><h2>Section and office</h2><div class="grid2"><div><label class="f">Section name</label><input type="text" id="s-name" value="'+esc(s.sectionName)+'"></div><div><label class="f">Font for Word documents</label><div class="row"><input type="text" id="s-font" value="'+esc(s.font)+'" style="flex:1"><input type="text" id="s-fsize" value="'+esc(s.fontSize)+'" style="width:70px"></div></div><div style="grid-column:1/-1"><label class="f">Office name (letterhead; one line per row)</label><textarea id="s-office" rows="2">'+esc(s.officeName)+'</textarea></div><div style="grid-column:1/-1"><label class="f">Office address</label><textarea id="s-addr" rows="2">'+esc(s.officeAddress)+'</textarea></div></div>'+
  '<h3>Officers</h3><table><thead><tr><th>Name</th><th>Designation</th><th>Monthly disposal target</th><th></th></tr></thead><tbody>'+s.officers.map((x,i)=>'<tr><td><input type="text" data-off="'+i+'" data-k="name" value="'+esc(x.name)+'"></td><td><input type="text" data-off="'+i+'" data-k="designation" value="'+esc(x.designation||"")+'"></td><td><input type="text" data-off="'+i+'" data-k="target" value="'+esc(x.target||"")+'" style="width:90px"></td><td><button class="btn danger sm" onclick="rmOfficer('+i+')">Remove</button></td></tr>').join("")+'</tbody></table><button class="btn sec sm" style="margin-top:8px" onclick="addOfficer()">+ Add officer</button>'+
  '<h3>Approving officers</h3><input type="text" id="s-approvers" value="'+esc(s.approvers.join(", "))+'"></div>'+
  '<div class="card"><h2>Deadlines and interest</h2><div class="grid2"><div><label class="f">Red when days left are at most</label><input type="text" id="s-red" value="'+s.redDays+'"></div><div><label class="f">Amber when days left are at most</label><input type="text" id="s-amber" value="'+s.amberDays+'"></div><div><label class="f">Internal target: days before limitation</label><input type="text" id="s-buffer" value="'+s.bufferDays+'"></div><div><label class="f">Default interest rate u/s 50 (% a year)</label><input type="text" id="s-int" value="'+s.interestRate+'"></div></div></div>'+
  '<div class="card"><h2>Limitation rules</h2><p class="small muted">Defaults. Check each against the Act and the notifications in force.</p><div class="grid2"><div><label class="f">s.73(10): years from annual return due date</label><input type="text" id="s-y73" value="'+s.yearsS73+'"></div><div><label class="f">s.74(10): years from annual return due date</label><input type="text" id="s-y74" value="'+s.yearsS74+'"></div><div><label class="f">s.74A(7): months from SCN date</label><input type="text" id="s-m74a" value="'+s.monthsS74A+'"></div><div><label class="f">s.74A: maximum extension (months)</label><input type="text" id="s-ext" value="'+s.maxExtS74A+'"></div><div><label class="f">Remand (s.75(3)): years from direction</label><input type="text" id="s-remand" value="'+s.remandYears+'"></div></div>'+
  '<h3>Annual return due date by financial year</h3><table><thead><tr><th>FY</th><th>Due date</th></tr></thead><tbody>'+Object.keys(s.annualReturnDue).sort().map(fy=>'<tr><td>'+fy+'</td><td><input type="date" data-fy="'+fy+'" value="'+esc(s.annualReturnDue[fy])+'"></td></tr>').join("")+'</tbody></table><div class="row" style="margin-top:8px"><input type="text" id="s-newfy" placeholder="Add FY e.g. 2026-27" style="max-width:200px"><button class="btn sec sm" onclick="addFy()">+ Add FY</button></div>'+
  '<h3>Monetary limits of adjudicating officers</h3><p class="small muted">Highest CGST (plus cess) amount each level may adjudicate; IGST is checked against twice this. Blank = no upper limit. Defaults follow CBIC Circular 31/05/2018-GST; verify before relying on them.</p><table><thead><tr><th>Level</th><th>Up to CGST ₹</th></tr></thead><tbody>'+s.officerLimits.map((l,i)=>'<tr><td><input type="text" data-lim="'+i+'" data-k="designation" value="'+esc(l.designation)+'"></td><td><input type="text" data-lim="'+i+'" data-k="cgstMax" value="'+(l.cgstMax==null?"":l.cgstMax)+'"></td></tr>').join("")+'</tbody></table>'+
  '<label class="small" style="display:block;margin-top:12px"><input type="checkbox" id="s-verified"'+(s.rulesVerified?" checked":"")+'> I have verified these rules, due dates and limits</label></div>'+
  '<div class="card"><h2>Letter and order templates</h2><p class="small muted">These are standard formats to start with. Replace them with your section\'s own wording. Write {{name}} for a filled-in value, e.g. {{scn_no}}, {{scn_date}}, {{noticee_name}}, {{noticee_address}}, {{noticee_gstin}}, {{ph_date}}, {{ph_time}}, {{ph_venue}}, {{officer_name}}, {{officer_designation}}, {{file_no}}, {{fys}}, {{section}}, {{order_no}}, {{order_date}}, {{total_tax}}, {{total_tax_words}}; for the record of PH also {{ph_points}}, {{ph_docs}}, {{ph_promise}}, {{adj_reason}}, {{ph_sent_via}}, {{ph_opportunities}}. A line starting "# " is centred and bold, "## " bold, "> " right-aligned, "< " left-aligned. A blank line starts a new paragraph.</p>'+
  ta("t-ph","Personal hearing letter",t.ph)+ta("t-adj","Next hearing date letter",t.adj)+ta("t-phrec","Record of personal hearing",t.phrec)+ta("t-cover","Covering letter for the order",t.cover)+ta("t-corr","Corrigendum",t.corr)+
  '<h3>Order-in-Original</h3>'+ta("o-pre","Preamble (appeal note under the title)",o.preamble,4)+ta("o-intro","Opening of discussion and findings",o.findingsIntro,4)+ta("o-copy","Copy to (one per line)",o.copyTo,4)+
  '<div class="row" style="margin-top:8px"><label class="small grow"><input type="checkbox" id="s-tverified"'+(s.templatesVerified?" checked":"")+'> These templates follow our section\'s format</label>'+btn("Restore standard templates","resetTemplates()")+'</div></div>'+
  '<div class="card"><h2>Backups</h2><label class="small"><input type="checkbox" id="s-pcb"'+(s.computerBackup!==false?" checked":"")+'> Keep a locked backup copy on the computer running the app (Documents → AdjudicationDesk-Backups), in addition to the pen drive</label><p class="small muted">Turn this off on shared computers where you do not want copies kept, even locked ones.</p></div>'+
  '<div class="row"><button class="btn" onclick="saveSettingsForm()">Save settings</button></div>';
}
function readSettingsForm(){
  const s=clone(S()); const v=id=>{ const e=$(id); return e?e.value:""; };
  s.sectionName=v("#s-name").trim()||"Adjudication Section"; s.officeName=v("#s-office").trim(); s.officeAddress=v("#s-addr").trim(); s.font=v("#s-font").trim()||"Times New Roman"; s.fontSize=num(v("#s-fsize"))||12;
  s.officers=s.officers.map((o,i)=>({name:document.querySelector('[data-off="'+i+'"][data-k="name"]').value.trim(),designation:document.querySelector('[data-off="'+i+'"][data-k="designation"]').value.trim(),target:num(document.querySelector('[data-off="'+i+'"][data-k="target"]').value)})).filter(o=>o.name);
  s.approvers=v("#s-approvers").split(",").map(x=>x.trim()).filter(Boolean);
  const n=(id,d)=>{ const x=num(v(id)); return x==null?d:x; };
  s.redDays=n("#s-red",60); s.amberDays=n("#s-amber",120); s.bufferDays=n("#s-buffer",45); s.interestRate=n("#s-int",18);
  s.yearsS73=n("#s-y73",3); s.yearsS74=n("#s-y74",5); s.monthsS74A=n("#s-m74a",12); s.maxExtS74A=n("#s-ext",6); s.remandYears=n("#s-remand",2);
  $$("[data-fy]").forEach(el=>{ s.annualReturnDue[el.dataset.fy]=el.value; });
  s.officerLimits=s.officerLimits.map((l,i)=>({designation:document.querySelector('[data-lim="'+i+'"][data-k="designation"]').value.trim(),cgstMax:num(document.querySelector('[data-lim="'+i+'"][data-k="cgstMax"]').value)})).filter(l=>l.designation);
  s.rulesVerified=$("#s-verified").checked; s.templatesVerified=$("#s-tverified").checked; s.computerBackup=$("#s-pcb").checked;
  s.templates={ph:v("#t-ph"),adj:v("#t-adj"),phrec:v("#t-phrec"),cover:v("#t-cover"),corr:v("#t-corr")};
  s.oio={preamble:v("#o-pre"),findingsIntro:v("#o-intro"),copyTo:v("#o-copy")};
  return s;
}
function saveSettingsForm(){ saveSettings(readSettingsForm()); }
function addOfficer(){ const s=readSettingsForm(); s.officers.push({name:"",designation:"",target:null}); state.db.settings=s; render(); }
function rmOfficer(i){ const s=readSettingsForm(); s.officers.splice(i,1); state.db.settings=s; render(); }
function addFy(){ const fy=normFy($("#s-newfy").value); if(!fy){ alert("Write the FY as 2026-27."); return; } const s=readSettingsForm(); if(!s.annualReturnDue[fy]) s.annualReturnDue[fy]=""; state.db.settings=s; render(); }
function resetTemplates(){ if(!confirm("Replace all templates with the standard ones? Your edits to the templates will be lost.")) return; const s=readSettingsForm(); s.templates=clone(DEFAULT_SETTINGS.templates); s.oio=clone(DEFAULT_SETTINGS.oio); s.templatesVerified=false; saveSettings(s); }

/* ---------------- render ---------------- */
function render(){
  state.route=parseRoute(); const q=location.hash.split("?")[1];
  if(q){ const p=new URLSearchParams(q); if(p.get("rag")!=null) state.filterRag=p.get("rag"); if(p.get("stage")!=null){ state.filterStage=p.get("stage"); state.filterRag=""; } if(p.get("f")!=null) state.phFilter=p.get("f"); history.replaceState(null,"",location.hash.split("?")[0]); }
  if(!state.db){ return; }
  renderNav(); let h=""; const v=state.route.view;
  h={dash:viewDash,cases:viewCases,case:viewCase,ph:viewPH,calendar:viewCalendar,reports:viewReports,library:viewLibrary,data:viewData,settings:viewSettings,more:viewMore,help:viewHelp}[v];
  h=h?h():viewDash();
  if(state.store===FileStore && FileStore.meta.dirty && v!=="data") h='<div class="banner warn noprint row"><span class="grow">Changes not yet saved to the pen drive.</span><button class="btn sm" onclick="saveToPen()">Save to pen drive</button></div>'+h;
  const main=$("#main"); const sy=window.scrollY; main.innerHTML=h; if(state.keepScroll) window.scrollTo(0,sy);
  const of=$("#officer-filter"); if(of) of.onchange=()=>{ state.officerFilter=of.value; render(); };
  const qi=$("#q"); if(qi){ qi.oninput=()=>{ state.search=qi.value; const pos=qi.selectionStart; render(); const n=$("#q"); n.focus(); n.setSelectionRange(pos,pos); }; }
  const fr=$("#f-rag"); if(fr) fr.onchange=()=>{ state.filterRag=fr.value; render(); };
  const fs=$("#f-stage"); if(fs) fs.onchange=()=>{ state.filterStage=fs.value; render(); };
  const pf=$("#ph-filter"); if(pf) pf.onchange=()=>{ state.phFilter=pf.value; render(); };
  const pd=$("#ph-date"); if(pd) pd.onchange=()=>{ state.phDate=pd.value; render(); };
  const rm=$("#rep-month"); if(rm) rm.onchange=()=>{ state.reportMonth=rm.value; render(); };
  const lq=$("#lib-q"); if(lq) lq.oninput=()=>{ state.libSearch=lq.value; const pos=lq.selectionStart; render(); const n=$("#lib-q"); n.focus(); n.setSelectionRange(pos,pos); };
  const lt=$("#lib-t"); if(lt) lt.onchange=()=>{ state.libType=lt.value; render(); };
  const qr=$("#qr"); if(qr && window.qrcode && state.status && state.status.urls && state.status.urls[0]){ const g=qrcode(0,"M"); g.addData(state.status.urls[0]); g.make(); qr.innerHTML=g.createSvgTag({cellSize:5,margin:2}); }
}
window.addEventListener("hashchange",()=>render());

/* ---------------- sign-in screens ---------------- */
function screen(html){ $("#nav-side").innerHTML=""; $("#nav-bottom").innerHTML=""; $("#mode-line").innerHTML='<span style="opacity:.7">v'+APP_VERSION+'</span>'; $("#main").innerHTML='<div class="card login">'+html+'</div>'; }
function showRecovery(code,then){
  screen('<h2>Write down your recovery code</h2><p>If the password is ever forgotten, this code is the <b>only</b> way to open the data. Nobody, including the developer, can recover the data without it.</p><div class="recovery">'+esc(code)+'</div><p class="small muted">Print this page or write the code on paper and keep it in the office safe, away from the pen drive. Do not save it on the pen drive.</p><div class="row"><button class="btn sec" onclick="window.print()">Print</button></div><label class="small" style="display:block;margin:12px 0"><input type="checkbox" id="rc-ok"> I have written down the recovery code and kept it safely</label><button class="btn" id="rc-go">Continue</button>');
  $("#rc-go").onclick=()=>{ if(!$("#rc-ok").checked){ alert("Tick the box once you have written the code down."); return; } then(); };
}
function showLogin(){
  if(state.polling){ clearInterval(state.polling); state.polling=null; }
  const st=state.status||{};
  if(st.needSetup){
    screen('<h2>Protect the database with a password</h2><p class="small muted">The database and every backup will be locked (encrypted) with this password. Everyone in the section who uses the tool needs it. You will also get a recovery code.</p><form id="pw-form">'+(st.legacyPin?'<label class="f">Old PIN (from version 1)</label><input type="password" inputmode="numeric" id="oldpin">':'')+'<label class="f">New password (at least 8 characters)</label><input type="password" id="pw1" autocomplete="new-password"><label class="f">Repeat password</label><input type="password" id="pw2" autocomplete="new-password"><label class="f">Your name</label><input type="text" id="who" value="'+esc(me())+'"><div style="margin-top:12px"><button class="btn" type="submit">Lock the database</button></div><div id="pw-err" class="small chk-error" style="margin-top:8px"></div></form>');
    $("#pw-form").onsubmit=async ev=>{ ev.preventDefault(); const p1=$("#pw1").value, p2=$("#pw2").value, who=$("#who").value.trim(); if(who) setMe(who);
      try{ if(p1.length<8) throw new Error("Use at least 8 characters."); if(p1!==p2) throw new Error("The two passwords do not match.");
        const r=await ServerStore.post("api/setup",{password:p1,oldPin:st.legacyPin?$("#oldpin").value:"",user:who}); state.status.needSetup=false; showRecovery(r.recovery,()=>startServerSession()); }
      catch(e){ $("#pw-err").textContent=e.message; } };
    return;
  }
  screen('<h2>Adjudication Desk is locked</h2><form id="pw-form"><label class="f">Password</label><input type="password" id="pw" autocomplete="current-password"><label class="f">Your name</label><input type="text" id="who" value="'+esc(me())+'" placeholder="For the change history"><div class="row" style="margin-top:12px"><button class="btn" type="submit">Unlock</button><span class="grow"></span><a href="#" id="use-rc" class="small">Forgot password?</a></div><div id="pw-err" class="small chk-error" style="margin-top:8px"></div></form>');
  $("#use-rc").onclick=e=>{ e.preventDefault(); showRecoveryLogin(); };
  $("#pw-form").onsubmit=async ev=>{ ev.preventDefault(); const who=$("#who").value.trim(); if(who) setMe(who); try{ await ServerStore.post("api/login",{password:$("#pw").value,user:who}); await startServerSession(); }catch(e){ $("#pw-err").textContent=e.message; } };
}
function showRecoveryLogin(){
  screen('<h2>Unlock with the recovery code</h2><form id="rc-form"><label class="f">Recovery code</label><input type="text" id="rc" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" autocapitalize="characters"><label class="f">New password (at least 8 characters)</label><input type="password" id="np1"><label class="f">Repeat new password</label><input type="password" id="np2"><div class="row" style="margin-top:12px"><button class="btn" type="submit">Unlock and set new password</button><a href="#" id="back" class="small">Back</a></div><div id="pw-err" class="small chk-error" style="margin-top:8px"></div></form>');
  $("#back").onclick=e=>{ e.preventDefault(); state.store===FileStore?showPhoneUnlock():showLogin(); };
  $("#rc-form").onsubmit=async ev=>{ ev.preventDefault(); const np=$("#np1").value; try{ if(np.length<8) throw new Error("Use at least 8 characters."); if(np!==$("#np2").value) throw new Error("The new passwords do not match.");
    if(state.store===FileStore){ const file=await IDB.get("file"); const u=await AdCrypto.unlock(file,$("#rc").value,true); FileStore.key=u.key; FileStore.raw=u.raw; FileStore.header=await AdCrypto.changePassword(u.header,u.raw,np); state.db=migrate(u.inner); await FileStore.persist(); render(); toast("Unlocked. Save to the pen drive so the new password applies there too.",5000); }
    else { await ServerStore.post("api/login",{recovery:$("#rc").value,newPassword:np,user:me()}); await startServerSession(); toast("Unlocked. The password has been changed.",4000); } }
    catch(e){ $("#pw-err").textContent=e.message; } };
}
async function startServerSession(){
  state.db=migrate(await ServerStore.load()); render();
  if(state.polling) clearInterval(state.polling);
  state.polling=setInterval(async()=>{ if(document.hidden||document.querySelector(".modal-bg")) return; try{ const r=await ServerStore.rev(); if(r!==state.db.rev){ state.db=migrate(await ServerStore.load()); state.keepScroll=true; render(); state.keepScroll=false; } }catch(e){ if(e.auth) showLogin(); } },4000);
}

/* ---------------- phone mode ---------------- */
function showPhoneWelcome(){
  screen('<h2>Adjudication Desk</h2><p>Plug in the pen drive and open <b>AdjudicationDesk → data → db.json</b>.</p><div class="row"><button class="btn" onclick="openFromPen()">Open from pen drive</button><button class="btn sec" onclick="newEmptyDb()">Start a new database</button></div><p class="small muted" style="margin-top:12px">When the computer is running the app on the same Wi-Fi, open its address instead to work live.</p>');
}
function askPassword(title,note){ return new Promise(res=>{ screen('<h2>'+esc(title)+'</h2>'+(note?'<p class="small muted">'+note+'</p>':'')+'<form id="ap"><label class="f">Password</label><input type="password" id="ap-pw" autocomplete="current-password"><div class="row" style="margin-top:12px"><button class="btn" type="submit">Unlock</button><span class="grow"></span><a href="#" id="ap-rc" class="small">Forgot password?</a></div><div id="pw-err" class="small chk-error"></div></form>'); $("#ap").onsubmit=e=>{ e.preventDefault(); res($("#ap-pw").value); }; $("#ap-rc").onclick=e=>{ e.preventDefault(); res(null); }; }); }
async function showPhoneUnlock(){
  const file=await IDB.get("file");
  while(true){
    const pw=await askPassword("Unlock the copy on this phone",FileStore.meta.fileName?"Working copy of "+esc(FileStore.meta.fileName)+(FileStore.meta.dirty?" – it has changes not yet saved to the pen drive.":""):"");
    if(pw===null){ showRecoveryLogin(); return; }
    try{ const u=await AdCrypto.unlock(file,pw,false); FileStore.header=u.header; FileStore.key=u.key; FileStore.raw=u.raw; state.db=migrate(u.inner); go(location.hash||"#/dash"); render(); return; }
    catch(e){ alert(e.message); }
  }
}
async function createPasswordScreen(intro){
  return new Promise(res=>{ screen('<h2>Set a password</h2><p class="small muted">'+intro+'</p><form id="cp"><label class="f">Password (at least 8 characters)</label><input type="password" id="cp1" autocomplete="new-password"><label class="f">Repeat password</label><input type="password" id="cp2"><div style="margin-top:12px"><button class="btn" type="submit">Continue</button></div><div id="pw-err" class="small chk-error"></div></form>');
    $("#cp").onsubmit=e=>{ e.preventDefault(); const a=$("#cp1").value; if(a.length<8){ $("#pw-err").textContent="Use at least 8 characters."; return; } if(a!==$("#cp2").value){ $("#pw-err").textContent="The passwords do not match."; return; } res(a); }; });
}
function openFromPen(){ $("#file-open").click(); }
async function openPenFile(f){
  if(FileStore.meta.dirty && !confirm("This phone has changes not yet saved to the pen drive. Opening another file will replace them. Continue?")) return;
  let file; try{ file=JSON.parse(await f.text()); }catch(e){ alert("This is not a database file."); return; }
  if(file.app!=="AdjudicationDesk"){ alert("This is not an Adjudication Desk database."); return; }
  try{
    if(AdCrypto.isEncrypted(file)){
      let u=null; while(!u){ const pw=await askPassword("Unlock "+f.name); if(pw===null){ const rc=prompt("Enter the recovery code:"); if(!rc){ render(); return; } try{ u=await AdCrypto.unlock(file,rc,true); }catch(e){ alert(e.message); } continue; } try{ u=await AdCrypto.unlock(file,pw,false); }catch(e){ alert(e.message); } }
      FileStore.header=u.header; FileStore.key=u.key; FileStore.raw=u.raw; state.db=migrate(u.inner);
    } else {
      const pw=await createPasswordScreen("This database is from version 1 and is not locked yet. Choose the password the section will use; the computer will ask for the same password next time.");
      const k=await AdCrypto.create(pw); FileStore.header=k.header; FileStore.key=k.key; FileStore.raw=k.raw; state.db=migrate(file);
      await new Promise(r=>showRecovery(k.recovery,r));
    }
    FileStore.meta={fileName:f.name,openedAt:new Date().toISOString(),savedAt:null,dirty:false}; await FileStore.persist(); FileStore.meta.dirty=!!(!AdCrypto.isEncrypted(file)); await IDB.set("meta",FileStore.meta);
    toast("Opened "+f.name+" ("+state.db.cases.length+" cases)"); go("#/dash"); render();
  }catch(e){ alert(e.message); render(); }
}
async function saveToPen(){ const ok=await FileStore.saveToFile(); if(ok) toast("Saved. Check it went into the data folder on the pen drive and replaced db.json.",4500); render(); }
async function newEmptyDb(){
  if(FileStore.meta.dirty && !confirm("You have unsaved changes. Discard them and start a new database?")) return;
  const pw=await createPasswordScreen("A new, empty database will be created on this phone and locked with this password.");
  const k=await AdCrypto.create(pw); FileStore.header=k.header; FileStore.key=k.key; FileStore.raw=k.raw; state.db=emptyInner();
  FileStore.meta={fileName:null,openedAt:new Date().toISOString(),savedAt:null,dirty:true}; await FileStore.persist();
  showRecovery(k.recovery,()=>{ go("#/dash"); render(); });
}
function lockPhone(){ FileStore.key=null; FileStore.raw=null; state.db=null; showPhoneUnlock(); }

/* ---------------- boot ---------------- */
$("#file-open").onchange=async ev=>{ const f=ev.target.files[0]; ev.target.value=""; if(f) await openPenFile(f); };
$("#file-import").onchange=async ev=>{ const f=ev.target.files[0]; ev.target.value=""; if(f) await importFile(f); };
window.addEventListener("beforeunload",e=>{ if(state.store===FileStore&&FileStore.meta.dirty){ e.preventDefault(); e.returnValue=""; } });
(async function boot(){
  try{ state.status=await ServerStore.status(); state.store=ServerStore;
    if(state.status.needSetup||!state.status.authed) showLogin(); else await startServerSession();
    return;
  }catch(e){ /* no server: phone mode */ }
  state.store=FileStore;
  if(location.protocol==="https:" && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(()=>{});
  try{ if(navigator.storage&&navigator.storage.persist) navigator.storage.persist(); }catch(e){}
  if(!AdCrypto.available()){ screen('<h2>Open the secure address</h2><p>The phone version needs a secure (https) address, such as your GitHub Pages address, or the computer\'s address while the app runs on Wi-Fi.</p>'); return; }
  try{ FileStore.meta=Object.assign(FileStore.meta,(await IDB.get("meta"))||{}); }catch(e){}
  let file=null, legacy=null; try{ file=await IDB.get("file"); legacy=await IDB.get("db"); }catch(e){}
  if(file){ await showPhoneUnlock(); return; }
  if(legacy && legacy.cases){
    const pw=await createPasswordScreen("This phone has data from version 1 that is not locked. Choose the section's password to lock it.");
    const k=await AdCrypto.create(pw); FileStore.header=k.header; FileStore.key=k.key; FileStore.raw=k.raw; state.db=migrate(legacy); await FileStore.persist(); await IDB.del("db");
    showRecovery(k.recovery,()=>{ go("#/dash"); render(); }); return;
  }
  showPhoneWelcome();
})();
