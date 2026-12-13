/* Load the relevant PDF excerpt bundle on demand, including from a local file. */
(function () {
  'use strict';
  const images=new Map(), loading=new Map(), icon=fbIcon;
  const assets={intro:'./assets/pages-intro.js',attention:'./assets/pages-attention.js',
    memory:'./assets/pages-memory.js',workload:'./assets/pages-workload.js'};
  function load(id) {
    if (images.has(id)) return Promise.resolve(images.get(id));
    if (loading.has(id)) return loading.get(id);
    const request=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=assets[id];
      script.onload=()=>images.has(id)?resolve(images.get(id)):reject();
      script.onerror=()=>reject();
      document.head.append(script);
    }).finally(()=>loading.delete(id));
    loading.set(id,request);return request;
  }
  // When a card covers several pages, lead with the page illustrating that concept.
  const preferred={'W01-c1':21,'W01-c5':43,'W03-c2':117,'W03-c3':122,'W03-c6':129,'W05-c5':66,
    'W07-c4':163,'W08-c2':187,'W09-c3':15,'W09-c4':14,'W10-c3':16,'W10-c5':19};
  function mount(root,file,start,end,key,bound,shownPage) {
    const titles=window.SLIDE_INDEX?.[file.id]||{};
    const pages=Object.keys(titles).map(Number).filter(n=>n>=start&&n<=end).sort((a,b)=>a-b);
    if (!pages.length) {
      root.innerHTML='<p class="no-slide">这个页码没有收录原页节选。请用对应的 PDF 核对原文。</p>';
      return;
    }
    const initial=pages.includes(shownPage)?shownPage:pages.includes(preferred[key])?preferred[key]:pages[0];
    root.innerHTML=`<div class="preview-toolbar"><strong>${icon('BookOpen')} 课件原页节选</strong>
      <div class="preview-pager" role="group" aria-label="引用范围内的节选页">${pages.map(n=>`<button type="button" data-excerpt="${n}">P${n}</button>`).join('')}</div>
      <button type="button" class="preview-zoom" aria-label="放大节选" title="放大节选" aria-pressed="false" disabled>${icon('ZoomIn')}</button></div>
      <figure><div class="preview-frame" tabindex="0" aria-label="课件节选"><span class="preview-message" role="status"></span></div>
      <figcaption aria-live="polite"></figcaption></figure>`;
    const frame=root.querySelector('.preview-frame'),zoom=root.querySelector('.preview-zoom');
    let selected=initial;
    function scale(big) {
      frame.classList.toggle('magnified',big);
      zoom.setAttribute('aria-pressed',String(big));
      zoom.title=big?'还原大小':'放大节选';zoom.setAttribute('aria-label',zoom.title);
      zoom.innerHTML=icon(big?'ZoomOut':'ZoomIn');
      frame.scrollTop=frame.scrollLeft=0;
    }
    async function show(n) {
      selected=n; scale(false); zoom.disabled=true;
      root.querySelectorAll('[data-excerpt]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.excerpt)===n)));
      root.querySelector('figcaption').textContent=`P${n} · ${titles[n]}`;
      const link=root.parentElement.querySelector('.source-open');
      if (link && bound) { link.href=bound+'#page='+n;link.textContent=`打开本机课件第 ${n} 页 ↗`; }
      root.parentElement.querySelector('[data-pdf-id]').dataset.shownPage=n;
      frame.innerHTML='<span class="preview-message" role="status">正在加载课件节选…</span>';
      try {
        const source=await load(file.id);
        if (!source[n]) throw new Error();
        const image=new Image();
        image.alt=`${file.label} · PDF 第 ${n} 页局部：${titles[n]}`;
        image.src='data:image/jpeg;base64,'+source[n];
        await image.decode();
        if (!root.isConnected || selected!==n) return;
        frame.replaceChildren(image);zoom.disabled=false;
      } catch (_) {
        if (selected===n && root.isConnected) frame.innerHTML='<span class="preview-message" role="alert">节选加载失败。</span><button class="secondary" type="button" data-reload>重新加载</button>';
      }
    }
    root.addEventListener('click',e=>{
      const page=e.target.closest('[data-excerpt]');
      if (page) show(Number(page.dataset.excerpt));
      else if (e.target.closest('[data-reload]')) show(selected);
      else if (e.target.closest('.preview-zoom, .preview-frame img')) scale(!frame.classList.contains('magnified'));
    });
    show(initial);
  }
  window.CoursePreview={mount,register(id,values){if(Object.hasOwn(assets,id))images.set(id,values);}};
})();
