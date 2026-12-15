const number = new Intl.NumberFormat('fr-FR');
const format = (n) => number.format(n);

export function drawDistribution(figure, stats, score, maximum) {
  figure.hidden = !stats?.distribution;
  figure.replaceChildren();
  if (figure.hidden) return;
  const { distribution, average } = stats;
  const width = maximum / distribution.length;
  const mine = Math.min(distribution.length - 1, Math.floor(score / width));
  const peak = Math.max(...distribution);
  figure.innerHTML = `
    <div class="plot">
      <div class="columns" aria-hidden="true"></div>
      <span class="mean-line" aria-hidden="true"></span>
      <span class="my-line" aria-hidden="true"></span>
      <span class="my-label" aria-hidden="true">Vous</span>
      <input type="range" min="0" step="1" aria-label="Répartition des autres scores par tranche de points">
    </div>
    <figcaption><span>0</span><span class="interval"></span><span class="limit"></span></figcaption>`;
  const find = (selector) => figure.querySelector(selector);
  figure.style.setProperty('--score', score / maximum * 100 + '%');
  figure.style.setProperty('--mean', average / maximum * 100 + '%');
  find('.limit').textContent = format(maximum);
  const columns = find('.columns');
  distribution.forEach((value, i) => {
    const bar = figure.ownerDocument.createElement('span');
    bar.style.height = (peak ? value / peak * 100 : 0) + '%';
    if (i === mine) bar.className = 'my-bin';
    columns.append(bar);
  });

  const slider = find('input');
  slider.max = String(distribution.length - 1);
  slider.value = String(mine);
  const interval = find('.interval');
  const label = (i) => {
    const end = (i + 1) * width - (i === distribution.length - 1 ? 0 : 1);
    return format(i * width) + '–' + format(end) + ' pts · ' + format(distribution[i]) + ' %';
  };
  function highlight(i) {
    for (const [j, bar] of Array.from(columns.children).entries()) bar.classList.toggle('selected', i === j);
    interval.textContent = i == null ? 'Scores des autres' : label(i);
    slider.setAttribute('aria-valuetext', label(i ?? mine));
  }
  function point(event) {
    const rect = slider.getBoundingClientRect();
    const i = Math.floor((event.clientX - rect.left) / rect.width * distribution.length);
    slider.value = String(Math.max(0, Math.min(i, distribution.length - 1)));
    highlight(+slider.value);
  }
  slider.oninput = slider.onfocus = () => highlight(+slider.value);
  slider.onpointermove = slider.onpointerdown = point;
  slider.onpointerleave = (event) => {
    if (event.pointerType === 'mouse' && !slider.matches(':focus-visible')) highlight(null);
  };
  slider.onblur = () => highlight(null);
  highlight(null);
}
