/* FOLHA DE SPRITES do Criar .adex: uma imagem com varios personagens vira varios recortes. Tudo no navegador.
 * window.FolhaDeSprites.analisar(imagem) -> folha { automatico(), manual(colunas, linhas), recortar(peca), previa(...) }.
 *
 * Como separa, nesta ordem:
 *  1. LINHAS DE GRADE (linha cheia de uma cor so, de ponta a ponta, que nao e a cor do fundo): cada quadro e um personagem,
 *     com as pecas soltas dele juntas;
 *  2. ESPACOS: manchas ligadas; a peca pequena (uma estrela, um chapeu no ar) vai com o personagem mais perto;
 *  3. a pessoa diz as COLUNAS e LINHAS.
 * O fundo e o transparente ou, sem transparencia, a cor lisa que domina a folha. A imagem e lida em FAIXAS: um canvas do
 * tamanho de uma folha de 22 megapixels o Safari do iPhone recusa.
 */
(function () {
  "use strict";
  var FAIXA = 256, ALFA = 8, COR_DO_FUNDO = 28, LADO_MINIMO = 12;

  function tela(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function dif(px, i, c) { return Math.max(Math.abs(px[i] - c[0]), Math.abs(px[i + 1] - c[1]), Math.abs(px[i + 2] - c[2])); }

  function analisar(fonte) {
    var W = fonte.width, H = fonte.height;
    var faixa = tela(W, Math.min(FAIXA, H)), g = faixa.getContext("2d", { willReadFrequently: true });
    function ler(y, h) { g.clearRect(0, 0, W, h); g.drawImage(fonte, 0, y, W, h, 0, 0, W, h); return g.getImageData(0, 0, W, h).data; }
    function faixas(f) { for (var y = 0; y < H; y += FAIXA) { var h = Math.min(FAIXA, H - y); f(ler(y, h), y, h); } }

    // tres pontos de prova por linha e por coluna dizem a cor que ela teria se fosse uma linha de grade
    var provas = [0.13, 0.37, 0.71], colunaRef = provas.map(function (p) { return ler(Math.floor(H * p), 1).slice(0); });
    var zero = 0, cores = new Map();
    faixas(function (px) {
      for (var i = 0; i < px.length; i += 4) {
        if (px[i + 3] === 0) { zero++; continue; }
        if ((i >> 2) % 7 === 0) { var k = (px[i] >> 4) << 8 | (px[i + 1] >> 4) << 4 | (px[i + 2] >> 4); cores.set(k, (cores.get(k) || 0) + 1); }
      }
    });
    var transparente = zero / (W * H) >= 0.05, fundo = null;
    if (!transparente) {
      var melhor = 0, chave = 0, soma = 0;
      cores.forEach(function (n, k) { soma += n; if (n > melhor) { melhor = n; chave = k; } });
      if (melhor / soma >= 0.2) {           // a cor media do balde que domina
        var s = [0, 0, 0, 0];
        faixas(function (px) { for (var i = 0; i < px.length; i += 28) if (((px[i] >> 4) << 8 | (px[i + 1] >> 4) << 4 | (px[i + 2] >> 4)) === chave) { s[0] += px[i]; s[1] += px[i + 1]; s[2] += px[i + 2]; s[3]++; } });
        fundo = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
        // fundo liso chega a BORDA da folha (ou logo depois da moldura): sem isso, uma cor comum no cenario passava por fundo
        var naBorda = [0, 2, 5, 10].some(function (m) {
          if (m * 4 >= H) return false;
          var n = 0, t = 0;
          [m, H - 1 - m].forEach(function (y) { var l = ler(y, 1); for (var x = 0; x < W; x++) { t++; if (dif(l, x * 4, fundo) <= COR_DO_FUNDO) n++; } });
          return n / t >= 0.4;
        });
        if (!naBorda) fundo = null;
      }
    }

    var cheio = new Uint8Array(W * H), linhaH = new Uint8Array(H), contaV = provas.map(function () { return new Uint32Array(W); });
    faixas(function (px, y0, h) {
      for (var y = 0; y < h; y++) {
        var base = y * W * 4, refs = provas.map(function (p) { var i = base + Math.floor(W * p) * 4; return [px[i], px[i + 1], px[i + 2], px[i + 3]]; }), conta = [0, 0, 0];
        for (var x = 0; x < W; x++) {
          var i = base + x * 4, a = px[i + 3];
          if (transparente ? a > ALFA : !fundo || dif(px, i, fundo) > COR_DO_FUNDO) cheio[(y0 + y) * W + x] = 1;
          if (a <= 250) continue;
          for (var k = 0; k < 3; k++) {
            if (refs[k][3] > 250 && dif(px, i, refs[k]) < 12) conta[k]++;
            var r = colunaRef[k], j = x * 4;
            if (r[j + 3] > 250 && Math.max(Math.abs(px[i] - r[j]), Math.abs(px[i + 1] - r[j + 1]), Math.abs(px[i + 2] - r[j + 2])) < 12) contaV[k][x]++;
          }
        }
        for (k = 0; k < 3; k++) if (conta[k] / W > 0.97 && !(fundo && dif(refs[k], 0, fundo) <= COR_DO_FUNDO)) linhaH[y0 + y] = 1;
      }
    });
    var linhaV = new Uint8Array(W);
    for (var x = 0; x < W; x++) for (var k = 0; k < 3; k++) {
      var r = colunaRef[k];
      if (contaV[k][x] / H > 0.97 && !(fundo && Math.max(Math.abs(r[x * 4] - fundo[0]), Math.abs(r[x * 4 + 1] - fundo[1]), Math.abs(r[x * 4 + 2] - fundo[2])) <= COR_DO_FUNDO)) linhaV[x] = 1;
    }
    var temFundo = transparente || !!fundo;
    if (temFundo) for (var y = 0; y < H; y++) for (x = 0; x < W; x++) if (linhaH[y] || linhaV[x]) cheio[y * W + x] = 0;
    faixa.width = faixa.height = 0;

    function vaos(linha, n) {
      var r = [], ini = 0;
      for (var i = 0; i <= n; i++) if (i === n || linha[i]) { if (i - ini >= 24) r.push([ini, i]); ini = i + 1; }
      return r;
    }
    // aperta o quadro no desenho; sem fundo para tirar, o quadro inteiro
    function apertar(x0, y0, x1, y1) {
      if (!temFundo) return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      var a = x1, b = y1, c = -1, d = -1, n = 0;
      for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) if (cheio[y * W + x]) { n++; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
      if (n < (x1 - x0) * (y1 - y0) * 0.004 || Math.max(c - a, d - b) < LADO_MINIMO) return null;
      return { x: a, y: b, w: c - a + 1, h: d - b + 1 };
    }
    function quadros(vx, vy) {
      var r = [];
      vy.forEach(function (v) { vx.forEach(function (u) { var p = apertar(u[0], v[0], u[1], v[1]); if (p) r.push(p); }); });
      return r;
    }
    function manual(colunas, linhas) {
      function partes(n, total) { var r = []; for (var i = 0; i < n; i++) r.push([Math.round(total * i / n), Math.round(total * (i + 1) / n)]); return r; }
      return quadros(partes(colunas, W), partes(linhas, H));
    }

    var rotulos = null, D = Math.max(1, Math.ceil(Math.sqrt(W * H / 4e6)));
    function manchas() {
      var w = Math.ceil(W / D), h = Math.ceil(H / D), m = new Uint8Array(w * h), i, x, y;
      for (y = 0; y < H; y++) { var o = Math.floor(y / D) * w; for (x = 0; x < W; x++) if (cheio[y * W + x]) m[o + Math.floor(x / D)] = 1; }
      var lab = new Int32Array(w * h), pilha = new Int32Array(w * h), todas = [];
      for (i = 0; i < m.length; i++) {
        if (!m[i] || lab[i]) continue;
        var id = todas.length + 1, topo = 0, p = { id: id, n: 0, a: w, b: h, c: 0, d: 0 };
        pilha[topo++] = i; lab[i] = id;
        while (topo) {
          var q = pilha[--topo], qx = q % w, qy = (q - qx) / w; p.n++;
          if (qx < p.a) p.a = qx; if (qx > p.c) p.c = qx; if (qy < p.b) p.b = qy; if (qy > p.d) p.d = qy;
          for (var v = Math.max(0, qy - 1); v <= Math.min(h - 1, qy + 1); v++) for (var u = Math.max(0, qx - 1); u <= Math.min(w - 1, qx + 1); u++) {
            var t = v * w + u; if (m[t] && !lab[t]) { lab[t] = id; pilha[topo++] = t; }
          }
        }
        todas.push(p);
      }
      if (!todas.length) return [];
      var ordem = todas.slice().sort(function (p, q) { return q.n - p.n; }), total = 0, acc = 0, ref = ordem[0].n;
      ordem.forEach(function (p) { total += p.n; });
      for (i = 0; i < ordem.length; i++) { acc += ordem[i].n; if (acc >= total / 2) { ref = ordem[i].n; break; } }
      var grandes = ordem.filter(function (p) { return p.n >= ref * 0.08 && Math.max(p.c - p.a, p.d - p.b) * D >= LADO_MINIMO; });
      grandes.forEach(function (p) { p.ids = {}; p.ids[p.id] = 1; p.caixa = [p.a, p.b, p.c, p.d]; });
      ordem.forEach(function (p) {
        if (p.ids) return;
        var perto = null, menor = Infinity;
        grandes.forEach(function (q) {
          var dx = Math.max(0, q.a - p.c, p.a - q.c), dy = Math.max(0, q.b - p.d, p.b - q.d), dist = Math.hypot(dx, dy);
          if (dist < menor) { menor = dist; perto = q; }
        });
        if (!perto || menor > 0.2 * Math.max(perto.c - perto.a, perto.d - perto.b)) return;   // solta e longe: legenda, assinatura
        perto.ids[p.id] = 1;
        perto.caixa = [Math.min(perto.caixa[0], p.a), Math.min(perto.caixa[1], p.b), Math.max(perto.caixa[2], p.c), Math.max(perto.caixa[3], p.d)];
      });
      rotulos = { lab: lab, w: w };
      // ordem de leitura: por fileira, da esquerda para a direita
      var fileiras = [];
      grandes.sort(function (p, q) { return (p.caixa[1] + p.caixa[3]) - (q.caixa[1] + q.caixa[3]); }).forEach(function (p) {
        var c = (p.caixa[1] + p.caixa[3]) / 2, f = fileiras[fileiras.length - 1];
        if (!f || c > f.fim) fileiras.push(f = { fim: p.caixa[3], l: [] });
        f.l.push(p);
      });
      return fileiras.reduce(function (r, f) { return r.concat(f.l.sort(function (p, q) { return p.caixa[0] - q.caixa[0]; })); }, []).map(function (p) {
        var x = p.caixa[0] * D, y = p.caixa[1] * D;
        return { x: x, y: y, w: Math.min(W, (p.caixa[2] + 1) * D) - x, h: Math.min(H, (p.caixa[3] + 1) * D) - y, ids: p.ids };
      });
    }

    function automatico() {
      var vx = vaos(linhaV, W), vy = vaos(linhaH, H);
      if (vx.length * vy.length > 1) { var q = quadros(vx, vy); if (q.length > 1) return { pecas: q, colunas: vx.length, linhas: vy.length }; }
      return { pecas: temFundo ? manchas() : [], colunas: 0, linhas: 0 };
    }

    // o recorte de uma peca: canvas com respiro em volta, transparente fora do personagem
    function recortar(p, ladoMaximo) {
      var maior = Math.max(p.w, p.h), e = maior * 1.08 > ladoMaximo ? ladoMaximo / (maior * 1.08) : 1;
      if (maior < 192) e = Math.max(1, Math.floor(384 / maior));       // sprite pequeno: amplia em pixel inteiro
      var w = Math.max(1, Math.round(p.w * e)), h = Math.max(1, Math.round(p.h * e)), b = temFundo ? Math.max(2, Math.round(Math.max(w, h) * 0.04)) : 0;
      var c = tela(w + 2 * b, h + 2 * b), g = c.getContext("2d", { willReadFrequently: true });
      g.imageSmoothingEnabled = e <= 1; g.imageSmoothingQuality = "high";
      g.drawImage(fonte, p.x, p.y, p.w, p.h, b, b, w, h);
      if (!temFundo) return { canvas: c, recortada: false };
      if (!p.ids && !fundo) return { canvas: c, recortada: true };
      var im = g.getImageData(0, 0, c.width, c.height), px = im.data, CW = c.width, CH = c.height, x, y, i;
      if (p.ids) for (y = 0; y < h; y++) for (x = 0; x < w; x++) {     // o pedaco do vizinho que entrou na caixa sai
        var l = rotulos.lab[Math.min(Math.floor((p.y + (y + .5) / e) / D), Math.ceil(H / D) - 1) * rotulos.w + Math.min(Math.floor((p.x + (x + .5) / e) / D), rotulos.w - 1)];
        if (!p.ids[l] && (transparente || l)) px[((y + b) * CW + x + b) * 4 + 3] = 0;
      }
      if (fundo) {                          // a cor do fundo sai de FORA para dentro: o branco de dentro do personagem fica
        // e so por onde ele e LISO e largo (a vizinhanca 3x3 inteira): pelo branco felpudo de um focinho ele entrava e o apagava
        var N = CW * CH, liso = new Uint8Array(N), visto = new Uint8Array(N), fila = new Int32Array(N), ini = 0, fim = 0;
        for (i = 0; i < N; i++) liso[i] = px[i * 4 + 3] === 0 || dif(px, i * 4, fundo) <= 14 ? 1 : 0;
        var largo = function (i) {
          var x = i % CW, y = (i - x) / CW;
          for (var v = Math.max(0, y - 1); v <= Math.min(CH - 1, y + 1); v++) for (var u = Math.max(0, x - 1); u <= Math.min(CW - 1, x + 1); u++) if (!liso[v * CW + u]) return false;
          return true;
        };
        var vizinhos = function (i, f) { var x = i % CW; if (x) f(i - 1); if (x < CW - 1) f(i + 1); if (i >= CW) f(i - CW); if (i < N - CW) f(i + CW); };
        for (i = 0; i < N; i++) if (px[i * 4 + 3] === 0) { visto[i] = 1; fila[fim++] = i; }
        while (ini < fim) vizinhos(fila[ini++], function (t) { if (!visto[t] && largo(t)) { visto[t] = 1; fila[fim++] = t; } });
        for (i = 0; i < fim; i++) px[fila[i] * 4 + 3] = 0;
        for (var anel = 0, de = 0, ate = fim; anel < 3; anel++, de = ate, ate = fim) {     // a borda macia, sem o contorno da cor do fundo
          for (i = de; i < ate; i++) vizinhos(fila[i], function (t) {
            if (visto[t]) return; visto[t] = 1;
            var j = t * 4, d = dif(px, j, fundo); if (d >= 60) return;
            var a = Math.max(0, (d - 16) / 44);
            if (a > 0) for (var k = 0; k < 3; k++) px[j + k] = Math.max(0, Math.min(255, (px[j + k] - fundo[k] * (1 - a)) / a));
            px[j + 3] = Math.round(px[j + 3] * a); fila[fim++] = t;
          });
        }
      }
      g.putImageData(im, 0, 0);
      return { canvas: c, recortada: true };
    }

    function previa(canvas, pecas) {
      var e = Math.min(1, 1100 / W, 4000 / H), g;
      canvas.width = Math.round(W * e); canvas.height = Math.round(H * e); g = canvas.getContext("2d");
      g.imageSmoothingQuality = "high"; g.drawImage(fonte, 0, 0, canvas.width, canvas.height);
      var t = Math.max(12, Math.round(canvas.width / 60)); g.font = "900 " + t + "px Nunito, sans-serif"; g.textBaseline = "top";
      pecas.forEach(function (p, i) {
        var x = p.x * e, y = p.y * e; g.lineWidth = 2;
        g.strokeStyle = "#05021a"; g.strokeRect(x - 1, y - 1, p.w * e + 2, p.h * e + 2);
        g.strokeStyle = "#ffd03a"; g.strokeRect(x + 1, y + 1, p.w * e - 2, p.h * e - 2);
        var w = g.measureText(i + 1).width + 8; g.fillStyle = "#ffd03a"; g.fillRect(x, y, w, t + 4); g.fillStyle = "#1a0d00"; g.fillText(i + 1, x + 4, y + 2);
      });
    }
    return { automatico: automatico, manual: manual, recortar: recortar, previa: previa, temFundo: temFundo, fechar: function () { if (fonte.close) fonte.close(); } };
  }
  window.FolhaDeSprites = { analisar: analisar };
})();
