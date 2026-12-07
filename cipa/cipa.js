import { sugerirReunioes } from './calendario.js';
import { classificarCandidatos, composicaoDosEmpregados, descreverSubstituicao, sugerirSubstituicao } from './classificacao.js';
import { dimensionarCipa, montarQuadroCipa } from './dimensionamento.js';
import { criarGestaoInscricoes } from './inscricoes-admin.js';
import { prepararDocumento, urlFotoCandidato } from './documentos.js';

const $ = id => document.getElementById(id);
const campos = form => Object.fromEntries(new FormData(form).entries().map(([nome, valor]) => [nome, valor.trim()]));
const dados = $('dados');
const inscricao = $('candidato');
const apuracao = $('apuracao');
const composicao = $('composicao');
const prefixo = 'sst-vision:cipa:';
let processo;
let versao;
let empresa;
let empresas = [];
let candidatoId;

function avisar(texto) {
  $('aviso').textContent = texto;
}

function executar(elemento, tarefa, mostrarErro = avisar) {
  elemento.addEventListener('submit', async evento => {
    evento.preventDefault();
    const botao = evento.submitter;
    if (botao) botao.disabled = true;
    try {
      await tarefa();
    } catch (erro) {
      mostrarErro(erro.message);
    } finally {
      if (botao) botao.disabled = false;
    }
  });
}

function listar() {
  const opcoes = [new Option('Selecione um processo', '')];
  const registros = Object.keys(localStorage).filter(chave => chave.startsWith(prefixo))
    .map(chave => JSON.parse(localStorage.getItem(chave)))
    .sort((a, b) => b.ano - a.ano || a.empresa.nome.localeCompare(b.empresa.nome, 'pt-BR'));
  for (const item of registros) {
    const empresa = item.empresa.nome.trim();
    const unidade = item.unidade?.trim();
    const unidadeDistinta = unidade && empresa.localeCompare(unidade, 'pt-BR', { sensitivity: 'base' }) !== 0;
    opcoes.push(new Option([empresa, unidadeDistinta ? unidade : '', item.ano].filter(Boolean).join(' · '), item.id));
  }
  $('processos').replaceChildren(...opcoes);
  $('processos').value = versao ? processo.id : '';
  listarAlertasMandato(registros);
}

const diaEmMs = 86_400_000;
const somarDias = (iso, dias) => new Date(Date.parse(iso) + dias * diaEmMs).toISOString().slice(0, 10);

function listarAlertasMandato(registros) {
  const hoje = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const formatar = iso => iso.split('-').reverse().join('/');
  const alertas = new Map();
  for (const item of registros) {
    const fim = item.fimGestaoEleita || item.fimMandato;
    if (!fim || !Number.isFinite(Date.parse(fim))) continue;
    const unidade = item.unidade?.trim() || item.empresa.nome;
    const chave = (item.empresa.id || item.empresa.nome) + '|' + unidade.toLocaleLowerCase('pt-BR');
    if (alertas.get(chave)?.fim >= fim) continue;
    const antecedencia = Math.max(60, Number(item.prazoEditalDias) || 0, Number(item.prazoSindicatoDias) || 0);
    alertas.set(chave, { item, fim, limite: somarDias(fim, -antecedencia) });
  }

  const linhas = [...alertas.values()].sort((a, b) => a.limite.localeCompare(b.limite)).map(({ item, fim, limite }) => {
    const dias = Math.round((Date.parse(limite) - Date.parse(hoje)) / diaEmMs);
    let situacao = 'Prazo para iniciar atingido';
    if (fim < hoje) situacao = 'Mandato encerrado';
    else if (dias < 0) situacao = 'Prazo para iniciar já passou';
    else if (dias > 0 && dias <= 15) situacao = 'Atenção: faltam ' + dias + (dias === 1 ? ' dia' : ' dias');
    else if (dias > 15) situacao = 'Renovação prevista';
    const linha = document.createElement('li');
    const nome = [item.empresa.nome, item.unidade !== item.empresa.nome && item.unidade].filter(Boolean).join(' · ');
    linha.append(nome + ' · ' + situacao + '. Iniciar até ' + formatar(limite) + ' · Fim do mandato em ' + formatar(fim) + '. ');
    const abrirProcesso = document.createElement('button');
    abrirProcesso.type = 'button';
    abrirProcesso.className = 'secondary';
    abrirProcesso.textContent = 'Abrir processo';
    abrirProcesso.onclick = () => {
      $('processos').value = item.id;
      abrir(item.id);
    };
    linha.append(abrirProcesso);
    return linha;
  });
  $('lista-alertas-mandato').replaceChildren(...linhas);
  $('alertas-mandato').hidden = !linhas.length;
}

function diaUtil(data, passo, feriados) {
  while ([0, 6].includes(new Date(data).getUTCDay()) || feriados.has(data)) {
    data = somarDias(data, passo);
  }
  return data;
}

let encerramentoSugerido = '';

function preencherEncerramentoEdital() {
  const { edital, fim, fimDivulgacaoEdital } = dados.elements;
  if (fimDivulgacaoEdital.value && fimDivulgacaoEdital.value !== encerramentoSugerido) return;
  encerramentoSugerido = edital.value && edital.validity.valid
    ? (fim.value && fim.value >= edital.value ? fim.value : somarDias(edital.value, 15))
    : '';
  fimDivulgacaoEdital.value = encerramentoSugerido;
}

for (const nome of ['edital', 'fim']) {
  dados.elements[nome].addEventListener('input', preencherEncerramentoEdital);
}
dados.elements.fimDivulgacaoEdital.addEventListener('input', () => {
  encerramentoSugerido = '';
});

const antecedenciaEdital = campo => campo.validity.valid && campo.value ? campo.valueAsNumber : 60;

let sugestaoPendente = 0;

