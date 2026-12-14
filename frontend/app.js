const API_BASE='https://safasocial-api.ryugisama692.workers.dev';
const dialog=document.getElementById('messageDialog');const title=document.getElementById('dialogTitle');const text=document.getElementById('dialogText');function notify(t,m){title.textContent=t;text.textContent=m;dialog.showModal()}document.getElementById('closeDialog').addEventListener('click',()=>dialog.close());document.querySelectorAll('.like-btn').forEach(btn=>btn.addEventListener('click',()=>{const liked=btn.getAttribute('aria-pressed')==='true';btn.setAttribute('aria-pressed',String(!liked));btn.classList.toggle('liked',!liked);btn.querySelector('span').textContent=liked?'♡':'♥';btn.querySelector('small').textContent=liked?'0':'1'}));document.querySelectorAll('.comment-btn').forEach(btn=>btn.addEventListener('click',()=>notify('Komentar','Fitur komentar akan diaktifkan pada tahap berikutnya.')));document.querySelectorAll('.share-btn').forEach(btn=>btn.addEventListener('click',async()=>{try{await navigator.share({title:'SafaSocial',text:'Lihat SafaSocial'});}catch(e){notify('Bagikan','Bagikan video SafaSocial kepada temanmu.')}}));const videoInput=document.getElementById('videoInput');
const uploadPanel=document.querySelector('.upload-panel');
const draftPanel=document.createElement('section');
draftPanel.className='draft-panel';
draftPanel.hidden=true;
draftPanel.innerHTML='<div class="draft-heading"><strong>Pratinjau video</strong><span class="local-tag">Draf lokal</span></div><video class="draft-preview" controls playsinline></video><label for="draftCaption">Caption</label><textarea id="draftCaption" maxlength="500" placeholder="Ceritakan sesuatu tentang video ini..."></textarea><div class="draft-meta" id="draftMeta"></div><p class="draft-note">Unggah langsung akan aktif setelah bucket R2 dan binding MEDIA dikonfigurasi. Batas jalur unggah langsung: 50 MB. Draf lokal tetap bisa disimpan di HP.</p><div class="draft-actions"><button type="button" id="publishVideoBtn">Upload &amp; publikasikan</button><button type="button" id="saveDraftBtn" class="secondary-btn">Simpan draf di HP</button><button type="button" id="cancelDraftBtn" class="secondary-btn">Batal</button></div><p class="draft-note" id="publishStatus"></p><div class="saved-drafts"><strong>Draf tersimpan</strong><div id="draftList"></div></div>';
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
draftPanel.querySelector('#publishVideoBtn').addEventListener('click',async()=>{
 if(!currentUser){setAuthMode('login');authDialog.showModal();return;}
 const status=draftPanel.querySelector('#publishStatus');const button=draftPanel.querySelector('#publishVideoBtn');
 if(!selectedVideo){status.textContent='Pilih file video dari HP terlebih dahulu.';return;}
 if(selectedVideo.size>50*1024*1024){status.textContent='Unggahan langsung dibatasi 50 MB. Video lebih besar tetap dapat disimpan sebagai draf lokal.';return;}
 const form=new FormData();form.append('video',selectedVideo,selectedVideo.name);form.append('caption',draftCaption.value.trim());
 button.disabled=true;button.textContent='Mengunggah...';status.textContent='Mengirim video ke penyimpanan SafaSocial...';
 try{
  const response=await fetch(API_BASE+'/api/videos/upload',{method:'POST',body:form});
  const data=await readApiResponse(response);if(!response.ok||!data.ok)throw new Error(data.error||'Unggahan gagal.');
  status.textContent='Video berhasil diunggah dan diterbitkan.';notify('Video diterbitkan','Video sudah disimpan di penyimpanan SafaSocial.');
  selectedVideo=null;videoInput.value='';await loadFeed(false,'latest');await refreshDrafts();
 }catch(error){status.textContent=error.message||'Unggahan gagal.';}
 finally{button.disabled=false;button.textContent='Upload & publikasikan';}
});
draftPanel.querySelector('#cancelDraftBtn').addEventListener('click',()=>{selectedVideo=null;draftPanel.hidden=true;videoInput.value='';draftVideo.pause();draftVideo.removeAttribute('src');draftVideo.load();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;});
draftPanel.querySelector('#saveDraftBtn').addEventListener('click',async()=>{if(!selectedVideo)return;const button=draftPanel.querySelector('#saveDraftBtn');button.disabled=true;button.textContent='Menyimpan...';try{await withDraftStore('readwrite',s=>s.put({id:crypto.randomUUID(),name:selectedVideo.name,type:selectedVideo.type,size:selectedVideo.size,caption:draftCaption.value.trim(),createdAt:Date.now(),blob:selectedVideo}));notify('Draf tersimpan','Video tersimpan di browser HP ini. Video belum dipublikasikan.');selectedVideo=null;videoInput.value='';await refreshDrafts();}catch(err){notify('Gagal menyimpan','Penyimpanan perangkat tidak mencukupi atau tidak tersedia.');}finally{button.disabled=false;button.textContent='Simpan draf di HP';}});
refreshDrafts();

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

