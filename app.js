'use strict';
{
/* ---------- dados ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VAZIO = { base: { regs: [], lembretes: [], duvidas: {}, docs: [] }, fila: [], conf: { url: '', chave: '' }, ultima: '', aviso: '', ocultar: false, comCompra: false, carros: {} };
let E;
try { E = { ...structuredClone(VAZIO), ...JSON.parse(localStorage.getItem('carro') || '{}') }; } catch { E = structuredClone(VAZIO); }
const gravar = () => {
  try { localStorage.setItem('carro', JSON.stringify(E)); return true; }
  catch { avisar('Sem espaço no celular para salvar'); return false; }
};
const novoId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const TIPOS = [['Pedágio', 'Custos regulares'], ['Estacionamento', 'Custos regulares'], ['Lavagem', 'Custos regulares'], ['Troca de óleo', 'Manutenção e reparos'], ['Revisão', 'Manutenção e reparos'],
  ['Pneus', 'Manutenção e reparos'], ['Reparo de pneu', 'Manutenção e reparos'], ['Bateria', 'Manutenção e reparos'], ['Correia dentada', 'Manutenção e reparos'], ['Oficina / reparo', 'Manutenção e reparos'],
  ['Peças e acessórios', 'Manutenção e reparos'], ['IPVA', 'Impostos, licenças e seguro'], ['Licenciamento', 'Impostos, licenças e seguro'], ['Seguro', 'Impostos, licenças e seguro'], ['Multa', 'Impostos, licenças e seguro']];
const COMB = ['Gas. Comum', 'Gas. Aditivada', 'Etanol'];
const PAG = ['Cartão de crédito', 'Pix', 'Cartão de débito', 'Dinheiro', 'Boleto'];
const CARROS = { meu: 'Meu carro', alugado: 'Alugado', parente: 'De parente' };
const GRUPOS = [['Combustível', 'var(--bar)'], ['Manutenção e reparos', 'var(--ink)'], ['Impostos, licenças e seguro', '#8c6fd1'], ['Custos regulares', '#e58a2b']];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESLONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/* A aba "Outros carros" não tem colunas de odômetro e tanque: vão no começo da observação, "Odômetro: 221.900 km · Tanque cheio · Abasteceu fora do app · resto". */
const KMOBS = /^(?:Odômetro: ([\d.]+) km(?: · |$))?(Tanque cheio(?: · |$))?(Abasteceu fora do app(?: · |$))?/;
function separarKm(r) {
  if (r.carro === 'meu') return r;
  const m = KMOBS.exec(r.obs || '');
  return { ...r, km: m[1] ? +m[1].replace(/\./g, '') : r.km || '', cheio: !!m[2], fora: !!m[3], obs: (r.obs || '').slice(m[0].length) };
}
const juntarKm = r => r.carro === 'meu' ? r : { ...r, km: '', obs: [r.km ? `Odômetro: ${nf(r.km)} km` : '', r.carro === 'parente' && r.tipo === 'abast' && r.cheio ? 'Tanque cheio' : '', r.carro === 'parente' && r.tipo === 'abast' && r.fora ? 'Abasteceu fora do app' : '', r.obs].filter(Boolean).join(' · ') };

/** O que a planilha tem, mais o que ainda está na fila. */
function visao() {
  const regs = new Map(E.base.regs.map(r => [r.id, separarKm(r)])), lem = new Map(E.base.lembretes.map(l => [l.nome, l])), duv = { ...E.base.duvidas };
  for (const o of E.fila) {
    if (o.op === 'salvar') regs.set(o.reg.id, { ...separarKm(o.reg), status: regs.get(o.reg.id)?.status || '', pend: true, erro: o.erro });
    else if (o.op === 'apagar') { regs.delete(o.id); delete duv[o.id]; }
    else if (o.op === 'decidir') delete duv[o.id];
    else if (o.op === 'lembrete') { if (o.antigo && o.antigo !== o.item.nome) lem.delete(o.antigo); lem.set(o.item.nome, o.item); }
    else if (o.op === 'apagarLembrete') lem.delete(o.nome);
  }
  const L = [...regs.values()].sort((a, b) => a.data < b.data ? 1 : a.data > b.data ? -1 : (b.km || 0) - (a.km || 0));
  for (const k of ['meu', 'parente']) {
    let ant = null, litros = 0, tanque = new Set(), falta = false; // falta: há litros que não foram lançados neste trecho
    for (const r of [...L].reverse()) {
      if (r.tipo !== 'abast' || r.carro !== k) continue;
      delete r.kml; delete r.trecho; delete r.queimou; litros += +r.litros || 0; if (k === 'parente' && r.fora) falta = true;
      if (!r.cheio || !r.km) { tanque.add(r.comb); continue; }
      if (ant !== null && r.km > ant && litros && !falta) { r.trecho = r.km - ant; r.ltrecho = litros; r.kml = r.trecho / litros;
        // O trecho foi rodado com o que estava no tanque, não com o que entrou agora.
        r.queimou = tanque.size === 1 ? [...tanque][0] : 'Mistura'; }
      ant = r.km; litros = 0; falta = false; tanque = new Set([r.comb]);
    }
  }
  return { regs: L, deste: L.filter(r => r.carro === carro), meus: L.filter(r => r.carro === 'meu'), lembretes: [...lem.values()], duvidas: duv, km: Math.max(0, ...L.filter(r => r.carro === 'meu').map(r => +r.km || 0)) };
}
const custo = r => r.carro === carro && r.grupo !== 'Compra do carro';
const soma = (l, f = r => r.valor) => l.reduce((t, r) => t + (+f(r) || 0), 0);
const grupoDe = r => r.tipo === 'abast' ? 'Combustível' : r.grupo;

/* ---------- formatos ---------- */
const nf = (n, c = 0) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
const rs = n => 'R$ ' + (E.ocultar ? '••••' : nf(n, 2));
const p2 = n => String(n).padStart(2, '0');
const agora = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
const dia = s => { const [a, m, d] = s.slice(0, 10).split('-'); return `${+d} ${MESES[m - 1]}${a === String(new Date().getFullYear()) ? '' : ' ' + a}`; };
/** "1.234,56", "1234.56" e "162.516" (milhar) */
function ler(s, milhar) {
  s = String(s ?? '').replace(/[^\d.,]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1 || (milhar && /\.\d{3}$/.test(s))) s = s.replace(/\./g, '');
  return parseFloat(s);
}
const campoNum = (n, c) => n === '' || n == null || isNaN(n) ? '' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: Math.min(c, 2), maximumFractionDigits: c, useGrouping: false });