async function preencherCronograma() {
  const sequencia = ++sugestaoPendente;
  const { fimMandato, edital, inicio, fim, votacao, posse, prazoEditalDias, prazoSindicatoDias, dataComunicado } = dados.elements;
  const termino = fimMandato.value;
  const antecedencia = antecedenciaEdital(prazoEditalDias);
  const antecedenciaSindicato = prazoSindicatoDias.validity.valid ? prazoSindicatoDias.valueAsNumber || 0 : 0;
  mostrarPrazosMandato();
  if (!termino || !fimMandato.validity.valid) return;

  const feriados = new Set();
  let calendarioDisponivel = true;
  try {
    const { url, anonKey } = window.SUPABASE_CONFIG;
    const consulta = new URLSearchParams({
      select: 'data',
      and: `(data.gte.${somarDias(termino, -Math.max(antecedencia, antecedenciaSindicato) - 30)},data.lte.${somarDias(termino, 30)})`
    });
    const resposta = await fetch(url + '/rest/v1/treinamento_feriados?' + consulta, {
      headers: { apikey: anonKey, Authorization: 'Bearer ' + anonKey },
      signal: AbortSignal.timeout(5000)
    });
    if (!resposta.ok) throw new Error('Calendário indisponível.');
    for (const item of await resposta.json()) feriados.add(item.data);
  } catch {
    calendarioDisponivel = false;
  }
  if (sequencia !== sugestaoPendente || fimMandato.value !== termino || antecedenciaEdital(prazoEditalDias) !== antecedencia) return;

  if (!edital.value) edital.value = diaUtil(somarDias(termino, -antecedencia), -1, feriados);
  if (!dataComunicado.value && prazoSindicatoDias.value && prazoSindicatoDias.validity.valid) {
    const limiteComunicado = somarDias(termino, -prazoSindicatoDias.valueAsNumber);
    const inicioProcesso = edital.value || somarDias(termino, -antecedencia);
    dataComunicado.value = diaUtil([limiteComunicado, somarDias(inicioProcesso, -1)].sort()[0], -1, feriados);
  }
  if (!votacao.value) votacao.value = diaUtil(somarDias(termino, -30), -1, feriados);
  if (!inicio.value && (!fim.value || somarDias(edital.value, 15) <= fim.value)
      && somarDias(edital.value, 15) < votacao.value) inicio.value = edital.value;
  if (!fim.value && inicio.value && somarDias(inicio.value, 15) < votacao.value) {
    fim.value = somarDias(inicio.value, 15);
  }
  if (!posse.value) posse.value = diaUtil(somarDias(termino, 1), 1, feriados);
  preencherEncerramentoEdital();
  mostrarPrazosMandato();
  if (!calendarioDisponivel) {
    $('prazos-mandato').textContent += ' Calendário de feriados indisponível. Confira os dias de expediente sugeridos.';
  }
}

function mostrarPrazosMandato() {
  const { fimMandato, edital, votacao, prazoEditalDias, prazoSindicatoDias, dataComunicado } = dados.elements;
  const aviso = $('prazos-mandato');
  aviso.hidden = !fimMandato.value || !fimMandato.validity.valid;
  if (aviso.hidden) {
    aviso.textContent = '';
    return;
  }

  const limite = dias => new Date(fimMandato.valueAsNumber - dias * 86_400_000).toISOString().slice(0, 10);
  const diasEdital = antecedenciaEdital(prazoEditalDias);
  const prazoEdital = limite(diasEdital);
  const prazoVotacao = limite(30);
  const exibirData = iso => iso.split('-').reverse().join('/');
  const alertas = [];
  if (edital.value && edital.value > limite(60)) alertas.push('O edital informado está fora do prazo mínimo da NR-05.');
  else if (edital.value && edital.value > prazoEdital) alertas.push('O edital informado está fora do prazo cadastrado.');
  if (votacao.value && votacao.value > prazoVotacao) alertas.push('A votação informada está fora do prazo.');
  const comunicado = [];
  if (prazoSindicatoDias.value && prazoSindicatoDias.validity.valid) {
    const prazo = limite(prazoSindicatoDias.valueAsNumber);
    comunicado.push(`Comunicado ao sindicato até ${exibirData(prazo)} (prazo cadastrado).`);
    if (dataComunicado.value && dataComunicado.value > prazo) alertas.push('A data do comunicado ultrapassa o prazo cadastrado.');
  }
  aviso.textContent = [
    `Edital até ${exibirData(prazoEdital)} (${diasEdital} dias) · Votação até ${exibirData(prazoVotacao)}.`,
    ...comunicado,
    ...alertas
  ].join(' ');
}

dados.elements.fimMandato.addEventListener('change', preencherCronograma);
$('sugerir-cronograma').onclick = preencherCronograma;

for (const nome of ['fimMandato', 'edital', 'votacao', 'prazoEditalDias', 'prazoSindicatoDias', 'dataComunicado']) {
  dados.elements[nome].addEventListener('input', mostrarPrazosMandato);
}

function atualizarVagas() {
  const { numeroEmpregados, grauRisco, vagasTitulares, vagasSuplentes } = dados.elements;
  const vagas = dimensionarCipa(numeroEmpregados.valueAsNumber, Number(grauRisco.value));
  const resultado = $('resultado-dimensionamento');
  for (const [indice, campo] of [vagasTitulares, vagasSuplentes].entries()) {
    if (vagas) campo.value = vagas[indice];
    else if (campo.readOnly) campo.value = '';
    campo.readOnly = Boolean(vagas);
  }
  resultado.hidden = !vagas;
  resultado.textContent = vagas?.[0]
    ? 'Vagas calculadas pelo Quadro I da NR-05.'
    : 'Faixa sem vagas eletivas pelo Quadro I. Verifique o enquadramento para representante nomeado.';
}

dados.elements.numeroEmpregados.addEventListener('input', atualizarVagas);
dados.elements.grauRisco.addEventListener('change', atualizarVagas);
montarQuadroCipa($('corpo-quadro-cipa'));
$('abrir-quadro-cipa').onclick = () => $('quadro-cipa').showModal();

const formularioReunioes = $('salvar-reunioes');
const sugestaoReunioes = $('sugestao-reunioes');
const avisoCalendario = $('aviso-calendario');

