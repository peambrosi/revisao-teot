// Regras de revisão. Sem acesso a tela ou banco.
export const PADRAO = {
  metaMin: 50, metaMax: 70, extra: 20, premissa: 80,
  faixas: {
    nova:  { dias: 7,   q: 12 },
    f0:    { dias: 10,  q: 20 }, // abaixo de 60%
    f60:   { dias: 21,  q: 15 }, // 60 a 74%
    f75:   { dias: 45,  q: 12 }, // 75 a 84%
    f85:   { dias: 90,  q: 10 }, // 85% ou mais
    topo:  { dias: 150, q: 8 }   // 2 últimos blocos >= 85%
  }
};
export const RETA_INI = '2027-11-01', RETA_FIM = '2028-01-02', VESP_INI = '2028-01-03', VESP_FIM = '2028-01-08', PROVA = '2028-01-09';

export function hoje(agora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
}
const ms = d => Date.parse(d + 'T00:00:00Z');
export const dif = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
export const soma = (d, n) => new Date(ms(d) + n * 864e5).toISOString().slice(0, 10);

export function config(aj = {}) {
  const c = structuredClone(PADRAO);
  for (const k of ['metaMin', 'metaMax', 'extra', 'premissa']) if (aj[k] != null) c[k] = +aj[k];
  for (const k in c.faixas) Object.assign(c.faixas[k], aj.faixas?.[k]);
  return c;
}

// Aplica correções e exclusões sem apagar o registro original.
export function efetivos(regs) {
  const base = new Map(), cor = [];
  for (const r of regs) r.tipo === 'correcao' ? cor.push(r) : base.set(r.id, { ...r });
  cor.sort((a, b) => a.criadoEm - b.criadoEm);
  for (const c of cor) {
    const alvo = base.get(c.alvo);
    if (!alvo) continue;
    if (c.anulado != null) alvo.anulado = c.anulado;
    for (const k of ['data', 'acertos', 'erros', 'nome', 'categoria']) if (c[k] != null) alvo[k] = c[k];
  }
  // Zerar não apaga nada: só passa a ignorar o que veio antes.
  const zerou = Math.max(0, ...[...base.values()].filter(r => r.tipo === 'zerar' && !r.anulado).map(r => r.criadoEm));
  return [...base.values()].filter(r => !r.anulado && (r.tipo === 'zerar' ? r.criadoEm === zerou : r.criadoEm > zerou)).sort((a, b) => a.data.localeCompare(b.data) || a.criadoEm - b.criadoEm);
}

export function novoEstado(feita, cfg) {
  return { feita, ultima: null, intervalo: cfg.faixas.nova.dias, questoes: cfg.faixas.nova.q, blocos: [], pend: null, pct: null, reler: false };
}
const faixaDe = p => p < .6 ? 'f0' : p < .75 ? 'f60' : p < .85 ? 'f75' : 'f85';
const taxa = bs => bs.reduce((s, b) => s + b.a, 0) / bs.reduce((s, b) => s + b.a + b.e, 0);

// Um lançamento (já somado por dia) de um assunto.
export function aplicar(s, data, a, e, cfg) {
  if (a + e <= 0) return s;
  const decorrido = dif(s.ultima || s.feita || data, data);
  s.reler = a / (a + e) < .6;
  const p = s.pend
    ? { a: s.pend.a + a, e: s.pend.e + e, inicio: s.pend.inicio, decorrido: s.pend.decorrido }
    : { a, e, inicio: data, decorrido };
  s.ultima = data;
  if (p.a + p.e < 8 && dif(p.inicio, data) < 14) {          // bloco pequeno: acumula
    s.pend = p;
    if (!s.blocos.length) s.intervalo = cfg.faixas.nova.dias;
    return s;
  }
  s.pend = null;
  const anterior = s.intervalo, primeiro = !s.blocos.length;
  s.blocos.push({ data, a: p.a, e: p.e });
  const ult = s.blocos.slice(-2);
  s.pct = taxa(ult);
  const atual = p.a / (p.a + p.e);
  const noPrazo = p.decorrido >= .75 * anterior;
  let f = null;
  if (ult.length === 2 && ult.every(b => b.a / (b.a + b.e) >= .85) && noPrazo) f = 'topo';
  else if (!primeiro && !noPrazo && atual >= .85) return s;   // antecipada e boa: mantém
  else f = faixaDe(s.pct);
  s.intervalo = cfg.faixas[f].dias;
  s.questoes = cfg.faixas[f].q;
  return s;
}

