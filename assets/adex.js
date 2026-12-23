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
    recortado: "Already cut out",
    foto: "Cutout done in the app",
    inverter: "Flip the position",
    conta: "{0} of {1} images",
    folhaLendo: "Looking for the characters…",
    folhaAchou: "{0} characters found. Check the boxes and add them.",
    folhaUm: "Only {0} character found. If there are more, set the columns and rows.",
    folhaNada: "Could not split it automatically. Tell us how many columns and rows the sheet has.",
    folhaCabem: "{0} characters found, but only the first {1} fit within the limit of {2}.",
    folhaAdicionar: "Add {0}",
    folhaCortando: "Cutting out the characters… {0} of {1}",
    apelido: "Nickname",
    remover: "Remove",
    vazio: "No photos yet. Choose one or more images above.",
    lendo: "Reading images… {0} of {1}",
    gerando: "Building the package… {0} of {1}",
    erro: "Something went wrong while building the package. Try again with fewer images.",
    pronto: "Done! The file {0} was downloaded with {1} Anima(s).",
    erroImg: "Could not open {0}. Use JPG, PNG or WEBP (HEIC photos: export as JPG first).",
    limite: "The limit is {0} images at a time; the extra ones were left out.",
    semNome: "Give every Anima a nickname.",
    semId: "Fill in the identity.",
    anima: "Anima"
  } : {
    recortado: "Já recortado",
    foto: "Recorte feito no app",
    inverter: "Inverter a posição",
    conta: "{0} de {1} imagens",
    folhaLendo: "Procurando os personagens…",
    folhaAchou: "{0} personagens encontrados. Confira as marcações e adicione.",
    folhaUm: "Só {0} personagem encontrado. Se houver mais, informe as colunas e linhas.",
    folhaNada: "Não deu para separar sozinho. Informe quantas colunas e linhas a folha tem.",
    folhaCabem: "{0} personagens encontrados, mas só cabem os {1} primeiros no limite de {2}.",
    folhaAdicionar: "Adicionar {0}",
    folhaCortando: "Recortando os personagens… {0} de {1}",
    apelido: "Apelido",
    remover: "Remover",
    vazio: "Nenhuma foto ainda. Escolha uma ou mais imagens acima.",
    lendo: "Lendo as imagens… {0} de {1}",
    gerando: "Montando o pacote… {0} de {1}",
    erro: "Algo deu errado ao montar o pacote. Tente de novo com menos imagens.",
    pronto: "Pronto! O arquivo {0} foi baixado com {1} Anima(s).",
    erroImg: "Não deu para abrir {0}. Use JPG, PNG ou WEBP (foto HEIC: exporte como JPG antes).",
    limite: "O limite é de {0} imagens por vez; as que passaram ficaram de fora.",
    semNome: "Dê um apelido para cada Anima.",
    semId: "Preencha a identidade.",
    anima: "Anima"
  };
  function fmt(s) { var a = arguments; return s.replace(/\{(\d)\}/g, function (_, i) { return a[+i + 1]; }); }

  var LADO_DA_FOTO = 1024;       // SpriteFactory.LadoMaximoDaFoto: a foto o app nao usa maior que isso
  var LADO_DO_RECORTE = 768;     // ImagemDoAnima.LadoDoRecorte: o recorte o app grava com no maximo isso
  var PISO_FUNDO_ALPHA = 0.05;   // gerar-adex.py: >= 5% de pixels com alfa 0 = ja recortado
  var MAXIMO = 151;
  var LADO_DA_PREVIA = 360;
  var IDENTIDADE_PADRAO = "Playdex-upload";

  var $ = function (id) { return document.getElementById(id); };
  var entrada = $("adex-fotos"), lista = $("adex-lista"), aviso = $("adex-aviso");
  var campoId = $("adex-identidade"), campoInfo = $("adex-info"), botao = $("adex-gerar"), conta = $("adex-conta");
  if (!entrada || !lista) return;
  var itens = [], trabalho = Promise.resolve(), ocupado = 0;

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
        soltar(m);
      }
      // recortada: recorte + retrato no MESMO tamanho, no lado do recorte; foto comum: no lado da foto
      var c = reduzir(fonte, w0, h0, recortada ? LADO_DO_RECORTE : LADO_DA_FOTO);
      if (fonte.close) fonte.close();
      return { canvas: c, recortada: recortada };
    });
  }

  function soltar(c) { c.width = c.height = 0; }     // o Safari do iPhone so devolve a memoria do canvas assim
  function blob(canvas, tipo, q) {
    return new Promise(function (ok, falha) { canvas.toBlob(function (b) { if (b) ok(b); else falha(new Error("toBlob")); }, tipo, q); });
  }
  function bytes(b) { return new Response(b).arrayBuffer().then(function (a) { return new Uint8Array(a); }); }
  function retratoComFundo(canvas) {        // image.jpg = o retrato COM fundo (RGB), do mesmo tamanho do recorte
    var c = tela(canvas.width, canvas.height), g = c.getContext("2d");
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(canvas, 0, 0);
    return c;
  }
  // os arquivos da imagem no pacote: { jpg, png } (png so na recortada)
  function comprimir(canvas, recortada) {
    if (!recortada) return blob(canvas, "image/jpeg", 0.9).then(function (jpg) { return { jpg: jpg, png: null }; });
    var fundo = retratoComFundo(canvas);
    return Promise.all([blob(fundo, "image/jpeg", 0.9), blob(canvas, "image/png")]).then(function (r) {
      soltar(fundo); return { jpg: r[0], png: r[1] };
    });
  }
  function invertidos(arqs) {               // o Anima anda e joga virado para a DIREITA: retrato e recorte viram JUNTOS
    return decodificar(arqs.png || arqs.jpg).then(function (fonte) {
      var c = tela(fonte.width, fonte.height), g = c.getContext("2d");
      g.translate(c.width, 0); g.scale(-1, 1);
      g.drawImage(fonte, 0, 0);
      if (fonte.close) fonte.close();
      return comprimir(c, !!arqs.png).then(function (r) { soltar(c); return r; });
    });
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
    if (!itens.length) { var p = document.createElement("li"); p.className = "adex-vazio"; p.textContent = TXT.vazio; lista.appendChild(p); }
    itens.forEach(function (it, i) {
      var nome = function () { return it.apelido.trim() || TXT.anima + " " + (i + 1); };
      var li = document.createElement("li"); li.className = "adex-item";
      var mini = document.createElement("div"); mini.className = "adex-mini" + (it.recortada ? " xadrez" : "");
      var img = document.createElement("img"); img.alt = ""; img.src = it.previa; img.className = it.inverter ? "invertida" : ""; mini.appendChild(img);
      var selo = document.createElement("span"); selo.className = "adex-selo" + (it.recortada ? " ok" : "");
      selo.textContent = it.recortada ? TXT.recortado : TXT.foto;
      var rot = document.createElement("label"); rot.className = "adex-apelido"; rot.appendChild(document.createTextNode(TXT.apelido));
      var inp = document.createElement("input"); inp.type = "text"; inp.maxLength = 30; inp.value = it.apelido; inp.autocomplete = "off";
      inp.placeholder = TXT.anima + " " + (i + 1);
      inp.addEventListener("input", function () { it.apelido = inp.value; inp.classList.remove("falta"); });
      rot.appendChild(inp);
      var vira = document.createElement("label"); vira.className = "adex-inverter";
      var caixa = document.createElement("input"); caixa.type = "checkbox"; caixa.checked = !!it.inverter;
      caixa.addEventListener("change", function () { it.inverter = caixa.checked; img.className = it.inverter ? "invertida" : ""; });
      vira.appendChild(caixa); vira.appendChild(document.createTextNode(TXT.inverter));
      var tirar = document.createElement("button"); tirar.type = "button"; tirar.className = "adex-tirar"; tirar.textContent = "✕";
      tirar.title = TXT.remover; tirar.setAttribute("aria-label", TXT.remover + ": " + nome());
      tirar.addEventListener("click", function () { URL.revokeObjectURL(it.previa); itens.splice(itens.indexOf(it), 1); desenhar(); });
      var linha = document.createElement("div"); linha.className = "adex-linha"; linha.appendChild(selo); linha.appendChild(tirar);
      li.appendChild(mini); li.appendChild(linha); li.appendChild(rot); li.appendChild(vira);
      lista.appendChild(li);
    });
    atualizarBarra();
  }
  function atualizarBarra() {
    conta.textContent = fmt(TXT.conta, itens.length, MAXIMO);
    botao.disabled = !itens.length || ocupado > 0;
  }
  function guardar(canvas, recortada, apelido) {
    var mini = reduzir(canvas, canvas.width, canvas.height, LADO_DA_PREVIA);
    return Promise.all([comprimir(canvas, recortada), blob(mini, "image/png")]).then(function (x) {
      soltar(canvas); soltar(mini);
      itens.push({ arqs: x[0], recortada: recortada, apelido: apelido, inverter: false, previa: URL.createObjectURL(x[1]) });
    });
  }
  function adicionar(arquivos) {
    arquivos = Array.prototype.slice.call(arquivos || []);
    if (!arquivos.length) return;
    ocupado++; atualizarBarra();
    // uma leva de cada vez: a segunda escolha espera a primeira, e as vagas contam o que ja entrou
    trabalho = trabalho.then(function () {
      var vagas = MAXIMO - itens.length, passou = arquivos.length > vagas, falhas = [];
      arquivos = arquivos.slice(0, Math.max(0, vagas));
      return arquivos.reduce(function (p, arq, i) {
        return p.then(function () {
          avisar(fmt(TXT.lendo, i + 1, arquivos.length));
          return preparar(arq).then(function (r) {
            return guardar(r.canvas, r.recortada, apelidoDoArquivo(arq.name));
          }).catch(function () { falhas.push(arq.name); });
        });
      }, Promise.resolve()).then(function () {
        desenhar();
        var msg = [];
        if (falhas.length) msg.push(fmt(TXT.erroImg, falhas.join(", ")));
        if (passou) msg.push(fmt(TXT.limite, MAXIMO));
        avisar(msg.join(" "), true);
      });
    }).then(function () { ocupado--; atualizarBarra(); });
  }

  /* ---------- folha de sprites (a separacao mora no sprites.js) ---------- */
  var janela = $("adex-folha"), folha = null, pecas = [], colunas = $("folha-colunas"), linhas = $("folha-linhas"), folhaMsg = $("folha-aviso"), folhaOk = $("folha-adicionar");
  function modoManual() { return $("folha-manual").checked; }
  function separar() {
    if (!folha) return;
    var manual = modoManual(); $("folha-grade").hidden = !manual;
    if (manual) pecas = folha.manual(Math.min(60, Math.max(1, +colunas.value || 1)), Math.min(60, Math.max(1, +linhas.value || 1)));
    else {
      var r = folha.automatico(); pecas = r.pecas;
      if (r.colunas) { colunas.value = r.colunas; linhas.value = r.linhas; }
    }
    folha.previa($("folha-previa"), pecas);
    var vagas = MAXIMO - itens.length, n = Math.min(pecas.length, Math.max(0, vagas));
    folhaMsg.textContent = !pecas.length ? TXT.folhaNada : pecas.length > vagas ? fmt(TXT.folhaCabem, pecas.length, n, MAXIMO) :
      fmt(pecas.length === 1 ? TXT.folhaUm : TXT.folhaAchou, pecas.length);
    folhaOk.textContent = fmt(TXT.folhaAdicionar, n); folhaOk.disabled = !n;
  }
  function abrirFolha(arq) {
    if (!arq) return;
    ocupado++; atualizarBarra(); avisar(TXT.folhaLendo);
    // espera o aviso aparecer: a leitura da folha segura a pagina por um instante
    decodificar(arq).then(function (img) { return new Promise(function (ok) { setTimeout(function () { ok(window.FolhaDeSprites.analisar(img)); }, 40); }); }).then(function (f) {
      folha = f; $("folha-auto").checked = true; avisar(""); separar();
      if (!pecas.length) { $("folha-manual").checked = true; separar(); folhaMsg.textContent = TXT.folhaNada; }
      janela.showModal();
    }).catch(function () { avisar(fmt(TXT.erroImg, arq.name), true); }).then(function () { ocupado--; atualizarBarra(); });
  }
  function adicionarFolha() {
    var f = folha, lote = pecas.slice(0, Math.max(0, MAXIMO - itens.length)); folha = null; janela.close();
    ocupado++; atualizarBarra();
    trabalho = trabalho.then(function () {
      return lote.reduce(function (p, peca, i) {
        return p.then(function () {
          avisar(fmt(TXT.folhaCortando, i + 1, lote.length));
          var r = f.recortar(peca, f.temFundo ? LADO_DO_RECORTE : LADO_DA_FOTO);
          return guardar(r.canvas, r.recortada, TXT.anima + " " + (itens.length + 1));
        });
      }, Promise.resolve());
    }).then(function () { avisar(""); }, function () { avisar(TXT.erro, true); }).then(function () { f.fechar(); ocupado--; desenhar(); });
  }
  $("adex-sprites").addEventListener("change", function () { var a = this.files[0]; this.value = ""; abrirFolha(a); });
  ["folha-auto", "folha-manual", "folha-colunas", "folha-linhas"].forEach(function (id) { $(id).addEventListener("change", separar); });
  folhaOk.addEventListener("click", adicionarFolha);
  $("folha-cancelar").addEventListener("click", function () { janela.close(); });
  janela.addEventListener("close", function () { if (folha) { folha.fechar(); folha = null; } pecas = []; soltar($("folha-previa")); });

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
    return s || "playdex-upload";
  }

  function gerar() {
    var identidade = campoId.value.trim(), info = campoInfo.value.trim();
    if (!itens.length || ocupado) return;
    if (!identidade) { avisar(TXT.semId, true); campoId.focus(); return; }
    var vazios = Array.prototype.filter.call(lista.querySelectorAll(".adex-apelido input"), function (c) { return !c.value.trim(); });
    if (vazios.length) {
      vazios.forEach(function (c) { c.classList.add("falta"); });
      avisar(TXT.semNome, true); vazios[0].focus(); return;
    }
    // uma foto da lista: mexer nela enquanto monta nao muda o pacote pela metade
    var lote = itens.map(function (it) { return { arqs: it.arqs, apelido: it.apelido.trim(), inverter: it.inverter }; });
    var feitos = 0, nome = nomeDoArquivo(identidade) + ".adex";
    ocupado++; atualizarBarra();
    trabalho = trabalho.then(function () {
      return montar(lote, identidade, info, iso(new Date()), function () { avisar(fmt(TXT.gerando, ++feitos, lote.length)); });
    }).then(function (pacote) {
      var url = URL.createObjectURL(pacote), a = document.createElement("a");
      a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      avisar(fmt(TXT.pronto, nome, lote.length));
    }).catch(function () { avisar(TXT.erro, true); }).then(function () { ocupado--; atualizarBarra(); });
  }

  function montar(lote, identidade, info, agora, passo) {
    var entradas = [], pets = [];
    return lote.reduce(function (p, it, i) {
      return p.then(function () { return it.inverter ? invertidos(it.arqs) : it.arqs; }).then(function (arqs) {
        return Promise.all([bytes(arqs.jpg), arqs.png ? bytes(arqs.png) : null]);
      }).then(function (b) {
        var pasta = "animas/anima-" + String(i + 1).padStart(3, "0");
        var pet = {
          seedID: uuid(), folder: pasta, name: identidade, nickname: it.apelido, scientificName: "",
          classRarity: "COMUM", strength: 1, agility: 1, cuteness: 1, dangerLevel: 1, fact: info,
          isFavorite: true, isPhoto: true, discoveredDate: agora, imageFilename: "image.jpg", spriteFilenames: []
        };
        entradas.push({ nome: pasta + "/image.jpg", dados: b[0] });
        if (b[1]) { entradas.push({ nome: pasta + "/playground.png", dados: b[1] }); pet.playgroundImageFilename = "playground.png"; }
        pets.push(pet); passo();
      });
    }, Promise.resolve()).then(function () {
      var manifest = { exportedAt: agora, formatVersion: 1, pets: pets };
      entradas.unshift({ nome: "manifest.json", dados: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) });
      return zip(entradas);
    });
  }

  if (!campoId.value) campoId.value = IDENTIDADE_PADRAO;
  entrada.addEventListener("change", function () { adicionar(entrada.files); entrada.value = ""; });
  // solta em qualquer lugar da area das fotos; fora dela o navegador ABRIRIA a imagem e a lista se perderia
  var area = $("adex-area");
  ["dragover", "drop"].forEach(function (t) { window.addEventListener(t, function (e) { e.preventDefault(); }); });
  area.addEventListener("dragover", function () { area.classList.add("sobre"); });
  area.addEventListener("dragleave", function (e) { if (!area.contains(e.relatedTarget)) area.classList.remove("sobre"); });
  area.addEventListener("drop", function (e) { area.classList.remove("sobre"); adicionar(e.dataTransfer.files); });
  botao.addEventListener("click", gerar);
  desenhar();
})();
