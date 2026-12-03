(() => {
  function cfg(){return window.SUPABASE_CONFIG||{};}
  function configurado(){return Boolean(cfg().url&&cfg().anonKey);}
  async function supabaseFetch(path,options={}){if(!configurado())throw new Error('Supabase ainda não configurado.');const base=cfg().url.replace(/\/$/,'');const r=await fetch(base+'/rest/v1/'+path,{...options,headers:{apikey:cfg().anonKey,Authorization:'Bearer '+cfg().anonKey,'Content-Type':'application/json',Accept:'application/json',...(options.headers||{})}});const t=await r.text();if(!r.ok)throw new Error(t||('HTTP '+r.status));return t?JSON.parse(t):null;}
  function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function cpf(v){const d=String(v||'').replace(/\D/g,'').slice(0,11);return d.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2');}
  function cpfValido(v){const d=String(v||'').replace(/\D/g,'');if(d.length!==11||/^(\d)\1{10}$/.test(d))return false;let s=0;for(let i=0;i<9;i++)s+=Number(d[i])*(10-i);let x=(s*10)%11;if(x===10)x=0;if(x!==Number(d[9]))return false;s=0;for(let i=0;i<10;i++)s+=Number(d[i])*(11-i);x=(s*10)%11;if(x===10)x=0;return x===Number(d[10]);}
  let pessoaEditando=null;let consultaSeq=0;
  async function carregarInstrutor(pessoaId){const r=await supabaseFetch('treinamento_instrutores?pessoa_id=eq.'+encodeURIComponent(pessoaId)+'&select=*&limit=1');return r?.[0]||null;}
  function cards(){return `<div class="card"><span class="status">Central de cadastros</span><h2 style="margin:12px 0 18px">🗂️ Cadastros</h2><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px"><button class="card btn" id="cardPessoas" style="margin:0;padding:22px;text-align:left"><strong style="font-size:17px">👤 Pessoas</strong><div style="font-size:12px;color:#6c757d;margin-top:6px">Participantes e instrutores</div></button><button class="card btn" style="margin:0;padding:22px;text-align:left;opacity:.55" disabled><strong style="font-size:17px">🏢 Empresas</strong><div style="font-size:12px;color:#6c757d;margin-top:6px">Próxima etapa</div></button><button class="card btn" style="margin:0;padding:22px;text-align:left;opacity:.55" disabled><strong style="font-size:17px">📚 Treinamentos</strong><div style="font-size:12px;color:#6c757d;margin-top:6px">Próxima etapa</div></button><button class="card btn" id="cardFeriados" type="button" style="margin:0;padding:22px;text-align:left"><strong style="font-size:17px">📅 Feriados</strong><div style="font-size:12px;color:#6c757d;margin-top:6px">Datas sem treinamento</div></button></div></div>`;}
  function telaPessoas(){return `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div><button class="btn" id="voltarCadastros">← Cadastros</button><h2 style="margin:16px 0 0">👤 Pessoas</h2></div><button type="button" class="btn" id="buscarPessoaF2" aria-keyshortcuts="F2">Buscar pessoas (F2)</button></div><p style="color:#6c757d">Digite o CPF. Ao completar os 11 dígitos, o sistema verifica automaticamente se a pessoa já está cadastrada.</p><label style="max-width:360px">CPF<input id="cpfEntrada" inputmode="numeric" autocomplete="off" placeholder="000.000.000-00"></label><div id="statusCpf" class="aviso"></div><div id="formPessoa" style="display:none;margin-top:18px;padding-top:18px;border-top:1px solid #dde6e3"><h3 id="tituloPessoa">Nova pessoa</h3><div class="grid-form"><label>Nome *<input id="pNome"></label><label>CPF<input id="pCpf" disabled></label><label>Telefone<input id="pTelefone"></label><label>E-mail<input id="pEmail" type="email"></label><label>Data de nascimento<input id="pNascimento" type="date"></label><label>Gênero<select id="pGenero"><option value="">Selecione</option><option value="Feminino">Feminino</option><option value="Masculino">Masculino</option><option value="Outro">Outro</option><option value="Prefere não informar">Prefere não informar</option></select></label><label class="full" style="display:flex;align-items:center;gap:8px"><input id="pInstrutor" type="checkbox" style="width:auto;margin:0"> Esta pessoa também é instrutor</label></div><div id="dadosInstrutor" style="display:none;margin-top:12px;padding-top:12px;border-top:1px solid #dde6e3"><h4 style="margin:0 0 10px">Dados do instrutor</h4><div class="grid-form"><label>Cor do card na agenda<input id="pCorCard" type="color" value="#b7dfc6" style="height:42px;cursor:pointer"></label><label>Conselho<input id="pConselho" placeholder="CREA, CRM, CRQ..."></label><label>Nº do registro<input id="pRegistro"></label><label>UF do registro<input id="pUf" maxlength="2"></label><label>Formação / Habilitação<input id="pFormacao"></label><label class="full">Especialidade<input id="pEspecialidade"></label><div class="full" style="padding:12px;border:1px solid #dde6e3;border-radius:9px"><strong>Habilitações específicas para treinamentos</strong><div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:10px"><label style="display:flex;align-items:center;gap:6px;margin:0"><input id="pHabNr33" type="checkbox" style="width:auto;margin:0"> NR-33 – Espaço Confinado</label><label style="display:flex;align-items:center;gap:6px;margin:0"><input id="pHabNr35" type="checkbox" style="width:auto;margin:0"> NR-35 – Trabalho em Altura</label><label style="display:flex;align-items:center;gap:6px;margin:0"><input id="pHabIt12" type="checkbox" style="width:auto;margin:0"> IT-12 – Brigada de Incêndio Orgânica</label></div></div><label class="full">Assinatura - URL pública<input id="pAssinatura" type="url" placeholder="https://..."><small style="display:block;margin-top:5px;color:#6c757d;font-weight:normal">A assinatura fica vinculada a esta pessoa e será usada nos certificados das turmas em que ela for instrutor.</small></label><div id="previewAssinatura" class="full"></div></div></div><div id="avisoPessoa" class="aviso"></div><div class="acoes"><button class="btn secundario" id="limparPessoa">Limpar</button><button class="btn primario" id="salvarPessoa">Salvar</button></div></div></div>`;}
  function alternarInstrutor(){document.getElementById('dadosInstrutor').style.display=document.getElementById('pInstrutor').checked?'block':'none';}
  function previewAssinatura(){const box=document.getElementById('previewAssinatura');const url=document.getElementById('pAssinatura').value.trim();box.innerHTML=url?`<div style="font-size:12px;color:#6c757d;margin-bottom:5px">Prévia da assinatura</div><img src="${esc(url)}" style="max-width:220px;max-height:90px;object-fit:contain;border:1px solid #dde6e3;border-radius:8px;padding:6px;background:#fff" onerror="this.style.display='none'">`:'';}
  function limparFormulario(manterCpf=false){++consultaSeq;pessoaEditando=null;document.getElementById('pCpf').disabled=true;['pNome','pTelefone','pEmail','pNascimento','pGenero','pConselho','pRegistro','pUf','pFormacao','pEspecialidade','pAssinatura'].forEach(id=>{const e=document.getElementById(id);if(e)e.value='';});['pHabNr33','pHabNr35','pHabIt12'].forEach(id=>{const e=document.getElementById(id);if(e)e.checked=false;});const cor=document.getElementById('pCorCard');if(cor)cor.value='#b7dfc6';const chk=document.getElementById('pInstrutor');if(chk)chk.checked=false;const di=document.getElementById('dadosInstrutor');if(di)di.style.display='none';const pa=document.getElementById('previewAssinatura');if(pa)pa.innerHTML='';const av=document.getElementById('avisoPessoa');if(av)av.textContent='';if(!manterCpf){document.getElementById('cpfEntrada').value='';document.getElementById('pCpf').value='';document.getElementById('formPessoa').style.display='none';document.getElementById('statusCpf').textContent='';} }
  async function preencherPessoa(p){pessoaEditando=p;document.getElementById('tituloPessoa').textContent='Editar pessoa';document.getElementById('pNome').value=p.nome||'';document.getElementById('pCpf').value=cpf(p.cpf);document.getElementById('pCpf').disabled=false;document.getElementById('pTelefone').value=p.telefone||'';document.getElementById('pEmail').value=p.email||'';document.getElementById('pNascimento').value=p.data_nascimento||'';document.getElementById('pGenero').value=p.genero||'';document.getElementById('pInstrutor').checked=Boolean(p.instrutor);alternarInstrutor();if(p.instrutor){try{const i=await carregarInstrutor(p.id);if(pessoaEditando!==p||!document.getElementById('pCpf'))return;if(i){document.getElementById('pCorCard').value=/^#[0-9a-fA-F]{6}$/.test(i.cor_card||'')?i.cor_card:'#b7dfc6';document.getElementById('pConselho').value=i.conselho||'';document.getElementById('pRegistro').value=i.numero_registro||'';document.getElementById('pUf').value=i.uf_registro||'';document.getElementById('pFormacao').value=i.formacao||'';document.getElementById('pEspecialidade').value=i.especialidade||'';document.getElementById('pHabNr33').checked=Boolean(i.habilitado_nr33);document.getElementById('pHabNr35').checked=Boolean(i.habilitado_nr35);document.getElementById('pHabIt12').checked=Boolean(i.habilitado_it12);document.getElementById('pAssinatura').value=i.assinatura_path||'';previewAssinatura();}}catch(e){if(pessoaEditando===p&&document.getElementById('avisoPessoa'))document.getElementById('avisoPessoa').textContent='Não foi possível carregar os dados do instrutor.';}}}
  async function consultarCpf(){const entrada=document.getElementById('cpfEntrada');const status=document.getElementById('statusCpf');const form=document.getElementById('formPessoa');const d=entrada.value.replace(/\D/g,'');entrada.value=cpf(d);const minhaSeq=++consultaSeq;if(d.length<11){form.style.display='none';status.textContent=d.length?'Complete os 11 dígitos do CPF.':'';return;}if(!cpfValido(d)){form.style.display='none';status.textContent='CPF inválido. Confira os números informados.';return;}status.textContent='Verificando CPF...';try{const r=await supabaseFetch('treinamento_pessoas?cpf=eq.'+encodeURIComponent(d)+'&select=id,nome,cpf,telefone,email,data_nascimento,genero,instrutor,ativo&limit=1');if(minhaSeq!==consultaSeq)return;limparFormulario(true);document.getElementById('pCpf').value=cpf(d);form.style.display='block';if(r?.[0]){status.textContent='CPF já cadastrado. Cadastro carregado para edição.';await preencherPessoa(r[0]);}else{status.textContent='CPF não cadastrado. Preencha os dados para criar a pessoa.';document.getElementById('tituloPessoa').textContent='Nova pessoa';document.getElementById('pNome').focus();}}catch(e){if(minhaSeq!==consultaSeq)return;form.style.display='none';status.textContent='Não foi possível verificar o CPF: '+e.message;}}
  async function salvar(){const nome=document.getElementById('pNome').value.trim();const cpfLimpo=document.getElementById('pCpf').value.replace(/\D/g,'');const isInstrutor=document.getElementById('pInstrutor').checked;const cpfAnterior=String(pessoaEditando?.cpf??'').replace(/\D/g,'');if((!pessoaEditando||cpfLimpo!==cpfAnterior)&&!cpfValido(cpfLimpo)){document.getElementById('avisoPessoa').textContent='CPF inválido. Confira os números informados.';return;}if(!nome){document.getElementById('avisoPessoa').textContent='Informe o nome.';return;}const dados={nome,...(!pessoaEditando||cpfLimpo!==cpfAnterior?{cpf:cpfLimpo}:{}),telefone:document.getElementById('pTelefone').value.trim()||null,email:document.getElementById('pEmail').value.trim()||null,data_nascimento:document.getElementById('pNascimento').value||null,genero:document.getElementById('pGenero').value||null,instrutor:isInstrutor,ativo:pessoaEditando?.ativo??true,atualizado_em:new Date().toISOString()};try{let retorno;if(pessoaEditando){retorno=await supabaseFetch('treinamento_pessoas?id=eq.'+encodeURIComponent(pessoaEditando.id),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(dados)});}else{retorno=await supabaseFetch('treinamento_pessoas',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(dados)});}const pessoa=retorno?.[0]||pessoaEditando;if(isInstrutor&&pessoa?.id){const instrutor={pessoa_id:pessoa.id,cor_card:document.getElementById('pCorCard').value,conselho:document.getElementById('pConselho').value.trim()||null,numero_registro:document.getElementById('pRegistro').value.trim()||null,uf_registro:document.getElementById('pUf').value.trim().toUpperCase()||null,formacao:document.getElementById('pFormacao').value.trim()||null,especialidade:document.getElementById('pEspecialidade').value.trim()||null,habilitado_nr33:document.getElementById('pHabNr33').checked,habilitado_nr35:document.getElementById('pHabNr35').checked,habilitado_it12:document.getElementById('pHabIt12').checked,assinatura_path:document.getElementById('pAssinatura').value.trim()||null,ativo:true,atualizado_em:new Date().toISOString()};const existente=await carregarInstrutor(pessoa.id);if(existente)await supabaseFetch('treinamento_instrutores?id=eq.'+encodeURIComponent(existente.id),{method:'PATCH',body:JSON.stringify(instrutor)});else await supabaseFetch('treinamento_instrutores',{method:'POST',body:JSON.stringify(instrutor)});}document.getElementById('avisoPessoa').textContent=pessoaEditando?'Cadastro atualizado com sucesso.':'Pessoa cadastrada com sucesso.';pessoaEditando=pessoa;document.getElementById('cpfEntrada').value=cpf(pessoa?.cpf??cpfLimpo);}catch(e){const msg=String(e.message||'');document.getElementById('avisoPessoa').textContent=msg.includes('23505')&&msg.toLowerCase().includes('cpf')?'Este CPF já pertence a outra pessoa cadastrada.':'Erro ao salvar: '+msg;}}
  async function abrirBuscaPessoas() {
    if (document.getElementById('listaPessoasF2')) return;
    const entradaCpf = document.getElementById('cpfEntrada');
    const dialogo = document.createElement('dialog');
    dialogo.id = 'listaPessoasF2';
    dialogo.className = 'modal-box';
    dialogo.style.cssText = 'width:min(620px,94vw);max-height:85vh;border:1px solid #ddd;border-radius:12px';
    dialogo.setAttribute('aria-labelledby', 'tituloListaPessoas');
    dialogo.innerHTML = `
      <h3 id="tituloListaPessoas">Buscar pessoas</h3>
      <label>Nome ou CPF<input type="search" autocomplete="off" autofocus></label>
      <p role="status">Carregando pessoas…</p>
      <ul style="padding:0;list-style:none;max-height:45vh;overflow:auto"></ul>
      <div class="acoes">
        <button type="button" class="btn" data-mais hidden>Mostrar mais</button>
        <button type="button" class="btn" data-fechar>Fechar</button>
      </div>`;
    const busca = dialogo.querySelector('input');
    const lista = dialogo.querySelector('ul');
    const status = dialogo.querySelector('[role=status]');
    const mais = dialogo.querySelector('[data-mais]');
    const pessoas = [];
    const tamanhoPagina = 100;
    let limite = tamanhoPagina;
    let selecionando = false;
    const normalizar = valor => String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const digitos = valor => String(valor ?? '').replace(/\D/g, '');

    async function selecionar(pessoa) {
      if (selecionando) return;
      selecionando = true;
      status.textContent = 'Carregando cadastro…';
      try {
        const [cadastro] = await supabaseFetch(
          'treinamento_pessoas?select=id,nome,cpf,telefone,email,data_nascimento,genero,instrutor,ativo&id=eq.'
          + encodeURIComponent(pessoa.id)
        ) || [];
        if (!dialogo.open || document.getElementById('cpfEntrada') !== entradaCpf) return;
        if (!cadastro) throw new Error('Cadastro indisponível.');
        limparFormulario();
        entradaCpf.value = cpf(cadastro.cpf);
        document.getElementById('statusCpf').textContent = 'Cadastro carregado para edição. Você pode corrigir o CPF no formulário.';
        document.getElementById('formPessoa').style.display = 'block';
        dialogo.close();
        await preencherPessoa(cadastro);
        if (pessoaEditando === cadastro) document.getElementById('pNome')?.focus();
      } catch {
        status.textContent = 'Não foi possível carregar o cadastro. Tente novamente.';
      } finally {
        selecionando = false;
      }
    }

    function renderizar() {
      const termo = busca.value.trim();
      const porCpf = /^[\d.\s-]+$/.test(termo);
      const filtradas = pessoas.filter(pessoa => porCpf
        ? Boolean(digitos(termo)) && digitos(pessoa.cpf).includes(digitos(termo))
        : normalizar(pessoa.nome).includes(normalizar(termo)));
      lista.replaceChildren();
      for (const pessoa of filtradas.slice(0, limite)) {
        const item = document.createElement('li');
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'btn';
        botao.style.cssText = 'width:100%;text-align:left;margin-bottom:4px';
        botao.textContent = pessoa.nome + (pessoa.cpf ? ' · CPF ' + cpf(pessoa.cpf) : ' · Sem CPF');
        botao.onclick = () => selecionar(pessoa);
        item.append(botao);
        lista.append(item);
      }
      mais.hidden = filtradas.length <= limite;
      status.textContent = filtradas.length ? filtradas.length + ' pessoa(s) encontrada(s).' : 'Nenhuma pessoa encontrada.';
    }

    busca.oninput = () => { limite = tamanhoPagina; renderizar(); };
    mais.onclick = () => { limite += tamanhoPagina; renderizar(); };
    dialogo.querySelector('[data-fechar]').onclick = () => dialogo.close();
    dialogo.addEventListener('close', () => dialogo.remove());
    busca.disabled = true;
    document.body.append(dialogo);
    dialogo.showModal();
    try {
      for (let offset = 0; dialogo.open;) {
        const pagina = await supabaseFetch('treinamento_pessoas?select=id,nome,cpf&order=nome.asc,id.asc&limit=500&offset=' + offset) || [];
        if (!pagina.length) break;
        pessoas.push(...pagina);
        offset += pagina.length;
      }
      if (!dialogo.open) return;
      renderizar();
      busca.disabled = false;
      busca.focus();
    } catch {
      status.textContent = 'Não foi possível carregar a lista de pessoas. Feche e tente novamente.';
    }
  }

  document.addEventListener('keydown', evento => {
    const botao = document.getElementById('buscarPessoaF2');
    if (evento.key !== 'F2' || !botao || evento.defaultPrevented) return;
    evento.preventDefault();
    if (!evento.repeat) abrirBuscaPessoas();
  });

  function abrirPessoas(){const area=document.getElementById('conteudoPrincipal');area.innerHTML=telaPessoas();document.getElementById('voltarCadastros').onclick=()=>window.renderCadastrosGithub();document.getElementById('cpfEntrada').oninput=consultarCpf;document.getElementById('pCpf').oninput=e=>{e.target.value=cpf(e.target.value);};document.getElementById('buscarPessoaF2').onclick=abrirBuscaPessoas;document.getElementById('limparPessoa').onclick=()=>limparFormulario(false);document.getElementById('salvarPessoa').onclick=salvar;document.getElementById('pInstrutor').onchange=alternarInstrutor;document.getElementById('pAssinatura').oninput=previewAssinatura;document.getElementById('cpfEntrada').focus();}
  window.renderPessoasGithub=abrirPessoas;
  window.renderCadastrosGithub=async function(){const area=document.getElementById('conteudoPrincipal');if(!configurado()){area.innerHTML='<div class="card"><h2>🗂️ Cadastros</h2><div class="aviso">Supabase não configurado.</div></div>';return;}area.innerHTML=cards();document.getElementById('cardPessoas').onclick=abrirPessoas;document.getElementById('cardFeriados').onclick=()=>window.FeriadosTreinamento.abrirCadastro();};
})();