const searchDialog=document.getElementById('searchDialog');
const searchInput=document.getElementById('searchInput');
const searchResults=document.getElementById('searchResults');
let searchTimer=null;
function openSearch(){searchDialog.showModal();searchInput.focus();}
document.getElementById('searchBtn').addEventListener('click',openSearch);
document.getElementById('discoverBtn').addEventListener('click',openSearch);
document.getElementById('closeSearch').addEventListener('click',()=>searchDialog.close());
searchInput.addEventListener('input',()=>{
 clearTimeout(searchTimer);
 const query=searchInput.value.trim();
 if(query.length<2){searchResults.textContent='Ketik minimal 2 karakter untuk mencari.';return;}
 searchResults.textContent='Mencari...';
 searchTimer=setTimeout(()=>runSearch(query),300);
});
async function runSearch(query){
 try{
  const response=await fetch(API_BASE+'/api/search?q='+encodeURIComponent(query));
  const data=await readApiResponse(response);
  if(!response.ok||!data.ok)throw new Error(data.error||'Pencarian gagal.');
  searchResults.replaceChildren();
  if(!data.users.length&&!data.videos.length){searchResults.textContent='Tidak ada hasil yang cocok.';return;}
  if(data.users.length){
   const heading=document.createElement('h3');heading.textContent='Kreator';searchResults.append(heading);
   data.users.forEach(user=>{
    const item=document.createElement('button');item.type='button';item.className='search-user';
    const avatar=document.createElement('span');avatar.className='search-avatar';avatar.textContent=user.avatarKey|| (user.displayName||user.username).slice(0,1).toUpperCase();
    const info=document.createElement('span');const name=document.createElement('strong');name.textContent=user.displayName;const handle=document.createElement('small');handle.textContent='@'+user.username;info.append(name,handle);item.append(avatar,info);
    item.addEventListener('click',()=>{searchDialog.close();showProfile(user.username);});searchResults.append(item);
   });
  }
  if(data.videos.length){
   const heading=document.createElement('h3');heading.textContent='Video';searchResults.append(heading);
   data.videos.forEach(video=>{
    const item=document.createElement('div');item.className='search-video';
    const caption=document.createElement('p');caption.textContent=video.caption||'Video tanpa caption';
    const by=document.createElement('small');by.textContent='@'+video.username+' · ♥ '+video.likeCount;
    item.append(caption,by);searchResults.append(item);
   });
  }
 }catch(error){searchResults.textContent=error.message||'Pencarian gagal.';}
}
async function loadFeed(following=false,sort='popular'){
 const feed=document.getElementById('feed');
 try{
  const response=await fetch(API_BASE+'/api/feed?limit=20'+(following?'&following=1':'&sort='+encodeURIComponent(sort)));
  const data=await readApiResponse(response);
  if(!response.ok||!data.ok)throw new Error(data.error||'Feed belum dapat dimuat.');
  feed.replaceChildren();
  if(!data.items.length){
   const empty=document.createElement('div');empty.className='feed-empty';
   const heading=document.createElement('strong');heading.textContent='Belum ada video';
   const note=document.createElement('p');note.textContent='Video kreator akan muncul di sini setelah fitur publikasi diaktifkan.';
   empty.append(heading,note);feed.append(empty);return;
  }
  data.items.forEach(video=>{
   const card=document.createElement('article');card.className='video-card';
   const stage=document.createElement('div');stage.className='video-stage real-video-stage';
   const player=document.createElement('video');player.className='feed-video';player.controls=true;player.playsInline=true;player.preload='metadata';player.dataset.src=video.mediaUrl;
   if(video.thumbnailUrl)player.poster=video.thumbnailUrl;
   stage.append(player);if(feedVideoObserver)feedVideoObserver.observe(player);else player.src=player.dataset.src;
   const info=document.createElement('div');info.className='video-info';
   const author=document.createElement('button');author.type='button';author.className='video-author';author.textContent='@'+video.username;author.addEventListener('click',()=>showProfile(video.username));
   const caption=document.createElement('p');caption.textContent=video.caption||'';
   info.append(author,caption);
   const actions=document.createElement('div');actions.className='actions';
   const like=document.createElement('button');like.type='button';like.className='action like-btn';like.setAttribute('aria-label','Suka');like.setAttribute('aria-pressed',String(Boolean(video.likedByMe)));if(video.likedByMe)like.classList.add('liked');like.innerHTML='<span>'+(video.likedByMe?'♥':'♡')+'</span><small>'+video.likeCount+'</small>';
   like.addEventListener('click',async()=>{
    if(!currentUser){setAuthMode('login');authDialog.showModal();return;}
    like.disabled=true;
    try{const r=await fetch(API_BASE+'/api/videos/'+encodeURIComponent(video.id)+'/like',{method:'POST'});const d=await readApiResponse(r);if(!r.ok||!d.ok)throw new Error(d.error||'Tidak bisa menyukai video.');like.classList.toggle('liked',d.liked);like.setAttribute('aria-pressed',String(d.liked));like.querySelector('span').textContent=d.liked?'♥':'♡';like.querySelector('small').textContent=d.likeCount;video.likedByMe=d.liked;video.likeCount=d.likeCount;}catch(e){notify('Tidak berhasil',e.message);}finally{like.disabled=false;}
   });
   const comment=document.createElement('button');comment.type='button';comment.className='action comment-btn';comment.innerHTML='<span>◯</span><small>'+video.commentCount+'</small>';
   comment.addEventListener('click',()=>openComments(video));
   const share=document.createElement('button');share.type='button';share.className='action share-btn';share.innerHTML='<span>↗</span><small>Bagikan</small>';share.addEventListener('click',async()=>{try{await navigator.share({title:'SafaSocial',text:video.caption||'Lihat video ini di SafaSocial',url:location.href});}catch{}});
   actions.append(like,comment,share);card.append(stage,info,actions);feed.append(card);
  });
 }catch(error){feed.replaceChildren();const empty=document.createElement('div');empty.className='feed-empty';empty.textContent=error.message||'Feed gagal dimuat.';feed.append(empty);}
}
const feedVideoObserver=('IntersectionObserver' in window)?new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){const video=entry.target;if(!video.src&&video.dataset.src)video.src=video.dataset.src;feedVideoObserver.unobserve(video);}}),{rootMargin:'320px 0px'}):null;\nconst commentDialog=document.getElementById('commentDialog');
const commentList=document.getElementById('commentList');
const commentForm=document.getElementById('commentForm');
let activeCommentVideo=null;
document.getElementById('closeComments').addEventListener('click',()=>commentDialog.close());
let replyParentId=null;
function clearReplyTarget(){replyParentId=null;const panel=document.getElementById('replyingTo');panel.hidden=true;document.getElementById('replyingToLabel').textContent='';}
document.getElementById('cancelReply').addEventListener('click',clearReplyTarget);
async function openComments(video){
 activeCommentVideo=video;clearReplyTarget();commentDialog.showModal();commentList.textContent='Memuat komentar...';
 try{
  const r=await fetch(API_BASE+'/api/videos/'+encodeURIComponent(video.id)+'/comments');const d=await readApiResponse(r);if(!r.ok||!d.ok)throw new Error(d.error||'Komentar gagal dimuat.');
  commentList.replaceChildren();if(!d.items.length){commentList.textContent='Belum ada komentar.';return;}
  const replies=new Map();d.items.filter(item=>item.parentId).forEach(item=>{if(!replies.has(item.parentId))replies.set(item.parentId,[]);replies.get(item.parentId).push(item);});
  d.items.filter(item=>!item.parentId).forEach(item=>{
   const thread=document.createElement('div');thread.className='comment-thread';
   const row=document.createElement('div');row.className='comment-item';
   const user=document.createElement('strong');user.textContent='@'+item.username;
   const body=document.createElement('p');body.textContent=item.body;
   const reply=document.createElement('button');reply.type='button';reply.className='comment-reply';reply.textContent='Balas';reply.addEventListener('click',()=>{if(!currentUser){setAuthMode('login');authDialog.showModal();return;}replyParentId=item.id;document.getElementById('replyingToLabel').textContent='Membalas @'+item.username;document.getElementById('replyingTo').hidden=false;document.getElementById('commentInput').focus();});
   row.append(user,body,reply);thread.append(row);
   (replies.get(item.id)||[]).forEach(answer=>{const child=document.createElement('div');child.className='comment-item comment-reply-item';const name=document.createElement('strong');name.textContent='@'+answer.username;const text=document.createElement('p');text.textContent=answer.body;child.append(name,text);thread.append(child);});
   commentList.append(thread);
  });
 }catch(e){commentList.textContent=e.message;}
}
commentForm.addEventListener('submit',async event=>{
 event.preventDefault();if(!activeCommentVideo)return;if(!currentUser){commentDialog.close();setAuthMode('login');authDialog.showModal();return;}
 const field=document.getElementById('commentInput');const button=commentForm.querySelector('button');const body=field.value.trim();if(!body)return;button.disabled=true;
 try{const payload={body};if(replyParentId)payload.parentId=replyParentId;const r=await fetch(API_BASE+'/api/videos/'+encodeURIComponent(activeCommentVideo.id)+'/comments',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});const d=await readApiResponse(r);if(!r.ok||!d.ok)throw new Error(d.error||'Komentar gagal dikirim.');field.value='';clearReplyTarget();await openComments(activeCommentVideo);}catch(e){notify('Komentar gagal',e.message);}finally{button.disabled=false;}
});
document.querySelectorAll('.feed-tabs button').forEach((tab,index)=>tab.addEventListener('click',()=>{
 document.querySelectorAll('.feed-tabs button').forEach(x=>x.classList.remove('active'));tab.classList.add('active');
 if(index===1&&!currentUser){setAuthMode('login');authDialog.showModal();return;}
 if(index===1){loadFeed(true);return;}
 loadFeed(false,index===2?'latest':'popular');
}));


