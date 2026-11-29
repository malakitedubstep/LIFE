/* LIFE cloud sync via Supabase (no libraries). Provides the small slice of window.claude the app uses: db + user + assets (Supabase Storage bucket life-files). */
(function(){
var CFG=window.LIFE_SB||{url:'https://icodkvqolgtwiayzsfje.supabase.co',key:'sb_publishable_rm1btgs3h_aNojagaVbahw_D2XGLkY7'};
var SK='life.sb.session';
function lsGet(){try{return JSON.parse(localStorage.getItem(SK)||'null');}catch(e){return null;}}
function lsSet(v){try{if(v)localStorage.setItem(SK,JSON.stringify(v));else localStorage.removeItem(SK);}catch(e){}}
var sess=lsGet();
function err(code,msg){return {code:code,message:msg||code};}
async function req(path,opt,tok){
 var c=new AbortController();var t=setTimeout(function(){c.abort();},15000);
 try{
  var h=Object.assign({apikey:CFG.key,'Content-Type':'application/json'},opt&&opt.headers||{});
  if(tok)h.Authorization='Bearer '+tok;
  var r=await fetch(CFG.url+path,Object.assign({},opt,{headers:h,signal:c.signal}));
  return r;
 }catch(e){throw err('unavailable','network');}
 finally{clearTimeout(t);}
}
function store(j){sess={access:j.access_token,refresh:j.refresh_token,exp:(j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600)),uid:j.user&&j.user.id||(sess&&sess.uid)};lsSet(sess);}
async function refresh(){
 if(!sess||!sess.refresh)throw err('not_signed_in');
 var r=await req('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:sess.refresh})});
 if(r.status===400||r.status===401){sess=null;lsSet(null);throw err('not_signed_in');}
 if(!r.ok)throw err('unavailable');
 store(await r.json());
}
async function token(){
 if(!sess)throw err('not_signed_in');
 if(sess.exp-60<Date.now()/1000)await refresh();
 return sess.access;
}
async function authed(path,opt){
 var r=await req(path,opt,await token());
 if(r.status===401){await refresh();r=await req(path,opt,sess.access);}
 if(r.status===413)throw err('quota_exceeded');
 if(!r.ok)throw err('unavailable','http '+r.status);
 return r;
}
async function listAll(){var r=await authed('/rest/v1/docs?select=key,data');return r.json();}
function mkDocs(rows){return rows.map(function(x){return {id:x.key,exists:true,data:function(){return x.data;}};});}
var collection={
 doc:function(k){return {set:async function(body){await authed('/rest/v1/docs?on_conflict=user_id,key',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify([{key:k,data:body,updated_at:new Date().toISOString()}])});}};},
 get:async function(){var d=mkDocs(await listAll());return {empty:!d.length,docs:d};},
 onSnapshot:function(cb,ecb){var stop=false;
  async function tick(){if(stop||document.hidden)return;try{cb({metadata:{fromCache:false,hasPendingWrites:false},docs:mkDocs(await listAll())});}catch(e){if(ecb&&e&&e.code==='not_signed_in')ecb(e);}}
  var iv=setInterval(tick,20000);var vis=function(){if(!document.hidden)tick();};document.addEventListener('visibilitychange',vis);
  return function(){stop=true;clearInterval(iv);document.removeEventListener('visibilitychange',vis);};}
};
var db={collection:function(){return collection;}};
var skipped=false,waiters=[];
function ready(){if(sess)return Promise.resolve(true);if(skipped)return Promise.resolve(false);return new Promise(function(res){waiters.push(res);showLogin();});}
function done(v){var w=waiters;waiters=[];w.forEach(function(f){f(v);});}
function showLogin(){
 if(document.getElementById('sbLogin'))return;
 var el=document.createElement('div');el.id='sbLogin';
 el.setAttribute('style','position:fixed;inset:0;z-index:99999;background:#1e3550;display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,sans-serif');
 el.innerHTML='<form style="width:100%;max-width:340px;background:#fdf6e3;border-radius:18px;padding:22px;box-shadow:0 10px 40px rgba(0,0,0,.5);text-align:center"><img src="icon-192.png" width="96" height="96" style="border-radius:20px" alt=""><div style="font-weight:800;font-size:22px;margin:8px 0 2px;color:#3a2a10">Sign in to LIFE</div><div style="font-size:13px;color:#7a6840;margin-bottom:12px">Syncs your data to your private cloud</div>'
 +'<input id="sbE" type="email" autocomplete="username" placeholder="Email" required style="width:100%;box-sizing:border-box;padding:12px;font-size:16px;border:2px solid #d8c58a;border-radius:12px;margin-bottom:8px">'
 +'<input id="sbP" type="password" autocomplete="current-password" placeholder="Password" required style="width:100%;box-sizing:border-box;padding:12px;font-size:16px;border:2px solid #d8c58a;border-radius:12px;margin-bottom:8px">'
 +'<div id="sbM" style="min-height:18px;font-size:13px;color:#b02a2a;margin-bottom:6px"></div>'
 +'<button type="submit" style="width:100%;padding:13px;font-size:17px;font-weight:800;border:0;border-radius:12px;background:#2fae6b;color:#fff">Sign in</button>'
 +'<button type="button" id="sbS" style="margin-top:10px;background:none;border:0;color:#7a6840;font-size:13px;text-decoration:underline">Use on this device only for now</button></form>';
 document.body.appendChild(el);
 var f=el.querySelector('form'),m=el.querySelector('#sbM');
 f.addEventListener('submit',async function(e){e.preventDefault();m.style.color='#7a6840';m.textContent='Signing in…';
  try{var r=await req('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:el.querySelector('#sbE').value.trim(),password:el.querySelector('#sbP').value})});
   var j=await r.json();if(!r.ok){m.style.color='#b02a2a';m.textContent=(j&&(j.error_description||j.msg))||'Sign-in failed';return;}
   store(j);el.remove();done(true);}catch(x){m.style.color='#b02a2a';m.textContent='Can’t reach the cloud. Check your connection.';}});
 el.querySelector('#sbS').addEventListener('click',function(){skipped=true;el.remove();done(false);});
}
var BK='life-files';
function rid(){var c='abcdefghijklmnopqrstuvwxyz0123456789',o='';for(var i=0;i<20;i++)o+=c[Math.floor(Math.random()*36)];return o;}
var assets={
 upload:async function(blob){var path=sess.uid+'/'+rid();var r=await req('/storage/v1/object/'+BK+'/'+path,{method:'POST',headers:{'Content-Type':blob.type||'application/octet-stream','x-upsert':'false'},body:blob},await token());
  if(r.status===401){await refresh();r=await req('/storage/v1/object/'+BK+'/'+path,{method:'POST',headers:{'Content-Type':blob.type||'application/octet-stream'},body:blob},sess.access);}
  if(!r.ok){var t='';try{t=await r.text();}catch(e){}if(/bucket not found|not found/i.test(t)||r.status===404)throw err('capability_disabled','Photo storage is not set up yet');if(r.status===413)throw err('quota_exceeded','File too large');throw err('unavailable','http '+r.status+' '+t.slice(0,120));}
  return {id:path};},
 delete:async function(id){if(String(id).indexOf('/')<0)return;await authed('/storage/v1/object/'+BK+'/'+id,{method:'DELETE'});},
 sign:async function(ids){ids=ids.filter(function(x){return String(x).indexOf('/')>0;});if(!ids.length)return {};
  var r=await authed('/storage/v1/object/sign/'+BK,{method:'POST',body:JSON.stringify({expiresIn:86400,paths:ids})});var j=await r.json();var o={};
  (j||[]).forEach(function(x){if(x&&x.signedURL&&!x.error)o[x.path]=CFG.url+'/storage/v1'+x.signedURL;});return o;}
};
var ns={
 assets:assets,
 db:db,
 user:{id:async function(){return sess&&sess.uid||null;},me:async function(){return {id:sess&&sess.uid};},isOwner:async function(){return true;},canEdit:async function(){return true;}}
};
window.claude={use:async function(name){
 if(name!=='db'&&name!=='user'&&name!=='assets')return null;
 var ok=await ready();if(!ok)return null;
 try{await token();}catch(e){if(e.code==='not_signed_in'){skipped=false;return (await ready())?ns[name]:null;}return null;}
 return ns[name];}};
window.lifeSignOut=function(){lsSet(null);location.reload();};
})();
