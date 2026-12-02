// NR-05, Quadro I. A última posição de cada linha é o acréscimo por grupo de 2.500.
const limites = [19, 29, 50, 80, 100, 120, 140, 300, 500, 1000, 2500, 5000, 10000];
const quadro = [
  [[0,0,0,0,1,1,1,1,2,4,5,6,8,1], [0,0,0,0,1,1,1,1,2,3,4,5,6,1]],
  [[0,0,0,1,1,2,2,3,4,5,6,8,10,1], [0,0,0,1,1,1,1,2,3,4,5,6,8,1]],
  [[0,1,1,2,2,2,3,4,5,6,8,10,12,2], [0,1,1,1,1,1,2,2,4,4,6,8,8,2]],
  [[0,1,2,3,3,4,4,4,5,6,9,11,13,2], [0,1,1,2,2,2,2,3,4,5,7,8,10,2]]
];

export function dimensionarCipa(empregados, risco) {
  if (!Number.isSafeInteger(empregados) || empregados < 0 || !Number.isInteger(risco) || !quadro[risco - 1]) return null;
  const indice = limites.findIndex(limite => empregados <= limite);
  return quadro[risco - 1].map(vagas => indice >= 0 ? vagas[indice]
    : vagas[limites.length - 1] + Math.floor((empregados - 10000) / 2500) * vagas[limites.length]);
}

export function montarQuadroCipa(corpo) {
  const numero = valor => valor.toLocaleString('pt-BR');
  limites.concat(Infinity).forEach((limite, indice) => {
    const linha = corpo.insertRow();
    const faixa = document.createElement('th');
    faixa.scope = 'row';
    faixa.textContent = Number.isFinite(limite)
      ? numero(indice ? limites[indice - 1] + 1 : 0) + ' a ' + numero(limite)
      : 'Acréscimo por grupo de 2.500 acima de 10.000';
    linha.append(faixa);
    for (const grau of quadro) {
      for (const vagas of grau) linha.insertCell().textContent = vagas[indice] || '—';
    }
  });
}
