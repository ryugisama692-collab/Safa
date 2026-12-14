const API_BASE='https://safasocial-api.ryugisama692.workers.dev';
const dialog=document.getElementById('messageDialog');const title=document.getElementById('dialogTitle');const text=document.getElementById('dialogText');function notify(t,m){title.textContent=t;text.textContent=m;dialog.showModal()}document.getElementById('closeDialog').addEventListener('click',()=>dialog.close());document.querySelectorAll('.like-btn').forEach(btn=>btn.addEventListener('click',()=>{const liked=btn.getAttribute('aria-pressed')==='true';btn.setAttribute('aria-pressed',String(!liked));btn.classList.toggle('liked',!liked);btn.querySelector('span').textContent=liked?'♡':'♥';btn.querySelector('small').textContent=liked?'0':'1'}));document.querySelectorAll('.comment-btn').forEach(btn=>btn.addEventListener('click',()=>notify('Komentar','Fitur komentar akan diaktifkan pada tahap berikutnya.')));document.querySelectorAll('.share-btn').forEach(btn=>btn.addEventListener('click',async()=>{try{await navigator.share({title:'SafaSocial',text:'Lihat SafaSocial'});}catch(e){notify('Bagikan','Bagikan video SafaSocial kepada temanmu.')}}));const videoInput=document.getElementById('videoInput');
const uploadPanel=document.querySelector('.upload-panel');
const draftPanel=document.createElement('section');
draftPanel.className='draft-panel';
draftPanel.hidden=true;
draftPanel.innerHTML='<div class="draft-heading"><strong>Pratinjau video</strong><span class="local-tag">Draf lokal</span></div><video class="draft-preview" controls playsinline></video><label for="draftCaption">Caption</label><textarea id="draftCaption" maxlength="500" placeholder="Ceritakan sesuatu tentang video ini..."></textarea><div class="draft-meta" id="draftMeta"></div><div class="draft-actions"><button type="button" id="saveDraftBtn">Simpan draf di HP</button><button type="button" id="cancelDraftBtn" class="secondary-btn">Batal</button></div><p class="draft-note">Draf hanya tersimpan di browser/perangkat ini. Belum dipublikasikan ke feed SafaSocial.</p><div class="saved-drafts"><strong>Draf tersimpan</strong><div id="draftList"></div></div>';
uploadPanel.insertAdjacentElement('afterend',draftPanel);
const draftVideo=draftPanel.querySelector('.draft-preview');
const draftCaption=draftPanel.querySelector('#draftCaption');
const draftMeta=draftPanel.querySelector('#draftMeta');
const draftList=draftPanel.querySelector('#draftList');
let selectedVideo=null;
let previewUrl=null;
let draftDb=null;
function openDraftDb(){return new Promise((resolve,reject)=>{const request=indexedDB.open('SafaSocialLocalDrafts',1);request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('drafts'))db.createObjectStore('drafts',{keyPath:'id'});};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});}
async function withDraftStore(mode,work){const db=draftDb||await openDraftDb();draftDb=db;return new Promise((resolve,reject)=>{const tx=db.transaction('drafts',mode);const store=tx.objectStore('drafts');let result;try{result=work(store);}catch(err){reject(err);return;}tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Penyimpanan draf dibatalkan.'));});}
async function refreshDrafts(){try{const db=draftDb||await openDraftDb();draftDb=db;const rows=await new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readonly');const req=tx.objectStore('drafts').getAll();req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error);});draftList.replaceChildren();if(!rows.length){draftList.textContent='Belum ada draf.';return;}rows.sort((a,b)=>b.createdAt-a.createdAt).forEach(item=>{const row=document.createElement('div');row.className='draft-row';const info=document.createElement('div');const name=document.createElement('strong');name.textContent=item.caption||item.name;const meta=document.createElement('small');meta.textContent=new Date(item.createdAt).toLocaleString('id-ID')+' · '+(item.size/1024/1024).toFixed(1)+' MB';info.append(name,meta);const del=document.createElement('button');del.type='button';del.className='delete-draft';del.textContent='Hapus';del.addEventListener('click',async()=>{await withDraftStore('readwrite',s=>s.delete(item.id));refreshDrafts();});row.append(info,del);draftList.append(row);});}catch(err){draftList.textContent='Penyimpanan lokal tidak tersedia di browser ini.';}}
videoInput.addEventListener('change',e=>{const file=e.target.files?.[0];if(!file)return;if(!file.type.startsWith('video/')){notify('File tidak valid','Pilih file video.');videoInput.value='';return;}if(file.size>500*1024*1024){notify('Video terlalu besar','Untuk draf lokal di HP, pilih video maksimal 500 MB.');videoInput.value='';return;}selectedVideo=file;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=URL.createObjectURL(file);draftVideo.src=previewUrl;draftCaption.value='';draftMeta.textContent=file.name+' · '+(file.size/1024/1024).toFixed(1)+' MB';draftPanel.hidden=false;draftPanel.scrollIntoView({behavior:'smooth',block:'start'});refreshDrafts();});
draftPanel.querySelector('#cancelDraftBtn').addEventListener('click',()=>{selectedVideo=null;draftPanel.hidden=true;videoInput.value='';draftVideo.pause();draftVideo.removeAttribute('src');draftVideo.load();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;});
draftPanel.querySelector('#saveDraftBtn').addEventListener('click',async()=>{if(!selectedVideo)return;const button=draftPanel.querySelector('#saveDraftBtn');button.disabled=true;button.textContent='Menyimpan...';try{await withDraftStore('readwrite',s=>s.put({id:crypto.randomUUID(),name:selectedVideo.name,type:selectedVideo.type,size:selectedVideo.size,caption:draftCaption.value.trim(),createdAt:Date.now(),blob:selectedVideo}));notify('Draf tersimpan','Video tersimpan di browser HP ini. Video belum dipublikasikan.');selectedVideo=null;videoInput.value='';await refreshDrafts();}catch(err){notify('Gagal menyimpan','Penyimpanan perangkat tidak mencukupi atau tidak tersedia.');}finally{button.disabled=false;button.textContent='Simpan draf di HP';}});
refreshDrafts();['searchBtn','discoverBtn','inboxBtn','profileBtn'].forEach(id=>document.getElementById(id).addEventListener('click',()=>notify('Segera hadir','Bagian ini masuk tahap pengembangan berikutnya.')));

const authDialog=document.getElementById('authDialog');
const authForm=document.getElementById('authForm');
const authTitle=document.getElementById('authTitle');
const authHint=document.getElementById('authHint');
const authSubmit=document.getElementById('authSubmit');
const authSwitch=document.getElementById('authSwitch');
const displayNameWrap=document.getElementById('displayNameWrap');
const accountBtn=document.getElementById('accountBtn');
const passwordInput=document.getElementById('authPassword');
let authMode='login';
let currentUser=null;
function setAuthMode(mode){authMode=mode;const registering=mode==='register';authTitle.textContent=registering?'Buat akun SafaSocial':'Selamat datang';authHint.textContent=registering?'Daftar dengan username dan password.':'Masuk ke akun SafaSocial kamu.';authSubmit.textContent=registering?'Daftar':'Masuk';authSwitch.textContent=registering?'Sudah punya akun? Masuk':'Belum punya akun? Daftar';displayNameWrap.hidden=!registering;passwordInput.autocomplete=registering?'new-password':'current-password';}
authSwitch.addEventListener('click',()=>setAuthMode(authMode==='login'?'register':'login'));
document.getElementById('closeAuth').addEventListener('click',()=>authDialog.close());
accountBtn.addEventListener('click',async()=>{if(currentUser){const ok=confirm('Keluar dari akun @'+currentUser.username+'?');if(!ok)return;await fetch(API_BASE+'/api/auth/logout',{method:'POST'});currentUser=null;updateAccount();notify('Berhasil keluar','Kamu sudah keluar dari SafaSocial.');return;}setAuthMode('login');authDialog.showModal();});
function updateAccount(){accountBtn.textContent=currentUser?'@'+currentUser.username:'Masuk';accountBtn.classList.toggle('signed-in',Boolean(currentUser));}
async function readApiResponse(response){const raw=await response.text();if(!raw.trim())throw new Error('Server mengirim respons kosong (HTTP '+response.status+'). Coba muat ulang halaman.');let data;try{data=JSON.parse(raw);}catch{throw new Error('Server mengirim respons yang bukan JSON (HTTP '+response.status+'). Periksa koneksi lalu coba lagi.');}return data;}
async function loadCurrentUser(){try{const r=await fetch(API_BASE+'/api/me',{headers:{'accept':'application/json'}});const data=await readApiResponse(r);if(data.ok)currentUser=data.user;}catch(e){}updateAccount();}
authForm.addEventListener('submit',async e=>{e.preventDefault();authSubmit.disabled=true;authSubmit.textContent='Memproses...';const payload={username:document.getElementById('authUsername').value.trim(),password:passwordInput.value};if(authMode==='register')payload.displayName=document.getElementById('authDisplayName').value.trim();try{const r=await fetch(API_BASE+'/api/auth/'+(authMode==='register'?'register':'login'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});const data=await readApiResponse(r);if(!r.ok||!data.ok){let message=data.error||('Permintaan gagal (HTTP '+r.status+').');if(data.code)message+='\\nKode: '+data.code;if(data.detail)message+='\\nDetail: '+data.detail;if(data.diagnosticId)message+='\\nID diagnostik: '+data.diagnosticId;throw new Error(message);}currentUser=data.user;updateAccount();authDialog.close();authForm.reset();notify(authMode==='register'?'Akun berhasil dibuat':'Berhasil masuk','Selamat datang, '+currentUser.displayName+'!');}catch(err){notify('Tidak berhasil',err.message||'Coba lagi.');}finally{authSubmit.disabled=false;authSubmit.textContent=authMode==='register'?'Daftar':'Masuk';}});
loadCurrentUser();

const profileDialog=document.getElementById('profileDialog');
const profileFollow=document.getElementById('profileFollow');
let viewedProfile=null;
document.getElementById('closeProfile').addEventListener('click',()=>profileDialog.close());
document.getElementById('profileBtn').addEventListener('click',async()=>{
 if(!currentUser){setAuthMode('login');authDialog.showModal();return;}
 await showProfile(currentUser.username);
});
async function showProfile(username){
 const message=document.getElementById('profileMessage');
 message.textContent='Memuat profil...';
 profileDialog.showModal();
 try{
  const response=await fetch(API_BASE+'/api/users/'+encodeURIComponent(username));
  const data=await readApiResponse(response);
  if(!response.ok||!data.ok)throw new Error(data.error||'Profil tidak dapat dimuat.');
  viewedProfile=data.profile;
  document.getElementById('profileAvatar').textContent=(viewedProfile.displayName||viewedProfile.username||'S').slice(0,1).toUpperCase();
  document.getElementById('profileName').textContent=viewedProfile.displayName;
  document.getElementById('profileHandle').textContent='@'+viewedProfile.username;
  document.getElementById('profileBio').textContent=viewedProfile.bio||'Belum ada bio.';
  document.getElementById('profilePosts').textContent=viewedProfile.postCount;
  document.getElementById('profileFollowers').textContent=viewedProfile.followerCount;
  document.getElementById('profileFollowing').textContent=viewedProfile.followingCount;
  document.getElementById('profileJoined').textContent='Bergabung '+new Date(viewedProfile.createdAt+'Z').toLocaleDateString('id-ID',{month:'long',year:'numeric'});
  profileFollow.hidden=viewedProfile.isOwnProfile;
  profileFollow.textContent=viewedProfile.isFollowing?'Mengikuti':'Ikuti';
  message.textContent='Profil akun SafaSocial.';
 }catch(error){message.textContent=error.message||'Terjadi kesalahan.';profileFollow.hidden=true;}
}
profileFollow.addEventListener('click',async()=>{
 if(!viewedProfile)return;
 profileFollow.disabled=true;
 try{
  const response=await fetch(API_BASE+'/api/users/'+encodeURIComponent(viewedProfile.id)+'/follow',{method:viewedProfile.isFollowing?'DELETE':'POST'});
  const data=await readApiResponse(response);
  if(!response.ok||!data.ok)throw new Error(data.error||'Aksi gagal.');
  viewedProfile.isFollowing=data.following;
  viewedProfile.followerCount=data.followerCount;
  document.getElementById('profileFollowers').textContent=data.followerCount;
  profileFollow.textContent=data.following?'Mengikuti':'Ikuti';
 }catch(error){notify('Tidak berhasil',error.message||'Coba lagi.');}
 finally{profileFollow.disabled=false;}
});
