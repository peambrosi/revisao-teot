import * as L from './logic.js';
import * as S from './store.js';
import { telaAnalise, graficoTema, ui as an } from './analise.js';

const tela = document.getElementById('tela'), menu = document.getElementById('menu'), aviso = document.getElementById('aviso');
let logado = false, dados = null, busca = '', filtro = 'todos', previa = null, proj = null;
let aberto = null, abertoA = null, editando = null, dataAula = null;   // o que está expandido
const qtd = {}, nota = {};                                              // quantidade e acertos em ajuste, por cartão

const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const br = d => d ? d.split('-').reverse().join('/') : '—';
const curta = d => br(d).slice(0, 5);
const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const semana = d => SEMANA[new Date(d + 'T00:00:00Z').getUTCDay()];
const pc = p => p == null ? '—' : Math.round(p * 100) + '%';
const cor = p => p == null ? '' : p < .6 ? 'r' : p < .75 ? 'y' : 'g';
const taxa = r => r.acertos / (r.acertos + r.erros);
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const inteiro = v => /^\d{1,4}$/.test(String(v).trim()) ? +v : null;
const falha = e => avisar('Erro ao salvar: ' + (e.code || e.message));

let desfazerId = null;
function avisar(texto, id = null, ms = 6000) {
  desfazerId = id;
  aviso.innerHTML = `<span>${esc(texto)}</span>${id ? ' <button class="t" data-desfazer>Desfazer</button>' : ''}`;
  aviso.hidden = false; clearTimeout(avisar.h); if (ms) avisar.h = setTimeout(() => aviso.hidden = true, ms);
}
aviso.addEventListener('click', e => { if (e.target.closest('[data-desfazer]') && desfazerId) { corrigir(desfazerId, { anulado: true }); avisar('Desfeito.'); } });

function registrar(o) { const r = { id: novoId(), criadoEm: Date.now(), data: L.hoje(), ...o }; S.gravar(r, falha); return r; }
const corrigir = (alvo, o) => registrar({ tipo: 'correcao', alvo, ...o });
const contexto = () => {
  const cfg = L.config(dados.ajustes || {}), cron = dados.cronograma;
  return { cfg, cron, regs: dados.regs, ef: L.efetivos(dados.regs), est: L.estados(dados.regs, cfg), dia: L.hoje() };
};

// "Tenho mais tempo" fica guardado no aparelho até o fim do dia.
let mais = { dia: '', ids: [], misto: 0 };
try { mais = JSON.parse(localStorage.getItem('mais')) || mais; } catch { /* sem armazenamento */ }
const doMais = dia => mais.dia === dia ? mais : (mais = { dia, ids: [], misto: 0 });
const guardarMais = () => { try { localStorage.setItem('mais', JSON.stringify(mais)); } catch { /* idem */ } };

function filaDeHoje(c) {
  const m = doMais(c.dia), f = L.montarDia({ ...c, extraIds: m.ids });
  const mistoFeito = c.ef.filter(r => r.tipo === 'misto' && r.data === c.dia).reduce((t, r) => t + r.acertos + r.erros, 0);
  if (!f.adiado) f.misto = Math.max(f.misto, m.misto - mistoFeito);
  f.mistoFeito = mistoFeito;
  f.restam = f.itens.reduce((t, i) => t + i.q, 0) + f.misto;
  return f;
}

/* ---------- peças ---------- */
// Pergunta "quantas acertou?". Até 25 questões: um toque salva. Acima disso: barra.
function placar(k, padrao) {
  const q = qtd[k] ?? padrao;
  const quant = `<div class="passo"><span>Fiz</span><button class="t" data-ac="menos" data-id="${k}" data-q="${q}" aria-label="uma questão a menos">−</button><b>${q}</b><button class="t" data-ac="maisUma" data-id="${k}" data-q="${q}" aria-label="uma questão a mais">+</button><span>questões</span></div>`;
  if (q <= 25) return `<div class="perg">Quantas acertou?</div><div class="grade">${[...Array(q + 1)].map((_, n) =>
    `<button data-ac="acertei" data-id="${k}" data-n="${n}" data-q="${q}" aria-label="${n} acertos de ${q}">${n}</button>`).join('')}</div>${quant}`;
  const n = Math.min(q, nota[k] ?? Math.round(q * .7));
  return `<div class="perg">Quantas acertou? <b data-mostra="${k}">${n}</b></div><input type="range" min="0" max="${q}" value="${n}" data-barra="${k}" aria-label="acertos">
  ${quant}<button class="p larg" data-ac="acertei" data-id="${k}" data-n="${n}" data-q="${q}" data-salvar="${k}">Salvar ${n} de ${q}</button>`;
}

