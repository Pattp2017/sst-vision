export function classificarCandidatos(processo) {
  const { candidatos, apuracao, vagasTitulares, vagasSuplentes } = processo;
  if (!apuracao) return [];
  const titulares = Number(vagasTitulares);
  const suplentes = Number(vagasSuplentes);
  const vagasDefinidas = String(vagasTitulares ?? '') !== '' && String(vagasSuplentes ?? '') !== '' &&
    Number.isSafeInteger(titulares) && titulares >= 0 && Number.isSafeInteger(suplentes) && suplentes >= 0;
  const ordem = candidatos.map(candidato => ({
    id: candidato.id,
    nome: candidato.nome,
    votos: apuracao.votos[candidato.id] ?? 0,
    admissao: apuracao.admissoes?.[candidato.id] || ''
  })).sort((a, b) => b.votos - a.votos || a.admissao.localeCompare(b.admissao));

  const resultado = [];
  for (let inicio = 0; inicio < ordem.length;) {
    let fim = inicio + 1;
    while (fim < ordem.length && ordem[fim].votos === ordem[inicio].votos) fim++;
    const grupo = ordem.slice(inicio, fim);
    const faltamDatas = grupo.length > 1 && grupo.some(item => !item.admissao);
    grupo.forEach((item, indice) => {
      const posicao = inicio + indice + 1;
      const empatado = grupo.length > 1 && (faltamDatas ||
        item.admissao === grupo[indice - 1]?.admissao || item.admissao === grupo[indice + 1]?.admissao);
      let situacao = 'Não eleito';
      if (!item.votos) situacao = 'Sem votos';
      else if (empatado) situacao = 'Desempate pendente';
      else if (!vagasDefinidas) situacao = 'Vagas a definir';
      else if (posicao <= titulares) situacao = 'Titular';
      else if (posicao <= titulares + suplentes) situacao = 'Suplente';
      resultado.push({ ...item, posicao: empatado && item.votos ? null : posicao, situacao });
    });
    inicio = fim;
  }
  return resultado;
}


export function composicaoDosEmpregados(processo, somentePosse = false) {
  const candidatos = classificarCandidatos(processo);
  for (const evento of processo.substituicoes ?? []) {
    if (evento.pendente || (somentePosse && evento.empossado)) continue;
    for (const candidato of candidatos) {
      if (candidato.id === evento.saida) candidato.situacao = 'Desligado';
      else if (candidato.id === evento.titular) candidato.situacao = 'Titular';
      else if (candidato.id === evento.suplente) candidato.situacao = 'Suplente';
      else if (evento.indisponiveis.includes(candidato.id)) candidato.situacao = 'Vínculo encerrado';
    }
  }
  return candidatos;
}

export function sugerirSubstituicao(candidatos, saida, indisponiveis) {
  const membro = candidatos.find(item => item.id === saida);
  if (!['Titular', 'Suplente'].includes(membro?.situacao)) {
    throw new Error('Selecione um representante dos empregados na composição atual.');
  }
  if (candidatos.some(item => item.situacao === 'Desempate pendente' || item.situacao === 'Vagas a definir')) {
    throw new Error('Conclua a classificação da apuração antes de registrar a substituição.');
  }
  const titular = membro.situacao === 'Titular'
    ? candidatos.find(item => item.situacao === 'Suplente')
    : undefined;
  const precisaDeSuplente = membro.situacao === 'Suplente' || titular;
  const suplente = precisaDeSuplente
    ? candidatos.find(item => item.situacao === 'Não eleito' && !indisponiveis.includes(item.id))
    : undefined;
  return { membro, titular, suplente };
}

export function descreverSubstituicao(evento) {
  const data = evento.data.split('-').reverse().join('/');
  const partes = [evento.empossado ? 'Vacância definitiva' : 'Eleito que não tomou posse',
    evento.nomeSaida + ' (' + evento.cargo + ')', 'encerramento em ' + data, evento.motivo];
  if (evento.pendente) return partes.concat('Pendente de validação do DP/jurídico').join(' · ');
  if (evento.nomeTitular) partes.push(evento.nomeTitular + ' assume como titular');
  if (evento.nomeSuplente) partes.push(evento.nomeSuplente + ' assume como suplente');
  if (!evento.empossado && (evento.nomeTitular || evento.nomeSuplente)) partes.push('assunção na posse');
  else if (evento.dataAssuncao) partes.push('assunção em ' + evento.dataAssuncao.split('-').reverse().join('/'));
  if (evento.vaga) partes.push('Vaga de ' + evento.vaga.toLowerCase() + ' em aberto');
  if (evento.ata) partes.push('Ata de reunião ' + evento.ata);
  return partes.join(' · ');
}
