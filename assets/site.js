// Anima PlayDEX — site: o menu, o video (so carrega o YouTube no clique) e a estante dos Big Games (escolher um
// cartucho troca a arte da TV e o painel). Sem biblioteca nem chamada a outro dominio.
(function () {
  // o menu (gaveta a esquerda): um <dialog>, entao o foco preso, o ESC e a volta do foco ao botao sao do navegador
  var menuBtn = document.querySelector('.menu-btn');
  var gaveta = document.getElementById('menu');
  if (menuBtn && gaveta && gaveta.showModal) {
    menuBtn.addEventListener('click', function () { gaveta.showModal(); document.documentElement.classList.add('menu-aberto'); });
    gaveta.addEventListener('close', function () { document.documentElement.classList.remove('menu-aberto'); });
    gaveta.addEventListener('click', function (e) {
      // o fundo escuro (clique no proprio dialog, fora do conteudo), o X e qualquer link fecham
      if (e.target === gaveta || e.target.closest('a, .gaveta-fechar')) gaveta.close();
    });
  }

  // video: a fachada vira o player do youtube-nocookie so quando a pessoa aperta o play. Os ULTIMOS VIDEOS do canal
  // (os botoes .vid, gravados pelo scripts/site-videos.py) trocam o video do mesmo player.
  var shell = document.getElementById('videoShell');
  var play = document.getElementById('videoPlay');
  var link = document.querySelector('.video-caption a[href*="watch?v="]');
  var vids = Array.prototype.slice.call(document.querySelectorAll('button.vid'));
  function marcar(id) {
    vids.forEach(function (v) { v.setAttribute('aria-pressed', v.dataset.videoId === id ? 'true' : 'false'); });
    if (link) link.href = 'https://www.youtube.com/watch?v=' + id;
  }
  function tocar(id, titulo) {
    if (!shell || !id) return;
    var frame = document.createElement('iframe');
    frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&modestbranding=1&playsinline=1';
    frame.title = titulo || 'Video';
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allowFullscreen = true;
    shell.innerHTML = '';
    shell.appendChild(frame);
    marcar(id);
    frame.focus();
  }
  if (play) {
    marcar(play.dataset.videoId);
    play.addEventListener('click', function () { tocar(play.dataset.videoId, play.dataset.videoTitle); });
  }
  vids.forEach(function (v) {
    v.addEventListener('click', function () {
      tocar(v.dataset.videoId, v.dataset.videoTitle);
      var quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      shell.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'center' });
    });
  });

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
