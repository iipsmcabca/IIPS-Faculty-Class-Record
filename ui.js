const $=id=>document.getElementById(id),view=$('view'),modal=$('modal'),programs=['MCA','M.Tech IT','M.Tech CS'];
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const options=(arr,v)=>arr.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('');
const input=(label,name,type='text',v='',extra='')=>`<label>${label}<input required type="${type}" name="${name}" value="${esc(v)}" ${extra}></label>`;
function passwordField(label,name,attrs){
 const id='pw-'+name;
 return `<div class="passwordField"><label for="${id}">${label}</label><div><input required type="password" name="${name}" id="${id}" ${attrs}><button type="button" class="reveal" aria-controls="${id}" aria-label="Show ${label.toLowerCase()}" data-label="${label.toLowerCase()}">Show</button></div></div>`;
}
function concealPasswords(){
 document.querySelectorAll('.reveal').forEach(b=>{
 const field=$(b.getAttribute('aria-controls'));if(!field)return;
 field.type='password';b.textContent='Show';b.setAttribute('aria-label','Show '+b.dataset.label);
 });
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)concealPasswords()});
document.addEventListener('submit',concealPasswords,true);
const select=(label,name,arr,v)=>`<label>${label}<select required name="${name}">${options(arr,v)}</select></label>`;
const button=(label,act,id='',cls='')=>`<button type="button" class="${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
const table=(headers,rows)=>rows.length?`<div class="scroll"><table class="${headers[0]==='Faculty'?'summaryTable':headers[0]==='Date'?'recordsTable':'directoryTable'}"><thead><tr>${headers.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map((x,i)=>'<td data-label="'+esc(headers[i])+'"><div>'+x+'</div></td>').join('')+'</tr>').join('')}</tbody></table></div>`:'<p>No matching records.</p>';
const badge=(s,c)=>`<span class="pill ${c}">${esc(s)}</span>`;
let state,program='MCA',page='Reports',token='',busy=false;
function message(text='',good=false){$('msg').textContent=text;$('msg').className=good?'good':'bad'}
async function api(action,data={}){
 if(API==='DEMO')return simulate(action,data);
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(API))throw Error('Connect the Apps Script deployment in config.js first.');
 let result;
 try{result=await (await fetch(API,{method:'POST',credentials:'omit',body:JSON.stringify({...data,action,token})})).json()}
 catch{throw Error('Connection failed. Check deployment access and refresh before resubmitting.')}
 if(result.expired)login();
 if(result.error)throw Error(result.error);
 return result;
}
async function task(fn,btn){
 if(busy)return;
 busy=true;message();
 const label=btn?.textContent;
 if(btn){btn.disabled=true;btn.textContent='Working…'}
 try{await fn()}catch(e){if(modal.open&&$('err'))$('err').textContent=e.message;else{message(e.message);window.scrollTo(0,0)}}
 finally{busy=false;if(btn){btn.disabled=false;btn.textContent=label}}
}
function login(){
 token='';state=null;page='Reports';selectedDay='';adminFilters={};modal.close();
 const admin=program==='Admin';
 $('account').innerHTML=button(admin?'CR sign in':'Admin sign in','program',admin?'MCA':'Admin','link');
 view.innerHTML=`<div class="login"><div class="card"><div class="kicker">${admin?'ADMINISTRATION':'CLASS REPRESENTATIVE'}</div><h1>${admin?'Admin sign in':'Record a class'}</h1><p>${admin?'Review class reports and manage access.':'Select your programme and sign in.'}</p>
 ${admin?'':'<nav>'+programs.map(x=>button(x,'program',x,x===program?'selected':'')).join('')+'</nav>'}
 <form id="login">${input('Email address','email','email','','autocomplete="username"')}${passwordField('Password','password','autocomplete="current-password"')}<button class="primary">Sign in &nbsp; →</button></form>
 ${API==='DEMO'?'<br>'+button('Preview '+program+' workspace','preview') :''}</div><p>Submit within 48 hours of the class ending. If absent, confirm details with classmates. Report errors to the department.</p></div>`;
}
const nameKey=s=>String(s).toLowerCase().replace(/^(dr|mr|mrs|ms|prof)\.?\s+/,'').replace(/\s+/g,' ').trim();
const byName=(a,b)=>nameKey(a.name).localeCompare(nameKey(b.name),'en-IN');
let lastSync=0;
function searchRows(id){
 const field=$(id),container=field.closest('.card'),rows=[...container.querySelectorAll('tbody tr')];
 field.oninput=()=>{
  const query=field.value.trim().toLowerCase();
  let n=0;
  rows.forEach(row=>{row.hidden=!row.cells[0].textContent.toLowerCase().includes(query);if(!row.hidden)n++});
  $(id+'Count').textContent=n+' of '+rows.length;
 };
 field.oninput();
}
function searchField(id,label){
 return '<label class="searchLabel">'+label+' <small id="'+id+'Count" aria-live="polite"></small><input type="search" autocomplete="off" placeholder="Type part of a name" id="'+id+'"></label>';
}
function fillPicker(){
 const query=$('findPerson').value.trim().toLowerCase();
 const items=state.faculty.filter(x=>x.name.toLowerCase().includes(query));
 $('pickerList').innerHTML=items.map(x=>button(esc(x.name),'pick',x.id,$('facultyID').value===x.id?'selected':'')).join('')||'<p>No matching faculty. Try another spelling or refresh the list.</p>';
 $('findPersonCount').textContent=items.length+' of '+state.faculty.length;
}
function openPicker(){
 modal.innerHTML='<div class="line"><h2>Select faculty</h2>'+button('Close','close','','right')+'</div>'+searchField('findPerson','Search faculty')+'<div class="line">'+button('Refresh list','sync')+'<small id="pickerNote" role="status"></small></div><p id="err" class="bad"></p><div id="pickerList"></div>';
 $('findPerson').oninput=fillPicker;fillPicker();modal.showModal();$('findPerson').focus();
 if(Date.now()-lastSync>10000)syncList().catch(e=>{if($('pickerNote'))$('pickerNote').textContent=e.message});
}
let syncing;
async function syncList(){
 if(syncing)return syncing;
 const old=state,session=token;
 if($('pickerNote'))$('pickerNote').textContent='Updating…';
 syncing=(async()=>{
 const latest=await api('state');
 if(session!==token||state!==old||!$('entry'))return;
 if(latest.today!==state.today){modal.close();await refresh();message('A new day has started. Please re-enter the class.');return}
 state=latest;state.faculty.sort(byName);lastSync=Date.now();
 const selected=$('facultyID').value;
 if(selected&&!state.faculty.some(x=>x.id===selected)){$('facultyID').value='';$('chooseFaculty').textContent='Select faculty';message('The previous selection is no longer active. Select another faculty member.')}
 updateSubject();syncSharedControls();
 if($('findPerson')){fillPicker();$('pickerNote').textContent='Updated just now'}
 })();
 try{await syncing}finally{syncing=null}
}
async function refresh(){
 state=await api('state');state.faculty.sort(byName);lastSync=Date.now();
 $('account').innerHTML=button('Refresh','refresh','','link')+button('Change password','password')+button('Sign out','logout');
 if(state.user.program==='Admin')adminView();else crView();
 window.scrollTo(0,0);
}
const two=n=>String(n).padStart(2,'0');
function showTime(t){
 if(!/^\d\d:\d\d$/.test(t))return t||'—';
 const h=Number(t.slice(0,2));return (h%12||12)+t.slice(2)+(h<12?' AM':' PM');
}
function clockRow(key,title){
 const hours=Array.from({length:24},(_,i)=>(i+7)%24).map(h=>'<option value="'+two(h)+'">'+(h===0?'12 AM · midnight':h===12?'12 PM · noon':(h%12||12)+(h<12?' AM':' PM'))+' ('+two(h)+')</option>').join('');
 return '<fieldset class="clock"><legend>'+title+' · IST</legend><div><select required aria-label="'+title+' hour" id="'+key+'H"><option value="">Hour</option>'+hours+'</select><b>:</b><select required aria-label="'+title+' minute" id="'+key+'M">'+options(Array.from({length:60},(_,i)=>two(i)),'00')+'</select></div></fieldset>';
}
function readClock(k){return $(k+'H').value?$(k+'H').value+':'+$(k+'M').value:''}
function mins(t){return Number(t.slice(0,2))*60+Number(t.slice(3))}
function updateTime(){
 const start=readClock('start'),end=readClock('end'),d=mins(end)-mins(start);
 $('duration').textContent=start&&end?(d>0?showTime(start)+' – '+showTime(end)+' · '+d+' min':'End must follow start. Check AM and PM.'):'Select a start time, then a duration or an exact end time.';
 $('endH').setCustomValidity(start&&end&&d<=0?'End must follow start. Check AM and PM.':'');
 document.querySelectorAll('[data-mins]').forEach(el=>{el.disabled=!start||mins(start)+Number(el.dataset.mins)>=1440;el.classList.toggle('selected',!!start&&!!end&&d===Number(el.dataset.mins))});
}
function oldestDate(){
 return new Date(Date.parse(state.today+'T00:00:00Z')-172800000).toISOString().slice(0,10);
}
function listLectures(){}
function startCorrection(id){
 const r=state.records.find(x=>x.id===id);
 if(!r||r.editedAt||state.user.program==='Admin')return;
 if($('entry').dataset.dirty&&!confirm('Replace the unsaved entry with this class record?'))return;
 crView();
 const form=$('entry');
 form.dataset.edit=r.id;
 $('entryHeading').textContent='Edit class record';
 $('entryHelp').textContent='One correction is shared by both CRs. The date and original submitter stay fixed.';
 $('lectureDay').removeAttribute('min');$('lectureDay').value=r.date;$('lectureDay').readOnly=true;
 $('entryHelp').textContent+=' Submitted by '+r.cr+'.';
 const f=state.faculty.find(x=>x.name===r.faculty);
 if(f){
 $('facultyID').value=f.id;$('chooseFaculty').textContent=f.name;updateSubject();
 form.querySelectorAll('[name=subject]').forEach(el=>{if(el.type==='radio')el.checked=el.value===r.subject;else el.value=r.subject});
 }
 if(!f||!new FormData(form).get('subject'))$('entryHelp').textContent+=' The previous faculty or subject is unavailable. Select a current one.';
 form.querySelectorAll('[name=mode]').forEach(el=>el.checked=el.value===r.mode);
 $('status').value=r.status;
 for(const [key,value] of [['start',r.start],['end',r.end],['expected',r.expectedEnd]]){
 if(value){$(key+'H').value=value.slice(0,2);$(key+'M').value=value.slice(3,5)}
 }
 form.elements.topic.value=r.topic||'';form.elements.attendance.value=r.attendance||'';
 $('status').onchange();updateTime();
 $('saveEntry').textContent='Save one-time edit';$('cancelEdit').hidden=false;
 $('entryHeading').scrollIntoView({block:'start'});
}
function syncSharedControls(){
 listLectures();renderHistory();
 const form=$('entry'),id=form.dataset.edit;
 if(id&&!state.records.some(x=>x.id===id&&!x.editedAt)){
 $('saveEntry').disabled=true;
 $('entryHelp').textContent='This edit is no longer available. Return to Class records to see the latest version.';
 }
}
async function checkSharedHistory(){
 if(!token||busy||syncing||document.hidden||!$('entry')||modal.open||Date.now()-lastSync<25000)return;
 const current=state,session=token;
 try{
 const fresh=await api('state');
 if(token!==session||state!==current||busy||!$('entry'))return;
 state.records=fresh.records;
 syncSharedControls();
 }catch(e){if(!token)message(e.message)}
}
setInterval(checkSharedHistory,60000);
document.addEventListener('visibilitychange',checkSharedHistory);
let histScope='all';
function renderFacultyCount(){
 const host=$('facCountRows');if(!host)return;
 const m=new Map();
 state.records.forEach(r=>{const a=m.get(r.faculty)||[0,0];a[r.status==='Present'?0:1]++;m.set(r.faculty,a)});
 const rows=[...m].sort((x,y)=>nameKey(x[0]).localeCompare(nameKey(y[0]),'en-IN'));
 host.innerHTML=rows.length?rows.map(([f,[h,n]])=>`<li><span>${esc(f)}</span><b>${badge(h+' held','good')} ${badge(n+' not held',n?'bad':'')}</b></li>`).join(''):'<li>No classes recorded yet.</li>';
}
function renderHistory(){
 renderFacultyCount();
 if(!$('historyRows'))return;
 document.querySelectorAll('[data-act=hist]').forEach(b=>b.classList.toggle('selected',b.dataset.id===histScope));
 const rows=state.records.filter(r=>histScope==='all'||r.mine);
 $('historyCount').textContent=rows.length+(histScope==='mine'?' submitted by you':' submitted by your section');
 $('historyRows').innerHTML=rows.length?'<ul class="subs">'+rows.map(r=>`<li><div class="line"><b>${esc(r.date)}</b>${badge(r.status==='Present'?'Held':'Not held',r.status==='Present'?'good':'bad')}<span class="right">${r.start?esc(showTime(r.start)+' – '+showTime(r.end)):'—'}</span></div><div>${esc(r.faculty)} · ${esc(r.subject)}${r.mode?' · '+esc(r.mode):''}</div><small>By ${r.mine?'you':esc(r.cr)}${r.editedAt?' · Edited by '+esc(r.editedBy):''}</small>${r.editedAt?'':button('Edit once','correct',r.id,'link')}</li>`).join('')+'</ul>':'<p>No submissions yet.</p>';
}
function subjectsOf(person){
 return (person?.subjects||'').split('\n').map(x=>x.trim()).filter(Boolean);
}
function subjectEditor(person){
 return `<label>Assigned subjects (optional)<textarea rows="5" name="subjects" maxlength="4000" placeholder="Computer Networks&#10;Data Structures">${esc(person.subjects)}</textarea></label><p>Enter one subject per line. Leave blank to let CRs type their own.</p>`;
}
function updateSubject(reset=false){
 const host=$('subjectField'),id=$('facultyID').value;
 const old=reset?'':(host.querySelector('[name=subject]:checked')||host.querySelector('input[type=text]'))?.value||'';
 const names=subjectsOf(state.faculty.find(f=>f.id===id));
 if(!id){host.innerHTML='<label>Subject<input disabled placeholder="Select faculty first"></label>';return}
 host.innerHTML=names.length?`<fieldset class="subjects"><legend>Choose subject</legend>${names.map(s=>`<label><input type="radio" required name="subject" value="${esc(s)}" ${old===s?'checked':''}><span>${esc(s)}</span></label>`).join('')}</fieldset>`:input('Subject','subject','text',old,'placeholder="Type the subject name" maxlength="500"');
}
function facultyDetails(name){
 if(state.user.program!=='Admin')return;
 const person=state.faculty.find(f=>f.name===name),assigned=subjectsOf(person);
 const all=state.records.filter(r=>r.faculty===name);
 const q=Object.fromEntries(new FormData($('filters')));
 const filtered=all.filter(r=>['program','sem','section','mode'].every(k=>q[k]==='All'||r[k]===q[k])&&(!q.from||r.date>=q.from)&&(!q.to||r.date<=q.to));
 const subjects=[...new Set([...assigned,...all.map(r=>r.subject)])].sort();
 modal.classList.add('facultyDetails');
 modal.innerHTML=`<div class="line"><div class="kicker">FACULTY DETAILS</div>${button('Close','close','','right')}</div><h2>${esc(name)}</h2>
 <p>${person?.active==='yes'?'Active':'Archived'} · Assigned subjects</p><p class="subjectTags">${assigned.length?assigned.map(s=>badge(s,'')).join(' '):'None assigned'}</p>
 <div class="grid"><label>Subject<select id="detailSubject"><option value="">All subjects</option>${options(subjects)}</select></label>
 ${filtered.length!==all.length?'<label>Records<select id="detailScope"><option value="all">Full history</option><option value="filtered">Current report filters</option></select></label>':''}</div>
 <div id="detailResults"></div>`;
 function renderDetails(){
  const list=$('detailScope')?.value==='filtered'?filtered:all;
  const data=list.filter(r=>!$('detailSubject').value||r.subject===$('detailSubject').value);
  const held=data.filter(r=>r.status==='Present').length;
  $('detailResults').innerHTML='<div class="line stats">'+[['Reported',data.length],['Present',held],['Absent',data.length-held],['Minutes taught',data.reduce((n,r)=>n+Number(r.minutes||0),0)]].map(([k,n])=>`<div class="stat"><small>${k}</small><b>${n}</b></div>`).join('')+'</div><h3>Class history</h3>'+records(data,true);
 }
 $('detailSubject').onchange=renderDetails;if($('detailScope'))$('detailScope').onchange=renderDetails;
 renderDetails();modal.showModal();modal.scrollTop=0;
}
function crView(){
 const u=state.user;
 view.innerHTML=`<div class="kicker">${esc(u.program)} · SEM ${esc(u.sem)} · SECTION ${esc(u.section)}</div><h1>${esc(u.name)}</h1><div class="card"><div class="line"><h2 id="entryHeading">Class details</h2></div><p id="entryHelp">Submit within 48 hours of the actual or expected class end time (IST).</p><form id="entry"><div class="grid">${input('Class date · IST','date','date',state.today,'id="lectureDay" min="'+oldestDate()+'" max="'+state.today+'"')}<fieldset class="mode"><legend>Class mode</legend>${['Online','Offline'].map(m=>`<label><input required type="radio" name="mode" value="${m}">${m}</label>`).join('')}</fieldset><div class="facultyField">Faculty<input type="hidden" name="faculty" id="facultyID"><button type="button" id="chooseFaculty" aria-haspopup="dialog">Select faculty</button></div><div id="subjectField"></div></div>
 <label>Faculty status<select name="status" required id="status"><option value="">Select status</option><option value="Present">Present · Class held</option><option value="Absent">Absent · Class not held</option></select></label>
 <div id="missed" hidden><div id="expectedTime" hidden><p>Enter when this class was due to end so we can check the 48-hour deadline.</p>${clockRow("expected","Expected end")}</div></div>
 <div id="details" hidden><div class="grid clocks">${clockRow('start','Actual start')}${clockRow('end','Actual end')}</div>
 <div class="line durations"><small>Set duration</small>${[45,50,60,90,120].map(n=>`<button type="button" data-mins="${n}">${n} min</button>`).join('')}</div><p id="duration" role="status"></p>${input('Topic covered','topic')}${select('When was attendance taken?','attendance',['','Starting of lecture','Between Lecture','End of Lecture','No attendance was taken'])}</div>
 <button class="primary" id="saveEntry">Submit class record</button> <button type="button" id="cancelEdit" hidden>Cancel edit</button></form></div><div class="card" id="facultyCount"><h2>Classes by faculty</h2><p>Your section only · all submissions so far.</p><ul class="facCount" id="facCountRows"></ul></div><div class="card" id="history"><div class="line"><h2>Submission history</h2>${button('Refresh','refresh','','right')}</div><p>Shared by all CRs of ${esc(u.program)} · Sem ${esc(u.sem)} · Section ${esc(u.section)}. Other sections cannot see it.</p><nav class="histTabs">${button('Section (all CRs)','hist','all','selected')}${button('Only mine','hist','mine')}</nav><small id="historyCount" role="status"></small><div id="historyRows"></div></div>`;
 $('entry').oninput=()=>{$('entry').dataset.dirty='yes'};
 $('cancelEdit').onclick=()=>{if(!busy)crView()};
 renderHistory();
 function expectedTime(){
 const editing=state.records.find(x=>x.id===$('entry').dataset.edit);
 const required=$('status').value==='Absent'&&(editing?!!editing.expectedEnd:$('lectureDay').value===oldestDate());
 $('expectedTime').hidden=!required;
 $('expectedTime').querySelectorAll('select').forEach(s=>s.disabled=!required);
 }
 $('lectureDay').onchange=()=>{listLectures();expectedTime()};listLectures();
 updateSubject();$('chooseFaculty').onclick=openPicker;
 $('status').onchange=()=>{expectedTime();const hide=$('status').value!=='Present';$('missed').hidden=$('status').value!=='Absent';$('details').hidden=hide;$('details').querySelectorAll('input,select').forEach(e=>e.disabled=hide)};
 $('details').onchange=updateTime;
 document.querySelectorAll('[data-mins]').forEach(el=>el.onclick=()=>{
 const t=mins(readClock('start'))+Number(el.dataset.mins);
 $('endH').value=two(Math.floor(t/60));$('endM').value=two(t%60);updateTime();
 });
 $('status').onchange();updateTime();
}
function records(rows,detail=false,shared=false){
 const drop=shared?1:-1,cut=a=>drop<0?a:a.filter((_,i)=>i!==drop);
 return table(cut(['Date','Lecture','Mode','Faculty','Subject','Status','Class','Actual time','Minutes','Topic','Attendance','CR','Submitted · IST',...(detail?['CR email']:[]),'Correction']),rows.map(r=>cut([... [r.date,r.lectureNo||'—',r.mode||(r.slot?'Scheduled '+showTime(r.slot):'—'),r.faculty,r.subject].map(esc),badge(r.status,r.status==='Present'?'good':'bad'),esc(r.program+' · '+r.sem+' '+r.section),esc(r.start?showTime(r.start)+' – '+showTime(r.end):r.missedNo?'Missed #'+r.missedNo+(r.expectedEnd?' · Due to end '+showTime(r.expectedEnd):''):'—'),...[r.minutes,r.topic||'—',r.attendance||'—',r.cr,r.submitted?.replace(/\d\d:\d\d:\d\d$/,t=>showTime(t.slice(0,5))),...(detail?[r.email||'—']:[])].map(esc),r.editedAt?'Edited by '+esc(r.editedBy)+'<br>'+esc(r.editedAt)+' IST':shared?button('Edit once','correct',r.id,'link'):'Unused'])));

}
let selectedDay='',adminFilters={};
const newest=(a,b)=>String(b.submitted||'').localeCompare(String(a.submitted||''));
function classLog(rows){
 return '<ul class="subs">'+rows.map(r=>{
 const held=r.status==='Present';
 return `<li><div class="line">${button(esc(r.faculty),'details',r.faculty,'facultyLink')}${badge(held?'Held':'Not held',held?'good':'bad')}<span class="right">${held&&r.start?esc(showTime(r.start)+' – '+showTime(r.end)):''}</span></div>
 <div><b>${esc(r.subject)}</b> · ${esc(r.program)} · Sem ${esc(r.sem)} · Section ${esc(r.section)} · ${esc(r.mode)}</div>
 <small>Class on ${esc(r.date)} · Submitted by ${esc(r.cr)} · ${esc(r.submitted)} IST${r.editedAt?' · Edited by '+esc(r.editedBy)+' on '+esc(r.editedAt):''}</small>
 <details data-record="${esc(r.id)}"><summary>Entry details</summary><div>Topic · ${esc(r.topic||'—')}<br>Attendance · ${esc(r.attendance||'—')}<br>Duration · ${held?esc(r.minutes)+' min':'—'}${r.expectedEnd?'<br>Expected end · '+esc(showTime(r.expectedEnd)):''}</div></details></li>`
 }).join('')+'</ul>';
}
function calendar(rows,q){
 const days=new Map();
 rows.forEach(r=>{if(!days.has(r.date))days.set(r.date,[]);days.get(r.date).push(r)});
 if(!selectedDay)selectedDay=Array.from(days.keys()).sort().pop()||q.from||q.to||state.today;
 const month=selectedDay.slice(0,7),first=new Date(month+'-01T00:00:00Z');
 const format=opts=>new Date(selectedDay+'T00:00:00Z').toLocaleDateString('en-IN',{timeZone:'UTC',...opts});
 const n=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
 const cells=Array.from({length:n},(_,i)=>{
 const day=month+'-'+two(i+1),list=days.get(day)||[],held=list.filter(r=>r.status==='Present'),names=[...new Set(held.map(r=>r.faculty))].sort();
 const label=day+' · '+held.length+' held · '+(list.length-held.length)+' not held'+(names.length?' · '+names.join(', '):'');
 return `<button type="button" data-day="${day}" aria-label="${esc(label)}" title="${esc(label)}" aria-pressed="${selectedDay===day}" ${i?'':'style="grid-column:'+((first.getUTCDay()+6)%7+1)+'"'}><b>${i+1}</b>${held.length?'<span class="heldNum">'+held.length+'</span>':''}${list.length>held.length?'<span class="missNum">'+(list.length-held.length)+'</span>':''}${names.slice(0,2).map(name=>'<small>'+esc(name)+'</small>').join('')}${names.length>2?'<small>+'+(names.length-2)+' more</small>':''}</button>`;
 }).join('');
 const daily=(days.get(selectedDay)||[]).slice().sort((a,b)=>a.faculty.localeCompare(b.faculty)||String(a.start).localeCompare(String(b.start)));
 $('calendar').innerHTML=`<div class="line"><h2>Faculty calendar</h2><input type="date" aria-label="Choose class date" class="right" id="jumpDay" value="${selectedDay}"></div>
 <div class="line month"><button type="button" aria-label="Previous month" data-step="-1">‹</button><b>${format({month:'long',year:'numeric'})}</b><button type="button" aria-label="Next month" data-step="1">›</button><button type="button" id="todayBtn" class="right">Today</button></div>
 <p><span class="heldNum">Held</span> <span class="missNum">Not held</span> · Counts show classes. Select a date for faculty details.</p>
 <div class="days">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<strong>'+d+'</strong>').join('')}${cells}</div>
 <div id="daily" aria-live="polite"><h3>${format({weekday:'long',day:'numeric',month:'long',year:'numeric'})}</h3>${daily.length?classLog(daily):'<p>No matching submissions for this date.</p>'}</div>`;
 function choose(day,focus){
 if(!day)return;
 selectedDay=day;calendar(rows,q);
 $('calendar').querySelector(focus)?.focus({preventScroll:true});
 }
 $('jumpDay').onchange=e=>choose(e.target.value,'#jumpDay');
 $('todayBtn').onclick=()=>choose(state.today,'#todayBtn');
 $('calendar').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.day)choose(b.dataset.day,'[aria-pressed=true]');
 if(b.dataset.step){first.setUTCMonth(first.getUTCMonth()+Number(b.dataset.step));choose(first.toISOString().slice(0,10),'[data-step="'+b.dataset.step+'"]')}
 };
}
async function syncAdmin(){
 if(!token||state?.user.program!=='Admin'||!$('filters')||busy||syncing||document.hidden||modal.open||Date.now()-lastSync<15000)return;
 const old=state,session=token;
 try{
 const fresh=await api('state');
 if(session!==token||state!==old||busy||!$('filters')||modal.open)return;
 lastSync=Date.now();
 if(JSON.stringify(state.records)===JSON.stringify(fresh.records)&&fresh.today===state.today)return;
 state.records=fresh.records;state.today=fresh.today;
 const search=$('summarySearch')?.value;
 const focused=document.activeElement===$('summarySearch');
 const open=new Set([...view.querySelectorAll('details[data-record][open]')].map(d=>d.dataset.record));
 const shown=$('logRows')?.querySelectorAll('li').length||0;
 report(shown);
 view.querySelectorAll('details[data-record]').forEach(d=>{if(open.has(d.dataset.record))d.open=true});
 if(focused)$('summarySearch')?.focus({preventScroll:true});
 if(search&&$('summarySearch')){$('summarySearch').value=search;$('summarySearch').oninput()}
 }catch(e){if(token&&$('filters'))message('Automatic update failed. Use Refresh to retry.')}
}
setInterval(syncAdmin,30000);
document.addEventListener('visibilitychange',syncAdmin);
function adminView(){
 view.innerHTML=`<div class="kicker">ADMINISTRATION</div><h1>Class monitoring</h1><nav class="adminNav">${['Reports','Yearwise','History','Faculty','CR access'].map(x=>button(x==='Yearwise'?'Yearwise report':x,'page',x,page===x?'selected':'')).join('')}</nav><div id="panel"></div>`;
 const panel=$('panel');
 if(page==='Yearwise'){yearwise(panel);return}
 if(page==='Reports'||page==='History'){
  const choices=[...new Set([...state.faculty.map(f=>f.name),...state.records.map(r=>r.faculty)])].sort();
  panel.innerHTML=`<details id="filterBox" ${matchMedia("(min-width: 721px)").matches?"open":""}><summary>Report filters</summary><form id="filters" class="grid">${select('Academic year (Jul–Jun)','ay',['All',...[...new Set(state.records.map(r=>ayOf(r.date)).filter(Boolean))].sort().reverse()])}${select('Faculty','faculty',['All',...choices])}${select('Programme','program',['All',...programs])}${select('Class mode','mode',['All','Online','Offline'])}${select('Semester','sem',['All',...Array.from({length:12},(_,i)=>String(i+1))])}${select('Section','section',['All',...new Set(state.records.map(r=>r.section))])}${input('From','from','date')}${input('To','to','date')}</form></details><div id="results"></div>`;
  for(const [k,v] of Object.entries(adminFilters[page]||{})){
    const el=$('filters').elements.namedItem(k);el.value=v;
    if(el.tagName==='SELECT'&&!el.value)el.value='All';
  }
  $('filters').onchange=()=>{if(page==='Reports')selectedDay='';report()};report();return;
 }
 const faculty=page==='Faculty',items=faculty?state.faculty:state.crs;
 panel.innerHTML=`<div class="card"><div class="line"><h2>${faculty?'Faculty directory':'Class representatives'}</h2>${button(faculty?'+ Add faculty':'+ Add CR','add','','primary right')}</div><p>Removing someone keeps historical reports intact.</p>${searchField('directorySearch',faculty?'Search faculty':'Search CRs')}${table(faculty?['Name','Subjects','Status','Actions']:['Name','Class','Email','Status','Actions'],items.map(x=>{
 const active=x.active==='yes',pending=!faculty&&!x.email&&x.active!=='archived';
 return [esc(x.name),...(faculty?[subjectsOf(x).map(esc).join('<br>')||'Not assigned']:[esc(x.program+' · '+x.sem+' '+x.section),esc(x.email||'—')]),badge(active?'Active':pending?'Pending':'Removed',active?'good':''), (faculty?button('Edit subjects','subjects',x.id):button(pending?'Set up':'Edit / reset','edit',x.id))+button(active||pending?'Remove':'Restore','toggle',x.id)];
 }))}</div>`;
 searchRows('directorySearch');
}
const ayOf=d=>{const y=Number(String(d).slice(0,4)),m=Number(String(d).slice(5,7));if(!y)return '';const a=m>=7?y:y-1;return a+'-'+String(a+1).slice(2)};
function report(shown=0){
 const q=Object.fromEntries(new FormData($('filters'))),rows=state.records.filter(r=>['faculty','program','sem','section','mode'].every(k=>q[k]==='All'||r[k]===q[k])&&(!q.ay||q.ay==='All'||ayOf(r.date)===q.ay)&&(!q.from||r.date>=q.from)&&(!q.to||r.date<=q.to));
 const count=Object.values(q).filter(x=>x&&x!=='All').length;
 $('filterBox').querySelector('summary').textContent='Report filters'+(count?' · '+count+' active':'');
 adminFilters[page]=q;
 if(page==='History'){
  rows.sort(newest);
  $('results').innerHTML='<div class="card"><h2>CR submission history</h2><p>Latest submissions first · Times in IST · Filters use the class date</p><small role="status">'+rows.length+' submissions · Updates every 30 seconds</small><div id="logRows"></div><button id="moreLog" type="button">Show more</button></div>';
  let limit=Math.max(0,shown-40);
  function more(){
   limit+=40;
   $('logRows').innerHTML=rows.length?classLog(rows.slice(0,limit)):'<p>No matching submissions.</p>';
   $('moreLog').hidden=limit>=rows.length;
  }
  $('moreLog').onclick=more;more();return;
 }
 const present=rows.filter(r=>r.status==='Present').length,totals=new Map(state.faculty.filter(f=>f.active==='yes'&&(q.faculty==='All'||q.faculty===f.name)).map(f=>[f.name,[0,0,0]]));
 rows.forEach(r=>{const a=totals.get(r.faculty)||[0,0,0];a[r.status==='Present'?0:1]++;a[2]+=Number(r.minutes);totals.set(r.faculty,a)});
 $('results').innerHTML='<div class="line stats">'+[['Reported',rows.length],['Present',present],['Absent',rows.length-present],['Minutes taught',rows.reduce((s,r)=>s+Number(r.minutes),0)]].map(([k,n])=>`<div class="stat"><small>${k}</small><b>${n}</b></div>`).join('')+'</div><div class="card" id="calendar"></div><div class="card"><div class="line"><h2>Faculty summary</h2></div><p>Tap a name for full details. Zero means no matching reports.</p>'+searchField('summarySearch','Search faculty')+table(['Faculty','Present','Absent','Minutes taught'],Array.from(totals,([k,a])=>[button(esc(k),'details',k,'facultyLink'),...a]))+'</div>';
 calendar(rows,q);
 searchRows('summarySearch');
}
let yearSel='',yearProg='All';
function yearwise(panel){
 const years=[...new Set(state.records.map(r=>ayOf(r.date)).filter(Boolean))].sort().reverse();
 if(!years.includes(yearSel))yearSel=years[0]||'';
 const rows=state.records.filter(r=>ayOf(r.date)===yearSel&&(yearProg==='All'||r.program===yearProg));
 const sec=new Map();
 rows.forEach(r=>{const k=[r.program,r.sem,r.section].join('\u0001');if(!sec.has(k))sec.set(k,new Map());const f=sec.get(k),a=f.get(r.faculty)||[0,0,0];a[r.status==='Present'?0:1]++;a[2]+=Number(r.minutes||0);f.set(r.faculty,a)});
 const list=[...sec].map(([k,f])=>[k.split('\u0001'),f]).sort((x,y)=>x[0][0].localeCompare(y[0][0])||Number(x[0][1])-Number(y[0][1])||x[0][2].localeCompare(y[0][2]));
 const held=rows.filter(r=>r.status==='Present').length;
 panel.innerHTML=`<div class="card"><h2>Yearwise report</h2><p>Academic year runs July to June. Select a year, then open a section to see faculty-wise classes.</p><div class="grid"><label>Academic year<select id="ySel">${years.length?options(years,yearSel):'<option value="">No records yet</option>'}</select></label><label>Programme<select id="yProg">${options(['All',...programs],yearProg)}</select></label></div>${searchField('ySearch','Search section or faculty')}</div>`+
 '<div class="line stats">'+[['Sections',list.length],['Reported',rows.length],['Held',held],['Not held',rows.length-held]].map(([k,n])=>`<div class="stat"><small>${k}</small><b>${n}</b></div>`).join('')+'</div>'+
 (list.length?list.map(([[p,sm,sc],f])=>{let h=0,n=0;f.forEach(a=>{h+=a[0];n+=a[1]});const fr=[...f].sort((a,b)=>nameKey(a[0]).localeCompare(nameKey(b[0])));
  return `<details class="card yearSec"><summary><b>${esc(p)} · Sem ${esc(sm)} · Section ${esc(sc)}</b> ${badge(h+' held','good')} ${badge(n+' not held',n?'bad':'')} <small>${f.size} faculty</small></summary>`+table(['Faculty','Held','Not held','Minutes taught'],fr.map(([name,a])=>[button(esc(name),'details',name,'facultyLink'),a[0],a[1],a[2]]))+'</details>'}).join(''):'<div class="card"><p>No classes recorded for this selection.</p></div>');
 $('ySel').onchange=e=>{yearSel=e.target.value;yearwise(panel)};
 $('yProg').onchange=e=>{yearProg=e.target.value;yearwise(panel)};
 const box=$('ySearch'),secs=[...panel.querySelectorAll('.yearSec')];
 box.oninput=()=>{const t=box.value.trim().toLowerCase().split(/\s+/).filter(Boolean);let n=0;secs.forEach(d=>{const head=d.querySelector('summary').textContent.toLowerCase(),trs=[...d.querySelectorAll('tbody tr')];let any=t.every(w=>head.includes(w));const hit=trs.filter(tr=>t.every(w=>(head+' '+tr.textContent).toLowerCase().includes(w)));trs.forEach(tr=>tr.hidden=!any&&t.length&&!hit.includes(tr));d.hidden=t.length&&!any&&!hit.length;if(t.length&&!any&&hit.length)d.open=true;if(!d.hidden)n++});$('ySearchCount').textContent=n+' of '+secs.length+' sections'};
 box.oninput();
}
function edit(x={}){
 const isF=page==='Faculty';
 modal.innerHTML=`<form id="manage"><h2>${isF?(x.id?'Edit subjects':'Add faculty'):x.id?'Set up CR access':'Add CR'}</h2><input type="hidden" name="id" value="${esc(x.id)}"><input type="hidden" name="kind" value="${isF?'faculty':'cr'}">${input('Full name','name','text',x.name,isF&&x.id?'readonly':'')}
 ${isF?subjectEditor(x):input('Email','email','email',x.email)+select('Programme','program',programs,x.program)+'<div class="grid">'+input('Semester','sem','number',x.sem,'min="1" max="12"')+input('Section','section','text',x.section,'maxlength="12"')+'</div><p>Saving activates this account and generates a new password. Existing sessions will end.</p>'}
 <p id="err" class="bad"></p><button class="primary">${isF?(x.id?'Save subjects':'Add faculty'):'Save & issue password'}</button> ${button('Cancel','close')}</form>`;
 modal.showModal();
}
document.onclick=e=>{
 const toggle=e.target.closest('.reveal');
 if(toggle){
 const field=$(toggle.getAttribute('aria-controls')),show=field.type==='password';
 field.type=show?'text':'password';toggle.textContent=show?'Hide':'Show';
 toggle.setAttribute('aria-label',toggle.textContent+' '+toggle.dataset.label);return;
 }
 const btn=e.target.closest('button[data-act]');if(!btn||busy)return;
 const {act,id}=btn.dataset;
 task(async()=>{
 switch(act){
 case 'program':program=id;login();break;
 case 'preview':await api('login',{program});await refresh();break;
 case 'refresh':if($('entry')){await syncList();message('List refreshed. Your entry is unchanged.',true)}else await refresh();break;
 case 'sync':await syncList();break;
 case 'pick':{
 const person=state.faculty.find(x=>x.id===id);if(!person)throw Error('Please select an active faculty member.');
 $('entry').dataset.dirty='yes';const changed=$('facultyID').value!==person.id;
 $('facultyID').value=person.id;$('chooseFaculty').textContent=person.name;updateSubject(changed);modal.close();break;
 }
 case 'logout':try{await api('logout')}finally{login()}break;
 case 'correct':startCorrection(id);break;
 case 'hist':histScope=id;renderHistory();break;
 case 'details':facultyDetails(id);break;
 case 'subjects':edit(state.faculty.find(f=>f.id===id));break;
 case 'page':page=id;adminView();if($('filters')&&Date.now()-lastSync>10000)await refresh();break;
 case 'close':modal.close();modal.innerHTML='';break;
 case 'password':
 if(!state?.user)return;
 modal.innerHTML=`<form id="changePassword"><h2>Change password</h2>
 <p>Use 12 to 128 characters. A memorable phrase works. Saving signs you out on all devices.</p>
 ${passwordField('Current password','currentPassword','autocomplete="current-password"')}
 ${passwordField('New password','newPassword','autocomplete="new-password" minlength="12" maxlength="128"')}
 ${passwordField('Confirm new password','confirmPassword','autocomplete="new-password" minlength="12" maxlength="128"')}
 <p class="bad" id="err" role="alert"></p><button class="primary">Save password</button> ${button('Cancel','close')}</form>`;
 modal.showModal();break;
 case 'add':edit();break;
 case 'edit':edit(state.crs.find(c=>c.id===id));break;
 case 'toggle':{
 const f=page==='Faculty',x=(f?state.faculty:state.crs).find(c=>c.id===id);
 const remove=x.active==='yes'||(!f&&!x.email&&x.active!=='archived');
 if(confirm((remove?'Remove ':'Restore ')+x.name+'? Historical reports will remain.')){
 await api('manage',{kind:f?'faculty':'cr',id,toggle:remove?'off':'on'});await refresh();message(remove?'Removed.':'Restored.',true)
 }break}
 }
 },btn)
};
document.onsubmit=e=>{
 e.preventDefault();
 const data=Object.fromEntries(new FormData(e.target)),action=e.target.getAttribute('id');
 if(action==='filters')return;
 task(async()=>{
 if(action==='entry'&&!data.faculty){openPicker();return}
 if(action==='entry'&&data.status==='Absent'&&!$('expectedTime').hidden)data.expectedEnd=readClock('expected');
 if(action==='entry'&&data.status==='Present'){
 data.start=readClock('start');data.end=readClock('end');
 if(!data.start||!data.end||data.end<=data.start)throw Error('Check class times and AM/PM.');
 if(mins(data.end)-mins(data.start)>180&&!confirm(showTime(data.start)+' – '+showTime(data.end)+' is over 3 hours. Are AM and PM correct?'))return;
 }
 if(action==='entry'&&e.target.dataset.edit){
 const original=state.records.find(x=>x.id===e.target.dataset.edit);
 if(!original||original.editedAt)throw Error('This correction is no longer available.');
 data.editId=original.id;
 if(!confirm('Save this correction? Neither CR can edit this record again.'))return;
 }
 if(action==='login'){const r=await api('login',{...data,program});token=r.token;await refresh();return}
 if(action==='changePassword'){
  if(data.newPassword.trim().length<12)throw Error('Use at least 12 characters.');
  $('err').textContent='';
  if(data.newPassword!==data.confirmPassword)throw Error('New passwords do not match.');
  if(data.currentPassword===data.newPassword)throw Error('Choose a different password.');
  const result=await api(action,{currentPassword:data.currentPassword,newPassword:data.newPassword});
  if(!result.changed)throw Error('Password change could not be confirmed.');
  login();message('Password changed. Sign in again with your new password.',true);return;
 }
 if(action==='manage'&&data.kind==='faculty'&&data.id)data.previousSubjects=state.faculty.find(f=>f.id===data.id)?.subjects||'';
 let r;
 try{r=await api(action,data)}catch(err){
 if(action==='entry'&&token&&$('entry')){try{await syncList()}catch{}}
 throw err;
 }
 modal.close();
 if(r.password){
 modal.innerHTML=`<h2>CR access activated</h2><p>${esc(data.email)} · Save this password now and share it privately. No email was sent.</p><input readonly value="${esc(r.password)}"><br>${button('Done','close','','primary')}`;
 modal.showModal()
 }
 await refresh();
 if(action==='manage'&&data.kind==='faculty'){
 const name=data.name.trim().replace(/\s+/g,' ');
 const added=state.faculty.find(f=>data.id?f.id===data.id:f.name===name&&f.active==='yes');
 if(!added)throw Error('Could not verify this name after saving. Please refresh before retrying.');
 const field=$('directorySearch');field.value=added.name;field.oninput();
 if((added.subjects||'')!==(r.subjects||''))throw Error('Refresh to verify the subject list.');
 message(added.name+(data.id?' · Subjects updated.':' is active.')+' Clear search to see everyone.',true);
 }else message(action==='entry'?(data.editId?'Correction saved. This record is now locked.':'Class report submitted.'):'Directory updated.',true);
 },e.submitter);
};
modal.onclose=()=>{if(!modal.open){modal.classList.remove('facultyDetails');modal.innerHTML=''}};
login();
