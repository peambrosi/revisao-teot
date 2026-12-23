// Aba Análise: gráficos e textos.
import { analisar, FAIXAS, MIN_AREA, MIN_TEMA } from './stats.js';
import { soma, dif, PROVA } from './logic.js';

const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pc = p => p == null ? '—' : Math.round(p * 100) + '%';
const pp = d => `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(Math.round(d * 100))} p.p.`;
const curta = d => d.slice(8, 10) + '/' + d.slice(5, 7);
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mes = m => MES[+m.slice(5, 7) - 1] + '/' + m.slice(2, 4);
const mil = n => n.toLocaleString('pt-BR');
const plural = (n, s, p) => `${mil(n)} ${n === 1 ? s : p}`;

export const ui = { aba: 'resumo', dias: 90, lista: 'fracos', todos: false, tema: null };
const vazio = t => `<div class="mut">${t}</div>`;
const cartao = (tit, sub, corpo) => `<section class="card"><h3>${tit}</h3>${sub ? `<p class="mut">${sub}</p>` : ''}${corpo}</section>`;
let nTab = 0;
const numeros = (cab, linhas) => `<details class="nums" data-d="n${nTab++}"><summary>Ver números</summary><div class="rolar"><table><tr>${cab.map(c => `<th>${c}</th>`).join('')}</tr>${linhas.map(l => `<tr>${l.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div></details>`;
const legenda = `<div class="leg">${FAIXAS.map(([k, n]) => `<span><i class="${k}"></i>${n}</span>`).join('')}</div>`;

/* ---------- formas ---------- */
// Linha de percentual. pts: [{r: rótulo, p, q}]; p nulo interrompe a linha.
function linha(pts, { h = 170, dica = 'questões' } = {}) {
  const ok = pts.filter(p => p.p != null);
  if (!ok.length) return vazio('Ainda sem dados.');
  const W = 360, min = Math.min(.5, Math.floor(Math.min(...ok.map(p => p.p)) * 10) / 10), y = v => h - 24 - (v - min) / (1 - min) * (h - 50), x = i => pts.length === 1 ? 190 : 38 + i * 306 / (pts.length - 1);
  const marcas = [min, .75, 1].filter((v, i, l) => l.indexOf(v) === i);
  let d = '', caneta = false; pts.forEach((p, i) => { if (p.p == null) { caneta = false; return; } d += (caneta ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.p).toFixed(1); caneta = true; });
  const lg = 306 / Math.max(1, pts.length - 1), ul = pts.lastIndexOf(ok.at(-1)), pontos = pts.length <= 16;
  return `<svg viewBox="0 0 ${W} ${h}" role="img" aria-label="Percentual de acertos ao longo do tempo">
  ${marcas.map(v => `<line x1="38" x2="350" y1="${y(v)}" y2="${y(v)}" class="${v === .75 ? 'ref' : 'gr'}"/><text x="0" y="${y(v) + 4}">${pc(v)}</text>`).join('')}
  <path d="${d}" class="ln"/>${pts.map((p, i) => p.p == null ? '' : `${pontos || i === ul || (pts[i - 1]?.p == null && pts[i + 1]?.p == null) ? `<circle cx="${x(i)}" cy="${y(p.p)}" r="4" class="pt"/>` : ''}<rect x="${x(i) - Math.max(6, lg / 2)}" y="0" width="${Math.max(12, lg)}" height="${h - 20}" class="alvo" data-dica="${esc(p.r)}|${pc(p.p)}|${mil(p.q)} ${dica}"/>`).join('')}
  <text x="${Math.min(350, x(ul) + 14)}" y="${y(ok.at(-1).p) - 10}" text-anchor="end" class="val">${pc(ok.at(-1).p)}</text>
  <text x="38" y="${h - 4}">${esc(pts[0].r)}</text>${pts.length > 1 ? `<text x="350" y="${h - 4}" text-anchor="end">${esc(pts.at(-1).r)}</text>` : ''}</svg>`;
}
function colunas(pts, { h = 140, un = 'questões' } = {}) { // [{r, v}]
  const max = Math.max(...pts.map(p => p.v), 1), topo = pts.findIndex(p => p.v === max), l = 312 / pts.length, w = Math.min(24, Math.max(2, l - 2)), y = v => (h - 24) - v / max * (h - 44);
  return `<svg viewBox="0 0 360 ${h}" role="img" aria-label="${un}"><line x1="38" x2="350" y1="${h - 24}" y2="${h - 24}" class="gr"/>
  ${pts.map((p, i) => { const cx = 38 + l * (i + .5), alt = h - 24 - y(p.v), r = Math.min(4, w / 2, alt); return `${p.v ? `<path class="cl" d="M${cx - w / 2} ${h - 24}V${y(p.v) + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${h - 24}z"/>` : ''}<rect x="${cx - l / 2}" y="0" width="${l}" height="${h - 20}" class="alvo" data-dica="${esc(p.r)}|${mil(p.v)}|${un}"/>`; }).join('')}
  <text x="${Math.min(345, Math.max(50, 38 + l * (topo + .5)))}" y="${y(max) - 6}" text-anchor="middle" class="val">${mil(max)}</text>
  <text x="38" y="${h - 6}">${esc(pts[0].r)}</text>${pts.length > 1 ? `<text x="350" y="${h - 6}" text-anchor="end">${esc(pts.at(-1).r)}</text>` : ''}</svg>`;
}
// Barras horizontais de percentual, com referência em 75%.
const barras = itens => `<div class="bars">${itens.map(i => `<div class="bar" data-dica="${esc(i.nome)}|${pc(i.p)}|${esc(i.det)}"><span>${esc(i.nome)}${i.pouco ? ' <em>poucas questões</em>' : ''}</span><b>${pc(i.p)}</b><div class="tr"><i style="width:${(i.p ?? 0) * 100}%"></i><u></u></div><small>${esc(i.det)}</small></div>`).join('')}</div><div class="mut">O traço vertical marca 75%.</div>`;
const empilhada = (c, tot) => `<div class="emp">${FAIXAS.map(([k, n]) => c[k] ? `<i class="${k}" style="flex:${c[k]}" data-dica="${n}|${c[k]}|de ${tot} assuntos"></i>` : '').join('')}</div>`;
function mini(bs) {   // evolução de um assunto
  if (bs.length < 2) return '';
  const p = bs.slice(-8).map(b => b.a / (b.a + b.e)), x = i => 4 + i * 56 / (p.length - 1), y = v => 24 - v * 20;
  return `<svg class="mini" viewBox="0 0 64 28" aria-hidden="true"><path d="${p.map((v, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(v)).join('')}" class="ln"/><circle cx="${x(p.length - 1)}" cy="${y(p.at(-1))}" r="3" class="pt"/></svg>`;
}
const kpi = (t, v, s) => `<div><span class="mut">${t}</span><b>${v}</b><span class="mut">${s}</span></div>`;

/* ---------- leitura dos dados em texto ---------- */
function leituras(A) {
  const o = [], ar = A.areas.filter(g => g.q >= MIN_AREA), ord = [...ar].sort((x, y) => x.p - y.p);
  const L = (t, tx, ac = '') => o.push(`<li><b>${t}</b> ${tx}${ac}</li>`), ver = (l, r) => ` <button class="lk" data-ac="anLista" data-id="${l}">${r}</button>`;
  if (A.mud) L(A.mud.claro ? (A.mud.d > 0 ? 'Você melhorou.' : 'Você caiu.') : 'Sem mudança clara.', `${pc(A.geralAnt.p)} nos ${A.dias} dias anteriores, ${pc(A.geral.p)} agora.${A.mud.claro ? '' : ' A diferença cabe na variação do acaso.'}`);
  if (ord.length >= 2) { const f = ord.at(-1), r = ord[0]; L('Área mais forte:', `${esc(f.nome)}, ${pc(f.p)}.`); L('Área mais fraca:', `${esc(r.nome)}, ${pc(r.p)}. Ela concentra ${pc(r.parteErros)} dos erros e ${pc(r.parteQ)} das questões.`); }
  for (const g of ar.filter(g => g.mud?.claro).sort((x, y) => Math.abs(y.mud.d) - Math.abs(x.mud.d)).slice(0, 3)) L(`${esc(g.nome)} ${g.mud.d > 0 ? 'subiu' : 'caiu'}:`, `${pc(g.ant.p)} para ${pc(g.p)}.`);
  const l = A.listas, urg = l.fracos.filter(t => t.p < .6);
  if (urg.length) L(`${plural(urg.length, 'assunto', 'assuntos')} abaixo de 60%.`, 'Releia a teoria antes das questões.', ver('fracos', 'Ver'));
  if (l.parados.length) L(`${plural(l.parados.length, 'assunto parado', 'assuntos parados')}.`, 'Três ou mais revisões e ainda abaixo de 75%. Repetir questões não está bastando; mude a fonte ou refaça o resumo.', ver('parados', 'Ver'));
  if (l.esquecidos.length) L(`${plural(l.esquecidos.length, 'assunto esquecido', 'assuntos esquecidos')}.`, 'Tinham 85% ou mais e ficaram abaixo de 75% na última revisão.', ver('esquecidos', 'Ver'));
  const m = A.mistas; if (m.q >= MIN_AREA && A.geral.q >= MIN_AREA && A.geral.p - m.p >= .08) L('Queda nas questões mistas:', `${pc(m.p)}, contra ${pc(A.geral.p)} nas revisões. Reconhecer o tema sem aviso está mais difícil, como na prova.`);
  if (A.aulas.atrasadas) L(`${plural(A.aulas.atrasadas, 'aula atrasada', 'aulas atrasadas')}.`, 'Ficam em Hoje, em "Aulas pendentes".');
  return o.length ? `<ul class="leit">${o.join('')}</ul>` : vazio(`As conclusões aparecem a partir de ${MIN_AREA} questões por área.`);
}

/* ---------- abas ---------- */
const semanasLinha = A => A.semanas.map(s => ({ r: 'sem. ' + curta(s.x), p: s.rev.p, q: s.rev.q }));
function resumoAba(A, dia) {
  const dom = A.contagem.d4, rev = 201 - A.contagem.d0;
  return `<div class="card kpis">${kpi('Acerto nas revisões', pc(A.geral.p), A.mud ? `${pp(A.mud.d)} ante o período anterior` : `${mil(A.geral.q)} questões`)}
  ${kpi('Questões feitas', mil(A.questoes), `${Math.round(A.questoes / A.nDias)} por dia, em média`)}
  ${kpi('Dias com estudo', `${A.diasEstudo} de ${A.nDias}`, pc(A.diasEstudo / A.nDias))}
  ${kpi('Assuntos em 85% ou mais', dom, `de ${rev} já revisados`)}
  ${kpi('Aulas feitas', `${A.aulas.feitas} de ${A.temas.length}`, `${A.aulas.previstas} previstas até hoje`)}
  ${kpi('Dias até a prova', Math.max(0, dif(dia, PROVA)), 'data prevista: 09/01/2028')}</div>
  ${cartao('O que os dados mostram', '', leituras(A))}
  ${cartao('Evolução semanal do acerto', 'Só revisões por assunto.', linha(semanasLinha(A)) + numeros(['Semana', 'Acerto', 'Questões'], A.semanas.map(s => [curta(s.x), pc(s.rev.p), s.rev.q])))}
  ${cartao('Situação dos 201 assuntos hoje', 'Pelos dois últimos blocos de cada um.', empilhada(A.contagem, A.temas.length) + legenda + numeros(['Faixa', 'Assuntos'], FAIXAS.map(([k, n]) => [n, A.contagem[k]])))}`;
}

const LISTAS = { fracos: ['Mais fracos', 'Abaixo de 75%.'], fortes: ['Mais fortes', '85% ou mais.'], subindo: ['Subindo', 'Última revisão pelo menos 10 pontos acima da anterior.'], caindo: ['Caindo', 'Última revisão pelo menos 10 pontos abaixo da anterior.'], parados: ['Parados', 'Três ou mais revisões e ainda abaixo de 75%.'], esquecidos: ['Esquecidos', 'De 85% ou mais para menos de 75%.'], semRevisao: ['Sem revisão', 'Aula feita, nenhuma revisão completa.'] };
function temasAba(A) {
  const l = A.listas[ui.lista], vis = ui.todos ? l : l.slice(0, 10), sel = A.temas.find(t => t.aula.n === ui.tema);
  const mods = [...new Set(A.temas.map(t => t.aula.modulo))];
  return `${cartao('Mapa dos assuntos', 'Cada quadrado é uma aula. Toque para identificar.', `${legenda}
  ${sel ? `<div class="sel"><span class="cresce"><b>${esc(sel.aula.nome)}</b><span class="mut">${esc(sel.aula.modulo)} · ${pc(sel.p)} · ${plural(sel.bs.length, 'revisão', 'revisões')} · ${mil(sel.q)} questões</span></span><button class="t" data-ac="irAssunto" data-id="${sel.aula.n}">Abrir</button></div>` : ''}
  ${mods.map(m => `<div class="mapa"><span>${esc(m)}</span><div>${A.temas.filter(t => t.aula.modulo === m).map(t => `<button class="${t.faixa}${t.aula.n === ui.tema ? ' on' : ''}" data-ac="anTema" data-id="${t.aula.n}" aria-label="${esc(t.aula.nome)}, ${pc(t.p)}"></button>`).join('')}</div></div>`).join('')}`)}
  <div class="chips">${Object.entries(LISTAS).map(([k, [n]]) => `<button class="t ${ui.lista === k ? 'p' : ''}" data-ac="anLista" data-id="${k}" aria-pressed="${ui.lista === k}">${n} (${A.listas[k].length})</button>`).join('')}</div>
  <section class="card" id="listaTemas"><h3>${LISTAS[ui.lista][0]}</h3><p class="mut">${LISTAS[ui.lista][1]}</p>
  ${vis.map(t => `<button class="topo item" data-ac="irAssunto" data-id="${t.aula.n}"><span class="cresce"><b>${esc(t.aula.nome)}</b><span class="mut">${esc(t.aula.modulo)} · ${mil(t.q)} questões${t.p != null && t.q < MIN_TEMA ? ' (poucas)' : ''}${['subindo', 'caindo', 'esquecidos'].includes(ui.lista) ? ` · ${pp(t.var)}` : ''}</span></span>${mini(t.bs)}<b>${pc(t.p)}</b></button>`).join('') || vazio('Nenhum assunto nesta lista.')}
  ${l.length > 10 ? `<button class="larg esp" data-ac="anTodos">${ui.todos ? 'Mostrar só 10' : `Mostrar todos (${l.length})`}</button>` : ''}</section>`;
}

const ordP = l => l.filter(g => g.q).sort((x, y) => x.p - y.p);
const grupoBarras = l => l.length ? barras(l.map(g => ({ nome: g.nome, p: g.p, pouco: g.q < MIN_AREA, det: `${mil(g.q)} questões${g.mud ? ` · ${g.mud.claro ? pp(g.mud.d) : 'sem mudança clara'}` : ''}` }))) : vazio('Sem revisões no período.');
function areasAba(A) {
  const ar = ordP(A.areas), er = A.areas.filter(g => g.e).sort((x, y) => y.e - x.e), mx = Math.max(...er.map(g => g.parteErros), .01);
  return `${cartao('Acerto por área', 'Da mais fraca para a mais forte.', grupoBarras(ar))}
  ${cartao('De onde vêm seus erros', 'Parte dos erros do período em cada área. Áreas com mais questões tendem a somar mais erros; compare as duas colunas.', er.length ? `<div class="bars">${er.map(g => `<div class="bar" data-dica="${esc(g.nome)}|${pc(g.parteErros)}|dos erros, em ${pc(g.parteQ)} das questões"><span>${esc(g.nome)}</span><b>${pc(g.parteErros)}</b><div class="tr"><i style="width:${g.parteErros / mx * 100}%"></i></div><small>${plural(g.e, 'erro', 'erros')} · ${pc(g.parteQ)} das questões</small></div>`).join('')}</div>` : vazio('Sem erros no período.'))}
  ${cartao('Domínio por área', 'Situação atual dos assuntos, sem filtro de período.', A.areas.map(g => `<div class="dom"><span>${esc(g.nome)}</span><small>${g.contagem.d4} de ${g.temas} em 85% ou mais</small>${empilhada(g.contagem, g.temas)}</div>`).join('') + legenda)}
  ${cartao('Evolução mensal de cada área', 'Todo o histórico. Linha de referência em 75%.', `<div class="multi">${A.areas.filter(g => g.meses.length).map(g => `<div><b>${esc(g.nome)}</b>${linha(g.meses.map(m => ({ r: mes(m.x), p: m.p, q: m.q })), { h: 150 })}</div>`).join('') || vazio('Ainda sem dados.')}</div>`)}
  ${cartao('Por tipo de aula', 'Agrupado pelo nome da aula.', grupoBarras(ordP(A.tipos)))}
  ${cartao('Tabela completa', '', `<div class="rolar"><table><tr><th>Área</th><th>Acerto</th><th>Antes</th><th>Questões</th><th>Aulas</th><th>Vencidos</th></tr>${A.areas.map(g => `<tr><td>${esc(g.nome)}</td><td>${pc(g.p)}</td><td>${pc(g.ant.p)}</td><td>${mil(g.q)}</td><td>${g.feitas}/${g.temas}</td><td>${g.vencidos}</td></tr>`).join('')}</table></div>`)}`;
}

function tempoAba(A, dia, meta) {
  const DN = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'], naMeta = [...A.porDia.values()].filter(v => v >= meta).length, max = Math.max(...A.porDia.values(), 1);
  const sem = A.semanas.slice(-26), nivel = v => !v ? 0 : v < meta / 2 ? 1 : v < meta ? 2 : v < meta * 1.5 ? 3 : 4;
  return `<div class="card kpis">${kpi('Média por dia', Math.round(A.questoes / A.nDias), 'contando dias sem estudo')}${kpi('Média nos dias de estudo', A.diasEstudo ? Math.round(A.questoes / A.diasEstudo) : '—', plural(A.diasEstudo, 'dia', 'dias'))}${kpi(`Dias com ${meta} ou mais`, naMeta, `${pc(naMeta / A.nDias)} dos dias`)}${kpi('Maior dia', A.porDia.size ? mil(max) : '—', 'questões')}</div>
  ${cartao('Questões por semana', 'Revisões e questões mistas.', colunas(A.semanas.map(s => ({ r: 'sem. ' + curta(s.x), v: s.total }))) + numeros(['Semana', 'Questões', 'Acerto nas revisões'], A.semanas.map(s => [curta(s.x), s.total, pc(s.rev.p)])))}
  ${cartao('Acerto por semana', 'Só revisões por assunto.', linha(semanasLinha(A)))}
  ${cartao('Calendário de estudo', `Questões por dia${A.semanas.length > 26 ? ', últimas 26 semanas' : ''}.`, `<div class="cal" style="--n:${sem.length}"><div class="dn">${[1, 2, 3, 4, 5, 6, 0].map(n => `<span>${DN[n][0].toUpperCase()}</span>`).join('')}</div>${sem.map(s => `<div>${[0, 1, 2, 3, 4, 5, 6].map(i => { const d = soma(s.x, i), v = A.porDia.get(d) || 0; return d > dia || d < A.ini ? '<i></i>' : `<i class="h${nivel(v)}" data-dica="${curta(d)}|${v}|questões"></i>`; }).join('')}</div>`).join('')}</div>
  <div class="leg"><span><i class="h0"></i>nenhuma</span><span><i class="h1"></i>1 a ${Math.ceil(meta / 2) - 1}</span><span><i class="h2"></i>${Math.ceil(meta / 2)} a ${meta - 1}</span><span><i class="h3"></i>${meta} a ${Math.ceil(meta * 1.5) - 1}</span><span><i class="h4"></i>${Math.ceil(meta * 1.5)} ou mais</span></div>`)}
  ${cartao('Por dia da semana', 'Média de questões por dia do calendário e acerto nas revisões.', `<table><tr><th>Dia</th><th>Questões/dia</th><th>Acerto</th></tr>${A.dSemana.map(d => `<tr><td>${DN[d.n]}</td><td>${d.total ? Math.round(d.todas / d.total) : '—'}</td><td>${pc(d.p)}${d.q && d.q < MIN_AREA ? ' <em>poucas questões</em>' : ''}</td></tr>`).join('')}</table>`)}`;
}

function eficaciaAba(A) {
  const v = A.evolucao, r = A.recuperacao, iv = A.intervalos.filter(i => i.n);
  return `${cartao('As revisões estão funcionando?', 'Primeira e última revisão dos mesmos assuntos. Margem de 5 pontos.', v.n ? `<div class="kpis">${kpi('Na primeira revisão', pc(v.primeira.p), plural(v.n, 'assunto', 'assuntos'))}${kpi('Na última revisão', pc(v.ultima.p), pp(v.ultima.p - v.primeira.p))}</div>
  <table><tr><th>Melhoraram</th><th>Iguais</th><th>Pioraram</th></tr><tr><td>${v.melhorou}</td><td>${v.igual}</td><td>${v.piorou}</td></tr></table>` : vazio('Aparece quando houver assuntos com duas revisões.'))}
  ${cartao('Acerto a cada nova revisão', 'Assuntos fracos voltam mais vezes, então as últimas posições reúnem os mais difíceis.', linha(A.ordem.map(o => ({ r: o.nome, p: o.p, q: o.q }))) + numeros(['Revisão', 'Acerto', 'Assuntos', 'Questões'], A.ordem.map(o => [o.nome, pc(o.p), o.n, o.q])))}
  ${cartao('Quanto você retém com o tempo', 'Acerto conforme os dias desde a revisão anterior. Abaixo, o acerto que os mesmos assuntos tinham antes do intervalo.', iv.length ? barras(iv.map(i => ({ nome: i.nome, p: i.p, pouco: i.q < MIN_AREA, det: `antes ${pc(i.antes)} · ${pp(i.p - i.antes)} · ${plural(i.n, 'revisão', 'revisões')}` }))) + '<p class="mut">Alguma queda nos intervalos longos é esperada, porque eles só são usados depois de acertos altos. Se o acerto ali ficar abaixo de 75%, com pelo menos 10 revisões, encurte esses intervalos em Ajustes.</p>' : vazio('Aparece quando houver assuntos com duas revisões.'))}
  ${cartao('Recuperação dos temas críticos', 'Assuntos que já estiveram abaixo de 60% e foram revistos depois.', r.n ? `<div class="kpis">${kpi('Chegaram a 75% ou mais', `${r.ok} de ${r.n}`, pc(r.ok / r.n))}</div>` : vazio('Nenhum caso até agora.'))}
  ${cartao('Revisões e simulados', 'Acerto nas revisões da área até a data do simulado, comparado ao resultado dele.', A.comparacao.length ? `<div class="leg"><span><i class="s1"></i>Revisões</span><span><i class="s2"></i>Simulado</span></div><div class="bars">${A.comparacao.map(c => `<div class="bar" data-dica="${esc(c.nome)}|${pc(c.prova)}|no simulado, ${pc(c.revisao)} nas revisões"><span>${esc(c.nome)}</span><b>${pp(c.prova - c.revisao)}</b><div class="tr"><i class="s1" style="width:${c.revisao * 100}%"></i></div><div class="tr"><i class="s2" style="width:${c.prova * 100}%"></i></div><small>revisões ${pc(c.revisao)} · simulado ${pc(c.prova)}</small></div>`).join('')}</div><p class="mut">Simulado bem abaixo das revisões pode significar prova mais difícil ou dificuldade de aplicar o conteúdo fora do banco de questões. Uma diferença isolada diz pouco; observe se ela se repete.</p>` : vazio('Aparece depois do primeiro simulado de módulo lançado em Provas.'))}
  ${cartao('Revisões e questões mistas', 'Todo o histórico.', A.mistas.q ? `<div class="kpis">${kpi('Revisões', pc(A.geral.p), `${mil(A.geral.q)} questões`)}${kpi('Mistas', pc(A.mistas.p), `${mil(A.mistas.q)} questões`)}</div>` : vazio('Sem questões mistas lançadas.'))}`;
}

export function telaAnalise(c) {
  nTab = 0;
  const comPeriodo = ['resumo', 'areas', 'tempo'].includes(ui.aba), A = analisar({ ...c, dias: comPeriodo ? ui.dias : 0 });
  const abas = { resumo: 'Resumo', temas: 'Temas', areas: 'Áreas', tempo: 'Tempo', eficacia: 'Eficácia' };
  const T = { resumo: () => resumoAba(A, c.dia), temas: () => temasAba(A), areas: () => areasAba(A), tempo: () => tempoAba(A, c.dia, c.cfg.metaMin), eficacia: () => eficaciaAba(A) };
  return `<h1>Análise</h1><div class="abas">${Object.entries(abas).map(([k, n]) => `<button class="${ui.aba === k ? 'on' : ''}" data-ac="anAba" data-id="${k}" aria-pressed="${ui.aba === k}">${n}</button>`).join('')}</div>
  ${comPeriodo ? `<div class="chips">${[[30, '30 dias'], [90, '90 dias'], [180, '180 dias'], [0, 'Tudo']].map(([d, n]) => `<button class="t ${ui.dias === d ? 'p' : ''}" data-ac="anDias" data-id="${d}" aria-pressed="${ui.dias === d}">${n}</button>`).join('')}</div>` : ''}
  ${T[ui.aba]()}<button class="larg" data-ac="csv">Baixar todos os lançamentos (planilha)</button>`;
}
export const graficoTema = bs => bs.length < 2 ? '' : linha(bs.map(b => ({ r: curta(b.data), p: b.a / (b.a + b.e), q: b.a + b.e })), { h: 140 });
