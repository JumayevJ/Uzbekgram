/** An origin is enough. A copied login, registration or chat URL is accepted too. */
export function serverUrl(raw: string, allowHttp = false): string {
  const input = raw.trim();
  if (!input || /[\s\\]/.test(input) || input.startsWith('//')) throw new Error('Uzbekgram server domenini kiriting.');
  let url: URL;
  try { url = new URL(/^\w+:\/\//.test(input) ? input : `https://${input}`); }
  catch { throw new Error('Server manzili noto‘g‘ri.'); }
  if (url.username || url.password || url.search || url.hash || !/^\/(?:login\/?|register\/?|chat\/?)?$/.test(url.pathname)) {
    throw new Error('Server domenini yoki Uzbekgram kirish sahifasi manzilini kiriting.');
  }
  if (url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) throw new Error('Server HTTPS orqali ochilishi kerak.');
  return url.origin;
}