export function estados(regs, cfg) {
  const ef = efetivos(regs), est = {}, dias = new Map();
  for (const r of ef) if (r.tipo === 'aula' && !est[r.aulaId]) est[r.aulaId] = novoEstado(r.data, cfg);
  for (const r of ef) {
    if (r.tipo !== 'bloco' || !est[r.aulaId]) continue;
    const k = r.data + '|' + r.aulaId;
    const d = dias.get(k) || { aulaId: r.aulaId, data: r.data, a: 0, e: 0 };
    d.a += r.acertos; d.e += r.erros; dias.set(k, d);
  }
  for (const d of dias.values()) aplicar(est[d.aulaId], d.data, d.a, d.e, cfg);
  return est;
}

export const prioridade = (s, dia) => dif(s.ultima || s.feita, dia) / s.intervalo;

const porPct = (x, y) => (x.s.pct ?? 2) - (y.s.pct ?? 2);
function intercalar(itens) {
  const g = new Map();
  for (const i of itens) (g.get(i.aula.modulo) || g.set(i.aula.modulo, []).get(i.aula.modulo)).push(i);
  const filas = [...g.values()], out = [];
  while (out.length < itens.length) for (const f of filas) if (f.length) out.push(f.shift());
  return out;
}

// Monta a fila de um dia. feitoHoje = questões já lançadas no dia.
export function montarDia({ cron, est, dia, cfg, regs = [], extra = 0, extraIds = [], feitoHoje }) {
  const ef = efetivos(regs);
  if (feitoHoje == null) feitoHoje = ef.filter(r => (r.tipo === 'bloco' || r.tipo === 'misto') && r.data === dia).reduce((s, r) => s + r.acertos + r.erros, 0);
  const adiar = ef.filter(r => r.tipo === 'adiar');
  if (adiar.some(r => r.data === dia)) return { adiado: true, itens: [], total: 0, feitoHoje, misto: 0, guardados: [], retomada: null };

  // Retomada: o atraso foi dividido em dias; guarda o que é de outro dia.
  const retomada = ef.filter(r => r.tipo === 'retomada' && r.data <= dia && dif(r.data, dia) < 7).pop() || null;
  const todos = [], guardados = [], daRetomada = new Set();
  for (const aula of cron.aulas) {
    const s = est[aula.n];
    if (!s || s.feita > dia || s.ultima === dia) continue;
    if (s.ultima && dif(s.ultima, dia) < 3) continue;          // nunca repetir em menos de 3 dias
    const item = { aula, s, prio: prioridade(s, dia), q: s.questoes };
    const quando = retomada && !(s.ultima >= retomada.data) ? retomada.dist[aula.n] : null;
    if (quando > dia) { guardados.push(item); continue; }
    if (quando) daRetomada.add(aula.n);
    todos.push(item);
  }
  const fila = [], usados = new Set();
  const total = () => feitoHoje + fila.reduce((t, i) => t + i.q, 0);
  const por = (i, motivo) => { if (!usados.has(i.aula.n)) { usados.add(i.aula.n); fila.push({ ...i, motivo }); return true; } return false; };

  const diaDeProva = cron.eventos.some(e => e.data === dia && ['simulado', 'antiga', 'prova'].includes(e.tipo));
  if (dia >= VESP_INI && dia <= VESP_FIM) {                     // véspera: só os mais fracos
    for (const i of [...todos].sort((x, y) => (x.s.pct ?? 0) - (y.s.pct ?? 0))) { if (total() >= cfg.metaMax) break; por(i, 'fraco'); }
  } else {
    const movidos = new Set();
    for (const r of adiar) if (r.data < dia) for (const id of r.ids) if (!est[id]?.ultima || est[id].ultima < r.data) movidos.add(id);
    const vencidos = todos.filter(i => i.prio >= 1 || movidos.has(i.aula.n) || daRetomada.has(i.aula.n))
      .sort((x, y) => (movidos.has(y.aula.n) - movidos.has(x.aula.n)) || y.prio - x.prio || porPct(x, y));
    for (const i of vencidos) por(i, movidos.has(i.aula.n) ? 'adiado' : daRetomada.has(i.aula.n) ? 'retomada' : 'vencido');

    if (dia >= RETA_INI && dia <= RETA_FIM) {                  // semana de revisão por área
      const sem = cron.eventos.filter(e => e.tipo === 'revisao' && e.data <= dia).sort((a, b) => a.data.localeCompare(b.data)).pop();
      if (sem) {
        const mod = sem.texto.replace('Revisão de ', '');
        // A cota do dia é fixa: o que já foi feito hoje desconta dela.
        const feitas = cron.aulas.filter(a => a.modulo === mod && est[a.n]?.ultima === dia).length;
        const falta = todos.filter(i => i.aula.modulo === mod && !(i.s.ultima >= sem.data))
          .sort((x, y) => (x.s.pct ?? 0) - (y.s.pct ?? 0));
        let cota = Math.ceil((falta.length + feitas) / Math.max(1, 7 - dif(sem.data, dia))) - feitas;
        cota -= falta.filter(i => usados.has(i.aula.n)).length;
        falta.filter(i => !usados.has(i.aula.n)).slice(0, Math.max(0, cota)).forEach(i => por(i, 'área da semana'));
      }
    }
    // Acima da meta: adia só os bons e pouco atrasados.
    for (const i of fila.filter(i => i.motivo === 'vencido' && i.s.pct != null && i.s.pct >= .75 && i.prio < 1.2).sort((x, y) => x.prio - y.prio)) {
      if (total() <= cfg.metaMax) break;
      fila.splice(fila.indexOf(i), 1);                          // continua em "usados"
    }
    if (!diaDeProva) {
      const fracos = todos.filter(i => i.s.pct != null && i.s.pct < .75).sort(porPct);
      const quase = todos.filter(i => i.prio >= .8).sort((x, y) => y.prio - x.prio);
      for (const i of [...fracos, ...quase]) { if (total() >= cfg.metaMin) break; por(i, 'antecipado'); }
    }
  }
  for (const i of [...guardados, ...todos]) if (extraIds.includes(i.aula.n)) por(i, 'extra');
  if (extra > 0) {
    let mais = 0;
    const fracos = todos.filter(i => i.s.pct != null && i.s.pct < .75).sort(porPct);
    const meio = todos.filter(i => i.prio >= .5).sort((x, y) => y.prio - x.prio);
    guardados.sort((x, y) => y.prio - x.prio);
    for (const i of [...guardados, ...fracos, ...meio]) { if (mais >= extra) break; if (por(i, 'extra')) mais += i.q; }
  }
  // Completa a meta com questões mistas, que não contam para nenhum assunto.
  const falta = cfg.metaMin - total(), temAssunto = Object.values(est).some(s => s.feita <= dia);
  const misto = !diaDeProva && temAssunto && falta >= 5 ? falta : 0;
  return { adiado: false, itens: intercalar(fila), total: total(), feitoHoje, misto, retomada, guardados: guardados.filter(i => !usados.has(i.aula.n)) };
}

