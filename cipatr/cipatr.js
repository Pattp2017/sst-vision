import { calendario, classificar, faixas, norma, quorum, somarDias, vagas } from './regras.js';
import { visualizar } from './documentos.js';

const $ = id => document.getElementById(id);
const chave = 'sst-vision-cipatr';
const processos = JSON.parse(localStorage.getItem(chave) || '[]');
const campos = form => Object.fromEntries(new FormData(form));
const data = valor => valor ? valor.split('-').reverse().join('/') : 'A definir';
let processo;
let edicao;
let empresas = [];

function gravar() {
  const indice = processos.findIndex(item => item.id === processo.id);
  const atualizados = [...processos];
  if (indice < 0) atualizados.push(processo);
  else atualizados[indice] = processo;
  localStorage.setItem(chave, JSON.stringify(atualizados));
  processos.splice(0, processos.length, ...atualizados);
  seletor();
  avisar('Salvo neste navegador.');
}

function avisar(msg) { $('aviso').textContent = msg; }
function seletor() {
  $('processos').replaceChildren(new Option('Selecione um processo', ''), ...processos.map(item =>
    new Option([item.dados.empresa, item.dados.unidade, item.dados.ano].filter(Boolean).join(' · '), item.id)));
  $('processos').value = processo?.id || '';
  const hoje = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const alertas = processos.flatMap(({ dados }) => {
    const fim = dados.fimGestao || dados.mandato;
    if (!fim || fim > somarDias(hoje, 90) || (!dados.fimGestao && dados.edital)) return [];
    return [Object.assign(document.createElement('li'), { textContent: dados.empresa + ' · ' +
      (fim < hoje ? 'Mandato encerrado em ' + data(fim) :
        'Fim do mandato em ' + data(fim) + '. Prazo de convocação da renovação: ' + data(somarDias(fim, -60))) })];
  });
  $('alertas').replaceChildren(...alertas);
  $('alertas').hidden = !alertas.length;
}
function preencher(id, valores) {
  const form = $(id);
  form.reset();
  for (const [nome, valor] of Object.entries(valores || {})) {
    const campo = form.elements.namedItem(nome);
    if (campo && campo.type !== 'file') campo.value = valor;
  }
}
function acao(texto, executar) {
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.textContent = texto;
  botao.onclick = async () => {
    try { await executar(); } catch (erro) { avisar(erro.message); }
  };
  return botao;
}
function salvar(id, executar) {
  $(id).onsubmit = async evento => {
    evento.preventDefault();
    try { await executar(campos(evento.currentTarget)); } catch (erro) { avisar(erro.message); }
  };
}
function abrir(item) {
  processo = item ? structuredClone(item) : { id: crypto.randomUUID(), dados: { ano: new Date().getFullYear() }, candidatos: [], reunioes: [] };
  $('editor').hidden = false;
  avisar('');
  $('buscar').reset();
  $('empresas-rotulo').hidden = true;
  preencher('dados', processo.dados);
  preencher('apuracao', processo.apuracao);
  preencher('composicao', processo.composicao);
  $('calendario').reset();
  cancelar();
  candidatos();
  atualizarPrazos();
  mostrarAgenda();
}

