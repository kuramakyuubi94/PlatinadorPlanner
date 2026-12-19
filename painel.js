/* PLATINADOR WEB - desenho do painel (o mesmo painel da versão Python) */
"use strict";
const fmt = (v, casas = 0) => v === null || v === undefined ? "?" :
  Number(v).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// Nome do jogo como link para o guia (abre em outra aba)
const linkJogo = j => j.link
  ? `<a class="guia" href="${esc(j.link)}" target="_blank" rel="noopener" title="${j.guia === "busca" ? "Buscar guia no Google" : "Abrir guia de troféus"}">${esc(j.jogo)}</a>`
  : esc(j.jogo);

// Ícone de troféu (cor = tipo: platina, ouro, prata, bronze)
const TROFEU_D = "M7 2h10v2h4v3.5A4.5 4.5 0 0 1 16.9 12a5.5 5.5 0 0 1-3.9 3.4V18h3.5v3h-9v-3H11v-2.6A5.5 5.5 0 0 1 7.1 12 4.5 4.5 0 0 1 3 7.5V4h4V2zm0 4H5v1.5A2.5 2.5 0 0 0 7 10V6zm10 0v4a2.5 2.5 0 0 0 2-2.5V6h-2z";
const trofeu = (cor, cls = "trofeu") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path fill="${cor}" d="${TROFEU_D}"/></svg>`;
// Capa do jogo (imagem do PSNProfiles; se não carregar, mostra as iniciais)
const iniciais = nome => String(nome).split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w[0] || "")).slice(0, 2).map(w => w[0].toUpperCase()).join("") || "?";
// Versões da imagem, da melhor para a pior: no PSNProfiles o tamanho fica no endereço
// (.../game/s/... pequena, /m/ média, /l/ grande; o mesmo vale para avatars)
const versoesCapa = url => {
  const lista = [];
  const m = /^(.*psnprofiles\.com\/(?:game|avatars)\/)([sml])(\/.*)$/.exec(url || "");
  if (m) ["l", "m"].forEach(t => { if (t !== m[2]) lista.push(m[1] + t + m[3]); });
  lista.push(url);
  return lista;
};
// Se uma versão não carregar, tenta a próxima; se nenhuma carregar, mostra as iniciais
window.trocarCapa = img => {
  const fila = JSON.parse(img.dataset.fila || "[]");
  if (fila.length) { img.src = fila.shift(); img.dataset.fila = JSON.stringify(fila); return; }
  const caixa = img.parentNode; caixa.textContent = img.dataset.ini; caixa.style.backgroundImage = "";
};
const capaHtml = (j, cls = "") => {
  const ini = iniciais(j.jogo);
  if (!j.capa) return `<div class="capa ${cls}" aria-hidden="true">${ini}</div>`;
  const [primeira, ...resto] = versoesCapa(j.capa);
  // fundo desfocado com a mesma imagem preenche as sobras quando a capa não tem o formato do cartão
  const fundo = cls === "mini" ? "" : `<div class="fundo" style="background-image:url('${esc(j.capa)}')"></div>`;
  return `<div class="capa ${cls}" aria-hidden="true">${fundo}<img src="${esc(primeira)}" alt="" loading="lazy" referrerpolicy="no-referrer"
    data-ini="${ini}" data-fila="${esc(JSON.stringify(resto))}" onerror="trocarCapa(this)"></div>`;
};

// ---------- Cabeçalho ----------

function dicaJogo(j) {
  const linhas = [
    ["Plataforma", j.plataforma], ["Troféus", `${j.obtidos} de ${j.total}`], ["Progresso", `${fmt(j.progresso)}%`],
    ["Dificuldade", j.dificuldade === null ? "?" : `${fmt(j.dificuldade, 1)}/10`],
    ["Horas da platina", j.horas_platina || "?"], ["Horas restantes", j.horas_restantes === null ? "?" : `${fmt(j.horas_restantes, 1)} h`],
    ["Esforço", fmt(j.esforco)], ["Perdíveis", j.perdiveis || "?"],
  ];
  return `<b>${esc(j.jogo)}</b><br>` + linhas.map(([l, v]) => `<span class="l">${l}:</span> ${esc(v)}`).join("<br>") +
    (j.avisos ? `<br><span class="l">Avisos:</span> ${esc(j.avisos)}` : "");
}
const dica = document.getElementById("dica");
document.addEventListener("mousemove", e => {
  const alvo = e.target.closest("[data-dica]");
  if (!alvo) { dica.style.display = "none"; return; }
  dica.innerHTML = alvo.dataset.dica;
  dica.style.display = "block";
  const x = Math.min(e.clientX + 14, window.innerWidth - dica.offsetWidth - 8);
  const y = e.clientY + 14 + dica.offsetHeight > window.innerHeight ? e.clientY - dica.offsetHeight - 10 : e.clientY + 14;
  dica.style.left = x + "px"; dica.style.top = y + "px";
});

// ---------- Gráfico de barras + tabela alternativa ----------
function chips(avisos) {
  return (avisos || "").split(" ").filter(Boolean).map(a =>
    `<span class="chip">${a === "perdiveis" ? "perdíveis" : a}</span>`).join("");
}
function tabelaHtml(lista, colunas) {
  if (!lista.length) return `<p class="vazio">Nenhum jogo nesta lista.</p>`;
  return `<table><thead><tr>${colunas.map(c => `<th class="${c.num ? "num" : ""}">${c.t}</th>`).join("")}</tr></thead><tbody>` +
    lista.map(j => `<tr>${colunas.map(c => `<td class="${c.num ? "num" : ""}">${c.f(j)}</td>`).join("")}</tr>`).join("") +
    `</tbody></table>`;
}
const COLS = {
  jogo: { t: "Jogo", f: j => `<span class="com-capa">${capaHtml(j, "mini")}<span>${linkJogo(j)}${chips(j.avisos)}</span></span>` },
  plat: { t: "Plataforma", f: j => esc(j.plataforma) },
  trof: { t: "Troféus", num: 1, f: j => `${j.obtidos}/${j.total}` },
  prog: { t: "Progresso", num: 1, f: j => fmt(j.progresso) + "%" },
  dif: { t: "Dificuldade", num: 1, f: j => fmt(j.dificuldade, 1) },
  hp: { t: "Horas platina", num: 1, f: j => esc(j.horas_platina || "?") },
  hr: { t: "Horas restantes", num: 1, f: j => j.horas_restantes === null ? "?" : fmt(j.horas_restantes, 1) + " h" },
  esf: { t: "Esforço", num: 1, f: j => fmt(j.esforco) },
  perd: { t: "Perdíveis", num: 1, f: j => esc(j.perdiveis || "?") },
};
function grafico(id, titulo, explica, lista, valor, rotulo, maximo, colunas) {
  const caixa = document.getElementById(id);
  const max = maximo ?? Math.max(1, ...lista.map(valor));
  const barras = lista.length ? `<div class="barras">` + lista.map(j => {
    const v = valor(j) ?? 0;
    const w = Math.max(0.5, 100 * v / max);
    return `<div class="faixa" data-dica="${esc(dicaJogo(j))}">
      <div class="nome" title="${esc(j.jogo)}">${linkJogo(j)}<small>${esc(j.plataforma)}</small>${chips(j.avisos)}</div>
      <div class="trilho"><div class="barra" style="width:${w}%"></div></div>
      <div class="valor">${rotulo(j)}</div></div>`;
  }).join("") + `</div>` : `<p class="vazio">Nenhum jogo nesta lista.</p>`;
  caixa.innerHTML = `<div class="topo"><div><h2>${titulo}</h2><p class="explica">${explica}</p></div>
    <button class="alterna">Ver tabela</button></div>
    <div class="vis">${barras}</div><div class="tabela-wrap tab escondido">${tabelaHtml(lista, colunas)}</div>`;
  const botao = caixa.querySelector("button");
  botao.onclick = () => {
    const tab = caixa.querySelector(".tab"), vis = caixa.querySelector(".vis");
    const mostrarTabela = tab.classList.contains("escondido");
    tab.classList.toggle("escondido", !mostrarTabela); vis.classList.toggle("escondido", mostrarTabela);
    botao.textContent = mostrarTabela ? "Ver gráfico" : "Ver tabela";
  };
}


const colTodos = [
  { ...COLS.jogo, k: "jogo" }, { ...COLS.plat, k: "plataforma" }, { ...COLS.trof, k: "obtidos" },
  { ...COLS.prog, k: "progresso" }, { ...COLS.dif, k: "dificuldade" }, { ...COLS.hp, k: "horas_medias" },
  { ...COLS.hr, k: "horas_restantes" }, { ...COLS.esf, k: "esforco" }, { ...COLS.perd, k: "perdiveis" },
];
let ordem = { k: "esforco", dir: 1, t: "Esforço" };
let modoAtual = "descanso", vista = "cartoes";

["d-todos", "d-implat"].forEach(id => {
  const caixa = document.getElementById(id), chave = "platinador-aberto-" + id;
  try { caixa.open = localStorage.getItem(chave) === "sim"; } catch (e) {}
  caixa.addEventListener("toggle", () => { try { localStorage.setItem(chave, caixa.open ? "sim" : "nao"); } catch (e) {} });
});

// ---------- Dica ao passar o mouse ----------

function desenharPainel(DADOS) {
  const R = DADOS.resumo;
  (function () {
    const Pf = DADOS.perfil || {};
    const nome = Pf.psn_id || "Seu perfil";
    const letra = esc(iniciais(nome).slice(0, 1));
    const [av1, ...avResto] = versoesCapa(Pf.avatar);
    const avatar = Pf.avatar
      ? `<img class="avatar" src="${esc(av1)}" alt="" referrerpolicy="no-referrer" data-fila="${esc(JSON.stringify(avResto))}"
          onerror="const f = JSON.parse(this.dataset.fila); if (f.length) { this.src = f.shift(); this.dataset.fila = JSON.stringify(f); } else this.outerHTML = '<div class=&quot;avatar&quot;>${letra}</div>'">`
      : `<div class="avatar">${letra}</div>`;
    const TEMAS = ["", "claro", "escuro"], NOMES_TEMA = { "": "automático", claro: "claro", escuro: "escuro" };
    const banner = document.getElementById("banner");
    banner.innerHTML = `
      <svg class="logo" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="25" fill="rgba(255,255,255,.14)" stroke="rgba(255,255,255,.5)"/>
        <path transform="translate(11 11) scale(1.25)" fill="#e8eef8" d="${TROFEU_D}"/></svg>
      <div class="marca"><h1>Platinador CLT</h1><p class="sub">Perfil lido em ${esc(DADOS.gerado)} · seus troféus, suas platinas, seu plano</p></div>
      <div class="eu">${avatar}<div><div class="psn">${esc(nome)}</div>${Pf.nivel ? `<span class="nivel">Nível ${esc(Pf.nivel)}</span>` : ""}</div></div>
      <div class="acoes"><button class="tema" data-acao="atualizar" title="Enviar um perfil.html mais novo">⟳ Atualizar perfil</button><button class="tema" data-acao="ajustes" title="Horas por semana, obrigatórios, jogos sem dados">⚙ Ajustes</button><button class="tema" data-acao="tema" title="Trocar o tema do painel"></button></div>`;
    const botao = banner.querySelector("button[data-acao=tema]");
    banner.querySelector("[data-acao=atualizar]").onclick = () => document.getElementById("arquivo").click();
    banner.querySelector("[data-acao=ajustes]").onclick = () => abrirAjustes();
    const atual = () => document.documentElement.dataset.tema || "";
    const rotular = () => botao.textContent = `Tema: ${NOMES_TEMA[atual()]}`;
    botao.onclick = () => {
      const prox = TEMAS[(TEMAS.indexOf(atual()) + 1) % TEMAS.length];
      if (prox) document.documentElement.dataset.tema = prox; else delete document.documentElement.dataset.tema;
      try { prox ? localStorage.setItem("platinador-tema", prox) : localStorage.removeItem("platinador-tema"); } catch (e) {}
      rotular();
    };
    rotular();
  })();
  document.getElementById("rodape").textContent =
    "Para atualizar: salve um perfil.html novo e clique em \"Atualizar perfil\". Seus dados ficam só neste navegador. Dificuldade e horas: guias do PowerPyx e de outros sites.";

  (function () {
    const M = DADOS.historico && DADOS.historico.mudancas;
    const novas = M ? M.jogos.filter(j => j.platinou) : [];
    if (!novas.length) return;
    const dataBr = d => d.split("-").reverse().join("/");
    document.getElementById("festa").innerHTML = `<div class="festa">${trofeu("var(--platina)")} <b>Parabéns!</b> Desde ${dataBr(M.antes)} você platinou: <b>${novas.map(j => esc(j.jogo)).join(", ")}</b> 🎉</div>`;
    const chave = "platinador-festa-" + M.agora + "-" + novas.map(j => j.jogo).join("|");
    try { if (localStorage.getItem(chave)) return; localStorage.setItem(chave, "1"); } catch (e) {}
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tela = document.createElement("canvas"); tela.id = "confete"; document.body.appendChild(tela);
    const ctx = tela.getContext("2d"), W = tela.width = innerWidth, H = tela.height = innerHeight;
    const cores = ["#5b7fb0", "#c9971c", "#8a96a3", "#b0612b", "#0050d0", "#e0b23a"];
    const pecas = Array.from({ length: 160 }, () => ({ x: Math.random() * W, y: -20 - Math.random() * H * 0.6,
      vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3,
      w: 6 + Math.random() * 6, h: 4 + Math.random() * 4, c: cores[Math.floor(Math.random() * cores.length)] }));
    const inicio = performance.now();
    (function quadro(t) {
      ctx.clearRect(0, 0, W, H);
      pecas.forEach(p => { p.x += p.vx; p.y += p.vy; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); });
      if (t - inicio < 4000) requestAnimationFrame(quadro); else tela.remove();
    })(inicio);
  })();
  (function () {
    const T = (DADOS.historico && DADOS.historico.tipos_hoje) || {};
    const controle = `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="var(--s1)" d="M7 7h10a5 5 0 0 1 4.9 6l-.8 4a3 3 0 0 1-5.3 1.2L14.3 16H9.7l-1.5 2.2A3 3 0 0 1 2.9 17l-.8-4A5 5 0 0 1 7 7zm0 3v1.5H5.5V13H7v1.5h1.5V13H10v-1.5H8.5V10H7zm9.5.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm2 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/></svg>`;
    const tiles = [
      [R.platinas, "platinas", trofeu("var(--platina)", "")],
      [R.andamento, "em andamento", trofeu("var(--ouro)", "")],
      [R.nao_comecados, "não começados", trofeu("var(--prata)", "")],
      [R.implatinaveis, "implatináveis", trofeu("var(--cinza)", "")],
      [R.jogos, "jogos na lista", controle],
      [R.trofeus, T.ouro !== undefined
        ? `troféus: ${trofeu("var(--ouro)")}${fmt(T.ouro)} ${trofeu("var(--prata)")}${fmt(T.prata)} ${trofeu("var(--bronze)")}${fmt(T.bronze)}`
        : "troféus ganhos", trofeu("var(--bronze)", "")],
    ];
    document.getElementById("tiles").innerHTML = tiles.map(([n, r, ico]) =>
      `<div class="tile"><div class="ico">${ico}</div><div><div class="n">${fmt(n)}</div><div class="r">${r}</div></div></div>`).join("");
  })();
  (function () {
    const caixa = document.getElementById("c-servidores");
    const L = DADOS.servidores;
    let corpo;
    if (!L.length) {
      corpo = `<p class="vazio">Nenhum jogo seu sem platina tem desligamento anunciado.</p>`;
    } else {
      corpo = `<div class="alerta"><div class="cab">Jogo</div><div class="cab">Desliga em</div><div class="cab">Faltam</div>
        <div class="cab">Seu progresso</div><div class="cab">Horas restantes</div>` +
        L.map(j => `<div>${linkJogo(j)} <small style="color:var(--texto2)">${esc(j.plataforma)}</small>` +
          (j.prazo ? `<span class="urgente">⚠ ${j.prazo === "URGENTE" ? "urgente" : "já desligou"}</span>` : "") +
          ` <a href="${esc(j.fonte)}" target="_blank" rel="noopener" style="font-size:12px">fonte</a></div>
          <div>${esc(j.data)}</div><div>${fmt(j.dias)} dias</div><div>${fmt(j.progresso)}%</div>
          <div>${j.horas_restantes === null ? "?" : fmt(j.horas_restantes, 1) + " h"}</div>`).join("") + `</div>`;
    }
    caixa.innerHTML = `<h2>Alerta: servidores que vão desligar</h2>
      <p class="explica">Seus jogos sem platina com data anunciada para desligar os servidores. "Urgente" = menos de ${DADOS.alerta_dias} dias. Lista de desligamentos do Platinador, conferida em ${L.length ? L[0].conferido : DADOS.servidores_conferido || "?"}.</p>${corpo}`;
  })();
  (function () {
    const caixa = document.getElementById("c-plano");
    const H = DADOS.horas_semana, O = DADOS.obrigatorios;
    const inicio = new Date(DADOS.inicio_plano + "T12:00:00");
    const dia = n => { const d = new Date(inicio); d.setDate(d.getDate() + n); return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }); };
    const NOMES = { descanso: "Principal + descanso", paralelo: "Jogos em paralelo", rodizio: "Rodízio por semana" };
    const COMO = {
      descanso: "barras verdes = jogo de descanso; quando um platina, o próximo da mesma fila entra",
      paralelo: "as horas se dividem igualmente; quando um platina, o próximo da fila entra",
      rodizio: "cada semana é de um jogo; se ele platina no meio da semana, o próximo da roda usa o resto",
    };

    function desenhar() {
      const D = DADOS.planos[modoAtual], P = D.plano, S = D.semanas, total = H * S;
      const linhasSem = Array.from({ length: S }, (_, i) => `<div class="sem" style="left:${100 * i / S}%"></div>`).join("");
      const passo = Math.max(1, Math.ceil(S / 10));   // com muitas semanas, mostra só algumas no topo

      // Abas: um botão por modo, com o resumo de cada um
      const abas = `<div class="abas" role="tablist">` + Object.keys(NOMES).map(m => {
        const Dm = DADOS.planos[m];
        const resumo = `${Dm.platinas_no_plano} platinas no plano` + (O.pedidos.length && Dm.obrig.fim ? ` · obrigatórios até ${Dm.obrig.fim.slice(0, 5)}` : "");
        return `<button role="tab" aria-selected="${m === modoAtual}" class="aba${m === modoAtual ? " ativa" : ""}" data-modo="${m}">
          <b>${NOMES[m]}</b><br><span class="sub">${resumo}</span></button>`;
      }).join("") + `</div>`;

      let resumoObrig = `<p class="explica">Dica: em <a href="#" data-abrir="obrig">Ajustes › Jogos obrigatórios</a>, marque os jogos que você quer platinar de qualquer jeito. Eles entram primeiro no plano, até platinar todos.</p>`;
      if (O.pedidos.length) {
        const qtd = P.filter(j => j.obrigatorio).length;
        const avisos = [["sem horas/dificuldade, ficaram de fora", O.sem_dados], ["já platinados", O.ja_platinados],
                        ["implatináveis", O.implatinaveis], ["não encontrados, confira o nome", O.nao_encontrados]]
          .filter(a => a[1].length).map(a => `<div class="aviso-obrig">⚠ ${a[0]}: ${a[1].map(esc).join(", ")}</div>`).join("");
        resumoObrig = `<p class="resumo-obrig"><span class="chip obrig">★ obrigatório</span> ${qtd
          ? `<b>${qtd} jogos obrigatórios</b>, ${fmt(D.obrig.horas, 1)} h no total. Todos platinados até <b>${esc(D.obrig.fim)}</b> (semana ${D.obrig.semanas}).`
          : "Nenhum jogo obrigatório entrou no plano."}</p>${avisos}`;
      }

      let corpo = `<p class="vazio">Nenhum jogo com dados suficientes para montar o plano.</p>`;
      if (P.length) {
        corpo = `<div class="gantt"><div></div><div class="cabsem">` +
          Array.from({ length: S }, (_, i) => i % passo ? "" : `<span style="left:${100 * i / S}%">S${i + 1} · ${dia(7 * i)}</span>`).join("") +
          `</div><div></div>` + P.map(j => {
            // Junta os trechos seguidos; no rodízio sobram vários pedaços separados (as semanas do jogo)
            const blocos = [];
            j.pedacos.forEach(([p0, p1]) => { const u = blocos[blocos.length - 1]; if (u && Math.abs(u[1] - p0) < 0.01) u[1] = p1; else blocos.push([p0, p1]); });
            const classe = j.urgente ? " urg" : j.papel === "descanso" ? " desc" : "";
            const barras = blocos.filter(([p0]) => p0 < total).map(([p0, p1]) =>
              `<div class="pedaco${classe}" style="left:${100 * p0 / total}%;width:${Math.max(0.6, 100 * (Math.min(p1, total) - p0) / total)}%"></div>`).join("");
            const dica = `<b>${esc(j.jogo)}</b><br><span class="l">Horas:</span> ${fmt(j.horas, 1)} h<br><span class="l">Semanas:</span> ${esc(j.semanas)}<br><span class="l">Platina até:</span> ${esc(j.platina_ate)}<br><span class="l">Motivo:</span> ${esc(j.motivo)}`;
            return `<div class="nome" title="${esc(j.jogo)}">${j.ordem}. ${linkJogo({ ...j, link: j.link_guia })}${j.obrigatorio ? `<span class="estrela" title="obrigatório">★</span>` : ""}${j.papel === "descanso" ? `<span class="chip">descanso</span>` : ""}${j.urgente ? `<span class="urgente">⚠ servidor</span>` : ""}</div>
              <div class="trilho" data-dica="${esc(dica)}">${linhasSem}${barras}</div>
              <div class="valor">${fmt(j.horas, 1)} h · ${j.platina_ate === "depois do plano" ? "depois" : "até " + esc(j.platina_ate.slice(0, 5))}</div>`;
          }).join("") + `</div>`;
      }
      // Cartões: um por jogo, com capa, progresso e horas
      const cartoes = P.length ? `<div class="cartoes">` + P.map(j => `
        <div class="cj${j.urgente ? " urg" : ""}">${capaHtml(j)}
          <div class="corpo">
            <div class="titulo"><span class="num">${j.ordem}.</span>${linkJogo({ ...j, link: j.link_guia })}</div>
            <div class="meta">${esc(j.plataforma)}${j.obrigatorio ? ` · <span class="estrela" style="margin:0">★</span> obrigatório` : ""}${j.papel === "descanso" ? `<span class="chip">descanso</span>` : ""}${j.urgente ? `<span class="urgente">⚠ servidor</span>` : ""}</div>
            <div class="prog" role="img" aria-label="${fmt(j.progresso)}% dos troféus"><div style="width:${Math.min(100, j.progresso)}%"></div></div>
            <div class="linha2"><span>${j.obtidos}/${j.total} · ${fmt(j.progresso)}%</span><span>${fmt(j.horas, 1)} h restantes</span></div>
            <div class="rodape-cj"><span class="meta">semana ${esc(j.semanas)}</span>
              <span class="ate">${trofeu("var(--platina)")} ${j.platina_ate === "depois do plano" ? "depois do plano" : "até " + esc(j.platina_ate.slice(0, 5))}</span></div>
          </div></div>`).join("") + `</div>` : `<p class="vazio">Nenhum jogo com dados suficientes para montar o plano.</p>`;
      const semanas = Array.from({ length: S }, (_, i) => {
        const ini = i * H, fim = (i + 1) * H;
        const partes = P.map(j => {
          const h = j.pedacos.reduce((a, [p0, p1, f]) => a + Math.max(0, Math.min(fim, p1) - Math.max(ini, p0)) * f, 0);
          return h > 0.05 ? `${esc(j.jogo)} ${fmt(h, 1)} h${ini < j.fim_h && j.fim_h <= fim ? " 🏆" : ""}` : null;
        }).filter(Boolean);
        return `<tr><td>Semana ${i + 1}</td><td>${dia(7 * i)}</td><td>${partes.join(" · ")}</td></tr>`;
      }).join("");

      caixa.innerHTML = `<div class="topo"><div><h2>Plano da semana</h2>
        <p class="explica">Três jeitos de mesclar os jogos. Clique nas abas para comparar e siga o que preferir. Os detalhes de cada modo (porcentagem, quantos jogos) ficam em <a href="#" data-abrir="config">Ajustes</a>.</p></div>
        <div class="vistas" role="tablist" aria-label="Como ver o plano">${[["cartoes", "Cartões"], ["linha", "Linha do tempo"], ["semanas", "Semana a semana"]]
          .map(([v, t]) => `<button data-vista="${v}" class="${v === vista ? "ativa" : ""}" aria-selected="${v === vista}">${t}</button>`).join("")}</div></div>
        ${abas}
        <p class="explica">${H} h por semana, ${esc(D.texto.replace(/^modo [^:]+: /, ""))} (${COMO[modoAtual]}), próximas ${S} semanas. ${O.pedidos.length ? "Primeiro os obrigatórios (★), depois os outros. Em cada grupo, primeiro os jogos" : "Primeiro os jogos"} com servidor perto de desligar (em vermelho), depois os de menor esforço. 🏆 = semana em que a platina sai.</p>
        ${resumoObrig}
        ${vista === "cartoes" ? cartoes : ""}
        <div class="vis${vista === "linha" ? "" : " escondido"}">${corpo}</div>
        <div class="tabela-wrap tab${vista === "semanas" ? "" : " escondido"}"><table><thead><tr><th>Semana</th><th>Começa</th><th>O que jogar</th></tr></thead><tbody>${semanas}</tbody></table></div>`;
      caixa.querySelectorAll(".vistas button").forEach(b => b.onclick = () => { vista = b.dataset.vista; desenhar(); });
      caixa.querySelectorAll("button.aba").forEach(b => b.onclick = () => { modoAtual = b.dataset.modo; desenhar(); });
    }
    desenhar();
  })();
  (function () {
    const caixa = document.getElementById("c-historico");
    const H = DADOS.historico;
    const nomeMes = m => { const [a, mm] = m.split("-"); return ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"][+mm - 1] + "/" + a.slice(2); };
    const dataBr = d => d.split("-").reverse().join("/");

    // 1) O que mudou desde a última atualização
    let mudou = `<p class="vazio">Na próxima atualização aparece aqui o que mudou (troféus e platinas novas).</p>`;
    if (H.mudancas) {
      const novos = H.mudancas.jogos.reduce((a, j) => a + j.novos, 0);
      mudou = H.mudancas.jogos.length === 0
        ? `<p class="explica">Desde ${dataBr(H.mudancas.antes)}: nenhum troféu novo.</p>`
        : `<p style="margin:0 0 6px">Desde ${dataBr(H.mudancas.antes)}: <b>+${fmt(novos)} troféus</b> em ${H.mudancas.jogos.length} jogos.</p>
           <div class="legenda">${H.mudancas.jogos.map(j => `<span>${esc(j.jogo)} <b>+${j.novos}</b>${j.platinou ? ` <span class="chip">🏆 platina</span>` : ""}</span>`).join("")}</div>`;
    }

    // 2) Platinas por mês (colunas)
    const M = H.mensal, maxM = Math.max(1, ...M.map(m => m.platinas));
    const colunas = M.length ? `<div class="colunas">` + M.map(m => {
      const dica = `<b>${nomeMes(m.mes)}</b><br>${m.platinas} platina(s)` + (m.jogos.length ? "<br>" + m.jogos.map(esc).join("<br>") : "");
      return `<div data-dica="${esc(dica)}">${m.platinas ? `<span class="n" style="bottom:calc(${100 * m.platinas / maxM}% + 2px)">${m.platinas}</span>` : ""}
        <div class="col" style="height:${100 * m.platinas / maxM}%"></div></div>`;
    }).join("") + `</div><div class="eixo-meses">` +
      M.map((m, i) => `<span>${i === 0 || m.mes.endsWith("-01") ? nomeMes(m.mes) : ""}</span>`).join("") + `</div>` : `<p class="vazio">Sem datas de platina.</p>`;

    // 3) Linhas: platinas e troféus em cada atualização (dois gráficos separados, cada um com sua escala)
    function linha(chave, titulo) {
      const F = DADOS.historico.fotos;
      if (F.length < 2) return `<div><h3>${titulo}</h3><p class="vazio">${F.length ? `Hoje: ${fmt(F[0][chave])}. ` : ""}A linha aparece a partir da 2ª atualização.</p></div>`;
      const W = 560, Ht = 150, m = 34, vals = F.map(f => f[chave]);
      const lo = Math.min(...vals), hi = Math.max(...vals), span = Math.max(1, hi - lo);
      const x = i => m + (W - 2 * m) * i / (F.length - 1), y = v => Ht - 20 - (Ht - 40) * (v - lo) / span;
      const pts = F.map((f, i) => `${x(i)},${y(f[chave])}`).join(" ");
      return `<div><h3>${titulo}</h3><svg class="linha" viewBox="0 0 ${W} ${Ht}" width="100%" role="img" aria-label="${titulo}">
        <polyline points="${pts}" fill="none" stroke="var(--s1)" stroke-width="2"/>
        ${F.map((f, i) => `<circle cx="${x(i)}" cy="${y(f[chave])}" r="4" fill="var(--s1)" stroke="var(--cartao)" stroke-width="2" data-dica="<b>${dataBr(f.data)}</b><br>${titulo}: ${fmt(f[chave])}"/>`).join("")}
        <text x="${x(0)}" y="${Ht - 4}" text-anchor="start">${dataBr(F[0].data)}</text>
        <text x="${x(F.length - 1)}" y="${Ht - 4}" text-anchor="end">${dataBr(F[F.length - 1].data)}</text>
        <text x="${x(0)}" y="${y(vals[0]) - 10}" text-anchor="start">${fmt(vals[0])}</text>
        <text x="${x(F.length - 1)}" y="${y(vals[vals.length - 1]) - 10}" text-anchor="end">${fmt(vals[vals.length - 1])}</text>
      </svg></div>`;
    }

    // 4) Troféus ganhos mês a mês, por tipo (pelas fotos do histórico)
    const TIPOS = [["platinas", "Platina", "var(--s1)"], ["ouro", "Ouro", "var(--s4)"],
                   ["prata", "Prata", "var(--s3)"], ["bronze", "Bronze", "var(--s2)"]];
    const TM = H.tipos_mes;
    let ganhos;
    if (!TM.length) {
      ganhos = `<p class="vazio">Os troféus ganhos por mês aparecem aqui a partir da 2ª atualização. O site só mostra a data do último troféu de cada jogo, por isso não dá para montar o passado de todos os troféus.</p>`;
    } else {
      const maxG = Math.max(1, ...TM.map(m => TIPOS.reduce((a, t) => a + Math.max(0, m[t[0]]), 0)));
      ganhos = `<div class="colunas fixas">` + TM.map(m => {
        const tot = TIPOS.reduce((a, t) => a + Math.max(0, m[t[0]]), 0);
        const dicaM = `<b>${nomeMes(m.mes)}</b><br>${fmt(tot)} troféus<br>` + TIPOS.map(([k, nome]) => `${nome}: ${m[k]}`).join("<br>");
        const blocos = TIPOS.slice().reverse().filter(t => m[t[0]] > 0).map(([k, nome, cor]) =>
          `<div class="seg" style="height:${100 * m[k] / maxG}%;background:${cor}"></div>`).join("");
        return `<div data-dica="${esc(dicaM)}">${tot ? `<span class="n" style="bottom:calc(${100 * tot / maxG}% + ${2 * TIPOS.filter(t => m[t[0]] > 0).length}px)">${tot}</span>` : ""}<div class="empilhada">${blocos}</div></div>`;
      }).join("") + `</div><div class="eixo-meses fixas">` + TM.map(m => `<span>${nomeMes(m.mes)}</span>`).join("") + `</div>
        <div class="legenda" style="margin-top:10px">${TIPOS.map(([k, nome, cor]) => `<span><span class="cor" style="background:${cor}"></span>${nome}</span>`).join("")}</div>`;
    }

    caixa.innerHTML = `<h2>Sua evolução</h2>
      <p class="explica">Cada vez que você envia um perfil.html novo, uma foto dos seus números fica guardada neste navegador.</p>
      ${mudou}
      <h3 style="margin-top:16px">Platinas por mês</h3>
      <p class="explica" style="margin-top:0">Mês do último troféu de cada jogo platinado (quase sempre é o mês da platina). Passe o mouse para ver os jogos.</p>
      ${colunas}
      <div class="dupla">${linha("platinas", "Platinas")}${linha("trofeus", "Troféus")}</div>
      <h3 style="margin-top:18px">Troféus ganhos por mês</h3>
      <p class="explica" style="margin-top:0">Quantos de cada tipo você ganhou em cada mês, comparando as atualizações. Passe o mouse para ver os números.</p>
      ${ganhos}`;
  })();
  const partes = [
    ["Platinados", R.platinas, "var(--s1)"], ["Em andamento", R.andamento, "var(--s2)"],
    ["Não começados", R.nao_comecados, "var(--s3)"], ["Implatináveis", R.implatinaveis, "var(--cinza)"],
  ];
  const soma = partes.reduce((a, p) => a + p[1], 0);
  document.getElementById("pilha").innerHTML = partes.filter(p => p[1] > 0).map(([nome, n, cor]) =>
    `<div style="flex:${n};background:${cor}" data-dica="<b>${nome}</b><br>${n} jogos (${fmt(100 * n / soma)}%)"></div>`).join("");
  document.getElementById("legenda").innerHTML = partes.map(([nome, n, cor]) =>
    `<span><span class="cor" style="background:${cor}"></span>${nome} <b>${n}</b> <span style="color:var(--texto2)">(${fmt(100 * n / soma)}%)</span></span>`).join("");

  // ---------- Quadros que abrem e fecham (lembra a escolha neste navegador) ----------
  document.getElementById("q-todos").textContent = `(${DADOS.todos.length})`;
  document.getElementById("q-implat").textContent = `(${DADOS.implatinaveis.length})`;
  grafico("c-perto", "Mais perto da platina", "Jogos que você já começou, pelo % de troféus.",
    DADOS.perto, j => j.progresso, j => `${fmt(j.progresso)}% · faltam ${j.total - j.obtidos}`, 100,
    [COLS.jogo, COLS.plat, COLS.trof, COLS.prog, COLS.dif, COLS.hp, COLS.perd]);

  grafico("c-melhores", "Melhores candidatos", "Jogos começados com o menor esforço que falta (barra menor = mais fácil).",
    DADOS.melhores, j => j.esforco, j => `esforço ${fmt(j.esforco)}`, null,
    [COLS.jogo, COLS.plat, COLS.prog, COLS.dif, COLS.hp, COLS.hr, COLS.esf]);

  grafico("c-cabem", `Cabem em ${DADOS.tempo} horas`, `Platinas com até ${DADOS.tempo} h restantes, das mais fáceis para as mais difíceis.`,
    DADOS.cabem, j => j.horas_restantes, j => `${fmt(j.horas_restantes, 1)} h`, DADOS.tempo,
    [COLS.jogo, COLS.plat, COLS.prog, COLS.dif, COLS.hr, COLS.esf]);

  grafico("c-comecar", "Melhores para começar", "Jogos que você ainda não abriu, pelo menor esforço total.",
    DADOS.comecar, j => j.esforco, j => `esforço ${fmt(j.esforco)}`, null,
    [COLS.jogo, COLS.plat, COLS.dif, COLS.hp, COLS.esf]);

  function desenharTodos() {
    const busca = document.getElementById("busca").value.trim().toLowerCase();
    const lista = DADOS.todos.filter(j => j.jogo.toLowerCase().includes(busca)).sort((a, b) => {
      const va = a[ordem.k], vb = b[ordem.k];
      if (va === null || va === "") return 1;
      if (vb === null || vb === "") return -1;
      return (typeof va === "string" ? va.localeCompare(vb, "pt-BR") : va - vb) * ordem.dir;
    });
    const alvo = document.getElementById("t-todos");
    alvo.innerHTML = tabelaHtml(lista, colTodos);
    const ths = alvo.querySelectorAll("th");
    ths.forEach((th, i) => {
      th.classList.add("ord");
      if (colTodos[i].k === ordem.k && colTodos[i].t === (ordem.t || colTodos[i].t)) th.textContent += ordem.dir > 0 ? " ▲" : " ▼";
      th.onclick = () => {
        ordem = { k: colTodos[i].k, t: colTodos[i].t, dir: ordem.k === colTodos[i].k && ordem.t === colTodos[i].t ? -ordem.dir : 1 };
        desenharTodos();
      };
    });
  }
  document.getElementById("busca").oninput = desenharTodos;
  desenharTodos();
  document.getElementById("t-implat").innerHTML = tabelaHtml(DADOS.implatinaveis, [
    { t: "Jogo", f: j => esc(j.jogo) }, COLS.plat, COLS.trof, { t: "Motivo", f: j => esc(j.observacao) },
  ]);
}