function exibirReunioes(reunioes) {
  const lista = $('reunioes-ordinarias');
  lista.replaceChildren();
  formularioReunioes.hidden = !reunioes.length;
  for (const [indice, reuniao] of reunioes.entries()) {
    const linha = document.createElement('fieldset');
    linha.className = 'grid';
    const legenda = document.createElement('legend');
    legenda.textContent = (indice + 1) + 'ª reunião ordinária';
    linha.append(legenda);
    for (const [nome, rotulo, tipo] of [['data', 'Data', 'date'], ['horario', 'Horário', 'time'],
      ['local', 'Local', 'text'], ['pauta', 'Assuntos da reunião', 'textarea']]) {
      const label = document.createElement('label');
      label.textContent = rotulo;
      const campo = document.createElement(tipo === 'textarea' ? 'textarea' : 'input');
      if (tipo !== 'textarea') campo.type = tipo;
      campo.name = nome + '-' + indice;
      campo.value = reuniao[nome] ?? '';
      campo.required = nome !== 'pauta';
      if (nome === 'local' || nome === 'pauta') campo.maxLength = nome === 'local' ? 180 : 1000;
      label.append(campo);
      linha.append(label);
    }
    const gerar = document.createElement('button');
    gerar.type = 'button';
    gerar.className = 'secondary gerar-relatorio-reuniao';
    gerar.textContent = 'Gerar relatório';
    gerar.setAttribute('aria-label', 'Gerar relatório da ' + (indice + 1) + 'ª reunião ordinária');
    gerar.onclick = () => {
      const campo = nome => formularioReunioes.elements[nome + '-' + indice];
      const dadosReuniao = Object.fromEntries(['data', 'horario', 'local', 'pauta']
        .map(nome => [nome, campo(nome).value.trim()]));
      if (!dadosReuniao.data || !dadosReuniao.horario || !dadosReuniao.local) {
        avisoCalendario.textContent = 'Preencha a data, o horário e o local desta reunião.';
        linha.querySelector('input:invalid')?.focus();
        return;
      }
      prepararDocumento($('papel'), 'relatorio-reuniao', {
        ...processo, reuniaoRelatorio: { ...dadosReuniao, numero: indice + 1 }
      }, []);
      abrirPrevia('relatorio-reuniao', 'Relatório da ' + (indice + 1) + 'ª reunião ordinária');
      avisoCalendario.textContent = '';
    };
    linha.append(gerar);
    lista.append(linha);
  }
}

sugestaoReunioes.onsubmit = evento => {
  evento.preventDefault();
  const local = $('local-reunioes').value.trim();
  if (!local) {
    avisoCalendario.textContent = 'Informe o local padrão das reuniões.';
    return;
  }
  if (!formularioReunioes.hidden && !confirm('Substituir as datas e pautas que estão no formulário?')) return;
  exibirReunioes(sugerirReunioes($('primeira-reuniao').value, $('quantidade-reunioes').valueAsNumber,
    $('horario-reunioes').value, local));
  avisoCalendario.textContent = 'Confira as datas e pautas e salve o calendário.';
};

formularioReunioes.onsubmit = evento => {
  evento.preventDefault();
  const valores = campos(formularioReunioes);
  const reunioes = [...$('reunioes-ordinarias').children].map((_, indice) =>
    Object.fromEntries(['data', 'horario', 'local', 'pauta'].map(nome => [nome, valores[nome + '-' + indice]])));
  const erro = reunioes.findIndex(reuniao => !reuniao.local ||
    (processo.posse && reuniao.data < processo.posse));
  if (erro >= 0) {
    avisoCalendario.textContent = 'Confira a data e o local da ' + (erro + 1) +
      'ª reunião. A reunião deve ocorrer a partir da posse e ter um local informado.';
    formularioReunioes.elements['data-' + erro].focus();
    return;
  }
  const datas = reunioes.map(reuniao => reuniao.data);
  const duplicada = datas.findIndex((data, indice) => datas.indexOf(data) !== indice);
  if (duplicada >= 0) {
    avisoCalendario.textContent = 'A data da ' + (duplicada + 1) + 'ª reunião já está em outra linha.';
    formularioReunioes.elements['data-' + duplicada].focus();
    return;
  }
  reunioes.sort((a, b) => a.data.localeCompare(b.data));
  try {
    salvar({ reunioesOrdinarias: reunioes }, 'Calendário salvo.');
    exibirReunioes(processo.reunioesOrdinarias);
    avisoCalendario.textContent = 'Calendário salvo com as datas atualizadas.';
  } catch (erro) {
    avisoCalendario.textContent = erro.message;
  }
};

function abrir(id) {
  sugestaoPendente++;
  versao = id ? localStorage.getItem(prefixo + id) : null;
  processo = versao ? JSON.parse(versao) : { id: crypto.randomUUID(), candidatos: [] };
  empresa = processo.empresa;
  empresas = [];
  $('resultado').hidden = true;
  $('buscar').reset();
  $('buscar').hidden = Boolean(versao);
  dados.reset();
  preencher(dados, processo);
  encerramentoSugerido = processo.encerramentoEditalAutomatico ?? '';
  preencherEncerramentoEdital();
  dados.elements.vagasTitulares.readOnly = false;
  dados.elements.vagasSuplentes.readOnly = false;
  atualizarVagas();
  mostrarPrazosMandato();
  $('empresa').value = empresa?.nome ?? '';
  $('editor').hidden = false;
  document.querySelectorAll('[data-aviso-documento]').forEach(aviso => { aviso.hidden = true; });
  cancelarEdicao();
  sugestaoReunioes.reset();
  const reunioes = processo.reunioesOrdinarias ?? [];
  const primeira = reunioes[0];
  $('primeira-reuniao').value = primeira?.data ?? '';
  $('horario-reunioes').value = primeira?.horario ?? '';
  $('local-reunioes').value = primeira?.local ?? processo.composicao?.localPosse ?? '';
  if (reunioes.length) $('quantidade-reunioes').value = reunioes.length;
  avisoCalendario.textContent = '';
  exibirReunioes(reunioes);
  renderizar();
  online.abrir(versao ? processo : null);
  avisar('');
}

function salvar(alteracoes, mensagem) {
  const chave = prefixo + processo.id;
  if (localStorage.getItem(chave) !== versao) {
    throw new Error('O processo foi alterado em outra aba. Selecione-o novamente antes de salvar.');
  }
  const atualizado = { ...processo, ...alteracoes };
  const substituicoes = processo.substituicoes ?? [];
  if (substituicoes.length &&
      JSON.stringify(classificarCandidatos(atualizado)) !== JSON.stringify(classificarCandidatos(processo))) {
    throw new Error('A classificação está vinculada ao histórico de substituições.');
  }
  if (atualizado.posse !== processo.posse && substituicoes.some(item => !item.pendente &&
      (item.empossado || (atualizado.posse && atualizado.posse < item.data)))) {
    throw new Error('A data da posse precisa ser compatível com as substituições registradas.');
  }
  const serializado = JSON.stringify(atualizado);
  try {
    localStorage.setItem(chave, serializado);
  } catch {
    throw new Error('O navegador não conseguiu salvar. Verifique o espaço disponível ou use logos menores.');
  }
  processo = atualizado;
  versao = serializado;
  listar();
  avisar(mensagem);
}