function escolherData(a, marca) {   // marca: registro existente, ao corrigir a data
  const dia = L.hoje(), ontem = L.soma(dia, -1);
  const op = [a.data <= dia ? [a.data, `No dia previsto (${curta(a.data)})`] : null, [ontem, 'Ontem'], [dia, 'Hoje']].filter((o, i, l) => o && l.findIndex(x => x && x[0] === o[0]) === i);
  return `<div class="perg">Quando você assistiu?</div><div class="opcoes">${op.map(([d, t]) => `<button data-ac="aulaEm" data-id="${a.n}" data-d="${d}" data-m="${marca?.id || ''}">${t}</button>`).join('')}</div>
  <div class="linha"><input class="cresce" type="date" data-k="da${a.n}" value="${marca?.data || ''}" min="2026-12-01" max="${dia}" aria-label="outra data"><button data-ac="aulaEm" data-id="${a.n}" data-m="${marca?.id || ''}">Usar esta data</button></div>`;
}
const aulaPendente = a => `<div class="card"><button class="topo" data-ac="abrirData" data-id="${a.n}"><span class="cresce"><b>${esc(a.nome)}</b><span class="mut">prevista para ${curta(a.data)}</span></span><span class="seta">${dataAula === a.n ? '−' : '+'}</span></button>${dataAula === a.n ? escolherData(a) : ''}</div>`;

function linhaLanc(r) {
  const nome = r.tipo === 'bloco' ? dados.cronograma.aulas.find(a => a.n === r.aulaId)?.nome : r.tipo === 'misto' ? 'Questões mistas' : `${r.categoria} · ${r.nome}`;
  const t = r.acertos + r.erros;
  if (editando !== r.id) return `<div class="card linha"><div class="cresce">${esc(nome)}<div class="mut">${br(r.data)} · ${r.acertos} de ${t} · <span class="${cor(taxa(r))}">${pc(taxa(r))}</span></div></div><button class="t" data-ac="editar" data-id="${r.id}">Editar</button></div>`;
  return `<div class="card"><b>${esc(nome)}</b><div class="linha num"><input type="number" inputmode="numeric" data-k="xa" value="${r.acertos}" aria-label="acertos"><span>acertos de</span><input type="number" inputmode="numeric" data-k="xt" value="${t}" aria-label="total de questões"></div>
    <label>Data<input type="date" data-k="xd" value="${r.data}" max="${L.hoje()}"></label>
    <div class="linha"><button class="p t" data-ac="salvarEdicao" data-id="${r.id}">Salvar</button><button class="t" data-ac="cancelar">Cancelar</button><button class="t r" data-ac="excluir" data-id="${r.id}">Excluir</button></div></div>`;
}

/* ---------- provas do cronograma ---------- */
const chave = e => e.data + ' ' + e.texto;
function provaDe(e) {
  const m = e.texto.match(/^(TARO|TEOT) (\d{4})$/);
  if (m) return { categoria: m[1], nome: m[2] };
  const mod = e.texto.replace(/^simulado\s*/i, '');
  return mod ? { categoria: 'Simulado de módulo', nome: mod } : { categoria: 'Simulado final', nome: curta(e.data) };
}
const provasAbertas = c => c.cron.eventos.filter(e => ['simulado', 'antiga'].includes(e.tipo) && e.data <= c.dia && !c.ef.some(r => r.tipo === 'prova' && r.evento === chave(e)));
function cartaoProva(e, c) {
  const p = provaDe(e), k = 'p' + e.data, ant = c.ef.filter(r => r.tipo === 'prova' && r.categoria === p.categoria).pop();
  return `<div class="card"><b>${esc(p.categoria)} · ${esc(p.nome)}</b><div class="mut">${br(e.data)}</div><div class="perg">Quanto você fez?</div>
  <div class="linha num"><input type="number" inputmode="numeric" data-k="${k}a" placeholder="acertos" aria-label="acertos"><span>de</span><input type="number" inputmode="numeric" data-k="${k}t" value="${ant ? ant.acertos + ant.erros : 100}" aria-label="total de questões"><button class="p" data-ac="provaEvento" data-id="${e.data}">Salvar</button></div></div>`;
}

