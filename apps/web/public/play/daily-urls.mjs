export const playUrl = new URL('./', import.meta.url);
export const todayUrl = new URL('today/', playUrl);

export function editionUrl(date, base = playUrl) {
  const url = new URL(base);
  url.searchParams.set('jour', date);
  return url;
}