loadFeed();

const profileDialog=document.getElementById('profileDialog');
const profileFollow=document.getElementById('profileFollow');
const profileTabs=document.getElementById('profileTabs');
document.getElementById('closeProfileVideoPlayer').addEventListener('click',()=>{const player=document.getElementById('profileVideoPlayer');player.pause();player.removeAttribute('src');player.load();document.getElementById('profileVideoPlayerDialog').close();});
document.getElementById('profileVideoPlayerDialog').addEventListener('close',()=>{const player=document.getElementById('profileVideoPlayer');player.pause();player.removeAttribute('src');player.load();});
const profileVideoGrid=document.getElementById('profileVideoGrid');
let activeProfileTab='posts';
async function loadProfileVideos(type='posts'){
 if(!viewedProfile)return;
 activeProfileTab=type;profileVideoGrid.textContent='Memuat video...';
 profileTabs.querySelectorAll('button').forEach(button=>button.classList.toggle('active',button.dataset.profileTab===type));
 try{
  const response=await fetch(API_BASE+'/api/users/'+encodeURIComponent(viewedProfile.username)+'/videos?type='+encodeURIComponent(type));
  const data=await readApiResponse(response);if(!response.ok||!data.ok)throw new Error(data.error||'Video tidak dapat dimuat.');
  profileVideoGrid.replaceChildren();
  if(!data.items.length){const empty=document.createElement('p');empty.className='profile-message profile-empty';empty.textContent=type==='liked'?'Kamu belum menyukai video publik.':'Belum ada video yang dipublikasikan.';profileVideoGrid.append(empty);return;}
  data.items.forEach(video=>{
   const item=document.createElement('button');item.type='button';item.className='profile-video-item';
   const thumb=document.createElement('div');thumb.className='profile-video-thumb';
   if(video.thumbnailUrl){const image=document.createElement('img');image.src=video.thumbnailUrl;image.alt='Thumbnail video';thumb.append(image);}else{const play=document.createElement('span');play.textContent='▶';thumb.append(play);}
   const caption=document.createElement('span');caption.className='profile-video-caption';caption.textContent=video.caption||'Video tanpa caption';
   const likes=document.createElement('small');likes.textContent='♥ '+(video.likeCount||0);
   item.append(thumb,caption,likes);
   item.addEventListener('click',()=>{profileDialog.close();const playerDialog=document.getElementById('profileVideoPlayerDialog');const player=document.getElementById('profileVideoPlayer');player.src=video.mediaUrl;document.getElementById('profileVideoCaption').textContent=video.caption||'';playerDialog.showModal();player.play().catch(()=>{});});
   profileVideoGrid.append(item);
  });
 }catch(error){profileVideoGrid.textContent=error.message||'Gagal memuat video.';}
}
profileTabs.addEventListener('click',event=>{const button=event.target.closest('button[data-profile-tab]');if(button)loadProfileVideos(button.dataset.profileTab);});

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
  document.getElementById('profileAvatar').textContent=viewedProfile.avatarKey||(viewedProfile.displayName||viewedProfile.username||'S').slice(0,1).toUpperCase();
  document.getElementById('profileName').textContent=viewedProfile.displayName;
  document.getElementById('profileHandle').textContent='@'+viewedProfile.username;
  document.getElementById('profileBio').textContent=viewedProfile.bio||'Belum ada bio.';
  document.getElementById('profilePosts').textContent=viewedProfile.postCount;
  document.getElementById('profileFollowers').textContent=viewedProfile.followerCount;
  document.getElementById('profileFollowing').textContent=viewedProfile.followingCount;
  document.getElementById('profileJoined').textContent='Bergabung '+new Date(viewedProfile.createdAt+'Z').toLocaleDateString('id-ID',{month:'long',year:'numeric'});
  profileFollow.hidden=viewedProfile.isOwnProfile;
  const creatorStats=document.getElementById('creatorStats');creatorStats.hidden=!viewedProfile.isOwnProfile;
  if(viewedProfile.isOwnProfile){try{const statsResponse=await fetch(API_BASE+'/api/me/creator-stats');const statsData=await readApiResponse(statsResponse);if(!statsResponse.ok||!statsData.ok)throw new Error(statsData.error||'Statistik tidak tersedia.');document.getElementById('creatorLikes').textContent=statsData.stats.likes;document.getElementById('creatorComments').textContent=statsData.stats.comments;document.getElementById('creatorRecent').textContent=statsData.stats.recentVideos;}catch(error){creatorStats.querySelector('p').textContent=error.message||'Statistik belum tersedia.';}}
  profileFollow.textContent=viewedProfile.isFollowing?'Mengikuti':(viewedProfile.isFollowRequestPending?'Diminta':'Ikuti');
  profileEditForm.hidden=!viewedProfile.isOwnProfile;
  profileTabs.hidden=!viewedProfile.isOwnProfile;
  await loadProfileVideos('posts');
  document.getElementById('editDisplayName').value=viewedProfile.displayName||'';
  document.getElementById('editBio').value=viewedProfile.bio||'';
  document.getElementById('editAvatar').value=viewedProfile.avatarKey||'';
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
  viewedProfile.isFollowRequestPending=Boolean(data.requestPending);
  if(data.followerCount!==undefined){viewedProfile.followerCount=data.followerCount;document.getElementById('profileFollowers').textContent=data.followerCount;}
  profileFollow.textContent=data.following?'Mengikuti':(data.requestPending?'Diminta':'Ikuti');
 }catch(error){notify('Tidak berhasil',error.message||'Coba lagi.');}
 finally{profileFollow.disabled=false;}
});

