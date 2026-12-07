import { classificarCandidatos, composicaoDosEmpregados, descreverSubstituicao } from './classificacao.js';
import { qrcode } from '../vendor/qrcode/qrcode.mjs';

const simboloSst = new URL('./seguranca-do-trabalho.webp', import.meta.url).href;

const data = valor => valor ? valor.split('-').reverse().join('/') : '';
export function urlFotoCandidato(valor) {
  if (typeof valor !== 'string' || !valor.trim()) return '';
  try {
    const url = new URL(valor.trim());
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export function prepararDocumento(destino, modelo, processo, candidatos) {
  let papel = destino;
  const titulo = {
    'calendario-reunioes': 'Calendário de reuniões ordinárias da CIPA',
    cronograma: 'Cronograma da eleição da CIPA',
    inscricao: 'Ficha de inscrição de candidato',
    cartaz: 'Candidatos à eleição da CIPA',
    cedula: 'Cédula de votação',
    presenca: 'Lista de presença da votação',
    apuracao: 'Ata de apuração da eleição da CIPA',
    posse: 'Ata de instalação e posse da CIPA'
  };
  const { empresa, unidade, ano, edital, inicio, fim, inscricaoLocal, votacao,
    horario, local, sindicato, apuracao, posse, composicao } = processo;

  function exigir(condicao, orientacao) {
    if (!condicao) throw new Error(orientacao);
  }

  function elemento(tag, texto, pai = papel) {
    const no = document.createElement(tag);
    no.textContent = texto;
    pai.append(no);
    return no;
  }

  function lista(linhas, pai = papel, tag = 'ul') {
    const itens = elemento(tag, '', pai);
    for (const linha of linhas) elemento('li', linha, itens);
  }

  const identificacao = [empresa.nome, unidade, 'Gestão ' + ano].filter(Boolean).join(' · ');
  const localData = [data(votacao), horario, local].filter(Boolean).join(' · ');
  const periodo = data(inicio) + ' a ' + data(fim);
  const assinatura = '\n\n________________________________________';

  if (modelo === 'edital') {
    exigir(edital && inicio && fim && (inscricaoLocal || processo.linkEdital) && votacao && horario && local,
      'Salve a divulgação do edital, as informações de inscrição e as informações da votação.');
  }
  if (['cartaz', 'cedula', 'termo-imagem'].includes(modelo)) exigir(candidatos.length, 'Cadastre os candidatos antes de gerar o documento.');
  const totalEmpregados = Number(processo.numeroEmpregados);
  if (modelo === 'calendario-reunioes') exigir(processo.reunioesOrdinarias?.length, 'Gere e salve o calendário de reuniões primeiro.');
  if (modelo === 'presenca') {
    exigir(votacao && local, 'Salve a data e o local da votação.');
    exigir(Number.isSafeInteger(totalEmpregados) && totalEmpregados > 0,
      'Informe e salve o número de empregados do estabelecimento para gerar a lista de presença.');
  }
  if (modelo === 'apuracao') {
    exigir(apuracao, 'Clique em Salvar apuração antes de gerar a ata.');
    exigir(votacao, 'Em Dados e cronograma, preencha a Data da votação e clique em Salvar dados.');
  }
  if (modelo === 'posse') exigir(posse && composicao, 'Salve a data da posse e a composição antes de gerar a ata.');

  papel.replaceChildren();
  function cabecalhoDocumento(pai) {
    const cabecalho = elemento('div', '', pai);
    cabecalho.className = 'cipa-documento-cabecalho';
    if (processo.logoEmpresa) {
      const logo = elemento('img', '', cabecalho);
      logo.className = 'cipa-logo-empresa';
      logo.src = processo.logoEmpresa;
      logo.alt = empresa.nome;
    }
    const titulos = elemento('div', '', cabecalho);
    titulos.className = 'cipa-documento-titulos';
    const simbolo = elemento('img', '', cabecalho);
    simbolo.className = 'cipa-simbolo-sst';
    simbolo.src = simboloSst;
    simbolo.alt = 'Segurança do Trabalho';
    return titulos;
  }

  function rodapeDocumento(pai) {
    if (!processo.logoApoio) return;
    const rodape = elemento('div', '', pai);
    rodape.className = 'cipa-documento-rodape';
    const logo = elemento('img', '', rodape);
    logo.src = processo.logoApoio;
    logo.alt = 'Apoio em SST';
  }

  if (modelo === 'termo-imagem') {
    for (const candidato of candidatos) {
      const termo = elemento('div', '');
      termo.className = 'termo-imagem-cipa';
      const titulos = cabecalhoDocumento(termo);
      elemento('h2', 'Termo de autorização de uso de imagem', titulos);
      elemento('p', 'Cartaz de candidatos à CIPA · ' + identificacao, titulos).className = 'termo-imagem-identificacao';

      const autorizacao = elemento('p', '', termo);
      autorizacao.append('Eu, ');
      elemento('strong', candidato.nome, autorizacao);
      autorizacao.append(', candidato(a) à representação dos empregados na CIPA, autorizo, de forma livre e voluntária, a ');
      elemento('strong', empresa.nome, autorizacao);
      autorizacao.append(' a utilizar a fotografia que forneci, acompanhada do meu nome, exclusivamente para me identificar no cartaz de candidatos à eleição da CIPA, gestão ' +
        ano + ', afixado no mural interno ' + (unidade ? 'do estabelecimento ' + unidade : 'da empresa') + '.');

      elemento('p', 'A autorização vale da afixação do cartaz até o encerramento da votação, incluindo eventual prorrogação. Qualquer uso da fotografia em outros canais ou para outra finalidade dependerá de nova autorização.', termo);
      elemento('p', 'A autorização é opcional. Minha candidatura e a divulgação do meu nome na relação de candidatos independem da autorização para uso da foto.', termo);
      elemento('p', 'Posso revogar esta autorização a qualquer momento, gratuitamente, mediante solicitação ao RH ou à Comissão Eleitoral. Após o recebimento da solicitação, a empresa retirará ou substituirá o cartaz que contém a minha fotografia.', termo);

      const assinaturaTermo = elemento('div', '', termo);
      assinaturaTermo.className = 'termo-imagem-assinatura';
      elemento('p', 'Local e data: __________________________________________', assinaturaTermo);
      elemento('p', assinatura.trimStart() + '\nAssinatura do(a) candidato(a)', assinaturaTermo);
      rodapeDocumento(termo);
    }
    return;
  }

  if (modelo === 'edital') {
    const cartaz = elemento('div', '');
    cartaz.className = 'edital-cartaz';
    const titulos = cabecalhoDocumento(cartaz);
    elemento('p', 'Comissão Interna de Prevenção de Acidentes e de Assédio', titulos).className = 'edital-abertura';
    elemento('p', 'Eleição da', titulos).className = 'edital-eleicao';
    elemento('h2', 'CIPA', titulos).className = 'edital-sigla';
    elemento('p', 'Gestão ' + ano, titulos).className = 'edital-gestao';
    elemento('h3', 'Edital de convocação · NR-05', cartaz).className = 'edital-faixa';
    elemento('p', [empresa.nome, unidade].filter(Boolean).join(' · '), cartaz).className = 'edital-empresa';
    elemento('p', 'A empresa convoca os empregados deste estabelecimento para eleger seus representantes na CIPA.', cartaz);

    const informacoes = elemento('dl', '', cartaz);
    const dadosEdital = [
      ['Inscrições', 'De ' + periodo + '. Os empregados do estabelecimento podem se candidatar, independentemente do setor ou local de trabalho.'],
      ['Local ou canal de inscrição', inscricaoLocal || (processo.linkEdital ? 'Inscrição online' : '')],
      ['Votação secreta', localData],
      ['Divulgação do edital', data(edital)]
    ];
    if (Number(processo.vagasTitulares) > 0 && processo.vagasSuplentes) {
      dadosEdital.splice(1, 0, ['Vagas dos empregados',
        processo.vagasTitulares + ' titular(es) e ' + processo.vagasSuplentes + ' suplente(s).']);
    }
    for (const [rotulo, valor] of dadosEdital) {
      if (!valor) continue;
      const item = elemento('div', '', informacoes);
      elemento('dt', rotulo, item);
      const detalhes = elemento('dd', valor, item);
      if (rotulo !== 'Local ou canal de inscrição' || !processo.linkEdital) continue;

      const codigo = qrcode(0, 'M');
      codigo.addData(processo.linkEdital);
      codigo.make();
      const online = elemento('div', '', detalhes);
      online.className = 'edital-online';
      const imagem = elemento('img', '', online);
      imagem.src = codigo.createDataURL(5, 20);
      imagem.alt = 'QR Code do formulário de inscrição';
      const acesso = elemento('div', '', online);
      elemento('strong', processo.linkEditalTeste ? 'Link de teste' : 'Link de inscrição', acesso);
      const link = elemento('a', processo.linkEdital, acesso);
      link.href = processo.linkEdital;
    }
    elemento('p', assinatura + '\nResponsável pela convocação', cartaz);
    rodapeDocumento(cartaz);
    return;
  }

  if (modelo === 'sindicato') {
    const carta = elemento('div', '');
    carta.className = 'comunicado-sindicato';
    const cabecalho = elemento('div', '', carta);
    cabecalho.className = 'comunicado-cabecalho';
    const titulos = cabecalhoDocumento(cabecalho);
    elemento('h2', 'Comunicado ao sindicato', titulos);
    elemento('p', empresa.nome, titulos);
    const documento = empresa.numero_documento && [empresa.tipo_documento, empresa.numero_documento].filter(Boolean).join(' ');
    const contato = [documento, empresa.endereco, empresa.telefone && 'Telefone ' + empresa.telefone].filter(Boolean).join(' · ');
    if (contato) elemento('p', contato, titulos);

    const { cidadeComunicado, dataComunicado, fimDivulgacaoEdital, dataApuracaoPrevista,
      signatarioComunicado, funcaoComunicado } = processo;
    const dataEmissao = dataComunicado
      ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(dataComunicado))
      : '____ de __________________ de ________';
    elemento('p', (cidadeComunicado || '________________________') + ', ' + dataEmissao + '.', carta);
    elemento('p', 'AO\n' + (sindicato || '________________________________________').toLocaleUpperCase('pt-BR'), carta).className = 'comunicado-destinatario';
    elemento('h3', 'Ref. Processo eleitoral da CIPA', carta);

    const identificacaoEmpresa = [empresa.nome, empresa.endereco && 'situada em ' + empresa.endereco,
      documento && 'inscrita sob ' + documento].filter(Boolean).join(', ');
    elemento('p', identificacaoEmpresa + ', vem comunicar o início do processo eleitoral da Comissão Interna de Prevenção de Acidentes e de Assédio (CIPA), gestão ' +
      ano + (unidade ? ', no estabelecimento ' + unidade : '') + ', conforme o cronograma abaixo.', carta);
    const preencherData = valor => data(valor) || '____/____/________';
    const divulgacao = preencherData(edital) + (fimDivulgacaoEdital ? ' a ' + data(fimDivulgacaoEdital) : '');
    elemento('p', [
      'Prazo para inscrição dos candidatos: ' + preencherData(inicio) + ' a ' + preencherData(fim),
      'Divulgação do edital da eleição: ' + divulgacao,
      'Data da eleição: ' + preencherData(votacao),
      'Apuração dos votos: ' + (data(dataApuracaoPrevista || votacao) || 'A definir'),
      'Reunião de posse: ' + (data(posse) || 'A definir')
    ].join('\n'), carta);
    elemento('p', 'Sendo o que tínhamos para o momento, subscrevemo-nos.', carta);
    elemento('p', 'Atenciosamente,', carta);
    const fechamento = elemento('div', '', carta);
    fechamento.className = 'comunicado-fechamento';
    elemento('p', '________________________________________\n' +
      [signatarioComunicado, funcaoComunicado || 'Representante da organização'].filter(Boolean).join('\n'), fechamento);
    elemento('p', 'Recebido em ____/____/________\n________________________________________\nProtocolo ou assinatura do sindicato', fechamento);
    rodapeDocumento(carta);
    return;
  }

  if (modelo === 'cedula') {
    const folha = elemento('div', '');
    folha.className = 'folha-cedulas';
    for (let numero = 0; numero < 10; numero++) {
      const cedula = elemento('section', '', folha);
      cedula.className = 'cedula';
      const titulos = cabecalhoDocumento(cedula);
      elemento('h2', titulo[modelo], titulos);
      elemento('p', empresa.nome + ' · Gestão ' + ano, titulos);
      elemento('p', 'Marque apenas um candidato.', cedula);
      const opcoes = elemento('ul', '', cedula);
      for (const candidato of candidatos) {
        const opcao = elemento('li', '', opcoes);
        elemento('span', '', opcao).className = 'quadrado-voto';
        elemento('span', candidato.apelido ? candidato.nome + ' (' + candidato.apelido + ')' : candidato.nome, opcao).className = 'cedula-nome';
      }
      rodapeDocumento(cedula);
    }
    return;
  }

  papel = elemento('div', '');
  papel.className = 'cipa-documento';
  const titulos = cabecalhoDocumento(papel);
  const tituloDocumento = modelo === 'relatorio-reuniao'
    ? processo.reuniaoRelatorio.numero + 'ª reunião ordinária da CIPA'
    : titulo[modelo];
  elemento('h2', tituloDocumento, titulos);
  elemento('p', identificacao, titulos);
  if (modelo === 'relatorio-reuniao') {
    const reuniao = processo.reuniaoRelatorio;
    function campoEditavel(rotulo, valor) {
      elemento('h3', rotulo);
      const campo = elemento('div', valor);
      campo.className = 'relatorio-reuniao-editavel';
      campo.contentEditable = 'plaintext-only';
      campo.setAttribute('role', 'textbox');
      campo.setAttribute('aria-label', rotulo);
      campo.setAttribute('aria-multiline', 'true');
    }
    const dataReuniao = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'full', timeZone: 'UTC' })
      .format(new Date(reuniao.data));
    campoEditavel('Abertura', `Em ${dataReuniao}, às ${reuniao.horario}, em ${reuniao.local}, realizou-se a ${reuniao.numero}ª reunião ordinária da Comissão Interna de Prevenção de Acidentes e de Assédio (CIPA), gestão ${ano}.`);
    campoEditavel('Coordenação e participantes', '');
    campoEditavel('Pauta da reunião', reuniao.pauta);
    campoEditavel('Deliberações', '');
    campoEditavel('Encaminhamentos, responsáveis e prazos', '');
    campoEditavel('Assuntos adicionais', '');
    campoEditavel('Assinaturas', '');
  }

  if (modelo === 'calendario-reunioes') {
    if (empresa.endereco) elemento('p', 'Endereço: ' + empresa.endereco);
    const reunioes = processo.reunioesOrdinarias.map((reuniao, indice) => ({ ...reuniao, etapa: String(indice + 1) }));
    if (posse) reunioes.unshift({ etapa: 'Posse', data: posse, horario: composicao?.horaPosse, local: composicao?.localPosse });
    const formato = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: '2-digit',
      month: '2-digit', year: 'numeric', timeZone: 'UTC' });
    const tabela = elemento('table', '');
    tabela.className = 'presenca-votacao tabela-reunioes-cipa';
    const cabecalho = elemento('tr', '', elemento('thead', '', tabela));
    for (const rotulo of ['Nº', 'Data', 'Horário', 'Local', 'Pauta prevista']) elemento('th', rotulo, cabecalho).scope = 'col';
    const corpo = elemento('tbody', '', tabela);
    for (const reuniao of reunioes) {
      const linha = elemento('tr', '', corpo);
      for (const valor of [reuniao.etapa, formato.format(new Date(reuniao.data)), reuniao.horario || '—',
        reuniao.local || '—', reuniao.pauta || '—']) elemento('td', valor, linha);
    }
    elemento('h3', 'Ciência do calendário');
    elemento('p', 'Declaro que recebi uma cópia e estou ciente das datas previstas para as reuniões ordinárias.');
    const ciencia = elemento('table', '');
    ciencia.className = 'presenca-votacao ciencia-reunioes-cipa';
    const colunas = elemento('tr', '', elemento('thead', '', ciencia));
    for (const rotulo of ['Nome', 'Assinatura']) elemento('th', rotulo, colunas).scope = 'col';
    const assinaturas = elemento('tbody', '', ciencia);
    const quantidade = Math.max(4, 2 * (Number(processo.vagasTitulares || 0) + Number(processo.vagasSuplentes || 0)));
    for (let indice = 0; indice < quantidade; indice++) {
      const linha = elemento('tr', '', assinaturas);
      elemento('td', '', linha);
      elemento('td', '', linha);
    }
  }

  if (modelo === 'cronograma') {
    const { dataComunicado, fimDivulgacaoEdital, dataApuracaoPrevista, fimMandato,
      prazoEditalDias, prazoSindicatoDias } = processo;
    const faixa = (de, ate) => de && ate ? data(de) + ' a ' + data(ate) : data(de || ate);
    const etapas = [
      ['Comunicado ao sindicato', data(dataComunicado)],
      ['Divulgação do edital', faixa(edital, fimDivulgacaoEdital)],
      ['Inscrições', inicio && fim ? faixa(inicio, fim) : [inicio && 'Início: ' + data(inicio), fim && 'Fim: ' + data(fim)].filter(Boolean).join(' · ')],
      ['Votação', votacao ? localData : ''],
      ['Apuração prevista', data(dataApuracaoPrevista || votacao)],
      ['Fim do mandato atual', data(fimMandato)],
      ['Posse', data(posse)]
    ];
    const tabela = elemento('table', '');
    tabela.className = 'presenca-votacao cronograma-cipa';
    const cabecalho = elemento('tr', '', elemento('thead', '', tabela));
    for (const texto of ['Etapa', 'Data ou período']) elemento('th', texto, cabecalho).scope = 'col';
    const corpo = elemento('tbody', '', tabela);
    for (const [etapa, valor] of etapas) {
      const linha = elemento('tr', '', corpo);
      elemento('th', etapa, linha).scope = 'row';
      elemento('td', valor || 'A definir', linha);
    }
    elemento('h3', 'Entenda os períodos');
    const orientacoes = [
      'Sindicato: comunique o início do processo com antecedência e guarde a confirmação de entrega (NR-05, 5.5.1.1).' +
        (prazoSindicatoDias ? ' Prazo cadastrado: ' + prazoSindicatoDias + ' dias corridos antes do fim do mandato.' : ''),
      'Convocação e votação: se houver mandato em curso, a convocação deve ocorrer com pelo menos 60 dias de antecedência e a votação, com pelo menos 30 dias (5.5.1 e 5.5.3, “f”).' +
        (Number(prazoEditalDias) > 60 ? ' Prazo cadastrado para o edital: ' + prazoEditalDias + ' dias corridos.' : ''),
      'Inscrições: o período mínimo é de 15 dias corridos (5.5.3, “b”).',
      'Apuração: confirme a participação mínima antes da contagem. Se houver prorrogação, a data prevista pode mudar (5.5.4 e 5.5.4.1).',
      'Posse: em caso de renovação, ocorre no primeiro dia útil após o fim do mandato anterior (5.4.7).'
    ];
    for (const texto of orientacoes) elemento('p', texto).className = 'cronograma-nota';
  }

  if (modelo === 'inscricao') {
    elemento('p', 'Nome: _____________________________________________________________\n\nCargo: _________________________ Setor: ___________________________\n\nApelido (opcional): __________________________________________________');
    elemento('p', 'Solicito minha inscrição como candidato(a) à representação dos empregados na CIPA.');
    elemento('p', 'Data: ____/____/________' + assinatura + '\nAssinatura do(a) candidato(a)');
    const comprovante = elemento('div', '');
    comprovante.className = 'comprovante-destacavel';
    elemento('h3', 'Comprovante de inscrição', comprovante);
    elemento('p', identificacao + '\nNome: ____________________________________ Data: ____/____/________' +
      assinatura + '\nResponsável pelo recebimento', comprovante);
  }
  if (modelo === 'cartaz') {
    const grade = elemento('ul', '', papel);
    grade.className = 'cartaz-candidatos';
    for (const candidato of candidatos) {
      const cartao = elemento('li', '', grade);
      const url = candidato.fotoLocalUrl || urlFotoCandidato(candidato.fotoUrl);
      if (url) {
        const foto = elemento('img', '', cartao);
        foto.alt = '';
        foto.referrerPolicy = 'no-referrer';
        foto.src = url;
      }
      const dados = elemento('div', '', cartao);
      dados.className = 'cartaz-candidato-dados';
      elemento('strong', candidato.nome, dados).className = 'cartaz-candidato-nome';
      if (candidato.cargo) elemento('span', candidato.cargo, dados);
      if (candidato.apelido) elemento('span', 'Apelido: ' + candidato.apelido, dados);
    }
    if (localData) elemento('p', 'Votação · ' + localData).className = 'cartaz-votacao';
  }
  if (modelo === 'presenca') {
    elemento('p', 'Votação prevista · ' + localData);
    elemento('p', 'Data efetiva: ____/____/________     Turno: __________________     Folha: ______');
    const tabela = elemento('table', '');
    tabela.className = 'presenca-votacao';
    const cabecalho = elemento('tr', '', elemento('thead', '', tabela));
    for (const rotulo of ['Nº', 'Nome do empregado', 'Assinatura']) {
      const coluna = elemento('th', rotulo, cabecalho);
      coluna.scope = 'col';
    }
    const corpo = elemento('tbody', '', tabela);
    for (let linha = 1; linha <= totalEmpregados; linha++) {
      const registro = elemento('tr', '', corpo);
      for (const valor of [String(linha), processo.nomesPresenca?.[linha - 1] ?? '', '']) elemento('td', valor, registro);
    }
  }
  if (modelo === 'apuracao') {
    const { gestaoAnterior, dataAta, horaAta, localAta, presidenteMesa, secretarioMesa,
      comissaoAnterior, testemunhas, aptos, dia, total, brancos, nulos, observacoes } = apuracao;
    const dataRegistro = data(dataAta) || '____/____/________';
    const textoCorrido = valor => String(valor ?? '').trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
    const endereco = textoCorrido(empresa.endereco);
    const localContagem = textoCorrido(localAta) || '________________________';
    const localizacao = [endereco && 'no endereço ' + endereco, 'no local indicado como ' + localContagem].filter(Boolean).join(', ');
    const abertura = [
      `Em ${dataRegistro}, às ${horaAta || '____:____'}, ${localizacao}, foi realizada a apuração dos votos da eleição dos representantes dos empregados na CIPA para a gestão ${ano}.`,
      `A votação teve início em ${data(votacao)} e foi encerrada ${Number(dia) === 1 ? 'no mesmo dia' : 'no ' + dia + 'º dia'}.`
    ];
    const gestao = gestaoAnterior ? ' da gestão ' + textoCorrido(gestaoAnterior) : '';
    if (textoCorrido(comissaoAnterior)) abertura.push('A comissão anterior' + gestao + ' era composta por ' + textoCorrido(comissaoAnterior) + '.');
    else if (gestao) abertura.push('A comissão anterior era' + gestao + '.');
    const mesa = [
      presidenteMesa && 'presidida por ' + textoCorrido(presidenteMesa),
      secretarioMesa && 'secretariada por ' + textoCorrido(secretarioMesa)
    ].filter(Boolean);
    if (mesa.length) abertura.push('A mesa de apuração foi ' + mesa.join(' e ') + '.');
    if (textoCorrido(testemunhas)) abertura.push('Acompanharam a apuração: ' + textoCorrido(testemunhas) + '.');
    elemento('p', abertura.join(' '));

    function tabelaAta(colunas, linhas) {
      const tabela = elemento('table', '');
      tabela.className = 'presenca-votacao ata-apuracao-tabela';
      const cabecalho = elemento('tr', '', elemento('thead', '', tabela));
      for (const coluna of colunas) elemento('th', coluna, cabecalho).scope = 'col';
      const corpo = elemento('tbody', '', tabela);
      for (const valores of linhas) {
        const linha = elemento('tr', '', corpo);
        for (const valor of valores) elemento('td', String(valor), linha);
      }
    }

    elemento('h3', 'Resumo da apuração');
    tabelaAta(['Descrição', 'Total'], [
      ['Eleitores aptos', aptos],
      ['Votos válidos', total - brancos - nulos],
      ['Votos em branco', brancos],
      ['Votos nulos', nulos],
      ['Total de votos', total]
    ]);
    const classificacao = classificarCandidatos({ ...processo, candidatos });
    elemento('h3', 'Classificação em ordem decrescente de votos');
    tabelaAta(['Posição', 'Candidato(a)', 'Votos', 'Situação'], classificacao
      .map(({ nome, votos, posicao, situacao }) => [posicao ? posicao + 'º' : '—', nome, votos, situacao]));
    if (observacoes) elemento('p', observacoes);
    const eleitos = classificacao.filter(({ situacao }) => situacao === 'Titular' || situacao === 'Suplente');
    if (eleitos.length) {
      elemento('h3', 'Representantes eleitos dos empregados');
      lista(eleitos.map(({ nome, situacao }) => nome + ' · ' + situacao));
    }
    const dataApuracao = dataAta || votacao;
    const ocorrencias = (processo.substituicoes ?? []).filter(evento =>
      !evento.pendente && !evento.empossado && evento.data >= votacao && evento.data <= dataApuracao);
    if (ocorrencias.length) {
      elemento('h3', 'Ocorrências entre a votação e a apuração');
      for (const evento of ocorrencias) {
        const substitutos = [
          evento.nomeTitular && evento.nomeTitular + ' como titular',
          evento.nomeSuplente && evento.nomeSuplente + ' como suplente'
        ].filter(Boolean);
        const indicacao = substitutos.length ? ' Para a posse, foram indicados ' + substitutos.join(' e ') + '.' : '';
        elemento('p', `Em ${data(evento.data)}, ocorreu o encerramento do vínculo de ${evento.nomeSaida}. Motivo registrado — ${evento.motivo}.${indicacao}`);
      }
    }
    const assinaturas = elemento('div', '');
    assinaturas.className = 'ata-apuracao-assinaturas';
    elemento('p', assinatura.trimStart() + '\n' + [presidenteMesa, 'Presidente da mesa'].filter(Boolean).join('\n'), assinaturas);
    elemento('p', assinatura.trimStart() + '\n' + [secretarioMesa, 'Secretário(a) da mesa'].filter(Boolean).join('\n'), assinaturas);
  }
  if (modelo === 'posse') {
    const { cidadePosse, horaPosse, localPosse, titularesEmpresa, suplentesEmpresa,
      presidenteCipa, viceCipa, secretarioPosse, presentesPosse, observacoesPosse } = composicao;
    const nomes = valor => (valor || '').split(/\r?\n/).map(linha => linha.trim()).filter(Boolean);
    const empresaTitulares = nomes(titularesEmpresa);
    const empresaSuplentes = nomes(suplentesEmpresa);
    const eleitos = composicaoDosEmpregados({ ...processo, candidatos }, true);
    const empregadosTitulares = eleitos.filter(item => item.situacao === 'Titular').map(item => item.nome);
    const empregadosSuplentes = eleitos.filter(item => item.situacao === 'Suplente').map(item => item.nome);
    const legadoEmpresa = empresaTitulares.length || empresaSuplentes.length ? [] : nomes(composicao.empregador);
    const legadoEmpregados = eleitos.length ? [] : nomes(composicao.empregados);

    const dataPorExtenso = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' })
      .format(new Date(posse));
    const datalinha = elemento('p', [cidadePosse, dataPorExtenso].filter(Boolean).join(', ') + '.');
    datalinha.className = 'ata-posse-data';
    const detalhes = [horaPosse && 'às ' + horaPosse, empresa.endereco && 'no endereço ' + empresa.endereco,
      localPosse && 'no local ' + localPosse].filter(Boolean);
    elemento('p', `Em ${dataPorExtenso}${detalhes.length ? ', ' + detalhes.join(', ') : ''}, realizou-se a reunião de instalação e posse da Comissão Interna de Prevenção de Acidentes e de Assédio (CIPA) de ${empresa.nome}, gestão ${ano}, conforme a NR-05.`);
    if (nomes(presentesPosse).length) elemento('p', 'Estiveram presentes ' + nomes(presentesPosse).join(', ') + '.');
    elemento('p', 'Foram empossados os representantes abaixo.');

    function tabelaPosse(colunas, linhas) {
      const tabela = elemento('table', '');
      tabela.className = 'presenca-votacao ata-posse-tabela' + (colunas.length === 3 ? ' ata-posse-assinaturas' : '');
      const cabecalho = elemento('tr', '', elemento('thead', '', tabela));
      for (const coluna of colunas) elemento('th', coluna, cabecalho).scope = 'col';
      const corpo = elemento('tbody', '', tabela);
      for (const dadosLinha of linhas) {
        const linha = elemento('tr', '', corpo);
        for (const valor of dadosLinha) elemento('td', valor, linha);
      }
    }

    function representantes(tituloGrupo, titulares, suplentes, legado) {
      elemento('h3', tituloGrupo);
      const linhas = Array.from({ length: Math.max(1, titulares.length, suplentes.length) },
        (_, indice) => [titulares[indice] ?? '—', suplentes[indice] ?? '—']);
      tabelaPosse(['Titulares', 'Suplentes'], linhas);
      if (legado.length) elemento('p', 'Composição registrada: ' + legado.join(', ') + '.');
    }

    representantes('Representantes indicados pela empresa', empresaTitulares, empresaSuplentes, legadoEmpresa);
    representantes('Representantes eleitos pelos empregados', empregadosTitulares, empregadosSuplentes, legadoEmpregados);
    for (const evento of processo.substituicoes ?? []) {
      if (!evento.pendente && !evento.empossado) elemento('p', descreverSubstituicao(evento) + '.');
    }
    const designacoes = [
      presidenteCipa && 'A empresa designou ' + presidenteCipa + ' para a presidência da CIPA.',
      viceCipa && 'Os representantes eleitos dos empregados escolheram ' + viceCipa + ' para a vice-presidência.',
      secretarioPosse && 'A reunião de posse foi secretariada por ' + secretarioPosse + '.'
    ].filter(Boolean);
    if (designacoes.length) elemento('p', designacoes.join(' '));
    if (observacoesPosse) elemento('p', observacoesPosse);
    elemento('p', 'Para constar, foi lavrada a presente ata, com campos para assinatura dos membros empossados.');
    elemento('h3', 'Assinaturas dos membros da CIPA');
    const normalizarNome = nome => nome.normalize('NFD').replace(/\p{M}/gu, '')
      .toLocaleLowerCase('pt-BR').trim().replace(/\s+/g, ' ');
    const nomesEleitos = [...empregadosTitulares, ...empregadosSuplentes];
    const nomeParaAssinatura = registro => {
      const partes = registro.match(/^(.+?)\s+[-–—]\s+(?:titular|suplente)(?: dos empregados| da empresa| do empregador)?$/i);
      if (!partes) return registro;

      const nome = partes[1].trim();
      const chave = normalizarNome(nome);
      const correspondencias = nomesEleitos.filter(eleito => {
        const completo = normalizarNome(eleito);
        return completo === chave || (chave.includes(' ') && completo.startsWith(chave + ' '));
      });
      return correspondencias.length === 1 ? correspondencias[0] : nome;
    };
    const membros = new Map();
    for (const registro of [...empresaTitulares, ...empresaSuplentes, ...nomesEleitos, ...legadoEmpresa, ...legadoEmpregados]) {
      const nome = nomeParaAssinatura(registro);
      membros.set(normalizarNome(nome), nome);
    }
    const funcoes = new Map();
    for (const [nome, funcao] of [[presidenteCipa, 'Presidente da CIPA'], [viceCipa, 'Vice-presidente da CIPA'],
      [secretarioPosse, 'Secretário(a) da reunião']]) {
      if (!nome) continue;
      const chave = normalizarNome(nomeParaAssinatura(nome));
      const anterior = funcoes.get(chave);
      funcoes.set(chave, anterior ? anterior + ' · ' + funcao : funcao);
    }
    tabelaPosse(['Nome', 'Função na posse', 'Assinatura'], [...membros].map(([chave, nome]) => [nome, funcoes.get(chave) || 'Membro da CIPA', '']));
    const mesaPosse = new Map();
    for (const nome of [presidenteCipa, secretarioPosse].filter(Boolean)) {
      const chave = normalizarNome(nomeParaAssinatura(nome));
      if (!membros.has(chave)) mesaPosse.set(chave, nome);
    }
    if (mesaPosse.size) {
      elemento('h3', 'Assinaturas da reunião de posse');
      tabelaPosse(['Nome', 'Função na posse', 'Assinatura'], [...mesaPosse].map(([chave, nome]) => [nome, funcoes.get(chave), '']));
    }
  }
  rodapeDocumento(papel);
}