function preencher(form, valores = {}) {
  if (valores == null) return;
  for (const campo of form.elements) {
    if (campo.name && Object.hasOwn(valores, campo.name)) campo.value = valores[campo.name];
  }
}

function candidatosOrdenados() {
  return [...processo.candidatos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

function cancelarEdicao() {
  candidatoId = null;
  inscricao.reset();
  $('salvar-candidato').textContent = 'Adicionar candidato';
  $('cancelar-edicao').hidden = true;
}

function inscritoPorLink(candidato) {
  return candidato.origem === 'link' || Object.hasOwn(candidato, 'setor');
}

function mostrarClassificacao() {
  const itens = classificarCandidatos(processo).map(({ nome, votos, posicao, situacao }) => {
    const item = document.createElement('li');
    item.textContent = [posicao && posicao + 'º lugar', nome, votos + (votos === 1 ? ' voto' : ' votos'), situacao]
      .filter(Boolean).join(' · ');
    return item;
  });
  $('lista-classificacao-cipa').replaceChildren(...itens);
  $('classificacao-cipa').hidden = !itens.length;
  mostrarSubstituicoes();
}

function renderizar() {
  for (const id of ['candidaturas', 'documentos', 'resultados', 'substituicoes-cipa', 'calendario-reunioes', 'documentos-finais']) $(id).hidden = !versao;
  if (!versao) return;
  const itens = [];
  const votos = [];
  apuracao.reset();
  $('aviso-apuracao').textContent = '';
  composicao.reset();
  preencher(apuracao, processo.apuracao);
  preencher(composicao, processo.composicao);

  for (const candidato of candidatosOrdenados()) {
    const item = document.createElement('li');
    item.textContent = [candidato.nome, candidato.cargo, candidato.apelido].filter(Boolean).join(' · ');
    if (inscritoPorLink(candidato)) {
      item.append(' · Inscrição por link');
    } else {
      const editar = document.createElement('button');
      editar.type = 'button';
      editar.className = 'secondary';
      editar.textContent = 'Editar';
      editar.setAttribute('aria-label', 'Editar ' + candidato.nome);
      editar.onclick = () => {
        candidatoId = candidato.id;
        preencher(inscricao, candidato);
        $('salvar-candidato').textContent = 'Salvar candidato';
        $('cancelar-edicao').hidden = false;
        inscricao.elements.nome.focus();
      };
      item.append(editar);
    }

    const foto = document.createElement('button');
    foto.type = 'button';
    foto.className = 'secondary';
    foto.textContent = 'Foto do cartaz';
    foto.setAttribute('aria-label', 'Foto do cartaz de ' + candidato.nome);
    foto.onclick = () => abrirFotoCandidato(candidato);
    item.append(foto);

    const excluir = document.createElement('button');
    excluir.type = 'button';
    excluir.className = 'secondary';
    excluir.textContent = 'Excluir';
    excluir.setAttribute('aria-label', 'Excluir ' + candidato.nome);
    excluir.onclick = () => {
      const porLink = inscritoPorLink(candidato);
      const mensagem = 'Excluir ' + candidato.nome + ' da lista de candidatos?' +
        (porLink ? ' A inscrição original continuará no histórico de inscrições por link.' : '');
      if (!confirm(mensagem)) return;
      try {
        alterarCandidatos(processo.candidatos.filter(item => item.id !== candidato.id), true);
        if (porLink && !processo.candidatos.some(item => item.id === candidato.id)) online.abrir(processo);
      } catch (erro) {
        avisar(erro.message);
      }
    };
    item.append(excluir);
    itens.push(item);

    const label = document.createElement('label');
    label.textContent = 'Votos · ' + candidato.nome;
    const input = document.createElement('input');
    Object.assign(input, { type: 'number', name: candidato.id, min: '0', max: '1000000', required: true });
    input.value = processo.apuracao?.votos[candidato.id] ?? '';
    label.append(input);
    const tempo = document.createElement('label');
    tempo.textContent = 'Início no estabelecimento · ' + candidato.nome;
    const admissao = document.createElement('input');
    admissao.type = 'date';
    admissao.name = 'admissao-' + candidato.id;
    admissao.value = processo.apuracao?.admissoes?.[candidato.id] ?? '';
    tempo.append(admissao);
    votos.push(label, tempo);
  }
  $('candidatos').replaceChildren(...itens);
  $('votos').replaceChildren(...votos);
  mostrarClassificacao();
}

function alterarCandidatos(candidatos, mudouLista) {
  if (mudouLista && (processo.apuracao || processo.composicao) &&
      !confirm('A alteração da lista limpa a apuração e a composição salvas. Continuar?')) return;
  const alteracoes = mudouLista ? { candidatos, apuracao: null, composicao: null } : { candidatos };
  salvar(alteracoes, 'Lista de candidatos salva.');
  cancelarEdicao();
  renderizar();
}

function lerLogo(input, anterior) {
  const arquivo = input.files[0];
  if (!arquivo) return Promise.resolve(anterior ?? null);
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(arquivo.type) || arquivo.size > 500_000) {
    throw new Error('Use PNG, JPEG ou WebP com até 500 KB por logo.');
  }
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(leitor.result);
    leitor.onerror = () => reject(new Error('Falha ao ler o logo.'));
    leitor.readAsDataURL(arquivo);
  });
}

$('novo').onclick = () => { abrir(); $('processos').value = ''; $('buscar').elements.nome.focus(); };
$('processos').onchange = evento => {
  if (evento.target.value) abrir(evento.target.value);
  else {
    $('editor').hidden = true;
    online.abrir(null);
  }
};
$('cancelar-edicao').onclick = cancelarEdicao;