const notificationsDialog=document.getElementById('notificationsDialog');
const notificationList=document.getElementById('notificationList');
async function loadFollowRequests(){
 const list=document.getElementById('followRequestList');list.textContent='Memuat permintaan...';
 try{
  const response=await fetch(API_BASE+'/api/follow-requests');const data=await readApiResponse(response);
  if(!response.ok||!data.ok)throw new Error(data.error||'Tidak dapat memuat permintaan.');
  list.replaceChildren();
  if(!data.items.length){list.textContent='Belum ada permintaan mengikuti.';return;}
  data.items.forEach(item=>{
   const row=document.createElement('div');row.className='request-item';
   const identity=document.createElement('div');identity.className='request-identity';
   const name=document.createElement('strong');name.textContent=item.displayName||item.username;
   const handle=document.createElement('small');handle.textContent='@'+item.username;
   identity.append(name,handle);
   const actions=document.createElement('div');actions.className='request-actions';
   const accept=document.createElement('button');accept.textContent='Terima';accept.className='request-accept';
   const decline=document.createElement('button');decline.textContent='Tolak';accept.addEventListener('click',()=>decideFollowRequest(item.id,true,row));decline.addEventListener('click',()=>decideFollowRequest(item.id,false,row));
   actions.append(accept,decline);row.append(identity,actions);list.append(row);
  });
 }catch(error){list.textContent=error.message||'Gagal memuat permintaan.';}
}
async function decideFollowRequest(id,accept,row){
 const buttons=row.querySelectorAll('button');buttons.forEach(button=>button.disabled=true);
 try{
  const response=await fetch(API_BASE+'/api/follow-requests/'+encodeURIComponent(id),{method:accept?'POST':'DELETE'});
  const data=await readApiResponse(response);if(!response.ok||!data.ok)throw new Error(data.error||'Aksi gagal.');
  row.remove();const list=document.getElementById('followRequestList');if(!list.children.length)list.textContent='Belum ada permintaan mengikuti.';
  notify(accept?'Permintaan diterima':'Permintaan ditolak',accept?'Pengguna sekarang mengikuti akunmu.':'Permintaan telah dihapus.');
 }catch(error){buttons.forEach(button=>button.disabled=false);notify('Tidak berhasil',error.message||'Coba lagi.');}
}

