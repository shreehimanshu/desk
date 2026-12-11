/* Adjudication Desk – core: constants, helpers, storage, domain rules, forms. */
"use strict";
const APP_VERSION = "2.1.0";
const SCHEMA = 2;
const STAGES = ["SCN received","PH letter issued","Hearing","Replies received","Analysis","Findings / draft","With approver","Order issued","Served","Post-order","Closed"];
const ORDER_STAGE = 7, APPROVER_STAGE = 6;
const HEADS = ["IGST","CGST","SGST","UTGST","Cess"];
const SECTIONS = ["73","74","74A","76","122","125","129","130","Other"];
const ROLES = ["Main taxpayer","Co-noticee","Partner / Director (s.122(1A))","Person under s.122(3)","Transporter / Owner of goods","Other"];
const DOC_KINDS = ["SCN","RUD","Reply / submission","Evidence","PH letter / proof of dispatch","PH record","Adjournment request","Draft order","Order (signed)","Letter","Other"];
const PH_OUTCOMES = ["Fixed","Attended","Adjourned at noticee's request","Adjourned by department","Not attended","Waived by noticee"];
const PH_SENT_VIA = ["","Email","Speed post","Email + Speed post","Hand delivery","GST portal","Other"];

const T_PH = `# {{office_name}}
# {{office_address}}

< F. No. {{file_no}}
> Date: {{letter_date}}

< To,
{{noticee_name}}
{{noticee_address}}
GSTIN: {{noticee_gstin}}

**Subject: Personal hearing in the matter of Show Cause Notice No. {{scn_no}} dated {{scn_date}} – reg.**

Please refer to Show Cause Notice No. {{scn_no}} dated {{scn_date}} (DIN {{scn_din}}) issued to you under Section {{section}} of the Central Goods and Services Tax Act, 2017 and the corresponding provisions of the State GST Act and the Integrated GST Act, 2017, for the period {{fys}}.

In terms of Section 75(4) of the CGST Act, 2017 and the principles of natural justice, you are hereby given an opportunity of personal hearing on **{{ph_date}} at {{ph_time}}** before the undersigned at {{ph_venue}}. {{ph_mode_text}}

You may appear in person or through an authorised representative with a duly signed authorisation, and may produce any further submissions and documents on which you wish to rely. If you do not appear on the said date, the case will be decided on the basis of the records available, without further reference to you.

> ({{officer_name}})
> {{officer_designation}}`;

const T_ADJ = `# {{office_name}}
# {{office_address}}

< F. No. {{file_no}}
> Date: {{letter_date}}

< To,
{{noticee_name}}
{{noticee_address}}
GSTIN: {{noticee_gstin}}

**Subject: Next date of personal hearing – Show Cause Notice No. {{scn_no}} dated {{scn_date}} – reg.**

The personal hearing in the above matter fixed on {{prev_ph_date}} was adjourned at your request. The next personal hearing is fixed on **{{ph_date}} at {{ph_time}}** before the undersigned at {{ph_venue}}. {{ph_mode_text}}

Please note that under Section 75(5) of the CGST Act, 2017, an adjournment cannot be granted to a person more than three times during the proceedings. Adjournments granted to you so far: {{adjournments}}. If you do not appear, the case will be decided on the basis of the records available.

> ({{officer_name}})
> {{officer_designation}}`;

const T_PHREC = `# RECORD OF PERSONAL HEARING

< Show Cause Notice No. {{scn_no}} dated {{scn_date}}
Noticee: {{noticee_name}} (GSTIN {{noticee_gstin}})
Date of hearing: {{ph_date}}    Mode: {{ph_mode}}
Before: {{officer_name}}, {{officer_designation}}
Appeared for the noticee: {{attendees}}

{{ph_notes}}

{{ph_points}}

{{ph_docs}}

{{ph_promise}}

< Signature of the noticee / authorised representative

> ({{officer_name}})
> {{officer_designation}}`;

const T_PHREC_V20 = T_PHREC.replace("{{ph_points}}\n\n{{ph_docs}}\n\n{{ph_promise}}","The noticee / authorised representative reiterated the written submissions dated {{reply_dates}} and requested that the proceedings be dropped. [Edit this paragraph to record what was actually said.]");

const T_COVER = `# {{office_name}}
# {{office_address}}

< F. No. {{file_no}}
> Date: {{letter_date}}

< To,
{{noticee_name}}
{{noticee_address}}
GSTIN: {{noticee_gstin}}

**Subject: Order-in-Original No. {{order_no}} dated {{order_date}} in the matter of Show Cause Notice No. {{scn_no}} dated {{scn_date}} – reg.**

Please find enclosed a copy of Order-in-Original No. {{order_no}} dated {{order_date}} (DIN {{order_din}}) passed in the above matter. The summary of the order has also been uploaded on the common portal in Form GST DRC-07.

> ({{officer_name}})
> {{officer_designation}}

< Encl.: As above.`;

