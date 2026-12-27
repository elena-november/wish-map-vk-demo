async function openMap() {
  const appId = '54966552';
  const query = new URLSearchParams(location.search);
  const bridge = window.vkBridge;
  const embedded = window.parent !== window || bridge?.isEmbedded();
  const hasVK = [...query.keys()].some(k => k.startsWith('vk_'));
  if (!embedded && !hasVK) return 'dream-map-pilot-local';
  if (!bridge || !embedded || query.get('vk_app_id') !== appId) throw Error('VK launch');
  const user = query.get('vk_user_id');
  if (!/^[1-9][0-9]*$/.test(user)) throw Error('Missing VK ID');

  // Local test partition only. Never use query parameters as authorization.
  let timer;
  try {
    const result = await Promise.race([
      bridge.send('VKWebAppInit'),
      new Promise((_, reject) => { timer=setTimeout(()=>reject(Error('VK timeout')),10000); })
    ]);
    if (result?.result !== true) throw Error('Init failed');
    return 'dream-map-pilot-vk-' + appId + '-' + user;
  } finally {
    clearTimeout(timer);
  }
}
