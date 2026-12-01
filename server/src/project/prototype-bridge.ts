export const PROTOTYPE_BRIDGE = /* js */ `
(function(){
  var interactive = false;
  var pins = [];
  var activeId = null;
  var hoveredEl = null;
  var markers = {};        // id -> visible <button> (reused across setPins calls)
  var dotsHidden = false;  // hide all pin dots (view clean prototype)
  var composingSel = null; // selector of element being annotated -> report live position to parent

  function cssPath(el){
    if(!(el instanceof Element)) return '';
    var parts = [];
    while(el && el.nodeType === 1 && el !== document.body && parts.length < 5){
      var part = el.tagName.toLowerCase();
      if(el.id){ part += '#' + el.id; parts.unshift(part); break; }
      var cls = (el.className && typeof el.className === 'string')
        ? el.className.trim().split(/\\s+/).slice(0,2).filter(Boolean) : [];
      if(cls.length) part += '.' + cls.join('.');
      var parent = el.parentElement;
      if(parent){
        var sibs = Array.prototype.filter.call(parent.children, function(c){ return c.tagName === el.tagName; });
        if(sibs.length > 1) part += ':nth-of-type(' + (Array.prototype.indexOf.call(sibs, el) + 1) + ')';
      }
      parts.unshift(part);
      el = el.parentElement;
    }
    return parts.join(' > ');
  }
  function info(el){
    if(!el || el.nodeType !== 1) return null;
    var r = el.getBoundingClientRect();
    return { el: el, sel: cssPath(el), x: r.left, y: r.top, w: r.width, h: r.height, text: (el.textContent||'').trim().slice(0,60) };
  }
  function insideOverlay(el){ return !!(el && el.closest && el.closest('[data-sarus]')); }

  // ---- hover outline (placed in document, document coordinates) ----
  var outline = document.createElement('div');
  outline.setAttribute('data-sarus','outline');
  outline.style.cssText = 'position:absolute;pointer-events:none;border:2px dashed #4f46e5;background:rgba(79,70,229,0.06);'
    + 'border-radius:6px;display:none;z-index:2147483645;box-sizing:border-box;';

  // Highlight the area only — do NOT show the element name/selector (distracting while selecting).
  function placeOutline(i){
    outline.style.left = (i.x + window.scrollX - 2) + 'px';
    outline.style.top  = (i.y + window.scrollY - 2) + 'px';
    outline.style.width  = (i.w + 4) + 'px';
    outline.style.height = (i.h + 4) + 'px';
  }
  function hideOutline(){ outline.style.display = 'none'; hoveredEl = null; }

  // ---- pin markers ----
  function targetOf(p){
    // Cache the resolved element; only re-querySelector when lost (avoid querying every scroll frame).
    if(p._target && p._target.isConnected) return p._target;
    try { p._target = p.selector ? document.querySelector(p.selector) : null; } catch(_){ p._target = null; }
    return p._target;
  }
  function positionPin(p){
    if(!p._el) return;
    var el = targetOf(p);
    // SPA-scope: element no longer on the current route -> hide dot (avoid orphan dot at stale coordinates).
    if(!el){ p._el.style.display = 'none'; return; }
    p._el.style.display = dotsHidden ? 'none' : 'flex';
    var r = el.getBoundingClientRect();
    p._el.style.left = (r.right + window.scrollX - 12) + 'px';
    p._el.style.top  = (r.top + window.scrollY + 12) + 'px';
  }
  function applyActive(b, on){
    b.style.transform = on ? 'translate(-50%,-50%) scale(1.15)' : 'translate(-50%,-50%)';
    b.style.boxShadow = on ? '0 0 0 4px rgba(79,70,229,.25),0 2px 6px rgba(0,0,0,.25)' : '0 2px 6px rgba(0,0,0,.25)';
  }
  function createMarker(id){
    var b = document.createElement('button');
    b.setAttribute('data-sarus','pin');
    b.style.cssText = 'position:absolute;box-sizing:border-box;transform:translate(-50%,-50%);width:24px;height:24px;padding:0;'
      + 'border:2px solid #fff;border-radius:9999px;border-bottom-left-radius:0;background:#4f46e5;color:#fff;'
      + 'font:600 11px ui-sans-serif,system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.25);'
      + 'display:flex;align-items:center;justify-content:center;z-index:2147483646;transition:transform .1s ease;';
    b.addEventListener('mouseenter', function(){ if(id !== activeId) b.style.transform = 'translate(-50%,-50%) scale(1.12)'; });
    b.addEventListener('mouseleave', function(){ if(id !== activeId) b.style.transform = 'translate(-50%,-50%)'; });
    b.addEventListener('click', function(ev){ ev.preventDefault(); ev.stopPropagation(); parent.postMessage({ type:'pinClick', id:id }, '*'); });
    document.body.appendChild(b);
    return b;
  }
  // Diff by id: only add/remove/update, don't rebuild everything on each setPins.
  function renderPins(){
    var keep = {};
    pins.forEach(function(p){ keep[p.id] = 1; });
    for(var id in markers){ if(!keep[id]){ markers[id].remove(); delete markers[id]; } }
    pins.forEach(function(p){
      var b = markers[p.id] || (markers[p.id] = createMarker(p.id));
      if(b.textContent !== p.label) b.textContent = p.label;
      applyActive(b, p.id === activeId);
      b.style.display = dotsHidden ? 'none' : 'flex';
      p._el = b;
      positionPin(p);
    });
  }
  function postComposeRect(){
    if(!composingSel) return;
    var el = null; try { el = document.querySelector(composingSel); } catch(_){}
    if(!el) return;
    var r = el.getBoundingClientRect();
    parent.postMessage({ type:'composeRect', rect:{ x:r.left, y:r.top, w:r.width, h:r.height } }, '*');
  }
  function positionAll(){
    for(var i=0;i<pins.length;i++) positionPin(pins[i]);
    if(hoveredEl && hoveredEl.isConnected){ var inf = info(hoveredEl); if(inf) placeOutline(inf); }
    postComposeRect();
  }

  // ---- locate: scroll to + flash-highlight an element ----
  function flash(el){
    var r = el.getBoundingClientRect();
    var box = document.createElement('div');
    box.setAttribute('data-sarus','flash');
    box.style.cssText = 'position:absolute;z-index:2147483647;pointer-events:none;border-radius:6px;'
      + 'border:2px solid #4f46e5;background:rgba(79,70,229,0.12);box-shadow:0 0 0 9999px rgba(0,0,0,0.04);'
      + 'transition:opacity .25s ease;opacity:1;'
      + 'left:' + (r.left + window.scrollX - 2) + 'px;top:' + (r.top + window.scrollY - 2) + 'px;'
      + 'width:' + (r.width + 4) + 'px;height:' + (r.height + 4) + 'px;';
    document.body.appendChild(box);
    setTimeout(function(){ box.style.opacity = '0'; }, 1400);
    setTimeout(function(){ box.remove(); }, 1700);
  }

  // ---- events ----
  // Emit cursor coordinates (viewport-inside-iframe) for realtime presence, throttled ~60ms.
  var lastCursor = 0;
  document.addEventListener('mousemove', function(e){
    var now = Date.now();
    if(now - lastCursor > 60){ lastCursor = now; parent.postMessage({ type:'cursor', x:e.clientX, y:e.clientY }, '*'); }
    if(!interactive) return;
    if(insideOverlay(e.target)) return;
    var i = info(e.target);
    if(!i){ hideOutline(); return; }
    if(!outline.parentNode) document.body.appendChild(outline);
    outline.style.display = 'block';
    hoveredEl = i.el;
    placeOutline(i);
  });
  document.addEventListener('mouseleave', hideOutline);
  // A static snapshot captures EXACTLY one page: block <a> navigation to other URLs
  // (external pages usually set X-Frame-Options so the iframe would "refused to connect" and
  // other pages were never captured anyway). Still allow in-page anchors (#id) to
  // scroll to a section. Use capture + run before the interactive handler to always block navigation.
  document.addEventListener('click', function(e){
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if(!a) return;
    var href = a.getAttribute('href') || '';
    if(href.charAt(0) === '#') return; // in-page anchor: allow normal scrolling
    e.preventDefault();
  }, true);
  document.addEventListener('click', function(e){
    if(!interactive) return;
    if(insideOverlay(e.target)) return; // click on a pin -> let the pin's handler deal with it
    e.preventDefault(); e.stopPropagation();
    var i = info(e.target);
    if(i) parent.postMessage({ type:'pick', info:{ sel:i.sel, text:i.text, x:i.x, y:i.y, w:i.w, h:i.h, sx:window.scrollX, sy:window.scrollY, cx:e.clientX, cy:e.clientY } }, '*');
  }, true);

  // Reposition pin/outline when layout changes. Scroll/sticky also re-measure to stay aligned.
  var raf = 0;
  function schedule(){ if(raf) return; raf = requestAnimationFrame(function(){ raf = 0; positionAll(); }); }
  window.addEventListener('scroll', schedule, true);
  window.addEventListener('resize', schedule);
  // SPA route change (DOM swap without scroll/resize) -> re-eval position + orphan-scope.
  try { new MutationObserver(schedule).observe(document.body, { childList:true, subtree:true }); } catch(_){}

  // "Pin mode" cursor: comment bubble + plus sign (hotspot at the pointed tip 4,24).
  // !important to override the cursor:pointer of elements inside the prototype.
  var pinCss = document.createElement('style');
  pinCss.textContent = 'html.__mlpin, html.__mlpin *{cursor:url("data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%2728%27 height=%2728%27 viewBox=%270 0 28 28%27><path d=%27M4 24 V10 a6 6 0 0 1 6-6 h8 a6 6 0 0 1 6 6 v4 a6 6 0 0 1-6 6 h-8 z%27 fill=%27%23202223%27 stroke=%27white%27 stroke-width=%272%27/><path d=%27M10.5 12 h7 M14 8.5 v7%27 stroke=%27white%27 stroke-width=%272%27 stroke-linecap=%27round%27/></svg>") 4 24, crosshair !important}';
  (document.head || document.documentElement).appendChild(pinCss);

  window.addEventListener('message', function(e){
    var d = e.data; if(!d || typeof d !== 'object') return;
    if(d.type === 'setInteractive'){
      interactive = d.value;
      document.documentElement.classList.toggle('__mlpin', !!interactive);
      if(!interactive) hideOutline();
    } else if(d.type === 'setPins'){
      pins = (d.pins || []).map(function(p){ return { id:p.id, label:p.label, selector:p.selector, px:p.px, py:p.py }; });
      activeId = d.activeId || null;
      renderPins();
    } else if(d.type === 'setComposing'){
      composingSel = d.selector || null;
      postComposeRect();
    } else if(d.type === 'locate'){
      var el = null;
      try { el = d.selector ? document.querySelector(d.selector) : null; } catch(_){ el = null; }
      if(el){ el.scrollIntoView({ block:'center', behavior:'smooth' }); flash(el); }
      parent.postMessage({ type:'located', selector: d.selector, found: !!el }, '*');
    } else if(d.type === 'setDotsVisible'){
      dotsHidden = !d.value;
      for(var mid in markers){ markers[mid].style.display = dotsHidden ? 'none' : 'flex'; }
    }
  });

  parent.postMessage({ type:'ready' }, '*');
})();
`;

export function injectBridge(html: string, nonce?: string): string {
  const nonceAttr = nonce ? ` nonce="${nonce}"` : '';
  const bridgeTag = `<script${nonceAttr}>${PROTOTYPE_BRIDGE}</script>`;

  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${bridgeTag}</body>`);
  }
  return `${html}${bridgeTag}`;
}