const T_CORR = `# {{office_name}}
# {{office_address}}

< F. No. {{file_no}}
> Date: {{letter_date}}

# CORRIGENDUM

In Show Cause Notice / Order No. {{scn_no}} dated {{scn_date}} issued to {{noticee_name}} (GSTIN {{noticee_gstin}}), the following correction is made:

For: [existing text]

Read: [corrected text]

All other contents of the said notice / order remain unchanged.

> ({{officer_name}})
> {{officer_designation}}`;

const DEFAULT_SETTINGS = {
  sectionName: "Adjudication Section",
  officeName: "Office of the [Deputy / Assistant Commissioner], CGST & Central Excise",
  officeAddress: "[Division, Commissionerate, address]",
  font: "Times New Roman", fontSize: 12,
  officers: [],
  approvers: ["Assistant Commissioner","Deputy Commissioner","Joint Commissioner","Additional Commissioner"],
  redDays: 60, amberDays: 120, bufferDays: 45,
  yearsS73: 3, yearsS74: 5, monthsS74A: 12, maxExtS74A: 6, remandYears: 2,
  annualReturnDue: {"2017-18":"2020-02-07","2018-19":"2020-12-31","2019-20":"2021-03-31","2020-21":"2022-02-28","2021-22":"2022-12-31","2022-23":"2023-12-31","2023-24":"2024-12-31","2024-25":"2025-12-31","2025-26":"2026-12-31"},
  officerLimits: [{designation:"Superintendent",cgstMax:1000000},{designation:"Deputy / Assistant Commissioner",cgstMax:10000000},{designation:"Additional / Joint Commissioner",cgstMax:null}],
  interestRate: 18,
  rulesVerified: false, templatesVerified: false,
  computerBackup: true,
  templates: { ph: T_PH, adj: T_ADJ, phrec: T_PHREC, cover: T_COVER, corr: T_CORR },
  oio: {
    preamble: "1. This copy is granted free of charge for the private use of the person(s) to whom it is issued.\n2. Any person aggrieved by this order may file an appeal under Section 107 of the Central Goods and Services Tax Act, 2017 before the Appellate Authority within three months from the date of communication of this order, in Form GST APL-01 on the common portal, with the pre-deposit required under Section 107(6).",
    findingsIntro: "I have carefully gone through the Show Cause Notice, the documents relied upon, the written submissions of the noticee(s) and the record of personal hearing. The issues for decision are whether the demands proposed in the Show Cause Notice are sustainable on facts and in law, and whether interest and penalty are imposable.",
    copyTo: "The Principal Commissioner / Commissioner, CGST & CX, [Commissionerate]\nThe Assistant / Deputy Commissioner, [Division], for information and necessary action\nThe Superintendent, [Range], for recovery and upload of DRC-07\nGuard file / Office copy"
  }
};
function emptyInner(){ return {app:"AdjudicationDesk", schema:SCHEMA, rev:0, updatedAt:new Date().toISOString(), settings:clone(DEFAULT_SETTINGS), cases:[], library:[]}; }

