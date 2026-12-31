function tariff(rows){
 const get=id=>document.getElementById(id), personal=()=>rows().filter(w=>!w.demo);
 const q=new URLSearchParams(location.search);
 const launch=new URLSearchParams([...q].filter(([k])=>k==='sign'||k.startsWith('vk_'))).toString();
 let plan;
 const card=document.createElement('section');
 card.id='teamGift';
 get('stats').before(card);
 function add(tag,text,click){
   const node=document.createElement(tag);node.textContent=text;
   if(click){node.type='button';node.onclick=click}
   card.append(node);return node
 }
 const date=s=>s.split('-').reverse().join('.');
 async function call(action,fields={}){
   if(!window.mapEndpoint)throw Error();
   const r=await fetch(window.mapEndpoint,{method:'POST',credentials:'omit',redirect:'error',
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
   add('button','Обновить статус',refresh)
 }
 async function refresh(){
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
   get('offerTitle').textContent='У тебя уже есть три желания';
   get('offerCopy').textContent=personal().length>3?'Все записи сохранены. Можно редактировать три желания.':'Бесплатно можно вести три желания за все годы. Чтобы добавить новое, удали одно из прежних, если оно больше не нужно.';
   get('offer').showModal()
 }
 get('keepFree').onclick=()=>get('offer').close();
 return {render,refresh,canAdd,allowed,offer}
}