/* ======================================================================
   PLATINADOR WEB - a "casca" do site: envio do perfil, ajustes, obrigatórios,
   jogos sem dados e o que fica guardado no navegador (localStorage).
   Nada é enviado para servidor nenhum.
   ====================================================================== */
const CHAVES = { perfil: "platinador-web-perfil", config: "platinador-web-config", obrig: "platinador-web-obrigatorios",
                 manuais: "platinador-web-manuais", hist: "platinador-web-historico" };
const guardado = (chave, padrao) => { try { const t = localStorage.getItem(chave); return t ? JSON.parse(t) : padrao; } catch (e) { return padrao; } };
function guardar(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)); return true; }
  catch (e) { aviso("Não consegui guardar no navegador (modo anônimo ou memória cheia?). O painel funciona, mas some ao fechar.", "erro"); return false; }
}
const EXTRAS = Motor.lerCsv(window.EXTRAS_CSV || "");
const SERVIDORES = Motor.lerCsv(window.SERVIDORES_CSV || "");
let DADOS_ATUAIS = null;

// ---------- Avisos rápidos no topo ----------
function aviso(texto, tipo = "ok") {
  const caixa = document.getElementById("avisos");
  const div = document.createElement("div");
  div.className = "aviso " + tipo;
  div.innerHTML = `<span></span><button aria-label="Fechar">×</button>`;
  div.querySelector("span").innerHTML = texto;
  div.querySelector("button").onclick = () => div.remove();
  caixa.appendChild(div);
  if (tipo === "ok") setTimeout(() => div.remove(), 9000);
}

