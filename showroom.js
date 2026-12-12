(() => {
  const $ = s => document.querySelector(s);
  const productLink = $('#focus-item');
  const products = window.PF_PRODUCTOS;
  for (const id of ['cactibuddy', 'mate-carita', 'stand-qr']) {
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
      productLink.textContent = p.nombre + ' ↗';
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
  if (!dialog.showModal) return;
  const canvas = $('canvas');
  const fallback = $('.viewport img');
  const help = $('#instructions');
  let session;
  dialog.onclose = () => session?.abort();
  async function openViewer(product) {
    session?.abort();
    session = new AbortController();
    const {signal} = session;
    $('#model-name').textContent = product?.nombre || 'Demo 3D · Nudo';
    $('#model-note').textContent = product ? 'Vista del modelo' : 'Ejemplo geométrico. No es un producto del catálogo.';
    fallback.src = product?.fotos[0].src || 'nudo.svg';
    fallback.alt = product?.fotos[0].alt || 'Nudo geométrico de demostración';
    canvas.hidden = $('.controls').hidden = true;
    fallback.hidden = false;
    help.textContent = 'Cargando vista 3D…';
    dialog.showModal();
    try {
      const {mount} = await import('./visor.js');
      if (signal.aborted) return;
      await mount(canvas, $('.controls'), signal, product?.modelo);
      if (signal.aborted) return;
      fallback.hidden = true;
      canvas.hidden = $('.controls').hidden = false;
      help.textContent = 'Arrastrá o usá las flechas para girar. Pellizcá o usá + y − para el zoom. Inicio restablece la vista.';
      canvas.focus({preventScroll:true});
    } catch {
      if (!signal.aborted) help.textContent = 'Vista estática. No se pudo cargar el modelo.';
    }
  }
  $('.launch').onclick = () => openViewer();
  $('.launch').hidden = false;
  for (const p of products.filter(item => item.modelo)) {
    const btn = document.createElement('button');
    btn.className = 'launch';
    btn.textContent = 'Ver en 3D';
    btn.onclick = () => openViewer(p);
    document.getElementById('pieza-' + p.id)?.querySelector('.card__cta').before(btn);
  }
})();