const I = {
  posto: '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M7 7h4v4H7zM14 12h2a2 2 0 0 1 2 2v3a1.500 1.500 0 0 0 3 0V9l-3-3"/>', vaga: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M10 17V8h3a2.500 2.500 0 0 1 0 5h-3"/>',
  carro: '<path d="M5 16.500H3.500V12c0-4 1-5.500 4.500-5.500h4.500c2 0 3 .7 4 2L18.500 11l1.500.500c1 .3 1.500 1 1.500 2v3H19M9 16.500h6"/><circle cx="7" cy="16.500" r="2"/><circle cx="17" cy="16.500" r="2"/>', gira: '<path d="M20 11a8 8 0 0 0-14.500-3.500L4 9M4 4v5h5M4 13a8 8 0 0 0 14.500 3.500L20 15M20 20v-5h-5"/>', gota: '<path d="M12 3c4 5 6 7.500 6 11a6 6 0 0 1-12 0c0-3.500 2-6 6-11z"/>', via: '<path d="M8 4 4 20M16 4l4 16M12 5v3M12 11v3M12 17v3"/>', nuvem: '<path d="M7 18a4 4 0 0 1-.500-8 6 6 0 0 1 11.500 1.500A3.300 3.300 0 0 1 17.500 18zM12 11v4"/>',
  casa: '<path d="M4 11l8-7 8 7v9H4z"/>', lista: '<path d="M5 6h14M5 12h14M5 18h9"/>', graf: '<path d="M5 20v-7M12 20V5M19 20v-10"/>', sino: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>', mais: '<path d="M12 5v14M5 12h14"/>',
  chave: '<path d="M14.500 6a4 4 0 0 0-5 5L4 16.500V20h3.500L13 14.500a4 4 0 0 0 5-5L15.500 12 12 8.500z"/>', doc: '<path d="M6 3h8l4 4v14H6zM9 12h6M9 16h6"/>', volta: '<path d="M15 5l-7 7 7 7"/>', ajuste: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', olho: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>', olhoFora: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM4 20L20 4"/>', clipe: '<path d="M19 11l-8 8a4.500 4.500 0 0 1-6.400-6.400l8.500-8.500a3 3 0 0 1 4.300 4.300l-8.400 8.400a1.500 1.500 0 0 1-2.200-2.200L14 7.500"/>', ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>'
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const icDe = r => r.tipo === 'abast' ? 'posto' : /pedag/.test(norm(r.cat)) ? 'via' : /estac/.test(norm(r.cat)) ? 'vaga' : /lav/.test(norm(r.cat)) ? 'gota' : r.grupo === 'Impostos, licenças e seguro' ? 'doc' : 'chave';
const nomeDe = r => r.tipo === 'abast' ? 'Combustível' : r.cat;

const docsDe = id => (E.base.docs || []).filter(d => d.reg === id);
const linhaDoc = d => { const r = d.reg && E.base.regs.find(x => x.id === d.reg); return /^https:\/\/(drive|docs)\.google\.com\//.test(d.link) ? `<a class="lin" href="${esc(d.link)}" target="_blank" rel="noopener noreferrer"><span class="bola">${ic('clipe')}</span><span class="meio">${esc(d.nome)}<span>${esc([d.tipo, d.data && dia(d.data), r && tela === 'historico' ? nomeDe(r) + ' ' + rs(r.valor) : '', d.obs].filter(Boolean).join(' · '))}</span></span></a>` : ''; };

/* ---------- telas ---------- */
let tela = 'inicio', arg = {}, filtro = 'tudo', busca = '', limite = 60, periodo = '12';
let ultimaTela = '', carro = 'meu'; // o app sempre abre no meu carro
/* Modelo, placa e marca: o que foi digitado neste celular ou, sem isso, a linha "carro-meu" / "carro-parente" da aba Documentos. */
const FROTA = ['meu', 'parente'], ehCarro = d => /^carro-/.test(d.reg);
function dadosCarro(k) {
  const c = E.carros[k];
  if (c && (c.modelo || c.placa || c.marca)) return c;
  const d = (E.base.docs || []).find(x => x.reg === 'carro-' + k);
  return d ? { modelo: d.nome, placa: d.obs, marca: Object.keys(MARCAS).find(m => norm(MARCAS[m][0]) === norm(d.tipo)) || '' } : {};
}
const nomeCarro = k => dadosCarro(k).placa || dadosCarro(k).modelo || CARROS[k];
const bolaCarro = k => { const m = MARCAS[dadosCarro(k).marca]; return `<span class="bola">${m ? `<svg class="marca" viewBox="0 0 24 24" aria-hidden="true"><path d="${m[1]}"/></svg>` : ic('carro')}</span>`; };
const modeloCarro = k => { const c = dadosCarro(k); return c.placa ? c.modelo || '' : c.modelo ? '' : 'Toque para informar a placa'; };
const seletor = () => `<button class="qual" data-a="escolherCarro" aria-label="Trocar de carro. Atual: ${esc(nomeCarro(carro))}">${bolaCarro(carro)}<span class="meio">${esc(nomeCarro(carro))}<span>${esc(modeloCarro(carro))}</span></span><span aria-hidden="true">▾</span></button>`;
function escolherCarro() {
  const d = $('#dialogo');
  d.innerHTML = `<div><h2>Qual carro?</h2>${FROTA.map(k => `<button class="lin" value="${k}" ${k === carro ? 'aria-current="true"' : ''}>${bolaCarro(k)}<span class="meio">${esc(nomeCarro(k))}<span>${esc([dadosCarro(k).placa && dadosCarro(k).modelo, k === 'meu' ? 'padrão' : ''].filter(Boolean).join(' · '))}</span></span>${k === carro ? ic('ok') : ''}</button>`).join('')}<button class="sec" value="editar">Editar modelo, placa e marca</button></div>`;
  d.returnValue = ''; d.onclick = e => { const b = e.target.closest('button'); if (b) d.close(b.value); else if (e.target === d) d.close(''); };
  d.onclose = () => { const x = d.returnValue; if (x === 'editar') ir('carros', {}, true); else if (FROTA.includes(x)) { carro = x; limite = 60; desenhar(); scrollTo(0, 0); } };
  d.showModal();
}
function carros() {
  return `${topoSub('Carros')}<form id="fk" novalidate>${[['meu', 'Meu carro'], ['parente', 'Carro de parente']].map(([k, t]) => { const c = dadosCarro(k); return `<h2>${t}</h2>
  <label class="campo"><span>Modelo</span><input id="k-${k}-modelo" maxlength="30" autocomplete="off" value="${esc(c.modelo)}"></label>
  <div class="dois"><label class="campo"><span>Placa</span><input id="k-${k}-placa" maxlength="8" autocomplete="off" autocapitalize="characters" value="${esc(c.placa)}"></label>
  <label class="campo"><span>Marca</span><select id="k-${k}-marca"><option value="">Outra</option>${Object.entries(MARCAS).map(([m, [n]]) => `<option value="${m}" ${c.marca === m ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>`; }).join('')}
  <button class="pri">Salvar</button><p class="mut">O que você mudar aqui vale só neste aparelho.</p></form>`;
}
function ir(t, a = {}, sub = false) {
  if (sub) history.pushState({ t }, '');
  tela = t; arg = a; desenhar(); scrollTo(0, 0);
}
// Ao puxar para atualizar, o app reabre na mesma tela.
const ABAS = ['inicio', 'historico', 'relatorios', 'lembretes'];
function lembrarTela() { if (ABAS.includes(tela)) try { sessionStorage.setItem('tela', JSON.stringify([tela, filtro, periodo, carro])); } catch { /* sem armazenamento de sessão */ } }
function retomarTela() { try { const [t, f, p, c] = JSON.parse(sessionStorage.getItem('tela')); if (ABAS.includes(t)) { tela = t; filtro = f === 'outros' ? 'tudo' : f; periodo = p; if (FROTA.includes(c)) carro = c; } } catch { /* primeira abertura */ } }
function desenhar() {
  lembrarTela();
  const v = visao();
  $('#tela').innerHTML = ({ inicio, historico, relatorios, lembretes, form, formLembrete, ajustes, duvidas, carros })[tela](v);
  $('#tela').dataset.tela = tela;
  $('#nav').innerHTML = [['inicio', 'Início', 'casa'], ['historico', 'Histórico', 'lista'], ['relatorios', 'Relatórios', 'graf'], ['lembretes', 'Lembretes', 'sino']]
    .map(([t, n, i]) => `<button data-a="ir" data-t="${t}" class="${tela === t ? 'on' : ''}" ${tela === t ? 'aria-current="page"' : ''}>${ic(i)}<span>${n}</span></button>`).join('');
  if (tela === 'relatorios') grafico(v);
  if (tela === 'form') prepararForm();
}
const botaoOlho = () => `<button class="icone" data-a="ocultar" aria-label="${E.ocultar ? 'Mostrar valores' : 'Ocultar valores'}">${ic(E.ocultar ? 'olhoFora' : 'olho')}</button>`;
const topo = (t, olho) => `<header class="topo"><h1>${t}</h1>${olho ? botaoOlho() : ''}</header>`;
const topoSub = t => `<header class="topo"><div><button class="icone" data-a="voltar" aria-label="Voltar" style="margin-left:-12px">${ic('volta')}</button><h1 style="font-size:21px">${t}</h1></div></header>`;
function linha(r) {
  const st = r.erro ? 'não enviado: ' + r.erro : r.pend ? 'aguardando envio' : r.status === 'Decidir' ? 'conferir no financeiro' : '';
  const sub = [dia(r.data), r.tipo === 'abast' ? nf(r.litros, 1) + ' L' : '', r.carro !== 'meu' && r.km ? nf(r.km) + ' km' : '', docsDe(r.id).length ? 'com nota' : '', r.kml ? nf(r.kml, 1) + ' km/l' : '', r.carro === 'parente' && r.fora ? 'abasteceu fora do app' : '', r.carro !== carro ? nomeCarro(r.carro) : '', st].filter(Boolean).join(' · ');
  return `<button class="lin" data-a="abrir" data-id="${esc(r.id)}"><span class="bola">${ic(icDe(r))}</span><span class="meio">${esc(nomeDe(r))}<span>${esc(sub)}</span></span><span class="val">${rs(r.valor)}</span></button>`;
}
function botaoSinc() {
  const n = E.fila.length;
  const t = !E.conf.url ? (n ? `${n} no celular` : 'Conectar') : sincronizando ? (n ? 'Enviando' : 'Atualizando') : n ? `${n} pendente${n > 1 ? 's' : ''}` : 'Em dia';
  return `<button class="sinc ${n ? 'pend' : ''}" data-a="${E.conf.url ? 'sinc' : 'ajustes'}">${ic(n || !E.conf.url ? 'nuvem' : sincronizando ? 'gira' : 'ok')}${t}</button>`;
}
function inicio(v) {
  const h = new Date(), mk = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}`;
  const ms = [5, 4, 3, 2, 1, 0].map(i => new Date(h.getFullYear(), h.getMonth() - i, 1)).map(d => ({ n: MESES[d.getMonth()], v: soma(v.deste.filter(r => custo(r) && r.data.startsWith(mk(d)))) }));
  const mx = Math.max(1, ...ms.map(m => m.v)), ab = v.deste.filter(r => r.kml).slice(0, 5), meu = carro === 'meu', odo = meu ? v.km : Math.max(0, ...v.deste.map(r => +r.km || 0));
  const prox = !meu ? [] : v.lembretes.map(l => ({ l, s: situ(l, v.km) })).filter(x => x.s.nome !== 'Em dia');
  const nd = Object.keys(v.duvidas).length;
  return `<header class="topo home"><h1 class="so-leitor">Meu carro</h1>${seletor()}<div>${botaoOlho()}<button class="icone" data-a="ajustes" aria-label="Ajustes">${ic('ajuste')}</button></div></header>
  <div class="col"><div><div class="topo estado"><p class="mut">Gasto em ${MESLONGO[h.getMonth()]}</p>${botaoSinc()}</div><div class="total">${rs(ms[5].v)}</div></div>
  <div class="barras" role="img" aria-label="${ms.map(m => m.n + ' ' + rs(m.v)).join(', ')}">${ms.map((m, i) => `<div class="${i === 5 ? 'on' : ''}"><i style="height:${m.v / mx * 100}%"></i>${m.n}</div>`).join('')}</div>
  ${!meu && !ab.length ? '' : `<div class="tres"><div><b>${ab.length ? nf(soma(ab, r => r.trecho) / soma(ab, r => r.ltrecho), 1) + ' km/l' : '–'}</b>média recente</div><div><b>${odo ? nf(odo) + ' km' : '–'}</b>último odômetro registrado</div><div><b>${ab.length ? nf(ab[0].kml, 1) + ' km/l' : '–'}</b>último trecho</div></div>`}
  ${nd ? `<button class="faixa" data-a="duvidas"><span><b>${nd} gasto${nd > 1 ? 's' : ''} para conferir</b>Pode já estar no Controle Financeiro</span>${'›'}</button>` : ''}
  ${prox.map(x => `<button class="faixa" data-a="ir" data-t="lembretes"><span><b>${esc(x.l.nome)}</b>${x.s.texto}</span>›</button>`).join('')}</div>
  <div class="col"><div class="atalhos">${[['abast', 'Abastecer', 'posto'], ['Pedágio', 'Pedágio', 'via'], ['Estacionamento', 'Vaga', 'vaga'], ['Lavagem', 'Lavagem', 'gota']].map(([c, n, i]) => `<button data-a="novo" data-c="${c}">${ic(i)}${n}</button>`).join('')}</div>
  <section class="ult"><h2>Últimos lançamentos</h2>${v.deste.slice(0, 8).map(linha).join('') || `<p class="mut">Nenhum lançamento ainda.${E.conf.url ? '' : ' Conecte a planilha para trazer o histórico.'}</p>`}</section>
  <button class="pri" data-a="novo" data-c="">${ic('mais')}Outro gasto</button></div>`;
}
function historico(v) {
  return `${topo('Histórico', true)}${seletor()}<label class="campo"><span>Buscar</span><input id="busca" type="search" value="${esc(busca)}" placeholder="Posto, tipo, observação"></label>
  <div class="chips">${[['tudo', 'Tudo'], ['abast', 'Abastecimentos'], ['gasto', 'Gastos'], ['docs', 'Notas e documentos']].map(([k, n]) => `<button data-a="filtro" data-k="${k}" aria-pressed="${filtro === k}">${n}</button>`).join('')}</div><div id="lista">${listar(v)}</div>`;
}
function listar(v) {
  const q = norm(busca);
  if (filtro === 'docs') return (E.base.docs || []).filter(d => !ehCarro(d)).filter(d => !q || norm([d.nome, d.tipo, d.obs].join(' ')).includes(q)).sort((a, b) => a.data < b.data ? 1 : -1).map(linhaDoc).join('') || '<p class="mut">Nenhum documento aqui. As notas ficam no Google Drive e aparecem depois de ligadas a um lançamento.</p>';
  const l = v.deste.filter(r => (filtro === 'tudo' || r.tipo === filtro) && (!q || norm([nomeDe(r), r.local, r.obs, r.comb, r.data].join(' ')).includes(q)));
  let m = '', o = '';
  for (const r of l.slice(0, limite)) {
    const k = r.data.slice(0, 7);
    if (k !== m) { m = k; o += `<h2 style="margin-top:14px;display:flex;justify-content:space-between"><span>${MESLONGO[k.slice(5) - 1]} ${k.slice(0, 4)}</span><span class="mut">${rs(soma(l.filter(x => x.data.startsWith(k))))}</span></h2>`; }
    o += linha(r);
  }
  return (o || '<p class="mut">Nada encontrado.</p>') + (l.length > limite ? '<button class="sec" data-a="mais">Mostrar mais</button>' : '');
}
function noPeriodo(v) {
  if (periodo === 'tudo') return v.deste;
  if (periodo === '12') { const d = new Date(); d.setFullYear(d.getFullYear() - 1); const c = agora(d); return v.deste.filter(r => r.data > c); }
  return v.deste.filter(r => r.data.startsWith(periodo));
}
function relatorios(v) {
  const l = noPeriodo(v), g = l.filter(custo), anos = [...new Set(v.deste.map(r => r.data.slice(0, 4)))].sort().reverse();
  const compra = soma(l.filter(r => r.grupo === 'Compra do carro')), com = compra && E.comCompra, t = soma(g) + (com ? compra : 0);
  const partes = GRUPOS.map(([n, c]) => [n, c, soma(g.filter(r => grupoDe(r) === n))]).concat(com ? [['Compra do carro', '#2a9d94', compra]] : []);
  const kms = l.map(r => +r.km).filter(Boolean), antes = v.deste.find(r => r.km && l.length && r.data < l[l.length - 1].data);
  const km = kms.length ? Math.max(...kms) - (antes ? +antes.km : Math.min(...kms)) : 0;
  const ab = l.filter(r => r.kml), fu = l.filter(r => r.tipo === 'abast'), meu = carro === 'meu', cons = meu || ab.length;
  const kml = ab.length ? soma(ab, r => r.trecho) / soma(ab, r => r.ltrecho) : 0;
  return `${topo('Relatórios', true)}${seletor()}<label class="campo"><span>Período</span><select id="periodo">${[['12', 'Últimos 12 meses'], ...anos.map(a => [a, a]), ['tudo', 'Desde o início']].map(([k, n]) => `<option value="${k}" ${k === periodo ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <div class="col"><div><p class="mut">Gasto no período</p><div class="total">${rs(t)}</div></div>
  ${compra ? `<label class="liga"><span>Incluir a compra do carro<span>${rs(compra)} no total e no custo por km</span></span><input type="checkbox" id="com-compra" ${E.comCompra ? 'checked' : ''}></label>` : ''}
  ${!cons ? '' : !meu ? `<div class="tres"><div><b>${nf(soma(ab, r => r.trecho))} km</b>medidos</div><div><b>${rs(soma(fu) / soma(fu, r => r.litros) / kml)}</b>combustível/km</div><div><b>${nf(kml, 1)} km/l</b>consumo</div></div>` : `<div class="tres"><div><b>${nf(km)} km</b>rodados</div><div><b>${km ? rs(t / km) : '–'}</b>por km</div><div><b>${kml ? nf(kml, 1) + ' km/l' : '–'}</b>consumo</div></div>`}
  <section><h2>Para onde foi</h2>${partes.map(([n, c, x]) => `<div class="grupo"><span>${n}</span><b>${rs(x)}</b><i style="--w:${t ? x / t * 100 : 0}%;--c:${c}"></i></div>`).join('')}</section>
  ${!cons ? '' : `<section><h2>Consumo médio por ${periodo === 'tudo' ? 'ano' : 'mês'} (km/l)</h2><svg class="graf" id="graf" role="img" aria-label="Consumo em km por litro ao longo do período"></svg></section>`}
  </div><div class="col"><section><h2>Combustível</h2><div class="tres"><div><b>${nf(soma(fu, r => r.litros))} L</b>abastecidos</div><div><b>${fu.length ? rs(soma(fu) / soma(fu, r => r.litros)) : '–'}</b>média por litro</div><div><b>${fu.length}</b>abastecimentos</div></div></section>
  ${cons ? porCombustivel(fu, ab) : ''}</div>`;
}
const CORCOMB = { 'Gas. Comum': 'var(--bar)', 'Gas. Aditivada': '#8c6fd1', Etanol: '#2a9d94' };
function porCombustivel(fu, ab) {
  const nomes = [...new Set([...fu.map(r => r.comb), ...ab.map(r => r.queimou)])].filter(Boolean), total = soma(fu);
  const tipos = nomes.map(n => {
    const f = fu.filter(r => r.comb === n), k = ab.filter(r => r.queimou === n), lt = soma(f, r => r.litros), km = soma(k, r => r.trecho);
    return { n, vezes: f.length, lt, gasto: soma(f), preco: lt ? soma(f) / lt : 0, kml: km ? km / soma(k, r => r.ltrecho) : 0 };
  }).sort((a, b) => b.gasto - a.gasto);
  if (!tipos.length) return '';
  return `<section><h2>Por tipo de combustível</h2>${tipos.map(t => `<div class="comb"><div class="grupo"><span>${esc(t.n)}</span><b>${t.vezes ? rs(t.gasto) : ''}</b><i style="--w:${total ? t.gasto / total * 100 : 0}%;--c:${CORCOMB[t.n] || '#e58a2b'}"></i></div>
  <div class="tres"><div><b>${t.kml ? nf(t.kml, 1) + ' km/l' : '–'}</b>consumo</div><div><b>${t.preco ? rs(t.preco) : '–'}</b>por litro</div><div><b>${t.kml && t.preco ? rs(t.preco / t.kml) : '–'}</b>por km</div></div>
  <p class="mut">${t.vezes ? `${t.vezes} abastecimento${t.vezes > 1 ? 's' : ''}, ${nf(t.lt)} L` : 'Trechos com mais de um combustível no tanque'}</p></div>`).join('')}
  <p class="mut">O consumo considera o combustível que estava no tanque em cada trecho.</p></section>`;
}
function grafico(v) {
  const s = $('#graf'), n = periodo === 'tudo' ? 4 : 7, m = new Map();
  if (!s) return;
  for (const r of noPeriodo(v).filter(r => r.kml).reverse()) { const k = r.data.slice(0, n); m.set(k, [...(m.get(k) || []), r]); }
  if (!m.size) { s.outerHTML = '<p class="mut">Nenhum consumo calculado neste período.</p>'; return; }
  // Média ponderada: km rodados / litros, igual ao consumo do período.
  const d = [...m].map(([k, l]) => [n === 4 ? k : MESES[k.slice(5) - 1], soma(l, r => r.trecho) / soma(l, r => r.ltrecho)]);
  const W = s.clientWidth, H = 190, max = Math.max(...d.map(x => x[1])), c = W / d.length, larg = Math.min(44, c * .72);
  s.setAttribute('aria-label', 'Consumo médio em km por litro: ' + d.map(([k, y]) => `${k}, ${nf(y, 1)}`).join('; '));
  s.innerHTML = d.map(([k, y], i) => {
    const h = y / max * (H - 48), x = c * i + c / 2, t = H - 24 - h;
    return `<rect x="${(x - larg / 2).toFixed(1)}" y="${t.toFixed(1)}" width="${larg.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="var(--bar)"/><text class="v" x="${x}" y="${(t - 7).toFixed(1)}" text-anchor="middle">${nf(y, 1)}</text><text x="${x}" y="${H - 6}" text-anchor="middle">${k}</text>`;
  }).join('');
}

