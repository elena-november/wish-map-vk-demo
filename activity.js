async function trackLaunch(key){
 if(!key.startsWith('dream-map-v1-vk-'))return;
 const params=new URLSearchParams(location.search);
 if(!params.has('sign')||!params.has('vk_ts'))return;
 const launch=new URLSearchParams([...params].filter(([k])=>k==='sign'||k.startsWith('vk_'))).toString();
 const el=id=>document.getElementById(id);
 async function showTeamGift(){
  const res=await fetch('https://functions.yandexcloud.net/d4ec8o1mr6ntv6fk2poj',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({launch,action:'myGift'}),signal:AbortSignal.timeout(12000),credentials:'omit',redirect:'error'});
  if(!res.ok)throw Error();
  const {gift}=await res.json();
  if(!gift?.active)return;
  const card=document.createElement('section');
  card.id='teamGift';card.style.cssText='background:linear-gradient(120deg,#311444,#672b76);border:1px solid #dcb879;border-radius:18px;padding:17px 19px;margin:14px 0;color:#fff3df;font:16px/1.5 system-ui';
  const heading=document.createElement('strong');heading.style.cssText='display:block;font:23px Georgia;color:#ffe19b;margin-bottom:6px';heading.textContent='Подарок от Елены';
  card.append(heading,gift.until?'Расширенный доступ по '+gift.until.split('-').reverse().join('.')+' включительно по Москве.':'Бессрочный расширенный доступ.');
  el('stats').before(card)
 }
 showTeamGift().catch(()=>setTimeout(()=>showTeamGift().catch(()=>{}),1800));
 const dialog=el('profileChoice'),manage=el('profileManage'),share=el('profileYes'),skip=el('profileNo'),status=el('profileStatus');
 let revision,choice;
 async function send(fields={}){
  const res=await fetch('https://functions.yandexcloud.net/d4ec8o1mr6ntv6fk2poj',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({launch,action:'visit',...fields}),signal:AbortSignal.timeout(12000),credentials:'omit',redirect:'error'});
  if(!res.ok)throw Error();
  const data=await res.json();
  if(!Number.isInteger(data.revision))throw Error();
  revision=data.revision;choice=data.choice;
 }
 function show(){
  status.textContent='';
  share.hidden=choice==='share';
  skip.textContent=choice==='share'?'Удалить имя и фамилию':'Продолжить без имени';
  el('profileTitle').textContent=choice==='share'?'Имя передано Елене':'Показывать Елене твоё имя?';
  dialog.showModal()
 }
 async function decide(yes){
  share.disabled=skip.disabled=true;
  try{
   const fields={choice:yes?'share':'skip',revision};
   if(yes){
    const user=await Promise.race([window.vkBridge.send('VKWebAppGetUserInfo'),new Promise((_,reject)=>setTimeout(reject,10000))]);
    if(String(user.id)!==params.get('vk_user_id'))throw Error();
    fields.first_name=user.first_name;fields.last_name=user.last_name;
   }
   await send(fields);
   dialog.close();
  }catch{status.textContent='Не удалось подтвердить выбор. Открой карту заново через ВК и проверь настройки в разделе «?».'}
  finally{share.disabled=skip.disabled=false}
 }
 share.onclick=()=>decide(true);skip.onclick=()=>decide(false);
 manage.hidden=false;
 manage.onclick=async()=>{
  manage.disabled=true;
  try{await send();el('guide').close();show()}
  catch{manage.textContent='Нет связи. Проверить ещё раз'}
  finally{manage.disabled=false}
 };
 try{await send()}catch{
  await new Promise(resolve=>setTimeout(resolve,1800));
  try{await send()}catch{return}
 }
 if(choice!==null)return;
 if(el('welcome').open)el('welcome').addEventListener('close',()=>{if(!document.querySelector('dialog[open]')&&revision===0)show()},{once:true});
 else if(!document.querySelector('dialog[open]'))show()
}
