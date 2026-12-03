const rondaEpi = (() => {
  const el = id => document.getElementById('ronda' + id);
  const estados = {
    emUso: 'Em uso',
    comDesvio: 'Com desvio',
    semUso: 'Sem uso',
    inadequado: 'Uso inadequado',
    naoObservado: 'Não observado'
  };
  const tiposDesvio = ['semUso', 'inadequado'];
  const dataHora = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo'
  });
  let chave = '';
  let empresa = '';
  let epis = [];
  let seletores = [];
  let consulta = 0;

  function mensagem(texto = '', erro = false) {
    el('Mensagem').textContent = texto;
    el('Mensagem').dataset.error = erro;
  }

  function ler() {
    return JSON.parse(localStorage.getItem(chave) || '{"perfis":{},"historico":[]}');
  }

  function gravar(alterar) {
    try {
      const dados = ler();
      alterar(dados);
      localStorage.setItem(chave, JSON.stringify(dados));
      return true;
    } catch {
      mensagem('Não foi possível salvar neste navegador.', true);
      return false;
    }
  }

  function chavePerfil() {
    return JSON.stringify([normKey(el('Setor').value), el('Cargo').value, normKey(el('Atividade').value)]);
  }

  function atualizarSugestoes(perfis) {
    const setor = normKey(el('Setor').value);
    const cargo = el('Cargo').value;
    const opcoes = (id, valores) => el(id).replaceChildren(...uniq(valores).map(valor => new Option(valor)));
    opcoes('Setores', perfis.map(perfil => perfil.setor));
    opcoes('Atividades', perfis
      .filter(perfil => normKey(perfil.setor) === setor && perfil.cargoId === cargo)
      .map(perfil => perfil.atividade));
  }

  function criarSeletorDeDesvios(nomeEpi) {
    const painel = document.createElement('fieldset');
    painel.className = 'ronda-desvios';
    painel.hidden = true;
    const legenda = document.createElement('legend');
    legenda.textContent = 'Colaboradores com desvio';
    const busca = document.createElement('input');
    busca.type = 'search';
    busca.placeholder = 'Buscar por nome';
    busca.setAttribute('aria-label', 'Buscar colaborador para ' + nomeEpi);
    const resultados = document.createElement('div');
    resultados.className = 'ronda-resultados';
    const escolhidos = document.createElement('div');
    const selecao = new Map();
    const pessoas = collaborators.filter(pessoa => String(pessoa.cargoId) === el('Cargo').value && pessoa.nome);
    painel.append(legenda, busca, resultados, escolhidos);

    function exibirResultados() {
      resultados.replaceChildren();
      const termo = normKey(busca.value);
      if (!termo) {
        if (!pessoas.length) resultados.textContent = 'Nenhum colaborador ativo cadastrado neste cargo.';
        return;
      }
      const encontrados = pessoas.filter(pessoa => normKey(pessoa.nome).includes(termo) && !selecao.has(pessoa.id));
      if (!encontrados.length) resultados.textContent = 'Nenhum colaborador disponível com esse nome.';
      for (const pessoa of encontrados.slice(0, 20)) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'btn btn-light';
        botao.textContent = pessoa.nome;
        botao.addEventListener('click', () => {
          const linha = document.createElement('div');
          linha.className = 'ronda-pessoa';
          const campo = document.createElement('label');
          const nome = document.createElement('span');
          nome.textContent = pessoa.nome;
          const status = document.createElement('select');
          status.required = true;
          status.append(new Option('Selecione o desvio', ''), ...tiposDesvio
            .map(estado => new Option(estados[estado], estado)));
          campo.append(nome, status);
          const remover = document.createElement('button');
          remover.type = 'button';
          remover.className = 'btn btn-light';
          remover.textContent = 'Remover';
          remover.setAttribute('aria-label', 'Remover ' + pessoa.nome);
          remover.addEventListener('click', () => {
            selecao.delete(pessoa.id);
            linha.remove();
            exibirResultados();
            busca.focus();
          });
          linha.append(campo, remover);
          escolhidos.append(linha);
          selecao.set(pessoa.id, { pessoa, status });
          busca.value = '';
          exibirResultados();
          status.focus();
        });
        resultados.append(botao);
      }
    }

    busca.addEventListener('input', exibirResultados);
    busca.addEventListener('keydown', event => {
      if (event.key === 'Enter') event.preventDefault();
    });
    exibirResultados();
    return { painel, selecao };
  }

  function atualizarItens() {
    seletores = [];
    el('Itens').replaceChildren();
    el('Opcoes').replaceChildren();
    el('Config').hidden = true;
    el('Salvar').disabled = true;
    el('TodosEmUso').disabled = true;
    if (!chave) return;

    let perfis;
    try {
      perfis = ler().perfis;
    } catch {
      mensagem('Não foi possível ler as listas salvas neste navegador.', true);
      return;
    }

    atualizarSugestoes(Object.values(perfis));
    if (!epis.length) return;

    const completo = Boolean(el('Setor').value.trim() && el('Atividade').value.trim());
    const perfil = perfis[chavePerfil()];
    const selecionados = new Set(perfil?.itens || epis.map(item => item.id));
    el('Config').hidden = !completo;

    for (const item of epis) {
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = item.id;
      checkbox.checked = selecionados.has(item.id);
      label.append(checkbox, item.nome);
      el('Opcoes').append(label);

      if (!selecionados.has(item.id)) continue;
      const linha = document.createElement('label');
      const nome = document.createElement('span');
      nome.textContent = item.nome;
      const seletor = document.createElement('select');
      seletor.required = true;
      seletor.append(new Option('Selecione o status', ''), ...['emUso', 'comDesvio', 'naoObservado']
        .map(valor => new Option(estados[valor], valor)));
      linha.append(nome, seletor);
      const { painel, selecao } = criarSeletorDeDesvios(item.nome);
      seletor.addEventListener('change', () => {
        painel.hidden = seletor.value !== 'comDesvio';
        painel.disabled = painel.hidden;
      });
      painel.disabled = true;
      el('Itens').append(linha, painel);
      seletores.push({ item, seletor, selecao });
    }

    el('Orientacao').textContent = !perfil
      ? 'Lista da matriz do cargo. Se necessário, configure os EPIs da atividade antes de salvar.'
      : seletores.length
        ? 'Lista configurada para esta atividade. Confira cada item.'
        : 'Os EPIs da lista foram removidos da matriz. Atualize a lista da atividade.';
    el('Salvar').disabled = !completo || !seletores.length;
    el('TodosEmUso').disabled = !seletores.length;
  }

  async function carregarEpis() {
    const versao = ++consulta;
    const cargo = el('Cargo').value;
    epis = [];
    mensagem();
    el('Config').open = false;
    atualizarItens();
    el('Orientacao').textContent = cargo ? 'Carregando EPIs do cargo…' : 'Selecione o cargo.';
    if (!chave || !cargo) return;

    try {
      const itens = [];
      const tamanho = 200;
      for (let inicio = 0; ; inicio += tamanho) {
        const { data, error } = await supabaseClient.from('epi_cargo_itens')
          .select('id,item_id,epi_cargos!inner(empresa_id,ativo),epi_itens!inner(nome,categoria,ativo)')
          .eq('cargo_id', cargo).eq('epi_cargos.empresa_id', empresa).eq('epi_cargos.ativo', true)
          .eq('epi_itens.ativo', true).ilike('epi_itens.categoria', 'EPI')
          .order('id').range(inicio, inicio + tamanho - 1);
        if (versao !== consulta) return;
        if (error) throw error;
        itens.push(...data.map(row => ({ id: String(row.item_id), nome: row.epi_itens.nome })));
        if (data.length < tamanho) break;
      }
      epis = itens.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      el('Orientacao').textContent = 'Este cargo não tem EPIs ativos vinculados na matriz.';
      atualizarItens();
    } catch {
      if (versao !== consulta) return;
      el('Orientacao').textContent = 'Não foi possível carregar a matriz. Selecione o cargo novamente.';
    }
  }

  function linhasRelatorio(registro) {
    return registro.itens.flatMap(item => item.desvios?.length
      ? item.desvios.map(desvio => [item.nome, estados[desvio.estado], desvio.nome])
      : [[item.nome, estados[item.estado], '—']]);
  }

  function resumoRelatorio(registro) {
    if (!registro.quantidade) return 'Quantidade de colaboradores observados indisponível.';
    const desvios = registro.itens.reduce((total, item) => total + (item.desvios?.length || 0), 0);
    return 'Colaboradores observados: ' + registro.quantidade + ' · Desvios registrados: ' + desvios;
  }

  function imprimirRelatorio(registro) {
    const janela = window.open('', '_blank', 'popup');
    if (!janela) {
      mensagem('Permita pop-ups para abrir o relatório.', true);
      return;
    }
    janela.opener = null;
    const doc = janela.document;
    doc.documentElement.lang = 'pt-BR';
    doc.title = 'Relatório de Conferência de EPI';
    const criar = (tag, texto) => {
      const no = doc.createElement(tag);
      no.textContent = texto;
      return no;
    };
    const estilo = criar('style', `
      body{font:14px Arial,sans-serif;color:#172033;margin:32px}
      h1{font-size:24px}
      table{width:100%;border-collapse:collapse;margin:20px 0}
      th,td{border:1px solid #a9b5c4;padding:9px;text-align:left}
      th{background:#edf3fa}
      tr{break-inside:avoid}
      @page{size:A4;margin:14mm}
      @media print{body{margin:0}button{display:none}}
    `);
    doc.head.append(estilo);
    const botao = criar('button', 'Imprimir / Salvar PDF');
    botao.addEventListener('click', () => janela.print());
    doc.body.append(
      criar('h1', doc.title),
      criar('p', registro.empresa || supabaseEmpresaNome),
      criar('p', dataHora.format(new Date(registro.data))),
      criar('p', [registro.setor, registro.cargo, registro.atividade].join(' · ')),
      criar('p', resumoRelatorio(registro))
    );
    const tabela = doc.createElement('table');
    const cabecalho = tabela.createTHead().insertRow();
    for (const titulo of ['EPI', 'Constatação', 'Colaborador']) {
      const th = criar('th', titulo);
      th.scope = 'col';
      cabecalho.append(th);
    }
    const corpo = tabela.createTBody();
    for (const valores of linhasRelatorio(registro)) {
      const linha = corpo.insertRow();
      for (const valor of valores) linha.append(criar('td', valor));
    }
    doc.body.append(tabela, botao);
  }

  function atualizarHistorico() {
    el('Historico').replaceChildren();
    if (!chave) return;
    try {
      const { historico } = ler();
      if (!historico.length) el('Historico').textContent = 'Nenhuma conferência salva neste navegador.';
      for (const registro of historico) {
        const detalhe = document.createElement('details');
        const titulo = document.createElement('summary');
        titulo.textContent = [
          dataHora.format(new Date(registro.data)), registro.setor, registro.cargo, registro.atividade
        ].join(' · ');
        const lista = document.createElement('ul');
        for (const [epi, estado, nome] of linhasRelatorio(registro)) {
          const linha = document.createElement('li');
          linha.textContent = nome === '—' ? epi + ' — ' + estado : epi + ' — ' + estado + ' — ' + nome;
          lista.append(linha);
        }
        const resumo = document.createElement('p');
        resumo.textContent = resumoRelatorio(registro);
        const relatorio = document.createElement('button');
        relatorio.type = 'button';
        relatorio.className = 'btn btn-light';
        relatorio.textContent = 'Abrir relatório';
        relatorio.addEventListener('click', () => imprimirRelatorio(registro));
        detalhe.append(titulo, resumo, lista, relatorio);
        el('Historico').append(detalhe);
      }
    } catch {
      el('Historico').textContent = 'Não foi possível ler as conferências salvas.';
    }
  }

  for (const campo of ['Setor', 'Atividade']) {
    el(campo).addEventListener('input', () => {
      mensagem();
      atualizarItens();
    });
  }
  el('Cargo').addEventListener('change', carregarEpis);
  el('TodosEmUso').addEventListener('click', () => {
    for (const { seletor } of seletores) {
      if (!seletor.value) seletor.value = 'emUso';
    }
  });
  el('SalvarPerfil').addEventListener('click', () => {
    const setor = el('Setor').value.trim();
    const atividade = el('Atividade').value.trim();
    const cargoId = el('Cargo').value;
    if (!chave || !setor || !atividade || !cargoId) return;
    const itens = [...el('Opcoes').querySelectorAll('input:checked')].map(input => input.value);
    if (!itens.length) {
      mensagem('Marque pelo menos um EPI para salvar a lista.', true);
      return;
    }
    if (!gravar(dados => { dados.perfis[chavePerfil()] = { setor, atividade, cargoId, itens }; })) return;
    atualizarItens();
    el('Config').open = false;
    mensagem('Lista da atividade salva.');
  });
  el('Form').addEventListener('submit', event => {
    event.preventDefault();
    const setor = el('Setor').value.trim();
    const atividade = el('Atividade').value.trim();
    if (!chave || !setor || !atividade || !seletores.length) return;
    const quantidade = el('Quantidade').valueAsNumber;
    if (!Number.isSafeInteger(quantidade) || quantidade < 1) return;
    const pessoasComDesvio = new Set();
    const itens = [];
    for (const { item, seletor, selecao } of seletores) {
      if (!Object.hasOwn(estados, seletor.value)) return;
      const desvios = [];
      if (seletor.value === 'comDesvio') {
        if (!selecao.size) {
          mensagem('Selecione quem apresentou desvio em ' + item.nome + '.', true);
          seletor.focus();
          return;
        }
        for (const { pessoa, status } of selecao.values()) {
          if (!tiposDesvio.includes(status.value)) return;
          pessoasComDesvio.add(pessoa.id);
          desvios.push({ nome: pessoa.nome, estado: status.value });
        }
      }
      itens.push({ nome: item.nome, estado: seletor.value, desvios });
    }
    if (pessoasComDesvio.size > quantidade) {
      mensagem('O total observado é menor que o número de colaboradores identificados nos desvios.', true);
      el('Quantidade').focus();
      return;
    }
    const registro = { setor, atividade, quantidade, empresa: supabaseEmpresaNome,
      cargo: el('Cargo').selectedOptions[0].text, data: new Date().toISOString(), itens };
    if (!gravar(dados => dados.historico.unshift(registro))) return;
    el('Quantidade').value = '';
    atualizarItens();
    atualizarHistorico();
    el('Historico').closest('details').open = true;
    el('Historico').firstElementChild.open = true;
    mensagem('Conferência salva neste navegador.');
  });

  return {
    definirContexto(usuarioId, empresaId) {
      ++consulta;
      empresa = empresaId || '';
      chave = usuarioId && empresa ? 'sst-vision:ronda-epi:' + usuarioId + ':' + empresa : '';
      epis = [];
      el('Form').reset();
      el('Cargo').replaceChildren();
      el('Setores').replaceChildren();
      el('Atividades').replaceChildren();
      atualizarItens();
      atualizarHistorico();
      mensagem();
    },
    abrir() {
      if (!chave) {
        el('Orientacao').textContent = 'Os cargos não foram carregados. Entre na empresa novamente.';
        return;
      }
      const anterior = el('Cargo').value;
      const opcoes = cargos.map(nome => new Option(nome, supabaseCargosPorNome.get(normKey(nome)) || ''));
      el('Cargo').replaceChildren(new Option('Selecione o cargo', ''), ...opcoes);
      if (anterior && opcoes.some(opcao => opcao.value === anterior)) el('Cargo').value = anterior;
      if (el('Cargo').value !== anterior || !anterior) carregarEpis();
      atualizarHistorico();
    }
  };
})();