// ---------- Contas + desenho ----------
function recalcular() {
  const P = guardado(CHAVES.perfil, null);
  const temPerfil = !!(P && P.jogos && P.jogos.length);
  document.getElementById("tela-inicio").hidden = temPerfil;
  document.getElementById("tela-painel").hidden = !temPerfil;
  if (!temPerfil) return;
  const H = guardado(CHAVES.hist, { fotos: [], porJogo: {} });
  DADOS_ATUAIS = Motor.calcular({
    jogos: P.jogos, perfil: P.perfil, extras: EXTRAS, servidores: SERVIDORES,
    manuais: guardado(CHAVES.manuais, {}), obrigatorios: guardado(CHAVES.obrig, []),
    config: guardado(CHAVES.config, {}), fotos: H.fotos, porJogo: H.porJogo,
    hoje: Motor.isoLocal(new Date()), gerado: P.lido_em || "",
  });
  desenharPainel(DADOS_ATUAIS);
  desenharAvisoFixo(P);
  desenharAjustes();
}

// Avisos que ficam enquanto o problema existir (perfil incompleto, jogos sem dados)
function desenharAvisoFixo(P) {
  const partes = [];
  if (P.jogos.length === 100) partes.push(`<b>Só vieram 100 jogos.</b> Se você tem mais que isso, a página foi salva no tipo "Somente HTML" ou sem rolar a lista até o fim. Salve de novo no tipo <b>"Página da Web, completa"</b> e clique em Atualizar perfil.`);
  const n = DADOS_ATUAIS.sem_dados.length;
  if (n) partes.push(`<b>${n} jogo(s) sem dificuldade e horas</b> ficaram fora do ranking e do plano. <a href="#" data-abrir="semdados">Preencher agora</a> (leva 1 minuto por jogo, com o guia aberto).`);
  document.getElementById("aviso-fixo").innerHTML = partes.map(p => `<div class="festa aviso-fixo">${p}</div>`).join("");
}

