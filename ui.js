const $=id=>document.getElementById(id),view=$('view'),modal=$('modal'),programs=['MCA','M.Tech IT','M.Tech CS'];
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const options=(arr,v)=>arr.map(x=>`<option ${x===v?'selected':''}>${esc(x)}</option>`).join('');
const input=(label,name,type='text',v='',extra='')=>`<label>${label}<input required type="${type}" name="${name}" value="${esc(v)}" ${extra}></label>`;
const select=(label,name,arr,v)=>`<label>${label}<select required name="${name}">${options(arr,v)}</select></label>`;
const button=(label,act,id='',cls='')=>`<button type="button" class="${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
const table=(headers,rows)=>rows.length?`<div class="scroll"><table><thead><tr>${headers.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:'<p>No matching records.</p>';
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
 token='';state=null;page='Reports';modal.close();
 const admin=program==='Admin';
 $('account').innerHTML=button(admin?'CR sign in':'Admin sign in','program',admin?'MCA':'Admin','link');
 view.innerHTML=`<div class="login"><div class="card"><div class="kicker">${admin?'ADMINISTRATION':'CLASS REPRESENTATIVE'}</div><h1>${admin?'Admin sign in':'Record a class'}</h1><p>${admin?'Review class reports and manage access.':'Select your programme and sign in.'}</p>
 ${admin?'':'<nav>'+programs.map(x=>button(x,'program',x,x===program?'selected':'')).join('')+'</nav>'}
 <form id="login">${input('Email address','email','email','','autocomplete="username"')}${input('Password','password','password','','autocomplete="current-password"')}<button class="primary">Sign in &nbsp; →</button></form>
 ${API==='DEMO'?'<br>'+button('Preview '+program+' workspace','preview') :''}</div><p>Submit on the same day after each class or at day’s end. If absent, confirm details with classmates. Report errors to the department.</p></div>`;
}
async function refresh(){
 state=await api('state');
 $('account').innerHTML=button('Refresh','refresh','','link')+(state.user.program==='Admin'?button('Change password','password'):'')+button('Sign out','logout');
 if(state.user.program==='Admin')adminView();else crView();
 window.scrollTo(0,0);
}
function crView(){
 const u=state.user;
 view.innerHTML=`<div class="kicker">${esc(u.program)} · SEM ${esc(u.sem)} · SECTION ${esc(u.section)}</div><h1>${esc(u.name)}</h1><div class="card"><h2>Lecture details</h2><form id="entry"><div class="grid">${input('Lecture date · IST','date','date',state.today,'readonly')}${input('Scheduled start','slot','time')}<label>Faculty<select name="faculty" required><option value="">Select faculty</option>${state.faculty.map(f=>`<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select></label>${input('Subject','subject')}</div>
 <label>Faculty status<select name="status" required id="status"><option value="">Select status</option><option value="Present">Present · Class held</option><option value="Absent">Absent · Class not held</option></select></label>
 <div id="details" hidden><div class="grid">${input('Actual start','start','time')}${input('Actual end','end','time')}</div>${input('Topic covered','topic')}${select('When was attendance taken?','attendance',['','Starting of lecture','Between Lecture','End of Lecture','No attendance was taken'])}</div>
 <button class="primary">Submit class record</button></form></div><div class="card"><h2>My reports today</h2>${records(state.records)}</div>`;
 $('status').onchange=()=>{const hide=$('status').value!=='Present';$('details').hidden=hide;$('details').querySelectorAll('input,select').forEach(e=>e.disabled=hide)};
 $('status').onchange();
}
function records(rows){
 return table(['Date','Slot','Faculty','Subject','Status','Class','Actual time','Minutes','Topic','Attendance','CR','Submitted · IST'],rows.map(r=>[... [r.date,r.slot,r.faculty,r.subject].map(esc),badge(r.status,r.status==='Present'?'good':'bad'),esc(r.program+' · '+r.sem+' '+r.section),esc(r.start?r.start+' – '+r.end:'—'),...[r.minutes,r.topic||'—',r.attendance||'—',r.cr,r.submitted].map(esc)]));
}
function adminView(){
 view.innerHTML=`<div class="kicker">ADMINISTRATION</div><h1>Class monitoring</h1><nav>${['Reports','Faculty','CR access'].map(x=>button(x,'page',x,page===x?'selected':'')).join('')}</nav><div id="panel"></div>`;
 const panel=$('panel');
 if(page==='Reports'){
  const choices=[...new Set([...state.faculty.map(f=>f.name),...state.records.map(r=>r.faculty)])].sort();
  panel.innerHTML=`<form id="filters" class="grid">${select('Faculty','faculty',['All',...choices])}${select('Programme','program',['All',...programs])}${select('Semester','sem',['All',...Array.from({length:12},(_,i)=>String(i+1))])}${select('Section','section',['All',...new Set(state.records.map(r=>r.section))])}${input('From','from','date')}${input('To','to','date')}</form><div id="results"></div>`;
  $('filters').onchange=report;report();return;
 }
 const faculty=page==='Faculty',items=faculty?state.faculty:state.crs;
 panel.innerHTML=`<div class="card"><div class="line"><h2>${faculty?'Faculty directory':'Class representatives'}</h2>${button(faculty?'+ Add faculty':'+ Add CR','add','','primary right')}</div><p>Removing someone keeps historical reports intact.</p>${table(faculty?['Name','Status','Actions']:['Name','Class','Email','Status','Actions'],items.map(x=>{
 const active=x.active==='yes',pending=!faculty&&!x.email&&x.active!=='archived';
 return [esc(x.name),...(faculty?[]:[esc(x.program+' · '+x.sem+' '+x.section),esc(x.email||'—')]),badge(active?'Active':pending?'Pending':'Removed',active?'good':''), (faculty?'':button(pending?'Set up':'Edit / reset','edit',x.id))+button(active||pending?'Remove':'Restore','toggle',x.id)];
 }))}</div>`;
}
function report(){
 const q=Object.fromEntries(new FormData($('filters'))),rows=state.records.filter(r=>['faculty','program','sem','section'].every(k=>q[k]==='All'||r[k]===q[k])&&(!q.from||r.date>=q.from)&&(!q.to||r.date<=q.to));
 const present=rows.filter(r=>r.status==='Present').length,totals=new Map();
 rows.forEach(r=>{const a=totals.get(r.faculty)||[0,0,0];a[r.status==='Present'?0:1]++;a[2]+=Number(r.minutes);totals.set(r.faculty,a)});
 $('results').innerHTML='<div class="line">'+[['Reported',rows.length],['Present',present],['Absent',rows.length-present],['Minutes taught',rows.reduce((s,r)=>s+Number(r.minutes),0)]].map(([k,n])=>`<div class="stat"><small>${k}</small><b>${n}</b></div>`).join('')+'</div><div class="card"><h2>Faculty summary</h2><p>Only submitted reports are counted. Missing reports do not count as absences.</p>'+table(['Faculty','Present','Absent','Minutes taught'],Array.from(totals,([k,a])=>[esc(k),...a]))+'</div><div class="card"><h2>Class records</h2>'+records(rows)+'</div>';
}
function edit(x={}){
 const isF=page==='Faculty';
 modal.innerHTML=`<form id="manage"><h2>${isF?'Add faculty':x.id?'Set up CR access':'Add CR'}</h2><input type="hidden" name="id" value="${esc(x.id)}"><input type="hidden" name="kind" value="${isF?'faculty':'cr'}">${input('Full name','name','text',x.name)}
 ${isF?'':input('Email','email','email',x.email)+select('Programme','program',programs,x.program)+'<div class="grid">'+input('Semester','sem','number',x.sem,'min="1" max="12"')+input('Section','section','text',x.section,'maxlength="12"')+'</div><p>Saving activates this account and generates a new password. Existing sessions will end.</p>'}
 <p id="err" class="bad"></p><button class="primary">${isF?'Add faculty':'Save & issue password'}</button> ${button('Cancel','close')}</form>`;
 modal.showModal();
}
document.onclick=e=>{
 const btn=e.target.closest('button[data-act]');if(!btn||busy)return;
 const {act,id}=btn.dataset;
 task(async()=>{
 switch(act){
 case 'program':program=id;login();break;
 case 'preview':await api('login',{program});await refresh();break;
 case 'refresh':await refresh();break;
 case 'logout':try{await api('logout')}finally{login()}break;
 case 'page':page=id;adminView();break;
 case 'close':modal.close();modal.innerHTML='';break;
 case 'password':
 if(state?.user?.program!=='Admin')return;
 modal.innerHTML=`<form id="changePassword"><h2>Change admin password</h2>
 <p>Use 12 to 128 characters. All admin sessions will end after you save.</p>
 ${input('Current password','currentPassword','password','','autocomplete="current-password"')}
 ${input('New password','newPassword','password','','autocomplete="new-password" minlength="12" maxlength="128"')}
 ${input('Confirm new password','confirmPassword','password','','autocomplete="new-password" minlength="12" maxlength="128"')}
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
 if(action==='login'){const r=await api('login',{...data,program});token=r.token;await refresh();return}
 if(action==='changePassword'){
  $('err').textContent='';
  if(data.newPassword!==data.confirmPassword)throw Error('New passwords do not match.');
  if(data.currentPassword===data.newPassword)throw Error('Choose a different password.');
  const result=await api(action,{currentPassword:data.currentPassword,newPassword:data.newPassword});
  if(!result.changed)throw Error('Password change could not be confirmed.');
  login();message('Password changed. Sign in again with your new password.',true);return;
 }
 const r=await api(action,data);
 modal.close();
 if(r.password){
 modal.innerHTML=`<h2>CR access activated</h2><p>${esc(data.email)} · Save this password now and share it privately. No email was sent.</p><input readonly value="${esc(r.password)}"><br>${button('Done','close','','primary')}`;
 modal.showModal()
 }
 await refresh();message(action==='entry'?'Class report submitted.':'Directory updated.',true);
 },e.submitter);
};
modal.onclose=()=>{if(!modal.open)modal.innerHTML=''};
login();