/* ---------- lembretes ---------- */
function situ(l, km) {
  const pk = l.cadaKm && l.km ? l.km + l.cadaKm : null;
  let pd = null, fd = null;
  if (l.cadaMeses && l.data) { const [a, m, d] = l.data.split('-').map(Number), ult = new Date(a, m - 1 + l.cadaMeses + 1, 0).getDate(); pd = new Date(a, m - 1 + l.cadaMeses, Math.min(d, ult)); const h = new Date(); fd = Math.round((pd - new Date(h.getFullYear(), h.getMonth(), h.getDate())) / 864e5); }
  const fk = pk ? pk - km : null, venc = (fk !== null && fk < 0) || (fd !== null && fd < 0), perto = (fk !== null && fk <= 1000) || (fd !== null && fd <= 30);
  const partes = [];
  if (fk !== null) partes.push(fk < 0 ? `passou ${nf(-fk)} km` : `faltam ${nf(fk)} km`);
  if (fd !== null) partes.push(fd < 0 ? `venceu há ${-fd} dia${fd === -1 ? '' : 's'}` : fd === 0 ? 'vence hoje' : fd > 90 ? `${nf(Math.round(fd / 30.4))} meses` : `${fd} dia${fd === 1 ? '' : 's'}`);
  const usoK = pk ? 1 - fk / l.cadaKm : 0, usoD = fd !== null ? 1 - fd / (l.cadaMeses * 30.44) : 0;
  return { nome: venc ? 'Vencido' : perto ? 'Perto' : 'Em dia', texto: partes.join(' ou ') || 'sem prazo definido', uso: Math.min(1, Math.max(0, usoK, usoD)), ordem: Math.min(fk === null ? 1e9 : fk / 40, fd === null ? 1e9 : fd) };
}
function lembretes(v) {
  const l = v.lembretes.map(x => ({ x, s: situ(x, v.km) })).sort((a, b) => a.s.ordem - b.s.ordem);
  return `${topo('Lembretes')}${l.map(({ x, s }) => `<button class="lem" data-a="lembrete" data-n="${esc(x.nome)}"><span class="t"><span>${esc(x.nome)}</span><span class="selo ${s.nome}">${s.nome}</span></span><i style="--w:${s.uso * 100}%"></i><span class="mut">${s.texto}</span></button>`).join('') || '<p class="mut">Nenhum lembrete.</p>'}
  <button class="pri" data-a="lembrete" data-n="">${ic('mais')}Novo lembrete</button><p class="mut">Os avisos aparecem na tela inicial quando faltarem 1.000 km ou 30 dias.</p>`;
}
function formLembrete(v) {
  const l = v.lembretes.find(x => x.nome === arg.n) || { nome: '', data: agora().slice(0, 10), km: v.km || '', cadaKm: '', cadaMeses: '', obs: '' };
  return `${topoSub(arg.n ? 'Editar lembrete' : 'Novo lembrete')}<form id="fl" novalidate>
  <label class="campo"><span>Nome</span><input id="l-nome" value="${esc(l.nome)}" maxlength="60"></label>
  <div class="dois"><label class="campo"><span>Feito em</span><input id="l-data" type="date" value="${esc(l.data)}"></label><label class="campo"><span>Com quantos km</span><input id="l-km" inputmode="numeric" value="${esc(l.km)}"></label></div>
  <div class="dois"><label class="campo"><span>Repetir a cada (km)</span><input id="l-ckm" inputmode="numeric" value="${esc(l.cadaKm)}"></label><label class="campo"><span>Repetir a cada (meses)</span><input id="l-cm" inputmode="numeric" value="${esc(l.cadaMeses)}"></label></div>
  <label class="campo"><span>Observação</span><input id="l-obs" value="${esc(l.obs)}"></label><p class="erro" id="erro" role="alert"></p>
  <button class="pri">Salvar</button>${arg.n ? '<button type="button" class="sec perigo" data-a="apagarLembrete">Apagar lembrete</button>' : ''}</form>`;
}