// ---------- Ler o perfil.html enviado ----------
async function lerArquivo(arquivo) {
  if (!arquivo) return;
  if (/\.json$/i.test(arquivo.name)) return restaurarCopia(arquivo);
  if (!/\.html?$/i.test(arquivo.name)) { aviso(`"${esc(arquivo.name)}" não é uma página .html. Envie o perfil.html que você salvou com Ctrl+S.`, "erro"); return; }
  let lido;
  try {
    const texto = await arquivo.text();
    const doc = new DOMParser().parseFromString(texto, "text/html");   // só lê: nada da página é executado
    lido = Motor.lerPerfil(doc);
  } catch (e) {
    aviso("Não consegui ler esse arquivo. Salve a página de novo e tente outra vez.", "erro"); return;
  }
  if (!lido.jogos.length) {
    aviso(`Não achei nenhum jogo em "${esc(arquivo.name)}". Confira se é a página do <b>seu perfil</b> no PSNProfiles (psnprofiles.com/SEU_ID), salva com Ctrl+S.`, "erro");
    return;
  }
  const anterior = guardado(CHAVES.perfil, null);
  const idAntigo = anterior && anterior.perfil && anterior.perfil.psn_id, idNovo = lido.perfil.psn_id;
  if (idAntigo && idNovo && idAntigo.toLowerCase() !== idNovo.toLowerCase()) {
    if (!confirm(`Este perfil é de ${idNovo}, mas o painel guardado é de ${idAntigo}.\n\nTrocar para ${idNovo}? A evolução e os obrigatórios de ${idAntigo} serão apagados deste navegador.`)) return;
    localStorage.removeItem(CHAVES.hist); localStorage.removeItem(CHAVES.obrig);
  }
  const agora = new Date();
  guardar(CHAVES.perfil, { jogos: lido.jogos, perfil: lido.perfil,
    lido_em: agora.toLocaleDateString("pt-BR") + " " + agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) });
  const H = guardado(CHAVES.hist, { fotos: [], porJogo: {} });
  guardar(CHAVES.hist, Motor.registrarFoto(H.fotos, H.porJogo, lido.jogos, Motor.isoLocal(agora)));
  recalcular();
  const plat = lido.jogos.filter(j => j.tem_platina === "sim").length;
  aviso(`Perfil lido: <b>${lido.jogos.length} jogos</b>, ${plat} platinas${idNovo ? ` (${esc(idNovo)})` : ""}.`);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.getElementById("arquivo").addEventListener("change", e => { lerArquivo(e.target.files[0]); e.target.value = ""; });