/* ---------------- helpers ---------------- */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,8); }
function num(v){ if(v===""||v==null) return null; const n=Number(String(v).replace(/[,₹\s]/g,"")); return isFinite(n)?n:null; }
function inr(n){ if(n==null||n==="") return "–"; return "₹"+Math.round(Number(n)).toLocaleString("en-IN"); }
function inrPlain(n){ return Math.round(Number(n)||0).toLocaleString("en-IN"); }
function todayIso(){ const d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function fmtD(iso){ if(!iso) return "–"; const [y,m,d]=String(iso).split("-"); return d+"."+m+"."+y; }
function fmtDT(s){ try{ return new Date(s).toLocaleString("en-IN",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}); }catch(e){ return s; } }
function isoToUTC(iso){ const [y,m,d]=iso.split("-").map(Number); return Date.UTC(y,m-1,d); }
function utcToIso(t){ const d=new Date(t); return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")+"-"+String(d.getUTCDate()).padStart(2,"0"); }
function addDays(iso,n){ return utcToIso(isoToUTC(iso)+n*864e5); }
function addMonths(iso,m){ const [y,mo,d]=iso.split("-").map(Number); const base=new Date(Date.UTC(y,mo-1+m,1)); const last=new Date(Date.UTC(base.getUTCFullYear(),base.getUTCMonth()+1,0)).getUTCDate(); return utcToIso(Date.UTC(base.getUTCFullYear(),base.getUTCMonth(),Math.min(d,last))); }
function daysBetween(a,b){ return Math.round((isoToUTC(b)-isoToUTC(a))/864e5); }
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function toast(msg,ms){ const t=document.createElement("div"); t.className="toast"; t.textContent=msg; document.body.appendChild(t); setTimeout(()=>t.remove(),ms||2800); }
function parseFys(s){ return String(s||"").split(/[,;\s]+/).map(x=>x.trim()).filter(Boolean).map(normFy).filter(Boolean); }
function normFy(x){ const m=String(x).match(/(20\d\d)\s*[-\/]\s*(\d{2,4})/); if(!m) return null; const a=+m[1]; return a+"-"+String(a+1).slice(2); }
function sum(arr,f){ return arr.reduce((s,x)=>s+(Number(f(x))||0),0); }
function gstinOk(g){ return Reader.gstinValid(String(g||"").toUpperCase().trim()); }
function me(){ try{ return localStorage.getItem("ad_user")||""; }catch(e){ return ""; } }
function setMe(v){ try{ localStorage.setItem("ad_user",v); }catch(e){} }
function downloadBlob(name,blob){ const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},3000); }
function downloadText(name,text,type){ downloadBlob(name,new Blob([text],{type})); }
function safeName(s){ return String(s||"").replace(/[\\\/:*?"<>|]+/g,"-").replace(/\s+/g," ").trim().slice(0,80); }
/* Indian-system amount in words, e.g. 1,24,72,903 -> "One crore twenty-four lakh seventy-two thousand nine hundred three" */
function inWords(n){
  n=Math.round(Number(n)||0); if(!n) return "Zero";
  const a=["","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve","thirteen","fourteen","fifteen","sixteen","seventeen","eighteen","nineteen"], b=["","","twenty","thirty","forty","fifty","sixty","seventy","eighty","ninety"];
  const two=x=>x<20?a[x]:b[Math.floor(x/10)]+(x%10?"-"+a[x%10]:""), three=x=>(x>=100?a[Math.floor(x/100)]+" hundred"+(x%100?" ":""):"")+(x%100?two(x%100):"");
  const parts=[]; const cr=Math.floor(n/1e7); n%=1e7; const lk=Math.floor(n/1e5); n%=1e5; const th=Math.floor(n/1e3); n%=1e3;
  if(cr) parts.push((cr>=100?inWords(cr).toLowerCase():two(cr))+" crore"); if(lk) parts.push(two(lk)+" lakh"); if(th) parts.push(two(th)+" thousand"); if(n) parts.push(three(n));
  const s=parts.join(" "); return s.charAt(0).toUpperCase()+s.slice(1);
}

/* ---------------- storage: Wi-Fi server ---------------- */
const ServerStore = {
  mode:"server",
  async j(url,opt){ const r=await fetch(url,Object.assign({cache:"no-store"},opt||{})); if(r.status===401){ const t=await r.text(); throw Object.assign(new Error(t&&t.trim()!=="locked"?t.trim():"locked"),{auth:true}); } if(r.status===409){ let j={}; try{ j=await r.json(); }catch(e){} throw Object.assign(new Error("conflict"),{conflict:true,current:j.current}); } if(!r.ok) throw new Error((await r.text())||r.statusText); return r.json(); },
  async status(){ const r=await fetch("api/status",{cache:"no-store"}); if(!r.ok) throw new Error("no server"); const j=await r.json(); if(j.app!=="AdjudicationDesk") throw new Error("no server"); return j; },
  load(){ return this.j("api/db"); },
  async rev(){ return (await this.j("api/rev")).rev; },
  saveItem(coll,item,baseRev){ return this.j("api/item/"+coll+"/"+encodeURIComponent(item.id),{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({item,baseRev})}); },
  deleteItem(coll,id,baseRev){ return this.j("api/item/"+coll+"/"+encodeURIComponent(id)+"?baseRev="+baseRev,{method:"DELETE"}); },
  saveSettings(s){ return this.j("api/settings",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({settings:s})}); },
  post(url,body){ return this.j(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}); },
  async upload(caseId,file){ const r=await fetch("api/file/"+encodeURIComponent(caseId),{method:"POST",headers:{"X-File-Name":encodeURIComponent(file.name)},body:file}); if(r.status===401) throw Object.assign(new Error("locked"),{auth:true}); if(!r.ok) throw new Error(await r.text()); return r.json(); },
  fileUrl(caseId,a,download){ return "api/file/"+encodeURIComponent(caseId)+"/"+encodeURIComponent(a.id)+"?name="+encodeURIComponent(a.name)+"&type="+encodeURIComponent(a.type||"")+(download?"&download=1":""); },
  async deleteFile(caseId,fid){ await fetch("api/file/"+encodeURIComponent(caseId)+"/"+encodeURIComponent(fid),{method:"DELETE"}); }
};

/* ---------------- storage: phone (pen drive file) ---------------- */
const IDB = {
  db:null,
  open(){ return new Promise((res,rej)=>{ if(this.db) return res(this.db); const r=indexedDB.open("adjudication-desk",1); r.onupgradeneeded=()=>r.result.createObjectStore("kv"); r.onsuccess=()=>{this.db=r.result;res(this.db);}; r.onerror=()=>rej(r.error); }); },
  async get(k){ const d=await this.open(); return new Promise((res,rej)=>{ const t=d.transaction("kv").objectStore("kv").get(k); t.onsuccess=()=>res(t.result); t.onerror=()=>rej(t.error); }); },
  async set(k,v){ const d=await this.open(); return new Promise((res,rej)=>{ const t=d.transaction("kv","readwrite"); t.objectStore("kv").put(v,k); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); }); },
  async del(k){ const d=await this.open(); return new Promise((res,rej)=>{ const t=d.transaction("kv","readwrite"); t.objectStore("kv").delete(k); t.oncomplete=()=>res(); t.onerror=()=>rej(t.error); }); }
};
const FileStore = {
  mode:"file", header:null, key:null, raw:null,
  meta:{fileName:null, openedAt:null, savedAt:null, dirty:false},
  async persist(){ const db=state.db; db.updatedAt=new Date().toISOString(); const file=await AdCrypto.lock(db,this.header,this.key); this.meta.dirty=true; await IDB.set("file",file); await IDB.set("meta",this.meta); },
  async saveItem(coll,item,baseRev){ const db=state.db; db[coll]=db[coll]||[]; const i=db[coll].findIndex(x=>x.id===item.id); if(i>=0 && (db[coll][i].rev||0)!==baseRev) throw Object.assign(new Error("conflict"),{conflict:true}); item.rev=(baseRev||0)+1; if(i>=0) db[coll][i]=item; else db[coll].push(item); db.rev=(db.rev||0)+1; await this.persist(); return {item,rev:db.rev}; },
  async deleteItem(coll,id){ const db=state.db; db[coll]=(db[coll]||[]).filter(x=>x.id!==id); db.rev++; await this.persist(); return {rev:db.rev}; },
  async saveSettings(s){ state.db.settings=s; state.db.rev++; await this.persist(); return {rev:state.db.rev}; },
  async saveToFile(){
    const file=await AdCrypto.lock(state.db,this.header,this.key);
    const blob=new Blob([JSON.stringify(file)],{type:"application/json"}); const name="db.json";
    let done=false;
    try{ const f=new File([blob],name,{type:"application/json"}); if(navigator.canShare && navigator.canShare({files:[f]})){ await navigator.share({files:[f],title:"Adjudication Desk database"}); done=true; } }
    catch(e){ if(e && e.name==="AbortError") return false; }
    if(!done) downloadBlob(name,blob);
    this.meta.dirty=false; this.meta.savedAt=new Date().toISOString(); await IDB.set("meta",this.meta); return true;
  }
};

