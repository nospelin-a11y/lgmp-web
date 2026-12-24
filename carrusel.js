/* Puntitos de los carruseles (ver carrusel.css). Va con eventos delegados en el
   documento para que funcione también en las páginas .dc, que pintan su HTML
   después de cargar. No guarda nada en el navegador. */
(function () {
  var suave = !matchMedia('(prefers-reduced-motion: reduce)').matches;

  function centro(el) { var r = el.getBoundingClientRect(); return r.left + r.width / 2; }

  function marcar(carril) {
    var puntos = carril.previousElementSibling;
    if (!puntos || !puntos.classList.contains('puntos')) return;
    var medio = centro(carril), cual = 0, menor = Infinity;
    Array.prototype.forEach.call(carril.children, function (hijo, i) {
      var d = Math.abs(centro(hijo) - medio);
      if (d < menor) { menor = d; cual = i; }
    });
    Array.prototype.forEach.call(puntos.children, function (b, i) {
      b.classList.toggle('activo', i === cual);
      if (i === cual) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
  }

  // `scroll` no burbujea: se escucha en la fase de captura.
  document.addEventListener('scroll', function (ev) {
    var c = ev.target;
    if (c.classList && c.classList.contains('carrusel')) marcar(c);
  }, true);

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('.puntos button');
    if (!b) return;
    var carril = b.parentNode.nextElementSibling;
    var hijo = carril.children[Array.prototype.indexOf.call(b.parentNode.children, b)];
    if (hijo) carril.scrollBy({ left: centro(hijo) - centro(carril), behavior: suave ? 'smooth' : 'auto' });
  });
})();