document.getElementById('inboxBtn').addEventListener('click',async()=>{
 if(!currentUser){setAuthMode('login');authDialog.showModal();return;}
 notificationsDialog.showModal();notificationList.textContent='Memuat aktivitas...';loadFollowRequests();
 try{
  const response=await fetch(API_BASE+'/api/notifications');
  const data=await readApiResponse(response);
  if(!response.ok||!data.ok)throw new Error(data.error||'Aktivitas gagal dimuat.');
  notificationList.replaceChildren();
  if(!data.items.length){notificationList.textContent='Belum ada aktivitas. Notifikasi akan muncul saat seseorang menyukai video, berkomentar, atau mengikuti akunmu.';return;}
  data.items.forEach(item=>{
   const row=document.createElement('div');row.className='notification-item';
   const actor=document.createElement('strong');actor.textContent=item.displayName+' (@'+item.username+')';
   const message=document.createElement('p');message.textContent=item.message;
   const date=document.createElement('small');date.textContent=new Date(item.createdAt+'Z').toLocaleString('id-ID');
   row.append(actor,message,date);notificationList.append(row);
  });
 }catch(error){notificationList.textContent=error.message||'Aktivitas gagal dimuat.';}
});
document.getElementById('closeNotifications').addEventListener('click',()=>notificationsDialog.close());
const inboxDialog=document.getElementById('inboxDialog');\nconst createDialog=document.getElementById('createDialog');\ndocument.getElementById('createBtn').addEventListener('click',()=>{createDialog.showModal();refreshDrafts();});\ndocument.getElementById('closeCreate').addEventListener('click',()=>createDialog.close());
const conversationList=document.getElementById('conversationList');
const chatMessages=document.getElementById('chatMessages');
const chatHeader=document.getElementById('chatHeader');
const chatForm=document.getElementById('chatForm');
const chatInput=document.getElementById('chatInput');
let activeConversationId=null;
async function loadConversations(){
 if(!currentUser){conversationList.textContent='Masuk untuk melihat pesan.';return;}
 conversationList.textContent='Memuat percakapan...';
 try{
  const response=await fetch(API_BASE+'/api/messages/conversations');const data=await readApiResponse(response);if(!response.ok||!data.ok)throw new Error(data.error||'Pesan gagal dimuat.');
  conversationList.replaceChildren();
  if(!data.items.length){conversationList.textContent='Belum ada percakapan. Mulai dengan username penerima di atas.';return;}
  data.items.forEach(item=>{
   const button=document.createElement('button');button.type='button';button.className='conversation-item';
   const name=document.createElement('strong');name.textContent=item.displayName+' (@'+item.username+')';
   const preview=document.createElement('span');preview.textContent=item.lastMessage||'Belum ada pesan';
   const unread=document.createElement('small');unread.textContent=Number(item.unreadCount)>0?item.unreadCount+' belum dibaca':'';
   button.append(name,preview,unread);button.addEventListener('click',()=>openConversation(item.id,item.displayName,item.username));conversationList.append(button);
  });
 }catch(error){conversationList.textContent=error.message||'Gagal memuat pesan.';}
}
async function openConversation(id,displayName,username){
 activeConversationId=id;chatHeader.textContent=displayName+' (@'+username+')';chatMessages.textContent='Memuat pesan...';chatInput.disabled=false;chatForm.querySelector('button').disabled=false;
 try{
  const response=await fetch(API_BASE+'/api/messages/conversations/'+encodeURIComponent(id)+'/messages');const data=await readApiResponse(response);if(!response.ok||!data.ok)throw new Error(data.error||'Percakapan gagal dibuka.');
  chatMessages.replaceChildren();
  if(!data.items.length){chatMessages.textContent='Belum ada pesan.';return;}
  data.items.forEach(item=>{
   const bubble=document.createElement('div');bubble.className='chat-bubble'+(item.senderId===currentUser.id?' mine':'');
   const text=document.createElement('p');text.textContent=item.body;
   const time=document.createElement('small');time.textContent=new Date(item.createdAt+'Z').toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});
   bubble.append(text,time);chatMessages.append(bubble);
  });
  chatMessages.scrollTop=chatMessages.scrollHeight;
 }catch(error){chatMessages.textContent=error.message||'Pesan gagal dimuat.';}
}
document.getElementById('messagesBtn').addEventListener('click',()=>{if(!currentUser){setAuthMode('login');authDialog.showModal();return;}inboxDialog.showModal();loadConversations();});
document.getElementById('closeInbox').addEventListener('click',()=>inboxDialog.close());
document.getElementById('newMessageForm').addEventListener('submit',async event=>{
 event.preventDefault();const form=event.currentTarget;if(!currentUser){setAuthMode('login');authDialog.showModal();return;}
 const username=document.getElementById('messageUsername').value.trim();const body=document.getElementById('newMessageText').value.trim();const button=event.currentTarget.querySelector('button');button.disabled=true;
 try{
  const response=await fetch(API_BASE+'/api/messages/conversations',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username,body})});const data=await readApiResponse(response);if(!response.ok||!data.ok)throw new Error(data.error||'Pesan gagal dikirim.');
  form.reset();await loadConversations();await openConversation(data.conversationId,username,username);
 }catch(error){notify('Pesan gagal dikirim',error.message||'Coba lagi.');}
 finally{button.disabled=false;}
});
chatForm.addEventListener('submit',async event=>{
 event.preventDefault();if(!activeConversationId)return;const body=chatInput.value.trim();if(!body)return;const button=chatForm.querySelector('button');button.disabled=true;
 try{
  const response=await fetch(API_BASE+'/api/messages/conversations/'+encodeURIComponent(activeConversationId)+'/messages',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({body})});
  const data=await readApiResponse(response);if(!response.ok||!data.ok)throw new Error(data.error||'Pesan gagal dikirim.');
  chatInput.value='';await loadConversations();const username=document.getElementById('chatHeader').textContent.match(/@([a-z0-9_]+)/i)?.[1]||'';const name=document.getElementById('chatHeader').textContent.split(' (@')[0];await openConversation(activeConversationId,name,username);
 }catch(error){notify('Pesan gagal dikirim',error.message||'Coba lagi.');}
 finally{button.disabled=false;}
});

