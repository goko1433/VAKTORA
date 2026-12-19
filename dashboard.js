// Presentation only. Use the existing engine's formatted values and record order.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const pages = [...document.querySelectorAll('.page')];
  const links = document.querySelectorAll('nav a,header .round[href]');
  const filters = document.querySelectorAll('.tab');

  function showPage(moveFocus) {
    const hash = location.hash.slice(1);
    const adding = hash === 'yeni-kayit';
    const page = pages.find(p => p.id === (adding ? 'odemeler' : hash)) || pages[0];
    for (const panel of pages) panel.hidden = panel !== page;
    for (const link of links) {
      if (link.hash === (adding ? "#yeni-kayit" : "#" + page.id)) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    const destination = adding ? byId(hash) : page.querySelector('h1');
    if (moveFocus) destination.focus({preventScroll: true});
    if (adding) destination.scrollIntoView({block:'start'});
    else if (moveFocus) window.scrollTo(0, 0);
    // Re-measure canvases now that the panel has a layout.
    if (page.id === 'analiz') window.dispatchEvent(new Event('resize'));
  }

  function showRecords() {
    for (const button of filters) {
      button.setAttribute('aria-pressed', String(button.classList.contains('active')));
    }
    const preview = byId('upcoming');
    const next = preview.cloneNode(false);
    const records = [...db.records].sort((a, b) => recordTime(a) - recordTime(b)).slice(0, 3);
    for (const record of records) {
      const row = document.createElement('a');
      row.href = '#odemeler';
      row.className = 'summary-row';
      const name = document.createElement('strong');
      const date = document.createElement('small');
      const value = document.createElement('b');
      name.textContent = record.name;
      const late = recordTime(record) < Date.now();
      date.classList.toggle('late', late);
      date.textContent = (late ? 'Gecikti · ' : '') + formatDateTime(record.due);
      value.textContent = record.type === 'reminder' ? 'Hatırlatma' : money(record.amount, record.currency);
      value.setAttribute('aria-hidden',String(document.body.classList.contains('masked')));
      row.append(name, date, value);
      next.append(row);
    }
    if (!records.length) {
      const start = document.createElement('a');
      start.className = 'new-record';
      start.href = '#yeni-kayit';
      start.textContent = '+ Ödeme veya hatırlatma ekle';
      next.append(start);
    }
    // The engine refreshes the list periodically. Keep focused links intact.
    if (!preview.isEqualNode(next)) preview.replaceChildren(...next.childNodes);
  }

  function watch(id, update) {
    update();
    new MutationObserver(update).observe(byId(id), {childList: true});
  }
  function mirror(source, destination) {
    const output = byId(destination);
    watch(source, () => {
      const text = byId(source).textContent;
      if (output.textContent !== text) output.textContent = text;
    });
  }
  mirror('available', 'transferAmount');
  mirror("v7speed","detailSpeed");
  watch('recordList', showRecords);
  watch('vaultList', () => {
    byId('noVaultChart').hidden = db.vault.some(v => v.currency === db.finance.currency);
  });
  // renderAll refreshes speedHistory after saving, resetting or restoring a plan.
  watch('speedHistory', () => byId('ozet').classList.toggle('unplanned', !db.finance.initial));
  addEventListener('hashchange', () => showPage(true));
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.closest('.upcoming') && link.hash === '#odemeler' && !filters[0].classList.contains('active')) {
      filters[0].click();
    }
    if (link.hash === location.hash) {
      event.preventDefault();
      showPage(true);
    }
  });
  const $ = selector => document.querySelector(selector);
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  const menu = byId('menu'), choices = byId('choices');
  const storageKey = 'vaktora.home.8';
  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
  function store() {
    try { localStorage.setItem(storageKey, JSON.stringify(prefs)); }
    catch { toast('Tercihlerin bu cihazda saklanamadı.'); }
  }
  const totals = new Intl.NumberFormat('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2});
  watch('vaultTotal', () => {
    const amount = totals.format(vaultTotalTRY());
    const b = byId('startBalance');
    if (b.dataset.last === amount) return;
    b.dataset.last = amount;
    const [large,small] = amount.split(',');
    const decimals = document.createElement('span');
    decimals.textContent = ','+small+' TL';
    b.replaceChildren(large,decimals);
  });
  watch('vaultList', () => {
    const v = db.vault[0], row = byId('lastCash');
    byId('recentDate').textContent = v ? new Date(v.date).toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric'}) : 'Son hareket';
    if (!v) { row.textContent='Henüz kasa hareketin yok.';return; }
    const amount = document.createElement('strong'), note = document.createElement('span');
    amount.textContent = (v.type==='out'?'−':'+')+money(v.amount,v.currency);
    note.textContent = v.note || (v.type==='out'?'Para çekme':'Para ekleme');
    row.replaceChildren(amount,note);
  });
  function near() {
    return db.records.filter(r=>recordTime(r)<=Date.now()+7*86400000).sort((a,b)=>recordTime(a)-recordTime(b));
  }
  watch('recordList', () => {
    const list=near(), count=byId('count'), late=list.filter(r=>recordTime(r)<Date.now()).length;
    count.hidden=!list.length;
    count.textContent=list.length>99?'99+':list.length;
    count.parentNode.setAttribute('aria-label','Bildirimler, '+list.length+' kayıt');
    byId('dueMessage').textContent = late ? late+' kaydın vadesi geçti. Ödeme takvimini kontrol et.' :
      list.length ? 'Önümüzdeki 7 gün içinde '+list.length+' kaydın var.' : 'Ödemelerini ve hatırlatmalarını tek yerde topla.';
    byId('dueAction').textContent = list.length ? 'Kayıtları gör':'Kayıt ekle';
    byId('dueAction').href = list.length ? '#odemeler' : '#yeni-kayit';
    if (db.finance.initial) {
      const percent=Math.max(0,100*(1-remaining()/db.finance.initial));
      byId('planMessage').textContent = remaining()<=0?'Tebrikler, planındaki hedefe ulaştın.':
        percent<0.05?'Borcunun nasıl azalacağını incele.':'Planına göre borcun %'+num(percent,1)+' azaldı.';
    }
  });
  function visibility() {
    document.body.classList.toggle('masked',!!prefs.masked);
    const eye=$('.eye');
    eye.innerHTML=icon(prefs.masked?'off':'eye');
    eye.setAttribute('aria-label','Ana sayfadaki tutarları '+(prefs.masked?'göster':'gizle'));
    eye.setAttribute('aria-pressed',String(!!prefs.masked));
    for (const el of document.querySelectorAll('.private,#lastCash,.summary-row b')){
      el.setAttribute('aria-hidden',String(!!prefs.masked));
    }
    if (prefs.masked) details(false);
  }
  $('.eye').onclick = () => {prefs.masked=!prefs.masked;store();visibility()};
  function details(expanded) {
    byId('breakdown').hidden=!expanded;
    const button=byId('detailsToggle');
    button.setAttribute('aria-expanded',String(expanded));
    button.innerHTML=(expanded?'Detayları gizle':'Plan detaylarını gör')+icon('right');
  }
  byId('detailsToggle').onclick=()=>details(byId('breakdown').hidden);
  const banners = [...document.querySelectorAll('.banner')];
  function bannerState() {
    banners.forEach(el=>el.hidden=!!prefs[el.id]);
    $('.banners').hidden=banners.every(el=>el.hidden);
  }
  banners.forEach(el=>el.querySelector('.dismiss').onclick=()=>{prefs[el.id]=true;store();bannerState()});
  const rail=$('.banners');
  rail.addEventListener('click',e=>{
    if(e.target.closest('a,button')||!matchMedia('(hover:hover)').matches)return;
    const last=rail.scrollLeft>rail.clientWidth/2;
    rail.scrollTo({left:last?0:rail.scrollWidth,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
  });
  const fold = value => value.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i').trim();
  const lists = {recordList:renderRecords, vaultList:renderVault, historyList:renderHistory};
  for (const [id,render] of Object.entries(lists)) {
    const field=byId(id+'Query');
    function apply() {
      const q=fold(field.value), items=byId(id).querySelectorAll('.item');
      let hits=0;
      for (const item of items) {
        item.hidden=!!q && !fold(item.firstElementChild.textContent).includes(q);
        if (!item.hidden) hits++;
      }
      byId(id+'Empty').hidden=!items.length||hits>0;
    }
    field.oninput=()=>id==='recordList'?apply():render();
    watch(id,apply);
  }
  function navigate(page,after) {
    const done=()=>{ if(after)requestAnimationFrame(after) };
    if(location.hash==='#'+page){
      showPage(true);
      done();
      return;
    }
    addEventListener('hashchange',done,{once:true});
    location.hash=page;
  }
  function openList(query='') {
    byId('recordListQuery').value=query;
    filters[0].click();
    navigate('odemeler');
  }
  document.addEventListener('click',event=>{
    const a=event.target.closest('.upcoming a, #dueAction');
    if (!a || a.hash!=='#odemeler') return;
    openList(a.querySelector('strong')?.textContent||'');
  });
  const shortcuts = {
    deposit:['up','Para Ekle','kasa','in'], payment:['paper','Ödeme Ekle','yeni-kayit','payment'],
    reminder:['bell','Hatırlatıcı Ekle','yeni-kayit','reminder'], search:['search','Ara'],
    withdraw:['down','Para Çek','kasa','out'], plan:['target','Borç Planım','ayarlar'],
    reports:['analiz','Analiz','analiz'], transfer:['swap','Kasaya Aktar','kasa'],
    movements:['card','Kasa Hareketleri','kasa'], bills:['odemeler','Ödemeler','odemeler'],
    past:['clock','Ödeme Geçmişi','odemeler'], backup:['backup','Yedekleme','ayarlar']
  };
  const defaults=['deposit','payment','reminder','search'];
  const selected=()=>Array.isArray(prefs.quick)&&prefs.quick.length===4&&prefs.quick.every(k=>Object.hasOwn(shortcuts,k))?prefs.quick:defaults;
  function go(key) {
    if(key==='search'){panel('search');return}
    const [,,page,type]=shortcuts[key];
    menu.close();
    if (type) byId(page==='kasa'?'vType':'rType').value=type;
    if(key==='bills'){openList();return}
    const focus={deposit:'#vAmount',withdraw:'#vAmount',movements:'#vaultListQuery',past:'#historyListQuery',backup:'#restoreFile',transfer:'.vault .good'}[key];
    navigate(page,()=>{
      if (!focus) return;
      const field=$(focus);
      const target=field.closest('.card')||field;
      target.scrollIntoView({block:'start'});
      if(type)field.focus({preventScroll:true});
    });
  }
  function action(label,symbol,handler,host=choices) {
    const button=document.createElement('button');
    button.type='button';
    button.className='option';
    button.innerHTML=icon(symbol)+'<span></span>'+icon('right');
    button.querySelector('span').textContent=label;
    button.onclick=handler;
    host.append(button);
    return button;
  }
  function drawQuick() {
    const group=byId('quick');
    group.replaceChildren();
    for (const k of selected()) {
      const [symbol,label]=shortcuts[k];
      const b=action(label,symbol,()=>go(k),group);
      b.dataset.key=k;
      b.lastElementChild.remove();
    }
  }
  function edit() {
    const draft=selected().slice();
    const tip=document.createElement('p');
    tip.textContent='Ana sayfada görmek istediğin 4 işlemi sırayla seç.';
    choices.append(tip);
    const group=document.createElement('div');
    group.className='options';
    choices.append(group);
    for (const [k,[symbol,label]] of Object.entries(shortcuts)) {
      const b=action(label,symbol,()=>{
        const i=draft.indexOf(k);
        if(i!==-1) draft.splice(i,1);
        else if(draft.length<4)draft.push(k);
        refresh();
      },group);
      b.dataset.key=k;
      b.lastElementChild.remove();
      b.append(document.createElement('b'));
    }
    const save=action('Kaydet','edit',()=>{prefs.quick=draft;store();drawQuick();menu.close()});
    save.className='btn primary';
    function refresh(){
      for (const button of group.children){
        const i=draft.indexOf(button.dataset.key);
        button.disabled=i===-1 && draft.length===4;
        button.setAttribute('aria-pressed',String(i!==-1));
        button.lastElementChild.textContent=i===-1?'':i+1;
      }
      save.disabled=draft.length!==4;
      save.querySelector('span').textContent=save.disabled?'Seçilen işlem ('+draft.length+'/4)':'Kaydet';
    }
    refresh();
    action('Varsayılan kısayolları ve önerileri geri getir','swap',()=>{
      prefs.quick=defaults;
      banners.forEach(el=>delete prefs[el.id]);
      store();drawQuick();bannerState();menu.close();
    });
  }
  function recordOption(record,host) {
    action(record.name+' · '+(recordTime(record)<Date.now()?'Gecikti · ':'')+formatDateTime(record.due),'odemeler',()=>{
      menu.close();openList(record.name);
    },host);
  }
  function search() {
    const input=document.createElement('input'), results=document.createElement('div');
    input.type='search'; input.placeholder='İşlem, ödeme veya not ara';input.autofocus=true;
    input.setAttribute('aria-label',input.placeholder);
    choices.append(input,results);
    input.oninput=()=>{
      results.replaceChildren();
      const q=fold(input.value);
      for (const [k,[symbol,label]] of Object.entries(shortcuts)){
        if(k!=='search'&&fold(label).includes(q))action(label,symbol,()=>go(k),results);
      }
      if (q) {
        for (const r of db.records) if (fold(r.name+' '+(r.note||'')).includes(q)) recordOption(r,results);
        for (const [list,key,field] of [['vault','movements','vaultListQuery'],['history','past','historyListQuery']]){
          const hits=db[list].filter(r=>fold(r.note||r.name||'').includes(q));
          if (hits.length)action(shortcuts[key][1]+' ('+hits.length+')',shortcuts[key][0],()=>{
            byId(field).value=input.value;
            byId(field).oninput();go(key);
          },results);
        }
      }
      if(!results.childElementCount)results.textContent='Eşleşen işlem veya kayıt bulunamadı.';
    };
    input.oninput();
  }
  function panel(mode) {
    choices.replaceChildren();
    byId('menuTitle').textContent={cash:'Kasa işlemleri',debt:'Borç planım',alerts:'Bildirimler',edit:'Kısayolları düzenle',search:'Ara'}[mode];
    if(mode==='edit') edit();
    else if(mode==='search')search();
    else if(mode==='alerts'){
      const items=near();
      const tip=document.createElement('p');
      tip.textContent=items.length?'Gecikenler ve önümüzdeki 7 gün':'Gecikmiş veya önümüzdeki 7 gün içinde vadesi gelecek kaydın yok.';
      choices.append(tip);
      items.forEach(r=>recordOption(r,choices));
      action('Tüm ödemelere git','odemeler',()=>go('bills'));
    }else{
      const keys=mode==='cash'?['deposit','withdraw','transfer','movements']:['plan','reports','transfer'];
      for(const k of keys)action(shortcuts[k][1],shortcuts[k][0],()=>go(k));
    }
    menu.showModal();
    menu.scrollTop=0;
  }
  document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>panel(b.dataset.panel));
  byId('closeMenu').onclick=()=>menu.close();
  menu.addEventListener('click',e=>{if(e.target===menu&&e.clientY<menu.getBoundingClientRect().top)menu.close()});
  addEventListener('hashchange',()=>menu.close());
  bannerState();drawQuick();visibility();showPage(false);
})();
