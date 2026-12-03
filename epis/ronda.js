const rondaEpi = (() => {
  const el = id => document.getElementById('ronda' + id);
  const estados = {
    emUso: 'Em uso',
    semUso: 'Sem uso',
    inadequado: 'Uso inadequado',
    naoObservado: 'Não observado'
  };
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
      seletor.append(new Option('Selecione o status', ''), ...Object.entries(estados)
        .map(([valor, texto]) => new Option(texto, valor)));
      linha.append(nome, seletor);
      el('Itens').append(linha);
      seletores.push({ item, seletor });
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
        for (const item of registro.itens) {
          const linha = document.createElement('li');
          linha.textContent = item.nome + ' — ' + estados[item.estado];
          lista.append(linha);
        }
        detalhe.append(titulo, lista);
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
    const itens = seletores.map(({ item, seletor }) => ({ nome: item.nome, estado: seletor.value }));
    if (itens.some(item => !Object.hasOwn(estados, item.estado))) return;
    const registro = { setor, atividade, cargo: el('Cargo').selectedOptions[0].text,
      data: new Date().toISOString(), itens };
    if (!gravar(dados => dados.historico.unshift(registro))) return;
    for (const { seletor } of seletores) seletor.value = '';
    atualizarHistorico();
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