const profileEditForm=document.getElementById('profileEditForm');
profileEditForm.addEventListener('submit',async event=>{
 event.preventDefault();if(!viewedProfile||!viewedProfile.isOwnProfile)return;
 const button=profileEditForm.querySelector('button');button.disabled=true;button.textContent='Menyimpan...';
 const displayName=document.getElementById('editDisplayName').value.trim();
 const bio=document.getElementById('editBio').value.trim();
  const avatarKey=document.getElementById('editAvatar').value;
 try{
  const response=await fetch(API_BASE+'/api/me/profile',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({displayName,bio,avatarKey})});
  const data=await readApiResponse(response);if(!response.ok||!data.ok)throw new Error(data.error||'Profil gagal diperbarui.');
  currentUser=data.user;viewedProfile.displayName=displayName;viewedProfile.bio=bio;viewedProfile.avatarKey=avatarKey;
  document.getElementById('profileName').textContent=displayName;
  document.getElementById('profileBio').textContent=bio||'Belum ada bio.';
  document.getElementById('profileAvatar').textContent=avatarKey||(displayName||'S').slice(0,1).toUpperCase();
  document.getElementById('profileMessage').textContent='Profil berhasil diperbarui.';updateAccount();
 }catch(error){notify('Gagal menyimpan',error.message||'Coba lagi.');}
 finally{button.disabled=false;button.textContent='Simpan perubahan';}
});