document.getElementById("escolher").addEventListener("click", () => document.getElementById("arquivo").click());
// Arrastar e soltar o arquivo em qualquer lugar da página
["dragenter", "dragover"].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); document.body.classList.add("arrastando"); }));
["dragleave", "drop"].forEach(ev => document.addEventListener(ev, e => {
  e.preventDefault();
  if (ev === "dragleave" && e.relatedTarget) return;
  document.body.classList.remove("arrastando");
  if (ev === "drop" && e.dataTransfer.files.length) lerArquivo(e.dataTransfer.files[0]);
}));

// ---------- Ajustes ----------
const CAMPOS = [
  ["Plano e ranking", [
    ["horas_por_semana", "Horas por semana para jogar", "numero", 1, 100],
    ["semanas_do_plano", "Semanas que o plano mostra", "inteiro", 1, 52],
    ["tempo_livre_horas", "\"Cabem em X horas\": platinas com até", "numero", 1, 500, "h restantes"],
    ["priorizar_servidores", "Jogos com servidor perto de desligar entram primeiro", "simnao"],
  ]],
  ["Detalhes dos modos do plano", [
    ["principal_pct", "Principal + descanso: % das horas para o jogo principal", "numero", 5, 95, "%"],
    ["descanso_max_horas", "Principal + descanso: jogo de descanso tem até", "numero", 1, 200, "h restantes"],
    ["jogos_em_paralelo", "Em paralelo: quantos jogos ao mesmo tempo", "inteiro", 1, 10],
    ["rodizio_jogos", "Rodízio: quantos jogos se revezam", "inteiro", 1, 10],
    ["completar_com_outros", "Depois dos obrigatórios, o plano continua com os outros jogos", "simnao"],
  ]],
  ["Contas do ranking", [
    ["penalidade_online_pct", "Esforço a mais para jogo com troféus online", "numero", 0, 200, "%"],
    ["penalidade_perdiveis_pct", "Esforço a mais para jogo com troféus perdíveis", "numero", 0, 200, "%"],
    ["alerta_dias", "Servidor é \"urgente\" quando desliga em menos de", "inteiro", 1, 3650, "dias"],
  ]],
];
let abaAjustes = "config", buscaObrig = "", soMarcados = false, jogoForm = null;

