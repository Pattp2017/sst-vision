export const faixas = [35, 70, 100, 500, 1000, Infinity];
export const norma = 'https://www.gov.br/trabalho-e-emprego/pt-br/acesso-a-informacao/participacao-social/conselhos-e-orgaos-colegiados/comissao-tripartite-partitaria-permanente/normas-regulamentadoras/normas-regulamentadoras-vigentes/nr-31-atualizada-2022-atlz.pdf';

export function quorum({ empregados, eleitores }) {
  const total = Number(eleitores || empregados);
  if (!Number.isSafeInteger(total) || total < 1) return { total: 0, primeira: 0, segunda: 0 };
  return { total, primeira: Math.ceil(total / 2), segunda: Math.ceil(total / 3) };
}

export function vagas(total) {
  return Number.isSafeInteger(total) && total >= 20 ? faixas.findIndex(limite => total <= limite) + 1 : 0;
}

export function somarDias(data, dias) {
  if (!data) return '';
  const dia = new Date(data + 'T12:00:00Z');
  dia.setUTCDate(dia.getUTCDate() + dias);
  return dia.toISOString().slice(0, 10);
}

export function classificar(candidatos, lugares) {
  const ordem = candidatos.filter(c => c.votos > 0)
    .sort((a, b) => b.votos - a.votos || (a.admissao || '').localeCompare(b.admissao || ''));
  return ordem.map((c, indice) => {
    const grupo = ordem.filter(outro => outro.votos === c.votos);
    const pendente = grupo.length > 1 && (grupo.some(outro => !outro.admissao) ||
      grupo.filter(outro => outro.admissao === c.admissao).length > 1);
    return { ...c, situacao: pendente ? 'Desempate pendente' : indice < lugares ? 'Eleito' : 'Votado e não eleito' };
  });
}

export function calendario(data, horario, local) {
  const pautas = ['Plano de trabalho e PGRTR', 'Inspeções e medidas preventivas', 'Segurança com máquinas agrícolas',
    'Prevenção na aplicação de agrotóxicos', 'Planejamento da SIPATR', 'Avaliação das ações do primeiro ano',
    'Transição da coordenação', 'Prevenção de acidentes e quase acidentes', 'Emergências no trabalho rural',
    'Conscientização sobre saúde e segurança', 'Planejamento da SIPATR', 'Balanço da gestão e renovação'];
  const [ano, mes, dia] = data.split('-').map(Number);
  return pautas.map((pauta, indice) => {
    const alvo = mes - 1 + indice * 2;
    const ultimo = new Date(Date.UTC(ano, alvo + 1, 0)).getUTCDate();
    const prevista = new Date(Date.UTC(ano, alvo, Math.min(dia, ultimo)));
    const semana = prevista.getUTCDay();
    if ([0, 6].includes(semana)) prevista.setUTCDate(prevista.getUTCDate() + (semana === 6 ? 2 : 1));
    return { data: prevista.toISOString().slice(0, 10), horario, local, pauta };
  });
}
