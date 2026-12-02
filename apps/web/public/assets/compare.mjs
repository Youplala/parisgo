export function bindCompare(root, range) {
  const set = (value) => {
    root.style.setProperty('--split', value + '%');
    range.value = value;
  };
  const sync = (value) => {
    root.dataset.touched = '1';
    set(value);
  };
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  range.addEventListener('input', () => sync(+range.value));
  root.addEventListener('pointermove', (event) => {
    if (!hover.matches || event.pointerType === 'touch' || range.disabled || range.hidden) return;
    const { left, width } = root.getBoundingClientRect();
    sync(Math.max(0, Math.min(100, (event.clientX - left) / width * 100)));
  });
  return set;
}

export function wiggleCompare(root, set, reducedMotion) {
  if (reducedMotion) return set(50);
  delete root.dataset.touched;
  const keys = [[0, 50], [700, 80], [1600, 20], [2400, 50]];
  const start = performance.now() + 500;
  root.dataset.animation = String(start);
  const step = (t) => {
    const elapsed = t - start;
    if (root.dataset.touched || root.dataset.animation !== String(start)) return;
    if (elapsed < 0) return requestAnimationFrame(step);
    let k = keys.length - 1;
    for (let i = 1; i < keys.length; i++) if (elapsed < keys[i][0]) { k = i; break; }
    const [t0, v0] = keys[k - 1];
    const [t1, v1] = keys[k];
    const p = Math.min(1, (elapsed - t0) / (t1 - t0));
    set(v0 + (v1 - v0) * (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2));
    if (elapsed < keys[keys.length - 1][0]) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
