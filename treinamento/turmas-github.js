(() => {
  let participantes = [], turmaAtual = null, indiceEditando = -1;
  function cfg(){return window.SUPABASE_CONFIG||{};} function configurado(){return Boolean(cfg().url&&cfg().anonKey);}
  async function supabaseFetch(path,options={}){if(!configurado())throw new Error('Supabase ainda não configurado.');const base=cfg().url.replace(/\/$/,'');const r=await fetch(base+'/rest/v1/'+path,{...options,headers:{apikey:cfg().anonKey,Authorization:'Bearer '+cfg().anonKey,'Content-Type':'application/json',Accept:'application/json',...(options.headers||{})}});const t=await r.text();if(!r.ok)throw new Error(t||('HTTP '+r.status));return t?JSON.parse(t):null;}
  function limparCPF(v){return String(v||'').replace(/\D/g,'');} function formatarCPF(v){v=limparCPF(v).slice(0,11);if(!v)return'';return v.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2');} function normalizarNome(v){return String(v||'').trim().toUpperCase().replace(/\s+/g,' ');} function validarCPF(cpf){cpf=limparCPF(cpf);if(cpf.length!==11||/^(\d)\1{10}$/.test(cpf))return false;let s=0,r;for(let i=1;i<=9;i++)s+=parseInt(cpf.substring(i-1,i),10)*(11-i);r=(s*10)%11;if(r===10||r===11)r=0;if(r!==parseInt(cpf.substring(9,10),10))return false;s=0;for(let i=1;i<=10;i++)s+=parseInt(cpf.substring(i-1,i),10)*(12-i);r=(s*10)%11;if(r===10||r===11)r=0;return r===parseInt(cpf.substring(10,11),10);}
  function htmlTurmas(){return `<style>.turmas-topo-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px;width:100%}.turmas-topo-grid>.card{min-width:0;width:100%}.participante-divergente{background:#ffe8e8}.participante-alerta{display:block;color:#a61b1b;font-size:11px;font-weight:bold;margin-top:3px}.acoes-participante{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}.tur-acoes{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}@media(max-width:900px){.turmas-topo-grid{grid-template-columns:1fr}}</style>
  <div class="turmas-topo-grid"><div class="card"><h3>📚 Dados do Treinamento</h3><label>Empresa<input id="turEmpresa" readonly></label><label>Turma<input id="turCodigo" readonly placeholder="Será gerado ao salvar"></label><label>Treinamento<input id="turTreinamento" readonly></label><label>Carga Horária<input id="turCarga" readonly></label><label>Data Inicial<input id="turDataInicio" type="date" readonly></label><label>Data Final<input id="turDataFim" type="date" readonly></label></div><div class="card"><h3>👨‍🏫 Dados do Instrutor</h3><label>Instrutor<input id="turInstrutor" readonly></label><label>Habilitação<input id="turHabilitacao" readonly></label><label>Registro Profissional<input id="turRegistro" readonly></label><div id="turStatus" class="aviso">Turma ainda não salva.</div></div></div>
  <div class="card"><h3 id="tituloParticipantes">👥 Participantes (0)</h3><label class="full" style="display:flex;align-items:center;gap:8px;margin:10px 0"><input type="checkbox" style="width:auto" id="turCop"> Fazenda coparticipante</label><div class="grid-3"><label>Nome do Participante<input id="turNome" placeholder="Digite o nome"></label><label>CPF<input id="turCPF" maxlength="14" placeholder="000.000.000-00"></label><label id="turCampoFazenda" style="display:none">Fazenda coparticipante<input id="turFazenda"></label><div style="display:flex;align-items:end"><button class="btn primario" id="btnAddParticipante">➕ Adicionar</button></div></div><div style="margin-top:14px"><textarea id="turImportacao" rows="5" style="width:100%" placeholder="Importação rápida: Nome;CPF, um por linha"></textarea></div><div style="margin-top:8px"><button class="btn" id="btnImportarParticipantes">📥 Importar participantes</button></div><div id="turResumoImportacao" class="aviso"></div><div style="overflow-x:auto;margin-top:14px"><table style="width:100%;border-collapse:collapse"><thead><tr><th style="text-align:left">Nome</th><th style="text-align:left">CPF</th><th id="turColFazenda" hidden>Fazenda coparticipante</th><th>Ações</th></tr></thead><tbody id="turListaParticipantes"></tbody></table></div></div>
  <div class="card"><div class="tur-acoes"><button class="btn secundario" id="btnVoltarAgenda">← Voltar para Agenda</button><button class="btn primario" id="btnSalvarTurma">💾 Salvar Turma</button><button class="btn" id="btnListaTurma" disabled>✅ Lista de Presença</button></div><div id="turOrigem" style="margin-top:14px;padding-top:9px;border-top:1px solid #e5e7eb;text-align:right;color:#8a9299;font-size:11px"></div></div>`;}
  async function corrigirNomeCadastro(p, botao) {
    if (!confirm(`Alterar o nome no cadastro de "${p.nome}" para "${p.nomeInformado}"? A correção aparecerá nas turmas vinculadas.`)) return;
    botao.disabled = true;
    try {
      const atualizadas = await supabaseFetch('treinamento_pessoas?id=eq.' + encodeURIComponent(p.pessoaId)
        + '&nome=eq.' + encodeURIComponent(p.nome), {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ nome: p.nomeInformado })
      });
      if (!atualizadas?.[0]) throw new Error('O cadastro mudou. Reimporte a linha para conferir o nome atual.');
      p.nome = atualizadas[0].nome;
      p.nomeInformado = null;
      atualizarTabela();
    } catch (erro) {
      alert(erro.message);
    } finally {
      botao.disabled = false;
    }
  }

  const separar = () => document.getElementById('turCop').checked;
  function mostrarFazenda(){
    document.getElementById('turCampoFazenda').style.display=separar()?'':'none';
    document.getElementById('turColFazenda').hidden=!separar();
    document.getElementById('turImportacao').placeholder=separar()?'Nome;CPF;Fazenda coparticipante, um por linha':'Nome;CPF, um por linha';
    atualizarTabela();
  }
  function montarParticipante(nome, cpf, pessoa) {
    if (pessoa === null) throw new Error('Há mais de um cadastro com este CPF.');
    return {
      nome: pessoa?.nome || nome,
      cpf: formatarCPF(cpf),
      pessoaId: pessoa?.id || null,
      nomeInformado: pessoa && normalizarNome(pessoa.nome) !== nome ? nome : null
    };
  }

  function atualizarTabela() {
    const tabela = document.getElementById('turListaParticipantes');
    if (!tabela) return;
    tabela.replaceChildren();
    participantes.forEach((p, i) => {
      const linha = tabela.insertRow();
      const nome = linha.insertCell();
      nome.style.padding = '8px 4px';
      nome.textContent = p.nome;
      linha.insertCell().textContent = p.cpf;
      if(separar()) linha.insertCell().textContent=p.fazenda || 'Pendente';
      const acoes = document.createElement('div');
      acoes.className = 'acoes-participante';
      linha.insertCell().append(acoes);
      function acao(texto, executar) {
        const botao = document.createElement('button');
        botao.className = 'btn';
        botao.textContent = texto;
        botao.onclick = () => executar(botao);
        acoes.append(botao);
      }
      if (p.nomeInformado) {
        linha.className = 'participante-divergente';
        const aviso = document.createElement('span');
        aviso.className = 'participante-alerta';
        aviso.textContent = 'Nome informado: ' + p.nomeInformado;
        nome.append(aviso);
        acao('Usar cadastro', () => { p.nomeInformado = null; atualizarTabela(); });
        acao('Corrigir cadastro', botao => corrigirNomeCadastro(p, botao));
      }
      acao('✏️ Editar', () => editarParticipante(i));
      acao('🗑️ Excluir', () => {
        participantes.splice(i, 1);
        if (indiceEditando === i) cancelarEdicao();
        else if (indiceEditando > i) indiceEditando--;
        atualizarTabela();
      });
    });
    document.getElementById('tituloParticipantes').textContent = '👥 Participantes (' + participantes.length + ')';
  }
  function editarParticipante(i){const p=participantes[i];if(!p)return;indiceEditando=i;document.getElementById('turFazenda').value=p.fazenda||'';document.getElementById('turNome').value=p.nome;document.getElementById('turCPF').value=p.cpf;document.getElementById('btnAddParticipante').textContent='💾 Salvar edição';document.getElementById('turNome').focus();} function cancelarEdicao(){indiceEditando=-1;const b=document.getElementById('btnAddParticipante');if(b)b.textContent='➕ Adicionar';}
  async function adicionarOuEditarParticipante(nome, cpf) {
    nome = normalizarNome(nome);
    cpf = limparCPF(cpf);
    if (!nome || !validarCPF(cpf)) throw new Error('Informe nome e CPF válido.');
    if (participantes.some((p, i) => limparCPF(p.cpf) === cpf && i !== indiceEditando)) {
      throw new Error('Este CPF já foi adicionado nesta turma.');
    }
    const cadastros = await window.ParticipantesTreinamento.localizarPorCpf(supabaseFetch, [{ cpf }]);
    const novo = montarParticipante(nome, cpf, cadastros.get(cpf));
    novo.fazenda=document.getElementById('turFazenda').value.trim();
    if(separar()&&!novo.fazenda)throw new Error('Informe a fazenda coparticipante.');
    if (indiceEditando >= 0) {
      participantes[indiceEditando] = novo;
      cancelarEdicao();
    } else {
      participantes.push(novo);
    }
    atualizarTabela();
  }
  function preencherAgendaSelecionada(){const ev=window.TREINAMENTO_AGENDA_SELECIONADA;if(!ev)return;document.getElementById('turEmpresa').value=ev.empresa||'';document.getElementById('turTreinamento').value=ev.treinamento||'';document.getElementById('turCarga').value=ev.carga_horaria?ev.carga_horaria+' horas':'';document.getElementById('turDataInicio').value=ev.data_inicio||'';document.getElementById('turDataFim').value=ev.data_fim||'';document.getElementById('turInstrutor').value=ev.instrutor||'';document.getElementById('turOrigem').textContent='🔗 Origem: '+(ev.codigo||ev.id||'agendamento selecionado');}
  async function carregarInstrutor(){const ev=window.TREINAMENTO_AGENDA_SELECIONADA;if(!ev)return;let instrutorId=ev.instrutor_id||null;if(!instrutorId&&ev.id){const ar=await supabaseFetch('treinamento_agenda?id=eq.'+encodeURIComponent(ev.id)+'&select=instrutor_id&limit=1');instrutorId=ar?.[0]?.instrutor_id||null;}if(!instrutorId)return;const ir=await supabaseFetch('treinamento_instrutores?id=eq.'+encodeURIComponent(instrutorId)+'&select=pessoa_id,formacao,especialidade,conselho,uf_registro,numero_registro&limit=1');const i=ir?.[0];if(!i)return;const hab=i.formacao||i.especialidade||'',reg=[i.conselho,i.uf_registro].filter(Boolean).join('/')+(i.numero_registro?' - '+i.numero_registro:'');document.getElementById('turHabilitacao').value=hab;document.getElementById('turRegistro').value=reg;if(i.pessoa_id){const pr=await supabaseFetch('treinamento_pessoas?id=eq.'+encodeURIComponent(i.pessoa_id)+'&select=nome&limit=1');if(pr?.[0]?.nome){document.getElementById('turInstrutor').value=pr[0].nome;ev.instrutor=pr[0].nome;}}ev.habilitacao_instrutor=hab;ev.registro_instrutor=reg;}
  async function carregarDadosTurma(turma){if(!turma)return false;turmaAtual=turma;document.getElementById('turCodigo').value=turma.codigo||'';if(!document.getElementById('turHabilitacao').value)document.getElementById('turHabilitacao').value=turma.habilitacao_instrutor||'';if(!document.getElementById('turRegistro').value)document.getElementById('turRegistro').value=turma.registro_instrutor||'';document.getElementById('turStatus').textContent='Turma salva.';document.getElementById('btnListaTurma').disabled=false;const linhas = await window.ParticipantesTreinamento.carregar(supabaseFetch,
      'turma_id=eq.' + encodeURIComponent(turma.id) + '&select=*&order=nome.asc', true);
    participantes = linhas.map(p => ({ nome: p.nome, cpf: formatarCPF(p.cpf), pessoaId: p.pessoa_id, fazenda:p.fazenda_coparticipante }));
    document.getElementById('turCop').checked=participantes.some(p=>p.fazenda);
    mostrarFazenda();
    atualizarTabela();return true;}
  async function carregarTurmaExistente(){const ev=window.TREINAMENTO_AGENDA_SELECIONADA;if(!ev)return false;let ts=[];if(ev.id_turma)ts=await supabaseFetch('treinamento_turmas?id=eq.'+encodeURIComponent(ev.id_turma)+'&select=*');if(!ts?.length&&ev.id)ts=await supabaseFetch('treinamento_turmas?agenda_id=eq.'+encodeURIComponent(ev.id)+'&select=*&limit=1');if(!ts?.length)return false;ev.id_turma=ts[0].id;return carregarDadosTurma(ts[0]);}
  async function salvarParticipantes(turmaId, linhas) {
    const filtro = 'turma_id=eq.' + encodeURIComponent(turmaId);
    const anteriores = await supabaseFetch('treinamento_turma_participantes?' + filtro + '&select=*') || [];
    const porCpf = new Map(anteriores.map(p => [limparCPF(p.cpf), p]));
    const novas = linhas.filter(linha => !porCpf.has(linha.cpf));
    if (novas.length) {
      await supabaseFetch('treinamento_turma_participantes', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(novas)
      });
    }
    const selecionados = new Set(linhas.map(linha => linha.cpf));
    for (const linha of linhas) {
      const anterior = porCpf.get(linha.cpf);
      if (anterior && (anterior.pessoa_id !== linha.pessoa_id || (anterior.fazenda_coparticipante||null)!==(linha.fazenda_coparticipante||null))) {
        await supabaseFetch('treinamento_turma_participantes?' + filtro + '&cpf=eq.' + encodeURIComponent(anterior.cpf), {
          method: 'PATCH',
          body: JSON.stringify({ pessoa_id: linha.pessoa_id, ...(anterior.fazenda_coparticipante||linha.fazenda_coparticipante?{fazenda_coparticipante:linha.fazenda_coparticipante||null}:{}) })
        });
      }
    }
    const removidos = anteriores.filter(p => !selecionados.has(limparCPF(p.cpf)));
    for (const participante of removidos) {
      await supabaseFetch('treinamento_turma_participantes?' + filtro + '&cpf=eq.' + encodeURIComponent(participante.cpf), {
        method: 'DELETE'
      });
    }
  }

  async function salvarTurma(){const ev=window.TREINAMENTO_AGENDA_SELECIONADA;if(!ev)return alert('Abra a turma a partir de um agendamento.');if(!participantes.length)return alert('Adicione pelo menos um participante.');try{
    const agrupar=separar();
    if(agrupar){
      const falta=participantes.find(p=>!p.fazenda);
      if(falta)throw new Error('Informe a fazenda de '+falta.nome);
      await supabaseFetch('treinamento_turma_participantes?select=fazenda_coparticipante&limit=0');
    }
    participantes=await window.ParticipantesTreinamento.garantirCadastros(supabaseFetch,participantes);const agora=new Date().toISOString(),hab=document.getElementById('turHabilitacao').value.trim()||null,reg=document.getElementById('turRegistro').value.trim()||null;if(!turmaAtual&&ev.id){const ex=await supabaseFetch('treinamento_turmas?agenda_id=eq.'+encodeURIComponent(ev.id)+'&select=*&limit=1');if(ex?.length){turmaAtual=ex[0];ev.id_turma=turmaAtual.id;}}if(!turmaAtual){const codigo='T'+new Date().getFullYear()+String(Date.now()).slice(-5),payload={codigo,agenda_id:ev.id||null,empresa:ev.empresa||'',treinamento_id:ev.treinamento_id||null,treinamento:ev.treinamento||'',norma:ev.norma||null,carga_horaria:ev.carga_horaria||null,data_inicio:ev.data_inicio,data_fim:ev.data_fim,instrutor:ev.instrutor||'',habilitacao_instrutor:hab,registro_instrutor:reg,status:'Aberta',atualizado_em:agora};const resp=await supabaseFetch('treinamento_turmas',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(payload)});turmaAtual=resp?.[0];}else{await supabaseFetch('treinamento_turmas?id=eq.'+encodeURIComponent(turmaAtual.id),{method:'PATCH',body:JSON.stringify({instrutor:ev.instrutor||'',habilitacao_instrutor:hab,registro_instrutor:reg,atualizado_em:agora})});}const linhas=participantes.map(p=>({turma_id:turmaAtual.id,pessoa_id:p.pessoaId||null,nome:p.nome,cpf:limparCPF(p.cpf),...(agrupar?{fazenda_coparticipante:p.fazenda}:{})}));await salvarParticipantes(turmaAtual.id, linhas);await supabaseFetch('treinamento_agenda?'+(ev.id?'id=eq.'+encodeURIComponent(ev.id):'codigo=eq.'+encodeURIComponent(ev.codigo)),{method:'PATCH',body:JSON.stringify({id_turma:turmaAtual.id,etapa:2,atualizado_em:agora})});ev.id_turma=turmaAtual.id;ev.etapa=2;document.getElementById('turCodigo').value=turmaAtual.codigo||'';document.getElementById('turStatus').textContent='Turma salva com sucesso.';document.getElementById('btnListaTurma').disabled=false;participantes.forEach(p => { p.nomeInformado = null; });atualizarTabela();alert('Turma salva com sucesso.');}catch(e){alert('Erro ao salvar turma: '+e.message);}}
  async function importarParticipantes(){const b=document.getElementById('btnImportarParticipantes'),res=document.getElementById('turResumoImportacao'),linhas=document.getElementById('turImportacao').value.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);if(!linhas.length)return alert('Cole pelo menos um participante para importar.');b.disabled=true;b.textContent='Importando...';let existentes=0,div=0,ja=0,erros=[],validos=[],vistos=new Set();try{for(let n=0;n<linhas.length;n++){const partes=linhas[n].split(/[;\t,]/);if(partes.length<2){erros.push('Linha '+(n+1)+': formato inválido');continue;}const nome=normalizarNome(partes[0]),cpf=limparCPF(partes[1]);if(!nome||!validarCPF(cpf)){erros.push('Linha '+(n+1)+': nome ou CPF inválido');continue;}if(vistos.has(cpf)){erros.push('Linha '+(n+1)+': CPF repetido na importação');continue;}const fazenda=document.getElementById('turCop').checked?partes.slice(2).join(',').trim():null;
if(fazenda===''){erros.push('Linha '+(n+1)+': informe a fazenda coparticipante');continue;}
vistos.add(cpf);validos.push({nome,cpf,fazenda});}const mapa = await window.ParticipantesTreinamento.localizarPorCpf(supabaseFetch, validos);
    let novos = 0;
    for (const item of validos) {
      const pessoa = mapa.get(item.cpf);
      if (pessoa === null) {
        erros.push('CPF com mais de um cadastro: ' + formatarCPF(item.cpf));
        continue;
      }
      const participante = montarParticipante(item.nome, item.cpf, pessoa);
      participante.fazenda=item.fazenda;
      if (pessoa) existentes++;
      else novos++;
      if (participante.nomeInformado) div++;
      const indice = participantes.findIndex(p => limparCPF(p.cpf) === item.cpf);
      if (indice >= 0) {
        participantes[indice] = participante;
        ja++;
      } else {
        participantes.push(participante);
      }
    }
    atualizarTabela();document.getElementById('turImportacao').value='';res.textContent=`Prévia da importação: ${novos} novo(s), ${existentes} já cadastrado(s), ${div} divergência(s), ${ja} já estava(m) na turma.`+(erros.length?' Erros: '+erros.join(' | '):'');}catch(e){res.textContent='Erro na importação: '+e.message;}finally{b.disabled=false;b.textContent='📥 Importar participantes';}}
  function voltarAgenda(){const item=[...document.querySelectorAll('.menu-item')].find(x=>x.dataset.modulo==='Agenda');if(item)item.click();else if(window.renderAgendaGithub)window.renderAgendaGithub();}
  function abrirLista(){const ev=window.TREINAMENTO_AGENDA_SELECIONADA;if(!ev?.id_turma)return alert('Salve a turma antes de gerar a lista.');if(window.abrirListaPresencaGithub)window.abrirListaPresencaGithub(ev);else alert('Módulo de lista não carregado.');}
  window.renderTurmasGithub=async function(){const area=document.getElementById('conteudoPrincipal');area.innerHTML=htmlTurmas();
    document.getElementById('turCop').onchange=function(){
      if(!this.checked && participantes.some(p=>p.fazenda) && !confirm('Ao salvar sem a divisão, as fazendas desta turma serão removidas. Continuar?'))this.checked=true;
      mostrarFazenda();
    };participantes=[];turmaAtual=null;indiceEditando=-1;atualizarTabela();preencherAgendaSelecionada();document.getElementById('turCPF').oninput=e=>e.target.value=formatarCPF(e.target.value);document.getElementById('btnAddParticipante').onclick=async()=>{try{await adicionarOuEditarParticipante(document.getElementById('turNome').value,document.getElementById('turCPF').value);document.getElementById('turNome').value='';document.getElementById('turCPF').value='';document.getElementById('turFazenda').value='';}catch(e){alert(e.message);}};document.getElementById('btnImportarParticipantes').onclick=importarParticipantes;document.getElementById('btnSalvarTurma').onclick=salvarTurma;document.getElementById('btnVoltarAgenda').onclick=voltarAgenda;document.getElementById('btnListaTurma').onclick=abrirLista;if(configurado()){try{await carregarInstrutor();await carregarTurmaExistente();}catch(e){document.getElementById('turStatus').textContent='Erro ao carregar turma: '+e.message;}}};
})();