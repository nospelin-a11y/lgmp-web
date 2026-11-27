/* Páginas de episodio: el vídeo no se carga hasta que se pulsa (la página
   pesa menos y YouTube no entra hasta entonces). Los botones de minuto de
   los capítulos y la transcripción saltan a ese momento. */
(function () {
  var caja = document.getElementById('video');
  if (!caja) return;
  var id = caja.getAttribute('data-id'), iframe = null;

  function cargar(seg) {
    if (iframe) {
      iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'seekTo', args: [seg, true] }), '*');
      iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'playVideo', args: [] }), '*');
      return;
    }
    iframe = document.createElement('iframe');
    iframe.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&enablejsapi=1&start=' + (seg || 0);
    iframe.title = caja.getAttribute('aria-label') || 'Vídeo del episodio';
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    // Un iframe no puede ir dentro de un <button>: se cambia por un <div>.
    var marco = document.createElement('div');
    marco.className = 'video';
    marco.appendChild(iframe);
    caja.replaceWith(marco);
    caja = marco;
  }

  caja.addEventListener('click', function () { if (!iframe) cargar(0); });
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('.t');
    if (!b) return;
    cargar(parseInt(b.getAttribute('data-t'), 10) || 0);
    caja.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
})();
