import { qrcode } from '../vendor/qrcode/qrcode.mjs';

export function criarGestaoInscricoes({ importar, importada }) {
  const $ = id => document.getElementById(id);
  const login = $('login-cipa');
  const gestao = $('gestao-inscricoes');
  const status = $('status-inscricoes');
  const lista = $('inscricoes-recebidas');
  let cliente;
  let processo;
  let versao = 0;
  let ocupado = false;

  function receber({ data, error }) {
    if (error) {
      if (error.code === '42501') throw new Error('Esta conta não tem acesso a esta eleição.');
      throw error;
    }
    return data;
  }

  function exibirLink(eleicao) {
    const ativo = Boolean(eleicao?.inscricoes_habilitadas);
    $('campo-link-cipa').hidden = !ativo;
    $('copiar-link-cipa').hidden = !ativo;
    $('desativar-inscricoes').hidden = !ativo;
    const link = new URL('./inscricao.html', location.href);
    link.hash = new URLSearchParams({ token: eleicao?.token_inscricao ?? '' }).toString();
    const campo = $('link-cipa');
    campo.value = ativo ? link.href : '';
    campo.dataset.inicio = eleicao?.inicio_inscricoes ?? '';
    campo.dataset.fim = eleicao?.fim_inscricoes ?? '';
    $('qr-inscricao-cipa').hidden = !ativo;
    if (ativo) {
      const codigo = qrcode(0, 'M');
      codigo.addData(campo.value);
      codigo.make();
      const imagem = codigo.createDataURL(5, 20);
      $('imagem-qr-cipa').src = imagem;
      $('baixar-qr-cipa').href = imagem;
    } else {
      $('imagem-qr-cipa').removeAttribute('src');
      $('baixar-qr-cipa').removeAttribute('href');
    }
  }

  async function buscarEleicao(id) {
    return receber(await cliente.from('cipa_eleicoes').select(
      'id,token_inscricao,inscricoes_habilitadas,inicio_inscricoes,fim_inscricoes'
    ).eq('id', id).maybeSingle());
  }

  async function carregarInscricoes(eleicao, atual) {
    const inscricoes = eleicao ? receber(await cliente.from('cipa_inscricoes')
      .select('protocolo,nome,cargo,setor,apelido,inscrito_em')
      .eq('eleicao_id', eleicao.id).order('inscrito_em')) : [];
    if (atual !== versao) return;
    exibirLink(eleicao);

    lista.replaceChildren();
    for (const inscricao of inscricoes) {
      const item = document.createElement('li');
      const data = new Date(inscricao.inscrito_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      item.textContent = [inscricao.nome, inscricao.cargo, inscricao.setor, inscricao.apelido, data, inscricao.protocolo]
        .filter(Boolean).join(' · ');
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.textContent = importada(inscricao.protocolo) ? 'Na lista de candidatos' : 'Incluir candidato';
      botao.disabled = importada(inscricao.protocolo);
      botao.onclick = () => {
        try {
          if (!importar(inscricao)) return;
          botao.disabled = true;
          botao.textContent = 'Na lista de candidatos';
          status.textContent = 'Candidato incluído.';
        } catch (erro) {
          status.textContent = erro.message;
        }
      };
      item.append(' ', botao);
      lista.append(item);
    }
    status.textContent = eleicao ? `${inscricoes.length} inscrição(ões) recebida(s).` : 'O link desta eleição ainda não foi publicado.';
    if (eleicao?.inscricoes_habilitadas &&
        (eleicao.inicio_inscricoes !== processo.inicio || eleicao.fim_inscricoes !== processo.fim)) {
      status.textContent += ' As datas salvas mudaram. Publique novamente para atualizar o período do link.';
    }
  }

  async function abrir(selecionado) {
    processo = selecionado;
    const atual = ++versao;
    $('inscricoes-online').hidden = !processo;
    login.hidden = true;
    gestao.hidden = true;
    exibirLink(null);
    lista.replaceChildren();
    status.textContent = '';
    $('ativar-inscricoes').disabled = true;
    if (!processo) return;
    if (!window.supabase) {
      status.textContent = 'Não foi possível carregar o acesso ao Supabase. Recarregue a página.';
      return;
    }
    try {
      const { url, anonKey } = window.SUPABASE_CONFIG;
      cliente ??= window.supabase.createClient(url, anonKey);
      const { session } = receber(await cliente.auth.getSession());
      if (atual !== versao) return;
      const publicar = $('ativar-inscricoes');
      publicar.disabled = false;
      gestao.hidden = !session;
      if (session) await carregarInscricoes(await buscarEleicao(selecionado.id), atual);
    } catch (erro) {
      if (atual === versao) status.textContent = erro.message;
    }
  }

  function acao(botao, tarefa) {
    return async evento => {
      evento.preventDefault();
      if (ocupado || !processo) return;
      ocupado = true;
      botao.disabled = true;
      const atual = versao;
      try {
        await tarefa(processo, atual);
      } catch (erro) {
        if (atual === versao) status.textContent = erro.message;
      } finally {
        ocupado = false;
        botao.disabled = false;
      }
    };
  }

  login.onsubmit = acao(login.querySelector('button'), async (_, atual) => {
    const { email, senha } = Object.fromEntries(new FormData(login));
    try {
      receber(await cliente.auth.signInWithPassword({ email: email.trim(), password: senha }));
      if (atual === versao) {
        login.hidden = true;
        gestao.hidden = false;
        await publicarEleicao(processo, atual);
      }
    } finally {
      login.elements.senha.value = '';
    }
  });

  async function publicarEleicao(eleicao, atual) {
    if (!eleicao.inicio || !eleicao.fim) throw new Error('Salve o início e o fim das inscrições antes de publicar.');
    const existente = await buscarEleicao(eleicao.id);
    if (atual !== versao) return;
    const dados = {
      unidade: eleicao.unidade || null,
      ano_gestao: Number(eleicao.ano),
      inicio_inscricoes: eleicao.inicio,
      fim_inscricoes: eleicao.fim,
      inscricoes_habilitadas: true
    };
    if (existente) receber(await cliente.from('cipa_eleicoes').update(dados).eq('id', eleicao.id));
    else receber(await cliente.from('cipa_eleicoes').insert({ ...dados, id: eleicao.id, empresa_id: eleicao.empresa.id }));
    await carregarInscricoes(await buscarEleicao(eleicao.id), atual);
  }

  const publicar = $('ativar-inscricoes');
  publicar.onclick = acao(publicar, async (eleicao, atual) => {
    if (!eleicao.inicio || !eleicao.fim) throw new Error('Salve o início e o fim das inscrições antes de gerar o link.');
    const { session } = receber(await cliente.auth.getSession());
    if (atual !== versao) return;
    if (!session) {
      login.hidden = false;
      login.elements.email.focus();
      status.textContent = 'Entre com a sua conta para gerar o link.';
      return;
    }
    login.hidden = true;
    gestao.hidden = false;
    await publicarEleicao(eleicao, atual);
  });

  const desativar = $('desativar-inscricoes');
  desativar.onclick = acao(desativar, async (eleicao, atual) => {
    receber(await cliente.from('cipa_eleicoes').update({ inscricoes_habilitadas: false }).eq('id', eleicao.id));
    await carregarInscricoes(await buscarEleicao(eleicao.id), atual);
  });

  const atualizar = $('atualizar-inscricoes');
  atualizar.onclick = acao(atualizar, (eleicao, atual) => buscarEleicao(eleicao.id)
    .then(registro => carregarInscricoes(registro, atual)));

  const copiar = $('copiar-link-cipa');
  copiar.onclick = acao(copiar, async (_, atual) => {
    const campo = $('link-cipa');
    try {
      await navigator.clipboard.writeText(campo.value);
      if (atual === versao) status.textContent = 'Link copiado.';
    } catch {
      campo.focus();
      campo.select();
    }
  });

  return { abrir };
}
