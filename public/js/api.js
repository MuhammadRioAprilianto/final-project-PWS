// Access token hanya disimpan di memori (bukan localStorage) agar tidak mudah dicuri lewat XSS.
const Api = (() => {
  let accessToken = null;

  async function send(method, url, body) {
    const headers = {};
    if (body) headers['content-type'] = 'application/json';
    if (accessToken) headers.authorization = `Bearer ${accessToken}`;
    const response = await fetch(url, { method, headers, body: body && JSON.stringify(body) });
    const payload = await response.json().catch(() => ({ success: false, message: 'Server tidak merespons dengan benar' }));
    return { status: response.status, payload };
  }

  // Satu refresh pada satu waktu (juga antar tab) karena refresh token hanya boleh dipakai sekali.
  let pending = null;
  function refresh() {
    const run = async () => {
      const { payload } = await send('POST', '/api/auth/refresh');
      accessToken = payload.success ? payload.data.accessToken : null;
      return payload.success ? payload.data.user : null;
    };
    pending ||= (navigator.locks ? navigator.locks.request('eventman-refresh', run) : run()).finally(() => { pending = null; });
    return pending;
  }

  async function request(method, url, body) {
    let result = await send(method, url, body);
    if (result.status === 401 && accessToken && (await refresh())) result = await send(method, url, body);
    if (!result.payload.success) {
      const details = result.payload.error?.details?.map((d) => d.message).join('\n');
      throw new Error(details || result.payload.message);
    }
    return result.payload;
  }

  return {
    request,
    refresh,
    async login(body) {
      accessToken = null;
      const { data } = await request('POST', '/api/auth/login', body);
      accessToken = data.accessToken;
      return data.user;
    },
    async logout() {
      await send('POST', '/api/auth/logout');
      accessToken = null;
    },
  };
})();
