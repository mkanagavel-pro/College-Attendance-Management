const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const YEARS = {1:'1st Year', 2:'2nd Year', 3:'3rd Year'};
let studentsCache = [], reportsCache = [], attendanceChoices = {}, cycles = {};
let attYear = null, repYear = 'all', passMode = null, passYear = null, reportsOpen = false, lockScope = null, lockMode = null, dayData = [], dayTab = 'Present';
const localISO = d => new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
const today = localISO(new Date());
$('#todayLabel').textContent = new Date().toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
$('#attendanceDate').value = today;

function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),2800)}
async function api(url, options={}){
  const res=await fetch(url,{...options,headers:{'Content-Type':'application/json',...(options.headers||{})}});
  const data=await res.json().catch(()=>({}));
  if(!res.ok){const e=new Error(data.error||'Something went wrong');e.status=res.status;e.locked=data.locked;e.code=data.code;throw e}
  return data;
}
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
const yearNo = y => parseInt(y,10)||0;

/* ---------- Login / navigation ---------- */
function showApp(user){$('#loginView').classList.add('hidden');$('#appView').classList.remove('hidden');$('#adminName').textContent=user?.name||'Administrator';loadDashboard()}
async function checkSession(){try{const d=await api('/api/me');showApp(d.user)}catch{}}
$('#loginForm').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget);try{const d=await api('/api/login',{method:'POST',body:JSON.stringify({username:f.get('username'),password:f.get('password')})});showApp(d.user)}catch(err){toast(err.message)}});
$('#logoutBtn').onclick=async()=>{try{await api('/api/logout',{method:'POST'})}catch{}resetAttendanceView();studentsVisible=false;reportsOpen=false;$('#appView').classList.add('hidden');$('#loginView').classList.remove('hidden')};
function navigate(page){
  if(page!=='attendance') lockAttendance(true);
  if(page!=='students'&&studentsVisible) hideStudents(true);
  if(page!=='reports'&&reportsOpen) lockReports(true);
  $$('.page').forEach(p=>p.classList.add('hidden'));$('#'+page+'Page').classList.remove('hidden');
  $$('.nav').forEach(n=>n.classList.toggle('active',n.dataset.page===page));
  const titles={dashboard:'Dashboard overview',students:'Student management',attendance:'Daily attendance',reports:'Final attendance reports'};
  $('#pageTitle').textContent=titles[page];
  if(page==='dashboard')loadDashboard();if(page==='students')loadStudents();if(page==='reports')loadReports();
}
$$('.nav').forEach(n=>n.onclick=()=>navigate(n.dataset.page));$$('[data-goto]').forEach(n=>n.onclick=()=>navigate(n.dataset.goto));