const settingsDialog=document.getElementById('settingsDialog');
const settingsForm=document.getElementById('settingsForm');
const settingsMessage=document.getElementById('settingsMessage');
document.getElementById('settingsBtn').addEventListener('click',()=>{
 if(!currentUser){setAuthMode('login');authDialog.showModal();return;}
 document.getElementById('privateToggle').checked=Boolean(currentUser.isPrivate);
 settingsMessage.textContent='';
 settingsDialog.showModal();
});
document.getElementById('closeSettings').addEventListener('click',()=>settingsDialog.close());
settingsForm.addEventListener('submit',async event=>{
 event.preventDefault();const button=settingsForm.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Menyimpan...';
 try{
  const response=await fetch(API_BASE+'/api/me/profile',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({displayName:currentUser.displayName,bio:currentUser.bio||'',isPrivate:document.getElementById('privateToggle').checked})});
  const data=await readApiResponse(response);if(!response.ok||!data.ok)throw new Error(data.error||'Pengaturan gagal disimpan.');
  currentUser=data.user;settingsMessage.textContent='Pengaturan berhasil disimpan.';
 }catch(error){settingsMessage.textContent=error.message||'Gagal menyimpan pengaturan.';}
 finally{button.disabled=false;button.textContent='Simpan pengaturan';}
});
document.getElementById('settingsLogout').addEventListener('click',async()=>{
 if(!currentUser)return;if(!confirm('Keluar dari akun @'+currentUser.username+'?'))return;
 try{await fetch(API_BASE+'/api/auth/logout',{method:'POST'});}catch(error){}
 currentUser=null;updateAccount();settingsDialog.close();notify('Berhasil keluar','Kamu sudah keluar dari SafaSocial.');
});

