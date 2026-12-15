const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const maxScale = 6;
const center = { x: 0.5, y: 0.5 };
const scaleLabel = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

export function bindCompare(root, range) {
  const set = (value) => {
    root.style.setProperty('--split', value + '%');
    range.value = value;
  };
  const enabled = () => !range.disabled && !range.hidden;
  const sync = (value) => {
    root.dataset.touched = '1';
    set(clamp(value, 0, 100));
  };
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  range.addEventListener('input', () => sync(+range.value));

  const tools = root.ownerDocument.createElement('div');
  tools.className = 'compare-zoom';
  tools.setAttribute('role', 'group');
  tools.setAttribute('aria-label', 'Zoom de la comparaison');
  tools.innerHTML = `
    <button type="button" aria-label="Dézoomer" title="Dézoomer">−</button>
    <button type="button" aria-label="Recadrer les photos" title="Recadrer les photos">1×</button>
    <button type="button" aria-label="Zoomer" title="Zoomer sur les deux photos">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>
      </svg>
    </button>`;
  root.append(tools);
  const [out, reset, more] = tools.children;
  const viewer = root.closest('dialog');
  const photos = root.querySelectorAll('img');

  // Coordonnées relatives au cadre, communes aux deux images, même après redimensionnement.
  let scale = 1, x = 0, y = 0;
  const pointers = new Map();
  let pan = false, pendingTouch = false;
  function point(event) {
    // offsetX et offsetY suivent aussi la légère rotation de la diapositive.
    if (event.target === root && Number.isFinite(event.offsetX) && root.clientWidth && root.clientHeight) {
      return { x: event.offsetX / root.clientWidth, y: event.offsetY / root.clientHeight };
    }
    const box = root.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  }
  function apply() {
    // Dans la visionneuse, limiter le déplacement aux photos, hors des marges noires.
    let marginX = 0, marginY = 0;
    if (scale > 1 && viewer && root.clientWidth && root.clientHeight) {
      const ratio = root.clientWidth / root.clientHeight;
      const aspects = Array.from(photos, (img) => img.naturalWidth / img.naturalHeight);
      marginX = clamp(scale * (1 - Math.max(...aspects) / ratio) / 2, 0, (scale - 1) / 2);
      marginY = clamp(scale * (1 - ratio / Math.min(...aspects)) / 2, 0, (scale - 1) / 2);
    }
    x = clamp(x, 1 - scale + marginX, -marginX);
    y = clamp(y, 1 - scale + marginY, -marginY);
    root.style.setProperty('--compare-transform', scale === 1 ? 'none' : `translate(${x * 100}%, ${y * 100}%) scale(${scale})`);
    root.classList.toggle('compare-zoomed', scale > 1);
    const level = scaleLabel.format(scale) + '×';
    if (reset.textContent !== level) {
      reset.textContent = level;
      reset.setAttribute('aria-label', level + ' · Recadrer les photos');
    }
    more.disabled = scale === maxScale;
  }
  if (viewer) {
    new ResizeObserver(() => {
      if (scale > 1) apply();
    }).observe(root);
  }
  function zoom(target, anchor = center, destination = anchor) {
    root.dataset.touched = '1';
    const next = clamp(target, 1, maxScale);
    x = destination.x - (anchor.x - x) * next / scale;
    y = destination.y - (anchor.y - y) * next / scale;
    scale = next;
    apply();
  }
  more.addEventListener('click', () => zoom(scale * 1.6));
  out.addEventListener('click', () => zoom(scale / 1.6));
  reset.addEventListener('click', () => zoom(1));
  range.addEventListener('keydown', (event) => {
    if (!enabled() || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '+' || event.key === '=') zoom(scale * 1.6);
    else if (event.key === '-') zoom(scale / 1.6);
    else if (event.key === '0') zoom(1);
    else return;
    event.preventDefault();
  });
  root.addEventListener('wheel', (event) => {
    if (!enabled() || !event.deltaY || tools.contains(event.target)) return;
    if (!event.ctrlKey && (scale === 1 && event.deltaY > 0 || scale === maxScale && event.deltaY < 0)) return;
    event.preventDefault();
    const speed = event.deltaMode ? 0.06 : event.ctrlKey ? 0.01 : 0.0025;
    zoom(scale * Math.exp(-event.deltaY * speed), point(event));
  }, { passive: false });
  root.addEventListener('dblclick', (event) => {
    if (enabled() && !tools.contains(event.target)) zoom(scale > 1 ? 1 : 2.5, point(event));
  });

  function pinch() {
    const [a, b] = pointers.values();
    return {
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      distance: Math.hypot((a.x - b.x) * root.clientWidth, (a.y - b.y) * root.clientHeight),
    };
  }
  root.addEventListener('pointerdown', (event) => {
    if (!enabled() || event.button !== 0 || tools.contains(event.target) || pointers.size >= 2) return;
    const pos = point(event);
    pointers.set(event.pointerId, pos);
    root.setPointerCapture(event.pointerId);
    root.dataset.touched = '1';
    const onDivider = Math.abs(pos.x - range.value / 100) * root.clientWidth <= 24;
    pan = scale > 1 && (event.pointerType === 'mouse' || !onDivider);
    pendingTouch = pointers.size === 1 && scale === 1 && event.pointerType === 'touch';
    if (pointers.size === 1 && !pan && event.pointerType === 'mouse') sync(pos.x * 100);
  });
  root.addEventListener('pointermove', (event) => {
    if (!enabled()) return;
    const last = pointers.get(event.pointerId);
    if (!last) {
      if (!pointers.size && hover.matches && event.pointerType !== 'touch' && !tools.contains(event.target)) {
        sync(point(event).x * 100);
      }
      return;
    }
    const pos = point(event);
    // Laisser le temps de poser un second doigt ou de faire défiler la page.
    if (pendingTouch) {
      const dx = Math.abs(pos.x - last.x) * root.clientWidth;
      const dy = Math.abs(pos.y - last.y) * root.clientHeight;
      if (dx < 4 || dx < dy) return;
      pendingTouch = false;
    }
    const previous = pointers.size === 2 && pinch();
    pointers.set(event.pointerId, pos);
    if (previous) {
      const next = pinch();
      if (previous.distance) zoom(scale * next.distance / previous.distance, previous.mid, next.mid);
    } else if (pan) {
      zoom(scale, last, pos);
    } else sync(pos.x * 100);
  });
  function release(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (pendingTouch && event.type === 'pointerup' && enabled()) sync(point(event).x * 100);
    pendingTouch = false;
    if (pointers.size) pan = true;
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(name, release);

  // Un même cadre sert à plusieurs manches. Aucune photo ne doit hériter du zoom précédent.
  function resetPhoto(event) {
    if (event.target.tagName !== 'IMG') return;
    pointers.clear();
    if (scale === 1) return;
    scale = 1;
    apply();
  }
  root.addEventListener('load', resetPhoto, true);
  root.addEventListener('error', resetPhoto, true);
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
