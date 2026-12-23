/* Criar .adex no navegador — as fotos NUNCA saem do aparelho (nada e enviado a servidor nenhum).
 *
 * O pacote segue o que os tres leitores do app exigem (skill agent-adex-builder):
 *  - zip SEM compressao (STORED) e sem data descriptor: o iOS percorre os cabecalhos na mao e recusa o resto;
 *  - datas em ISO 8601 estrito com "Z" e SEM milissegundos: data torta derruba o arquivo inteiro no iOS;
 *  - classRarity do enum (COMUM): pela Minha Dex o app forca COMUM e atributos 1 de qualquer jeito;
 *  - isPhoto = true: o Anima ganha o AJUSTE DE RECORTE no app (o import mantem o isPhoto do pacote);
 *  - PNG ja recortado (>= 5% de pixels com alfa 0, a mesma regra do gerar-adex.py) vai tambem como
 *    playground.png (o recorte), com o image.jpg do MESMO tamanho; foto comum vai sem recorte e o app
 *    oferece recortar ao importar. Sem recorte a chave playgroundImageFilename NAO vai (nunca null: no
 *    Android o optString de um null devolve o texto "null").
 */
(function () {
  "use strict";

  var EN = (document.documentElement.lang || "").toLowerCase().indexOf("en") === 0;
  var TXT = EN ? {
    recortado: "Transparent PNG: goes in already cut out",
    foto: "Photo: the app offers the cutout when importing",
    apelido: "Nickname",
    remover: "Remove",
    vazio: "No photos yet. Choose one or more images above.",
    lendo: "Reading images…",
    gerando: "Building the package…",
    pronto: "Done! The file {0} was downloaded with {1} Anima(s).",
    erroImg: "Could not open {0}. Use JPG, PNG or WEBP (HEIC photos: export as JPG first).",
    limite: "Up to {0} images per package.",
    semNome: "Give every Anima a nickname.",
    semId: "Fill in the identity.",
    baixar: "Download .adex",
    anima: "Anima"
  } : {
    recortado: "PNG transparente: já entra recortado",
    foto: "Foto: o app oferece o recorte ao importar",
    apelido: "Apelido",
    remover: "Remover",
    vazio: "Nenhuma foto ainda. Escolha uma ou mais imagens acima.",
    lendo: "Lendo as imagens…",
    gerando: "Montando o pacote…",
    pronto: "Pronto! O arquivo {0} foi baixado com {1} Anima(s).",
    erroImg: "Não deu para abrir {0}. Use JPG, PNG ou WEBP (foto HEIC: exporte como JPG antes).",
    limite: "Até {0} imagens por pacote.",
    semNome: "Dê um apelido para cada Anima.",
    semId: "Preencha a identidade.",
    baixar: "Baixar .adex",
    anima: "Anima"
  };
  function fmt(s) { var a = arguments; return s.replace(/\{(\d)\}/g, function (_, i) { return a[+i + 1]; }); }

  var LADO_DA_FOTO = 1024;       // SpriteFactory.LadoMaximoDaFoto: a foto o app nao usa maior que isso
  var LADO_DO_RECORTE = 768;     // ImagemDoAnima.LadoDoRecorte: o recorte o app grava com no maximo isso
  var PISO_FUNDO_ALPHA = 0.05;   // gerar-adex.py: >= 5% de pixels com alfa 0 = ja recortado
  var MAXIMO = 60;
  var IDENTIDADE_PADRAO = "Playdex-upload";

  var $ = function (id) { return document.getElementById(id); };
  var entrada = $("adex-fotos"), lista = $("adex-lista"), aviso = $("adex-aviso");
  var campoId = $("adex-identidade"), campoInfo = $("adex-info"), botao = $("adex-gerar");
  if (!entrada || !lista) return;
  var itens = [];

  function avisar(msg, erro) { aviso.textContent = msg || ""; aviso.className = "adex-aviso" + (erro ? " erro" : ""); }

  /* ---------- imagem ---------- */
  function decodificar(arquivo) {
    if (window.createImageBitmap) {
      return createImageBitmap(arquivo, { imageOrientation: "from-image" }).catch(function () { return viaImg(arquivo); });
    }
    return viaImg(arquivo);
  }
  function viaImg(arquivo) {
    return new Promise(function (ok, falha) {
      var url = URL.createObjectURL(arquivo), img = new Image();
      img.onload = function () { ok(img); };            // o <img> ja aplica a orientacao do EXIF
      img.onerror = function () { URL.revokeObjectURL(url); falha(new Error("decode")); };
      img.src = url;
    });
  }
  function reduzir(fonte, w0, h0, lado) {
    var k = Math.min(1, lado / Math.max(w0, h0));
    var c = tela(Math.max(1, Math.round(w0 * k)), Math.max(1, Math.round(h0 * k))), g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(fonte, 0, 0, c.width, c.height);
    return c;
  }
  function tela(w, h) { var c = document.createElement("canvas"); c.width = w; c.height = h; return c; }

  function preparar(arquivo) {
    return decodificar(arquivo).then(function (fonte) {
      var w0 = fonte.width, h0 = fonte.height;
      var recortada = false;
      if (/png|webp/i.test(arquivo.type) || /\.(png|webp)$/i.test(arquivo.name)) {
        var m = reduzir(fonte, w0, h0, 256), px = m.getContext("2d").getImageData(0, 0, m.width, m.height).data, zero = 0;
        for (var i = 3; i < px.length; i += 4) if (px[i] === 0) zero++;
        recortada = zero / (m.width * m.height) >= PISO_FUNDO_ALPHA;
      }
      // recortada: recorte + retrato no MESMO tamanho, no lado do recorte; foto comum: no lado da foto
      var c = reduzir(fonte, w0, h0, recortada ? LADO_DO_RECORTE : LADO_DA_FOTO);
      if (fonte.close) fonte.close();
      return { canvas: c, recortada: recortada };
    });
  }

  function blob(canvas, tipo, q) {
    return new Promise(function (ok) { canvas.toBlob(function (b) { ok(b); }, tipo, q); })
      .then(function (b) { return b.arrayBuffer(); }).then(function (a) { return new Uint8Array(a); });
  }
  function retratoComFundo(canvas) {        // image.jpg = o retrato COM fundo (RGB), do mesmo tamanho do recorte
    var c = tela(canvas.width, canvas.height), g = c.getContext("2d");
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(canvas, 0, 0);
    return c;
  }

  function apelidoDoArquivo(nome) {
    var s = nome.replace(/\.[^.]+$/, "").replace(/^(front|foto|img|image|photo)[-_ ]+/i, "")
      .replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
    if (!s || /^\d+$/.test(s) || /^(img|dsc|pxl|photo|image)\s?\d/i.test(s)) return "";
    return s.replace(/\b\p{L}/gu, function (c) { return c.toUpperCase(); }).slice(0, 30);
  }

  /* ---------- lista ---------- */
  function desenhar() {
    lista.innerHTML = "";
    if (!itens.length) { var p = document.createElement("p"); p.className = "adex-vazio"; p.textContent = TXT.vazio; lista.appendChild(p); }
    itens.forEach(function (it, i) {
      var li = document.createElement("li"); li.className = "card adex-item";
      var mini = document.createElement("div"); mini.className = "adex-mini" + (it.recortada ? " xadrez" : "");
      var img = document.createElement("img"); img.alt = ""; img.src = it.previa; mini.appendChild(img);
      var campos = document.createElement("div"); campos.className = "adex-campos";
      var rot = document.createElement("label"); rot.textContent = TXT.apelido;
      var inp = document.createElement("input"); inp.type = "text"; inp.maxLength = 30; inp.value = it.apelido;
      inp.placeholder = TXT.anima + " " + (i + 1);
      inp.addEventListener("input", function () { it.apelido = inp.value; });
      rot.appendChild(inp);
      var selo = document.createElement("span"); selo.className = "chip adex-selo" + (it.recortada ? " ok" : "");
      selo.textContent = it.recortada ? TXT.recortado : TXT.foto;
      campos.appendChild(rot); campos.appendChild(selo);
      var tirar = document.createElement("button"); tirar.type = "button"; tirar.className = "btn ghost adex-tirar";
      tirar.textContent = TXT.remover;
      tirar.addEventListener("click", function () { URL.revokeObjectURL(it.previa); itens.splice(i, 1); desenhar(); });
      li.appendChild(mini); li.appendChild(campos); li.appendChild(tirar);
      lista.appendChild(li);
    });
    botao.disabled = !itens.length;
  }

  function adicionar(arquivos) {
    arquivos = Array.prototype.slice.call(arquivos || []);
    if (!arquivos.length) return;
    var vagas = MAXIMO - itens.length;
    if (arquivos.length > vagas) { avisar(fmt(TXT.limite, MAXIMO), true); arquivos = arquivos.slice(0, Math.max(0, vagas)); }
    else avisar(TXT.lendo);
    var falhas = [];
    var fila = arquivos.reduce(function (p, arq) {
      return p.then(function () {
        return preparar(arq).then(function (r) {
          return blob(r.canvas, "image/png").then(function (png) {
            itens.push({ canvas: r.canvas, recortada: r.recortada, apelido: apelidoDoArquivo(arq.name),
              previa: URL.createObjectURL(new Blob([png], { type: "image/png" })) });
          });
        }).catch(function () { falhas.push(arq.name); });
      });
    }, Promise.resolve());
    fila.then(function () {
      desenhar();
      if (falhas.length) avisar(fmt(TXT.erroImg, falhas.join(", ")), true);
      else if (aviso.textContent === TXT.lendo) avisar("");
    });
  }

  /* ---------- zip STORED ---------- */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(entradas) {
    var enc = new TextEncoder(), partes = [], central = [], off = 0;
    var agora = new Date(), hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1);
    var dia = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate();
    entradas.forEach(function (e) {
      var nome = enc.encode(e.nome), dados = e.dados, crc = crc32(dados);
      var l = new DataView(new ArrayBuffer(30));
      l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint16(6, 0, true); l.setUint16(8, 0, true);
      l.setUint16(10, hora, true); l.setUint16(12, dia, true); l.setUint32(14, crc, true);
      l.setUint32(18, dados.length, true); l.setUint32(22, dados.length, true); l.setUint16(26, nome.length, true); l.setUint16(28, 0, true);
      partes.push(new Uint8Array(l.buffer), nome, dados);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0, true); c.setUint16(10, 0, true);
      c.setUint16(12, hora, true); c.setUint16(14, dia, true); c.setUint32(16, crc, true);
      c.setUint32(20, dados.length, true); c.setUint32(24, dados.length, true); c.setUint16(28, nome.length, true);
      c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nome);
      off += 30 + nome.length + dados.length;
    });
    var tam = central.reduce(function (s, b) { return s + b.length; }, 0);
    var fim = new DataView(new ArrayBuffer(22));
    fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, entradas.length, true); fim.setUint16(10, entradas.length, true);
    fim.setUint32(12, tam, true); fim.setUint32(16, off, true);
    return new Blob(partes.concat(central, [new Uint8Array(fim.buffer)]), { type: "application/octet-stream" });
  }

  /* ---------- pacote ---------- */
  function iso(d) { return d.toISOString().replace(/\.\d{3}Z$/, "Z"); }
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join("");
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
  }
  function nomeDoArquivo(id) {
    var s = id.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase();
    return (s || "playdex-upload") + ".adex";
  }

  function gerar() {
    var identidade = campoId.value.trim(), info = campoInfo.value.trim();
    if (!itens.length) return;
    if (!identidade) { avisar(TXT.semId, true); campoId.focus(); return; }
    if (itens.some(function (it) { return !it.apelido.trim(); })) { avisar(TXT.semNome, true); return; }
    botao.disabled = true; avisar(TXT.gerando);
    var agora = iso(new Date()), entradas = [], pets = [];
    var fila = itens.reduce(function (p, it, i) {
      return p.then(function () {
        var pasta = "animas/anima-" + String(i + 1).padStart(3, "0");
        return blob(it.recortada ? retratoComFundo(it.canvas) : it.canvas, "image/jpeg", 0.9).then(function (jpg) {
          entradas.push({ nome: pasta + "/image.jpg", dados: jpg });
          var pet = {
            seedID: uuid(), folder: pasta, name: identidade, nickname: it.apelido.trim(), scientificName: "",
            classRarity: "COMUM", strength: 1, agility: 1, cuteness: 1, dangerLevel: 1, fact: info,
            isFavorite: true, isPhoto: true, discoveredDate: agora, imageFilename: "image.jpg", spriteFilenames: []
          };
          if (!it.recortada) { pets.push(pet); return; }
          return blob(it.canvas, "image/png").then(function (png) {
            entradas.push({ nome: pasta + "/playground.png", dados: png });
            pet.playgroundImageFilename = "playground.png";
            pets.push(pet);
          });
        });
      });
    }, Promise.resolve());
    fila.then(function () {
      var manifest = { exportedAt: agora, formatVersion: 1, pets: pets };
      entradas.unshift({ nome: "manifest.json", dados: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) });
      var nome = nomeDoArquivo(identidade), url = URL.createObjectURL(zip(entradas));
      var a = document.createElement("a"); a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      avisar(fmt(TXT.pronto, nome, pets.length));
    }).catch(function () { avisar("Erro", true); }).then(function () { botao.disabled = !itens.length; });
  }


  if (!campoId.value) campoId.value = IDENTIDADE_PADRAO;
  entrada.addEventListener("change", function () { adicionar(entrada.files); entrada.value = ""; });
  var zona = $("adex-zona");
  if (zona) {
    ["dragenter", "dragover"].forEach(function (t) { zona.addEventListener(t, function (e) { e.preventDefault(); zona.classList.add("sobre"); }); });
    ["dragleave", "drop"].forEach(function (t) { zona.addEventListener(t, function (e) { e.preventDefault(); zona.classList.remove("sobre"); }); });
    zona.addEventListener("drop", function (e) { adicionar(e.dataTransfer.files); });
  }
  botao.addEventListener("click", gerar);
  desenhar();
})();
