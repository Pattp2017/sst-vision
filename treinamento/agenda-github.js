(() => {
  const nomesMeses=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  const HORAS_DIA=8;
  let dataAtual=new Date(),eventos=[],treinamentos=[],empresas=[],instrutores=[],eventoEditando=null,filtroConsultor='',filtroCliente='';
  function cfg(){return window.SUPABASE_CONFIG||{};} function configurado(){return Boolean(cfg().url&&cfg().anonKey);}
  async function supabaseFetch(path,options={}){if(!configurado())throw new Error('Supabase ainda não configurado.');const base=cfg().url.replace(/\/$/,'');const resposta=await fetch(base+'/rest/v1/'+path,{...options,headers:{apikey:cfg().anonKey,Authorization:'Bearer '+cfg().anonKey,'Content-Type':'application/json',Accept:'application/json',...(options.headers||{})}});const texto=await resposta.text();if(!resposta.ok)throw new Error(texto||('HTTP '+resposta.status));return texto?JSON.parse(texto):null;}
  function periodoDiasUteis(inicio,carga){
    if(!inicio||!Number.isFinite(Number(carga))||Number(carga)<=0)return null;
    const d=proximoDiaUtil(criarDataLocal(inicio)),primeiro=iso(d);
    for(let i=1;i<Math.ceil(Number(carga)/HORAS_DIA);i++){d.setDate(d.getDate()+1);proximoDiaUtil(d);}
    return {data_inicio:primeiro,data_fim:iso(d)};
  }
  async function carregarEventos(){
    const registros=await supabaseFetch('treinamento_agenda?select=*&order=data_inicio.asc,codigo.asc')||[];
    // Ajusta agendamentos atuais e futuros; preserva o histórico já encerrado.
    const hoje=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    for(const ev of registros){
      if(String(ev.status||'').toLowerCase()==='cancelado'||!ev.data_inicio||!ev.data_fim||ev.data_fim<hoje)continue;
      const periodo=periodoDiasUteis(ev.data_inicio,ev.carga_horaria);
      if(!periodo||(periodo.data_inicio===ev.data_inicio&&periodo.data_fim===ev.data_fim))continue;
      const dados={...periodo,atualizado_em:new Date().toISOString()};
      const filtroTurma=ev.id_turma?'id=eq.'+encodeURIComponent(ev.id_turma):'agenda_id=eq.'+encodeURIComponent(ev.id);
      await supabaseFetch('treinamento_turmas?'+filtroTurma,{method:'PATCH',body:JSON.stringify(dados)});
      await supabaseFetch('treinamento_agenda?'+filtroRegistroAgenda(ev),{method:'PATCH',body:JSON.stringify(dados)});
      Object.assign(ev,dados);
    }
    eventos=registros;desenhar();
  }
  async function carregarTreinamentos(){treinamentos=await supabaseFetch('treinamento_treinamentos?select=id,nome,apelido,norma,carga_horaria_padrao,validade_meses&ativo=eq.true&order=nome.asc')||[];}
  async function carregarCadastros(){empresas=await supabaseFetch('empresas?select=id,nome&ativo=eq.true&order=nome.asc')||[];const is=await supabaseFetch('treinamento_instrutores?select=id,pessoa_id,conselho,numero_registro,uf_registro,formacao,especialidade,habilitado_nr33,habilitado_nr35,habilitado_it12,cor_card&ativo=eq.true')||[];const ps=await supabaseFetch('treinamento_pessoas?select=id,nome&instrutor=eq.true&ativo=eq.true&order=nome.asc')||[];const nomes=new Map(ps.map(p=>[String(p.id),p.nome]));instrutores=is.map(i=>({...i,nome:nomes.get(String(i.pessoa_id))||''})).filter(i=>i.nome).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));}
  function preencherSelect(id,lista,texto){const s=document.getElementById(id);if(!s)return;s.innerHTML='<option value="">Selecione...</option>';lista.forEach(x=>{const o=document.createElement('option');o.value=x.id;o.textContent=x[texto];s.appendChild(o);});}
  function prepararBuscaEmpresas(){const input=document.getElementById('agEmpresaBusca'),lista=document.getElementById('agEmpresasLista'),hidden=document.getElementById('agEmpresa');if(!input||!lista||!hidden)return;lista.innerHTML='';empresas.forEach(e=>{const o=document.createElement('option');o.value=e.nome;lista.appendChild(o);});const resolver=()=>{const termo=input.value.trim().toLocaleLowerCase('pt-BR');const exato=empresas.find(e=>e.nome.toLocaleLowerCase('pt-BR')===termo);hidden.value=exato?.id||'';};input.oninput=resolver;input.onchange=resolver;}
  function iso(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');} function criarDataLocal(v){if(!v)return null;const p=v.split('-').map(Number);return new Date(p[0],p[1]-1,p[2]);} function proximoDiaUtil(d){return window.FeriadosTreinamento.proximo(d);}
  function calcularDataFinal(){const inicio=document.getElementById('agData')?.value||'',carga=Number(document.getElementById('agCarga')?.value||0),campo=document.getElementById('agDataFim');if(!inicio||!campo||!window.FeriadosTreinamento?.pronto)return;let d=proximoDiaUtil(criarDataLocal(inicio));document.getElementById('agData').value=iso(d);if(!carga){campo.value=iso(d);return;}for(let i=1;i<Math.ceil(carga/HORAS_DIA);i++){d.setDate(d.getDate()+1);proximoDiaUtil(d);}campo.value=iso(d);}
  function requisitoInstrutor(t){const n=((t?.nome||'')+' '+(t?.norma||'')).toLowerCase();if(n.includes('brigada de incêndio orgânica')||n.includes('brigada de incendio organica')||n.includes('it 12')||n.includes('it-12'))return'habilitado_it12';if(n.includes('espaço confinado')||n.includes('espaco confinado')||n.includes('nr-33')||n.includes('nr 33'))return'habilitado_nr33';if(n.includes('trabalho em altura')||n.includes('nr-35')||n.includes('nr 35'))return'habilitado_nr35';return null;}
  function atualizarInstrutores(){const sel=document.getElementById('agTreinamento'),atual=document.getElementById('agInstrutor')?.value||'',t=treinamentos.find(x=>String(x.id)===String(sel?.value||'')),req=requisitoInstrutor(t),lista=req?instrutores.filter(i=>i[req]===true):instrutores;preencherSelect('agInstrutor',lista,'nome');if(lista.some(i=>String(i.id)===String(atual)))document.getElementById('agInstrutor').value=atual;}
  function preencherDadosTreinamento(){const t=treinamentos.find(x=>String(x.id)===String(document.getElementById('agTreinamento')?.value||''));document.getElementById('agCarga').value=t?.carga_horaria_padrao??'';calcularDataFinal();atualizarInstrutores();}
  function renderStatus(){return configurado()?'<span class="status">Supabase configurado</span>':'<span class="status status-alerta">Falta configurar Supabase</span>';}
  function htmlAgenda(){return `<div class="card"><div class="agenda-topo"><div>${renderStatus()}<h2 style="margin-top:12px">📅 Agenda de Treinamentos</h2></div><div class="agenda-controles"><button class="btn" id="mesAnterior">◀</button><strong id="mesAno"></strong><button class="btn" id="mesSeguinte">▶</button></div></div><div id="avisoAgenda" class="aviso"></div><div class="agenda-filtros" style="display:grid;grid-template-columns:minmax(220px,1fr) minmax(220px,1fr) auto;gap:10px;align-items:end;margin:12px 0 14px"><label style="margin:0">Consultor<select id="filtroConsultor"><option value="">Todos os consultores</option></select></label><label style="margin:0">Cliente<input id="filtroCliente" type="search" autocomplete="off" placeholder="Digite qualquer parte do nome"></label><button class="btn" id="limparFiltrosAgenda" type="button">Limpar filtros</button><button class="btn" id="abrirExclusaoLote" type="button" title="Ctrl+Delete">🗑️ Excluir em lote</button><button class="btn" id="abrirCorrecaoNome" type="button">Corrigir nome nas turmas</button><button class="btn" id="abrirParticipanteLote" type="button">Adicionar participante em lote</button></div><div class="agenda-semana"><div>Dom</div><div>Seg</div><div>Ter</div><div>Qua</div><div>Qui</div><div>Sex</div><div>Sáb</div></div><div id="gradeAgenda" class="agenda-grade"></div></div><div id="modalAgenda" class="modal oculto"><div class="modal-box"><h3 id="tituloModalAgenda">Novo agendamento</h3><p style="margin-top:-6px;color:#6c757d;font-size:13px">Jornada padrão: 08:00 às 13:00 e 14:00 às 17:00 (8 horas/dia).</p><div class="grid-form"><label>Data inicial<input id="agData" type="date"></label><label>Data final<input id="agDataFim" type="date" readonly></label><label>Empresa<input id="agEmpresaBusca" list="agEmpresasLista" autocomplete="off" placeholder="Digite qualquer parte do nome"><datalist id="agEmpresasLista"></datalist><input id="agEmpresa" type="hidden"></label><label>Treinamento<select id="agTreinamento"><option>Carregando...</option></select></label><label>Carga horária<input id="agCarga" type="number" readonly></label><label>Instrutor<select id="agInstrutor"><option>Carregando...</option></select></label><label class="full">Importação de participantes<textarea id="agParticipantes" rows="5" placeholder="Nome;CPF, um por linha"></textarea><small style="display:block;margin-top:4px;color:#6c757d">Opcional. Se informar participantes, a turma será criada automaticamente. Caso contrário, apenas o agendamento será salvo.</small></label></div><div class="acoes"><button class="btn secundario" id="fecharAgenda">Cancelar</button><button class="btn primario" id="salvarAgenda">Salvar</button></div></div></div>`;}
  function limparModal(){eventoEditando=null;document.getElementById('tituloModalAgenda').textContent='Novo agendamento';document.getElementById('salvarAgenda').textContent='Salvar';['agEmpresa','agEmpresaBusca','agCarga','agInstrutor','agParticipantes','agTreinamento'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});}
  function abrirModal(dataISO){if(!configurado())return;if(!window.FeriadosTreinamento?.pronto)return alert('Carregue os feriados antes de agendar.');const d=proximoDiaUtil(criarDataLocal(dataISO));dataISO=iso(d);limparModal();document.getElementById('agData').value=dataISO;document.getElementById('agDataFim').value=dataISO;document.getElementById('modalAgenda').classList.remove('oculto');}
  function abrirEdicao(ev){if(String(ev.status||'').toLowerCase()==='cancelado')return alert('Agendamento cancelado não pode ser editado.');eventoEditando=ev;document.getElementById('tituloModalAgenda').textContent='Editar agendamento';document.getElementById('salvarAgenda').textContent='Atualizar';document.getElementById('agData').value=ev.data_inicio||'';document.getElementById('agDataFim').value=ev.data_fim||'';document.getElementById('agEmpresa').value=ev.empresa_id||empresas.find(x=>x.nome===ev.empresa)?.id||'';const empAtual=empresas.find(x=>String(x.id)===String(document.getElementById('agEmpresa').value));const buscaEmpresa=document.getElementById('agEmpresaBusca');if(buscaEmpresa)buscaEmpresa.value=empAtual?.nome||ev.empresa||'';document.getElementById('agTreinamento').value=ev.treinamento_id||treinamentos.find(x=>x.nome===ev.treinamento)?.id||'';document.getElementById('agCarga').value=ev.carga_horaria??'';document.getElementById('agInstrutor').value=ev.instrutor_id||instrutores.find(x=>x.nome===ev.instrutor)?.id||'';document.getElementById('agParticipantes').value='';document.getElementById('agParticipantes').disabled=true;document.getElementById('modalAgenda').classList.remove('oculto');}
  function fecharModal(){document.getElementById('modalAgenda').classList.add('oculto');eventoEditando=null;} function filtroRegistroAgenda(ev){if(ev.id)return'id=eq.'+encodeURIComponent(ev.id);if(ev.codigo)return'codigo=eq.'+encodeURIComponent(ev.codigo);throw new Error('Agendamento sem identificador.');}
  async function cancelarAgendamento(ev){if(Number(ev.etapa||1)>=3)return alert('Cancelamento bloqueado: já existem documentos gerados.');const motivo=prompt('Informe o motivo do cancelamento:');if(!motivo?.trim())return;await supabaseFetch('treinamento_agenda?'+filtroRegistroAgenda(ev),{method:'PATCH',body:JSON.stringify({status:'Cancelado',observacao:(ev.observacao?ev.observacao+'\n':'')+'[CANCELADO] '+motivo.trim(),atualizado_em:new Date().toISOString()})});await carregarEventos();}
  async function excluirAgendamento(ev){if(!confirm('Excluir definitivamente este agendamento e seus documentos vinculados?'))return;try{await excluirIdsAgenda([String(ev.id)]);await carregarEventos();}catch(e){alert('Exclusão não concluída: '+e.message+'. Confira a migração SQL.');}}

  // A exclusão é executada no banco como uma única transação.
  async function excluirIdsAgenda(ids){
    const resposta=await supabaseFetch('rpc/excluir_treinamentos_lote',{method:'POST',body:JSON.stringify({p_agenda_ids:ids}),headers:{Prefer:'return=representation'}});
    if(!resposta||Number(resposta.agendas_excluidas)!==ids.length)throw new Error('A quantidade excluída não corresponde à seleção. Confira os registros.');
    return resposta;
  }
  async function filtroPessoaNasTurmas(pessoa) {
    const cpf = String(pessoa.cpf || '').replace(/\D/g, '');
    const vinculo = 'pessoa_id.eq.' + pessoa.id;
    if (cpf.length !== 11) return vinculo;
    const porCpf = await window.ParticipantesTreinamento.localizarPorCpf(supabaseFetch, [pessoa]);
    if (String(porCpf.get(cpf)?.id) !== String(pessoa.id)) return vinculo;
    const formatado = cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
    return vinculo + ',and(pessoa_id.is.null,cpf.in.(' + cpf + ',' + formatado + '))';
  }

  function abrirParticipanteLote() {
    const dialogo = document.createElement('dialog');
    dialogo.className = 'modal-box';
    dialogo.style.cssText = 'width:min(780px,94vw);max-height:85vh;border:1px solid #ddd;border-radius:12px';
    dialogo.setAttribute('aria-labelledby', 'tituloParticipanteLote');
    dialogo.innerHTML = `
      <h3 id="tituloParticipanteLote">Adicionar participante em lote</h3>
      <form>
        <label>Nome ou CPF<input type="search" required autocomplete="off"></label>
        <button class="btn" type="submit">Buscar</button>
      </form>
      <p role="status" aria-live="polite"></p>
      <label data-pessoas hidden>Pessoa cadastrada<select></select></label>
      <section hidden>
        <label>Filtrar turmas<input type="search" placeholder="Cliente, treinamento, código ou data"></label>
        <p data-selecao aria-live="polite"></p>
        <div data-turmas style="max-height:38vh;overflow:auto"></div>
        <button class="btn" type="button" data-mais hidden>Mostrar mais turmas</button>
      </section>
      <div class="acoes">
        <button class="btn" type="button" data-fechar>Fechar</button>
        <button class="btn primario" type="button" data-incluir disabled>Adicionar às turmas selecionadas</button>
      </div>`;
    const form = dialogo.querySelector('form');
    const campo = form.querySelector('input');
    const status = dialogo.querySelector('[role=status]');
    const seletor = dialogo.querySelector('select');
    const painel = dialogo.querySelector('section');
    const filtro = painel.querySelector('input');
    const lista = dialogo.querySelector('[data-turmas]');
    const contador = dialogo.querySelector('[data-selecao]');
    const mais = dialogo.querySelector('[data-mais]');
    const fechar = dialogo.querySelector('[data-fechar]');
    const incluir = dialogo.querySelector('[data-incluir]');
    const selecionadas = new Set();
    const normalizar = valor => String(valor ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    let pessoas = [], turmas = [], inscritas = new Set(), pessoa, ocupado = false, limite = 80;

    function atualizarContador() {
      contador.textContent = selecionadas.size
        ? selecionadas.size + ' turma(s) selecionada(s). O filtro mantém as seleções anteriores.'
        : 'Nenhuma turma selecionada.';
      incluir.disabled = ocupado || !selecionadas.size;
    }

    function desenharTurmas() {
      const termo = normalizar(filtro.value);
      const filtradas = turmas.filter(turma => normalizar(turma.rotulo).includes(termo));
      lista.replaceChildren();
      if (!filtradas.length) lista.textContent = 'Nenhuma turma encontrada.';
      for (const turma of filtradas.slice(0, limite)) {
        const linha = document.createElement('label');
        linha.style.cssText = 'display:flex;align-items:center;gap:8px;margin:0;padding:8px 0';
        const campoTurma = document.createElement('input');
        campoTurma.type = 'checkbox';
        campoTurma.style.cssText = 'width:auto;margin:0';
        campoTurma.checked = selecionadas.has(turma.id);
        campoTurma.disabled = ocupado || inscritas.has(turma.id);
        campoTurma.onchange = () => {
          if (campoTurma.checked) selecionadas.add(turma.id);
          else selecionadas.delete(turma.id);
          atualizarContador();
        };
        linha.append(campoTurma, turma.rotulo + (inscritas.has(turma.id) ? ' · Já inscrito' : ''));
        lista.append(linha);
      }
      mais.hidden = filtradas.length <= limite;
      atualizarContador();
    }

    async function executar(acao) {
      ocupado = true;
      for (const controle of [campo, form.querySelector('button'), seletor, filtro, mais, fechar]) controle.disabled = true;
      lista.querySelectorAll('input').forEach(input => { input.disabled = true; });
      atualizarContador();
      try {
        await acao();
      } catch (erro) {
        status.textContent = 'Não foi possível concluir. ' + erro.message;
      } finally {
        ocupado = false;
        for (const controle of [campo, form.querySelector('button'), seletor, filtro, mais, fechar]) controle.disabled = false;
        desenharTurmas();
      }
    }

    async function consultarPaginas(consulta) {
      const registros = [];
      for (let offset = 0;;) {
        const pagina = await supabaseFetch(consulta + '&limit=500&offset=' + offset) || [];
        if (!pagina.length) return registros;
        registros.push(...pagina);
        offset += pagina.length;
      }
    }

    async function consultarInscricoes(cadastro) {
      const cpf = limparCPFAgenda(cadastro.cpf);
      const formatado = cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
      const correspondencia = 'pessoa_id.eq.' + cadastro.id + ',cpf.in.(' + cpf + ',' + formatado + ')';
      const registros = await consultarPaginas('treinamento_turma_participantes?select=turma_id&order=id&or=('
        + encodeURIComponent(correspondencia) + ')');
      return new Set(registros.map(registro => registro.turma_id));
    }

    async function escolherPessoa() {
      painel.hidden = true;
      selecionadas.clear();
      pessoa = pessoas.find(cadastro => String(cadastro.id) === seletor.value);
      if (!pessoa) {
        status.textContent = 'Selecione a pessoa.';
        return;
      }
      if (!validarCPFAgenda(limparCPFAgenda(pessoa.cpf))) {
        status.textContent = 'Corrija o CPF desta pessoa no Cadastro de Pessoas antes de incluir.';
        return;
      }
      status.textContent = 'Carregando turmas…';
      const [registros, existentes] = await Promise.all([
        consultarPaginas('treinamento_turmas?select=id,codigo,empresa,treinamento,data_inicio,status&order=data_inicio.desc.nullslast,id'),
        consultarInscricoes(pessoa)
      ]);
      turmas = registros.filter(turma => !normalizar(turma.status).startsWith('cancelad')).map(turma => ({
        id: turma.id,
        rotulo: [turma.data_inicio?.split('-').reverse().join('/'), turma.empresa, turma.treinamento, turma.codigo || turma.id].filter(Boolean).join(' · ')
      }));
      inscritas = existentes;
      filtro.value = '';
      limite = 80;
      painel.hidden = false;
      status.textContent = 'Selecione as turmas para ' + pessoa.nome + '.';
    }

    form.onsubmit = evento => {
      evento.preventDefault();
      executar(async () => {
        painel.hidden = true;
        seletor.parentElement.hidden = true;
        seletor.replaceChildren();
        selecionadas.clear();
        pessoa = null;
        const termo = campo.value.trim();
        const cpf = limparCPFAgenda(termo);
        const buscaCpf = /^[\d.\s-]+$/.test(termo);
        const nome = termo.replace(/[*%_]/g, '').trim();
        if (buscaCpf ? cpf.length !== 11 : !nome) {
          status.textContent = 'Informe um nome ou um CPF com 11 dígitos.';
          return;
        }
        status.textContent = 'Buscando pessoas…';
        const formatado = cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
        const consulta = buscaCpf ? 'cpf=in.(' + cpf + ',' + formatado + ')' : 'nome=ilike.' + encodeURIComponent('*' + nome + '*');
        pessoas = await supabaseFetch('treinamento_pessoas?select=id,nome,cpf&limit=51&order=nome,id&' + consulta) || [];
        if (!pessoas.length || pessoas.length > 50) {
          status.textContent = pessoas.length ? 'Refine a busca ou informe o CPF.' : 'Nenhuma pessoa encontrada.';
          return;
        }
        seletor.append(new Option('Selecione a pessoa', ''));
        for (const cadastro of pessoas) {
          const finalCpf = limparCPFAgenda(cadastro.cpf).slice(-4);
          seletor.append(new Option(cadastro.nome + (finalCpf ? ' · CPF final ' + finalCpf : ''), cadastro.id));
        }
        seletor.parentElement.hidden = false;
        if (pessoas.length === 1) {
          seletor.value = pessoas[0].id;
          await escolherPessoa();
        } else status.textContent = 'Selecione a pessoa.';
      });
    };
    seletor.onchange = () => executar(escolherPessoa);
    filtro.oninput = () => { limite = 80; desenharTurmas(); };
    mais.onclick = () => { limite += 80; desenharTurmas(); };
    incluir.onclick = () => {
      if (ocupado || !pessoa || !selecionadas.size) return;
      executar(async () => {
        const [cadastro] = await supabaseFetch('treinamento_pessoas?select=id,nome,cpf&id=eq.' + encodeURIComponent(pessoa.id)) || [];
        if (!cadastro || cadastro.nome !== pessoa.nome || cadastro.cpf !== pessoa.cpf) {
          throw new Error('O cadastro mudou. Busque a pessoa novamente.');
        }
        inscritas = await consultarInscricoes(cadastro);
        const cpf = limparCPFAgenda(cadastro.cpf);
        const linhas = [...selecionadas].filter(id => !inscritas.has(id)).map(turma_id => ({
          turma_id, pessoa_id: cadastro.id, nome: cadastro.nome, cpf
        }));
        const registros = linhas.length ? await supabaseFetch(
          'treinamento_turma_participantes?select=turma_id',
          {
            method: 'POST',
            headers: { Prefer: 'return=representation' },
            body: JSON.stringify(linhas)
          }
        ) || [] : [];
        const incluidas = new Set(registros.map(registro => registro.turma_id));
        const puladas = selecionadas.size - linhas.length;
        for (const id of incluidas) inscritas.add(id);
        for (const id of selecionadas) {
          if (inscritas.has(id)) selecionadas.delete(id);
        }
        status.textContent = cadastro.nome + ': inclusão em ' + incluidas.size + ' turma(s).'
          + (puladas ? ' ' + puladas + ' já tinha(m) a inscrição.' : '')
          + (selecionadas.size ? ' Confira as turmas que continuam selecionadas.' : '');
      });
    };
    fechar.onclick = () => dialogo.close();
    dialogo.addEventListener('cancel', evento => { if (ocupado) evento.preventDefault(); });
    dialogo.addEventListener('close', () => dialogo.remove());
    document.body.append(dialogo);
    dialogo.showModal();
  }

  function abrirCorrecaoNome() {
    const dialogo = document.createElement('dialog');
    dialogo.className = 'modal-box';
    dialogo.style.cssText = 'width:min(680px,94vw);max-height:85vh;border:1px solid #ddd;border-radius:12px';
    dialogo.setAttribute('aria-labelledby', 'tituloCorrecaoNome');
    dialogo.innerHTML = `
      <h3 id="tituloCorrecaoNome">Corrigir nome nas turmas</h3>
      <form>
        <label>Nome ou CPF<input type="search" required autocomplete="off"></label>
        <button class="btn" type="submit">Buscar</button>
      </form>
      <p role="status" aria-live="polite"></p>
      <label hidden>Pessoa cadastrada<select></select></label>
      <ul aria-label="Turmas com nome divergente"></ul>
      <div class="acoes">
        <button class="btn" type="button" data-fechar>Fechar</button>
        <button class="btn primario" type="button" data-atualizar disabled>Atualizar nome nas turmas</button>
      </div>`;
    const form = dialogo.querySelector('form');
    const campo = form.querySelector('input');
    const status = dialogo.querySelector('[role=status]');
    const pessoas = dialogo.querySelector('select');
    const lista = dialogo.querySelector('ul');
    const fechar = dialogo.querySelector('[data-fechar]');
    const atualizar = dialogo.querySelector('[data-atualizar]');
    let resultados = [], divergencias = [], pessoaSelecionada, ocupado = false;

    function bloquear(valor) {
      ocupado = valor;
      for (const controle of [campo, form.querySelector('button'), pessoas, fechar]) controle.disabled = valor;
      atualizar.disabled = valor || !divergencias.length;
    }

    async function carregarDivergencias() {
      pessoaSelecionada = resultados.find(pessoa => String(pessoa.id) === pessoas.value);
      divergencias = [];
      lista.replaceChildren();
      if (!pessoaSelecionada) return;
      const { nome } = pessoaSelecionada;
      const filtro = encodeURIComponent(await filtroPessoaNasTurmas(pessoaSelecionada));
      const linhas = [];
      for (let offset = 0;;) {
        const pagina = await supabaseFetch(
          'treinamento_turma_participantes?select=id,turma_id,nome&order=id&limit=500&offset='
          + offset + '&or=(' + filtro + ')'
        ) || [];
        if (!pagina.length) break;
        linhas.push(...pagina.filter(linha => linha.nome !== nome));
        offset += pagina.length;
      }
      const ids = [...new Set(linhas.map(linha => linha.turma_id))];
      const turmas = new Map();
      for (let inicio = 0; inicio < ids.length; inicio += 80) {
        const lote = encodeURIComponent(ids.slice(inicio, inicio + 80).join(','));
        const registros = await supabaseFetch(
          'treinamento_turmas?select=id,codigo,empresa,treinamento,data_inicio&id=in.(' + lote + ')'
        ) || [];
        registros.forEach(turma => turmas.set(turma.id, turma));
      }
      for (const linha of linhas) {
        const turma = turmas.get(linha.turma_id);
        const item = document.createElement('li');
        item.textContent = [
          turma?.data_inicio?.split('-').reverse().join('/'), turma?.empresa, turma?.treinamento,
          turma?.codigo || linha.turma_id, linha.nome + ' → ' + nome
        ].filter(Boolean).join(' · ');
        lista.append(item);
      }
      divergencias = linhas;
      status.textContent = ids.length
        ? nome + ' tem nome divergente em ' + ids.length + ' turma(s).'
        : 'Nenhuma divergência encontrada para ' + nome + '.';
    }

    async function executar(acao) {
      bloquear(true);
      try {
        await acao();
      } catch (erro) {
        divergencias = [];
        lista.replaceChildren();
        status.textContent = 'Não foi possível concluir a operação. Faça a busca novamente. ' + erro.message;
      } finally {
        bloquear(false);
      }
    }

    form.onsubmit = evento => {
      evento.preventDefault();
      executar(async () => {
        pessoaSelecionada = null;
        divergencias = [];
        lista.replaceChildren();
        pessoas.replaceChildren();
        pessoas.parentElement.hidden = true;
        const termo = campo.value.trim();
        const cpf = termo.replace(/\D/g, '');
        if (!termo || (/^[\d.\s-]+$/.test(termo) && cpf.length !== 11)) {
          status.textContent = 'Informe um nome ou um CPF com 11 dígitos.';
          return;
        }
        status.textContent = 'Buscando pessoas…';
        const buscaCpf = /^[\d.\s-]+$/.test(termo);
        const consulta = buscaCpf
          ? 'cpf=in.(' + cpf + ',' + cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') + ')'
          : 'nome=ilike.' + encodeURIComponent('*' + termo.replace(/[*%_]/g, '') + '*');
        resultados = await supabaseFetch('treinamento_pessoas?select=id,nome,cpf&limit=51&order=nome,id&' + consulta) || [];
        if (!resultados.length || resultados.length > 50) {
          status.textContent = resultados.length ? 'Refine a busca pelo nome ou informe o CPF.' : 'Nenhuma pessoa encontrada no cadastro.';
          return;
        }
        pessoas.append(new Option('Selecione a pessoa', ''));
        for (const pessoa of resultados) {
          const finalCpf = String(pessoa.cpf || '').replace(/\D/g, '').slice(-4);
          pessoas.append(new Option(pessoa.nome + (finalCpf ? ' · CPF final ' + finalCpf : ''), pessoa.id));
        }
        pessoas.parentElement.hidden = false;
        if (resultados.length === 1) {
          pessoas.value = resultados[0].id;
          await carregarDivergencias();
        } else {
          status.textContent = 'Selecione a pessoa para conferir as turmas.';
        }
      });
    };
    pessoas.onchange = () => executar(async () => {
      status.textContent = pessoas.value ? 'Conferindo turmas…' : 'Selecione a pessoa para conferir as turmas.';
      await carregarDivergencias();
    });
    atualizar.onclick = () => executar(async () => {
      const pessoa = pessoaSelecionada;
      const [cadastro] = await supabaseFetch('treinamento_pessoas?select=id,nome,cpf&id=eq.' + encodeURIComponent(pessoa.id)) || [];
      if (!cadastro || cadastro.nome !== pessoa.nome || cadastro.cpf !== pessoa.cpf) {
        throw new Error('O cadastro da pessoa foi alterado após a consulta.');
      }
      const ids = encodeURIComponent(divergencias.map(linha => linha.id).join(','));
      const vinculo = encodeURIComponent(await filtroPessoaNasTurmas(pessoa));
      const registros = await supabaseFetch(
        'treinamento_turma_participantes?id=in.(' + ids + ')&or=(' + vinculo + ')&select=turma_id',
        {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify({ nome: pessoa.nome })
        }
      ) || [];
      const totalTurmas = new Set(registros.map(linha => linha.turma_id)).size;
      const totalPrevisto = divergencias.length;
      divergencias = [];
      lista.replaceChildren();
      status.textContent = totalTurmas
        ? 'Nome atualizado em ' + totalTurmas + ' turma(s).' + (registros.length < totalPrevisto ? ' Faça uma nova busca para conferir as demais.' : '')
        : 'Nenhum registro atualizado. Confira as permissões de edição e faça uma nova busca.';
    });
    fechar.onclick = () => dialogo.close();
    dialogo.addEventListener('cancel', evento => { if (ocupado) evento.preventDefault(); });
    dialogo.addEventListener('close', () => dialogo.remove());
    document.body.append(dialogo);
    dialogo.showModal();
  }

  function abrirExclusaoLote(){
    document.getElementById('modalExclusaoLote')?.remove();
    const norm=v=>String(v||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
    const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const modal=document.createElement('div');modal.id='modalExclusaoLote';modal.className='modal';
    const anos=[...new Set(eventos.map(e=>String(e.data_inicio||'').slice(0,4)).filter(Boolean))].sort().reverse();
    modal.innerHTML='<div class="modal-box" style="width:min(760px,95vw)"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><h3>🗑️ Exclusão completa em lote</h3><button class="btn" id="exFechar" type="button">✕</button></div><p style="color:#a12828">Exclusão permanente de agendas, turmas, participantes da turma e históricos de documentos. Cadastros gerais serão preservados. Arquivos PDF já baixados no computador não são removidos.</p><div class="grid-form"><label>Cliente<input id="exCliente" type="search" list="exClientes" placeholder="Todos ou parte do nome"><datalist id="exClientes"></datalist></label><label>Ano<select id="exAno"><option value="">Todos os anos</option>'+anos.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></label></div><label style="display:flex;align-items:center;gap:8px"><input id="exTodos" type="checkbox" style="width:18px;height:18px"> Selecionar todos os resultados filtrados</label><div id="exItens" style="border:1px solid #dde6e3;border-radius:8px;max-height:35vh;overflow:auto;padding:10px"></div><p id="exContagem"></p><label>Para confirmar, digite EXCLUIR<input id="exConfirmar" autocomplete="off" placeholder="EXCLUIR"></label><p id="exStatus" role="status"></p><div class="acoes"><button class="btn" id="exCancelar">Cancelar</button><button class="btn" id="exExecutar" style="background:#a12828;border-color:#a12828;color:white" disabled>Excluir seleção definitivamente</button></div></div>';
    document.body.appendChild(modal);
    const $=id=>modal.querySelector('#'+id),selecionados=new Set(),itemAtual=new Map();
    for(const c of [...new Set(eventos.map(e=>e.empresa).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'))){const o=document.createElement('option');o.value=c;$('exClientes').appendChild(o);}
    const fechar=()=>modal.remove();
    function atualizarBotao(){const n=selecionados.size;$('exContagem').textContent=n+' agendamento(s) selecionado(s)';$('exExecutar').disabled=!n||$('exConfirmar').value.trim()!=='EXCLUIR';}
    function atualizarLista(){
      const filtro=norm($('exCliente').value),ano=$('exAno').value;
      const lista=eventos.filter(e=>e.id&&(!filtro||norm(e.empresa).includes(filtro))&&(!ano||String(e.data_inicio||'').startsWith(ano))).sort((a,b)=>String(a.data_inicio||'').localeCompare(String(b.data_inicio||'')));
      itemAtual.clear();for(const e of lista)itemAtual.set(String(e.id),e);
      $('exItens').innerHTML=lista.length?lista.map(e=>'<label style="display:flex;gap:9px;align-items:center;padding:7px;border-bottom:1px solid #edf1ef"><input type="checkbox" class="exItem" data-id="'+esc(e.id)+'" style="width:18px;height:18px" '+(selecionados.has(String(e.id))?'checked':'')+'><span><b>'+esc(e.empresa||'Cliente não informado')+'</b> • '+esc(e.treinamento||'Treinamento')+' • '+esc(String(e.data_inicio||'').slice(0,10))+'</span></label>').join(''):'Nenhum agendamento encontrado.';
      $('exItens').querySelectorAll('.exItem').forEach(el=>el.onchange=()=>{el.checked?selecionados.add(el.dataset.id):selecionados.delete(el.dataset.id);atualizarBotao();});
      $('exTodos').checked=lista.length>0&&lista.every(e=>selecionados.has(String(e.id)));
      atualizarBotao();
    }
    $('exCliente').oninput=atualizarLista;$('exAno').onchange=atualizarLista;
    $('exTodos').onchange=()=>{for(const id of itemAtual.keys())$('exTodos').checked?selecionados.add(id):selecionados.delete(id);atualizarLista();};
    $('exConfirmar').oninput=atualizarBotao;$('exFechar').onclick=fechar;$('exCancelar').onclick=fechar;
    $('exExecutar').onclick=async()=>{
      const ids=[...selecionados];if(!ids.length||$('exConfirmar').value.trim()!=='EXCLUIR')return;
      const presentes=new Set(eventos.map(e=>String(e.id)));if(ids.some(id=>!presentes.has(id)))return alert('A seleção mudou. Reabra a exclusão.');
      if(!confirm('Confirmar a exclusão DEFINITIVA de '+ids.length+' agenda(s) e todos os seus vínculos? Esta operação não pode ser desfeita.'))return;
      $('exExecutar').disabled=true;$('exStatus').textContent='Excluindo em transação no Supabase...';
      try{const resultado=await excluirIdsAgenda(ids);$('exStatus').textContent=resultado.agendas_excluidas+' agenda(s) excluída(s) com sucesso.';await carregarEventos();selecionados.clear();$('exConfirmar').value='';atualizarLista();}
      catch(e){$('exStatus').textContent='Exclusão não concluída: '+e.message+'. Confirme se a migração SQL foi aplicada.';$('exExecutar').disabled=false;}
    };
    atualizarLista();
  }
  function limparCPFAgenda(v){return String(v||'').replace(/\D/g,'');}
  function normalizarNomeAgenda(v){return String(v||'').trim().toUpperCase().replace(/\s+/g,' ');}
  function validarCPFAgenda(cpf){cpf=limparCPFAgenda(cpf);if(cpf.length!==11||/^(\d)\1{10}$/.test(cpf))return false;let s=0,r;for(let i=1;i<=9;i++)s+=parseInt(cpf.substring(i-1,i),10)*(11-i);r=(s*10)%11;if(r===10||r===11)r=0;if(r!==parseInt(cpf.substring(9,10),10))return false;s=0;for(let i=1;i<=10;i++)s+=parseInt(cpf.substring(i-1,i),10)*(12-i);r=(s*10)%11;if(r===10||r===11)r=0;return r===parseInt(cpf.substring(10,11),10);}
  function lerParticipantesAgenda(){const texto=document.getElementById('agParticipantes')?.value||'',linhas=texto.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),vistos=new Set(),lista=[],erros=[];linhas.forEach((linha,i)=>{const partes=linha.split(/[;\t,]/);if(partes.length<2){erros.push('Linha '+(i+1)+': formato inválido');return;}const nome=normalizarNomeAgenda(partes[0]),cpf=limparCPFAgenda(partes[1]);if(!nome||!validarCPFAgenda(cpf)){erros.push('Linha '+(i+1)+': nome ou CPF inválido');return;}if(vistos.has(cpf)){erros.push('Linha '+(i+1)+': CPF repetido');return;}vistos.add(cpf);lista.push({nome,cpf});});if(erros.length)throw new Error(erros.join(' | '));return lista;}
  async function criarTurmaDoAgendamento(agenda,dados,participantes){const instrutor=instrutores.find(x=>String(x.id)===String(dados.instrutor_id)),hab=instrutor?.formacao||instrutor?.especialidade||null,reg=instrutor?([instrutor.conselho,instrutor.uf_registro].filter(Boolean).join('/')+(instrutor.numero_registro?' - '+instrutor.numero_registro:'')):null,agora=new Date().toISOString(),codigo='T'+new Date().getFullYear()+String(Date.now()).slice(-5);const tr=await supabaseFetch('treinamento_turmas',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({codigo,agenda_id:agenda.id,empresa:dados.empresa,treinamento_id:dados.treinamento_id,treinamento:dados.treinamento,norma:dados.norma,carga_horaria:dados.carga_horaria,data_inicio:dados.data_inicio,data_fim:dados.data_fim,instrutor:dados.instrutor,habilitacao_instrutor:hab,registro_instrutor:reg,status:'Aberta',atualizado_em:agora})});const turma=tr?.[0];if(!turma?.id)throw new Error('Não foi possível criar a turma.');const linhas=participantes.map(p=>({turma_id:turma.id,pessoa_id:p.pessoaId,nome:p.nome,cpf:p.cpf}));await supabaseFetch('treinamento_turma_participantes',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify(linhas)});await supabaseFetch('treinamento_agenda?id=eq.'+encodeURIComponent(agenda.id),{method:'PATCH',body:JSON.stringify({id_turma:turma.id,etapa:2,atualizado_em:agora})});return turma;}
  async function salvar(){try{await window.FeriadosTreinamento.carregar();}catch(e){return alert(e.message);}calcularDataFinal();const empresa=empresas.find(x=>String(x.id)===document.getElementById('agEmpresa').value),treinamento=treinamentos.find(x=>String(x.id)===document.getElementById('agTreinamento').value),instrutor=instrutores.find(x=>String(x.id)===document.getElementById('agInstrutor').value);const dados={data_inicio:document.getElementById('agData').value,data_fim:document.getElementById('agDataFim').value,empresa:empresa?.nome||'',empresa_id:empresa?.id||null,treinamento:treinamento?.nome||'',treinamento_id:treinamento?.id||null,norma:treinamento?.norma||null,carga_horaria:Number(document.getElementById('agCarga').value||0)||null,instrutor:instrutor?.nome||'',instrutor_id:instrutor?.id||null,hora_inicio:'08:00:00',hora_fim:'17:00:00',observacao:null,atualizado_em:new Date().toISOString()};if(!dados.data_inicio||!dados.data_fim||!dados.empresa_id||!dados.treinamento_id||!dados.instrutor_id)return alert('Preencha data, empresa, treinamento e instrutor.');try{if(eventoEditando){await supabaseFetch('treinamento_agenda?'+filtroRegistroAgenda(eventoEditando),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(dados)});if(eventoEditando.id_turma){await supabaseFetch('treinamento_turmas?id=eq.'+encodeURIComponent(eventoEditando.id_turma),{method:'PATCH',body:JSON.stringify({empresa:dados.empresa,treinamento:dados.treinamento,treinamento_id:dados.treinamento_id,carga_horaria:dados.carga_horaria,data_inicio:dados.data_inicio,data_fim:dados.data_fim,instrutor:dados.instrutor,atualizado_em:dados.atualizado_em})});}}else{let participantes = lerParticipantesAgenda();
      if (participantes.length) {
        const cadastros = await window.ParticipantesTreinamento.localizarPorCpf(supabaseFetch, participantes);
        const divergencias = participantes.filter(p => {
          const cadastro = cadastros.get(p.cpf);
          return cadastro && window.ParticipantesTreinamento.nomeNormalizado(cadastro.nome) !== p.nome;
        });
        if (divergencias.length) {
          const nomes = divergencias.map(p => p.nome + ' → ' + cadastros.get(p.cpf).nome).join('\n');
          if (!confirm('Usar os nomes dos cadastros abaixo? Para corrigir um nome, cancele e edite o cadastro.\n\n' + nomes)) return;
        }
        participantes = await window.ParticipantesTreinamento.garantirCadastros(supabaseFetch, participantes);
      }
      dados.codigo='AG'+Date.now();dados.status='Agendado';dados.etapa=1;const resp=await supabaseFetch('treinamento_agenda',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(dados)});const agenda=resp?.[0];if(!agenda?.id)throw new Error('Agendamento foi salvo, mas não retornou o identificador.');if(participantes.length)await criarTurmaDoAgendamento(agenda,dados,participantes);}fecharModal();await carregarEventos();}catch(e){alert('Erro ao salvar: '+e.message);}}
  function criarBotaoCard(icone,titulo,handler,disabled=false){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=icone;b.title=titulo;b.disabled=disabled;Object.assign(b.style,{width:'24px',height:'24px',minWidth:'24px',padding:'0',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'12px',borderRadius:'7px',opacity:disabled?'.34':'1'});b.onclick=async e=>{e.preventDefault();e.stopPropagation();if(disabled)return;try{await handler();}catch(err){console.error('Erro na ação do card:',err);alert('Erro ao executar a ação: '+(err?.message||err));}};return b;}
  function abrirTurma(ev){window.TREINAMENTO_AGENDA_SELECIONADA={...ev};[...document.querySelectorAll('.menu-item')].find(x=>x.dataset.modulo==='Turmas')?.click();} function abrirLista(ev){window.abrirListaPresencaGithub?window.abrirListaPresencaGithub({...ev}):alert('Módulo de lista não carregado.');} function abrirCertificados(ev){window.abrirCertificadosGithub?window.abrirCertificadosGithub({...ev}):alert('Módulo de certificados não carregado.');} async function arquivar(ev){if(!window.arquivarTreinamentoGithub)return alert('Módulo de pasta não carregado.');try{await window.arquivarTreinamentoGithub({...ev});}catch(e){console.error('Erro ao abrir arquivamento:',e);alert('Não foi possível iniciar o arquivamento: '+(e?.message||e));}}
  async function abrirRelatorioVencimentos(ev){if(!window.gerarControleVencimentosClienteGithub)throw new Error('Módulo de vencimentos não carregado.');await window.gerarControleVencimentosClienteGithub({...ev});}
  function cardEvento(ev){const div=document.createElement('div');div.className='agenda-card';Object.assign(div.style,{position:'relative',width:'94%',maxWidth:'175px',marginLeft:'3px',padding:'5px 31px 5px 6px',minHeight:'76px',fontSize:'10px'});const instrutorCard=instrutores.find(i=>String(i.id)===String(ev.instrutor_id))||instrutores.find(i=>i.nome===ev.instrutor);const corInstrutor=instrutorCard?.cor_card;if(/^#[0-9a-fA-F]{6}$/.test(corInstrutor||'')){div.style.backgroundColor=corInstrutor;div.style.color='#17241c';}const cancelado=String(ev.status||'').toLowerCase()==='cancelado',etapa=Number(ev.etapa||1),possui=Boolean(ev.id_turma);const trCard=treinamentos.find(t=>String(t.id)===String(ev.treinamento_id));const nomeCard=trCard?.apelido||ev.treinamento||trCard?.nome||'';div.innerHTML=`<div class="etapa" style="color:#111827;font-weight:800;opacity:1;text-shadow:none;background:rgba(255,255,255,.88);border-radius:5px;padding:2px 5px;display:inline-block">${ev.empresa||''}</div><span style="font-weight:800">${nomeCard}</span><small style="display:block;color:#1f2937;font-weight:700;font-size:10px;opacity:1;text-shadow:none">${String(ev.instrutor||'').trim().split(/\s+/)[0]||''}</small><strong>${cancelado?'Cancelado':'Etapa '+etapa+'/4'}</strong>`;const fluxo=document.createElement('div');Object.assign(fluxo.style,{display:'flex',gap:'4px',marginTop:'4px'});fluxo.append(criarBotaoCard('👥',possui?'Abrir turma':'Criar turma',()=>abrirTurma(ev),cancelado),criarBotaoCard('✅','Lista de presença',()=>abrirLista(ev),cancelado||etapa<2),criarBotaoCard('📷','Salvar termos de imagem',()=>window.salvarTermoImagemGithub({...ev}),cancelado||etapa<2),criarBotaoCard('🏅','Certificados',()=>abrirCertificados(ev),cancelado||etapa<3),criarBotaoCard('📁','Gerar pasta do treinamento',()=>arquivar(ev),cancelado||etapa<3),criarBotaoCard('📊','Controle geral de vencimentos do cliente',()=>abrirRelatorioVencimentos(ev),false));const acoes=document.createElement('div');Object.assign(acoes.style,{position:'absolute',right:'4px',top:'4px',display:'flex',flexDirection:'column',gap:'3px'});acoes.append(criarBotaoCard('✏️','Editar',()=>abrirEdicao(ev),cancelado),criarBotaoCard('🗑️','Excluir',()=>excluirAgendamento(ev),false));div.append(fluxo,acoes);div.onclick=e=>e.stopPropagation();return div;}
  function eventosFiltrados(){return eventos.filter(e=>(!filtroConsultor||String(e.instrutor_id||'')===String(filtroConsultor)||e.instrutor===filtroConsultor)&&(!filtroCliente||String(e.empresa||'').toLocaleLowerCase('pt-BR').includes(String(filtroCliente).toLocaleLowerCase('pt-BR'))));}
  function preencherFiltrosAgenda(){const fc=document.getElementById('filtroConsultor'),fe=document.getElementById('filtroCliente');if(!fc||!fe)return;fc.innerHTML='<option value="">Todos os consultores</option>';instrutores.forEach(i=>{const o=document.createElement('option');o.value=i.id;o.textContent=i.nome;fc.appendChild(o);});fc.value=filtroConsultor;fe.value=filtroCliente;fc.onchange=()=>{filtroConsultor=fc.value;desenhar();};fe.oninput=()=>{filtroCliente=fe.value.trim();desenhar();};document.getElementById('limparFiltrosAgenda').onclick=()=>{filtroConsultor='';filtroCliente='';fc.value='';fe.value='';desenhar();};}
  function desenhar(){const grade=document.getElementById('gradeAgenda');if(!grade)return;grade.innerHTML='';document.getElementById('mesAno').textContent=nomesMeses[dataAtual.getMonth()]+' / '+dataAtual.getFullYear();const primeiro=new Date(dataAtual.getFullYear(),dataAtual.getMonth(),1),ultimo=new Date(dataAtual.getFullYear(),dataAtual.getMonth()+1,0);for(let i=0;i<primeiro.getDay();i++)grade.appendChild(document.createElement('div')).className='agenda-dia vazio';for(let d=1;d<=ultimo.getDate();d++){const data=iso(new Date(dataAtual.getFullYear(),dataAtual.getMonth(),d)),cel=document.createElement('div');cel.className='agenda-dia';cel.innerHTML=`<div class="agenda-numero">${d}</div>`;const nomeFeriado=window.FeriadosTreinamento?.nome(data);if(nomeFeriado){cel.style.background='#fff3cd';const aviso=document.createElement('small');aviso.textContent=nomeFeriado;cel.appendChild(aviso);}cel.onclick=()=>abrirModal(data);eventosFiltrados().filter(e=>{return window.FeriadosTreinamento?.diaUtil(criarDataLocal(data))&&e.data_inicio<=data&&e.data_fim>=data;}).forEach(e=>cel.appendChild(cardEvento(e)));grade.appendChild(cel);}}
  function abrirGeracaoLote(){
    document.getElementById('modalGeracaoLote')?.remove();
    const anos=[...new Set(eventos.map(e=>String(e.data_inicio||'').slice(0,4)).filter(Boolean))].sort((a,b)=>b.localeCompare(a));
    const clientes=[...new Set(eventos.map(e=>e.empresa).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    const modal=document.createElement('div');modal.id='modalGeracaoLote';modal.className='modal';
    modal.innerHTML=`<div class="modal-box" style="width:min(720px,94vw)"><div style="display:flex;justify-content:space-between;align-items:center"><h3>⚡ Geração em lote</h3><button class="btn secundario" id="fecharGeracaoLote">✕</button></div>
      <div class="grid-2" style="margin-top:12px"><label>Cliente<div style="position:relative"><input id="loteCliente" autocomplete="off" placeholder="Digite qualquer parte do nome"><div id="loteClienteSugestoes" style="display:none;position:absolute;z-index:30;left:0;right:0;top:100%;max-height:220px;overflow:auto;background:#fff;border:1px solid #ccd5d1;border-radius:0 0 8px 8px;box-shadow:0 5px 14px rgba(0,0,0,.10)"></div></div></label><label>Ano<select id="loteAno"><option value="">Selecione...</option>${anos.map(x=>'<option>'+x+'</option>').join('')}</select></label></div>
      <div class="grid-2" style="margin-top:8px">
        <label>Nome do participante<input id="loteNome" placeholder="Digite qualquer parte do nome"></label>
        <label>CPF do participante<input id="loteCpf" type="text" inputmode="numeric" placeholder="Digite o CPF completo"></label>
      </div>
      <div style="display:flex;gap:22px;margin:14px 0"><label style="display:flex;gap:7px;align-items:center"><input type="checkbox" id="loteLista" checked style="width:18px;height:18px"> Lista de Presença</label><label style="display:flex;gap:7px;align-items:center"><input type="checkbox" id="loteCert" checked style="width:18px;height:18px"> Certificados</label></div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin:8px 0"><label style="display:flex;align-items:center;gap:7px"><input type="checkbox" id="loteSelecionarTodos" style="width:18px;height:18px"> Selecionar todos os treinamentos filtrados</label><label style="display:flex;align-items:center;gap:7px"><input type="checkbox" id="loteAvancarFase" style="width:18px;height:18px"> Avançar para fase 4/4 após gerar</label></div><div id="loteTreinamentos" style="border:1px solid #dde6e3;border-radius:10px;padding:10px;max-height:42vh;overflow:auto"><span style="color:#6c757d">Selecione cliente e ano.</span></div>
      <div id="loteStatus" style="margin-top:10px;font-size:13px"></div>
      <div class="acoes"><button class="btn primario" id="gerarLote" disabled>⚡ Gerar</button></div></div>`;
    document.body.appendChild(modal);
    const fechar=()=>modal.remove(),cliente=modal.querySelector('#loteCliente'),ano=modal.querySelector('#loteAno'),area=modal.querySelector('#loteTreinamentos'),btn=modal.querySelector('#gerarLote');
    const nomeParticipante = modal.querySelector('#loteNome');
    const cpfParticipante = modal.querySelector('#loteCpf');
    const todos = modal.querySelector('#loteSelecionarTodos');
    const sugestoes = modal.querySelector('#loteClienteSugestoes');
    const norm = v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const avancarFaseCampo = modal.querySelector('#loteAvancarFase');
    function filtroParticipante() {
      const nome = norm(nomeParticipante.value);
      const cpf = limparCPFAgenda(cpfParticipante.value);
      return {
        cpfIncompleto: Boolean(cpfParticipante.value.trim()) && cpf.length !== 11,
        filtrar: nome || cpf ? pessoa => (!nome || norm(pessoa.nome).includes(nome))
          && (!cpf || limparCPFAgenda(pessoa.cpf) === cpf) : null
      };
    }
    let revisao = 0;
    let consultaAtual;

    function participantesDasTurmas(lista) {
      const turmas = [...new Set(lista.map(e => String(e.id_turma)))].sort();
      const chave = turmas.join(',');
      if (consultaAtual?.chave === chave) return consultaAtual.dados;
      const dados = (async () => {
        const participantes = [];
        for (let i = 0; i < turmas.length; i += 80) {
          const ids = encodeURIComponent(turmas.slice(i, i + 80).join(','));
          const filtro = 'select=turma_id,nome,cpf,pessoa_id&order=turma_id,cpf&turma_id=in.(' + ids + ')';
          let offset = 0;
          while (true) {
            const pagina = await window.ParticipantesTreinamento.carregar(supabaseFetch, filtro + '&limit=500&offset=' + offset);
            if (!pagina.length) break;
            participantes.push(...pagina);
            offset += pagina.length;
          }
        }
        return participantes;
      })().catch(erro => {
        if (consultaAtual?.dados === dados) consultaAtual = null;
        throw erro;
      });
      consultaAtual = { chave, dados };
      return dados;
    }

    async function atualizar() {
      const busca = ++revisao;
      const qCliente = norm(cliente.value);
      const { filtrar, cpfIncompleto } = filtroParticipante();
      avancarFaseCampo.disabled = Boolean(filtrar || cpfIncompleto);
      if (avancarFaseCampo.disabled) avancarFaseCampo.checked = false;
      let lista = eventos.filter(e => (!qCliente || norm(e.empresa).includes(qCliente))
        && String(e.data_inicio || '').startsWith(ano.value) && e.id_turma && norm(e.status) !== 'cancelado');
      todos.checked = todos.indeterminate = false;
      todos.disabled = btn.disabled = true;
      if (cpfIncompleto) {
        area.replaceChildren();
        area.textContent = 'Informe os 11 dígitos do CPF.';
        return;
      }
      if (filtrar && lista.length) {
        area.textContent = 'Buscando treinamentos pelo participante...';
        try {
          const participantes = await participantesDasTurmas(lista);
          if (busca !== revisao || !modal.isConnected) return;
          const turmas = new Set(participantes.filter(filtrar).map(p => String(p.turma_id)));
          lista = lista.filter(e => turmas.has(String(e.id_turma)));
        } catch (erro) {
          if (busca === revisao && modal.isConnected) area.textContent = 'Erro ao buscar participantes: ' + erro.message;
          return;
        }
      }
      area.replaceChildren();
      if (!lista.length) {
        area.textContent = 'Nenhum treinamento disponível para este filtro.';
        return;
      }
      const itens = lista.map(e => {
        const tr = treinamentos.find(t => String(t.id) === String(e.treinamento_id));
        const label = document.createElement('label');
        label.style.cssText = 'display:flex;align-items:center;gap:9px;padding:8px;border-bottom:1px solid #eef1f0';
        const caixa = document.createElement('input');
        caixa.type = 'checkbox';
        caixa.className = 'loteItem';
        caixa.dataset.id = e.id;
        caixa.style.cssText = 'width:18px;height:18px';
        const nome = document.createElement('span');
        nome.textContent = tr?.apelido || e.treinamento || tr?.nome || 'Treinamento';
        label.append(caixa, nome);
        area.append(label);
        return caixa;
      });
      todos.disabled = false;
      for (const item of itens) {
        item.onchange = () => {
          const marcados = itens.filter(x => x.checked).length;
          todos.checked = marcados === itens.length;
          todos.indeterminate = marcados > 0 && marcados < itens.length;
          btn.disabled = !marcados;
        };
      }
    }
    const atualizarSugestoes=()=>{
      const q=norm(cliente.value);
      if(!q){sugestoes.style.display='none';sugestoes.innerHTML='';atualizar();return;}
      const encontrados=clientes.filter(x=>norm(x).includes(q)).slice(0,30);
      sugestoes.innerHTML=encontrados.length?encontrados.map(x=>'<button type="button" class="loteClienteOpcao" data-nome="'+String(x).replace(/"/g,'&quot;')+'" style="display:block;width:100%;padding:8px 10px;border:0;border-bottom:1px solid #edf1ef;background:#fff;text-align:left;cursor:pointer">'+x+'</button>').join(''):'<div style="padding:8px 10px;color:#7b8580">Nenhum cliente encontrado</div>';
      sugestoes.style.display='block';
      sugestoes.querySelectorAll('.loteClienteOpcao').forEach(b=>b.onclick=()=>{cliente.value=b.dataset.nome;sugestoes.style.display='none';atualizar();});
      atualizar();
    };
    modal.querySelector('#loteSelecionarTodos').onchange=e=>{modal.querySelectorAll('.loteItem').forEach(c=>c.checked=e.target.checked);btn.disabled=!modal.querySelector('.loteItem:checked');};
    nomeParticipante.oninput = cpfParticipante.oninput = atualizar;
    cliente.oninput=atualizarSugestoes;cliente.onchange=atualizar;ano.onchange=atualizar;modal.querySelector('#fecharGeracaoLote').onclick=fechar;
    btn.onclick=async()=>{
      const { filtrar, cpfIncompleto } = filtroParticipante();
      if (cpfIncompleto) return alert('Informe os 11 dígitos do CPF.');
      const op={lista:modal.querySelector('#loteLista').checked,certificados:modal.querySelector('#loteCert').checked};
      const avancarFase = !filtrar && avancarFaseCampo.checked;
      if(!op.lista&&!op.certificados)return alert('Marque Lista de Presença, Certificados ou ambos.');
      const ids=[...modal.querySelectorAll('.loteItem:checked')].map(c=>c.dataset.id),selecionados=ids.map(id=>eventos.find(e=>String(e.id)===String(id))).filter(Boolean);
      if(!selecionados.length)return;
      if(!window.showDirectoryPicker)return alert('Seu navegador não permite selecionar pastas. Use Chrome ou Edge atualizado.');
      if(!window.gerarTreinamentoLoteGithub)return alert('Módulo de geração não carregado.');
      let raiz;
      try {
        raiz = await window.showDirectoryPicker({mode:'readwrite'});
        if (filtrar) {
          const momento = new Date().toISOString().replace(/[:.]/g, '-');
          raiz = await raiz.getDirectoryHandle('Geração por participante - ' + momento, { create: true });
        }
      } catch (e) {
        if (e?.name !== 'AbortError') alert('Não foi possível abrir a pasta: ' + e.message);
        return;
      }
      btn.disabled=true;cliente.disabled=ano.disabled=nomeParticipante.disabled=cpfParticipante.disabled=true;const status=modal.querySelector('#loteStatus');let erros=[],gerados=[],listasTermos=[];
      for(let i=0;i<selecionados.length;i++){const ev=selecionados[i],tr=treinamentos.find(t=>String(t.id)===String(ev.treinamento_id)),nome=tr?.apelido||ev.treinamento||'Treinamento';try{const lista=await window.gerarTreinamentoLoteGithub(ev,raiz,{...op,termoImagem:false,filtrarParticipante:filtrar},msg=>{status.innerHTML='<strong>'+(i+1)+' de '+selecionados.length+' - '+nome+'</strong><br>'+msg;});gerados.push(ev);if(lista)listasTermos.push({ev,lista});}catch(e){erros.push(nome+': '+e.message);}}
      if(op.lista&&listasTermos.length){try{status.textContent='Gerando termos de uso de imagem...';await window.gerarTermosImagemLoteGithub(listasTermos,raiz);}catch(e){erros.push('Termos de imagem: '+e.message);}}
      const clientes=[...new Map(selecionados.map(e=>[String(e.empresa_id||e.empresa||'').trim().toLowerCase(),e])).values()];
      if(!filtrar)for(const evCliente of clientes){try{status.textContent='Gerando controle de vencimentos de '+evCliente.empresa+'...';const destino=clientes.length>1?await raiz.getDirectoryHandle(String(evCliente.empresa||'Cliente').replace(/[<>:"/\\|?*\x00-\x1F]/g,' ').trim()||'Cliente',{create:true}):raiz;await window.gerarControleVencimentosClienteGithub(evCliente,destino,{silencioso:true});}catch(e){erros.push('Vencimentos - '+evCliente.empresa+': '+e.message);}}
      if(avancarFase){for(const ev of gerados){try{await supabaseFetch('treinamento_agenda?id=eq.'+encodeURIComponent(ev.id),{method:'PATCH',body:JSON.stringify({etapa:4,atualizado_em:new Date().toISOString()})});ev.etapa=4;}catch(e){erros.push('Fase 4/4 - '+(ev.treinamento||ev.id)+': '+e.message);}}desenhar();}
      cliente.disabled=ano.disabled=nomeParticipante.disabled=cpfParticipante.disabled=false;btn.disabled=false;status.innerHTML=erros.length?'<strong>Concluído com '+erros.length+' erro(s).</strong><br>'+erros.join('<br>'):'<strong>Concluído.</strong> '+selecionados.length+' treinamento(s) processado(s).';
    };
  }
  function configurarAtalhoGeracaoLote(){
    if(window.__atalhoGeracaoLote)return;window.__atalhoGeracaoLote=true;
    document.addEventListener('keydown',e=>{if(!document.getElementById('gradeAgenda')||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName))return;if((e.ctrlKey||e.metaKey)&&String(e.key).toLowerCase()==='g'){e.preventDefault();abrirGeracaoLote();}if((e.ctrlKey||e.metaKey)&&e.key==='Delete'){e.preventDefault();abrirExclusaoLote();}});
  }
  window.addEventListener('feriadosAtualizados',async()=>{if(!document.getElementById('gradeAgenda'))return;try{await carregarEventos();calcularDataFinal();}catch(e){document.getElementById('avisoAgenda').textContent='Erro ao atualizar datas: '+e.message;}});
  window.renderAgendaGithub=async function(){configurarAtalhoGeracaoLote();const area=document.getElementById('conteudoPrincipal');area.innerHTML=htmlAgenda();document.getElementById('abrirExclusaoLote').onclick=abrirExclusaoLote;document.getElementById('abrirCorrecaoNome').onclick=abrirCorrecaoNome;document.getElementById('abrirParticipanteLote').onclick=abrirParticipanteLote;document.getElementById('mesAnterior').onclick=()=>{dataAtual.setMonth(dataAtual.getMonth()-1);desenhar();};document.getElementById('mesSeguinte').onclick=()=>{dataAtual.setMonth(dataAtual.getMonth()+1);desenhar();};document.getElementById('fecharAgenda').onclick=fecharModal;document.getElementById('salvarAgenda').onclick=salvar;document.getElementById('agData').onchange=calcularDataFinal;document.getElementById('agTreinamento').onchange=preencherDadosTreinamento;desenhar();if(!configurado())return;try{await Promise.all([carregarTreinamentos(),carregarCadastros(),window.FeriadosTreinamento.carregar()]);preencherSelect('agTreinamento',treinamentos,'nome');prepararBuscaEmpresas();atualizarInstrutores();preencherFiltrosAgenda();await carregarEventos();}catch(e){document.getElementById('avisoAgenda').textContent='Erro ao carregar dados: '+e.message;}};
})();