function migrate(db){
  db.schema=db.schema||1;
  if(db.schema>SCHEMA) throw new Error("This database was saved by a newer version of Adjudication Desk. Please use the newer version.");
  const s=Object.assign(clone(DEFAULT_SETTINGS),db.settings||{});
  s.annualReturnDue=Object.assign({},DEFAULT_SETTINGS.annualReturnDue,(db.settings||{}).annualReturnDue||{});
  s.templates=Object.assign({},DEFAULT_SETTINGS.templates,(db.settings||{}).templates||{});
  if(String(s.templates.phrec||"").replace(/\r/g,"").trim()===T_PHREC_V20.trim()) s.templates.phrec=T_PHREC; // v2.0 standard record of PH -> v2.1 standard
  s.oio=Object.assign({},DEFAULT_SETTINGS.oio,(db.settings||{}).oio||{});
  if(!Array.isArray(s.officerLimits)) s.officerLimits=clone(DEFAULT_SETTINGS.officerLimits);
  db.settings=s;
  db.cases=(db.cases||[]).map(normCase);
  db.library=(db.library||[]).map(x=>Object.assign({id:uid(),rev:0,type:"Judgment",title:"",citation:"",date:"",issuer:"",tags:"",summary:"",link:"",verified:false,usedIn:[]},x));
  db.schema=SCHEMA;
  return db;
}
function normCase(c){
  c=Object.assign({id:uid(),rev:0,scnNo:"",din:"",scnDate:"",receivedDate:"",fileNo:"",issuingAuthority:"",adjudicatingAuthority:"",adjDesignation:"",section:"74",fys:"",issues:"",officer:"",
    limitationManual:"",extensionTo:"",stayDays:null,remandDate:"",callBook:"No",callBookReason:"",callBookReview:"",rud:"",scnSummary:"",notes:"",
    phOrderText:"",noticees:[],demands:[],hearings:[],submissions:[],approvals:[],payments:[],allegations:[],attachments:[],log:[]},c);
  ["noticees","demands","hearings","submissions","approvals","payments","allegations","attachments","log"].forEach(k=>{ if(!Array.isArray(c[k])) c[k]=[]; });
  c.noticees.forEach(n=>{ if(n.stage==null) n.stage=0; n.stage=Number(n.stage)||0; if(!n.id) n.id=uid(); });
  c.hearings.forEach(h=>{ if(!h.id) h.id=uid(); if(!h.noticeeId) h.noticeeId="ALL"; if(!h.status) h.status="Fixed"; });
  c.allegations.forEach(a=>{ if(!a.id) a.id=uid(); if(!Array.isArray(a.noticeeIds)) a.noticeeIds=[]; if(!Array.isArray(a.libraryRefs)) a.libraryRefs=[]; });
  return c;
}

