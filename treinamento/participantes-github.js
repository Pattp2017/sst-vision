(() => {
  const cpfLimpo = valor => String(valor ?? '').replace(/\D/g, '');
  const cpfFormatado = cpf => cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  const nomeNormalizado = valor => String(valor ?? '').trim().replace(/\s+/g, ' ').toUpperCase();

  async function consultar(buscar, campo, valores) {
    const unicos = [...new Set(valores.filter(Boolean))];
    const pessoas = [];
    for (let inicio = 0; inicio < unicos.length; inicio += 80) {
      const filtro = encodeURIComponent(unicos.slice(inicio, inicio + 80).join(','));
      pessoas.push(...(await buscar('treinamento_pessoas?select=id,nome,cpf&' + campo + '=in.(' + filtro + ')') || []));
    }
    return pessoas;
  }

  async function localizarPorCpf(buscar, participantes) {
    const cpfs = participantes.map(p => cpfLimpo(p.cpf)).filter(cpf => cpf.length === 11);
    const pessoas = await consultar(buscar, 'cpf', cpfs.flatMap(cpf => [cpf, cpfFormatado(cpf)]));
    const porCpf = new Map();
    for (const pessoa of pessoas) {
      const cpf = cpfLimpo(pessoa.cpf);
      porCpf.set(cpf, porCpf.has(cpf) ? null : pessoa);
    }
    return porCpf;
  }

  async function carregar(buscar, filtro, ordenar = false) {
    const linhas = await buscar('treinamento_turma_participantes?' + filtro) || [];
    const vinculadas = await consultar(buscar, 'id', linhas.map(linha => linha.pessoa_id));
    const porId = new Map(vinculadas.map(pessoa => [String(pessoa.id), pessoa]));
    const porCpf = await localizarPorCpf(buscar, linhas.filter(linha => !linha.pessoa_id));
    const resultado = linhas.map(linha => {
      const pessoa = linha.pessoa_id
        ? porId.get(String(linha.pessoa_id))
        : porCpf.get(cpfLimpo(linha.cpf));
      return pessoa ? { ...linha, pessoa_id: pessoa.id, nome: pessoa.nome || linha.nome } : linha;
    });
    if (ordenar) resultado.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
    return resultado;
  }

  async function garantirCadastros(buscar, participantes) {
    const porCpf = await localizarPorCpf(buscar, participantes);
    if (participantes.some(p => porCpf.get(cpfLimpo(p.cpf)) === null)) {
      throw new Error('Há mais de um cadastro para um dos CPFs. Confira os cadastros antes de salvar.');
    }
    const novos = participantes.filter(p => !porCpf.has(cpfLimpo(p.cpf)))
      .map(p => ({ nome: p.nome, cpf: cpfLimpo(p.cpf), ativo: true }));
    if (novos.length) {
      let erroCriacao;
      try {
        await buscar('treinamento_pessoas', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify(novos)
        });
      } catch (erro) {
        erroCriacao = erro;
      }
      const atualizados = await localizarPorCpf(buscar, novos);
      if (erroCriacao && novos.some(p => !atualizados.get(p.cpf))) throw erroCriacao;
      for (const [cpf, pessoa] of atualizados) porCpf.set(cpf, pessoa);
    }
    return participantes.map(p => {
      const pessoa = porCpf.get(cpfLimpo(p.cpf));
      if (!pessoa?.id) throw new Error('Não foi possível vincular um participante ao cadastro.');
      return { ...p, pessoaId: pessoa.id, nome: pessoa.nome || p.nome };
    });
  }

  function filtrarParaDocumentos(dados, filtrarParticipante) {
    if (!filtrarParticipante) return dados;
    const participantes = dados.participantes.filter(filtrarParticipante);
    if (!participantes.length) throw new Error('Nenhum participante corresponde ao filtro nesta turma.');
    return { ...dados, participantes };
  }

  window.ParticipantesTreinamento = { carregar, localizarPorCpf, garantirCadastros, nomeNormalizado, filtrarParaDocumentos };
})();
