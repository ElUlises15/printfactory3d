(() => {
  const $ = s => document.querySelector(s);
  const productLink = $('#focus-item');
  const products = window.PF_PRODUCTOS;
  for (const id of ['stand-qr','tarjeta-qr','mate-carita','cactibuddy']) {
    const p = products.find(item => item.id === id);
    if (!p) continue;
    const button = document.createElement('button');
    button.setAttribute('aria-label', p.nombre);
    const img = new Image();
    img.src = p.fotos[0].src;
    img.alt = '';
    button.append(img);
    button.onclick = () => {
      for (const item of $('.thumbs').children)
        item.setAttribute('aria-pressed', String(item === button));
      $('#feature-photo').src = img.src;
      $('#feature-photo').alt = p.fotos[0].alt;
      $('.launch').dataset.piece = p.id; $('.launch').hidden=!['stand-qr','tarjeta-qr'].includes(p.id);
      productLink.textContent = p.nombre;
      productLink.href = '#pieza-' + p.id;
    };
    $('.thumbs').append(button);
    if ($('.thumbs').children.length === 1) button.click();
  }
  productLink.onclick = () => {
    if (document.getElementById(productLink.hash.slice(1))?.hidden)
      $('[data-cat="todos"]').click();
  };

  const dialog = $('#viewer');
  const models={'stand-qr':['stand'],'tarjeta-qr':['tarjeta']};
  const notes={
   'stand-qr':'Demo 3D del stand. Montaje y medidas aproximados. QR de muestra de Web e Instagram.',
   'tarjeta-qr':'Demo 3D de la tarjeta. El despiece separa las impresiones de cada cara. Medidas de la base.'
  };
  const palette=[['Blanco','#f7f5ef'],['Negro','#272931'],['Rojo','#de303d'],['Rosa','#f990ad'],['Verde','#23a669'],['Violeta','#8446d6'],['Azul','#2478ed'],['Amarillo','#ffbd17']];
  const select=$('#which'), swatches=$('.tones div'), canvas=$('.plot canvas');
  let product, index, color, controller, current, renderer;
  function paint(){
    $('#tone').textContent=palette[color][0];
    [...swatches.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===color)));
    const variant=product.variantes?.[select.value==='pack'?3:index];
    const name=variant ? product.nombre+' · '+variant.nombre : product.nombre;
    const price=variant?.precio??product.precio;
    $('#quote').href='https://wa.me/'+window.PF_CONFIG.whatsapp+'?text='+encodeURIComponent('¡Hola! Quiero consultar por '+name+' en color '+palette[color][0]+(price?' ($'+price.toLocaleString('es-AR')+')':'')+'. ¿Hay disponibilidad?');
    current?.color(palette[color][1]);
  }
  palette.forEach(([name,hex],i)=>{
    const b=document.createElement('button');
    b.setAttribute('aria-label',name);
    b.style.setProperty('--filament',hex);
    b.onclick=()=>{color=i;paint()};
    swatches.append(b);
  });
  const hideControls=value=>{
    for(const el of [canvas,$('.zoom'),$('.views'),$('.ruler'),$('.dimensions')])el.hidden=value;
    $('.plot img').hidden=!value;
    $('.assembly').hidden=true;
  };
  function stop(){controller?.abort();current=null}
  dialog.onclose=stop;
  async function load(){
    stop();
    controller=new AbortController();
    const {signal}=controller;
    const key=models[product.id][index];
    hideControls(true);
    const photo=product.fotos[product.id==='dinosaurios'?[0,2,3][index]:product.id==='chapitas'&&index?2:0];
    $('.plot img').src=photo.src;
    $('.plot img').alt=photo.alt;
    $('#instructions').textContent='Cargando modelo…';
    $('#model-note').textContent=select.value==='pack'?'Pack de tres. Vista y medidas de Coraza. Elegí cada diseño para verlo por separado.':(notes[product.id]||'Medidas exteriores del modelo digital.')+' Color orientativo.';
    paint();
    try{
      const [mod,buffer]=await Promise.all([import('./viewer.js'),fetch('models/'+key+'.bin',{signal}).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()})]);
      if(signal.aborted)return;
      const dims=({mate:[77.7,83,77.7],carita:[89.76,82.96,89.75],hueso:[59,31,4],patita:[36.6,45.5,3.8],tarjeta:[54,85.6,1.2]})[key]||Array.from(new Float32Array(buffer,0,3));
      $('.dimensions').innerHTML=['Ancho','Alto','Fondo'].map((l,i)=>'<span>'+l+'<b>'+dims[i].toLocaleString('es-AR',{maximumFractionDigits:1})+' mm</b></span>').join('');
      hideControls(false);
      renderer??=mod.create(canvas);
      current=renderer.show(buffer,key,signal,palette[color][1]);
      $('#instructions').textContent='Arrastrá para girar y pellizcá para acercar. Teclado con flechas, + y −.';
    }catch(e){
      if(!signal.aborted){
        hideControls(true);
        $('#instructions').textContent='Vista fotográfica. El modelo no está disponible. El color elegido se agrega a la consulta.';
      }
    }
  }
  function choose(i){
    index=i;
    const input=document.querySelector('#pieza-'+product.id+' input[value="'+i+'"]');
    if(input&&!input.checked)input.click();
    load();
  }
  select.onchange=()=>{
    if(select.value==='pack'){
      $('#pieza-dinosaurios input[value="3"]').click();
      index=0;load()
    }else choose(Number(select.value));
  };
  function open(p){
    product=p;
    const card=$('#pieza-'+p.id);
    index=Number(card.querySelector('input:checked')?.value||0);
    if(index>=models[p.id].length)index=0;
    color=({arbolito:4,soporte:1,dinosaurios:1,'mate-personalizado':1,'stand-qr':1,llaveros:1})[p.id]||0;
    $('#model-name').textContent=p.nombre;
    select.replaceChildren();
    $('.choose').hidden=models[p.id].length<2;
    p.variantes?.slice(0,models[p.id].length).forEach((v,i)=>{
      select.add(new Option(v.nombre+(p.id==='dinosaurios'?' · '+v.detalle:'')+' · $'+v.precio.toLocaleString('es-AR'),i));
    });
    if(p.id==='dinosaurios'){
      const pack=p.variantes[3];
      select.add(new Option(pack.nombre+' · $'+pack.precio.toLocaleString('es-AR'),'pack'));
    }
    select.value=card.querySelector('input:checked')?.value==='3'?'pack':String(index);
    dialog.showModal();
    dialog.scrollTop=0;
    load();
  }
  const launch=$('.launch');
  if(dialog.showModal){
    launch.hidden=false;launch.textContent='Explorar demo 3D';
    launch.onclick=()=>open(products.find(p=>p.id===launch.dataset.piece));
    for(const p of products.filter(p=>models[p.id])){
      const button=document.createElement('button');
      button.className='explore';
      button.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 2L22 7V17L12 22L2 17V7ZM2 7L12 12L22 7M12 12V22"/></svg>Ver demo 3D';
      button.setAttribute('aria-label','Ver demo 3D · '+p.nombre);
      button.onclick=()=>open(p);
      $('#pieza-'+p.id+' .card__cta').prepend(button);
    }
  }
  let scheduled=false;
  function scrollUpdate(){
    scheduled=false;
    const ratio=scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight);
    document.documentElement.style.setProperty('--read',ratio);
    $('.feature').style.setProperty('--turn',Math.min(1,scrollY/innerHeight));
  }
  addEventListener('scroll',()=>{if(!scheduled){scheduled=true;requestAnimationFrame(scrollUpdate)}},{passive:true});
  scrollUpdate();
})();

for (const btn of document.querySelectorAll('[data-brief]'))btn.onclick=()=>{
 const select=document.querySelector('#n-producto');
 select.value='Consulta por stand QR y '+btn.dataset.brief;
 select.focus({preventScroll:true});
 select.scrollIntoView({block:'center'});
};