/* ---------------- domain rules ---------------- */
function S(){ return state.db.settings; }
function limitation(c,s){
  s=s||S(); let date=null,basis="",warn="";
  if(c.limitationManual){ date=c.limitationManual; basis="Entered manually"; }
  else if(c.remandDate){ date=addMonths(c.remandDate,12*s.remandYears); basis=s.remandYears+" years from communication of the remand direction (s.75(3))"; }
  else if(c.section==="73"||c.section==="74"){
    const fys=parseFys(c.fys).sort();
    if(!fys.length) warn="Enter the financial year(s) to calculate the limitation date.";
    else{ const fy=fys[0], due=s.annualReturnDue[fy];
      if(!due) warn="Annual return due date for FY "+fy+" is not in Settings.";
      else{ const yrs=c.section==="73"?s.yearsS73:s.yearsS74; date=addMonths(due,12*yrs); basis=yrs+" years from the annual return due date for FY "+fy+" ("+fmtD(due)+"), s."+c.section+"(10)"; }
      if(fys.some(f=>f>="2024-25")) warn="FY 2024-25 onwards falls under s.74A, not s."+c.section+"."; }
  } else if(c.section==="74A"){
    if(!c.scnDate) warn="Enter the SCN date to calculate the limitation date.";
    else{ date=addMonths(c.scnDate,s.monthsS74A); basis=s.monthsS74A+" months from the SCN date, s.74A(7)";
      if(c.extensionTo){ const max=addMonths(c.scnDate,s.monthsS74A+s.maxExtS74A); if(c.extensionTo>max) warn="Extension goes beyond the maximum of "+s.maxExtS74A+" months."; date=c.extensionTo; basis+=", extended to "+fmtD(c.extensionTo); } }
  } else warn="No statutory formula for s."+c.section+". Enter the limitation date manually.";
  if(date && num(c.stayDays)){ date=addDays(date,num(c.stayDays)); basis+=" + "+num(c.stayDays)+" days of stay excluded (s.75(1))"; }
  const days=date?daysBetween(todayIso(),date):null;
  return {date,basis,warn,days,target:date?addDays(date,-s.bufferDays):null};
}
function caseStage(c){ if(!c.noticees.length) return 0; return Math.min(...c.noticees.map(n=>Number(n.stage)||0)); }
function isDisposed(c){ return c.noticees.length>0 && c.noticees.every(n=>(Number(n.stage)||0)>=ORDER_STAGE); }
function inCallBook(c){ return c.callBook==="Yes"; }
function disposedOn(c){ const ds=c.noticees.map(n=>n.orderDate).filter(Boolean).sort(); return ds.length?ds[ds.length-1]:null; }
function receivedOn(c){ return c.receivedDate||c.scnDate||(c.log[0]&&c.log[0].at.slice(0,10))||todayIso(); }
function rag(c){ if(isDisposed(c)) return "done"; if(inCallBook(c)) return "callbook"; const L=limitation(c); if(L.days==null) return "unknown"; const s=S(); if(L.days<0) return "lapsed"; if(L.days<=s.redDays) return "red"; if(L.days<=s.amberDays) return "amber"; return "green"; }
function ragBadge(c){ const r=rag(c), L=limitation(c);
  if(r==="done") return '<span class="badge b-grey">Disposed</span>';
  if(r==="callbook") return '<span class="badge b-grey">Call book</span>';
  if(r==="unknown") return '<span class="badge b-grey">Limitation?</span>';
  if(r==="lapsed") return '<span class="badge b-red">Time-barred '+(-L.days)+'d ago</span>';
  return '<span class="badge '+({red:"b-red",amber:"b-amber",green:"b-green"}[r])+'">'+L.days+' days left</span>'; }