/* ---------- telas ---------- */
function tHoje() {
  const c = contexto(), { cron, est, dia, ef, cfg } = c, f = filaDeHoje(c);
  const evs = cron.eventos.filter(e => e.data === dia && !['simulado', 'antiga'].includes(e.tipo));
  const doDia = cron.aulas.filter(a => a.data === dia), pend = cron.aulas.filter(a => a.data < dia && !est[a.n]);
  const prox = cron.aulas.filter(a => a.data > dia).sort((a, b) => a.data.localeCompare(b.data))[0];
  const provas = provasAbertas(c), deHoje = provas.filter(e => e.data === dia), antigas = provas.filter(e => e.data < dia);
  const lanc = ef.filter(r => ['bloco', 'misto'].includes(r.tipo) && r.data === dia);
  const adiou = ef.find(r => r.tipo === 'adiar' && r.data === dia);

  const cartoes = f.itens.map(i => ({ k: String(i.aula.n), nome: i.aula.nome, sub: `${i.aula.modulo} · ${i.s.pct == null ? 'primeira revisão' : `último resultado <span class="${cor(i.s.pct)}">${pc(i.s.pct)}</span>`}`, q: i.q, reler: i.s.reler }));
  if (f.misto) cartoes.push({ k: 'misto', nome: 'Questões mistas', sub: 'De qualquer assunto já estudado. Não altera o desempenho dos assuntos.', q: f.misto });
  const atual = cartoes.find(x => x.k === aberto) || cartoes[0];
  const tot = f.feitoHoje + f.restam, ac = lanc.reduce((t, r) => t + r.acertos, 0);

  return `<h1>${semana(dia)}, ${curta(dia)}</h1>
  ${tot ? `<div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="${tot}" aria-valuenow="${f.feitoHoje}"><i style="width:${f.feitoHoje / tot * 100}%"></i></div><div class="mut">${f.feitoHoje} de ${tot} questões feitas</div>` : ''}
  ${evs.map(e => `<div class="card"><b>${esc(e.texto)}</b></div>`).join('')}
  <h2>Aula de hoje</h2>
  ${doDia.map(a => `<div class="card linha"><div class="cresce"><b>${esc(a.nome)}</b><div class="mut">${esc(a.modulo)}</div></div>${est[a.n] ? '<b class="g">Feita</b>' : `<button class="p" data-ac="aulaEm" data-id="${a.n}" data-d="${dia}" data-m="">Já assisti</button>`}</div>`).join('')
    || `<div class="card mut">Sem aula hoje.${prox ? ` Próxima: ${esc(prox.nome)}, ${curta(prox.data)}.` : ''}</div>`}
  ${deHoje.length ? `<h2>Prova de hoje</h2>${deHoje.map(e => cartaoProva(e, c)).join('')}` : ''}
  <h2>Revisões${cartoes.length ? ` · faltam ${cartoes.length}` : ''}</h2>
  ${f.adiado ? `<div class="card linha"><span class="cresce">Revisões movidas para amanhã.</span><button class="t" data-ac="anular" data-id="${adiou.id}">Desfazer</button></div>` : ''}
  ${f.retomada && f.guardados.length ? `<div class="card linha"><span class="cresce">Atraso dividido: ${f.guardados.length} assuntos guardados para os próximos dias, até ${curta(L.soma(f.retomada.data, 6))}.</span><button class="t" data-ac="anular" data-id="${f.retomada.id}">Cancelar divisão</button></div>` : ''}
  ${atual ? `<div class="card foco"><div class="tit">${esc(atual.nome)}</div><div class="mut">${atual.sub}</div>${atual.reler ? '<div class="r">Releia a teoria antes.</div>' : ''}<div class="faca">Faça <b>${atual.q} questões</b></div>${placar(atual.k, atual.q)}</div>` : ''}
  ${cartoes.filter(x => x !== atual).map(x => `<button class="card topo" data-ac="abrir" data-id="${x.k}"><span class="cresce"><b>${esc(x.nome)}</b></span><span class="mut">${x.q} questões</span></button>`).join('')}
  ${!f.adiado && !cartoes.length ? `<div class="card">${f.feitoHoje ? `<b class="g">Revisões de hoje concluídas.</b> ${f.feitoHoje} questões, ${pc(ac / f.feitoHoje)} de acerto.` : 'Nenhuma revisão hoje.'}</div>` : ''}
  ${f.adiado ? '' : `<div class="linha"><button class="cresce" data-ac="mais">Tenho mais tempo</button>${f.itens.length ? '<button class="cresce" data-ac="adiar">Hoje não consigo</button>' : ''}</div>
  ${f.restam > cfg.metaMax && !f.guardados.length && f.itens.length > 1 && dia < L.VESP_INI ? '<button class="larg esp" data-ac="retomar">Muito atraso: dividir em até 7 dias</button>' : ''}`}
  ${antigas.length ? `<details class="card" data-d="provas"><summary><b>Provas sem resultado (${antigas.length})</b></summary>${antigas.map(e => cartaoProva(e, c)).join('')}</details>` : ''}
  ${pend.length ? `<details class="card" data-d="pend"><summary><b>Aulas pendentes (${pend.length})</b></summary>${pend.length > 1 ? '<button class="larg esp" data-ac="todasNaData">Assisti todas nos dias previstos</button>' : ''}${pend.map(aulaPendente).join('')}</details>` : ''}
  ${lanc.length ? `<details class="card" data-d="lanc"><summary><b>Feitas hoje (${lanc.length})</b></summary>${lanc.map(linhaLanc).join('')}</details>` : ''}`;
}

