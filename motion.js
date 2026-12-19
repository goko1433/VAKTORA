// Independent presentation layer. No financial state or storage access.
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = matchMedia('(min-width: 901px)');
  const clamp = n => Math.max(0, Math.min(1, n));
  const running = new Set();

  // Analytical step response of m*x'' + c*x' + k*(x-target) = 0.
  // Pre-sample for WAAPI so a spring can run without a JS frame loop.
  const mass = .8, stiffness = 360, damping = 26;
  const decay = damping / (2 * mass);
  const freq = Math.sqrt(stiffness / mass - decay ** 2);
  function response(t) {
    return 1 - Math.exp(-decay*t) * (Math.cos(freq*t) + decay/freq*Math.sin(freq*t));
  }
  const samples = Array.from({length:51}, (_, i) => i === 50 ? 1 : response(i / 120));
  function spring(el, frame, options = {}) {
    if (reduced.matches || !el.animate) return null;
    const animation = el.animate(samples.map(frame), {duration:420, ...options});
    running.add(animation);
    animation.finished.then(() => running.delete(animation), () => running.delete(animation));
    return animation;
  }
  function decor(name) {
    const node = document.createElement('span');
    node.className = name;
    node.setAttribute('aria-hidden','true');
    return node;
  }

  // One movable selection surface per group, including regenerated calendar grids.
  function indicator(host, selector) {
    const pill = decor('glider');
    let previous, motion;
    function move() {
      const item = host.querySelector(selector);
      if (!item || !item.offsetWidth) {
        previous = null;
        pill.hidden = true;
        return;
      }
      const next = [item.offsetLeft,item.offsetTop,item.offsetWidth,item.offsetHeight];
      if (pill.parentNode !== host) host.append(pill);
      pill.hidden = false;
      host.classList.add('gliding');
      if (previous && previous.every((n,i) => n === next[i])) return;
      const matrix = new DOMMatrixReadOnly(getComputedStyle(pill).transform);
      const origin = [matrix.e,matrix.f,matrix.a*100,matrix.d*44];
      const place = ([x,y,w,h]) => 'translate3d('+x+'px,'+y+'px,0) scale('+w/100+','+h/44+')';
      motion?.cancel();
      pill.style.transform = place(next);
      if (previous) {
        motion = spring(pill, p => ({transform:place(next.map((v,i) => origin[i]+(v-origin[i])*p))}));
      }
      previous = next;
    }
    const observer = new MutationObserver(move);
    observer.observe(host, {subtree:true,childList:true,attributes:true,attributeFilter:['aria-current','aria-pressed']});
    new ResizeObserver(move).observe(host);
    move();
  }
  indicator($('nav'), '[aria-current]');
  indicator($('.tabs'), '.tab.active');
  indicator($('#vkgrid'), '.selected');
  indicator($('#vkhgrid'), '.selected');

  // Cross-fade a fixed 8px optical veil. Do not tween a blur radius.
  const entrances = new WeakMap();
  function reveal(el, delay=0) {
    if (reduced.matches || !el.animate) return;
    entrances.get(el)?.cancel();
    const veil = decor('veil');
    el.append(veil);
    const opts = {delay,fill:'backwards'};
    const focus = spring(veil, p => ({opacity:clamp(1-p)}),opts);
    focus.finished.then(() => veil.remove(), () => veil.remove());
    entrances.set(el,spring(el,p => ({
      transform:'translate3d(0,'+12*(1-p)+'px,0)', opacity:clamp(p)
    }),opts));
  }
  const seen = new IntersectionObserver(entries => {
    let i = 0;
    for (const {target,isIntersecting} of entries) {
      if (isIntersecting && target.offsetWidth) {
        seen.unobserve(target);
        reveal(target, Math.min(i++,6)*52);
      }
    }
  },{rootMargin:'0px 0px 48px'});
  function enterPage() {
    seen.disconnect();
    $('.page:not([hidden])').querySelectorAll('.page-heading,.banners,.favorites,.account,.card').forEach(el=>seen.observe(el));
    scrollFrame();
  }
  for(const dialog of document.querySelectorAll('dialog')){
    new MutationObserver(()=>{if(dialog.open) spring(dialog,p=>({
      transform:'translateY('+(1-p)*(desktop.matches?16:48)+'px)',opacity:clamp(p)
    }))}).observe(dialog,{attributes:true,attributeFilter:['open']});
  }
  let pressed;
  document.addEventListener('pointerdown',e=>{
    pressed=e.target.closest('button,a,label.btn');
    if(!pressed||reduced.matches)return;
    pressed.style.scale='.97';
  });
  function release(){
    if(!pressed)return;
    pressed.style.scale='';
    spring(pressed,p=>({scale:String(.97+.03*p)}));
    pressed=null;
  }
  ['pointerup','pointercancel','blur'].forEach(type=>addEventListener(type,release));
  const progress=$('.reading'), art=$('.art');
  let queued=false;
  function scrollFrame(){
    if(queued)return;
    queued=true;
    requestAnimationFrame(()=>{
      const y=Math.max(0,scrollY);
      progress.style.transform='scaleX('+clamp(y/Math.max(1,document.documentElement.scrollHeight-innerHeight))+')';
      if(!reduced.matches) art.style.transform='translateY('+Math.min(y*.05,10)+'px)';
      queued=false;
    });
  }
  addEventListener('scroll',scrollFrame,{passive:true});
  addEventListener('resize',scrollFrame);
  addEventListener('hashchange',enterPage);
  let active, last, frame;
  document.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||reduced.matches)return;
    last=e;
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      const node=last.target.closest('.account,.banner,#quick .option,.primary,.round');
      if(active!==node){
        active?.classList.remove('lit');
        if(active)active.style.translate='';
        active=node;
      }
      if(!node)return;
      const rect=node.getBoundingClientRect(), x=last.clientX-rect.left, y=last.clientY-rect.top;
      node.style.setProperty('--mouse-x',x+'px');
      node.style.setProperty('--mouse-y',y+'px');
      node.classList.add('lit');
      if(node.matches('.primary,.round'))node.style.translate=((x/rect.width-.5)*5)+'px '+((y/rect.height-.5)*5)+'px';
    });
  });
  reduced.addEventListener('change',()=>{
    if(reduced.matches)for(const motion of running)motion.cancel();
    art.style.transform='';
    if(active){active.classList.remove('lit');active.style.translate=''}
  });
  enterPage();
})();