function noticeeName(c,id){ if(id==="ALL") return "All noticees"; const n=c.noticees.find(x=>x.id===id); return n?n.name:"(removed)"; }
function demandTotals(c,filter){ const ds=c.demands.filter(filter||(()=>true)); return {tax:sum(ds,d=>d.tax),interest:sum(ds,d=>d.interest),penalty:sum(ds,d=>d.penalty),confTax:sum(ds,d=>d.confTax),confInterest:sum(ds,d=>d.confInterest),confPenalty:sum(ds,d=>d.confPenalty)}; }
function adjournments(c,nid){ return c.hearings.filter(h=>(h.noticeeId===nid||h.noticeeId==="ALL") && h.status==="Adjourned at noticee's request").length; }
/* hearings that concern a noticee (its own and those fixed for all noticees), oldest first */
function hearingsFor(c,nid){ return c.hearings.filter(h=>h.noticeeId===nid||h.noticeeId==="ALL"||nid==="ALL").slice().sort((a,b)=>((a.date||"")+(a.time||"")).localeCompare((b.date||"")+(b.time||""))); }
/* was the additional submission promised at a hearing received? (a reply from that noticee dated on or after the hearing) */
function promiseMet(c,h){ if(!h.promisedBy) return true; return c.submissions.some(s=>(s.noticeeId===h.noticeeId||s.noticeeId==="ALL"||h.noticeeId==="ALL")&&s.date&&s.date>=(h.date||"")&&s.atHearingId!==h.id); }
function computeInterest(d,toDefault){
  const base=d.confTax!=null?d.confTax:d.tax; if(!base||!d.interestFrom) return null;
  const to=d.interestTo||toDefault||todayIso(); const days=daysBetween(d.interestFrom,to); if(days<=0) return 0;
  const rate=num(d.interestRate)!=null?num(d.interestRate):S().interestRate;
  return {amount:Math.round(base*rate/100*days/365),days,rate,from:d.interestFrom,to,base};
}
function linkedCases(c){
  const g=new Set(c.noticees.map(n=>String(n.gstin||"").toUpperCase()).filter(Boolean)); const fy=new Set(parseFys(c.fys));
  if(!g.size) return [];
  return state.db.cases.filter(o=>o.id!==c.id && o.noticees.some(n=>g.has(String(n.gstin||"").toUpperCase()))).map(o=>({c:o,overlap:parseFys(o.fys).filter(f=>fy.has(f))}));
}
function properOfficer(c){
  const lim=S().officerLimits||[]; if(!lim.length) return null;
  const cg=sum(c.demands.filter(d=>d.head==="CGST"||d.head==="Cess"),d=>d.tax), ig=sum(c.demands.filter(d=>d.head==="IGST"),d=>d.tax);
  if(!cg&&!ig) return null;
  const level=lim.find(l=>l.cgstMax==null || (cg<=l.cgstMax && ig<=2*l.cgstMax)) || lim[lim.length-1];
  return {designation:level.designation,cgst:cg,igst:ig};
}
function checks(c){
  const out=[]; const L=limitation(c);
  if(L.warn) out.push({l:"warn",t:L.warn});
  if(L.days!=null && L.days<0 && !isDisposed(c)) out.push({l:"error",t:"The limitation date ("+fmtD(L.date)+") has passed."});
  if(!c.din) out.push({l:"warn",t:"DIN of the SCN not entered."});
  if(!c.noticees.length) out.push({l:"error",t:"No noticee added."});
  const po=properOfficer(c); if(po && c.adjDesignation && po.designation!==c.adjDesignation) out.push({l:"warn",t:"By the amounts (CGST "+inr(po.cgst)+", IGST "+inr(po.igst)+"), the proper officer appears to be "+po.designation+", not "+c.adjDesignation+". Check the monetary limits in Settings."});
  c.noticees.forEach(n=>{
    if(n.gstin && n.gstin.length===15 && !gstinOk(n.gstin)) out.push({l:"warn",t:n.name+": GSTIN "+n.gstin+" fails the check-digit test (O/0, I/1 errors?)."});
    const offered=c.hearings.some(h=>h.noticeeId===n.id||h.noticeeId==="ALL");
    if(!offered && n.stage<ORDER_STAGE) out.push({l:n.stage>=5?"error":"warn",t:n.name+": no personal hearing offered yet (s.75(4))."});
    const adj=adjournments(c,n.id); if(adj>3) out.push({l:"error",t:n.name+": "+adj+" adjournments at the noticee's request; s.75(5) allows not more than three."}); else if(adj===3) out.push({l:"warn",t:n.name+": three adjournments already granted; no further adjournment under s.75(5)."});
    HEADS.forEach(h=>{ const T=demandTotals(c,d=>d.noticeeId===n.id&&d.head===h); if(T.confTax>T.tax+0.5) out.push({l:"error",t:n.name+" ("+h+"): tax confirmed "+inr(T.confTax)+" exceeds tax proposed "+inr(T.tax)+" (s.75(7))."}); if(T.penalty>0 && T.confPenalty>T.penalty+0.5) out.push({l:"error",t:n.name+" ("+h+"): penalty confirmed exceeds penalty proposed (s.75(7))."}); });
    const paid=sum(c.payments.filter(p=>p.noticeeId===n.id),p=>p.tax), prop=demandTotals(c,d=>d.noticeeId===n.id).tax;
    if(paid>0 && prop>0 && paid>=prop-1 && n.stage<ORDER_STAGE) out.push({l:"warn",t:n.name+": payments ("+inr(paid)+") cover the tax proposed. Check whether the proceedings stand concluded on payment (s.73(8) / 74(8) / 74A) and record the closure."});
    if(n.stage>=ORDER_STAGE && !n.orderDate) out.push({l:"warn",t:n.name+": stage is 'Order issued' but the order date is blank."});
    if(n.stage>=ORDER_STAGE && !n.drc07Arn) out.push({l:"warn",t:n.name+": DRC-07 reference not entered."});
  });
  const today=todayIso();
  c.hearings.filter(h=>h.status==="Fixed"&&h.date&&h.date<today).forEach(h=>out.push({l:"warn",t:"Hearing of "+fmtD(h.date)+" ("+noticeeName(c,h.noticeeId)+"): outcome not recorded yet (Personal hearing tab)."}));
  c.hearings.filter(h=>h.promisedBy&&h.promisedBy<today&&!promiseMet(c,h)).forEach(h=>out.push({l:"warn",t:noticeeName(c,h.noticeeId)+": additional submission promised at the hearing of "+fmtD(h.date)+" by "+fmtD(h.promisedBy)+" has not been recorded as received."}));
  const pend=c.demands.filter(d=>(d.decision||"Pending")==="Pending");
  if(c.noticees.some(n=>n.stage>=5) && pend.length) out.push({l:"warn",t:pend.length+" demand row(s) have no decision recorded."});
  const nf=c.allegations.filter(a=>!String(a.finding||"").trim());
  if(c.allegations.length && c.noticees.some(n=>n.stage>=5) && nf.length) out.push({l:"warn",t:nf.length+" allegation(s) have no finding yet (Para-wise tab)."});
  const replied=new Set(c.submissions.map(s=>s.noticeeId)); const unanswered=c.allegations.filter(a=>String(a.finding||"").trim() && !String(a.replyText||"").trim() && (a.noticeeIds.length?a.noticeeIds:c.noticees.map(n=>n.id)).some(id=>replied.has(id)||replied.has("ALL")));
  if(unanswered.length) out.push({l:"warn",t:unanswered.length+" finding(s) do not record the noticee's reply although a reply was filed. Every submission should be dealt with."});
  linkedCases(c).filter(x=>x.overlap.length).forEach(x=>out.push({l:"warn",t:"SCN "+(x.c.scnNo||"(no number)")+" is against the same GSTIN for "+x.overlap.join(", ")+". Check that the same amount is not demanded twice."}));
  if(!out.length) out.push({l:"ok",t:"No problems found."});
  return out;
}