/* ---------- Dashboard ---------- */
async function loadDashboard(){try{const d=await api('/api/dashboard?date='+today);$('#statStudents').textContent=d.students;$('#statPresent').textContent=d.present;$('#statAbsent').textContent=d.absent;$('#statLate').textContent=d.late;$('#dashDate').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric'});[1,2,3].forEach(y=>{const r=d.byYear?.[y]||{};$('#y'+y+'Total').textContent=r.students??0;$('#y'+y+'Present').textContent=r.present??0;$('#y'+y+'Absent').textContent=r.absent??0;$('#y'+y+'Late').textContent=r.late??0})}catch(e){toast(e.message)}}

/* ---------- Students ---------- */
let studentsVisible=false;
function setStudentsVisible(v){studentsVisible=v;$('#studentsPanel').classList.toggle('hidden',!v);$('#studentsHidden').classList.toggle('hidden',v);$('#stuChangePw').classList.toggle('hidden',!v);$('#toggleStudents').textContent=v?'🙈 Hide students':'👁 Unhide students';$('#hiddenInfo').textContent=studentsCache.length?studentsCache.length+' students are saved safely. Click “Unhide students” to view and edit.':'Click “Unhide students” to view and edit.'}
async function hideStudents(silent){try{await api('/api/lock/lock',{method:'POST',body:JSON.stringify({scope:'students'})})}catch{}setStudentsVisible(false);if(!silent)toast('Student list hidden')}
$('#toggleStudents').onclick=()=>studentsVisible?hideStudents(false):openLock('students','unlock');
$('#unhideBtn').onclick=()=>openLock('students','unlock');
$('#stuChangePw').onclick=()=>openLock('students','change');
async function loadStudents(){
  if(!studentsVisible){setStudentsVisible(false);return}
  try{studentsCache=await api('/api/students');renderStudents();setStudentsVisible(true)}
  catch(e){if(e.locked)setStudentsVisible(false);toast(e.message)}
}
function renderStudents(){const q=$('#studentSearch').value.toLowerCase();const rows=studentsCache.filter(s=>(s.name+' '+s.roll_no).toLowerCase().includes(q));$('#studentsBody').innerHTML=rows.map(s=>`<tr><td><span class="person">${esc(s.name)}</span><span class="sub">${esc(s.college)}</span></td><td>${esc(s.roll_no)}</td><td>${esc(s.department)}</td><td><span class="ybadge y${yearNo(s.year)}">${esc(s.year)}</span></td><td>${esc(s.start_date)}</td><td><button class="mini-btn" onclick="editStudent(${s.id})">Edit</button> <button class="mini-btn" onclick="deleteStudent(${s.id})">Delete</button></td></tr>`).join('')||'<tr><td colspan="6" class="empty">No students found. Add your first student.</td></tr>'}
$('#studentSearch').oninput=renderStudents;
function openModal(student){const form=$('#studentForm');form.reset();form.elements.id.value=student?.id||'';form.elements.name.value=student?.name||'';form.elements.roll_no.value=student?.roll_no||'';form.elements.college.value=student?.college||'Government Arts and Science College, Mettur';form.elements.department.value=student?.department||'Department of Computer Science';form.elements.year.value=student?.year||'';form.elements.start_date.value=student?.start_date||today;form.elements.email.value=student?.email||'';$('#modalTitle').textContent=student?'Edit student':'Add student';$('#studentModal').classList.remove('hidden')}
$('#addStudentBtn').onclick=()=>openModal();$('#closeModal').onclick=$('#cancelModal').onclick=()=>$('#studentModal').classList.add('hidden');
window.editStudent=id=>{const s=studentsCache.find(x=>x.id===id);if(s)openModal(s)};
window.deleteStudent=async id=>{if(!confirm('Delete this student and their attendance records?'))return;try{await api('/api/students/'+id,{method:'DELETE'});toast('Student deleted');loadStudents();loadDashboard()}catch(e){toast(e.message)}};
$('#studentForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget),obj=Object.fromEntries(f.entries()),id=obj.id;delete obj.id;try{await api(id?'/api/students/'+id:'/api/students',{method:id?'PUT':'POST',body:JSON.stringify(obj)});$('#studentModal').classList.add('hidden');toast(id?'Student updated':'Student added — list is hidden');studentsVisible=false;loadStudents();loadDashboard()}catch(err){if(err.code==='DUPLICATE_ROLL')alert(err.message);else toast(err.message)}};

/* ---------- Year password modal (unlock / reset / change) ---------- */
function openPass(mode, year){
  passMode=mode; passYear=year;
  const names={unlock:'Unlock '+YEARS[year]+' attendance',reset:'Reset '+YEARS[year],change:'Change '+YEARS[year]+' password'};
  $('#passTitle').textContent=names[mode];
  $('#passSub').textContent=mode==='unlock'?'Enter the password for this year to mark attendance.':mode==='reset'?'This deletes all attendance of '+YEARS[year]+' and starts fresh from the date you choose.':'Enter the current password and a new one.';
  $('#dateRow').classList.toggle('hidden',mode!=='reset');$('#newRow').classList.toggle('hidden',mode!=='change');
  $('#passLabel').textContent=mode==='change'?'Current password':YEARS[year]+' password';
  $('#passDate').value=today;$('#passInput').value='';$('#newInput').value='';$('#newInput').required=mode==='change';
  $('#passSubmit').textContent=mode==='unlock'?'Unlock':mode==='reset'?'Reset now':'Update password';
  $('#passModal').classList.remove('hidden');setTimeout(()=>$('#passInput').focus(),50);
}
const closePass=()=>$('#passModal').classList.add('hidden');
$('#closePass').onclick=$('#cancelPass').onclick=closePass;
$('#passForm').onsubmit=async e=>{
  e.preventDefault();const pw=$('#passInput').value;
  try{
    if(passMode==='unlock'){await api('/api/year/unlock',{method:'POST',body:JSON.stringify({year:passYear,password:pw})});closePass();await showAttendance(passYear)}
    else if(passMode==='reset'){await api('/api/year/reset',{method:'POST',body:JSON.stringify({year:passYear,password:pw,start_date:$('#passDate').value})});closePass();toast(YEARS[passYear]+' reset. Counting from '+$('#passDate').value);cycles[passYear]=$('#passDate').value;if(attYear===passYear){$('#attendanceDate').value=$('#passDate').value;await loadAttendance()}loadReports();loadDashboard()}
    else{await api('/api/year/password',{method:'POST',body:JSON.stringify({year:passYear,current:pw,next:$('#newInput').value})});closePass();toast('Password changed for '+YEARS[passYear])}
  }catch(err){toast(err.message)}
};

/* ---------- Attendance (one year at a time) ---------- */
$$('.year-card').forEach(c=>c.onclick=()=>{const y=Number(c.dataset.year);if(attYear===y&&!$('#attendancePanel').classList.contains('hidden'))return;openPass('unlock',y)});
function resetAttendanceView(){attYear=null;$('#attendancePanel').classList.add('hidden');$$('.year-card').forEach(c=>{c.classList.remove('active');$('#lock'+c.dataset.year).textContent='🔒 Password required'})}
async function lockAttendance(silent){if(attYear===null&&silent)return;resetAttendanceView();try{await api('/api/year/lock',{method:'POST'})}catch{}if(!silent)toast('Attendance locked')}
async function showAttendance(y){
  attYear=y;
  $$('.year-card').forEach(c=>{const on=Number(c.dataset.year)===y;c.classList.toggle('active',on);$('#lock'+c.dataset.year).textContent=on?'🔓 Unlocked':'🔒 Password required'});
  $('#attTitle').textContent=YEARS[y]+' attendance';
  $('#attendancePanel').className='panel ypanel y'+y;
  await loadAttendance();
}
async function loadAttendance(){
  if(!attYear)return;
  try{
    const date=$('#attendanceDate').value||today;
    const d=await api('/api/attendance?year='+attYear+'&date='+encodeURIComponent(date));
    const rows=d.rows;cycles[attYear]=d.start_date;
    $('#attendanceDate').min=d.start_date||'';
    $('#attInfo').textContent=d.start_date?'Counting from '+d.start_date+'. Choose one option for every student, then save.':'Choose one option for every student, then save.';
    attendanceChoices={};rows.forEach(r=>attendanceChoices[r.id]=r.status||'Present');
    $('#attendanceBody').innerHTML=rows.map(s=>`<tr><td><span class="person">${esc(s.name)}</span><span class="sub">${esc(s.department)} · ${esc(s.year)}</span></td><td>${esc(s.roll_no)}</td><td><div class="radio-set">${['Present','Absent','Late'].map(st=>`<label class="radio-pill ${st.toLowerCase()}"><input type="radio" name="att-${s.id}" value="${st}" ${attendanceChoices[s.id]===st?'checked':''} onchange="setAttendance(${s.id},'${st}')">${st}</label>`).join('')}</div></td></tr>`).join('');
    $('#noStudentsAttendance').classList.toggle('hidden',rows.length>0);$('#saveAttendance').disabled=!rows.length;
  }catch(e){if(e.locked){resetAttendanceView();openPass('unlock',attYear||1)}toast(e.message)}
}
window.setAttendance=(id,status)=>attendanceChoices[id]=status;
$('#attendanceDate').onchange=loadAttendance;
$('#saveAttendance').onclick=async()=>{
  const date=$('#attendanceDate').value;
  try{await api('/api/attendance',{method:'POST',body:JSON.stringify({year:attYear,date,records:Object.entries(attendanceChoices).map(([student_id,status])=>({student_id:Number(student_id),status}))})});toast(YEARS[attYear]+' attendance saved');loadDashboard()}
  catch(e){toast(e.message)}
};
$('#attReset').onclick=()=>attYear&&openPass('reset',attYear);
$('#attChangePw').onclick=()=>attYear&&openPass('change',attYear);
$('#attLock').onclick=()=>lockAttendance(false);

/* ---------- Reports ---------- */
$$('#reportTabs .tab').forEach(t=>t.onclick=()=>{repYear=t.dataset.ry;$$('#reportTabs .tab').forEach(x=>x.classList.toggle('active',x===t));loadReports()});
async function loadReports(){
  if(!reportsOpen){setReportsOpen(false);return}
  try{
    [reportsCache,cycles]=await Promise.all([api('/api/reports?year='+repYear),api('/api/year/cycles')]);
    renderCycles();renderReports();$('#reportTotal').textContent=reportsCache.length;
    $('#downloadAll').textContent='↓ Download '+(repYear==='all'?'All Years':YEARS[repYear])+' PDF';
  }catch(e){if(e.locked)setReportsOpen(false);toast(e.message)}
}
function renderCycles(){
  const ys=repYear==='all'?[1,2,3]:[Number(repYear)];
  $('#cycleCards').innerHTML=ys.map(y=>`<div class="cycle y${y}"><div><b>${YEARS[y]}</b><small>${cycles[y]?'Counting from '+esc(cycles[y]):'Counting from the first attendance date'}</small></div><button class="mini-btn" onclick="openPass('reset',${y})">↺ Reset</button></div>`).join('');
}
window.openPass=openPass;
function renderReports(){const q=$('#reportSearch').value.toLowerCase();const rows=reportsCache.filter(r=>(r.name+' '+r.roll_no).toLowerCase().includes(q));$('#reportsBody').innerHTML=rows.map(r=>`<tr><td><span class="person">${esc(r.name)}</span><span class="sub">${esc(r.roll_no)}</span></td><td><span class="ybadge y${r.year_no}">${esc(r.year)}</span></td><td>${r.present}</td><td>${r.absent}</td><td>${r.late}</td><td class="pct">${r.percentage.toFixed(2)}%</td><td><button class="mini-btn" onclick="downloadStudent(${r.id})">↓ PDF</button></td></tr>`).join('')||'<tr><td colspan="7" class="empty">No students found.</td></tr>'}
$('#reportSearch').oninput=renderReports;
function reportHtml(rows,title){const body=rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(r.roll_no)}</td><td>${esc(r.college||'Government Arts and Science College, Mettur')}</td><td>${esc(r.department||'Department of Computer Science')}</td><td>${esc(r.year)}</td><td>${esc(r.start_date||'')}</td><td>${r.present}</td><td>${r.absent}</td><td>${r.late}</td><td><b>${Number(r.percentage).toFixed(2)}%</b></td></tr>`).join('');return `<!doctype html><html><head><meta charset="utf-8"><title>Attendance Report - ${esc(title)}</title><style>body{font-family:Arial,sans-serif;padding:28px;color:#17233d}h1{text-align:center;font-size:21px;margin-bottom:5px}.sub{text-align:center;color:#3657bb;font-weight:bold;margin-bottom:5px}.tag{text-align:center;font-size:11px;color:#667085;margin-bottom:25px}table{width:100%;border-collapse:collapse;font-size:10px}th,td{border:1px solid #dce1eb;padding:8px;text-align:left}th{background:#edf1fc}.total{margin-top:18px;font-size:13px;font-weight:bold;text-align:right}.sign{display:flex;justify-content:space-between;gap:40px;margin-top:70px;page-break-inside:avoid}.sign div{width:42%;text-align:center;font-size:12px;font-weight:bold}.sign span{display:block;border-top:1.5px solid #17233d;margin-bottom:8px}.sign small{font-weight:normal;color:#667085;font-size:10px}footer{margin-top:30px;font-size:10px;color:#667085;text-align:center}</style></head><body><h1>Government Arts and Science College, Mettur</h1><div class="sub">Department of Computer Science</div><div class="tag">FINAL STUDENT ATTENDANCE REPORT · ${esc(title.toUpperCase())} · 90 DAYS = 100%</div><table><thead><tr><th>Student Name</th><th>Register No.</th><th>College</th><th>Department</th><th>Year</th><th>Start Date</th><th>Present</th><th>Absent</th><th>Late</th><th>Final %</th></tr></thead><tbody>${body}</tbody></table><div class="total">Total Students: <b>${rows.length}</b></div><div class="sign"><div><span></span>Class In-charge</div><div><span></span>Head of the Department<br><small>Department of Computer Science</small></div></div><footer>Percentage = Present Days ÷ 90 × 100. Late and Absent are reported separately. Generated on ${new Date().toLocaleDateString()}.</footer><script>window.onload=()=>setTimeout(()=>window.print(),350)<\/script></body></html>`}
function printRows(rows,title){const w=window.open('','_blank');if(!w){toast('Please allow pop-ups to download the PDF.');return}w.document.open();w.document.write(reportHtml(rows,title));w.document.close()}
window.downloadStudent=id=>{const r=reportsCache.find(x=>x.id===id);if(r)printRows([r],r.year)};
$('#downloadAll').onclick=()=>{if(!reportsCache.length){toast('No student reports to download');return}printRows(reportsCache,repYear==='all'?'All Years':YEARS[repYear])};
/* ---------- Dashboard: who is present / absent ---------- */
$$('.mini[data-y]').forEach(b=>b.onclick=()=>openDay(Number(b.dataset.y),b.dataset.st));
async function openDay(y,st){
  try{
    const d=await api('/api/dashboard/year/'+y+'?date='+today);
    dayData=d.rows;dayTab=st;
    $('#dayTitle').textContent=YEARS[y]+' · today';
    $('#daySub').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
    renderDay();$('#dayModal').classList.remove('hidden');
  }catch(e){toast(e.message)}
}
function renderDay(){
  const keys=['Present','Absent','Late','Not marked'],g={};keys.forEach(k=>g[k]=[]);
  dayData.forEach(r=>g[r.status||'Not marked'].push(r));
  $('#dayTabs').innerHTML=keys.map(k=>`<button type="button" class="tab dt-${k.replace(' ','').toLowerCase()} ${k===dayTab?'active':''}" data-dt="${k}">${k} (${g[k].length})</button>`).join('');
  const rows=g[dayTab];
  $('#dayList').innerHTML=rows.length?rows.map((r,i)=>`<div class="day-row"><span class="day-no">${i+1}</span><div><b>${esc(r.name)}</b><small>${esc(r.roll_no)}</small></div></div>`).join(''):'<div class="empty">No students in this list.</div>';
}
$('#dayTabs').onclick=e=>{const b=e.target.closest('[data-dt]');if(!b)return;dayTab=b.dataset.dt;renderDay()};
$('#closeDay').onclick=()=>$('#dayModal').classList.add('hidden');
$('#dayModal').addEventListener('click',e=>{if(e.target.id==='dayModal')$('#dayModal').classList.add('hidden')});

/* ---------- Student-list and Reports passwords ---------- */
const SCOPE_NAME={students:'student list',reports:'final reports'};
function openLock(scope,mode){
  lockScope=scope;lockMode=mode;
  $('#lockTitle').textContent=mode==='unlock'?(scope==='students'?'Unhide student list':'Unlock final reports'):'Change '+SCOPE_NAME[scope]+' password';
  $('#lockSub').textContent=mode==='unlock'?(scope==='students'?'Enter the student-list password to view, edit or delete students.':'Enter the reports password to view and download the reports.'):'Enter the current password and a new one.';
  $('#lockLabel').textContent=mode==='change'?'Current password':'Password';
  $('#lockNewRow').classList.toggle('hidden',mode!=='change');$('#lockNew').required=mode==='change';
  $('#lockInput').value='';$('#lockNew').value='';
  $('#lockSubmit').textContent=mode==='unlock'?'Unlock':'Update password';
  $('#lockModal').classList.remove('hidden');setTimeout(()=>$('#lockInput').focus(),50);
}
const closeLock=()=>$('#lockModal').classList.add('hidden');
$('#closeLock').onclick=$('#cancelLock').onclick=closeLock;
$('#lockForm').onsubmit=async e=>{
  e.preventDefault();const pw=$('#lockInput').value;
  try{
    if(lockMode==='unlock'){
      await api('/api/lock/unlock',{method:'POST',body:JSON.stringify({scope:lockScope,password:pw})});closeLock();
      if(lockScope==='students'){setStudentsVisible(true);await loadStudents();toast('Student list unhidden')}
      else{setReportsOpen(true);await loadReports();toast('Final reports unlocked')}
    }else{
      await api('/api/lock/password',{method:'POST',body:JSON.stringify({scope:lockScope,current:pw,next:$('#lockNew').value})});closeLock();toast('Password changed for the '+SCOPE_NAME[lockScope]);
    }
  }catch(err){toast(err.message)}
};
function setReportsOpen(v){reportsOpen=v;$('#reportsLocked').classList.toggle('hidden',v);$('#reportsContent').classList.toggle('hidden',!v);$('#repActions').classList.toggle('hidden',!v)}
async function lockReports(silent){try{await api('/api/lock/lock',{method:'POST',body:JSON.stringify({scope:'reports'})})}catch{}setReportsOpen(false);if(!silent)toast('Final reports locked')}
$('#repUnlockBtn').onclick=()=>openLock('reports','unlock');
$('#repLock').onclick=()=>lockReports(false);
$('#repChangePw').onclick=()=>openLock('reports','change');

checkSession();
