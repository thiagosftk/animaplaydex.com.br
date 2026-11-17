// Anima PlayDEX — site: o menu do celular, o video (so carrega o YouTube no clique) e a estante dos Big Games (escolher um
// cartucho troca a arte da TV e o painel). Sem biblioteca nem chamada a outro dominio.
(function () {
  // menu do celular
  var menuBtn = document.querySelector('.menu-btn');
  var nav = document.getElementById('nav');
  if (menuBtn && nav) {
    menuBtn.addEventListener('click', function () {
      var aberto = nav.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); }
    });
  }

  // video: a fachada vira o player do youtube-nocookie so quando a pessoa aperta o play
  var play = document.getElementById('videoPlay');
  if (play) {
    play.addEventListener('click', function () {
      var shell = document.getElementById('videoShell');
      var frame = document.createElement('iframe');
      frame.src = 'https://www.youtube-nocookie.com/embed/' + play.dataset.videoId + '?autoplay=1&rel=0&modestbranding=1&playsinline=1';
      frame.title = play.dataset.videoTitle || 'Video';
      frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.allowFullscreen = true;
      shell.replaceChild(frame, play);
      frame.focus();
    });
  }

  // a estante dos Big Games
  var carts = Array.prototype.slice.call(document.querySelectorAll('.cart'));
  var tvImg = document.getElementById('tvImg');
  var tvLabel = document.getElementById('tvLabel');
  var detail = document.getElementById('gameDetail');
  function escolher(cart, focar) {
    carts.forEach(function (c) { c.setAttribute('aria-pressed', c === cart ? 'true' : 'false'); });
    var dados = document.getElementById(cart.dataset.game);
    if (dados && detail) detail.innerHTML = dados.innerHTML;
    if (tvImg && cart.dataset.tv) {
      tvImg.style.opacity = '0';
      var nova = new Image();
      nova.onload = function () { tvImg.src = nova.src; tvImg.alt = cart.dataset.alt || ''; tvImg.style.opacity = '1'; };
      nova.src = cart.dataset.tv;
    }
    if (tvLabel) tvLabel.textContent = cart.dataset.name || '';
    if (focar && detail) detail.focus({ preventScroll: true });
  }
  carts.forEach(function (c, i) {
    c.addEventListener('click', function () { escolher(c, false); });
    // as setas andam pela estante
    c.addEventListener('keydown', function (e) {
      var k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!k) return;
      e.preventDefault();
      var prox = carts[(i + k + carts.length) % carts.length];
      prox.focus(); escolher(prox, false);
    });
  });
  if (carts.length) escolher(carts[0], false);
})();
