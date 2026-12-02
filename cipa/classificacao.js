export function classificarCandidatos(processo) {
  const { candidatos, apuracao, vagasTitulares, vagasSuplentes } = processo;
  if (!apuracao) return [];
  const titulares = Number(vagasTitulares);
  const suplentes = Number(vagasSuplentes);
  const vagasDefinidas = String(vagasTitulares ?? '') !== '' && String(vagasSuplentes ?? '') !== '' &&
    Number.isSafeInteger(titulares) && titulares >= 0 && Number.isSafeInteger(suplentes) && suplentes >= 0;
  const ordem = candidatos.map(candidato => ({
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
