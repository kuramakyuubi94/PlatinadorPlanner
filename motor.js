/*
  PLATINADOR WEB - "motor": as contas do Platinador, em JavaScript.
  É a mesma lógica do coletar_psnprofiles.py + ranking.py + historico.py da versão em Python.
  Não mexe na página: só recebe dados e devolve dados (o painel.js é quem desenha).

  Partes:
    1) lerPerfil(documento)  -> lê o perfil.html salvo do PSNProfiles (jogos + avatar/ID/nível)
    2) lerCsv(texto)         -> lê os CSVs embutidos (extras_powerpyx.csv e servidores.csv)
    3) calcular(...)         -> ranking, plano da semana (3 modos), servidores, histórico
*/
(function (raiz) {
  "use strict";

  // ===================== Configurações padrão (as mesmas do config.ini) =====================
  const CONFIG_PADRAO = {
    horas_por_semana: 10,
    semanas_do_plano: 8,
    priorizar_servidores: true,
    principal_pct: 70,
    descanso_max_horas: 10,
    rodizio_jogos: 3,
    jogos_em_paralelo: 2,
    completar_com_outros: true,
    tempo_livre_horas: 10,
    penalidade_online_pct: 25,
    penalidade_perdiveis_pct: 15,
    alerta_dias: 180,
  };

  // ===================== Ajudantes =====================
  const vazio = v => v === null || v === undefined || v === "" || (typeof v === "number" && isNaN(v));

  // Arredonda igual ao Python/pandas (empate vai para o número par: 2.5 -> 2)
  function arred(valor, casas = 0) {
    if (vazio(valor)) return null;
    const f = Math.pow(10, casas), x = valor * f, piso = Math.floor(x), resto = x - piso;
    let r;
    if (Math.abs(resto - 0.5) < 1e-9) r = piso % 2 === 0 ? piso : piso + 1;
    else r = Math.round(x);
    return r / f;
  }

  // 70.0 -> "70", 7.5 -> "7.5" (igual ao para_texto do configuracao.py)
  const paraTexto = v => typeof v === "boolean" ? (v ? "sim" : "nao")
    : (typeof v === "number" && Number.isInteger(v) ? String(v) : String(v));

  // Ordena uma lista por várias chaves, sem embaralhar empates. Vazios sempre no fim (igual ao pandas).
  // chaves: [[funcao, crescente(true/false)], ...]
  function ordenar(lista, chaves) {
    return lista.map((item, i) => [item, i]).sort((A, B) => {
      for (const [f, cresc] of chaves) {
        let a = f(A[0]), b = f(B[0]);
        if (typeof a === "boolean") a = +a;
        if (typeof b === "boolean") b = +b;
        const va = vazio(a), vb = vazio(b);
        if (va && vb) continue;
        if (va) return 1;
        if (vb) return -1;
        const c = typeof a === "string" ? (a < b ? -1 : a > b ? 1 : 0) : a - b;
        if (c !== 0) return cresc ? c : -c;
      }
      return A[1] - B[1];
    }).map(par => par[0]);
  }

  // Datas como texto "2026-12-19"
  const doisDig = n => String(n).padStart(2, "0");
  const isoLocal = d => `${d.getFullYear()}-${doisDig(d.getMonth() + 1)}-${doisDig(d.getDate())}`;
  const diaUtc = iso => { const [a, m, d] = iso.split("-").map(Number); return Date.UTC(a, m - 1, d); };
  const diasEntre = (de, ate) => Math.round((diaUtc(ate) - diaUtc(de)) / 86400000);
  const somarDias = (iso, n) => { const d = new Date(diaUtc(iso) + n * 86400000); return `${d.getUTCFullYear()}-${doisDig(d.getUTCMonth() + 1)}-${doisDig(d.getUTCDate())}`; };
  const dataBr = iso => iso ? iso.split("-").reverse().join("/") : "";
  const dataValida = t => /^\d{4}-\d{2}-\d{2}$/.test(String(t || "").trim()) ? String(t).trim() : null;

  // Simplifica nomes para comparar: minúsculas, sem acentos, só letras e números
  const simplificar = t => String(t).normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

  // ===================== 1) Ler o perfil.html =====================
  const RE_NUMERO = /\d[\d,]*/;
  const RE_PORCENTAGEM = /(\d+(?:\.\d+)?)%/g;
  const RE_TEMPO = /(Platinum|Completed) in ([^\n•]+)/;
  const MESES = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

  const numero = t => { const m = RE_NUMERO.exec(t || ""); return m ? parseInt(m[0].replace(/,/g, ""), 10) : 0; };

  // Junta os textos de um elemento, cada pedaço sem espaços nas pontas (igual ao get_text(sep, strip=True))
  function textoJunto(el, sep) {
    const partes = [];
    const andar = no => {
      if (no.nodeType === 3) { const t = no.nodeValue.trim(); if (t) partes.push(t); }
      else if (no.nodeType === 1) {
        const tag = no.nodeName.toLowerCase();
        if (tag === "script" || tag === "style") return;
        no.childNodes.forEach(andar);
      }
    };
    andar(el);
    return partes.join(sep);
  }

  // Primeira data em inglês ("8th November 2026", "8 Nov 2026" ou "Nov 8, 2026") -> "2026-11-08"
  function acharData(texto) {
    const cand = [];
    let m;
    const r1 = /\b(\d{1,2})\s*(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/g;
    const r2 = /\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/g;
    while ((m = r1.exec(texto))) cand.push([m.index, m[1], m[2], m[3]]);
    while ((m = r2.exec(texto))) cand.push([m.index, m[2], m[1], m[3]]);
    cand.sort((a, b) => a[0] - b[0]);
    for (const [, dia, mes, ano] of cand) {
      const nm = MESES[mes.slice(0, 3).toLowerCase()];
      if (!nm) continue;
      const d = new Date(Date.UTC(+ano, nm - 1, +dia));
      if (d.getUTCMonth() === nm - 1 && d.getUTCDate() === +dia) return `${ano}-${doisDig(nm)}-${doisDig(+dia)}`;
    }
    return "";
  }

  // Próximo elemento na ordem do documento (igual ao find_next do BeautifulSoup)
  function proximoElemento(el) {
    if (el.firstElementChild) return el.firstElementChild;
    for (let n = el; n; n = n.parentElement) if (n.nextElementSibling) return n.nextElementSibling;
    return null;
  }

  // Só aceitamos imagens do próprio PSNProfiles (segurança: nada de endereços estranhos na página)
  const imagemSegura = url => /^https:\/\/(img|i)\.psnprofiles\.com\/[\w\-./]+$/i.test(url || "") ? url : "";

  function enderecoImagem(img) {
    if (!img) return "";
    const srcset = (img.getAttribute("srcset") || img.getAttribute("data-srcset") || "").trim();
    if (srcset) {
      const opcoes = srcset.split(",").map(p => p.trim().split(/\s+/)[0]).filter(Boolean);
      const ult = opcoes[opcoes.length - 1];
      if (ult && !ult.startsWith("data:")) return ult.startsWith("//") ? "https:" + ult : ult;
    }
    for (const at of ["src", "data-src", "data-original", "data-lazy-src"]) {
      let v = (img.getAttribute(at) || "").trim();
      if (v && !v.startsWith("data:")) return v.startsWith("//") ? "https:" + v : v;
    }
    return "";
  }

  const nomeArquivo = caminho => caminho.replace(/\\/g, "/").split("/").pop().split("?")[0].replace(/\s*\(\d+\)(?=\.\w+$)/, "");

  // Capa do jogo. Na página salva "completa" a imagem vira arquivo local: refazemos o endereço do site
  // com o número do jogo (do link /trophies/NUMERO) e o nome do arquivo.
  function capaDoJogo(tr) {
    const capa = enderecoImagem(tr.querySelector("img"));
    if (!capa || capa.startsWith("http")) return imagemSegura(capa);
    const link = Array.from(tr.querySelectorAll("a[href]")).find(a => /\/trophies\/\d+/.test(a.getAttribute("href")));
    const id = link ? /\/trophies\/(\d+)/.exec(link.getAttribute("href"))[1] : null;
    const arquivo = nomeArquivo(capa);
    if (id && /^[0-9a-f-]{20,}\.(png|jpg|jpeg|webp)$/i.test(arquivo)) return `https://img.psnprofiles.com/game/s/${id}/${arquivo}`;
    return "";
  }

  function lerJogo(tr) {
    const titulo = tr.querySelector("a.title");
    if (!titulo) return null;
    const completo = textoJunto(titulo, " ");
    const pos = completo.indexOf(" • ");
    const nome = pos >= 0 ? completo.slice(0, pos) : completo;
    const etiqueta = pos >= 0 ? completo.slice(pos + 3) : "";

    // "31 of 42 Trophies" ou "All 42 Trophies": os números ficam em <b>
    const info = tr.querySelector("div.small-info");
    if (!info || !info.textContent.includes("Troph")) return null;
    const negritos = info.querySelectorAll("b");
    const obtidos = negritos.length ? numero(negritos[0].textContent) : 0;
    const total = negritos.length > 1 ? numero(negritos[1].textContent) : obtidos;

    const contar = cor => {
      const icone = tr.querySelector(`span.icon-sprite.${cor}`);
      const prox = icone && proximoElemento(icone);
      return prox ? numero(prox.textContent) : 0;
    };
    const ouro = contar("gold"), prata = contar("silver"), bronze = contar("bronze");
    const barra = tr.querySelector("div.progress-bar span");
    const progresso = barra ? numero(barra.textContent) : 0;
    const plataforma = Array.from(tr.querySelectorAll("span.tag.platform")).map(p => p.textContent.trim()).join("");
    // A platina não entra nos 3 números de troféus
    const temPlatina = obtidos - (ouro + prata + bronze) === 1;

    const texto = textoJunto(tr, "\n");
    const data = acharData(textoJunto(tr, " "));
    const tempo = RE_TEMPO.exec(texto);
    let pcts = Array.from(texto.matchAll(RE_PORCENTAGEM)).map(m => parseFloat(m[1]));
    if (pcts.length && progresso && pcts[0] === progresso) pcts = pcts.slice(1);

    return {
      jogo: nome.trim(), etiqueta: etiqueta.trim(), plataforma, obtidos, total, ouro, prata, bronze,
      tem_platina: temPlatina ? "sim" : "nao", progresso_pct: progresso, ultimo_trofeu: data,
      tipo_conclusao: tempo ? tempo[1] : "", tempo_calendario: tempo ? tempo[2].trim() : "",
      raridade_platina_pct: pcts.length ? pcts[0] : null, raridade_100_pct: pcts.length > 1 ? pcts[1] : null,
      capa: capaDoJogo(tr),
    };
  }

  function lerCabecalho(doc) {
    const perfil = { psn_id: "", avatar: "", nivel: "" };
    const titulo = doc.querySelector("title");
    const m = titulo && /^\s*(.+?)'s\b/.exec(titulo.textContent);
    if (m) perfil.psn_id = m[1].trim();
    const tabela = doc.getElementById("gamesTable");
    const foraDaTabela = el => !(tabela && tabela.contains(el));
    for (const img of doc.querySelectorAll("img")) {
      if (!foraDaTabela(img)) continue;
      const classes = [];
      for (let n = img, i = 0; n && n.nodeType === 1 && i < 4; n = n.parentElement, i++) classes.push(n.getAttribute("class") || "");
      if ((img.getAttribute("src") || "").toLowerCase().includes("avatar") || classes.join(" ").toLowerCase().includes("avatar")) {
        let av = enderecoImagem(img);
        if (av && !av.startsWith("http")) {   // página "completa": arquivo local -> endereço do site
          const arq = nomeArquivo(av);
          av = /^[\w-]+\.(png|jpg|jpeg|webp)$/i.test(arq) ? `https://i.psnprofiles.com/avatars/m/${arq}` : "";
        }
        perfil.avatar = imagemSegura(av);
        if (perfil.avatar) break;
      }
    }
    for (const el of doc.querySelectorAll("[class]")) {
      if (!foraDaTabela(el)) continue;
      if (!Array.from(el.classList).some(c => /level/i.test(c))) continue;
      const achou = /\d+/.exec(textoJunto(el, " ").replace(/,/g, ""));
      if (achou) { perfil.nivel = achou[0]; break; }
    }
    return perfil;
  }

  // Lê a página salva. Devolve { jogos: [...], perfil: {psn_id, avatar, nivel} }
  function lerPerfil(doc) {
    const tabela = doc.getElementById("gamesTable") || doc;
    const jogos = [];
    for (const tr of tabela.querySelectorAll("tr")) {
      const j = lerJogo(tr);
      if (j && j.total > 0 && j.plataforma) jogos.push(j);
    }
    return { jogos, perfil: lerCabecalho(doc) };
  }

  // ===================== 2) CSV =====================
  function lerCsv(texto) {
    texto = String(texto || "").replace(/^\ufeff/, "");
    const linhas = [];
    let campo = "", linha = [], aspas = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (aspas) {
        if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
        else campo += c;
      } else if (c === '"') aspas = true;
      else if (c === ",") { linha.push(campo); campo = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && texto[i + 1] === "\n") i++;
        linha.push(campo); campo = "";
        if (linha.some(x => x !== "")) linhas.push(linha);
        linha = [];
      } else campo += c;
    }
    linha.push(campo);
    if (linha.some(x => x !== "")) linhas.push(linha);
    if (!linhas.length) return [];
    const cab = linhas[0].map(c => c.trim());
    return linhas.slice(1).map(l => Object.fromEntries(cab.map((c, i) => [c, (l[i] ?? "").trim()])));
  }

  const num = v => { if (vazio(v)) return null; const n = parseFloat(String(v).replace(",", ".")); return isNaN(n) ? null : n; };

  // ===================== 3) Contas =====================
  function temPerdiveis(v) {
    if (vazio(v)) return false;
    const t = String(v).trim().toLowerCase();
    return !(t === "" || t === "0" || t === "0.0");
  }
  const temOnline = obs => String(obs ?? "").toLowerCase().includes("online");

  /*
    entrada = {
      jogos, perfil,                 // do lerPerfil
      extras, servidores,            // listas lidas dos CSVs
      manuais: { "Nome": {...} },    // jogos preenchidos pela pessoa (mesmas colunas do extras)
      obrigatorios: ["Nome", ...],
      config: {...},
      fotos: [...], porJogo: { data: [...] },   // histórico guardado no navegador
      hoje: "2026-12-19", gerado: "19/12/2026 13:45"
    }
  */
  function calcular(entrada) {
    const C = Object.assign({}, CONFIG_PADRAO, entrada.config || {});
    const hoje = entrada.hoje;
    const TEMPO = +C.tempo_livre_horas;
    const PEN_ONLINE = C.penalidade_online_pct / 100, PEN_PERD = C.penalidade_perdiveis_pct / 100;
    const ALERTA_DIAS = +C.alerta_dias, H = +C.horas_por_semana, SEMANAS = Math.max(1, Math.round(C.semanas_do_plano));
    const PARALELO = Math.max(1, Math.round(C.jogos_em_paralelo));
    const PRINCIPAL_PCT = Math.min(95, Math.max(5, +C.principal_pct));
    const DESCANSO_MAX = +C.descanso_max_horas, RODIZIO = Math.max(1, Math.round(C.rodizio_jogos));
    // segurança: só imagens do PSNProfiles (vale também para cópias restauradas)
    const jogos = entrada.jogos.map(j => Object.assign({}, j, { capa: imagemSegura(j.capa) }));
    const perfilSeguro = Object.assign({}, entrada.perfil || {}, { avatar: imagemSegura((entrada.perfil || {}).avatar) });

    // Tabela de consulta: extras (primeira linha de cada nome vale) + o que a pessoa preencheu (vale mais)
    const extras = new Map();
    (entrada.extras || []).forEach(e => { if (e.jogo && !extras.has(e.jogo)) extras.set(e.jogo, e); });
    Object.entries(entrada.manuais || {}).forEach(([nome, e]) => extras.set(nome, Object.assign({ jogo: nome, fonte: "Manual" }, e)));

    // 1) jogos sem platina + 3) juntar com os extras
    let pendentes = jogos.filter(j => j.tem_platina === "nao").map(j => {
      const e = extras.get(j.jogo) || {};
      return Object.assign({}, j, {
        jogo_original: j.jogo,
        faltam: j.total - j.obtidos,
        dificuldade: num(e.dificuldade), horas_min: num(e.horas_min), horas_max: num(e.horas_max),
        perdiveis_bruto: vazio(e.perdiveis) ? null : e.perdiveis,
        observacao: vazio(e.observacao) ? null : String(e.observacao),
        status: String(e.status ?? "").trim().toLowerCase().replace(/á/g, "a"),
        link_guia: String(e.link_guia ?? "").trim(),
        tem_extras: extras.has(j.jogo),
      });
    });

    // 4) implatináveis saem das análises
    const implatinaveis = pendentes.filter(j => j.status === "implatinavel");
    pendentes = pendentes.filter(j => j.status !== "implatinavel");

    pendentes.forEach(j => {
      j.horas_platina = j.horas_min === null ? "?" : (Math.trunc(j.horas_min) === Math.trunc(j.horas_max ?? j.horas_min)
        ? `${Math.trunc(j.horas_min)} h` : `${Math.trunc(j.horas_min)}-${Math.trunc(j.horas_max)} h`);
      // 5) horas que FALTAM = horas do guia x parte do jogo que falta
      j.horas_medias = j.horas_min === null || j.horas_max === null ? null : (j.horas_min + j.horas_max) / 2;
      j.horas_restantes = j.horas_medias === null ? null : arred(j.horas_medias * (1 - j.progresso_pct / 100), 1);
      j.penalidade = 1 + (temOnline(j.observacao) ? PEN_ONLINE : 0) + (temPerdiveis(j.perdiveis_bruto) ? PEN_PERD : 0);
      // 6) esforço = dificuldade x horas restantes x penalidade
      j.esforco = j.dificuldade === null || j.horas_restantes === null ? null : arred(j.dificuldade * j.horas_restantes * j.penalidade, 0);
      j.guia = j.link_guia ? "sim" : "busca";
      if (!j.link_guia) j.link_guia = "https://www.google.com/search?q=" + encodeURIComponent(`${j.jogo} trophy guide`).replace(/%20/g, "+");
      const estimado = String(j.observacao).includes("ESTIMATIVA");
      j.avisos = [(temOnline(j.observacao) ? "online" : ""), (temPerdiveis(j.perdiveis_bruto) ? "perdiveis" : ""), (estimado ? "estimativa" : "")]
        .filter(Boolean).join(" ");
      const p = j.perdiveis_bruto;
      j.perdiveis = p === null ? "?" : (/^\d+(\.\d+)?$/.test(String(p)) ? String(Math.trunc(parseFloat(p))) : String(p));
    });

    // ALERTA: servidores que vão desligar
    const servidores = new Map();
    (entrada.servidores || []).forEach(s => { if (s.jogo && !servidores.has(s.jogo)) servidores.set(s.jogo, s); });
    const conferidos = (entrada.servidores || []).map(s => dataValida(s.conferido_em)).filter(Boolean).sort();
    const servidoresConferido = conferidos.length ? dataBr(conferidos[conferidos.length - 1]) : "";
    const alerta = [];
    pendentes.forEach(j => {
      const s = servidores.get(j.jogo);
      j.desligamento = s ? dataValida(s.desligamento) : null;
      if (j.desligamento) {
        const dias = diasEntre(hoje, j.desligamento);
        alerta.push({ j, s, dias, prazo: dias < 0 ? "JA DESLIGOU" : (dias <= ALERTA_DIAS ? "URGENTE" : "") });
      }
    });
    const listaServidores = ordenar(alerta, [[a => a.j.desligamento, true]]).map(({ j, s, dias, prazo }) => ({
      jogo: j.jogo, plataforma: j.plataforma, data: dataBr(j.desligamento), dias, prazo,
      progresso: arred(j.progresso_pct, 0), horas_restantes: arred(j.horas_restantes, 1),
      fonte: /^https?:\/\//.test(s.fonte || "") ? s.fonte : "", link: j.link_guia,
      conferido: dataValida(s.conferido_em) ? dataBr(dataValida(s.conferido_em)) : "?",
    }));

    // Jogos com mais de uma lista no mesmo console (regiões NA/EU) ganham a etiqueta no nome
    pendentes.forEach(j => { if (j.etiqueta) j.jogo = `${j.jogo} (${j.etiqueta})`; });

    const comecados = pendentes.filter(j => j.obtidos > 0);
    const naoComecados = pendentes.filter(j => j.obtidos === 0);
    const perto = ordenar(comecados, [[j => j.progresso_pct, false], [j => j.faltam, true]]).slice(0, 10);
    const melhores = ordenar(comecados.filter(j => j.dificuldade !== null), [[j => j.esforco, true], [j => j.progresso_pct, false]]).slice(0, 10);
    const cabem = ordenar(pendentes.filter(j => j.horas_restantes !== null && j.horas_restantes <= TEMPO), [[j => j.esforco, true], [j => j.horas_restantes, true]]).slice(0, 15);
    const comecar = ordenar(naoComecados.filter(j => j.dificuldade !== null), [[j => j.esforco, true]]).slice(0, 10);
    const todos = ordenar(pendentes, [[j => j.esforco, true]]);
    const semDados = ordenar(pendentes.filter(j => !j.tem_extras), [[j => j.obtidos > 0, false], [j => j.progresso_pct, false], [j => j.jogo, true]]);

    // JOGOS OBRIGATÓRIOS
    const achar = (pedido, lista) => {
      const alvo = simplificar(pedido);
      if (!alvo) return [];
      const exatos = lista.filter(j => simplificar(j.jogo) === alvo || simplificar(`${j.jogo} ${j.plataforma}`) === alvo);
      if (exatos.length) return exatos;
      return lista.filter(j => simplificar(j.jogo).includes(alvo) || simplificar(`${j.jogo} ${j.plataforma}`).includes(alvo));
    };
    const pedidos = (entrada.obrigatorios || []).map(p => String(p).trim()).filter(Boolean);
    const obrigInfo = { pedidos, sem_dados: [], ja_platinados: [], implatinaveis: [], nao_encontrados: [], horas: 0, fim: "", semanas: 0 };
    pendentes.forEach(j => { j.obrigatorio = false; });
    if (pedidos.length) {
      const platinados = jogos.filter(j => j.tem_platina === "sim");
      pedidos.forEach(p => {
        const achados = achar(p, pendentes);
        if (achados.length) { achados.forEach(j => { j.obrigatorio = true; }); return; }
        if (achar(p, implatinaveis).length) obrigInfo.implatinaveis.push(p);
        else if (achar(p, platinados).length) obrigInfo.ja_platinados.push(p);
        else obrigInfo.nao_encontrados.push(p);
      });
      obrigInfo.sem_dados = pendentes.filter(j => j.obrigatorio && (j.esforco === null || j.horas_restantes === null)).map(j => j.jogo);
    }

    // PLANO DA SEMANA
    let candidatos = pendentes.filter(j => j.esforco !== null && j.horas_restantes > 0).map(j => {
      const dias = j.desligamento ? diasEntre(hoje, j.desligamento) : null;
      const urgente = C.priorizar_servidores && dias !== null && dias >= 0 && dias <= ALERTA_DIAS;
      return Object.assign(j, { dias_servidor: dias, urgente, ordem_servidor: urgente ? dias : null });
    });
    pendentes.forEach(j => { if (j.urgente === undefined) j.urgente = false; });
    if (pedidos.length && !C.completar_com_outros) candidatos = candidatos.filter(j => j.obrigatorio);
    candidatos = ordenar(candidatos, [[j => j.obrigatorio, false], [j => j.urgente, false], [j => j.ordem_servidor, true], [j => j.esforco, true]]);
    const horasDoPlano = H * SEMANAS;

    function textoDoModo(modo) {
      if (modo === "descanso") return `modo descanso: ${paraTexto(PRINCIPAL_PCT)}% jogo principal + ${paraTexto(100 - PRINCIPAL_PCT)}% jogo curto de descanso`;
      if (modo === "rodizio") return `modo rodízio: ${RODIZIO} jogos se revezando, uma semana para cada`;
      return `modo paralelo: ${PARALELO} jogo(s) ao mesmo tempo`;
    }

    function simular(modo) {
      const filaGeral = candidatos.slice();
      const terminados = [];
      let t = 0;
      const podeEntrar = j => t < horasDoPlano - 1e-9 || j.obrigatorio;

      if (modo === "rodizio") {
        const roda = [], vaga = { peso: 1, papel: "" };
        let vez = 0;
        const completarRoda = () => {
          while (filaGeral.length && roda.length < RODIZIO && podeEntrar(filaGeral[0])) {
            const prox = filaGeral.shift();
            roda.push({ linha: prox, falta: prox.horas_restantes, inicio: null, pedacos: [], vaga });
          }
        };
        completarRoda();
        while (roda.length) {
          vez %= roda.length;
          const j = roda[vez];
          const fimSemana = (Math.floor(t / H + 1e-9) + 1) * H;
          const jogar = Math.min(fimSemana - t, j.falta);
          if (j.inicio === null) j.inicio = t;
          j.pedacos.push([t, t + jogar, 1]);
          j.falta -= jogar;
          t += jogar;
          if (j.falta <= 1e-9) { j.fim = t; terminados.push(j); roda.splice(vez, 1); completarRoda(); }
          else vez += 1;
        }
        return terminados;
      }

      let vagas;
      if (modo === "descanso") {
        const curtos = ordenar(candidatos.filter(j => j.horas_restantes <= DESCANSO_MAX), [[j => j.obrigatorio, false], [j => j.esforco, true]]);
        const idsDescanso = new Set(curtos);
        vagas = [{ peso: PRINCIPAL_PCT, papel: "principal", fila: filaGeral.filter(j => !idsDescanso.has(j)) },
                 { peso: 100 - PRINCIPAL_PCT, papel: "descanso", fila: curtos.slice() }];
      } else {
        vagas = Array.from({ length: PARALELO }, () => ({ peso: 1, fila: filaGeral, papel: "" }));
      }
      const abertos = [];
      const abrirJogos = () => {
        for (const vaga of vagas) {
          if (abertos.some(j => j.vaga === vaga)) continue;
          if (vaga.fila.length && podeEntrar(vaga.fila[0])) {
            const prox = vaga.fila.shift();
            abertos.push({ linha: prox, falta: prox.horas_restantes, inicio: t, pedacos: [], vaga });
          }
        }
      };
      abrirJogos();
      let seguranca = 0;
      while (abertos.length && seguranca++ < 100000) {
        const soma = abertos.reduce((a, j) => a + j.vaga.peso, 0);
        abertos.forEach(j => { j.parte = j.vaga.peso / soma; });
        const dt = Math.min(...abertos.map(j => j.falta / j.parte));
        abertos.forEach(j => { j.pedacos.push([t, t + dt, j.parte]); j.falta -= dt * j.parte; });
        t += dt;
        for (const j of abertos.filter(j => j.falta <= 1e-9)) { j.fim = t; abertos.splice(abertos.indexOf(j), 1); terminados.push(j); }
        abrirJogos();
      }
      return terminados;
    }

    function montarPlano(modo) {
      const sim = simular(modo).map((j, i) => [j, i]).sort((A, B) => (A[0].inicio - B[0].inicio) || (A[0].fim - B[0].fim) || (A[1] - B[1])).map(p => p[0]);
      const plano = sim.map((j, i) => {
        const L = j.linha, inicio = j.inicio, fim = j.fim;
        const sIni = Math.floor(inicio / H) + 1, sFim = Math.floor((fim - 1e-9) / H) + 1;
        const dataFim = somarDias(hoje, 7 * sFim - 1);
        let motivo = "menor esforço";
        if (L.urgente) {
          motivo = "servidor desliga " + dataBr(L.desligamento);
          if (dataFim > L.desligamento) motivo += " - NAO DA TEMPO!";
        }
        if (L.obrigatorio) motivo = "OBRIGATÓRIO - " + motivo;
        if (j.vaga.papel === "descanso") motivo = "DESCANSO - " + motivo;
        return {
          ordem: i + 1, jogo: L.jogo, plataforma: L.plataforma, horas: L.horas_restantes,
          inicio_h: arred(inicio, 1), fim_h: arred(fim, 1),
          pedacos: j.pedacos.map(([a, b, f]) => [arred(a, 3), arred(b, 3), arred(f, 4)]),
          papel: j.vaga.papel, semanas: sIni === sFim ? `${sIni}` : `${sIni} a ${sFim}`,
          platina_ate: sFim <= SEMANAS || L.obrigatorio ? dataBr(dataFim) : "depois do plano",
          motivo, urgente: !!L.urgente, obrigatorio: !!L.obrigatorio, guia: L.guia, link_guia: L.link_guia,
          capa: L.capa || "", progresso: +L.progresso_pct || 0, obtidos: L.obtidos, total: L.total,
        };
      });
      let semanas = SEMANAS, obrig = { horas: 0, fim: "", semanas: 0 };
      const ob = plano.filter(p => p.obrigatorio);
      if (ob.length) {
        const ultimo = ordenar(ob, [[p => p.fim_h, true]]).pop();
        const sOb = Math.floor((ultimo.fim_h - 1e-9) / H) + 1;
        semanas = Math.max(SEMANAS, sOb);
        obrig = { horas: arred(ob.reduce((a, p) => a + p.horas, 0), 1), fim: ultimo.platina_ate, semanas: sOb };
      }
      return { plano, semanas, texto: textoDoModo(modo), obrig, platinas_no_plano: plano.filter(p => p.platina_ate !== "depois do plano").length };
    }
    const planos = { descanso: montarPlano("descanso"), paralelo: montarPlano("paralelo"), rodizio: montarPlano("rodizio") };

    // HISTÓRICO
    const historico = calcularHistorico(jogos, entrada.fotos || [], entrada.porJogo || {}, hoje);

    const paraLista = lista => lista.map(j => ({
      jogo: j.jogo, plataforma: j.plataforma, obtidos: j.obtidos, total: j.total, progresso: arred(j.progresso_pct, 0),
      dificuldade: arred(j.dificuldade, 1), horas_platina: j.horas_platina || "", horas_medias: arred(j.horas_medias, 1),
      horas_restantes: arred(j.horas_restantes, 1), esforco: arred(j.esforco, 0), perdiveis: j.perdiveis || "",
      avisos: j.avisos || "", observacao: j.observacao || "", link: j.link_guia || "", guia: j.guia || "", capa: j.capa || "",
      fonte: j.tem_extras ? (extras.get(j.jogo_original) || {}).fonte || "" : "",
    }));

    return {
      resumo: {
        jogos: jogos.length, platinas: jogos.filter(j => j.tem_platina === "sim").length,
        andamento: comecados.length, nao_comecados: naoComecados.length,
        implatinaveis: implatinaveis.length, trofeus: jogos.reduce((a, j) => a + j.obtidos, 0),
      },
      perfil: perfilSeguro,
      tempo: TEMPO,
      perto: paraLista(perto), melhores: paraLista(melhores), cabem: paraLista(cabem), comecar: paraLista(comecar),
      todos: paraLista(todos),
      implatinaveis: paraLista(ordenar(implatinaveis, [[j => j.jogo, true]])),
      sem_dados: paraLista(semDados).map((j, i) => Object.assign(j, { jogo_original: semDados[i].jogo_original })),
      servidores: listaServidores,
      historico,
      planos,
      horas_semana: H, semanas_config: SEMANAS, paralelo: PARALELO,
      obrigatorios: obrigInfo,
      // lista para a janela de obrigatórios (todos os jogos que dá para platinar)
      escolhiveis: ordenar(pendentes, [[j => j.jogo, true]]).map(j => ({
        jogo: j.jogo, plataforma: j.plataforma, progresso: arred(j.progresso_pct, 0),
        horas_restantes: arred(j.horas_restantes, 1), dificuldade: arred(j.dificuldade, 1), obrigatorio: j.obrigatorio,
      })),
      inicio_plano: hoje, alerta_dias: ALERTA_DIAS, servidores_conferido: servidoresConferido,
      gerado: entrada.gerado || "",
    };
  }

  // ===================== Histórico (fotos guardadas no navegador) =====================
  function fotoDeHoje(jogos, hoje) {
    const pend = jogos.filter(j => j.tem_platina === "nao");
    return {
      data: hoje, jogos: jogos.length, platinas: jogos.filter(j => j.tem_platina === "sim").length,
      trofeus: jogos.reduce((a, j) => a + j.obtidos, 0), ouro: jogos.reduce((a, j) => a + j.ouro, 0),
      prata: jogos.reduce((a, j) => a + j.prata, 0), bronze: jogos.reduce((a, j) => a + j.bronze, 0),
      em_andamento: pend.filter(j => j.obtidos > 0).length, nao_comecados: pend.filter(j => j.obtidos === 0).length,
    };
  }
  // Guarda a foto de hoje (substitui a do mesmo dia). Guarda os jogos só das 2 últimas datas (é o que o "o que mudou" usa).
  function registrarFoto(fotos, porJogo, jogos, hoje) {
    const novasFotos = fotos.filter(f => f.data !== hoje).concat([fotoDeHoje(jogos, hoje)]).sort((a, b) => a.data < b.data ? -1 : 1);
    const pj = Object.assign({}, porJogo);
    pj[hoje] = jogos.map(j => [j.jogo, j.plataforma, j.etiqueta, j.obtidos, j.tem_platina]);
    const datas = Object.keys(pj).sort();
    datas.slice(0, -2).forEach(d => delete pj[d]);
    return { fotos: novasFotos, porJogo: pj };
  }

  function calcularHistorico(jogos, fotos, porJogo, hoje) {
    // O que mudou desde a foto anterior
    let mudancas = null;
    const datas = Object.keys(porJogo).sort();
    if (datas.length >= 2) {
      const antes = datas[datas.length - 2], agora = datas[datas.length - 1];
      const chave = r => `${r[0]}\u0001${r[1]}\u0001${r[2]}`;
      const mapaA = new Map(porJogo[antes].map(r => [chave(r), r]));
      const mudou = porJogo[agora].map(r => {
        const a = mapaA.get(chave(r));
        const novos = r[3] - (a ? a[3] : 0);
        return { jogo: r[0], plataforma: r[1], novos, platinou: r[4] === "sim" && !(a && a[4] === "sim") };
      }).filter(m => m.novos > 0);
      mudancas = { antes, agora, jogos: ordenar(mudou, [[m => m.novos, false]]) };
    }
    // Platinas por mês (mês do último troféu de cada jogo platinado)
    const plat = jogos.filter(j => j.tem_platina === "sim" && j.ultimo_trofeu).map(j => ({ jogo: j.jogo, mes: j.ultimo_trofeu.slice(0, 7) }));
    const mensal = [];
    if (plat.length) {
      let mes = plat.map(p => p.mes).sort()[0];
      const fim = hoje.slice(0, 7);
      while (mes <= fim) {
        const doMes = plat.filter(p => p.mes === mes);
        mensal.push({ mes, platinas: doMes.length, jogos: doMes.map(p => p.jogo).sort() });
        let [a, m] = mes.split("-").map(Number);
        m++; if (m > 12) { m = 1; a++; }
        mes = `${a}-${doisDig(m)}`;
      }
    }
    // Troféus ganhos por mês, por tipo (comparando as fotos)
    const tiposMes = [];
    if (fotos.length >= 2) {
      const ultimaDoMes = new Map();
      fotos.forEach(f => ultimaDoMes.set(f.data.slice(0, 7), f));
      const primeira = fotos[0];
      let anterior = null;
      for (const [mes, foto] of ultimaDoMes) {
        const base = anterior || primeira;
        const ganho = {};
        ["platinas", "ouro", "prata", "bronze"].forEach(t => { ganho[t] = foto[t] - base[t]; });
        if (anterior || foto.data !== primeira.data) tiposMes.push(Object.assign({ mes }, ganho));
        anterior = foto;
      }
    }
    return {
      mensal,
      fotos: fotos.map(f => ({ data: f.data, platinas: f.platinas, trofeus: f.trofeus, ouro: f.ouro, prata: f.prata, bronze: f.bronze })),
      mudancas, tipos_mes: tiposMes,
      tipos_hoje: {
        platinas: jogos.filter(j => j.tem_platina === "sim").length, ouro: jogos.reduce((a, j) => a + j.ouro, 0),
        prata: jogos.reduce((a, j) => a + j.prata, 0), bronze: jogos.reduce((a, j) => a + j.bronze, 0),
      },
    };
  }

  const Motor = { CONFIG_PADRAO, lerPerfil, lerCsv, calcular, registrarFoto, isoLocal, simplificar };
  raiz.Motor = Motor;
  if (typeof module !== "undefined" && module.exports) module.exports = Motor;
})(typeof window !== "undefined" ? window : globalThis);