/* ---------- lançamento ---------- */
let F = null;
function novo(c) {
  const v = visao(), u = v.deste.find(r => r.tipo === 'abast') || v.meus.find(r => r.tipo === 'abast'), pag = v.regs.find(r => r.pag)?.pag || PAG[0], ab = c === 'abast';
  F = { reg: { id: novoId(), tipo: ab ? 'abast' : 'gasto', carro, data: agora(), km: '', valor: '', pag, obs: '', fin: 'sim', ...(ab ? { comb: u?.comb || COMB[0], preco: '', litros: '', cheio: true, local: u?.carro === carro ? u.local || '' : '' } : { cat: c, grupo: '', local: '' }) }, novo: true, ordem: [], dataMexida: false, reiniciar: true };
  ir('form', {}, true);
}
function form(v) {
  const r = F.reg, ab = r.tipo === 'abast', hist = r.status === 'Histórico';
  const locais = [...new Set(v.regs.filter(x => x.tipo === r.tipo && x.local && (ab || !r.cat || x.cat === r.cat)).map(x => x.local))].slice(0, 25);
  const tipos = TIPOS.map(t => t[0]); if (!ab && r.cat && !tipos.includes(r.cat)) tipos.unshift(r.cat);
  const chips = (nome, l, val) => `<div class="chips" role="group" aria-label="${nome}">${l.map(([k, n]) => `<button type="button" data-a="chip" data-f="${nome}" data-v="${esc(k)}" aria-pressed="${k === val}">${esc(n)}</button>`).join('')}</div>`;
  const cb = ab && r.comb && !COMB.includes(r.comb) ? [...COMB, r.comb] : COMB;
  const lem = !ab && r.carro === 'meu' && r.cat && lembreteDe(v, r.cat);
  const ultKm = r.carro === 'parente' ? Math.max(0, ...v.regs.filter(x => x.carro === 'parente' && x.id !== r.id).map(x => +x.km || 0)) : 0;
  return `${topoSub(F.novo ? (ab ? 'Abastecer' : r.cat || 'Novo gasto') : ab ? 'Abastecimento' : esc(r.cat))}<form id="fr" novalidate>
  ${chips('carro', [...FROTA, ...(FROTA.includes(r.carro) ? [] : [r.carro])].map(k => [k, nomeCarro(k)]), r.carro)}
  ${ab ? '' : `<div class="campo"><span>Tipo de gasto</span>${chips('cat', tipos.map(t => [t, t]), r.cat)}</div>`}
  ${ab ? `${r.carro === 'meu' ? `<label class="campo grande"><span>Odômetro (km)${v.km ? ', último: ' + nf(v.km) : ''}</span><input id="f-km" inputmode="numeric" autocomplete="off" value="${esc(r.km)}"></label>` : ''}
  <label class="campo grande"><span>Valor total (R$)</span><input id="f-valor" inputmode="decimal" autocomplete="off" value="${campoNum(r.valor, 2)}"></label>
  <div class="dois"><label class="campo"><span>Preço por litro (R$)</span><input id="f-preco" inputmode="decimal" autocomplete="off" value="${campoNum(r.preco, 3)}"></label><label class="campo"><span>Litros</span><input id="f-litros" inputmode="decimal" autocomplete="off" value="${campoNum(r.litros, 3)}"></label></div>
  <p class="mut">Preencha dois dos três valores; o outro é calculado.</p>
  <div class="campo"><span>Combustível</span>${chips('comb', cb.map(c => [c, c]), r.comb)}</div>
  ${r.carro !== 'alugado' ? `<label class="liga"><span>Tanque cheio<span>${r.carro === 'meu' ? 'Necessário para calcular o km/l' : 'Com o odômetro, calcula o km/l'}</span></span><input type="checkbox" id="f-cheio" ${r.cheio ? 'checked' : ''}></label>` : ''}
  ${r.carro === 'parente' ? `<label class="liga"><span>Houve abastecimento fora do app?<span>Desde o último lançado. Se sim, o km/l deste trecho não é calculado</span></span><input type="checkbox" id="f-fora" ${r.fora ? 'checked' : ''}></label>` : ''}`
  : `<label class="campo grande"><span>Valor (R$)</span><input id="f-valor" inputmode="decimal" autocomplete="off" value="${campoNum(r.valor, 2)}"></label>`}
  <label class="campo"><span>${ab ? 'Posto' : 'Local (opcional)'}</span><input id="f-local" list="locais" maxlength="80" value="${esc(r.local)}"><datalist id="locais">${locais.map(x => `<option value="${esc(x)}">`).join('')}</datalist></label>
  <div class="campo"><span>Pagamento</span>${chips('pag', PAG.map(p => [p, p]), r.pag)}</div>
  <label class="campo"><span>Data e hora</span><input id="f-data" type="datetime-local" value="${esc(r.data)}"></label>
  ${!ab || r.carro !== 'meu' ? `<label class="campo"><span>Odômetro (opcional)${ultKm ? ', último: ' + nf(ultKm) : ''}</span><input id="f-km" inputmode="numeric" autocomplete="off" value="${esc(r.km)}"></label>` : ''}
  <label class="campo"><span>Observação (opcional)</span><input id="f-obs" maxlength="300" value="${esc(r.obs)}"></label>
  ${lem && F.novo ? `<label class="liga"><span>Reiniciar o lembrete<span>${esc(lem.nome)}</span></span><input type="checkbox" id="f-rein" ${F.reiniciar ? 'checked' : ''}></label>` : ''}
  ${hist ? '<p class="mut">Registro do Drivvo: fica só na planilha do carro.</p>' : `<label class="liga"><span>Enviar ao Controle Financeiro<span id="dica">${dicaFin(r)}</span></span><input type="checkbox" id="f-fin" ${r.fin !== 'nao' ? 'checked' : ''}></label>`}
  ${F.novo || !docsDe(r.id).length ? '' : `<section><h2>Notas e documentos</h2>${docsDe(r.id).map(linhaDoc).join('')}<p class="mut">Abrem no Google Drive e precisam de internet.</p></section>`}
  <p class="erro" id="erro" role="alert"></p><button class="pri">Salvar</button>${F.novo ? '' : '<button type="button" class="sec perigo" data-a="apagar">Apagar lançamento</button>'}</form>`;
}
const dicaFin = r => /^Vinculado/.test(r.status || '') ? 'Já vinculado a uma compra existente' : r.cat === 'Seguro' ? 'Deixe desligado se as parcelas já entram por lá' : r.carro === 'alugado' ? 'Entra em Viagens' : r.carro === 'parente' ? 'Entra em Parentes' : 'Entra em Veículo';
const lembreteDe = (v, cat) => { const c = norm(cat); return v.lembretes.find(l => norm(l.nome).startsWith(c) || c.startsWith(norm(l.nome))); };
function prepararForm() { if (F.novo && !F.focou) { F.focou = true; const c = F.reg.tipo === 'abast' ? $(F.reg.carro === 'meu' ? '#f-km' : '#f-valor') : F.reg.cat ? $('#f-valor') : null; c?.focus(); } }
function colher() {
  const r = F.reg, t = id => $('#f-' + id);
  if (t('km')) r.km = ler(t('km').value, true) || '';
  r.valor = ler(t('valor').value, true);
  if (r.tipo === 'abast') { r.preco = ler(t('preco').value); r.litros = ler(t('litros').value); if (t('cheio')) r.cheio = t('cheio').checked; if (t('fora')) r.fora = t('fora').checked; }
  r.local = t('local').value.trim(); r.obs = t('obs').value.trim(); r.data = t('data').value.slice(0, 16);
  if (t('fin')) r.fin = t('fin').checked ? 'sim' : 'nao';
  if (t('rein')) F.reiniciar = t('rein').checked;
}
function calcular(f) {
  const id = { 'f-valor': 'valor', 'f-preco': 'preco', 'f-litros': 'litros' }[f];
  if (!id || F.reg.tipo !== 'abast') return;
  F.ordem = [...F.ordem.filter(x => x !== id), id];
  const n = k => ler($('#f-' + k).value, k === 'valor'), tr = ['valor', 'preco', 'litros'];
  const alvo = tr.filter(k => k !== id).sort((a, b) => F.ordem.indexOf(a) - F.ordem.indexOf(b)).find((k, _, l) => l.filter(x => x !== k).every(x => n(x) > 0));
  if (!alvo || !(n(id) > 0)) return;
  const x = alvo === 'valor' ? n('preco') * n('litros') : alvo === 'preco' ? n('valor') / n('litros') : n('valor') / n('preco');
  $('#f-' + alvo).value = campoNum(+x.toFixed(alvo === 'valor' ? 2 : 3), alvo === 'valor' ? 2 : 3);
}
async function salvarForm() {
  colher();
  const r = F.reg, v = visao(), meu = r.carro === 'meu', erro = m => { $('#erro').textContent = m; $('#erro').scrollIntoView({ block: 'center' }); };
  if (r.tipo === 'gasto' && !r.cat) return erro('Escolha o tipo de gasto.');
  if (!(r.valor > 0)) return erro('Informe o valor.');
  if (r.tipo === 'abast' && !(r.litros > 0 && r.preco > 0)) return erro('Informe os litros ou o preço por litro.');
  if (r.tipo === 'abast' && meu && !(r.km > 0)) return erro('Informe o odômetro.');
  if (F.novo && !F.dataMexida) r.data = agora();
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(r.data)) return erro('Confira a data.');
  if (r.data > agora(new Date(Date.now() + 864e5))) return erro('A data está no futuro.');
  if (r.tipo === 'abast' && Math.abs(r.preco * r.litros - r.valor) > Math.max(.1, r.valor * .01)) return erro('Preço × litros não bate com o total.');
  if (r.carro !== 'alugado' && r.km) {
    const o = v.regs.filter(x => x.carro === r.carro && x.id !== r.id && x.km), a = o.find(x => x.data <= r.data), d = o.filter(x => x.data > r.data).pop();
    if (a && r.km < a.km && !await confirmar('Odômetro menor que o anterior', `Em ${dia(a.data)} estava em ${nf(a.km)} km. Salvar mesmo assim?`, 'Salvar')) return;
    if (d && r.km > d.km && !await confirmar('Odômetro maior que o seguinte', `Em ${dia(d.data)} estava em ${nf(d.km)} km. Salvar mesmo assim?`, 'Salvar')) return;
    if (meu && a && r.km - a.km > 3000 && !await confirmar('Confira o odômetro', `São ${nf(r.km - a.km)} km a mais que em ${dia(a.data)}. Está certo?`, 'Está certo')) return;
  }
  if (r.tipo === 'gasto') r.grupo = TIPOS.find(t => t[0] === r.cat)?.[1] || r.grupo || 'Manutenção e reparos';
  const reg = { ...r }; for (const k of ['pend', 'erro', 'kml', 'trecho', 'ltrecho', 'queimou', 'status']) delete reg[k];
  const lem = F.novo && meu && r.tipo === 'gasto' && F.reiniciar && lembreteDe(v, r.cat);
  E.fila = E.fila.filter(o => !(o.op === 'salvar' && o.reg.id === reg.id && !o.voando));
  E.fila.push({ opId: novoId(), op: 'salvar', reg: juntarKm(reg) });
  if (lem && (!lem.data || r.data.slice(0, 10) >= lem.data)) E.fila.push({ opId: novoId(), op: 'lembrete', item: { ...lem, data: r.data.slice(0, 10), km: r.km || (lem.cadaKm ? v.km : lem.km) || '' } });
  if (!gravar()) return;
  if (F.novo) carro = reg.carro;
  F = null; ultimaTela = '';
  history.back();
  const x = visao().regs.find(y => y.id === reg.id);
  avisar(x?.kml ? `Salvo. Fez ${nf(x.kml, 1)} km/l neste trecho.` : 'Salvo.');
  sincronizar();
}
function enfileirar(o) { E.fila.push({ opId: novoId(), ...o }); gravar(); sincronizar(); }

