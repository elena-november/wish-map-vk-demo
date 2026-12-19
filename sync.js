// Test build only. No secret or direct bucket access in the browser.
async function connectMap(key, initial, apply, show) {
  if (!key.startsWith('dream-map-v1-vk-')) return () => {};
  const endpoint = 'https://functions.yandexcloud.net/d4ec8o1mr6ntv6fk2poj';
  const meta = key + '-sync-v1';
  // Send only signed VK launch fields, never unrelated URL parameters.
  const params = new URLSearchParams(location.search);
  const launch = new URLSearchParams([...params].filter(([k])=>k==='sign'||k.startsWith('vk_'))).toString();
  let version, saving=false, stopped=false, tail=Promise.resolve();
  const report = e => {
    stopped=true;
    show(e.message==='409' ? 'На другом устройстве есть изменения. Обе версии сохранены отдельно. Не очищай данные браузера.' :
      e.message==='401' ? 'ВК не подтвердил запуск. Изменения остались на этом устройстве. Открой карту заново через ВК.' :
      e.message==='413' ? 'Карта слишком велика для тестовой синхронизации. Изменения остались на устройстве.' :
      'Синхронизация приостановлена. Изменения сохраняются на этом устройстве. Открой карту заново через ВК.');
  };
  async function request(args) {
    const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({launch,...args}),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!r.ok) throw Error(String(r.status));
    const result=await r.json();
    if(!result.version && !(args.action==='read' && result.state===null && result.version===null)) throw Error();
    return result;
  }
  const record=(dirty)=>localStorage.setItem(meta,JSON.stringify({version,dirty}));
  const personal = state => state.wishes.some(w=>!w.demo) || Object.keys(state.covers).length>0;
  const queue = state => {
    // Clearing examples on a new device is not a request to replace an existing map.
    if (version == null && !personal(state) && !stopped && !saving) return;
    if(stopped) return;
    try { record(true); } catch(e){ report(e);return; }
    saving=true;
    const task=tail=tail.then(async()=>{
      if(stopped) return;
      const result=await request({action:'save',version,state});
      version=result.version;
      record(task!==tail);
      if(task===tail) {saving=false;show('')}
    }).catch(report);
    return task;
  };
  try {
    if(!params.get('sign')) throw Error('401');
    const last=JSON.parse(localStorage.getItem(meta));
    version=last?.version;
    const remote=await request({action:'read'});
    const local=initial();
    if(!remote.state){
      if(last?.version) throw Error('409');
      version=null;
      if(personal(local)) await queue(local);
      else record(false);
    }else if(last?.dirty && last.version===remote.version && last.version){
      await queue(local);
    }else{
      // A response may have been lost after a successful write. An identical
      // snapshot can be acknowledged safely. Preserve divergent offline edits.
      const pending=last?.version ? last.dirty : personal(local);
      if(pending && JSON.stringify(local)!==JSON.stringify(remote.state)) throw Error('409');
      version=remote.version;
      apply(remote.state);
      record(false);
    }
  }catch(e){report(e)}
  return () => {
    if(stopped) {
      try {record(true)} catch {}
      return;
    }
    queue(initial());
  };
}
