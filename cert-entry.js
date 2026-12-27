async function certificateEntry(key){
 if(!key.startsWith('dream-map-v1-vk-'))return;
 const params=new URLSearchParams(location.search);
 const launch=new URLSearchParams([...params].filter(([k])=>k==='sign'||k.startsWith('vk_'))).toString();
 const parse=s=>(s.trim().match(/(?:^|[#?&])gift=([a-f0-9]{32})(?:$|&)/)||[])[1];
 async function call(action,code){
  const res=await fetch('https://functions.yandexcloud.net/d4ec8o1mr6ntv6fk2poj',{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({launch,action,code}),signal:AbortSignal.timeout(14000)});
  const data=await res.json();
  if(!res.ok)throw Error(data.active?'Уже есть действующий сертификат. Этот подарок можно активировать позже.':res.status===409?'Этот сертификат уже активирован.':res.status===404?'Сертификат не найден. Проверь ссылку.':'Не удалось проверить подарок. Открой ссылку заново.');
  return data
 }
 const date=s=>s.split('-').reverse().join('.');
 function badge(until){
  if(!until||until<new Date(Date.now()+10800000).toISOString().slice(0,10)||document.getElementById('certBadge'))return;
  const p=document.createElement('p');p.id='certBadge';p.style.cssText='padding:14px;color:#542461;background:#fff7e6;border:1px solid #ddb978;border-radius:16px';
  p.textContent='Тестовый сертификат активирован до '+date(until)+'.';document.getElementById('stats').before(p)
 }
 const guide=document.getElementById('guide');
 const open=code=>{
  if(!code||document.getElementById('certificateView'))return;
  const panel=document.createElement('dialog'),frame=document.createElement('iframe');
  panel.id='certificateView';panel.style.cssText='width:min(100vw,540px);height:96dvh;max-height:96dvh;max-width:100vw;padding:0;border:0;border-radius:20px;background:#281138';
  frame.title='Сертификат';frame.style.cssText='width:100%;height:100%;border:0;display:block';
  panel.onclose=()=>panel.remove();
  frame.onload=async()=>{
   const d=frame.contentDocument,el=id=>d.getElementById(id);
   if(!el('back')){panel.close();alert('Не удалось загрузить сертификат. Открой ссылку ещё раз.');return}
   el('back').onclick=()=>panel.close();
   function activated(r){
    el('activate').hidden=true;el('period').textContent='Подарок активирован';
    el('hint').textContent='Срок сертификата до '+date(r.until)+'.';
    el('status').textContent='Повторная активация недоступна.';badge(r.until)
   }
   try{
    const data=await call('certView',code);
    for(const [id,k] of [['person','to'],['note','text'],['signature','from']])el(id).textContent=data[k];
    d.querySelector('article').hidden=false;
    el('status').textContent='Закрытый тест без оплаты. Активация привяжет подарок к текущему аккаунту ВК. Лимит тестеров не изменится.';
    if(data.used)activated(data);
    el('activate').onclick=()=>el('check').showModal();
    el('no').onclick=()=>el('check').close();
    el('yes').onclick=async()=>{
     el('yes').disabled=true;
     try{activated(await call('certUse',code))}
     catch(e){el('status').textContent=e.message;el('activate').hidden=true}
     finally{el('check').close()}
    }
   }catch(e){el('status').textContent=e.message}
  };
  frame.src='./certificate.html?v=1';panel.append(frame);document.body.append(panel);panel.showModal()
 };
 const entry=document.getElementById('giftEntry');
 const toggle=document.getElementById('giftToggle'),form=document.getElementById('giftForm');
 const input=document.getElementById('giftLink'),error=document.getElementById('giftError');
 function clearError(){
  error.textContent='';input.removeAttribute('aria-invalid')
 }
 function expand(visible){
  form.hidden=!visible;
  toggle.setAttribute('aria-expanded',String(visible));
  if(visible)input.focus();
  else{form.reset();clearError()}
 }
 toggle.onclick=()=>expand(form.hidden);
 guide.addEventListener('close',()=>expand(false));
 input.oninput=clearError;
 form.onsubmit=e=>{
  e.preventDefault();
  const code=parse(input.value);
  if(!code){
   error.textContent='Проверь ссылку. Скопируй её целиком из сообщения с подарком.';
   input.setAttribute('aria-invalid','true');input.focus();return
  }
  guide.close();open(code)
 };
 entry.hidden=false;
 const check=()=>{const code=parse(location.hash);if(code)open(code)};
 window.addEventListener('hashchange',check);check();
 call('certMine').then(r=>badge(r.until)).catch(()=>{})
}