/* ---------- conferência com o financeiro ---------- */
function duvidas(v) {
  const l = Object.entries(v.duvidas).map(([id, c]) => ({ r: v.regs.find(x => x.id === id), c })).filter(x => x.r);
  return `${topoSub('Conferir')}<p>Achei no Controle Financeiro compras de mesmo valor e data próxima. É o mesmo gasto?</p>${l.map(({ r, c }) => `<section>${linha(r)}
  ${c.map(k => `<div class="faixa" style="background:var(--soft);margin-bottom:8px"><span><b>${esc(k.desc)}</b>${dia(k.data)} · ${esc(k.cat)}</span></div><button class="pri" style="margin-bottom:8px" data-a="mesmo" data-id="${esc(r.id)}" data-f="${esc(k.id)}">É o mesmo, vincular</button>`).join('')}
  <button class="sec" data-a="diferente" data-id="${esc(r.id)}">É outro gasto, lançar também</button></section>`).join('') || '<p class="mut">Tudo conferido.</p>'}`;
}

/* ---------- ajustes ---------- */
function ajustes() {
  return `${topoSub('Ajustes')}<form id="fc" novalidate><h2>Conexão com a planilha</h2>
  <label class="campo"><span>Endereço do servidor</span><input id="c-url" type="url" autocomplete="off" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(E.conf.url)}"></label>
  <label class="campo"><span>Chave de acesso</span><input id="c-chave" type="password" autocomplete="off" value="${esc(E.conf.chave)}"></label>
  <p class="erro" id="erro" role="alert"></p><button class="pri">Salvar e sincronizar</button></form>
  <section><h2>Situação</h2><p>${E.fila.length ? `${E.fila.length} alteraç${E.fila.length > 1 ? 'ões' : 'ão'} só neste aparelho` : 'Nada pendente'}</p><p class="mut">${E.ultima ? 'Última sincronização: ' + dia(E.ultima) + ', ' + E.ultima.slice(11) : 'Ainda não sincronizou'}</p>${E.aviso ? '<p class="erro">Os gastos estão na planilha do carro, mas o Controle Financeiro não respondeu. Tento de novo na próxima vez.</p>' : ''}</section>
  ${E.conf.url ? '<section><h2>Usar em outro aparelho</h2><p class="mut">Copie a conexão aqui, abra o app no outro aparelho e cole em "Endereço do servidor". Ela dá acesso aos dados do carro: trate como senha.</p><button class="sec" data-a="copiarConexao" style="margin-top:12px">Copiar conexão</button></section>' : ''}
  <button class="sec" data-a="copia">Baixar cópia de segurança</button>
  <p class="mut">Não limpe os dados do Chrome com lançamentos pendentes: eles existem só neste aparelho até serem enviados.</p><p class="mut">Versão 1</p>`;
}

