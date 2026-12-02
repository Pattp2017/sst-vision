import { quorum, vagas } from './regras.js';

const simbolo = new URL('../cipa/seguranca-do-trabalho.webp', import.meta.url).href;
const data = valor => valor ? valor.split('-').reverse().join('/') : 'A definir';
const nome = candidato => candidato.nome + (candidato.apelido ? ' (' + candidato.apelido + ')' : '');
const assinatura = '________________________________________';

export function visualizar(papel, titulo, processo, resultado, prazos, reuniao) {
  const { dados: d, candidatos, apuracao, composicao, reunioes } = processo;
  const { total: eleitores } = quorum(d);
  const lugares = vagas(Number(d.empregados));
  const identificacao = [d.empresa, d.unidade === d.empresa ? '' : d.unidade, 'Gestão ' + d.ano + '/' + (Number(d.ano) + 2)].filter(Boolean).join(' · ');
  const votacao = [data(d.votacao), d.horario, d.local].filter(Boolean).join(' · ');
  const periodo = data(d.inicio) + ' a ' + data(d.fim);
  function exigir(ok, msg) { if (!ok) throw new Error(msg); }
  if (['Edital', 'Comunicado ao sindicato'].includes(titulo)) {
    exigir(d.edital && d.inicio && d.fim && d.inscricao && d.votacao && d.horario && d.local && lugares,
      'Complete o dimensionamento e os dados do edital, das inscrições e da votação.');
  }
  if (titulo === 'Comunicado ao sindicato') exigir(d.sindicato, 'Informe o sindicato.');
  if (['Cartaz de candidatos', 'Cédulas'].includes(titulo)) exigir(candidatos.length, 'Cadastre os candidatos primeiro.');
  if (titulo === 'Lista de presença da votação') exigir(d.votacao && eleitores, 'Informe a data da votação e o total de empregados.');
  if (titulo === 'Ata de apuração') exigir(resultado.valido && d.votacao && apuracao.data && apuracao.acompanhantes?.trim(),
    'Confira o resultado e informe as datas da votação e da apuração e quem acompanhou a contagem.');
  const eleitos = resultado.ordem.filter(item => item.situacao === 'Eleito').map(item => item.nome);
  const indicados = (composicao?.indicados || '').split('\n').map(item => item.trim()).filter(Boolean);
  if (titulo === 'Ata de instalação e posse') {
    exigir(d.posse && resultado.valido && composicao && d.votacao, 'Informe a posse, a composição e uma apuração válida.');
    exigir(eleitos.length === lugares && indicados.length === lugares && new Set([...eleitos, ...indicados]).size === lugares * 2 &&
      !resultado.ordem.slice(0, lugares).some(item => item.situacao === 'Desempate pendente'),
      'Confira a composição e resolva os empates que afetam as vagas antes de gerar a ata.');
  }
  if (titulo === 'Calendário de reuniões ordinárias') exigir(reunioes.length, 'Gere o calendário primeiro.');

  papel.replaceChildren();
  papel.dataset.titulo = titulo;
  function no(tag, texto, pai = papel, classe = '') {
    const elemento = document.createElement(tag);
    elemento.className = classe;
    elemento.textContent = texto;
    pai.append(elemento);
    return elemento;
  }
  function imagem(pai, url, alt, classe) {
    if (!url) return;
    const img = no('img', '', pai, classe);
    img.src = url;
    img.alt = alt;
  }
  function cabecalho(pai, texto) {
    const cab = no('div', '', pai, 'cipa-documento-cabecalho');
    imagem(cab, d.logoEmpresa, d.empresa, 'cipa-logo-empresa');
    const centro = no('div', '', cab, 'cipa-documento-titulos');
    no('h2', texto, centro);
    no('strong', identificacao, centro);
    imagem(cab, simbolo, 'Segurança do Trabalho', 'cipa-simbolo-sst');
  }
  function rodape(pai) {
    if (d.logoApoio) imagem(no('div', '', pai, 'cipa-documento-rodape'), d.logoApoio, 'Apoio em SST', '');
  }
  function tabela(colunas, linhas) {
    const tabela = no('table', '', papel, 'presenca-votacao');
    const topo = no('tr', '', no('thead', '', tabela));
    colunas.forEach(coluna => no('th', coluna, topo));
    const corpo = no('tbody', '', tabela);
    for (const linha of linhas) {
      const tr = no('tr', '', corpo);
      linha.forEach(valor => no('td', valor, tr));
    }
  }
  const p = texto => no('p', texto);
  if (titulo === 'Cédulas') {
    const folha = no('div', '', papel, 'folha-cedulas');
    for (let i = 0; i < 10; i++) {
      const cedula = no('div', '', folha, 'cedula');
      cabecalho(cedula, 'Cédula de votação da CIPATR');
      no('p', 'Marque apenas um candidato.', cedula);
      const lista = no('ul', '', cedula);
      for (const candidato of candidatos) {
        const li = no('li', '', lista);
        no('span', '', li, 'quadrado-voto');
        no('span', nome(candidato), li, 'cedula-nome');
      }
      rodape(cedula);
    }
    return;
  }

  cabecalho(papel, reuniao ? reuniao.numero + 'ª reunião ordinária da CIPATR' : titulo + ' · CIPATR');
  if (d.endereco || d.registro) p([d.registro, d.endereco].filter(Boolean).join(' · '));
  switch (titulo) {
    case 'Edital':
      p('O empregador rural convoca os trabalhadores do estabelecimento para a eleição de seus representantes na Comissão Interna de Prevenção de Acidentes e de Assédio do Trabalho Rural (CIPATR), conforme a NR-31.');
      tabela(['Etapa', 'Informações'], [
        ['Divulgação do edital', data(d.edital)], ['Inscrições individuais', periodo + ' · ' + d.inscricao],
        ['Vagas dos trabalhadores', String(lugares)], ['Votação secreta', votacao]
      ]);
      p(assinatura + '\nResponsável pela convocação');
      break;
    case 'Comunicado ao sindicato':
      p(data(d.comunicado) + '\n\nAo sindicato ' + d.sindicato);
      p('Comunicamos o início do processo eleitoral da CIPATR e encaminhamos o edital divulgado em ' + data(d.edital) + '. As inscrições ocorrerão de ' + periodo + '. Votação prevista para ' + votacao + '.');
      p(assinatura + '\nRepresentante do empregador\n\nRecebido em ____/____/________\n' + assinatura + '\nProtocolo ou assinatura do sindicato');
      break;
    case 'Ficha de inscrição':
      p('Período de inscrição: ' + periodo);
      p('Nome: __________________________________________________________________\nSetor ou função: __________________________________________________________\nData: ____/____/________\n\n' + assinatura + '\nAssinatura do candidato');
      no('h3', 'Comprovante de inscrição');
      p('Recebemos a inscrição de __________________________________ em ____/____/________.\n\n' + assinatura + '\nResponsável pelo recebimento');
      break;
    case 'Cartaz de candidatos':
      p('Votação secreta · ' + votacao);
      tabela(['Nº', 'Candidato'], candidatos.map((c, i) => [i + 1, nome(c)]));
      break;
    case 'Lista de presença da votação':
      p('Votação prevista · ' + votacao);
      tabela(['Nº', 'Nome do empregado', 'Assinatura'], Array.from({ length: eleitores }, (_, i) => [i + 1, '', '']));
      break;
    case 'Ata de apuração':
      p('Em ' + data(apuracao.data) + (apuracao.horario ? ', às ' + apuracao.horario : '') +
        (apuracao.local ? ', em ' + apuracao.local : '') + ', foi realizada a apuração dos votos da eleição da CIPATR, com acompanhamento de ' +
        apuracao.acompanhantes + '. A votação apurada ocorreu em ' + data(apuracao.etapa === '2' ? apuracao.novaVotacao : d.votacao) + '.');
      tabela(['Empregados', 'Comparecimento', 'Votos em branco', 'Votos nulos'], [[eleitores, apuracao.presentes, apuracao.brancos || '0', apuracao.nulos || '0']]);
      tabela(['Candidato', 'Votos', 'Resultado'], [
        ...resultado.ordem.map(item => [item.nome, item.votos, item.situacao]),
        ...candidatos.filter(item => !apuracao.votos[item.id]).map(item => [item.nome, '0', 'Sem votos'])
      ]);
      p(assinatura + '\nComissão eleitoral');
      break;
    case 'Ata de instalação e posse':
      p('Em ' + data(d.posse) + ', no estabelecimento ' + (d.unidade || d.empresa) + ', foi instalada a CIPATR da gestão acima identificada e empossados os representantes relacionados a seguir.' +
        (composicao.presentes ? ' Também estiveram presentes: ' + composicao.presentes + '.' : ''));
      tabela(['Representantes do empregador', 'Representantes eleitos pelos trabalhadores'], indicados.map((item, i) => [item, eleitos[i]]));
      p('Coordenação do primeiro ano: ' + (composicao.primeira || 'A definir') +
        '\nCoordenação do segundo ano: ' + (composicao.segunda || 'A definir'));
      tabela(['Membros da CIPATR', 'Assinatura'], [...new Set([...indicados, ...eleitos])].map(item => [item, '']));
      break;
    case 'Calendário de reuniões ordinárias':
      tabela(['Nº', 'Data', 'Horário', 'Local', 'Pauta'], reunioes.map((item, i) => [i + 1, data(item.data), item.horario, item.local, item.pauta]));
      break;
    case 'Cronograma':
      tabela(['Etapa', 'Data prevista'], [
        ['Constituição da comissão eleitoral', data(d.comissao)], ['Divulgação do edital', data(d.edital)],
        ['Envio do edital ao sindicato', data(d.comunicado)], ['Inscrições', periodo], ['Votação', data(d.votacao)], ['Posse', data(d.posse)]
      ]);
      no('h3', 'Prazos da NR-31');
      prazos.forEach(p);
      break;
    case 'Ata da reunião ordinária':
      p('Em ' + data(reuniao.data) + ', às ' + reuniao.horario + ', em ' + reuniao.local + ', realizou-se a reunião ordinária da CIPATR.');
      for (const [rotulo, conteudo] of [['Presentes', assinatura], ['Pauta', reuniao.pauta], ['Deliberações', assinatura],
        ['Encaminhamentos, responsáveis e prazos', assinatura], ['Assinaturas dos presentes', assinatura]]) {
        no('h3', rotulo);
        p(conteudo);
      }
      break;
  }
  rodape(papel);
}