executar($('buscar'), async () => {
  const ativo = processo;
  $('resultado').hidden = true;
  const nome = campos($('buscar')).nome.replace(/[%_*]/g, '').trim();
  if (nome.length < 2) throw new Error('Informe pelo menos duas letras do nome da empresa.');
  const { url, anonKey } = window.SUPABASE_CONFIG;
  const filtro = new URLSearchParams({
    select: 'id,nome,numero_documento,tipo_documento,endereco,telefone',
    nome: 'ilike.*' + nome + '*',
    order: 'nome',
    limit: '50'
  });
  const resposta = await fetch(url + '/rest/v1/empresas?' + filtro, { headers: { apikey: anonKey, Authorization: 'Bearer ' + anonKey } });
  if (processo !== ativo) return;
  if (!resposta.ok) throw new Error('Falha ao consultar o cadastro de empresas. Tente novamente.');
  empresas = await resposta.json();
  if (processo !== ativo) return;
  $('empresas').replaceChildren(new Option('Selecione a empresa', ''), ...empresas.map(item =>
    new Option([item.nome, item.tipo_documento, item.numero_documento].filter(Boolean).join(' · '), item.id)));
  $('resultado').hidden = !empresas.length;
  if (empresas.length) $('empresas').focus();
  avisar(empresas.length === 50 ? 'Mostrando os primeiros 50 resultados. Refine a busca se necessário.'
    : empresas.length ? 'Selecione a empresa nos resultados.' : 'Nenhuma empresa encontrada.');
});

$('empresas').onchange = evento => {
  const encontrada = empresas.find(item => String(item.id) === evento.target.value);
  if (!encontrada) return;
  empresa = encontrada;
  $('empresa').value = empresa.nome;
};

executar(dados, async () => {
  if (!empresa) throw new Error('Selecione a empresa no cadastro.');
  const valores = campos(dados);
  const datas = [valores.edital, valores.inicio, valores.fim, valores.votacao, valores.posse].filter(Boolean);
  if (datas.some((data, indice) => indice && data < datas[indice - 1]) ||
      (valores.fim && valores.fim === valores.votacao)) {
    throw new Error('Confira a ordem do cronograma. Encerre as inscrições antes da votação.');
  }
  const ativo = processo;
  const empresaSelecionada = empresa;
  const [logoEmpresa, logoApoio] = await Promise.all([
    lerLogo($('logoEmpresa'), processo.logoEmpresa), lerLogo($('logoApoio'), processo.logoApoio)
  ]);
  if (processo !== ativo || empresa !== empresaSelecionada) return;
  const primeiraGravacao = !versao;
  salvar({ ...valores, encerramentoEditalAutomatico: encerramentoSugerido, empresa, logoEmpresa, logoApoio }, 'Dados da eleição salvos.');
  $('buscar').hidden = true;
  $('resultado').hidden = true;
  if (primeiraGravacao) renderizar();
  else mostrarClassificacao();
  online.abrir(processo);
  $('logoEmpresa').value = '';
  $('logoApoio').value = '';
});

$('limpar-logos').onclick = () => {
  try {
    $('logoEmpresa').value = '';
    $('logoApoio').value = '';
    if (versao) salvar({ logoEmpresa: null, logoApoio: null }, 'Logos removidos.');
  } catch (erro) {
    avisar(erro.message);
  }
};

function validarFoto(valor) {
  const url = urlFotoCandidato(valor);
  if (valor.trim() && !url) throw new Error('Informe um link HTTPS válido para a foto do cartaz.');
  return url;
}

executar(inscricao, () => {
  const candidato = campos(inscricao);
  if (!candidato.nome || !candidato.cargo) throw new Error('Informe o nome e o cargo do candidato.');
  candidato.fotoUrl = validarFoto(candidato.fotoUrl);
  const id = candidatoId ?? crypto.randomUUID();
  const anterior = processo.candidatos.find(item => item.id === id);
  if (anterior && inscritoPorLink(anterior)) throw new Error('A inscrição recebida por link não pode ser editada.');
  const candidatos = [...processo.candidatos.filter(item => item.id !== id), { ...anterior, ...candidato, id, origem: 'manual' }];
  alterarCandidatos(candidatos, !anterior || anterior.nome !== candidato.nome);
});

const avisoApuracao = $('aviso-apuracao');
apuracao.addEventListener('invalid', () => {
  avisoApuracao.textContent = 'Confira os campos indicados. Informe 0 para as contagens que forem zero.';
}, true);

executar(apuracao, () => {
  if (!processo.candidatos.length) throw new Error('Cadastre os candidatos antes da apuração.');
  const valores = campos(apuracao);
  const votos = Object.fromEntries(processo.candidatos.map(({ id }) => [id, Number(valores[id])]));
  const { aptos, brancos, nulos, dia } = Object.fromEntries(
    ['aptos', 'brancos', 'nulos', 'dia'].map(campo => [campo, Number(valores[campo])])
  );
  const total = Object.values(votos).reduce((soma, valor) => soma + valor, brancos + nulos);
  if (total > aptos) throw new Error('O total de votos supera o número de eleitores aptos.');
  if ((dia === 1 && total * 2 < aptos) || (dia === 2 && total * 3 < aptos)) {
    throw new Error('A participação exige prorrogação da votação. Registre a apuração após o encerramento.');
  }
  const admissoes = Object.fromEntries(processo.candidatos.map(({ id }) => [id, valores['admissao-' + id]]));
  const dadosAta = Object.fromEntries([
    'gestaoAnterior', 'dataAta', 'horaAta', 'localAta', 'presidenteMesa', 'secretarioMesa',
    'comissaoAnterior', 'testemunhas', 'observacoes'
  ].map(nome => [nome, valores[nome]]));
  salvar({ apuracao: { ...dadosAta, aptos, brancos, nulos, dia, total, votos, admissoes } }, 'Apuração salva.');
  avisoApuracao.textContent = 'Apuração salva. A ata está na seção Atas, calendário e cronograma.';
  mostrarClassificacao();
}, mensagem => {
  avisoApuracao.textContent = mensagem;
});

executar(composicao, () => {
  if (!processo.apuracao) throw new Error('Salve a apuração antes de registrar a composição.');
  const valores = campos(composicao);
  if (!valores.titularesEmpresa && !valores.suplentesEmpresa) {
    throw new Error('Informe os representantes indicados pela empresa.');
  }
  salvar({ composicao: { ...processo.composicao, ...valores } }, 'Composição salva.');
});

const formSubstituicao = $('substituicao-cipa');
const avisoSubstituicao = $('aviso-substituicao');

function membrosAtuais() {
  return composicaoDosEmpregados(processo).filter(item => ['Titular', 'Suplente'].includes(item.situacao));
}