/* ---------- sincronização ---------- */
let sincronizando = false, denovo = false;
async function sincronizar(manual) {
  if (!E.conf.url) return;
  if (sincronizando) { denovo = true; return; }
  if (!navigator.onLine) { if (manual) avisar('Sem internet. Envio quando a conexão voltar.'); return; }
  sincronizando = true; atualizarTela();
  const ops = E.fila.slice(0, 100); ops.forEach(o => o.voando = true);
  const ctl = new AbortController(), tempo = setTimeout(() => ctl.abort(), 60000);
  let msg = '';
  try {
    const q = await fetch(E.conf.url, { method: 'POST', body: JSON.stringify({ chave: E.conf.chave, ops: ops.map(({ voando, erro, ...o }) => o) }), signal: ctl.signal, credentials: 'omit' });
    const d = await q.json();
    if (d.ok) {
      const res = new Map(d.resultados.map(x => [x.opId, x]));
      E.fila = E.fila.filter(o => !res.get(o.opId)?.ok);
      E.fila.forEach(o => { const x = res.get(o.opId); if (x) o.erro = x.erro; });
      E.base = { regs: d.regs, lembretes: d.lembretes, duvidas: d.duvidas, docs: d.docs || [] }; E.ultima = agora(); E.aviso = d.aviso;
      const ruins = d.resultados.filter(x => !x.ok).length;
      msg = ruins ? 'Um lançamento não foi aceito. Veja no histórico.' : manual ? 'Tudo em dia.' : '';
    } else msg = d.erro === 'chave' ? 'Chave de acesso incorreta. Confira em Ajustes.' : 'A planilha respondeu com erro. Tente de novo.';
  } catch { if (manual) msg = 'Não consegui falar com a planilha. Os dados seguem salvos no celular.'; }
  clearTimeout(tempo); E.fila.forEach(o => delete o.voando); sincronizando = false; gravar(); atualizarTela();
  if (msg) avisar(msg);
  if (denovo) { denovo = false; sincronizar(); }
}
/** Não redesenha formulários abertos, para não perder o que está sendo digitado. */
/* O Android pode fechar o app enquanto outro está aberto: o que foi digitado fica guardado até voltar. */
function guardarRascunho() {
  if (!['form', 'formLembrete', 'carros'].includes(tela)) return;
  if (tela === 'form') colher();
  const campos = [...document.querySelectorAll('#tela form [id]')].filter(c => 'value' in c && c.tagName !== 'BUTTON').map(c => [c.id, c.type === 'checkbox' ? c.checked : c.value]);
  try { sessionStorage.setItem('rascunho', JSON.stringify({ tela, arg, F, campos, ultimaTela })); } catch { /* sem armazenamento de sessão */ }
}
function largarRascunho() { try { sessionStorage.removeItem('rascunho'); } catch { /* idem */ } }
function retomarRascunho() {
  let r; try { r = JSON.parse(sessionStorage.getItem('rascunho')); } catch { return; }
  largarRascunho();
  if (!r || (r.tela === 'form' && !r.F)) return;
  F = r.F; ultimaTela = r.ultimaTela; ir(r.tela, r.arg, true);
  for (const [id, v] of r.campos) { const c = document.getElementById(id); if (c) c.type === 'checkbox' ? c.checked = v : c.value = v; }
}
function atualizarTela() {
  if ($('#tela form')) return; // nunca redesenhar por cima do que está sendo digitado
  if (tela === 'historico') { $('#lista').innerHTML = listar(visao()); return; }
  const y = scrollY; desenhar(); scrollTo(0, y);
}