function abrirAjustes(aba) {
  if (aba) abaAjustes = aba;
  const d = document.getElementById("d-ajustes");
  d.open = true;
  desenharAjustes();
  d.scrollIntoView({ behavior: "smooth", block: "start" });
}
document.addEventListener("click", e => {
  const a = e.target.closest("[data-abrir]");
  if (a) { e.preventDefault(); abrirAjustes(a.dataset.abrir); }
});

function desenharAjustes() {
  if (!DADOS_ATUAIS) return;
  const nSem = DADOS_ATUAIS.sem_dados.length, nObrig = guardado(CHAVES.obrig, []).length;
  const ABAS = [["config", "Plano e contas"], ["obrig", `Jogos obrigatórios${nObrig ? ` (${nObrig})` : ""}`],
                ["semdados", `Jogos sem dados${nSem ? ` (${nSem})` : ""}`], ["dados", "Seus dados"]];
  document.getElementById("abas-ajustes").innerHTML = ABAS.map(([id, t]) =>
    `<button data-aba="${id}" class="${id === abaAjustes ? "ativa" : ""}" aria-selected="${id === abaAjustes}">${t}</button>`).join("");
  document.querySelectorAll("#abas-ajustes button").forEach(b => b.onclick = () => { abaAjustes = b.dataset.aba; desenharAjustes(); });
  const alvo = document.getElementById("corpo-ajustes");
  ({ config: ajustesConfig, obrig: ajustesObrig, semdados: ajustesSemDados, dados: ajustesDados })[abaAjustes](alvo);
}