function mostrarSubstituicoes() {
  const membros = membrosAtuais();
  const historico = processo.substituicoes ?? [];
  $('substituicoes-cipa').hidden = !processo.apuracao;
  $('abrir-substituicao').hidden = !membros.length;
  formSubstituicao.hidden = true;
  avisoSubstituicao.textContent = '';
  function linhas(id, textos) {
    $(id).replaceChildren(...textos.map(texto => {
      const item = document.createElement('li');
      item.textContent = texto;
      return item;
    }));
  }
  linhas('membros-cipa', membros.map(item => item.situacao + ' · ' + item.nome));
  linhas('historico-substituicoes', historico.map(descreverSubstituicao));
  const faltam = ['Titular', 'Suplente'].filter((cargo, indice) =>
    membros.filter(item => item.situacao === cargo).length <
      Number(indice ? processo.vagasSuplentes : processo.vagasTitulares));
  $('vacancia-cipa').textContent = historico.some(item => !item.pendente) && faltam.length
    ? 'Vagas em aberto na representação dos empregados: ' + faltam.join(', ') + '.' : '';
}

function indisponiveisSelecionados() {
  return new FormData(formSubstituicao).getAll('indisponivel');
}

function preencherOcorrenciaPendente() {
  const pendente = (processo.substituicoes ?? []).find(item =>
    item.pendente && item.saida === formSubstituicao.elements.saida.value);
  for (const nome of ['data', 'motivo', 'dataAssuncao', 'ata']) {
    formSubstituicao.elements[nome].value = pendente?.[nome] ?? '';
  }
  formSubstituicao.elements.etapa.value = pendente ? (pendente.empossado ? 'depois' : 'antes') : '';
  formSubstituicao.elements.validado.checked = false;
  for (const campo of formSubstituicao.querySelectorAll('[name="indisponivel"]')) {
    campo.checked = pendente?.indisponiveis.includes(campo.value) ?? false;
  }
}

function mostrarSugestaoSubstituicao() {
  const sugestao = $('sugestao-substituicao');
  const etapa = formSubstituicao.elements.etapa.value;
  $('dados-substituicao-empossado').hidden = etapa !== 'depois';
  $('orientacao-substituicao-antes').hidden = etapa !== 'antes';
  const saida = formSubstituicao.elements.saida.value;
  sugestao.textContent = '';
  if (!saida) return;
  try {
    const { membro, titular, suplente } = sugerirSubstituicao(composicaoDosEmpregados(processo), saida, indisponiveisSelecionados());
    const vaga = membro.situacao === 'Titular' && !titular ? 'titular' : 'suplente';
    sugestao.textContent = [
      titular && titular.nome + ' assume como titular.',
      suplente ? suplente.nome + ' assume como suplente.' : 'A vaga de ' + vaga + ' ficará em aberto.'
    ].filter(Boolean).join(' ');
  } catch (erro) {
    sugestao.textContent = erro.message;
  }
}

$('abrir-substituicao').onclick = () => {
  formSubstituicao.reset();
  formSubstituicao.elements.saida.replaceChildren(new Option('Selecione', ''),
    ...membrosAtuais().map(item => new Option(item.nome + ' · ' + item.situacao, item.id)));
  const remanescentes = composicaoDosEmpregados(processo).filter(item => item.situacao === 'Não eleito');
  $('indisponiveis-cipa').hidden = !remanescentes.length;
  $('lista-indisponiveis-cipa').replaceChildren(...remanescentes.map(item => {
    const label = document.createElement('label');
    label.className = 'confirmacao-inline';
    const campo = document.createElement('input');
    Object.assign(campo, { type: 'checkbox', name: 'indisponivel', value: item.id });
    label.append(campo, ' ' + item.nome);
    return label;
  }));
  avisoSubstituicao.textContent = '';
  mostrarSugestaoSubstituicao();
  formSubstituicao.hidden = false;
  formSubstituicao.elements.saida.focus();
};

$('cancelar-substituicao').onclick = () => {
  formSubstituicao.hidden = true;
  avisoSubstituicao.textContent = '';
  $('abrir-substituicao').focus();
};
formSubstituicao.addEventListener('change', evento => {
  if (evento.target.name === 'saida') preencherOcorrenciaPendente();
  mostrarSugestaoSubstituicao();
});

executar(formSubstituicao, () => {
  const { saida, data, etapa, motivo, dataAssuncao, ata, validado } = campos(formSubstituicao);
  const empossado = etapa === 'depois';
  const pendente = !validado;
  const historico = processo.substituicoes ?? [];
  const ultimaEfetivada = historico.filter(item => !item.pendente).at(-1);
  if (empossado ? (!processo.posse || data < processo.posse) : (processo.posse && data > processo.posse)) {
    throw new Error('Confira a data do encerramento e a situação na data da posse cadastrada.');
  }
  const inicioRegistro = empossado
    ? processo.apuracao.dataAta || processo.votacao
    : processo.votacao || processo.apuracao.dataAta;
  if ((inicioRegistro && data < inicioRegistro) ||
      (ultimaEfetivada && (data < ultimaEfetivada.data || (!empossado && ultimaEfetivada.empossado)))) {
    throw new Error('Confira a ordem cronológica. Antes da posse, o encerramento pode ser registrado a partir da votação.');
  }
  const indisponiveis = indisponiveisSelecionados();
  const { membro, titular, suplente } = sugerirSubstituicao(composicaoDosEmpregados(processo), saida, indisponiveis);
  if (!pendente && empossado && (titular || suplente) && (!dataAssuncao || dataAssuncao < data)) {
    throw new Error('Informe a data em que o substituto assume.');
  }
  if (!pendente && empossado && !ata) throw new Error('Informe a identificação da ata de reunião.');
  const evento = {
    saida, nomeSaida: membro.nome, cargo: membro.situacao, data, motivo, empossado, pendente, indisponiveis,
    ata: empossado ? ata : '',
    dataAssuncao: empossado && (titular || suplente) ? dataAssuncao : '',
    titular: titular?.id, nomeTitular: titular?.nome, suplente: suplente?.id, nomeSuplente: suplente?.nome,
    vaga: membro.situacao === 'Titular' && !titular ? 'Titular' : suplente ? '' : 'Suplente'
  };
  if (!pendente && !confirm(descreverSubstituicao(evento) + '\n\nConfirmar a atualização da composição?')) return;
  const mensagem = pendente ? 'Registro salvo como pendente de validação.' : 'Substituição registrada.';
  salvar({ substituicoes: [...historico.filter(item => !item.pendente || item.saida !== saida), evento] }, mensagem);
  mostrarSubstituicoes();
  avisoSubstituicao.textContent = mensagem;
}, mensagem => { avisoSubstituicao.textContent = mensagem; });