const sem = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function listaAssuntos() {
  const { cron, est, ef, dia } = contexto();
  const lista = cron.aulas.filter(a => sem(a.nome + ' ' + a.modulo).includes(sem(busca)) && (filtro === 'todos' || (filtro === 'fracos' ? est[a.n]?.pct < .75 : !est[a.n])));
  return `<div class="mut">${lista.length} ${lista.length === 1 ? 'assunto' : 'assuntos'}</div>${lista.map(a => {
    const s = est[a.n], on = abertoA === a.n;
    const cab = `<button class="topo" data-ac="abrirA" data-id="${a.n}" aria-expanded="${on}"><span class="cresce"><b>${esc(a.nome)}</b><span class="mut">${esc(a.modulo)} · ${!s ? `aula em ${curta(a.data)}` : `próxima revisão ${curta([L.soma(s.ultima || s.feita, s.intervalo), dia].sort()[1])}`}</span></span><b class="${cor(s?.pct)}">${s ? pc(s.pct) : ''}</b></button>`;
    if (!on) return `<div class="card">${cab}</div>`;
    if (!s) return `<div class="card">${cab}${escolherData(a)}</div>`;
    const marca = ef.find(r => r.tipo === 'aula' && r.aulaId === a.n), hist = ef.filter(r => r.tipo === 'bloco' && r.aulaId === a.n);
    return `<div class="card">${cab}${placar(String(a.n), s.questoes)}${graficoTema(s.blocos)}
      <div class="linha esp"><span class="cresce mut">Aula assistida em ${br(marca.data)}</span><button class="t" data-ac="abrirData" data-id="${a.n}">Mudar data</button>${hist.length ? '' : `<button class="t" data-ac="anular" data-id="${marca.id}">Desmarcar</button>`}</div>
      ${dataAula === a.n ? escolherData(a, marca) : ''}${[...hist].reverse().map(linhaLanc).join('')}</div>`;
  }).join('')}`;
}
const tAssuntos = () => `<h1>Assuntos</h1><input class="larg" type="search" placeholder="Buscar assunto" data-k="busca" value="${esc(busca)}">
  <div class="linha esp">${[['todos', 'Todos'], ['fracos', 'Abaixo de 75%'], ['pend', 'Aula pendente']].map(([k, t]) => `<button class="t ${filtro === k ? 'p' : ''}" data-ac="filtrar" data-id="${k}" aria-pressed="${filtro === k}">${t}</button>`).join('')}</div><div id="lista">${listaAssuntos()}</div>`;