/* ---------------- state, routing, saving ---------------- */
const state={store:null,db:null,status:null,route:{},officerFilter:"",search:"",filterRag:"",filterStage:"",polling:null,keepScroll:false};
function go(h){ if(location.hash===h) render(); else location.hash=h; }
function parseRoute(){ const h=location.hash.replace(/^#\/?/,"").split("?")[0]; const p=h.split("/"); return {view:p[0]||"dash",id:p[1]?decodeURIComponent(p[1]):null,tab:p[2]||"overview"}; }
function getCase(id){ return state.db.cases.find(c=>c.id===id); }
async function saveItem(coll,obj,what,silent){
  const list=state.db[coll]; const old=list.find(x=>x.id===obj.id); const baseRev=old?(old.rev||0):0;
  if(coll==="cases"){ obj.log=obj.log||[]; obj.log.push({at:new Date().toISOString(),by:me()||"?",what:what||"Updated"}); if(obj.log.length>800) obj.log=obj.log.slice(-800); }
  try{
    const r=await state.store.saveItem(coll,obj,baseRev);
    if(state.store===ServerStore){ const it=r.item; const i=list.findIndex(x=>x.id===obj.id); if(i>=0) list[i]=it; else list.push(it); state.db.rev=r.rev; }
    if(!silent) render(); return true;
  }catch(e){
    if(e.conflict){ alert("This record was changed on another device a moment ago. The latest version has been loaded; please make your change again."); await reload(); return false; }
    if(e.auth){ showLogin(); return false; }
    alert("Could not save: "+e.message); return false;
  }
}
const saveCase=(c,what,silent)=>saveItem("cases",c,what,silent);
async function saveSettings(s,quiet){
  try{ const r=await state.store.saveSettings(s); state.db.settings=s; if(r&&r.rev) state.db.rev=r.rev; render(); if(!quiet) toast("Settings saved"); }
  catch(e){ if(e.auth) showLogin(); else alert("Could not save: "+e.message); }
}
async function reload(){ try{ state.db=migrate(await state.store.load()); render(); }catch(e){ if(e.auth) showLogin(); else console.error(e); } }

/* ---------------- generic modal form ---------------- */
function fieldHtml(f,val){
  const id="f_"+f.k; const v=val==null?"":val; let inp;
  if(f.type==="select") inp='<select id="'+id+'" name="'+f.k+'">'+(f.blank?'<option value=""></option>':'')+f.options.map(o=>{ const ov=Array.isArray(o)?o[0]:o, ol=Array.isArray(o)?o[1]:o; return '<option value="'+esc(ov)+'"'+(String(ov)===String(v)?" selected":"")+'>'+esc(ol)+'</option>'; }).join("")+'</select>';
  else if(f.type==="multi") inp='<div class="multi">'+f.options.map(o=>'<label><input type="checkbox" name="'+f.k+'" value="'+esc(o[0])+'"'+((Array.isArray(v)?v:[]).includes(o[0])?" checked":"")+'> '+esc(o[1])+'</label>').join("")+'</div>';
  else if(f.type==="textarea") inp='<textarea id="'+id+'" name="'+f.k+'" rows="'+(f.rows||4)+'">'+esc(v)+'</textarea>';
  else if(f.type==="check") inp='<label class="small"><input type="checkbox" id="'+id+'" name="'+f.k+'"'+(v?" checked":"")+'> '+esc(f.text||"")+'</label>';
  else inp='<input id="'+id+'" name="'+f.k+'" type="'+(f.type==="number"?"text":(f.type||"text"))+'" '+(f.type==="number"?'inputmode="decimal"':'')+' value="'+esc(v)+'" '+(f.ph?'placeholder="'+esc(f.ph)+'"':'')+(f.list?' list="'+f.list+'"':'')+'>';
  return '<div style="'+(f.full||f.type==="textarea"||f.type==="multi"?"grid-column:1/-1":"")+'"><label class="f" for="'+id+'">'+esc(f.label)+'</label>'+inp+(f.help?'<div class="small muted">'+esc(f.help)+'</div>':'')+'</div>';
}
function openForm(title,spec,obj,onSave,opts){
  opts=opts||{};
  const bg=document.createElement("div"); bg.className="modal-bg";
  bg.innerHTML='<form class="modal'+(opts.wide?" wide":"")+'"><h2>'+esc(title)+'</h2>'+(opts.intro?'<p class="small muted">'+opts.intro+'</p>':'')+'<div class="grid2">'+spec.map(f=>fieldHtml(f,obj[f.k])).join("")+'</div>'+(opts.extra||"")+'<div class="row" style="margin-top:16px"><button class="btn" type="submit">'+(opts.saveText||"Save")+'</button><button class="btn sec" type="button" data-x>Cancel</button>'+(opts.onDelete?'<span class="grow"></span><button class="btn danger" type="button" data-del>Delete</button>':'')+'</div></form>';
  document.body.appendChild(bg);
  const form=bg.querySelector("form");
  const first=form.querySelector("input:not([type=checkbox]),select,textarea"); if(first&&window.innerWidth>760) first.focus();
  bg.querySelector("[data-x]").onclick=()=>bg.remove();
  if(opts.onDelete) bg.querySelector("[data-del]").onclick=async()=>{ if(confirm("Delete this entry? This cannot be undone.")){ bg.remove(); await opts.onDelete(); } };
  if(opts.onOpen) opts.onOpen(form);
  form.onsubmit=async ev=>{ ev.preventDefault(); const out=Object.assign({},obj);
    spec.forEach(f=>{ if(f.type==="multi"){ out[f.k]=Array.from(form.querySelectorAll('input[name="'+f.k+'"]:checked')).map(x=>x.value); return; } if(f.type==="check"){ out[f.k]=form.elements[f.k].checked; return; } const el=form.elements[f.k]; let v=el.value; if(f.type==="number") v=num(v); else if(typeof v==="string") v=v.trim(); if(f.upper&&v) v=v.toUpperCase(); out[f.k]=v; });
    if(opts.validate){ const err=opts.validate(out); if(err){ alert(err); return; } }
    bg.remove(); await onSave(out); };
  return bg;
}
function modal(html,wide){ const bg=document.createElement("div"); bg.className="modal-bg"; bg.innerHTML='<div class="modal'+(wide?" wide":"")+'">'+html+'</div>'; document.body.appendChild(bg); bg.addEventListener("click",e=>{ if(e.target.matches("[data-x]")) bg.remove(); }); return bg; }