const dialogFoto = $('foto-candidato');
const formFoto = $('form-foto-candidato');
const statusFoto = $('status-foto-candidato');
const removerFoto = $('remover-foto-candidato');
const bucketFotos = 'cipa-fotos-candidatos';
let alvoFoto;
let salvandoFoto = false;

function abrirFotoCandidato(candidato) {
  alvoFoto = candidato;
  formFoto.reset();
  $('titulo-foto-candidato').textContent = 'Foto do cartaz · ' + candidato.nome;
  statusFoto.textContent = candidato.fotoLocal ? 'Já existe uma foto salva neste navegador.' : '';
  removerFoto.hidden = !candidato.fotoLocal;
  dialogFoto.showModal();
}

$('fechar-foto-candidato').onclick = () => {
  if (!salvandoFoto) dialogFoto.close();
};
dialogFoto.addEventListener('cancel', evento => {
  if (salvandoFoto) evento.preventDefault();
});

async function obterStorageFotos() {
  const cliente = online.cliente();
  const resposta = await cliente?.auth.getSession();
  const usuario = resposta?.data?.session?.user;
  if (!usuario) throw new Error('Entre no SST Vision para acessar as fotos salvas no Supabase.');
  return { usuario, storage: cliente.storage.from(bucketFotos) };
}

function bancoFotos(modo, operacao) {
  return new Promise((resolve, reject) => {
    const abertura = indexedDB.open('sst-vision-cipa-fotos', 1);
    abertura.onupgradeneeded = () => abertura.result.createObjectStore('fotos');
    abertura.onerror = () => reject(abertura.error);
    abertura.onsuccess = () => {
      const banco = abertura.result;
      const transacao = banco.transaction('fotos', modo);
      const pedido = operacao(transacao.objectStore('fotos'));
      transacao.oncomplete = () => { banco.close(); resolve(pedido.result); };
      transacao.onabort = () => { banco.close(); reject(transacao.error); };
    };
  });
}

async function atualizarFoto(arquivo) {
  if (salvandoFoto) return;
  const atual = processo;
  const candidato = alvoFoto;
  salvandoFoto = true;
  for (const campo of formFoto.elements) campo.disabled = true;
  statusFoto.textContent = arquivo ? 'Salvando foto…' : 'Removendo foto…';
  let chave;
  let salvo = false;
  try {
    if (arquivo) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(arquivo.type) ||
          !arquivo.size || arquivo.size > 5 * 1024 * 1024) {
        throw new Error('Escolha uma foto JPG, PNG ou WebP de até 5 MB.');
      }
      chave = crypto.randomUUID();
      await bancoFotos('readwrite', fotos => fotos.put(arquivo, chave));
    }
    if (processo !== atual) throw new Error('O processo mudou. Abra o cadastro do candidato novamente.');
    alterarCandidatos(atual.candidatos.map(item => item.id === candidato.id
      ? { ...item, fotoLocal: chave ?? null } : item), false);
    salvo = true;
    alvoFoto = processo.candidatos.find(item => item.id === candidato.id);
    removerFoto.hidden = !alvoFoto.fotoLocal;
    if (candidato.fotoLocal) await bancoFotos('readwrite', fotos => fotos.delete(candidato.fotoLocal));
    formFoto.reset();
    statusFoto.textContent = arquivo ? 'Foto salva neste navegador.' : 'Foto local removida do cartaz.';
  } catch (erro) {
    if (chave && !salvo) await bancoFotos('readwrite', fotos => fotos.delete(chave)).catch(() => {});
    statusFoto.textContent = erro?.message || 'Não foi possível salvar a foto neste navegador.';
  } finally {
    salvandoFoto = false;
    for (const campo of formFoto.elements) campo.disabled = false;
  }
}

formFoto.onsubmit = evento => {
  evento.preventDefault();
  void atualizarFoto(formFoto.elements.arquivo.files[0]);
};
removerFoto.onclick = () => void atualizarFoto();

async function fotosDoCartaz(candidatos) {
  const caminhos = candidatos.filter(item => item.fotoStoragePath).map(item => item.fotoStoragePath);

  let urls = new Map();
  try {
    const { storage } = caminhos.length ? await obterStorageFotos() : {};
    const { data, error } = storage ? await storage.createSignedUrls(caminhos, 300) : {};
    if (!error) urls = new Map((data ?? []).map(item => [item.path, item.signedUrl]));
  } catch {
    // O cartaz pode ser aberto com os dados já disponíveis.
  }
  let falhas = false;
  const resultado = await Promise.all(candidatos.map(async item => {
    if (item.fotoLocal) {
      try {
        const arquivo = await bancoFotos('readonly', fotos => fotos.get(item.fotoLocal));
        if (arquivo) {
          const fotoLocalUrl = await new Promise((resolve, reject) => {
            const leitor = new FileReader();
            leitor.onload = () => resolve(leitor.result);
            leitor.onerror = () => reject(leitor.error);
            leitor.readAsDataURL(arquivo);
          });
          return { ...item, fotoLocalUrl };
        }
      } catch {
        // Use a foto alternativa, se disponível.
      }
      falhas = true;
    }
    if (item.fotoStoragePath && !urls.get(item.fotoStoragePath)) falhas = true;
    return { ...item, fotoUrl: urls.get(item.fotoStoragePath) || item.fotoUrl };
  }));
  return { candidatos: resultado, falhas };
}