let presenceTimer=null;
let typingStopTimer=null;
async function sendPresence(){if(!currentUser)return;try{await fetch(API_BASE+'/api/presence',{method:'POST'});}catch(error){}}
async function refreshChatIndicators(){if(!activeConversationId)return;try{const pResponse=await fetch(API_BASE+'/api/messages/conversations/'+encodeURIComponent(activeConversationId)+'/presence');const p=await readApiResponse(pResponse);const tResponse=await fetch(API_BASE+'/api/messages/conversations/'+encodeURIComponent(activeConversationId)+'/typing');const t=await readApiResponse(tResponse);document.getElementById('chatPresence').textContent=p.isOnline?'● Online':(p.lastSeen?'○ Terakhir terlihat '+new Date(p.lastSeen+'Z').toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}):'○ Offline');document.getElementById('typingIndicator').textContent=t.typing?t.user.displayName+' sedang mengetik...':'';}catch(error){}}
async function refreshMessageAlerts(){if(!currentUser)return;try{const response=await fetch(API_BASE+'/api/messages/alerts');const data=await readApiResponse(response);if(!response.ok||!data.ok)return;const count=data.items.filter(item=>!item.isRead).length;const button=document.getElementById('messagesBtn');let badge=button.querySelector('.message-alert-count');if(count){if(!badge){badge=document.createElement('b');badge.className='message-alert-count';button.append(badge);}badge.textContent=String(count);}else if(badge)badge.remove();}catch(error){}}
chatInput.addEventListener('input',()=>{if(!activeConversationId)return;fetch(API_BASE+'/api/messages/conversations/'+encodeURIComponent(activeConversationId)+'/typing',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({typing:true})}).catch(()=>{});clearTimeout(typingStopTimer);typingStopTimer=setTimeout(()=>fetch(API_BASE+'/api/messages/conversations/'+encodeURIComponent(activeConversationId)+'/typing',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({typing:false})}).catch(()=>{}),1800);});
document.getElementById('messagesBtn').addEventListener('click',()=>{setTimeout(()=>{refreshMessageAlerts();if(presenceTimer)clearInterval(presenceTimer);presenceTimer=setInterval(()=>{refreshChatIndicators();refreshMessageAlerts();},5000);},100);});
inboxDialog.addEventListener('close',()=>{activeConversationId=null;document.getElementById('typingIndicator').textContent='';if(presenceTimer){clearInterval(presenceTimer);presenceTimer=null;}});
sendPresence();setInterval(sendPresence,30000);setInterval(refreshMessageAlerts,15000);