function grafico(pontos) { // [{rotulo, p}]
  if (!pontos.length) return '<div class="mut">Sem dados.</div>';
  const W = 360, H = 190, x = i => 40 + (pontos.length === 1 ? 155 : i * 305 / (pontos.length - 1)), y = p => 160 - p * 145;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução do percentual de acertos">
  ${[0, .25, .5, .75, 1].map(v => `<line x1="40" x2="350" y1="${y(v)}" y2="${y(v)}" stroke="var(--bd)"/><text x="0" y="${y(v) + 4}">${v * 100}%</text>`).join('')}
  <polyline fill="none" stroke="var(--ac)" stroke-width="2.5" points="${pontos.map((p, i) => x(i) + ',' + y(p.p)).join(' ')}"/>
  ${pontos.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.p)}" r="4.5" fill="var(--ac)"><title>${esc(p.rotulo)}: ${pc(p.p)}</title></circle>${pontos.length <= 8 ? `<text x="${x(i)}" y="${y(p.p) - 9}" text-anchor="middle">${pc(p.p)}</text>` : ''}`).join('')}
  <text x="40" y="184">${esc(pontos[0].rotulo)}</text>${pontos.length > 1 ? `<text x="350" y="184" text-anchor="end">${esc(pontos.at(-1).rotulo)}</text>` : ''}</svg>`;
}

const TIPOS = ['Simulado de módulo', 'Simulado final', 'TARO', 'TEOT'];
function tProvas() {
  const c = contexto(), ps = c.ef.filter(r => r.tipo === 'prova'), abertas = provasAbertas(c);
  const media = l => l.reduce((s, r) => s + taxa(r), 0) / l.length, ord = [...ps].sort((a, b) => taxa(a) - taxa(b));
  const prox = c.cron.eventos.find(e => ['simulado', 'antiga'].includes(e.tipo) && e.data > c.dia);
  const res = (t, r) => `<div><span class="mut">${t}</span><b class="${cor(taxa(r))}">${pc(taxa(r))}</b><span class="mut">${esc(r.categoria)} ${esc(r.nome)}</span></div>`;
  return `<h1>Simulados e provas</h1>
  ${abertas.map(e => cartaoProva(e, c)).join('')}
  ${prox ? `<div class="card mut">Próxima: ${esc(provaDe(prox).categoria)} ${esc(provaDe(prox).nome)}, ${br(prox.data)}.</div>` : ''}
  <details class="card" data-d="outra"><summary><b>Lançar outra prova</b></summary>
  <label>Tipo<select data-k="pt">${TIPOS.map(t => `<option>${t}</option>`).join('')}</select></label>
  <label>Ano ou módulo<input data-k="pn" placeholder="ex.: 2019"></label>
  <label>Data<input type="date" data-k="pd" value="${c.dia}" max="${c.dia}"></label>
  <div class="linha num"><input type="number" inputmode="numeric" placeholder="acertos" data-k="pa" aria-label="acertos"><span>de</span><input type="number" inputmode="numeric" value="100" data-k="ptot" aria-label="total de questões"><button class="p" data-ac="prova">Salvar</button></div></details>
  ${ps.length ? `<div class="card trio">${res('Última', ps.at(-1))}${res('Melhor', ord.at(-1))}${res('Pior', ord[0])}</div>
  <h2>Evolução</h2>${TIPOS.map(t => { const l = ps.filter(r => r.categoria === t); return l.length ? `<div class="card"><b>${t}</b> · média ${pc(media(l))}${grafico(l.map(r => ({ rotulo: r.nome, p: taxa(r) })))}</div>` : ''; }).join('')}
  <h2>Histórico</h2>${[...ps].reverse().map(linhaLanc).join('')}` : ''}`;
}

const tProgresso = () => telaAnalise(contexto());

function tImportar() {
  return `<h1>Importar cronograma</h1><div class="card"><p>Selecione o arquivo <b>cronograma.json</b>.</p><input type="file" accept=".json,application/json" data-arq="cron" aria-label="arquivo do cronograma"></div>
  ${previa ? `<div class="card"><b>${previa.aulas.length} aulas · ${previa.eventos.length} eventos</b><div class="${previa.ok ? 'g' : 'r'}">${previa.ok ? 'Aulas 1 a 201 sem lacunas.' : 'Faltam ou sobram aulas. Confira o arquivo.'}</div>
  <p><button class="p larg" data-ac="confirmarCron" ${previa.ok ? '' : 'disabled'}>Conferi. Salvar.</button></p>
  <div class="rolar"><table><tr><th>Nº</th><th>Data</th><th>Assunto / evento</th></tr>${previa.aulas.map(a => `<tr><td>${a.n}</td><td>${br(a.data)}</td><td>${esc(a.nome)}<div class="mut">${esc(a.modulo)}</div></td></tr>`).join('')}${previa.eventos.map(e => `<tr><td>—</td><td>${br(e.data)}</td><td>${esc(e.texto)}</td></tr>`).join('')}</table></div></div>` : ''}`;
}

const NOMES = { nova: 'Sem revisão ainda', f0: 'Abaixo de 60%', f60: '60 a 74%', f75: '75 a 84%', f85: '85% ou mais', topo: '2 últimos blocos ≥85%' };
function tAjustes() {
  const { cfg, ef } = contexto(), z = ef.find(r => r.tipo === 'zerar');
  return `<h1>Ajustes</h1><div class="card"><b>Backup</b><p><button data-ac="exportar">Baixar backup</button></p><label>Restaurar backup<input type="file" accept=".json" data-arq="backup"></label></div>
  <details class="card" data-d="cfg"><summary><b>Metas e intervalos</b></summary>
  ${[['metaMin', 'Mínimo de questões por dia'], ['metaMax', 'Máximo desejado por dia'], ['extra', 'Questões por toque em "Tenho mais tempo"'], ['premissa', '% de acerto suposto na projeção']].map(([k, r]) => `<label>${r}<input type="number" inputmode="numeric" data-k="${k}" value="${cfg[k]}"></label>`).join('')}
  <table><tr><th>Desempenho</th><th>Dias</th><th>Questões</th></tr>${Object.entries(NOMES).map(([k, n]) => `<tr><td>${n}</td><td><input type="number" inputmode="numeric" data-k="${k}-dias" value="${cfg.faixas[k].dias}" aria-label="dias, ${n}"></td><td><input type="number" inputmode="numeric" data-k="${k}-q" value="${cfg.faixas[k].q}" aria-label="questões, ${n}"></td></tr>`).join('')}</table>
  <p><button class="p" data-ac="salvarAjustes">Salvar</button> <button data-ac="padrao">Restaurar padrão</button></p></details>
  <div class="card"><b>Projeção de carga até a prova</b><div class="mut">Só revisões, sem questões mistas. Supõe aulas feitas na data e ${cfg.premissa}% nos assuntos sem histórico.</div><p><button data-ac="projetar">Calcular</button></p>
  ${proj ? `<div class="rolar"><table><tr><th>Semana de</th><th>Questões</th><th>Média/dia</th></tr>${proj.map(s => `<tr><td>${br(s.inicio)}</td><td>${s.q}</td><td class="${s.q / s.dias > cfg.metaMax ? 'r' : ''}">${Math.round(s.q / s.dias)}</td></tr>`).join('')}</table></div>` : ''}</div>
  <div class="card"><b>Zerar estudo</b><p class="mut">Recomeça do zero: aulas feitas, revisões, questões mistas e provas. Mantém o cronograma e os ajustes.</p>
  ${z ? `<div class="linha esp"><span class="cresce">Zerado em ${br(z.data)}.</span><button class="t" data-ac="desfazerZerar" data-id="${z.id}">Recuperar o estudo anterior</button></div>` : ''}<button class="r" data-ac="zerar">Zerar todo o estudo</button></div>
  <div class="card"><p><a href="#importar">Importar outro cronograma</a></p><button data-ac="sair">Sair</button></div>`;
}

/* ---------- desenho ---------- */
function desenhar() {
  const rota = location.hash.slice(1) || 'hoje';
  if (!S.configurado) return void (tela.innerHTML = '<div class="card">Falta preencher o arquivo <b>firebase-config.js</b> (etapa 4 do guia).</div>');
  if (!logado) {
    menu.hidden = true;
    if (!tela.querySelector('#entrar')) tela.innerHTML = `<h1>Revisão TEOT</h1><form id="entrar" class="card"><label>Usuário<input name="u" autocomplete="username" autocapitalize="none" required></label><label>Senha<input name="s" type="password" autocomplete="current-password" required></label><button class="p larg">Entrar</button><p class="r" id="erro" role="alert"></p></form>`;
    return;
  }
  if (!dados) return void (tela.innerHTML = '<p>Carregando… No primeiro acesso é preciso internet.</p>');
  const valores = {}, abertos = [...tela.querySelectorAll('details[open]')].map(d => d.dataset.d);   // preserva o que está na tela
  tela.querySelectorAll('[data-k]').forEach(i => { if (i.dataset.rota === rota && i.value !== i.dataset.ini) valores[i.dataset.k] = i.value; });
  const foco = document.activeElement?.dataset?.k, semCron = !dados.cronograma;
  menu.hidden = semCron;
  const T = { hoje: tHoje, assuntos: tAssuntos, provas: tProvas, progresso: tProgresso, ajustes: tAjustes, importar: tImportar };
  tela.innerHTML = (semCron ? tImportar : T[rota] || tHoje)();
  tela.querySelectorAll('details').forEach(d => d.open = abertos.includes(d.dataset.d));
  tela.querySelectorAll('[data-k]').forEach(i => { i.dataset.rota = rota; i.dataset.ini = i.value; if (i.dataset.k in valores) i.value = valores[i.dataset.k]; });
  if (foco) tela.querySelector(`[data-k="${foco}"]`)?.focus();
  menu.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.hash === '#' + rota));
}
const campo = k => tela.querySelector(`[data-k="${k}"]`), val = k => campo(k)?.value ?? '';
const limpar = (...ks) => ks.forEach(k => { const i = campo(k); if (i) i.value = i.dataset.ini = ''; });
function numeros(ka, kt) {
  const a = inteiro(val(ka)), t = inteiro(val(kt));
  if (a == null || !t) { avisar('Preencha os acertos e o total.'); return null; }
  if (a > t) { avisar('Os acertos não podem passar do total.'); return null; }
  return { acertos: a, erros: t - a };
}
const dataValida = d => /^\d{4}-\d\d-\d\d$/.test(d) && d >= '2026-12-01' && d <= L.hoje();

/* ---------- ações ---------- */
const acoes = {
  acertei(k, b) {
    const n = +b.dataset.n, q = +b.dataset.q, reg = { acertos: n, erros: q - n };
    delete qtd[k]; delete nota[k]; aberto = null;
    if (k === 'misto') return avisar(`Questões mistas: ${n} de ${q}.`, registrar({ tipo: 'misto', ...reg }).id);
    const c = contexto(), r = registrar({ tipo: 'bloco', aulaId: +k, ...reg });
    const s = L.estados([...c.regs.filter(x => x.id !== r.id), r], c.cfg)[k];
    avisar(`${n} de ${q} (${pc(n / q)}). Volta em ${br(L.soma(s.ultima, s.intervalo))}.`, r.id);
  },
  menos(k, b) { qtd[k] = Math.max(1, +b.dataset.q - 1); desenhar(); },
  maisUma(k, b) { qtd[k] = Math.min(200, +b.dataset.q + 1); desenhar(); },
  abrir(k) { aberto = k; desenhar(); tela.querySelector('.foco')?.scrollIntoView({ block: 'center' }); },
  abrirA(id) { abertoA = abertoA === +id ? null : +id; dataAula = null; desenhar(); },
  irAssunto(id) { abertoA = +id; busca = dados.cronograma.aulas.find(a => a.n === +id).nome; filtro = 'todos'; location.hash = 'assuntos'; },
  filtrar(k) { filtro = k; desenhar(); },
  abrirData(id) { dataAula = dataAula === +id ? null : +id; desenhar(); },
  aulaEm(id, b) {
    const d = b.dataset.d || val('da' + id);
    if (!dataValida(d)) return avisar('Escolha uma data válida, até hoje.');
    if (b.dataset.m) {
      const pri = contexto().ef.find(r => r.tipo === 'bloco' && r.aulaId === +id);
      if (pri && d > pri.data) return avisar(`A aula não pode ser depois da primeira revisão (${br(pri.data)}).`);
      dataAula = null; corrigir(b.dataset.m, { data: d }); return avisar('Data alterada.');
    }
    dataAula = null;
    avisar(`Aula feita em ${br(d)}.`, registrar({ tipo: 'aula', aulaId: +id, data: d }).id);
  },
  todasNaData() {
    const { cron, est, dia } = contexto(), l = cron.aulas.filter(a => a.data < dia && !est[a.n]);
    if (confirm(`Marcar ${l.length} aulas como assistidas nos dias previstos?`)) { l.forEach(a => registrar({ tipo: 'aula', aulaId: a.n, data: a.data })); avisar(`${l.length} aulas marcadas.`); }
  },
  anular: id => corrigir(id, { anulado: true }),
  mais() {
    const c = contexto(), m = doMais(c.dia), f = filaDeHoje(c), antes = new Set(f.itens.map(i => i.aula.n));
    const novos = L.montarDia({ ...c, extraIds: m.ids, extra: c.cfg.extra }).itens.map(i => i.aula.n).filter(n => !antes.has(n));
    if (novos.length) { m.ids.push(...novos); avisar(`${novos.length} ${novos.length > 1 ? 'revisões acrescentadas' : 'revisão acrescentada'}.`); }
    else { m.misto = f.mistoFeito + f.misto + c.cfg.extra; avisar(`${c.cfg.extra} questões mistas acrescentadas.`); }
    guardarMais(); desenhar();
  },
  adiar() { const c = contexto(), ids = filaDeHoje(c).itens.map(i => i.aula.n); mais = { dia: c.dia, ids: [], misto: 0 }; guardarMais(); avisar('Revisões movidas para amanhã.', registrar({ tipo: 'adiar', ids }).id); },
  retomar() {
    const c = contexto(), f = filaDeHoje(c), dist = L.dividirAtraso({ ...f, dia: c.dia, cfg: c.cfg });
    mais = { dia: c.dia, ids: [], misto: 0 }; guardarMais(); aberto = null;
    avisar('Atraso dividido.', registrar({ tipo: 'retomada', dist }).id);
  },
  editar(id) { editando = id; desenhar(); },
  cancelar() { editando = null; desenhar(); },
  salvarEdicao(id) { const n = numeros('xa', 'xt'), d = val('xd'); if (!n) return; if (!dataValida(d)) return avisar('Data inválida.'); editando = null; corrigir(id, { ...n, data: d }); avisar('Alterado.'); },
  excluir(id) { if (!confirm('Excluir este lançamento?')) return; editando = null; corrigir(id, { anulado: true }); },
  provaEvento(data) {
    const k = 'p' + data, n = numeros(k + 'a', k + 't'); if (!n) return;
    const e = dados.cronograma.eventos.find(x => x.data === data && ['simulado', 'antiga'].includes(x.tipo));
    avisar(`Salvo: ${pc(taxa(n))}.`, registrar({ tipo: 'prova', ...provaDe(e), evento: chave(e), data, ...n }).id);
  },
  prova() {
    const n = numeros('pa', 'ptot'), nome = val('pn').trim(), data = val('pd'), categoria = val('pt'); if (!n) return;
    if (!nome || !dataValida(data)) return avisar('Preencha ano ou módulo e uma data até hoje.');
    limpar('pa', 'pn'); avisar(`Salvo: ${pc(taxa(n))}.`, registrar({ tipo: 'prova', categoria, nome, data, ...n }).id);
  },
  confirmarCron() { const { aulas, eventos, versao } = previa; previa = null; S.salvarConfig('cronograma', { versao: versao || 1, aulas, eventos }, falha); location.hash = 'hoje'; },
  salvarAjustes() {
    const a = { faixas: {} };
    for (const k of ['metaMin', 'metaMax', 'extra', 'premissa']) a[k] = inteiro(val(k));
    for (const k in NOMES) a.faixas[k] = { dias: inteiro(val(k + '-dias')), q: inteiro(val(k + '-q')) };
    if ([a.metaMin, a.metaMax, a.extra].some(v => !v) || a.premissa == null || a.premissa > 100 || a.metaMin > a.metaMax || Object.values(a.faixas).some(f => !f.q || !f.dias || f.dias < 3))
      return avisar('Valores inválidos. Dias: mínimo 3. O mínimo de questões não pode passar do máximo.');
    proj = null; S.salvarConfig('ajustes', a, falha); avisar('Ajustes salvos.');
  },
  padrao() { if (confirm('Voltar aos valores padrão?')) { proj = null; tela.innerHTML = ''; S.salvarConfig('ajustes', structuredClone(L.PADRAO), falha); } },
  projetar() { proj = L.projetar(contexto()); desenhar(); },
  exportar() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ registros: dados.regs, cronograma: dados.cronograma, ajustes: dados.ajustes })], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `backup-teot-${L.hoje()}.json` }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  zerar() {
    if (!confirm('Zerar todo o estudo? Aulas feitas, revisões e provas voltam ao início. Um backup será baixado antes.')) return;
    if (!confirm('Confirma? Depois ainda será possível recuperar em Ajustes.')) return;
    acoes.exportar(); mais = { dia: '', ids: [], misto: 0 }; guardarMais(); aberto = abertoA = editando = proj = null;
    avisar('Estudo zerado.', registrar({ tipo: 'zerar' }).id, 10000);
  },
  desfazerZerar(id) { if (confirm('Recuperar o estudo anterior? O que foi lançado depois de zerar será mantido junto.')) { proj = null; corrigir(id, { anulado: true }); avisar('Estudo anterior recuperado.'); } },
  anAba(k) { an.aba = k; desenhar(); scrollTo(0, 0); },
  anDias(d) { an.dias = +d; desenhar(); },
  anTema(n) { an.tema = +n; desenhar(); },
  anTodos() { an.todos = !an.todos; desenhar(); },
  anLista(k) { an.lista = k; an.todos = false; const veio = an.aba !== 'temas'; an.aba = 'temas'; desenhar(); if (veio) document.getElementById('listaTemas')?.scrollIntoView(); },
  csv() {
    const { cron, ef } = contexto(), nome = new Map(cron.aulas.map(a => [a.n, a])), q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const l = ef.filter(r => ['bloco', 'misto', 'prova'].includes(r.tipo)).map(r => { const a = nome.get(r.aulaId), t = r.acertos + r.erros;
      return [br(r.data), { bloco: 'Revisão', misto: 'Questões mistas', prova: 'Prova' }[r.tipo], a?.modulo || r.categoria || '', a?.nome || r.nome || '', r.acertos, r.erros, t, Math.round(r.acertos / t * 100)].map(q).join(';'); });
    const url = URL.createObjectURL(new Blob(['\ufeff' + ['Data;Tipo;Área;Assunto;Acertos;Erros;Total;Percentual', ...l].join('\r\n')], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: `lancamentos-teot-${L.hoje()}.csv` }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  sair: () => S.sair()
};

tela.addEventListener('click', e => { const b = e.target.closest('button[data-ac]'); if (b) acoes[b.dataset.ac]?.(b.dataset.id, b); });
// Dica ao tocar ou passar o mouse nos gráficos.
const dica = Object.assign(document.createElement('div'), { id: 'dica', hidden: true }); document.body.append(dica);
function mostrarDica(e) {
  const m = e.target.closest?.('[data-dica]'); if (!m) return void (dica.hidden = true);
  const [t, v, d] = m.dataset.dica.split('|'); dica.replaceChildren(...[['b', v + ' '], ['span', d], ['div', t]].map(([k, x]) => Object.assign(document.createElement(k), { textContent: x })));
  dica.hidden = false; const l = dica.offsetWidth; dica.style.left = Math.max(8, Math.min(innerWidth - l - 8, e.clientX - l / 2)) + 'px'; dica.style.top = Math.max(8, e.clientY - dica.offsetHeight - 18) + 'px';
}
document.addEventListener('pointermove', mostrarDica); document.addEventListener('pointerdown', mostrarDica); addEventListener('scroll', () => dica.hidden = true, { passive: true });
tela.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, erro = f.querySelector('#erro'); erro.textContent = '';
  try { await S.login(f.u.value, f.s.value); } catch (x) { erro.textContent = x.code === 'auth/network-request-failed' ? 'Sem internet.' : 'Usuário ou senha inválidos. (' + x.code + ')'; }
});
tela.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.k === 'busca') { busca = t.value; document.getElementById('lista').innerHTML = listaAssuntos(); }
  if (t.dataset.barra) {
    const k = t.dataset.barra, b = tela.querySelector(`[data-salvar="${k}"]`); nota[k] = +t.value;
    tela.querySelector(`[data-mostra="${k}"]`).textContent = t.value; b.dataset.n = t.value; b.textContent = `Salvar ${t.value} de ${t.max}`;
  }
});
tela.addEventListener('change', async e => {
  const t = e.target, arq = t.dataset.arq; if (!arq || !t.files?.[0]) return;
  try {
    const j = JSON.parse(await t.files[0].text()), dt = /^\d{4}-\d\d-\d\d$/;
    if (arq === 'cron') {
      if (!(j.aulas?.every(a => Number.isInteger(a.n) && a.nome && a.modulo && dt.test(a.data)) && j.eventos?.every(x => x.texto && x.tipo && dt.test(x.data)))) throw 0;
      const ns = j.aulas.map(a => a.n).sort((a, b) => a - b);
      previa = { ...j, ok: ns.length === 201 && ns.every((n, i) => n === i + 1) }; desenhar();
    } else {
      if (!Array.isArray(j.registros) || !j.registros.every(r => r.id && r.tipo)) throw 0;
      if (!confirm(`Restaurar ${j.registros.length} registros? Ajustes e cronograma serão sobrescritos. Registros atuais não são apagados.`)) return;
      const ids = new Set(j.registros.map(r => r.id));   // backup anterior ao "zerar" volta a valer
      const zerados = dados.regs.filter(r => r.tipo === 'zerar' && !ids.has(r.id));
      S.restaurar(j.registros, falha); zerados.forEach(r => corrigir(r.id, { anulado: true }));
      if (j.cronograma) S.salvarConfig('cronograma', j.cronograma, falha);
      if (j.ajustes) S.salvarConfig('ajustes', j.ajustes, falha);
      avisar('Backup restaurado.');
    }
  } catch { avisar('Arquivo inválido.'); }
});
addEventListener('hashchange', () => { editando = null; dataAula = null; desenhar(); scrollTo(0, 0); });
let diaVisto = L.hoje();
const virouDia = () => { if (L.hoje() !== diaVisto) { diaVisto = L.hoje(); aberto = null; if (dados) desenhar(); } };
document.addEventListener('visibilitychange', virouDia); setInterval(virouDia, 60000);

if (S.configurado) S.iniciar((ok, d) => { logado = ok; dados = d || null; if (!ok) tela.innerHTML = ''; desenhar(); }, e => avisar('Erro no banco de dados: ' + e.code + '. Confira as regras (etapa 3 do guia).', null, 0));
else desenhar();

if ('serviceWorker' in navigator) {
  const tinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!tinha) return;
    clearTimeout(avisar.h); aviso.innerHTML = 'Nova versão disponível. <button class="t">Atualizar</button>'; aviso.hidden = false; aviso.querySelector('button').onclick = () => location.reload();
  });
  navigator.serviceWorker.register('sw.js');
}