const tituloPagina = document.title;
const previaDocumento = $('previsao');
const botaoImprimir = $('imprimir');
const avisoFotos = $('aviso-fotos-cartaz');
let sessaoPrevia;
const importarPresenca = $('importar-presenca');
const formPresenca = $('form-importar-presenca');
const avisoPresenca = $('aviso-importacao-presenca');
importarPresenca.onclick = () => {
  formPresenca.elements.nomes.value = (processo.nomesPresenca ?? []).join('\n');
  avisoPresenca.textContent = '';
  formPresenca.hidden = false;
  formPresenca.elements.nomes.focus();
};
$('cancelar-importacao-presenca').onclick = () => {
  formPresenca.hidden = true;
  importarPresenca.focus();
};
formPresenca.onsubmit = evento => {
  evento.preventDefault();
  const nomes = formPresenca.elements.nomes.value.split(/\r?\n/)
    .map(linha => linha.trim()).filter(Boolean);
  if (/^(nome|nome do empregado|nome do colaborador)$/i.test(nomes[0] ?? '')) nomes.shift();
  if (nomes.some(nome => nome.includes('\t') || nome.length > 200)) {
    avisoPresenca.textContent = 'Cole somente a coluna de nomes, com um nome por linha.';
    return;
  }
  if (nomes.length > Number(processo.numeroEmpregados)) {
    avisoPresenca.textContent = 'A lista tem mais nomes do que o número de empregados cadastrado.';
    return;
  }
  try {
    salvar({ nomesPresenca: nomes }, 'Lista de colaboradores salva.');
    prepararDocumento($('papel'), 'presenca', processo, []);
    formPresenca.hidden = true;
    importarPresenca.focus();
  } catch (erro) {
    avisoPresenca.textContent = erro.message;
  }
};
previaDocumento.addEventListener('close', () => {
  document.title = tituloPagina;
});

async function carregarFotosCartaz(sessao, falhasStorage) {
  const fotos = [...$('papel').querySelectorAll('.cartaz-candidatos img')];
  if (!fotos.length && !falhasStorage) return;
  botaoImprimir.disabled = true;
  avisoFotos.hidden = false;
  avisoFotos.textContent = 'Carregando fotos dos candidatos…';
  let limite;
  const tempoEsgotado = new Promise(resolve => {
    limite = setTimeout(() => resolve(false), 8000);
  });
  const resultados = await Promise.all(fotos.map(foto =>
    Promise.race([foto.decode().then(() => true, () => false), tempoEsgotado])
  ));
  clearTimeout(limite);
  if (sessaoPrevia !== sessao || !previaDocumento.open) return;
  resultados.forEach((carregou, indice) => {
    if (!carregou) fotos[indice].remove();
  });
  const falhas = resultados.filter(carregou => !carregou).length;
  avisoFotos.hidden = !falhas && !falhasStorage;
  avisoFotos.textContent = falhasStorage
    ? 'Algumas fotos salvas não puderam ser acessadas neste navegador.'
    : falhas ? 'Algumas fotos não carregaram. Confira os links cadastrados.'
    : '';
  botaoImprimir.disabled = false;
}

function abrirPrevia(modelo, titulo, falhasStorage = false) {
  sessaoPrevia = Symbol();
  botaoImprimir.disabled = false;
  avisoFotos.hidden = true;
  avisoFotos.textContent = '';
  importarPresenca.hidden = modelo !== 'presenca';
  formPresenca.hidden = true;
  $('orientacao-relatorio-reuniao').hidden = modelo !== 'relatorio-reuniao';
  previaDocumento.showModal();
  document.title = titulo;
  if (modelo === 'cartaz') void carregarFotosCartaz(sessaoPrevia, falhasStorage);
}

async function abrirModelo(evento) {
  const botao = evento.target.closest('[data-modelo]');
  if (!botao) return;
  const modelo = botao.dataset.modelo;
  const atual = processo;
  const aviso = evento.currentTarget.parentElement.querySelector('[data-aviso-documento]');
  aviso.hidden = false;
  aviso.textContent = 'Preparando documento…';
  botao.disabled = true;
  try {
    let dadosDocumento = atual;
    if ((['apuracao', 'posse', 'calendario-reunioes'].includes(modelo) || (modelo === 'sindicato' && !Object.hasOwn(atual.empresa, 'endereco'))) && atual.empresa.id) {
      const consulta = new URLSearchParams({
        select: 'endereco,telefone',
        id: 'eq.' + atual.empresa.id
      });
      try {
        const { url, anonKey } = window.SUPABASE_CONFIG;
        const resposta = await fetch(url + '/rest/v1/empresas?' + consulta, {
          headers: { apikey: anonKey, Authorization: 'Bearer ' + anonKey },
          signal: AbortSignal.timeout(5000)
        });
        if (resposta.ok) {
          const [cadastro] = await resposta.json();
          dadosDocumento = { ...atual, empresa: { ...atual.empresa, ...cadastro } };
        }
      } catch {
        // A carta ainda pode ser gerada com a identificação disponível.
      }
    }
    if (processo !== atual || $('editor').hidden) return;
    if (modelo === 'edital') {
      const link = $('link-cipa');
      if (link.value && (link.dataset.teste || (link.dataset.inicio === atual.inicio && link.dataset.fim === atual.fim))) {
        dadosDocumento = { ...atual, linkEdital: link.value, linkEditalTeste: Boolean(link.dataset.teste) };
      }
    }
    const candidatos = candidatosOrdenados();
    const cartaz = modelo === 'cartaz' ? await fotosDoCartaz(candidatos) : { candidatos, falhas: false };
    if (processo !== atual || $('editor').hidden) return;
    prepararDocumento($('papel'), modelo, dadosDocumento, cartaz.candidatos);
    aviso.hidden = true;
    abrirPrevia(modelo, botao.textContent.trim(), cartaz.falhas);
  } catch (erro) {
    if (processo === atual) {
      aviso.hidden = false;
      aviso.textContent = erro.message || 'Não foi possível abrir a prévia do documento.';
    }
  } finally {
    botao.disabled = false;
  }
}
for (const grupo of document.querySelectorAll('[data-modelos]')) grupo.addEventListener('click', abrirModelo);
$('imprimir').onclick = () => window.print();
const online = criarGestaoInscricoes({
  importar(inscricaoOnline) {
    const { protocolo, nome, cargo, setor, apelido } = inscricaoOnline;
    if (processo.candidatos.some(item => item.id === protocolo)) return;
    if (processo.candidatos.some(item => item.nome.localeCompare(nome, 'pt-BR', { sensitivity: 'base' }) === 0)) {
      throw new Error('Já existe um candidato com este nome. Confira a inscrição antes de incluir.');
    }
    alterarCandidatos([...processo.candidatos, { id: protocolo, nome, cargo, setor, apelido: apelido ?? '', origem: 'link' }], true);
    return processo.candidatos.some(item => item.id === protocolo);
  },
  importada: protocolo => processo?.candidatos.some(item => item.id === protocolo)
});

listar();
