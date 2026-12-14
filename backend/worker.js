const json=(data,status=200,extraHeaders={})=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...extraHeaders}});
const COOKIE="safa_session";
const SESSION_SECONDS=60*60*24*30;
const b64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const randomToken=()=>{const bytes=new Uint8Array(32);crypto.getRandomValues(bytes);return b64url(bytes);};
const sha256=async value=>b64url(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
const PBKDF2_ITERATIONS=100000;
async function hashPassword(password,saltBytes,iterations=PBKDF2_ITERATIONS){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:saltBytes,iterations,hash:"SHA-256"},key,256);return b64url(bits);}
async function makePasswordHash(password){const salt=new Uint8Array(16);crypto.getRandomValues(salt);return "pbkdf2$"+PBKDF2_ITERATIONS+"$"+b64url(salt)+"$"+await hashPassword(password,salt,PBKDF2_ITERATIONS);}
async function verifyPassword(password,stored){try{const parts=stored.split("$");const iterations=Number(parts[1]);if(parts.length!==4||parts[0]!=="pbkdf2"||!Number.isInteger(iterations)||iterations<10000||iterations>PBKDF2_ITERATIONS)return false;const salt=Uint8Array.from(atob(parts[2].replace(/-/g,"+").replace(/_/g,"/")+"==".slice((parts[2].length+2)%4)),c=>c.charCodeAt(0));const actual=await hashPassword(password,salt,iterations);return actual===parts[3];}catch{return false;}}
function cookieToken(request){const pair=(request.headers.get("Cookie")||"").split(";").map(v=>v.trim()).find(v=>v.startsWith(COOKIE+"="));return pair?decodeURIComponent(pair.slice(COOKIE.length+1)):"";}
const sessionCookie=token=>COOKIE+"="+encodeURIComponent(token)+"; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age="+SESSION_SECONDS;
const clearCookie=()=>COOKIE+"=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";
const publicUser=row=>({id:row.id,username:row.username,displayName:row.display_name,bio:row.bio||"",avatarKey:row.avatar_key||"",isPrivate:Boolean(row.is_private),createdAt:row.created_at});
async function addNotification(env,{recipientId,actorId,type,entityId=null,message}){if(!recipientId||recipientId===actorId)return;await env.DB.prepare("INSERT INTO notifications (id,user_id,actor_id,type,entity_id,message) VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),recipientId,actorId,type,entityId,message).run();}
async function currentUser(request,env){const token=cookieToken(request);if(!token)return null;const tokenHash=await sha256(token);const row=await env.DB.prepare("SELECT u.id,u.username,u.display_name,u.bio,u.avatar_key,u.is_private,u.created_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>datetime('now')").bind(tokenHash).first();return row?publicUser(row):null;}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(request.method==="GET"&&(url.pathname==="/"||url.pathname==="/index.html"))return new Response(HTML,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-cache"}});
 if(request.method==="GET"&&url.pathname==="/style.css")return new Response(CSS,{headers:{"content-type":"text/css; charset=utf-8","cache-control":"no-store"}});
 if(request.method==="GET"&&url.pathname==="/app.js")return new Response(JS,{headers:{"content-type":"text/javascript; charset=utf-8","cache-control":"no-store"}});
 if(url.pathname==="/health"&&request.method==="GET")return json({ok:true,service:"SafaSocial",status:"online",stage:"accounts-login",databaseConfigured:Boolean(env.DB),mediaStorageConfigured:Boolean(env.MEDIA)});
 if(url.pathname.startsWith("/media/")&&request.method==="GET"){if(!env.MEDIA)return json({ok:false,error:"Penyimpanan media belum dikonfigurasi."},503);const key=url.pathname.slice(7);if(!/^[a-f0-9-]{36}$/.test(key))return json({ok:false,error:"Media tidak ditemukan."},404);const object=await env.MEDIA.get(key);if(!object)return json({ok:false,error:"Media tidak ditemukan."},404);const headers=new Headers({"content-type":object.httpMetadata?.contentType||"video/mp4","cache-control":"public, max-age=86400","accept-ranges":"bytes"});object.writeHttpMetadata(headers);return new Response(object.body,{headers});}
 if(!env.DB&&url.pathname.startsWith("/api/"))return json({ok:false,error:"Database belum tersedia."},503);
 if(url.pathname==="/api/auth/register"&&request.method==="POST"){
  try{const body=await request.json();const username=String(body.username||"").trim().toLowerCase();const displayName=String(body.displayName||username).trim();const password=String(body.password||"");if(!/^[a-z0-9_]{3,20}$/.test(username))return json({ok:false,error:"Username harus 3–20 karakter: huruf kecil, angka, atau garis bawah."},400);if(displayName.length<1||displayName.length>40)return json({ok:false,error:"Nama tampilan maksimal 40 karakter."},400);if(password.length<8||password.length>128)return json({ok:false,error:"Password harus 8–128 karakter."},400);const exists=await env.DB.prepare("SELECT id FROM users WHERE username=?").bind(username).first();if(exists)return json({ok:false,error:"Username sudah digunakan."},409);const id=crypto.randomUUID();const passwordHash=await makePasswordHash(password);await env.DB.prepare("INSERT INTO users (id,username,display_name,password_hash) VALUES (?,?,?,?)").bind(id,username,displayName,passwordHash).run();const token=randomToken();await env.DB.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,datetime('now', '+30 days'))").bind(await sha256(token),id).run();return json({ok:true,user:{id,username,displayName,bio:""}},201,{"set-cookie":sessionCookie(token)});}catch(e){const diagnosticId=crypto.randomUUID();const raw=String(e&&e.message||e||"Unknown error");const detail=raw.replace(/[\\r\\n\\t]+/g," ").slice(0,240);console.error("[SafaSocial][REGISTER]",diagnosticId,e&&e.name,detail);let code="REGISTER_INTERNAL_ERROR";let message="Server gagal menyelesaikan pendaftaran.";if(/no such table/i.test(raw)){code="DATABASE_TABLE_MISSING";message="Tabel database yang dibutuhkan belum tersedia.";}else if(/no such column/i.test(raw)){code="DATABASE_COLUMN_MISSING";message="Struktur kolom database belum sesuai dengan kode aplikasi.";}else if(/unique constraint/i.test(raw)){code="USERNAME_ALREADY_EXISTS";message="Username sudah digunakan.";}else if(/foreign key constraint/i.test(raw)){code="DATABASE_RELATION_ERROR";message="Relasi data database tidak sesuai.";}else if(/database is locked|busy/i.test(raw)){code="DATABASE_BUSY";message="Database sedang sibuk. Coba lagi beberapa saat.";}else if(e instanceof SyntaxError){code="INVALID_JSON";message="Format data pendaftaran tidak valid.";}return json({ok:false,error:message,code,detail,diagnosticId},500);}
 }
 if(url.pathname==="/api/auth/login"&&request.method==="POST"){
  try{const body=await request.json();const username=String(body.username||"").trim().toLowerCase();const password=String(body.password||"");const row=await env.DB.prepare("SELECT id,username,display_name,bio,avatar_key,created_at,password_hash FROM users WHERE username=?").bind(username).first();if(!row||!row.password_hash||!(await verifyPassword(password,row.password_hash)))return json({ok:false,error:"Username atau password salah."},401);const token=randomToken();await env.DB.prepare("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,datetime('now', '+30 days'))").bind(await sha256(token),row.id).run();return json({ok:true,user:publicUser(row)},200,{"set-cookie":sessionCookie(token)});}catch(e){return json({ok:false,error:"Login gagal. Coba lagi."},500);}
 }
 if(url.pathname==="/api/me"&&request.method==="GET"){try{const user=await currentUser(request,env);return user?json({ok:true,user}):json({ok:false,error:"Belum masuk."},401);}catch{return json({ok:false,error:"Tidak dapat memeriksa sesi."},500);}}
 if(url.pathname==="/api/me/profile"&&request.method==="PATCH"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk terlebih dahulu."},401);
  let body;try{body=await request.json();}catch{return json({ok:false,error:"Format profil tidak valid."},400);}
  const displayName=String(body.displayName??"").trim();const bio=String(body.bio??"").trim();
  const isPrivate=body.isPrivate===undefined?Boolean(user.isPrivate):Boolean(body.isPrivate);
  const allowedAvatars=["","🙂","🐱","🐼","🦊","🐸","🐧","🐻","🐯","🐨","🐙","🌻","⭐","🚀","🎧"];
  const avatarKey=body.avatarKey===undefined?(user.avatarKey||""):String(body.avatarKey);
  if(!allowedAvatars.includes(avatarKey))return json({ok:false,error:"Avatar tidak tersedia."},400);
  if(displayName.length<1||displayName.length>40)return json({ok:false,error:"Nama tampilan harus 1–40 karakter."},400);
  if(bio.length>160)return json({ok:false,error:"Bio maksimal 160 karakter."},400);
  await env.DB.prepare("UPDATE users SET display_name=?,bio=?,is_private=?,avatar_key=? WHERE id=?").bind(displayName,bio,isPrivate?1:0,avatarKey||null,user.id).run();
  return json({ok:true,user:{...user,displayName,bio,avatarKey,isPrivate}});
 }
 if(url.pathname==="/api/follow-requests"&&request.method==="GET"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk untuk melihat permintaan."},401);
  const result=await env.DB.prepare("SELECT r.id,r.created_at AS createdAt,u.id AS userId,u.username,u.display_name AS displayName FROM follow_requests r JOIN users u ON u.id=r.requester_id WHERE r.target_id=? ORDER BY r.created_at DESC LIMIT 50").bind(user.id).all();
  return json({ok:true,items:result.results||[]});
 }
 const requestAction=url.pathname.match(/^\/api\/follow-requests\/([a-f0-9-]+)$/i);
 if(requestAction&&(request.method==="POST"||request.method==="DELETE")){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk terlebih dahulu."},401);
  const req=await env.DB.prepare("SELECT id,requester_id,target_id FROM follow_requests WHERE id=? AND target_id=?").bind(requestAction[1],user.id).first();
  if(!req)return json({ok:false,error:"Permintaan tidak ditemukan."},404);
  if(request.method==="POST"){
   await env.DB.prepare("INSERT OR IGNORE INTO follows (follower_id,followed_id) VALUES (?,?)").bind(req.requester_id,user.id).run();
   await env.DB.prepare("DELETE FROM follow_requests WHERE id=?").bind(req.id).run();
   await addNotification(env,{recipientId:req.requester_id,actorId:user.id,type:"follow",message:"menerima permintaan mengikuti kamu"});
   return json({ok:true,accepted:true});
  }
  await env.DB.prepare("DELETE FROM follow_requests WHERE id=?").bind(req.id).run();
  return json({ok:true,accepted:false});
 }
 if(url.pathname==="/api/notifications"&&request.method==="GET"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk untuk melihat aktivitas."},401);
  const result=await env.DB.prepare("SELECT n.id,n.type,n.entity_id AS entityId,n.message,n.is_read AS isRead,n.created_at AS createdAt,u.username,u.display_name AS displayName FROM notifications n JOIN users u ON u.id=n.actor_id WHERE n.user_id=? ORDER BY n.created_at DESC LIMIT 50").bind(user.id).all();
  return json({ok:true,items:result.results||[]});
 }
 if(url.pathname==="/api/auth/logout"&&request.method==="POST"){try{const token=cookieToken(request);if(token)await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await sha256(token)).run();return json({ok:true},200,{"set-cookie":clearCookie()});}catch{return json({ok:false,error:"Logout gagal."},500);}}
 // Social interactions: likes, comments, and follows.
 const likeRoute=url.pathname.match(/^\/api\/videos\/([a-f0-9-]+)\/like$/i);
 if(likeRoute&&request.method==="POST"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk terlebih dahulu untuk menyukai video."},401);
  const videoId=likeRoute[1];const video=await env.DB.prepare("SELECT id FROM videos WHERE id=? AND status='ready' AND visibility='public'").bind(videoId).first();if(!video)return json({ok:false,error:"Video tidak ditemukan."},404);
  const existing=await env.DB.prepare("SELECT 1 FROM likes WHERE user_id=? AND video_id=?").bind(user.id,videoId).first();
  if(existing)await env.DB.prepare("DELETE FROM likes WHERE user_id=? AND video_id=?").bind(user.id,videoId).run();else await env.DB.prepare("INSERT OR IGNORE INTO likes (user_id,video_id) VALUES (?,?)").bind(user.id,videoId).run();
  const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM likes WHERE video_id=?").bind(videoId).first();
  if(!existing){const owner=await env.DB.prepare("SELECT user_id FROM videos WHERE id=?").bind(videoId).first();if(owner)await addNotification(env,{recipientId:owner.user_id,actorId:user.id,type:"like",entityId:videoId,message:"menyukai video kamu"});}
  return json({ok:true,liked:!existing,likeCount:count?.total||0});
 }
 const commentsRoute=url.pathname.match(/^\/api\/videos\/([a-f0-9-]+)\/comments$/i);
 if(commentsRoute&&request.method==="GET"){
  const videoId=commentsRoute[1];const video=await env.DB.prepare("SELECT id FROM videos WHERE id=? AND status='ready' AND visibility='public'").bind(videoId).first();if(!video)return json({ok:false,error:"Video tidak ditemukan."},404);
  const result=await env.DB.prepare("SELECT c.id,c.parent_id AS parentId,c.body,c.created_at AS createdAt,u.username,u.display_name AS displayName FROM comments c JOIN users u ON u.id=c.user_id WHERE c.video_id=? ORDER BY c.created_at ASC LIMIT 200").bind(videoId).all();
  return json({ok:true,items:result.results||[]});
 }
 if(commentsRoute&&request.method==="POST"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk terlebih dahulu untuk berkomentar."},401);
  const videoId=commentsRoute[1];const video=await env.DB.prepare("SELECT id FROM videos WHERE id=? AND status='ready' AND visibility='public'").bind(videoId).first();if(!video)return json({ok:false,error:"Video tidak ditemukan."},404);
  let body;try{body=await request.json();}catch{return json({ok:false,error:"Format komentar tidak valid."},400);}
  const comment=String(body.body||"").trim();if(!comment||comment.length>1000)return json({ok:false,error:"Komentar harus 1–1000 karakter."},400);
  const parentId=body.parentId?String(body.parentId):null;
  let parent=null;
  if(parentId){parent=await env.DB.prepare("SELECT id,user_id FROM comments WHERE id=? AND video_id=? AND parent_id IS NULL").bind(parentId,videoId).first();if(!parent)return json({ok:false,error:"Komentar yang akan dibalas tidak ditemukan."},404);}
  const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO comments (id,user_id,video_id,parent_id,body) VALUES (?,?,?,?,?)").bind(id,user.id,videoId,parentId,comment).run();
  const owner=await env.DB.prepare("SELECT user_id FROM videos WHERE id=?").bind(videoId).first();
  if(parent){await addNotification(env,{recipientId:parent.user_id,actorId:user.id,type:"comment_reply",entityId:videoId,message:"membalas komentar kamu"});}
  else if(owner)await addNotification(env,{recipientId:owner.user_id,actorId:user.id,type:"comment",entityId:videoId,message:"mengomentari video kamu"});
  return json({ok:true,comment:{id,parentId,body:comment,username:user.username,displayName:user.displayName}},201);
 }
 const followRoute=url.pathname.match(/^\/api\/users\/([a-f0-9-]+)\/follow$/i);
 if(followRoute&&(request.method==="POST"||request.method==="DELETE")){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk terlebih dahulu untuk mengikuti pengguna."},401);
  const targetId=followRoute[1];if(targetId===user.id)return json({ok:false,error:"Kamu tidak bisa mengikuti akun sendiri."},400);
  const target=await env.DB.prepare("SELECT id,is_private FROM users WHERE id=?").bind(targetId).first();if(!target)return json({ok:false,error:"Pengguna tidak ditemukan."},404);
  if(request.method==="DELETE"){
   await env.DB.prepare("DELETE FROM follows WHERE follower_id=? AND followed_id=?").bind(user.id,targetId).run();
   await env.DB.prepare("DELETE FROM follow_requests WHERE requester_id=? AND target_id=?").bind(user.id,targetId).run();
   const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM follows WHERE followed_id=?").bind(targetId).first();
   return json({ok:true,following:false,requestPending:false,followerCount:count?.total||0});
  }
  if(target.is_private){
   const existing=await env.DB.prepare("SELECT id FROM follows WHERE follower_id=? AND followed_id=?").bind(user.id,targetId).first();
   if(existing)return json({ok:true,following:true,requestPending:false});
   await env.DB.prepare("INSERT OR IGNORE INTO follow_requests (id,requester_id,target_id) VALUES (?,?,?)").bind(crypto.randomUUID(),user.id,targetId).run();
   const pending=await env.DB.prepare("SELECT id FROM follow_requests WHERE requester_id=? AND target_id=?").bind(user.id,targetId).first();
   return json({ok:true,following:false,requestPending:true,requestId:pending?.id||null});
  }
  await env.DB.prepare("INSERT OR IGNORE INTO follows (follower_id,followed_id) VALUES (?,?)").bind(user.id,targetId).run();
  await addNotification(env,{recipientId:targetId,actorId:user.id,type:"follow",message:"mulai mengikuti kamu"});
  const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM follows WHERE followed_id=?").bind(targetId).first();
  return json({ok:true,following:true,requestPending:false,followerCount:count?.total||0});
 }
 if(url.pathname==="/api/search"&&request.method==="GET"){
  const q=String(url.searchParams.get("q")||"").trim().replace(/^@/,"").slice(0,40);
  if(q.length<2)return json({ok:true,users:[],videos:[]});
  const pattern="%"+q.replace(/[\\%_]/g,"\\$&")+"%";
  const viewer=await currentUser(request,env);
  const [users,videos]=await Promise.all([
   env.DB.prepare("SELECT id,username,display_name AS displayName,bio,avatar_key AS avatarKey FROM users WHERE username LIKE ? ESCAPE '\\' OR display_name LIKE ? ESCAPE '\\' ORDER BY username LIMIT 12").bind(pattern,pattern).all(),
   env.DB.prepare("SELECT v.id,v.caption,v.media_key AS mediaUrl,v.created_at AS createdAt,u.username,u.display_name AS displayName,(SELECT COUNT(*) FROM likes l WHERE l.video_id=v.id) AS likeCount FROM videos v JOIN users u ON u.id=v.user_id WHERE v.status='ready' AND v.visibility='public' AND (u.is_private=0 OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=u.id)) AND v.caption LIKE ? ESCAPE '\\' ORDER BY v.created_at DESC LIMIT 12").bind(viewer?.id||"",pattern).all()
  ]);
  return json({ok:true,users:users.results||[],videos:videos.results||[]});
 }
 const userVideosRoute=url.pathname.match(/^\/api\/users\/([a-z0-9_]{3,20})\/videos$/i);
 if(userVideosRoute&&request.method==="GET"){
  const username=userVideosRoute[1].toLowerCase();const viewer=await currentUser(request,env);
  const owner=await env.DB.prepare("SELECT id,username,is_private FROM users WHERE username=?").bind(username).first();
  if(!owner)return json({ok:false,error:"Profil tidak ditemukan."},404);
  const follows=viewer?await env.DB.prepare("SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?").bind(viewer.id,owner.id).first():null;
  if(owner.is_private&&viewer?.id!==owner.id&&!follows)return json({ok:false,error:"Konten akun privat hanya terlihat oleh pemilik dan pengikutnya."},403);
  const type=url.searchParams.get("type")==="liked"?"liked":"posts";
  if(type==="liked"&&viewer?.id!==owner.id)return json({ok:false,error:"Daftar video disukai hanya dapat dilihat pemilik akun."},403);
  const sql=type==="liked"
   ?"SELECT v.id,v.caption,v.media_key AS mediaUrl,v.thumbnail_key AS thumbnailUrl,v.created_at AS createdAt,u.username,u.display_name AS displayName,(SELECT COUNT(*) FROM likes l2 WHERE l2.video_id=v.id) AS likeCount FROM likes l JOIN videos v ON v.id=l.video_id JOIN users u ON u.id=v.user_id WHERE l.user_id=? AND v.status='ready' AND v.visibility='public' AND (u.is_private=0 OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=u.id)) ORDER BY l.created_at DESC LIMIT 60"
   :"SELECT v.id,v.caption,v.media_key AS mediaUrl,v.thumbnail_key AS thumbnailUrl,v.created_at AS createdAt,u.username,u.display_name AS displayName,(SELECT COUNT(*) FROM likes l2 WHERE l2.video_id=v.id) AS likeCount FROM videos v JOIN users u ON u.id=v.user_id WHERE v.user_id=? AND v.status='ready' AND v.visibility='public' ORDER BY v.created_at DESC LIMIT 60";
  const result=type==="liked"?await env.DB.prepare(sql).bind(owner.id,owner.id).all():await env.DB.prepare(sql).bind(owner.id).all();
  return json({ok:true,type,items:result.results||[]});
 }
 const profileRoute=url.pathname.match(/^\/api\/users\/([a-z0-9_]{3,20})$/i);
 if(profileRoute&&request.method==="GET"){
  const username=profileRoute[1].toLowerCase();
  const row=await env.DB.prepare("SELECT id,username,display_name,bio,avatar_key,is_private,created_at FROM users WHERE username=?").bind(username).first();
  if(!row)return json({ok:false,error:"Profil tidak ditemukan."},404);
  const [posts,followers,following]=await Promise.all([
   env.DB.prepare("SELECT COUNT(*) AS total FROM videos WHERE user_id=? AND status='ready' AND visibility='public'").bind(row.id).first(),
   env.DB.prepare("SELECT COUNT(*) AS total FROM follows WHERE followed_id=?").bind(row.id).first(),
   env.DB.prepare("SELECT COUNT(*) AS total FROM follows WHERE follower_id=?").bind(row.id).first()
  ]);
  const viewer=await currentUser(request,env);
  const relation=viewer?await env.DB.prepare("SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?").bind(viewer.id,row.id).first():null;
  const pendingRequest=viewer?await env.DB.prepare("SELECT 1 FROM follow_requests WHERE requester_id=? AND target_id=?").bind(viewer.id,row.id).first():null;
  return json({ok:true,profile:{id:row.id,username:row.username,displayName:row.display_name,bio:row.bio||"",avatarUrl:row.avatar_key||null,avatarKey:row.avatar_key||"",isPrivate:Boolean(row.is_private),createdAt:row.created_at,postCount:posts?.total||0,followerCount:followers?.total||0,followingCount:following?.total||0,isFollowing:Boolean(relation),isFollowRequestPending:Boolean(pendingRequest),isOwnProfile:viewer?.id===row.id}});
 }
 if(url.pathname==="/api/me/creator-stats"&&request.method==="GET"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk untuk melihat statistik kreator."},401);
  const [videos,likes,comments,followers,recent]=await Promise.all([
   env.DB.prepare("SELECT COUNT(*) AS total FROM videos WHERE user_id=? AND status='ready' AND visibility='public'").bind(user.id).first(),
   env.DB.prepare("SELECT COUNT(*) AS total FROM likes l JOIN videos v ON v.id=l.video_id WHERE v.user_id=? AND v.status='ready' AND v.visibility='public'").bind(user.id).first(),
   env.DB.prepare("SELECT COUNT(*) AS total FROM comments c JOIN videos v ON v.id=c.video_id WHERE v.user_id=? AND v.status='ready' AND v.visibility='public'").bind(user.id).first(),
   env.DB.prepare("SELECT COUNT(*) AS total FROM follows WHERE followed_id=?").bind(user.id).first(),
   env.DB.prepare("SELECT COUNT(*) AS total FROM videos WHERE user_id=? AND status='ready' AND visibility='public' AND created_at>=datetime('now','-30 days')").bind(user.id).first()
  ]);
  return json({ok:true,stats:{videos:videos?.total||0,likes:likes?.total||0,comments:comments?.total||0,followers:followers?.total||0,recentVideos:recent?.total||0,periodDays:30}});
 }
 if(url.pathname==="/api/videos/upload"&&request.method==="POST"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk terlebih dahulu untuk mengunggah video."},401);
  if(!env.MEDIA)return json({ok:false,error:"Penyimpanan media belum aktif. Bucket R2 dan binding MEDIA belum tersedia; video belum diunggah."},503);
  const declared=Number(request.headers.get("content-length")||0);if(declared>50*1024*1024)return json({ok:false,error:"Ukuran unggahan maksimal 50 MB untuk jalur unggah langsung ini."},413);
  let form;try{form=await request.formData();}catch{return json({ok:false,error:"Form unggahan tidak valid."},400);}
  const file=form.get("video");const caption=String(form.get("caption")||"").trim();
  if(!(file instanceof File)||!file.type.startsWith("video/"))return json({ok:false,error:"Pilih file video terlebih dahulu."},400);
  if(file.size===0||file.size>50*1024*1024)return json({ok:false,error:"Ukuran video harus antara 1 byte dan 50 MB."},413);
  if(caption.length>500)return json({ok:false,error:"Caption maksimal 500 karakter."},400);
  const id=crypto.randomUUID();const key=id;
  try{
   await env.MEDIA.put(key,file.stream(),{httpMetadata:{contentType:file.type,cacheControl:"public, max-age=86400"},customMetadata:{ownerId:user.id,originalName:String(file.name||"video").slice(0,120)}});
   await env.DB.prepare("INSERT INTO videos (id,user_id,caption,media_key,visibility,status) VALUES (?,?,?,?, 'public','ready')").bind(id,user.id,caption,"/media/"+key).run();
   return json({ok:true,video:{id,caption,mediaUrl:"/media/"+key,status:"ready"}},201);
  }catch(error){try{await env.MEDIA.delete(key);}catch{}console.error("[SafaSocial][MEDIA_UPLOAD]",error);return json({ok:false,error:"Video gagal disimpan. Coba lagi nanti."},500);}
 }
 if(url.pathname==="/api/videos"&&request.method==="POST"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk terlebih dahulu untuk mempublikasikan video."},401);
  let body;try{body=await request.json();}catch{return json({ok:false,error:"Data publikasi tidak valid."},400);}
  const caption=String(body.caption||"").trim();
  if(caption.length>500)return json({ok:false,error:"Caption maksimal 500 karakter."},400);
  let mediaUrl;try{mediaUrl=new URL(String(body.mediaUrl||""));}catch{return json({ok:false,error:"Masukkan tautan video yang valid."},400);}
  if(mediaUrl.protocol!=="https:"||mediaUrl.username||mediaUrl.password||mediaUrl.href.length>2048)return json({ok:false,error:"Tautan video harus berupa URL HTTPS yang valid."},400);
  const id=crypto.randomUUID();const visibility=body.visibility==="private"?"private":"public";
  await env.DB.prepare("INSERT INTO videos (id,user_id,caption,media_key,visibility,status) VALUES (?,?,?,?,?,'ready')").bind(id,user.id,caption,mediaUrl.href,visibility).run();
  return json({ok:true,video:{id,caption,mediaUrl:mediaUrl.href,visibility,status:"ready"}},201);
 }
 if(url.pathname==="/api/feed"&&request.method==="GET"){try{
  const raw=Number(url.searchParams.get("limit")||10);const limit=Number.isFinite(raw)?Math.min(20,Math.max(1,Math.floor(raw))):10;
  const following=url.searchParams.get("following")==="1";
  const sort=url.searchParams.get("sort")==="latest"?"latest":"popular";
  const orderBy=sort==="latest"?"v.created_at DESC":"likeCount DESC,v.created_at DESC";
  const viewer=await currentUser(request,env);
  let result;
  if(following){
   if(!viewer)return json({ok:false,error:"Masuk untuk melihat feed Mengikuti."},401);
   result=await env.DB.prepare("SELECT v.id,v.caption,v.media_key AS mediaUrl,v.thumbnail_key AS thumbnailUrl,v.created_at AS createdAt,u.username,u.display_name AS displayName,u.avatar_key AS avatarUrl,(SELECT COUNT(*) FROM likes l WHERE l.video_id=v.id) AS likeCount,(SELECT COUNT(*) FROM comments c WHERE c.video_id=v.id) AS commentCount,EXISTS(SELECT 1 FROM likes mine WHERE mine.video_id=v.id AND mine.user_id=?) AS likedByMe FROM videos v JOIN users u ON u.id=v.user_id JOIN follows f ON f.followed_id=v.user_id AND f.follower_id=? WHERE v.status='ready' AND v.visibility='public' ORDER BY v.created_at DESC LIMIT ?").bind(viewer.id,viewer.id,limit).all();
  }else{
   result=await env.DB.prepare("SELECT v.id,v.caption,v.media_key AS mediaUrl,v.thumbnail_key AS thumbnailUrl,v.created_at AS createdAt,u.username,u.display_name AS displayName,u.avatar_key AS avatarUrl,(SELECT COUNT(*) FROM likes l WHERE l.video_id=v.id) AS likeCount,(SELECT COUNT(*) FROM comments c WHERE c.video_id=v.id) AS commentCount,EXISTS(SELECT 1 FROM likes mine WHERE mine.video_id=v.id AND mine.user_id=?) AS likedByMe FROM videos v JOIN users u ON u.id=v.user_id WHERE v.status='ready' AND v.visibility='public' AND (u.is_private=0 OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id=? AND f.followed_id=u.id)) ORDER BY ${orderBy} LIMIT ?").bind(viewer?.id||"",viewer?.id||"",limit).all();
  }
  return json({ok:true,items:result.results||[],count:(result.results||[]).length});
 }catch{return json({ok:false,error:"Feed gagal dibaca dari database."},500);}}

 if(url.pathname==="/api/presence"&&request.method==="POST"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk terlebih dahulu."},401);
  await env.DB.prepare("INSERT INTO user_presence (user_id,last_seen) VALUES (?,datetime('now')) ON CONFLICT(user_id) DO UPDATE SET last_seen=datetime('now')").bind(user.id).run();
  return json({ok:true});
 }
 if(url.pathname==="/api/messages/alerts"&&request.method==="GET"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk terlebih dahulu."},401);
  const rows=await env.DB.prepare("SELECT n.id,n.created_at AS createdAt,n.is_read AS isRead,u.username,u.display_name AS displayName,n.preview FROM message_notifications n JOIN users u ON u.id=n.sender_id WHERE n.recipient_id=? ORDER BY n.created_at DESC LIMIT 50").bind(user.id).all();
  return json({ok:true,items:rows.results||[]});
 }
 const typingRoute=url.pathname.split("/");
 if(typingRoute.length===6&&typingRoute[1]==="api"&&typingRoute[2]==="messages"&&typingRoute[3]==="conversations"&&typingRoute[5]==="typing"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk terlebih dahulu."},401);
  const cid=typingRoute[4];const member=await env.DB.prepare("SELECT id FROM conversations WHERE id=? AND (user_a=? OR user_b=?)").bind(cid,user.id,user.id).first();
  if(!member)return json({ok:false,error:"Percakapan tidak ditemukan."},404);
  if(request.method==="POST"){let body;try{body=await request.json();}catch{return json({ok:false,error:"Data tidak valid."},400);}if(body.typing)await env.DB.prepare("INSERT INTO typing_status (conversation_id,user_id,updated_at) VALUES (?,?,datetime('now')) ON CONFLICT(conversation_id,user_id) DO UPDATE SET updated_at=datetime('now')").bind(cid,user.id).run();else await env.DB.prepare("DELETE FROM typing_status WHERE conversation_id=? AND user_id=?").bind(cid,user.id).run();return json({ok:true});}
  if(request.method==="GET"){const row=await env.DB.prepare("SELECT u.username,u.display_name AS displayName FROM typing_status t JOIN users u ON u.id=t.user_id WHERE t.conversation_id=? AND t.user_id<>? AND t.updated_at>datetime('now','-6 seconds') LIMIT 1").bind(cid,user.id).first();return json({ok:true,typing:Boolean(row),user:row||null});}
 }
 const presenceParts=url.pathname.split("/");
 if(presenceParts.length===6&&presenceParts[1]==="api"&&presenceParts[2]==="messages"&&presenceParts[3]==="conversations"&&presenceParts[5]==="presence"&&request.method==="GET"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk terlebih dahulu."},401);
  const c=await env.DB.prepare("SELECT user_a,user_b FROM conversations WHERE id=? AND (user_a=? OR user_b=?)").bind(presenceParts[4],user.id,user.id).first();if(!c)return json({ok:false,error:"Percakapan tidak ditemukan."},404);
  const other=c.user_a===user.id?c.user_b:c.user_a;const row=await env.DB.prepare("SELECT last_seen,(last_seen>datetime('now','-90 seconds')) AS isOnline FROM user_presence WHERE user_id=?").bind(other).first();
  return json({ok:true,isOnline:Boolean(row&&row.isOnline),lastSeen:row?.last_seen||null});
 }
 const conversationsRoute=url.pathname.match(/^\/api\/messages\/conversations(?:\/([a-f0-9-]+)\/messages)?$/i);
 if(conversationsRoute&&request.method==="GET"&&!conversationsRoute[1]){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk untuk melihat pesan."},401);
  const rows=await env.DB.prepare("SELECT c.id,c.updated_at AS updatedAt,CASE WHEN c.user_a=? THEN b.id ELSE a.id END AS otherUserId,CASE WHEN c.user_a=? THEN b.username ELSE a.username END AS username,CASE WHEN c.user_a=? THEN b.display_name ELSE a.display_name END AS displayName,CASE WHEN c.user_a=? THEN b.avatar_key ELSE a.avatar_key END AS avatarKey,(SELECT body FROM messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS lastMessage,(SELECT created_at FROM messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS lastMessageAt,(SELECT COUNT(*) FROM messages m WHERE m.conversation_id=c.id AND m.sender_id<>? AND m.read_at IS NULL) AS unreadCount FROM conversations c JOIN users a ON a.id=c.user_a JOIN users b ON b.id=c.user_b WHERE c.user_a=? OR c.user_b=? ORDER BY c.updated_at DESC LIMIT 100").bind(user.id,user.id,user.id,user.id,user.id,user.id,user.id).all();
  return json({ok:true,items:rows.results||[]});
 }
 if(conversationsRoute&&request.method==="POST"&&!conversationsRoute[1]){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk untuk mengirim pesan."},401);
  let body;try{body=await request.json();}catch{return json({ok:false,error:"Format pesan tidak valid."},400);}
  const username=String(body.username||"").trim().toLowerCase();const message=String(body.body||"").trim();
  if(!/^[a-z0-9_]{3,20}$/.test(username))return json({ok:false,error:"Masukkan username penerima yang valid."},400);
  if(!message||message.length>2000)return json({ok:false,error:"Pesan harus 1–2000 karakter."},400);
  const target=await env.DB.prepare("SELECT id,username,is_private FROM users WHERE username=?").bind(username).first();
  if(!target)return json({ok:false,error:"Pengguna tidak ditemukan."},404);
  if(target.id===user.id)return json({ok:false,error:"Kamu tidak bisa mengirim pesan ke akun sendiri."},400);
  if(target.is_private){const follows=await env.DB.prepare("SELECT 1 FROM follows WHERE follower_id=? AND followed_id=?").bind(user.id,target.id).first();if(!follows)return json({ok:false,error:"Akun ini privat. Kamu harus menjadi pengikut yang diterima untuk mengirim pesan."},403);}
  const userA=user.id<target.id?user.id:target.id;const userB=user.id<target.id?target.id:user.id;
  await env.DB.prepare("INSERT OR IGNORE INTO conversations (id,user_a,user_b) VALUES (?,?,?)").bind(crypto.randomUUID(),userA,userB).run();
  const conversation=await env.DB.prepare("SELECT id FROM conversations WHERE user_a=? AND user_b=?").bind(userA,userB).first();
  const messageId=crypto.randomUUID();
  await env.DB.prepare("INSERT INTO messages (id,conversation_id,sender_id,body) VALUES (?,?,?,?)").bind(messageId,conversation.id,user.id,message).run();
  await env.DB.prepare("UPDATE conversations SET updated_at=datetime('now') WHERE id=?").bind(conversation.id).run();
  await env.DB.prepare("INSERT INTO message_notifications (id,recipient_id,sender_id,conversation_id,message_id,preview) VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),target.id,user.id,conversation.id,messageId,message.slice(0,120)).run();
  return json({ok:true,conversationId:conversation.id,message:{id:messageId,body:message,senderId:user.id,createdAt:new Date().toISOString()},username:target.username},201);
 }
 if(conversationsRoute&&conversationsRoute[1]&&request.method==="POST"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk untuk mengirim pesan."},401);
  const conversationId=conversationsRoute[1];
  const conversation=await env.DB.prepare("SELECT id,user_a,user_b FROM conversations WHERE id=? AND (user_a=? OR user_b=?)").bind(conversationId,user.id,user.id).first();
  if(!conversation)return json({ok:false,error:"Percakapan tidak ditemukan."},404);
  let body;try{body=await request.json();}catch{return json({ok:false,error:"Format pesan tidak valid."},400);}
  const message=String(body.body||"").trim();if(!message||message.length>2000)return json({ok:false,error:"Pesan harus 1–2000 karakter."},400);
  const id=crypto.randomUUID();await env.DB.prepare("INSERT INTO messages (id,conversation_id,sender_id,body) VALUES (?,?,?,?)").bind(id,conversationId,user.id,message).run();
  const recipientId=conversation.user_a===user.id?conversation.user_b:conversation.user_a;
  await env.DB.prepare("INSERT INTO message_notifications (id,recipient_id,sender_id,conversation_id,message_id,preview) VALUES (?,?,?,?,?,?)").bind(crypto.randomUUID(),recipientId,user.id,conversationId,id,message.slice(0,120)).run();
  await env.DB.prepare("UPDATE conversations SET updated_at=datetime('now') WHERE id=?").bind(conversationId).run();
  return json({ok:true,message:{id,body:message,senderId:user.id,createdAt:new Date().toISOString()}},201);
 }
 if(conversationsRoute&&conversationsRoute[1]&&request.method==="GET"){
  const user=await currentUser(request,env);if(!user)return json({ok:false,error:"Masuk untuk membaca pesan."},401);
  const conversationId=conversationsRoute[1];
  const conversation=await env.DB.prepare("SELECT id FROM conversations WHERE id=? AND (user_a=? OR user_b=?)").bind(conversationId,user.id,user.id).first();
  if(!conversation)return json({ok:false,error:"Percakapan tidak ditemukan."},404);
  const rows=await env.DB.prepare("SELECT m.id,m.body,m.sender_id AS senderId,m.created_at AS createdAt,u.username,u.display_name AS displayName FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.conversation_id=? ORDER BY m.created_at ASC LIMIT 200").bind(conversationId).all();
  await env.DB.prepare("UPDATE messages SET read_at=datetime('now') WHERE conversation_id=? AND sender_id<>? AND read_at IS NULL").bind(conversationId,user.id).run();
  await env.DB.prepare("UPDATE message_notifications SET is_read=1 WHERE conversation_id=? AND recipient_id=?").bind(conversationId,user.id).run();
  return json({ok:true,items:rows.results||[]});
 }
 return json({ok:false,error:"Not found"},404);
}};