// Divide a fila de hoje em até 7 dias. Devolve { aula: data }.
export function dividirAtraso({ itens, feitoHoje, dia, cfg }) {
  const cota = Math.max(cfg.metaMin, Math.ceil((feitoHoje + itens.reduce((t, i) => t + i.q, 0)) / 7));
  let ac = feitoHoje; const dist = {};
  for (const i of [...itens].sort((x, y) => y.prio - x.prio || porPct(x, y))) { dist[i.aula.n] = soma(dia, Math.min(6, Math.floor(ac / cota))); ac += i.q; }
  return dist;
}

// Projeção de questões por semana até a prova.
export function projetar({ cron, est, dia, cfg }) {
  const e = structuredClone(est), semanas = [];
  // Antes da primeira aula não há o que projetar.
  const primeira = cron.aulas.map(a => a.data).sort()[0], comeco = Object.keys(est).length || dia > primeira ? dia : primeira;
  for (let d = comeco, i = 0; d < PROVA; d = soma(d, 1), i++) {
    for (const a of cron.aulas) if (!e[a.n] && (a.data > dia ? a.data : dia) === d) e[a.n] = novoEstado(d, cfg);
    const r = montarDia({ cron, est: e, dia: d, cfg, feitoHoje: 0 });
    let q = 0;
    for (const it of r.itens) {
      const p = it.s.pct ?? cfg.premissa / 100, a = Math.round(it.q * p);
      aplicar(e[it.aula.n], d, a, it.q - a, cfg); q += it.q;
    }
    if (i % 7 === 0) semanas.push({ inicio: d, q: 0, dias: 0 });
    const s = semanas.at(-1); s.q += q; s.dias++;
  }
  return semanas;
}