function ajustesConfig(alvo) {
  const C = Object.assign({}, Motor.CONFIG_PADRAO, guardado(CHAVES.config, {}));
  alvo.innerHTML = `<p class="explica">Mude o que quiser e clique em Salvar. O painel refaz as contas na hora.</p>` +
    CAMPOS.map(([grupo, campos]) => `<fieldset class="grupo"><legend>${grupo}</legend>` + campos.map(([k, rot, tipo, min, max, un]) =>
      tipo === "simnao"
        ? `<label class="campo caixa"><input type="checkbox" name="${k}" ${C[k] ? "checked" : ""}> ${rot}</label>`
        : `<label class="campo"><span>${rot}</span><span><input type="number" name="${k}" value="${C[k]}" min="${min}" max="${max}" step="${tipo === "inteiro" ? 1 : "any"}" inputmode="decimal"> ${un || ""}</span></label>`
    ).join("") + `</fieldset>`).join("") +
    `<div class="botoes"><button class="principal" id="salvar-config">Salvar</button><button id="padrao-config">Voltar ao padrão</button></div>`;
  alvo.querySelector("#salvar-config").onclick = () => {
    const novo = {};
    for (const [, campos] of CAMPOS) for (const [k, rot, tipo, min, max] of campos) {
      const el = alvo.querySelector(`[name=${k}]`);
      if (tipo === "simnao") { novo[k] = el.checked; continue; }
      const v = parseFloat(String(el.value).replace(",", "."));
      if (isNaN(v) || v < min || v > max || (tipo === "inteiro" && !Number.isInteger(v))) {
        aviso(`"${rot}": use um número ${tipo === "inteiro" ? "inteiro " : ""}de ${min} a ${max}.`, "erro"); el.focus(); return;
      }
      novo[k] = v;
    }
    guardar(CHAVES.config, novo); recalcular(); aviso("Ajustes salvos. O plano e o ranking foram refeitos.");
  };
  alvo.querySelector("#padrao-config").onclick = () => { localStorage.removeItem(CHAVES.config); recalcular(); aviso("Ajustes voltaram ao padrão."); };
}

function ajustesObrig(alvo) {
  const lista = DADOS_ATUAIS.escolhiveis;
  const contagem = {};
  lista.forEach(j => { contagem[j.jogo] = (contagem[j.jogo] || 0) + 1; });
  // Nome guardado: se o mesmo nome existe em 2 consoles, junta a plataforma (igual ao escolher_obrigatorios.py)
  const nomeDe = j => contagem[j.jogo] > 1 ? `${j.jogo} ${j.plataforma}` : j.jogo;
  const marcados = new Set(lista.filter(j => j.obrigatorio).map(nomeDe));
  alvo.innerHTML = `<p class="explica">Marque os jogos que você quer platinar de qualquer jeito. O plano coloca esses jogos primeiro, na melhor ordem, até platinar todos.</p>
    <div class="linha-busca"><input class="busca" id="busca-obrig" placeholder="Buscar jogo..." value="${esc(buscaObrig)}">
      <label class="caixa"><input type="checkbox" id="so-marcados" ${soMarcados ? "checked" : ""}> Mostrar só os marcados</label></div>
    <div class="tabela-wrap lista-obrig"><table><thead><tr><th></th><th>Jogo</th><th>Plataforma</th><th class="num">Progresso</th><th class="num">Horas restantes</th><th class="num">Dificuldade</th></tr></thead><tbody id="linhas-obrig"></tbody></table></div>
    <div class="botoes"><button class="principal" id="salvar-obrig">Salvar obrigatórios</button><button id="limpar-obrig">Desmarcar todos</button><span class="explica" id="qtd-obrig"></span></div>`;
  const corpo = alvo.querySelector("#linhas-obrig");
  const contar = () => alvo.querySelector("#qtd-obrig").textContent = `${marcados.size} marcado(s)`;
  function linhas() {
    const b = Motor.simplificar(buscaObrig);
    const vis = lista.filter(j => (!b || Motor.simplificar(j.jogo).includes(b)) && (!soMarcados || marcados.has(nomeDe(j))));
    corpo.innerHTML = vis.length ? vis.map(j => `<tr><td><input type="checkbox" data-nome="${esc(nomeDe(j))}" ${marcados.has(nomeDe(j)) ? "checked" : ""} aria-label="Obrigatório: ${esc(j.jogo)}"></td>
      <td>${esc(j.jogo)}</td><td>${esc(j.plataforma)}</td><td class="num">${fmt(j.progresso)}%</td>
      <td class="num">${j.horas_restantes === null ? "?" : fmt(j.horas_restantes, 1) + " h"}</td><td class="num">${fmt(j.dificuldade, 1)}</td></tr>`).join("")
      : `<tr><td colspan="6" class="vazio">Nenhum jogo encontrado.</td></tr>`;
    corpo.querySelectorAll("input").forEach(c => c.onchange = () => { c.checked ? marcados.add(c.dataset.nome) : marcados.delete(c.dataset.nome); contar(); });
    contar();
  }
  // clicar em qualquer parte da linha marca a caixinha
  corpo.addEventListener("click", e => { if (e.target.tagName !== "INPUT" && e.target.closest("tr")) { const c = e.target.closest("tr").querySelector("input"); if (c) { c.checked = !c.checked; c.onchange(); } } });
  alvo.querySelector("#busca-obrig").oninput = e => { buscaObrig = e.target.value; linhas(); };
  alvo.querySelector("#so-marcados").onchange = e => { soMarcados = e.target.checked; linhas(); };
  alvo.querySelector("#salvar-obrig").onclick = () => {
    guardar(CHAVES.obrig, Array.from(marcados).sort((a, b) => a.localeCompare(b, "pt-BR")));
    recalcular(); aviso(marcados.size ? `${marcados.size} jogo(s) obrigatório(s) salvos. Veja o plano lá em cima.` : "Obrigatórios desmarcados.");
  };
  alvo.querySelector("#limpar-obrig").onclick = () => { marcados.clear(); linhas(); };
  linhas();
}

