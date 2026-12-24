// Middle and front picture layers (a picture or GIF) shared by every waiting screen.
// The middle one sits behind the scene, in front of the background; the front one lies on top of
// everything. Start: ?middle=/path&front=/path (same origin only). Later: postMessage
// {type:'print:middle', url} or {type:'print:front', url}; an empty url takes the layer away.
// A page calls waitLayers.init(changed): `changed` runs when the middle layer comes or goes, so a
// page whose scene is a film can switch to its see-through version (body.custom-mid).
(() => {
  'use strict';
  const css = document.createElement('style');
  css.textContent =
    '.wait-layer{position:fixed;inset:0;width:100%;height:100%;object-fit:cover;display:none;pointer-events:none;}' +
    // The middle layer has no z-index: it paints in page order, after the background and before
    // the scene. The front layer stays under a page's own test panel (z-index 9 and up).
    '.wait-layer.on{display:block;}#frontimg{z-index:8;}body.custom-mid{background:#000;}';
  document.head.append(css);

  const same = (url) => {
    if (typeof url !== 'string' || !url.trim()) return '';
    try {
      const u = new URL(url, location.href);
      return u.origin === location.origin && /^https?:$/.test(u.protocol) ? u.href : '';
    } catch (e) {
      return '';
    }
  };

  function make(id, before) {
    const img = document.createElement('img');
    img.id = id;
    img.className = 'wait-layer';
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    if (before) before.after(img);
    else document.body.append(img);
    return img;
  }

  let changed = () => {};
  const layers = {};

  function set(name, url) {
    const img = layers[name];
    if (!img) return;
    const src = same(url);
    if ((img.getAttribute('src') || '') === src) return;
    const off = () => {
      img.removeAttribute('src');
      img.classList.remove('on');
      if (name === 'middle') {
        document.body.classList.remove('custom-mid');
        changed();
      }
    };
    if (!src) {
      off();
      return;
    }
    img.onload = () => {
      img.classList.add('on');
      if (name === 'middle') {
        document.body.classList.add('custom-mid');
        changed();
      }
    };
    img.onerror = off;
    img.src = src;
  }

  function init(onChange) {
    if (typeof onChange === 'function') changed = onChange;
    // Behind the scene: straight after the page's own background picture (or its backdrop).
    const back = document.getElementById('backdrop') || document.getElementById('bgimg');
    layers.middle = make('midimg', back);
    layers.front = make('frontimg', null);
    const params = new URLSearchParams(location.search);
    set('middle', params.get('middle'));
    set('front', params.get('front'));
    addEventListener('message', (e) => {
      if (e.source !== window && e.source !== parent) return;
      const m = e.data;
      if (!m || typeof m !== 'object') return;
      if (m.type === 'print:middle') set('middle', m.url);
      else if (m.type === 'print:front') set('front', m.url);
    });
  }

  window.waitLayers = { init, set };
})();
