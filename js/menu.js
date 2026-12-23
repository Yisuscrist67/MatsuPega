/* Menú lateral del celular (botón de tres líneas).
   En pantallas chicas, las pestañas y los botones de la cuenta se mudan del encabezado al menú;
   en el computador vuelven a su lugar. Son los mismos botones, no copias. */
(function menuCelular(){
  const el = id => document.getElementById(id);
  const menu = el('menu'), abrir = el('btnMenu'), hoja = el('menuHoja');
  const deslizador = menu.querySelector('.menu-deslizador');
  const chica = window.matchMedia('(max-width: 700px)');

  // [elemento, dónde va en el celular, dónde va en el computador]
  const mudanzas = [
    [el('whoDatos'), el('menuCuenta'), el('whoami')],
    [el('tabs'), el('menuPestanas'), el('lugarTabs')],
    [el('btnInstalar'), el('menuAcciones'), document.body],
    [el('whoAcciones'), el('menuAcciones'), el('whoami')]
  ];
  function acomodar(){
    if(!chica.matches) cerrarYa();
    mudanzas.forEach(([que, celular, pc])=> (chica.matches ? celular : pc).append(que));
  }

  async function abrirMenu(){
    menu.showModal();
    if(!CSS.supports('scroll-initial-target', 'nearest')){
      // Parte cerrado para que se vea entrar; hacen falta dos cuadros para que el navegador lo aplique
      deslizador.scrollTo({ left: deslizador.scrollWidth, behavior: 'instant' });
      await new Promise(r=> requestAnimationFrame(()=> requestAnimationFrame(r)));
    }
    deslizador.scrollTo({ left: 0, behavior: 'auto' });
  }
  // Lo desliza hacia afuera; el observador de abajo lo cierra cuando ya no se ve
  function cerrarMenu(){ if(menu.open) deslizador.scrollTo({ left: deslizador.scrollWidth, behavior: 'auto' }); }
  function cerrarYa(){ if(menu.open) menu.close(); abrir.setAttribute('aria-expanded', 'false'); }

  const minimo = 1 / window.innerWidth;
  new IntersectionObserver(entradas=>{
    const visible = entradas.at(-1).intersectionRatio;
    if(visible < minimo) cerrarYa();
    else if(visible === 1) abrir.setAttribute('aria-expanded', 'true');
  }, { root: menu, threshold: [minimo, 1] }).observe(hoja);

  if(!CSS.supports('animation-timeline: scroll()')){
    deslizador.addEventListener('scroll', ()=> menu.style.setProperty('--menu-fondo', 1 - deslizador.scrollLeft / hoja.offsetWidth));
  }

  abrir.addEventListener('click', abrirMenu);
  menu.addEventListener('click', e=>{
    // Tocar afuera, la X o cualquier opción cierra el menú
    if(!hoja.contains(e.target) || e.target.closest('button')) cerrarMenu();
  });
  menu.addEventListener('cancel', e=>{ if(e.cancelable){ e.preventDefault(); cerrarMenu(); } });

  // Con el menú cerrado no se ven los números de las pestañas: se suman en el botón
  function contarAvisos(){
    const n = [...el('tabs').querySelectorAll('.badge-count')].filter(b=> b.style.display !== 'none').reduce((s, b)=> s + (Number(b.textContent) || 0), 0);
    el('menuAvisos').textContent = n;
    el('menuAvisos').hidden = !n;
    abrir.setAttribute('aria-label', n ? `Abrir menú, ${n} por ver` : 'Abrir menú');
  }
  new MutationObserver(contarAvisos).observe(el('tabs'), { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['style'] });

  chica.addEventListener('change', acomodar);
  acomodar();
  window.cerrarMenuYa = cerrarYa; // al cerrarse la sesión
})();