const linkSeguro = u => /^https?:\/\/[^\s"'<>]+$/i.test(String(u || "").trim()) ? String(u).trim() : "";

function ajustesSemDados(alvo) {
  const sem = DADOS_ATUAIS.sem_dados, manuais = guardado(CHAVES.manuais, {});
  const feitos = Object.keys(manuais).sort((a, b) => a.localeCompare(b, "pt-BR"));
  const nomes = sem.map(j => j.jogo_original).filter((n, i, a) => a.indexOf(n) === i);
  if (!jogoForm || !(nomes.includes(jogoForm) || manuais[jogoForm])) jogoForm = nomes[0] || null;
  const item = (n, feito) => `<button class="item-jogo${n === jogoForm ? " ativa" : ""}" data-jogo="${esc(n)}">${feito ? "✓ " : ""}${esc(n)}</button>`;
  const m = manuais[jogoForm] || {};
  const busca = jogoForm ? "https://www.google.com/search?q=" + encodeURIComponent(`${jogoForm} trophy guide`) : "#";
  alvo.innerHTML = `<p class="explica">Para entrar no ranking e no plano, cada jogo precisa de dificuldade e horas até a platina. O Platinador já conhece muitos jogos; os que faltam você preenche aqui. Escolha um jogo, clique em <b>Buscar guia</b>, veja a dificuldade (x/10) e o tempo da platina e clique em <b>Guardar</b>. Fica salvo só neste navegador.</p>
    <div class="form-jogos">
      <div class="lista-jogos">${nomes.length ? `<div class="rotulo">Faltando (${nomes.length})</div>` + nomes.map(n => item(n, false)).join("") : `<p class="vazio">Nenhum jogo faltando. 🎉</p>`}
        ${feitos.length ? `<div class="rotulo">Preenchidos por você (${feitos.length})</div>` + feitos.map(n => item(n, true)).join("") : ""}</div>
      ${jogoForm ? `<div class="form-jogo">
        <h3>${esc(jogoForm)}</h3>
        <p><a class="botao-link" href="${esc(busca)}" target="_blank" rel="noopener">Buscar guia ↗</a></p>
        <label class="campo"><span>Dificuldade (1 a 10)</span><input name="dificuldade" type="number" min="1" max="10" step="any" value="${esc(m.dificuldade ?? "")}"></label>
        <label class="campo"><span>Horas até a platina, mínimo</span><input name="horas_min" type="number" min="0" step="1" value="${esc(m.horas_min ?? "")}"></label>
        <label class="campo"><span>Horas, máximo (pode repetir o mínimo)</span><input name="horas_max" type="number" min="0" step="1" value="${esc(m.horas_max ?? "")}"></label>
        <label class="campo"><span>Troféus perdíveis (se souber)</span><input name="perdiveis" type="number" min="0" step="1" value="${esc(m.perdiveis ?? "")}"></label>
        <label class="campo caixa"><input name="online" type="checkbox" ${String(m.observacao || "").includes("online") ? "checked" : ""}> Tem troféus online</label>
        <label class="campo caixa"><input name="implat" type="checkbox" ${m.status === "implatinavel" ? "checked" : ""}> Implatinável (sem platina ou impossível)</label>
        <label class="campo"><span>Link do guia (opcional)</span><input name="link" type="url" placeholder="https://..." value="${esc(m.link_guia || "")}"></label>
        <div class="botoes"><button class="principal" id="guardar-jogo">Guardar</button>${manuais[jogoForm] ? `<button id="apagar-jogo">Apagar o que preenchi</button>` : ""}</div>
      </div>` : ""}
    </div>`;
  alvo.querySelectorAll(".item-jogo").forEach(b => b.onclick = () => { jogoForm = b.dataset.jogo; ajustesSemDados(alvo); });
  if (!jogoForm) return;
  const val = n => { const t = String(alvo.querySelector(`[name=${n}]`).value).trim().replace(",", "."); return t === "" ? null : parseFloat(t); };
  alvo.querySelector("#guardar-jogo").onclick = () => {
    const implat = alvo.querySelector("[name=implat]").checked;
    const dif = val("dificuldade"), hmin = val("horas_min"), hmax = val("horas_max"), perd = val("perdiveis");
    if ([dif, hmin, hmax, perd].some(v => v !== null && isNaN(v))) { aviso("Use só números (ex.: 4 ou 4,5).", "erro"); return; }
    if (!implat) {
      if (dif === null || hmin === null) { aviso("Preencha pelo menos a dificuldade e as horas mínimas.", "erro"); return; }
      if (dif < 1 || dif > 10) { aviso("A dificuldade vai de 1 a 10.", "erro"); return; }
    }
    const link = alvo.querySelector("[name=link]").value.trim();
    if (link && !linkSeguro(link)) { aviso("O link do guia precisa começar com https://", "erro"); return; }
    manuais[jogoForm] = {
      dificuldade: dif, horas_min: hmin === null ? null : Math.round(hmin),
      horas_max: hmin === null ? null : Math.round(hmax ?? hmin), perdiveis: perd === null ? null : Math.round(perd),
      observacao: alvo.querySelector("[name=online]").checked ? "online" : "", status: implat ? "implatinavel" : "",
      link_guia: linkSeguro(link), fonte: "Manual",
    };
    guardar(CHAVES.manuais, manuais);
    const proximo = nomes.find(n => n !== jogoForm && !manuais[n]);
    const nome = jogoForm;
    jogoForm = proximo || jogoForm;
    recalcular();
    aviso(`${esc(nome)} guardado.${proximo ? " Próximo da lista já aberto." : ""}`);
  };
  const apagar = alvo.querySelector("#apagar-jogo");
  if (apagar) apagar.onclick = () => { delete manuais[jogoForm]; guardar(CHAVES.manuais, manuais); recalcular(); };
}

function ajustesDados(alvo) {
  const P = guardado(CHAVES.perfil, {}), H = guardado(CHAVES.hist, { fotos: [] });
  alvo.innerHTML = `<p class="explica">Tudo fica guardado <b>só neste navegador</b>, neste aparelho. Ninguém mais vê os seus jogos, nem o dono do site.
    Para levar para outro navegador ou celular, baixe uma cópia e restaure lá.</p>
    <ul class="explica"><li>Perfil: ${esc((P.perfil || {}).psn_id || "?")}, ${(P.jogos || []).length} jogos, lido em ${esc(P.lido_em || "?")}</li>
      <li>Evolução: ${H.fotos.length} foto(s) guardada(s)</li></ul>
    <div class="botoes"><button id="baixar-copia">Baixar cópia dos meus dados</button><button id="restaurar">Restaurar uma cópia</button>
      <button class="perigo" id="apagar-tudo">Apagar meus dados deste navegador</button></div>
    <input type="file" id="arquivo-copia" accept=".json,application/json" hidden>`;
  alvo.querySelector("#baixar-copia").onclick = () => {
    const copia = { platinador_web: 1, salvo_em: new Date().toISOString() };
    Object.entries(CHAVES).forEach(([k, chave]) => { copia[k] = guardado(chave, null); });
    const blob = new Blob([JSON.stringify(copia)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `platinador-${((P.perfil || {}).psn_id || "dados").replace(/[^\w-]/g, "")}-${Motor.isoLocal(new Date())}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  alvo.querySelector("#restaurar").onclick = () => alvo.querySelector("#arquivo-copia").click();
  alvo.querySelector("#arquivo-copia").onchange = e => { restaurarCopia(e.target.files[0]); e.target.value = ""; };
  alvo.querySelector("#apagar-tudo").onclick = () => {
    if (!confirm("Apagar o seu perfil, ajustes, obrigatórios, jogos preenchidos e a evolução deste navegador?")) return;
    Object.values(CHAVES).forEach(c => localStorage.removeItem(c));
    DADOS_ATUAIS = null; recalcular(); aviso("Pronto: seus dados foram apagados deste navegador.");
  };
}

async function restaurarCopia(arquivo) {
  if (!arquivo) return;
  try {
    const copia = JSON.parse(await arquivo.text());
    if (!copia || copia.platinador_web !== 1 || !copia.perfil || !Array.isArray(copia.perfil.jogos)) throw new Error("formato");
    Object.entries(CHAVES).forEach(([k, chave]) => { if (copia[k] !== null && copia[k] !== undefined) guardar(chave, copia[k]); else localStorage.removeItem(chave); });
    recalcular(); aviso("Cópia restaurada.");
  } catch (e) { aviso("Esse arquivo não é uma cópia do Platinador.", "erro"); }
}

// Fecha/abre o quadro de ajustes lembrando a escolha
recalcular();