/* ---------- apoio ---------- */
let tAviso;
function avisar(m) { const a = $('#aviso'); a.textContent = m; a.classList.add('on'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('on'), 4500); }
function confirmar(t, m, sim, perigo) {
  const d = $('#dialogo');
  d.innerHTML = `<div><h2>${esc(t)}</h2><p>${esc(m)}</p><button class="pri" value="1" ${perigo ? 'style="background:#b3261e;color:#fff"' : ''}>${esc(sim)}</button><button class="sec" value="">Cancelar</button></div>`;
  return new Promise(ok => {
    d.returnValue = ''; d.showModal();
    d.onclick = e => { const b = e.target.closest('button'); if (b) d.close(b.value); };
    d.onclose = () => ok(d.returnValue === '1');
  });
}
const voltar = () => history.back();

/* ---------- eventos ---------- */
const acoes = {
  ir: b => { limite = 60; ir(b.dataset.t); }, voltar, ajustes: () => ir('ajustes', {}, true), duvidas: () => ir('duvidas', {}, true), sinc: () => sincronizar(true),
  copiarConexao: async () => { try { await navigator.clipboard.writeText(E.conf.url + '#' + E.conf.chave); avisar('Conexão copiada.'); } catch { avisar('Não consegui copiar. Tente de novo.'); } },
  novo: b => novo(b.dataset.c), escolherCarro,
  ocultar: () => { E.ocultar = !E.ocultar; gravar(); const y = scrollY; desenhar(); scrollTo(0, y); $('[data-a=ocultar]')?.focus({ preventScroll: true }); },
  abrir: b => { const r = visao().regs.find(x => x.id === b.dataset.id); if (r) { ultimaTela = tela; F = { reg: { ...r, fin: r.status === 'Não enviar' ? 'nao' : r.fin || 'sim' }, ordem: [] }; ir('form', {}, true); } },
  filtro: b => { filtro = b.dataset.k; limite = 60; desenhar(); }, mais: () => { limite += 100; $('#lista').innerHTML = listar(visao()); },
  chip: b => {
    colher(); const { f, v } = b.dataset; F.reg[f] = v;
    if (f === 'cat' && F.novo) F.reg.fin = v === 'Seguro' ? 'nao' : 'sim';
    const y = scrollY; desenhar(); scrollTo(0, y); document.querySelector(`[data-f="${f}"][aria-pressed=true]`)?.focus({ preventScroll: true });
  },
  apagar: async () => { const r = F.reg; if (await confirmar('Apagar lançamento?', `${nomeDe(r)}, ${dia(r.data)}, ${rs(r.valor)}. Se o app lançou no Controle Financeiro, sai de lá também.`, 'Apagar', true)) { E.fila = E.fila.filter(o => o.voando || !(o.op === 'salvar' && o.reg.id === r.id)); F = null; voltar(); enfileirar({ op: 'apagar', id: r.id }); avisar('Apagado.'); } },
  lembrete: b => ir('formLembrete', { n: b.dataset.n }, true),
  apagarLembrete: async () => { const n = arg.n; if (await confirmar('Apagar lembrete?', n, 'Apagar', true)) { voltar(); enfileirar({ op: 'apagarLembrete', nome: n }); } },
  mesmo: b => { enfileirar({ op: 'decidir', id: b.dataset.id, escolha: 'vincular', finId: b.dataset.f }); atualizarTela(); },
  diferente: b => { enfileirar({ op: 'decidir', id: b.dataset.id, escolha: 'novo' }); atualizarTela(); },
  copia: () => { const a = document.createElement('a'), { conf, ...dados } = E; a.href = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 1)], { type: 'application/json' })); a.download = `carro-${agora().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) acoes[b.dataset.a](b); });
document.addEventListener('input', e => {
  if (e.target.id === 'busca') { busca = e.target.value; limite = 60; $('#lista').innerHTML = listar(visao()); }
  else if (e.target.id === 'f-data') F.dataMexida = true;
  else if (/^f-(valor|preco|litros)$/.test(e.target.id)) calcular(e.target.id);
});
document.addEventListener('change', e => { if (e.target.id === 'periodo') { periodo = e.target.value; desenhar(); } if (e.target.id === 'com-compra') { E.comCompra = e.target.checked; gravar(); const y = scrollY; desenhar(); scrollTo(0, y); $('#com-compra')?.focus({ preventScroll: true }); } });
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'fr') salvarForm();
  if (e.target.id === 'fk') {
    for (const k of ['meu', 'parente']) { const x = n => $(`#k-${k}-${n}`).value.trim(); E.carros[k] = { modelo: x('modelo'), placa: x('placa').toUpperCase(), marca: x('marca') }; }
    if (gravar()) { voltar(); avisar('Carros salvos.'); }
  }
  if (e.target.id === 'fl') {
    const n = $('#l-nome').value.trim(), i = id => ler($(id).value, true) || '';
    if (!n) return void ($('#erro').textContent = 'Dê um nome ao lembrete.');
    if (n !== arg.n && visao().lembretes.some(l => l.nome === n)) return void ($('#erro').textContent = 'Já existe um lembrete com esse nome.');
    const item = { nome: n, data: $('#l-data').value, km: i('#l-km'), cadaKm: i('#l-ckm'), cadaMeses: i('#l-cm'), obs: $('#l-obs').value.trim() };
    if (!item.cadaKm && !item.cadaMeses) return void ($('#erro').textContent = 'Informe a cada quantos km ou meses.');
    const antigo = arg.n || ''; voltar(); enfileirar({ op: 'lembrete', item, antigo });
  }
  if (e.target.id === 'fc') {
    const url = $('#c-url').value.trim(), chave = $('#c-chave').value.trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) return void ($('#erro').textContent = 'O endereço deve começar com https://script.google.com/macros/s/ e terminar em /exec.');
    if (!chave) return void ($('#erro').textContent = 'Cole a chave de acesso.');
    E.conf = { url, chave }; gravar(); voltar(); sincronizar(true);
  }
});
addEventListener('popstate', () => { F = null; const t = ultimaTela && ultimaTela !== 'form' ? ultimaTela : tela === 'formLembrete' ? 'lembretes' : 'inicio'; ultimaTela = ''; const y = t === 'historico'; tela = t; arg = {}; desenhar(); if (!y) scrollTo(0, 0); });
document.addEventListener('input', e => { // conexão copiada de outro aparelho: endereço#chave
  const m = e.target.id === 'c-url' && /^(https:\/\/\S+\/exec)#(\S+)$/.exec(e.target.value.trim());
  if (m) { e.target.value = m[1]; $('#c-chave').value = m[2]; }
});
addEventListener('online', () => sincronizar());
document.addEventListener('visibilitychange', () => { if (document.hidden) guardarRascunho(); else { largarRascunho(); sincronizar(); atualizarTela(); } });
addEventListener('resize', () => { if (tela === 'relatorios') grafico(visao()); });

const h = location.hash; if (h) history.replaceState(null, '', location.pathname);
if (!h) retomarTela();
desenhar();
if (h === '#novo-abast') novo('abast'); else if (h === '#novo-pedagio') novo('Pedágio'); else retomarRascunho();
sincronizar();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) {
  const tinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha) avisar('App atualizado. Vale a partir da próxima abertura.'); });
}
}
