const pautas = [
  'Plano de trabalho da CIPA e prioridades da gestão',
  'Inspeções nos setores e acompanhamento das correções',
  'Acidentes e quase acidentes: causas e ações preventivas',
  'Riscos dos setores e sugestões dos empregados',
  'Condições de trabalho e medidas de prevenção',
  'Preparação para emergências e rotas de evacuação',
  'Acompanhamento das medidas do PGR',
  'Prevenção do assédio e canais de orientação',
  'Planejamento da SIPAT',
  'Avaliação das ações de prevenção e treinamentos',
  'Pendências do plano de trabalho',
  'Balanço da gestão e prioridades para a próxima comissão'
];

export function sugerirReunioes(primeiraData, quantidade, horario, local) {
  const [ano, mes, dia] = primeiraData.split('-').map(Number);
  return Array.from({ length: quantidade }, (_, indice) => {
    const ultimoDia = new Date(Date.UTC(ano, mes + indice, 0)).getUTCDate();
    const data = new Date(Date.UTC(ano, mes - 1 + indice, Math.min(dia, ultimoDia))).toISOString().slice(0, 10);
    return { data, horario, local, pauta: pautas[indice] };
  });
}