function atualizarVagas() {
  const total = $('dados').elements.empregados.value;
  const numero = vagas(Number(total));
  $('vagas').textContent = !total ? '' : numero
    ? numero + ' representante(s) dos trabalhadores e ' + numero + ' do empregador.'
    : 'Abaixo do mínimo de 20 empregados por prazo indeterminado previsto no item 31.5.2.';
}
function atualizarQuorum() {
  const { empregados, eleitores } = $('dados').elements;
  eleitores.placeholder = empregados.value;
  const { total, primeira, segunda } = quorum({ empregados: empregados.value, eleitores: eleitores.value });
  $('quorum').textContent = total
    ? `Com ${total} eleitor(es), o mínimo é de ${primeira} na primeira votação e ${segunda} em nova votação por falta de quórum.`
    : '';
}
function atualizarPrazos() {
  atualizarVagas();
  atualizarQuorum();
  const d = processo.dados;
  const linhas = [];
  function prazo(titulo, limite, efetiva) {
    if (limite) linhas.push(titulo + ' até ' + data(limite) + (efetiva && efetiva > limite ? ' — prazo ultrapassado' : ''));
  }
  if (d.mandato) {
    prazo('Convocação da eleição', somarDias(d.mandato, -60), d.edital);
    prazo('Realização da eleição', somarDias(d.mandato, -15), d.votacao);
    linhas.push('Posse no primeiro dia útil após ' + data(d.mandato) + '. Confira os feriados locais.');
  } else {
    prazo('Constituição da comissão eleitoral', somarDias(d.dimensionamento, 30), d.comissao);
    prazo('Eleição após constituição da comissão', somarDias(d.comissao, 30), d.votacao);
    prazo('Posse do primeiro mandato', somarDias(d.votacao, 45), d.posse);
  }
  prazo('Envio do edital ao sindicato, com confirmação de entrega', somarDias(d.edital, 5), d.comunicado);
  if (d.inicio) {
    const fimMinimo = somarDias(d.inicio, 14);
    linhas.push('Inscrições por pelo menos 15 dias. Encerramento a partir de ' + data(fimMinimo) +
      (d.fim && d.fim < fimMinimo ? ' — período insuficiente' : ''));
  }
  $('prazos').replaceChildren(...linhas.map(linha => Object.assign(document.createElement('li'), { textContent: linha })));
}
function cancelar() {
  edicao = undefined;
  $('candidato').reset();
  $('cancelar').hidden = true;
}

function candidatos() {
  const votos = processo.apuracao?.votos || {};
  $('candidatos').replaceChildren();
  $('votos').replaceChildren();
  for (const candidato of processo.candidatos) {
    const linha = document.createElement('li');
    linha.textContent = candidato.nome + (candidato.apelido ? ' (' + candidato.apelido + ')' : '');
    linha.append(acao('Editar', () => {
      edicao = candidato.id;
      preencher('candidato', candidato);
      $('cancelar').hidden = false;
      $('candidato').elements.nome.focus();
    }), acao('Excluir', () => {
      if (!confirm('Excluir ' + candidato.nome + ' deste processo?')) return;
      processo.candidatos = processo.candidatos.filter(item => item.id !== candidato.id);
      if (processo.apuracao) delete processo.apuracao.votos[candidato.id];
      gravar();
      cancelar();
      candidatos();
    }));
    $('candidatos').append(linha);
    const rotulo = document.createElement('label');
    rotulo.textContent = candidato.nome;
    const campo = Object.assign(document.createElement('input'), {
      type: 'number', min: '0', name: 'voto-' + candidato.id, value: votos[candidato.id] ?? 0
    });
    rotulo.append(campo);
    $('votos').append(rotulo);
  }
  mostrarResultado();
}

function resultado() {
  const a = processo.apuracao;
  if (!a) return { mensagem: '', ordem: [] };
  const { total, primeira, segunda: minimoNovaVotacao } = quorum(processo.dados);
  if (!total) return { mensagem: 'Informe o total de empregados para verificar o quórum.', ordem: [] };
  const segunda = a.etapa === '2';
  if (segunda && (!a.novaVotacao || !processo.dados.votacao || a.primeiraPresenca === '' ||
    Number(a.primeiraPresenca) >= primeira || a.novaVotacao <= processo.dados.votacao ||
    a.novaVotacao > somarDias(processo.dados.votacao, 10))) {
    return { mensagem: 'Confira a falta de quórum na primeira votação e agende a nova votação em até 10 dias.', ordem: [] };
  }
  if (Number(a.presentes) > total) return { mensagem: 'O comparecimento supera o total de empregados.', ordem: [] };
  if (Number(a.presentes) < (segunda ? minimoNovaVotacao : primeira)) {
    return { mensagem: 'Quórum insuficiente. A apuração não pode ser realizada.', ordem: [] };
  }
  const votos = processo.candidatos.map(c => ({ ...c, votos: a.votos[c.id] || 0 }));
  if (votos.reduce((soma, c) => soma + c.votos, Number(a.brancos) + Number(a.nulos)) !== Number(a.presentes)) {
    return { mensagem: 'Confira a soma dos votos válidos, em branco e nulos em relação ao comparecimento.', ordem: [] };
  }
  const lugares = vagas(Number(processo.dados.empregados));
  if (!lugares) return { mensagem: 'Confira o dimensionamento antes de classificar os candidatos.', ordem: [] };
  return { mensagem: 'Quórum atingido.', ordem: classificar(votos, lugares), valido: true };
}
function mostrarResultado() {
  const { mensagem, ordem } = resultado();
  $('resultado').textContent = mensagem;
  if (!ordem.length) return;
  const lista = document.createElement('ol');
  for (const item of ordem) lista.append(Object.assign(document.createElement('li'), {
    textContent: [item.nome, item.votos + ' voto(s)', item.situacao].join(' · ')
  }));
  $('resultado').append(lista);
}

