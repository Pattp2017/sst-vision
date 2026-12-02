const $ = id => document.getElementById(id);
const form = $('inscricao');
const estado = $('estado');
const parametros = new URLSearchParams(location.hash.slice(1));
const codigoTeste = parametros.get('teste');
const teste = codigoTeste !== null;
const token = teste ? codigoTeste : parametros.get('token');
const formatoData = { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' };
let solicitacao;
let dadosAnteriores;

async function chamar(operacao, dados) {
  const { url, anonKey } = window.SUPABASE_CONFIG;
  const resposta = await fetch(url + '/rest/v1/rpc/' + operacao, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(dados),
    signal: AbortSignal.timeout(15000)
  });
  const resultado = await resposta.json();
  if (!resposta.ok) {
    throw new Error(resposta.status === 404 ? 'Formulário indisponível.' : resultado.message || 'Falha ao processar a inscrição.');
  }
  return resultado[0];
}

async function iniciar() {
  try {
    if (!token || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(token)) {
      throw new Error('Link de inscrição inválido.');
    }
    if (teste) {
      $('eleicao').textContent = 'Modo de teste';
      $('eleicao').hidden = false;
      estado.textContent = 'Use dados fictícios. O envio será guardado apenas no banco de testes.';
      form.hidden = false;
      return;
    }
    const eleicao = await chamar('cipa_formulario_inscricao', { p_token: token });
    if (!eleicao) throw new Error('Link de inscrição inválido.');
    $('eleicao').textContent = [eleicao.empresa, eleicao.unidade, 'Gestão ' + eleicao.ano_gestao].filter(Boolean).join(' · ');
    $('eleicao').hidden = false;
    const data = iso => iso.split('-').reverse().join('/');
    estado.textContent = `${eleicao.aberta ? 'Inscrições' : 'Inscrições fechadas. Período previsto'} de ${data(eleicao.inicio)} a ${data(eleicao.fim)}.`;
    form.hidden = !eleicao.aberta;
  } catch (erro) {
    estado.textContent = erro.message;
  }
}

form.onsubmit = async evento => {
  evento.preventDefault();
  const botao = form.querySelector('button');
  botao.disabled = true;
  const campos = Object.fromEntries([...new FormData(form)].map(([chave, valor]) => ['p_' + chave, valor.trim()]));
  const conteudo = JSON.stringify(campos);
  if (conteudo !== dadosAnteriores) solicitacao = crypto.randomUUID();
  dadosAnteriores = conteudo;
  try {
    const operacao = teste ? 'cipa_enviar_inscricao_teste' : 'cipa_enviar_inscricao';
    const recibo = await chamar(operacao, { p_token: token, p_solicitacao: solicitacao, ...campos });
    $('comprovante').textContent = [
      ...(teste ? ['COMPROVANTE DE TESTE'] : []),
      'Nome: ' + campos.p_nome,
      'Data: ' + new Date(recibo.inscrito_em).toLocaleString('pt-BR', formatoData),
      'Protocolo: ' + recibo.protocolo
    ].join('\n');
    $('recibo').hidden = false;
    form.hidden = true;
    estado.textContent = teste ? 'Inscrição de teste gravada.' : 'Inscrição recebida.';
  } catch (erro) {
    estado.textContent = erro.message;
  } finally {
    botao.disabled = false;
  }
};
$('imprimir-inscricao').onclick = () => window.print();
iniciar();
