// Cálculos da aba Análise. Sem acesso a tela ou banco.
import { dif, soma, prioridade } from './logic.js';

export const FAIXAS = [['d1', 'Abaixo de 60%'], ['d2', '60 a 74%'], ['d3', '75 a 84%'], ['d4', '85% ou mais'], ['d0', 'Sem resultado']];
export const faixa = p => p == null ? 'd0' : p < .6 ? 'd1' : p < .75 ? 'd2' : p < .85 ? 'd3' : 'd4';
export const MIN_AREA = 30, MIN_TEMA = 20;       // abaixo disso: "poucas questões"
const tx = b => b.a / (b.a + b.e);

export function resumo(l) {
  const a = l.reduce((s, r) => s + r.acertos, 0), q = l.reduce((s, r) => s + r.acertos + r.erros, 0);
  return { a, q, e: q - a, p: q ? a / q : null };
}
// Só chama de mudança o que passa da variação esperada pelo acaso (95%).
export function mudou(antes, agora) {
  if (antes.q < MIN_AREA || agora.q < MIN_AREA) return null;
  const p = (antes.a + agora.a) / (antes.q + agora.q), ep = Math.sqrt(p * (1 - p) * (1 / antes.q + 1 / agora.q));
  const d = agora.p - antes.p;
  return { d, claro: ep > 0 && Math.abs(d) / ep >= 1.96 };
}
export const segunda = d => soma(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));

export function tipoDeAula(nome) {
  if (/^anatomia/i.test(nome)) return 'Anatomia';
  if (/^exame/i.test(nome)) return 'Exame físico';
  if (/^radio/i.test(nome)) return 'Radiologia';
  if (/fratura|luxaç|politrauma|compartimento|reimplante|stener|\bTRM\b|\bLCA\b|\bLCP\b|\bCPL\b|\bLAC\b|\bLEC\b|les(ão|ões)|maus tratos|pronação/i.test(nome)) return 'Trauma e lesões';
  return 'Demais temas';
}

