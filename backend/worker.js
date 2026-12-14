const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'Content-Type, Authorization'}});
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'Content-Type, Authorization'}});
  if(url.pathname==='/health')return json({ok:true,service:'SafaSocial API',status:'online',stage:'foundation',databaseConfigured:Boolean(env.DB),storageConfigured:Boolean(env.MEDIA_BUCKET)});
  if(url.pathname==='/api/feed'&&request.method==='GET')return json({items:[],message:'Feed API siap; autentikasi dan data video belum diaktifkan.'});
  return json({ok:false,error:'Not found'},404);
 }
};