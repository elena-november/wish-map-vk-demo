function tariff(rows){
 const get=id=>document.getElementById(id), personal=()=>rows().filter(w=>!w.demo);
 const q=new URLSearchParams(location.search);
 const launch=new URLSearchParams([...q].filter(([k])=>k==='sign'||k.startsWith('vk_'))).toString();
 let plan,loading=false;
 const card=document.createElement('section');
 card.id='teamGift';
 get('stats').before(card);
 function add(tag,text,click){
   const node=document.createElement(tag);node.textContent=text;
   if(click){node.type='button';node.onclick=click}
   card.append(node);return node
 }
 const votes=n=>n+' '+(n%100>=11&&n%100<=14?'голосов':n%10===1?'голос':n%10>=2&&n%10<=4?'голоса':'голосов');
 const date=s=>s.split('-').reverse().join('.');
 async function call(action,fields={}){
   if(!window.pilotEndpoint)throw Error();
   const r=await fetch(window.pilotEndpoint,{method:'POST',credentials:'omit',redirect:'error',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({launch,action,...fields}),signal:AbortSignal.timeout(15000)});
   if(!r.ok)throw Error(String(r.status));return r.json()
 }
 const allowed=w=>!!plan&&(plan.full||personal().length<=3||plan.selected.includes(w.id));
 const canAdd=()=>!!plan&&(plan.full||personal().length<3);
 function render(){
   card.replaceChildren();
   if(!plan){
     add('strong','Пока доступен только просмотр');
     add('button','Проверить доступ',refresh);return
   }
   const n=personal().length;
   add('strong',plan.permanent?'Бессрочный расширенный доступ':plan.full?'Расширенный доступ до '+date(plan.until):'Бесплатный доступ');
   if(plan.team!==null&&(plan.permanent||plan.team===plan.until)&&plan.full)add('div','Подарок от Елены');
   if(!plan.full){
     add('div',n>3?'Все желания сохранены. Можно редактировать три.':'До трёх желаний за все годы. Сейчас '+n+' из 3.');
     if(n>3&&personal().filter(allowed).length<3)add('button','Выбрать три желания',choose)
   }
   if(!plan.permanent)add('button',plan.full?'Продлить на год':'Доступ на год',offer);
   if(plan.prices.gift)add('button','Оформить подарок',()=>{
     get('giftPrice').textContent='Пробный заказ · '+votes(plan.prices.gift)+' ВК. Без списания.';
     get('compose').showModal()
   });
   for(const gift of plan.sent){
     add('div',gift.to+(gift.used?' · подарок активирован':' · ожидает активации'));
     if(gift.code){
       const input=add('input','');input.readOnly=true;input.value='https://vk.ru/app54966552#gift='+gift.code;
       input.setAttribute('aria-label','Ссылка для получателя');
       add('button','Скопировать ссылку ВК',async e=>{
         const b=e.currentTarget;
         try{await navigator.clipboard.writeText(input.value);b.textContent='Ссылка скопирована'}
         catch{input.select();b.textContent='Скопируй выделенную ссылку'}
       })
     }
   }
   add('small','Закрытый тест · без списаний');add('button','Обновить статус',refresh)
 }
 async function refresh(){
   if(!q.has('sign') && window.pilotEndpoint?.startsWith('https://')){
     plan=null;
     card.replaceChildren();
     add('strong','Тестовая карта доступна через ВКонтакте');
     add('div','Для проверки тарифов открой мини-приложение в режиме разработки ВК.');
     return
   }
   try{plan=await call('plan')}catch{plan=null}
   render()
 }
 window.addEventListener('gift-used',refresh);
 window.addEventListener('online',refresh);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh()});
 function choose(){
   const box=get('options'),btn=get('applyChoice');box.replaceChildren();
   const picked=new Set(personal().filter(allowed).map(w=>w.id));
   function count(){btn.textContent='Сохранить выбор · '+picked.size+' из 3';btn.disabled=picked.size!==3}
   for(const w of personal()){
     const label=document.createElement('label'),input=document.createElement('input');
     input.type='checkbox';input.disabled=input.checked=picked.has(w.id);
     input.onchange=()=>{if(input.checked)picked.add(w.id);else picked.delete(w.id);count()};
     label.append(input,w.year+' · '+w.title);box.append(label)
   }
   count();get('choose').showModal();
   btn.onclick=async()=>{
     btn.disabled=true;
     try{await call('choose',{ids:[...picked]});get('choose').close();await refresh()}
     catch{btn.disabled=false;alert('Выбор не сохранён. Открой карту заново и проверь желания.')}
   }
 }
 get('cancelChoice').onclick=()=>get('choose').close();
 function offer(){
   if(!plan)return refresh();
   get('offerTitle').textContent=plan.full?'Продлить доступ?':personal().length>=3?'Ещё одно желание?':'Годовой доступ';
   get('offerCopy').textContent=plan.full?'Прибавим 12 месяцев к текущему сроку. Автопродления нет.':'Бесплатно можно вести три желания. После окончания года все фото и шаги сохранятся. Автопродления нет.';
   get('annualPrice').textContent=plan.prices.year?votes(plan.prices.year)+' ВК за 12 месяцев':'Покупки пока недоступны';
   get('tryYear').hidden=!plan.prices.year;
   get('offer').showModal()
 }
 get('keepFree').onclick=()=>get('offer').close();
 get('tryYear').onclick=()=>order('year');
 get('composeForm').onsubmit=e=>{e.preventDefault();order('gift')};
 async function order(kind){
   if(loading||!plan?.prices[kind])return;
   loading=true;
   const before=JSON.stringify([plan.until,plan.sent]);
   const btn=get(kind==='year'?'tryYear':'sendOrder');btn.disabled=true;
   try{
     const item=kind==='year'?'year':(await call('draft',Object.fromEntries(new FormData(get('composeForm'))))).item;
     const result=await window.vkBridge.send('VKWebAppShowOrderBox',{type:'item',item});
     if(!result?.success)throw Error();
     get(kind==='year'?'offer':'compose').close();
     for(let i=0;i<4;i++){
       if(i)await new Promise(resolve=>setTimeout(resolve,1200));
       await refresh();
       if(plan&&JSON.stringify([plan.until,plan.sent])!==before){
         if(kind==='gift')get('composeForm').reset();
         card.scrollIntoView({block:'center'});return
       }
     }
     alert('Ждём подтверждения ВК. Проверь карту позже, прежде чем повторять заказ.')
   }catch{await refresh();alert('Не удалось подтвердить заказ. Проверь статус в карте.')}
   finally{loading=false;btn.disabled=false}
 }
 return {render,refresh,canAdd,allowed,offer}
}