function mostrarAgenda() {
  $('reunioes').hidden = !processo.reunioes.length;
  $('agenda').replaceChildren();
  processo.reunioes.forEach((reuniao, indice) => {
    const linha = document.createElement('fieldset');
    linha.className = 'grid';
    linha.append(Object.assign(document.createElement('legend'), { textContent: (indice + 1) + 'ª reunião ordinária' }));
    for (const [nome, rotulo, tipo] of [['data', 'Data', 'date'], ['horario', 'Horário', 'time'],
      ['local', 'Local', 'text'], ['pauta', 'Pauta sugerida', 'textarea']]) {
      const label = Object.assign(document.createElement('label'), { textContent: rotulo });
      const campo = tipo === 'textarea' ? document.createElement('textarea') : Object.assign(document.createElement('input'), { type: tipo });
      Object.assign(campo, { name: nome + indice, value: reuniao[nome], required: tipo !== 'textarea' });
      label.append(campo);
      linha.append(label);
    }
    linha.append(acao('Gerar ata', () => abrirDocumento('Ata da reunião ordinária', {
      ...reuniao, ...Object.fromEntries(Object.keys(reuniao).map(nome => [nome, $('reunioes').elements[nome + indice].value])), numero: indice + 1
    })));
    $('agenda').append(linha);
  });
}
function abrirDocumento(titulo, reuniao) {
  visualizar($('papel'), titulo, processo, resultado(), [...$('prazos').children].map(li => li.textContent), reuniao);
  $('impressao').showModal();
}
function imagem(arquivo) {
  if (!arquivo?.size) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(arquivo.type) || arquivo.size > 800000) {
    throw new Error('Selecione uma imagem PNG, JPEG ou WebP de até 800 kB.');
  }
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(leitor.result);
    leitor.onerror = () => reject(new Error('Falha ao ler a imagem.'));
    leitor.readAsDataURL(arquivo);
  });
}
$('novo').onclick = () => { abrir(); $('processos').value = ''; $('dados').elements.empresa.focus(); };
$('processos').onchange = () => {
  const item = processos.find(registro => registro.id === $('processos').value);
  if (item) abrir(item);
  else $('editor').hidden = true;
};
$('cancelar').onclick = cancelar;
$('dados').elements.empregados.oninput = () => {
  atualizarVagas();
  atualizarQuorum();
};
$('dados').elements.eleitores.oninput = atualizarQuorum;
$('dados').elements.inicio.onchange = () => {
  const { inicio, fim } = $('dados').elements;
  if (inicio.value && !fim.value) fim.value = somarDias(inicio.value, 14);
};
salvar('buscar', async ({ consulta }) => {
  const ativo = processo;
  const busca = consulta.replace(/[%_*]/g, '').trim();
  if (busca.length < 2) throw new Error('Informe pelo menos dois caracteres.');
  const config = window.SUPABASE_CONFIG;
  if (!config?.url || !config.anonKey) throw new Error('Cadastro indisponível. Preencha os dados do empregador na tela.');
  const filtro = new URLSearchParams({ select: 'id,nome,numero_documento,tipo_documento,endereco',
    nome: 'ilike.*' + busca + '*', order: 'nome', limit: '50' });
  const resposta = await fetch(config.url + '/rest/v1/empresas?' + filtro, {
    headers: { apikey: config.anonKey, Authorization: 'Bearer ' + config.anonKey }
  });
  if (!resposta.ok) throw new Error('Falha ao consultar o cadastro de empresas.');
  const lista = await resposta.json();
  if (ativo !== processo) return;
  empresas = lista;
  $('empresas').replaceChildren(new Option('Selecione a empresa', ''), ...lista.map(item =>
    new Option([item.nome, item.tipo_documento, item.numero_documento].filter(Boolean).join(' · '), item.id)));
  $('empresas-rotulo').hidden = !lista.length;
  avisar(lista.length ? 'Selecione o empregador cadastrado.' : 'Nenhuma empresa encontrada.');
});
$('empresas').onchange = () => {
  const empresa = empresas.find(item => String(item.id) === $('empresas').value);
  if (!empresa) return;
  const campos = $('dados').elements;
  campos.empresa.value = empresa.nome;
  campos.registro.value = [empresa.tipo_documento, empresa.numero_documento].filter(Boolean).join(' ');
  if (typeof empresa.endereco === 'string') campos.endereco.value = empresa.endereco;
};
salvar('dados', async dados => {
  const ativo = processo;
  const [logoEmpresa, logoApoio] = await Promise.all([imagem(dados.logoEmpresa), imagem(dados.logoApoio)]);
  if (processo !== ativo) return;
  dados.logoEmpresa = logoEmpresa || processo.dados.logoEmpresa || '';
  dados.logoApoio = logoApoio || processo.dados.logoApoio || '';
  dados.empresa = dados.empresa.trim();
  if (!dados.empresa) throw new Error('Informe o empregador rural.');
  const datas = [dados.edital, dados.inicio, dados.fim, dados.votacao, dados.posse].filter(Boolean);
  if (datas.some((valor, i) => i && valor < datas[i - 1]) || (dados.fim && dados.fim === dados.votacao)) {
    throw new Error('Confira a ordem das datas e encerre as inscrições antes da votação.');
  }
  processo.dados = dados;
  gravar();
  atualizarPrazos();
  mostrarResultado();
});
function exigirDados() {
  if (!processos.some(item => item.id === processo.id)) throw new Error('Salve os dados do processo primeiro.');
}
salvar('candidato', dados => {
  exigirDados();
  dados.nome = dados.nome.trim();
  if (!dados.nome) throw new Error('Informe o nome do candidato.');
  if (edicao) Object.assign(processo.candidatos.find(item => item.id === edicao), dados);
  else processo.candidatos.push({ ...dados, id: crypto.randomUUID() });
  gravar();
  cancelar();
  candidatos();
});
salvar('apuracao', dados => {
  exigirDados();
  const votos = {};
  for (const candidato of processo.candidatos) {
    const campo = 'voto-' + candidato.id;
    votos[candidato.id] = Number(dados[campo]);
    delete dados[campo];
  }
  processo.apuracao = { ...dados, votos };
  gravar();
  mostrarResultado();
});
salvar('composicao', dados => {
  exigirDados();
  processo.composicao = dados;
  gravar();
});
salvar('calendario', dados => {
  exigirDados();
  if (processo.reunioes.length && !confirm('Substituir todas as reuniões pelas novas sugestões?')) return;
  processo.reunioes = calendario(dados.data, dados.horario, dados.local);
  gravar();
  mostrarAgenda();
});
salvar('reunioes', dados => {
  processo.reunioes = processo.reunioes.map((reuniao, i) =>
    Object.fromEntries(Object.keys(reuniao).map(nome => [nome, dados[nome + i]])));
  gravar();
});
$('norma').href = norma;
$('quadro').textContent = faixas.map((limite, i) => {
  const inicio = i ? faixas[i - 1] + 1 : 20;
  return (limite === Infinity ? 'Acima de 1.000' : inicio + ' a ' + limite) + ' empregados: ' + (i + 1) + ' por representação';
}).join(' · ');
for (const [id, nomes] of [
  ['documentos-iniciais', ['Edital', 'Comunicado ao sindicato', 'Ficha de inscrição', 'Cartaz de candidatos', 'Cédulas', 'Lista de presença da votação']],
  ['documentos-finais', ['Ata de apuração', 'Ata de instalação e posse', 'Calendário de reuniões ordinárias', 'Cronograma']]
]) for (const nome of nomes) $(id).append(acao(nome, () => { exigirDados(); abrirDocumento(nome); }));
$('imprimir').onclick = () => {
  const titulo = document.title;
  document.title = $('papel').dataset.titulo;
  try { window.print(); } finally { document.title = titulo; }
};
seletor();
if (processos.length === 1) {
  abrir(processos[0]);
  seletor();
}