export function analisar({ cron, est, ef, dia, dias }) {
  const porId = new Map(cron.aulas.map(a => [a.n, a]));
  const blocosTodos = ef.filter(r => r.tipo === 'bloco' && porId.has(r.aulaId)), mistosTodos = ef.filter(r => r.tipo === 'misto');
  const primeira = [...blocosTodos, ...mistosTodos].map(r => r.data).sort()[0] || dia;
  const corte = dias ? soma(dia, 1 - dias) : primeira, ini = corte > primeira ? corte : primeira;   // não conta dias antes do primeiro lançamento
  const dentro = r => r.data >= ini && r.data <= dia, antes = r => dias && r.data < corte && r.data >= soma(corte, -dias);
  const blocos = blocosTodos.filter(dentro), mistos = mistosTodos.filter(dentro), ant = blocosTodos.filter(antes);
  const tudo = [...blocos, ...mistos];

  /* temas */
  const temas = cron.aulas.map(aula => {
    const s = est[aula.n], bs = s?.blocos || [], ult = bs.at(-1), pen = bs.at(-2);
    const q = bs.reduce((t, b) => t + b.a + b.e, 0);
    return { aula, s, bs, q, p: s?.pct ?? null, faixa: faixa(s?.pct), var: pen ? tx(ult) - tx(pen) : null,
      caiu: !!pen && tx(pen) >= .85 && tx(ult) < .75, parado: bs.length >= 3 && s.pct < .75, vencido: !!s && prioridade(s, dia) >= 1 };
  });
  const com = temas.filter(t => t.p != null);
  const listas = {
    fracos: com.filter(t => t.p < .75).sort((x, y) => x.p - y.p),
    fortes: com.filter(t => t.p >= .85).sort((x, y) => y.p - x.p || y.q - x.q),
    subindo: com.filter(t => t.var >= .1).sort((x, y) => y.var - x.var),
    caindo: com.filter(t => t.var != null && t.var <= -.1).sort((x, y) => x.var - y.var),
    parados: com.filter(t => t.parado).sort((x, y) => x.p - y.p),
    esquecidos: com.filter(t => t.caiu).sort((x, y) => x.var - y.var),
    semRevisao: temas.filter(t => t.s && !t.bs.length).sort((x, y) => x.s.feita.localeCompare(y.s.feita))
  };
  const contagem = Object.fromEntries(FAIXAS.map(([k]) => [k, temas.filter(t => t.faixa === k).length]));

  /* grupos: áreas e tipos de aula */
  const agrupar = chave => [...new Set(cron.aulas.map(chave))].map(nome => {
    const ts = temas.filter(t => chave(t.aula) === nome), ids = new Set(ts.map(t => t.aula.n)), f = r => ids.has(r.aulaId);
    const g = { nome, ...resumo(blocos.filter(f)), ant: resumo(ant.filter(f)), temas: ts.length, feitas: ts.filter(t => t.s).length, revistos: ts.filter(t => t.p != null).length,
      contagem: Object.fromEntries(FAIXAS.map(([k]) => [k, ts.filter(t => t.faixa === k).length])), vencidos: ts.filter(t => t.vencido).length };
    g.mud = mudou(g.ant, g);
    const meses = [...new Set(blocosTodos.filter(f).map(r => r.data.slice(0, 7)))].sort();
    g.meses = meses.map(m => ({ x: m, ...resumo(blocosTodos.filter(r => f(r) && r.data.startsWith(m))) }));
    return g;
  });
  const areas = agrupar(a => a.modulo), tipos = agrupar(a => tipoDeAula(a.nome));
  const errosTot = areas.reduce((t, g) => t + g.e, 0), qTot = areas.reduce((t, g) => t + g.q, 0);
  for (const g of areas) { g.parteErros = errosTot ? g.e / errosTot : 0; g.parteQ = qTot ? g.q / qTot : 0; }

  /* tempo */
  const semanas = [];
  for (let d = segunda(ini); d <= dia; d = soma(d, 7)) {
    const f = r => r.data >= d && r.data < soma(d, 7);
    semanas.push({ x: d, rev: resumo(blocos.filter(f)), total: resumo(tudo.filter(f)).q });
  }
  const porDia = new Map();
  for (const r of tudo) porDia.set(r.data, (porDia.get(r.data) || 0) + r.acertos + r.erros);
  const nDias = dif(ini, dia) + 1, dSemana = [1, 2, 3, 4, 5, 6, 0].map(n => {
    const f = d => new Date(d + 'T00:00:00Z').getUTCDay() === n; let total = 0;
    for (let i = 0; i < nDias; i++) if (f(soma(ini, i))) total++;
    return { n, total, ...resumo(blocos.filter(r => f(r.data))), todas: resumo(tudo.filter(r => f(r.data))).q };
  });

  /* eficácia: usa todo o histórico */
  const pares = [], ordem = [];
  for (const t of com) t.bs.forEach((b, i) => {
    (ordem[Math.min(i, 5)] ||= []).push(b);
    if (i) pares.push({ gap: dif(t.bs[i - 1].data, b.data), antes: t.bs[i - 1], b });
  });
  const somaB = l => resumo(l.map(b => ({ acertos: b.a, erros: b.e })));
  const intervalos = [[0, 10, 'Até 10 dias'], [11, 21, '11 a 21 dias'], [22, 45, '22 a 45 dias'], [46, 90, '46 a 90 dias'], [91, 1e9, 'Mais de 90 dias']].map(([i, f, nome]) => {
    const l = pares.filter(x => x.gap >= i && x.gap <= f);
    return { nome, n: l.length, ...somaB(l.map(x => x.b)), antes: somaB(l.map(x => x.antes)).p };
  });
  const rep = com.filter(t => t.bs.length >= 2);
  const evolucao = { n: rep.length, primeira: somaB(rep.map(t => t.bs[0])), ultima: somaB(rep.map(t => t.bs.at(-1))),
    melhorou: rep.filter(t => tx(t.bs.at(-1)) - tx(t.bs[0]) >= .05).length, piorou: rep.filter(t => tx(t.bs.at(-1)) - tx(t.bs[0]) <= -.05).length };
  evolucao.igual = evolucao.n - evolucao.melhorou - evolucao.piorou;
  const criticos = com.filter(t => t.bs.length >= 2 && t.bs.slice(0, -1).some(b => tx(b) < .6));
  const recuperacao = { n: criticos.length, ok: criticos.filter(t => tx(t.bs.at(-1)) >= .75).length };
  const provas = ef.filter(r => r.tipo === 'prova');
  // Compara o simulado de cada área com as revisões feitas até a data dele.
  const comparacao = areas.map(g => {
    const pr = provas.filter(r => r.categoria === 'Simulado de módulo' && g.nome === (/pedi/i.test(r.nome) ? 'Pediátrica' : r.nome.replace('Ciências ', ''))).at(-1);
    if (!pr) return null;
    const rv = resumo(blocosTodos.filter(r => r.data <= pr.data && porId.get(r.aulaId).modulo === g.nome));
    return rv.q ? { nome: g.nome, revisao: rv.p, qRev: rv.q, prova: resumo([pr]).p, qProva: pr.acertos + pr.erros, data: pr.data } : null;
  }).filter(Boolean);

  const prev = cron.aulas.filter(a => a.data <= dia).length;
  return { ini, dias, nDias, geral: resumo(blocos), geralAnt: resumo(ant), mud: mudou(resumo(ant), resumo(blocos)), mistas: resumo(mistos), questoes: resumo(tudo).q,
    diasEstudo: porDia.size, porDia, temas, listas, contagem, areas, tipos, semanas, dSemana,
    ordem: ordem.map((l, i) => ({ nome: i === 5 ? '6ª ou mais' : `${i + 1}ª`, n: l.length, ...somaB(l) })), intervalos, evolucao, recuperacao, comparacao, provas,
    aulas: { feitas: temas.filter(t => t.s).length, previstas: prev, atrasadas: cron.aulas.filter(a => a.data < dia && !est[a.n]).length } };
}
