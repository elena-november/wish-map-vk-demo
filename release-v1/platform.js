async function openMap() {
  const appId = '54966552';
  const query = new URLSearchParams(location.search);
  const bridge = window.vkBridge;
  const embedded = window.parent !== window || bridge?.isEmbedded();
  const hasVK = [...query.keys()].some(k => k.startsWith('vk_'));
  if (!embedded || !hasVK || !query.has('sign') || !window.mapEndpoint) throw Error('VK launch');
  if (!bridge || !embedded || query.get('vk_app_id') !== appId) throw Error('VK launch');
  const user = query.get('vk_user_id');
  if (!/^[1-9][0-9]*$/.test(user)) throw Error('Missing VK ID');

  // Confirm the account with the server before reading any cached map.
  let timer;
  try {
    const result = await Promise.race([
      bridge.send('VKWebAppInit'),
      new Promise((_, reject) => { timer=setTimeout(()=>reject(Error('VK timeout')),10000); })
    ]);
    if (result?.result !== true) throw Error('Init failed');
    const launch=new URLSearchParams([...query].filter(([k])=>k==='sign'||k.startsWith('vk_'))).toString();
    const response=await fetch(window.mapEndpoint,{method:'POST',headers:{'Content-Type':'application/json'},
      credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000),body:JSON.stringify({launch,action:'session'})});
    if(!response.ok)throw Error('VK launch');
    const session=await response.json();
    if(session.channel!=='release-v1'||session.uid!==user)throw Error('Wrong channel');
    return 'dream-map-release-v1-vk-' + appId + '-' + user;
  } finally {
    clearTimeout(timer);
  }
}
