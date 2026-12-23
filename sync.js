// Test build only. No secret or direct bucket access in the browser.
async function connectMap(key, initial, apply, show) {
  if (!key.startsWith('dream-map-v1-vk-')) return () => {};
  const endpoint = 'https://functions.yandexcloud.net/d4ec8o1mr6ntv6fk2poj';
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
      if(e.message==='409')stop('На другом устройстве есть изменения. Обе версии сохранены отдельно. Не очищай данные браузера.');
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
    if(!version&&!personal(initial())&&!running&&!dirty)return;
    dirty=true;
    try{record()}catch{stop('Проверь свободное место на устройстве.');return}
    if(!blocked&&!retry)void sync(false);
  };
}
