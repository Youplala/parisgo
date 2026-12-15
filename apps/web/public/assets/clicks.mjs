/* Compte les actions utiles (liens suivis, parties jouées) avec Umami : ni cookie, ni rien sur la personne.
   Sans le script de mesure (développement local, GitHub Pages) ou avec « Do Not Track », rien n'est envoyé. */
export function track(action, detail) {
  globalThis.umami?.track?.(action, detail ? { detail } : undefined);
}

/** Ce qu'un lien veut dire, ou `null` pour une page du même site : elle est déjà comptée quand elle s'ouvre. */
export function describeLink(href, text, from) {
  let url;
  try { url = new URL(href, from); } catch { return null; }
  const here = new URL(from);
  if (url.protocol === 'mailto:') return ['E-mail'];
  if (!/^https?:$/.test(url.protocol) || url.host === here.host) return null;
  const label = text.replace(/\s+/g, ' ').trim().slice(0, 60);
  if (url.host === 'parisdle.eliebrosset.com') return ['Vers Parisdle', label];
  if (url.host === 'parisgo.eliebrosset.com') return ['Vers Paris GO', label];
  return ['Lien sortant', (url.host + url.pathname).replace(/\/$/, '').slice(0, 120)];
}

if (globalThis.document) {
  const onClick = (event) => {
    if (event.button > 1) return;
    const link = event.target.closest?.('a[href]');
    const action = link && describeLink(link.href, link.textContent || link.querySelector('img')?.alt || '', location.href);
    if (action) track(...action);
  };
  document.addEventListener('click', onClick, true);
  document.addEventListener('auxclick', onClick, true);
}
