// Test build only. No secret or direct bucket access in the browser.
async function connectMap(key, initial, apply, show) {
  if (!window.pilotEndpoint || !key.startsWith('dream-map-pilot-vk-')) return () => {};
  const endpoint = window.pilotEndpoint;
  const meta = key + '-sync-v1';
  // Send only signed VK launch fields, never unrelated URL parameters.
  const params = new URLSearchParams(location.search);
  const launch = new URLSearchParams([...params].filter(([k])=>k==='sign'||k.startsWith('vk_'))).toString();
  async function request(args) {
    const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({launch,...args}),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!r.ok) throw Error(String(r.status));
    const result=await r.json();
    if(!result.version && !(args.action==='read' && result.state===null && result.version===null)) throw Error();
    return result;
  }
  let version, dirty=false, running=false, blocked=false, retry=false, timer;
  let delay=3000, uncertain=null;
  const personal=s=>s.wishes.some(w=>!w.demo)||Object.keys(s.covers).length>0;
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const record=()=>localStorage.setItem(meta,JSON.stringify({version,dirty}));
  const archivePrefix=key+'-backup-';
  const panel=document.createElement('section');
  panel.style.cssText='overflow-wrap:anywhere;font-size:14px;line-height:1.5';
  const historyPanel=document.createElement('details');
  historyPanel.style.cssText='margin:10px 0;font-size:14px;color:#542461;overflow-wrap:anywhere';
  document.getElementById('notice').before(panel,historyPanel);
  function item(tag,text){
    const node=document.createElement(tag);
    node.textContent=text;
    return node;
  }
  function button(text,action){
    const b=item('button',text);
    b.type='button';
    b.style.cssText='margin:4px 6px 4px 0;max-width:100%;white-space:normal';
    b.onclick=action;
    return b;
  }
  function list(state){
    const ul=document.createElement('ul');
    ul.style.paddingLeft='20px';
    for(const w of state.wishes){
      ul.append(item('li',[w.title,w.date||w.year,w.price!=null?w.price+' ₽':''].filter(Boolean).join(' · ')));
    }
    if(!state.wishes.length)ul.append(item('li','Желаний нет'));
    return ul;
  }
  function archives(){
    const keys=Object.keys(localStorage).filter(k=>k.startsWith(archivePrefix)).sort().reverse();
    historyPanel.replaceChildren(item('summary','Копии на этом устройстве ('+keys.length+')'));
    historyPanel.hidden=!keys.length;
    for(const k of keys){
      const entry=document.createElement('details');
      entry.append(item('summary',new Date(Number(k.slice(archivePrefix.length))).toLocaleString('ru-RU')));
      entry.ontoggle=()=>{
        if(!entry.open||entry.children.length>1)return;
        const data=localStorage.getItem(k);
        if(!data)return;
        entry.append(list(JSON.parse(data)),button('Скачать копию',()=>{
          const link=document.createElement('a');
          link.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));
          link.download='wish-map-'+k.slice(archivePrefix.length)+'.json';
          link.click();
          setTimeout(()=>URL.revokeObjectURL(link.href),10000);
        }));
      };
      historyPanel.append(entry);
    }
  }
  historyPanel.hidden=true;
  let comparing=false, conflict=false;
  function choices(){
    panel.replaceChildren(button('Сравнить карты',compare));
  }
  async function compare(){
    if(comparing)return;
    comparing=true;
    panel.replaceChildren(item('p','Проверяем карту в облаке…'));
    try{
      const cloud=await request({action:'read'});
      if(!cloud.state)throw Error('missing');
      const snapshot=JSON.stringify(initial());
      const before=localStorage.getItem(meta);
      panel.replaceChildren(item('strong','На этом устройстве'),list(initial()),
        item('strong','В облаке'),list(cloud.state),
        item('p','Если открыть карту из облака, текущая копия останется в этом браузере. Облако не изменится.'),
        button('Открыть карту из облака',async()=>{
          if(comparing)return;
          comparing=true;
          panel.replaceChildren(item('p','Проверяем изменения…'));
          try{
            const fresh=await request({action:'read'});
            if(!fresh.state||fresh.version!==cloud.version||snapshot!==JSON.stringify(initial())||
              before!==localStorage.getItem(meta)){
              choices();
              show('Карта изменилась. Сравни версии ещё раз.','warning');
              return;
            }
            const archive=archivePrefix+Date.now();
            localStorage.setItem(archive,snapshot);
            archives();
            apply(fresh.state);
            version=fresh.version;
            dirty=false;
            record();
            uncertain=null;
            retry=blocked=conflict=false;
            delay=3000;
            panel.replaceChildren();
            show('Открыта карта из облака. Предыдущая версия доступна в копиях на этом устройстве.','saved');
          }catch(e){failedChoice(e)}
          finally{comparing=false}
        }),
        button('Оставить как есть',choices));
    }catch(e){failedChoice(e)}
    finally{comparing=false}
  }
  function failedChoice(e){
    choices();
    show(e.name==='QuotaExceededError'?'Не хватает места для копии. Освободи место, сохранив данные браузера.':
      e.message==='401'?'Открой карту заново через ВК.':
      'Не удалось открыть облачную карту. Сравни версии ещё раз, когда связь восстановится.','warning');
  }
  function stop(message){
    blocked=true;
    clearTimeout(timer);
    show(message,'warning');
  }
  function pause(){
    retry=true;
    show(navigator.onLine===false
      ? 'Нет интернета. Изменения сохраняются на этом устройстве.'
      : 'Синхронизация приостановлена. Изменения остаются здесь. Повторим автоматически.','warning');
    clearTimeout(timer);
    if(navigator.onLine!==false){
      timer=setTimeout(resume,delay);
      delay=Math.min(delay*2,120000);
    }
  }
  async function reconcile(){
    const remote=await request({action:'read'});
    const local=initial();
    if(!remote.state){
      if(version)throw Error('409');
      version=null;
      dirty=personal(local);
    }else if(same(local,remote.state)){
      version=remote.version;
      dirty=false;
    }else if(dirty){
      // A lost response may have been followed by another local edit.
      if(uncertain && same(remote.state,uncertain))version=remote.version;
      if(version!==remote.version)throw Error('409');
    }else{
      apply(remote.state);
      version=remote.version;
    }
    uncertain=null;
    record();
  }
  async function sync(read){
    if(blocked||running)return;
    clearTimeout(timer);
    if(navigator.onLine===false)return pause();
    running=true;
    retry=false;
    show('Идёт синхронизация…','progress');
    try{
      if(read)await reconcile();
      while(dirty && !blocked){
        const state=initial();
        uncertain=JSON.parse(JSON.stringify(state));
        const result=await request({action:'save',version,state});
        version=result.version;
        dirty=!same(initial(),uncertain);
        uncertain=null;
        record();
      }
      if(blocked)return;
      delay=3000;
      show(version?'Всё сохранено':'','saved');
    }catch(e){
      if(blocked)return;
      if(e.message==='409'){
        conflict=true;
        stop('Карты отличаются. Обе версии сохранены отдельно. Синхронизация приостановлена.');
        choices();
      }
      else if(['402','422'].includes(e.message)){
        stop('Лимит доступа изменился. Правки остались на устройстве. Сравни карту с облачной копией.');choices();
        window.dispatchEvent(new Event('gift-used'));
      }
      else if(e.message==='401')stop('ВК не подтвердил запуск. Изменения остались на этом устройстве. Открой карту заново через ВК.');
      else if(e.message==='413')stop('Карта слишком велика. Изменения остались на устройстве. Уменьши объём фотографий и открой карту заново.');
      else if(e.message==='400'||e.message==='403')stop('Синхронизация приостановлена. Изменения остаются на этом устройстве. Открой карту заново через ВК.');
      else if(e.name==='QuotaExceededError'||e.name==='SecurityError')stop('Проверь свободное место и доступ к памяти браузера.');
      else pause();
    }finally{running=false}
  }
  function resume(){
    if(retry && !blocked && document.visibilityState!=='hidden')void sync(true);
  }
  try{
    if(!params.get('sign'))throw Error('401');
    archives();
    const last=JSON.parse(localStorage.getItem(meta));
    version=last?.version??null;
    dirty=version?!!last.dirty:personal(initial());
    window.addEventListener('online',resume);
    window.addEventListener('offline',()=>{if(!blocked&&!running)pause()});
    document.addEventListener('visibilitychange',resume);
    await sync(true);
  }catch(e){
    stop(e.message==='401'?'Открой карту заново через ВК.':'Не удалось прочитать данные устройства. Синхронизация приостановлена.');
  }
  return ()=>{
    if(conflict&&!comparing)choices();
    if(!version&&!personal(initial())&&!running&&!dirty)return;
    dirty=true;
    try{record()}catch{stop('Проверь свободное место на устройстве.');return}
    if(!blocked&&!retry)void sync(false);
  };
}
