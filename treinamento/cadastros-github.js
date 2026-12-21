(() => {
  function cfg(){return window.SUPABASE_CONFIG||{};}
  function configurado(){return Boolean(cfg().url&&cfg().anonKey);}
  async function supabaseFetch(path,options={}){if(!configurado())throw new Error('Supabase ainda não configurado.');const base=cfg().url.replace(/\/$/,'');const r=await fetch(base+'/rest/v1/'+path,{...options,headers:{apikey:cfg().anonKey,Authorization:'Bearer '+cfg().anonKey,'Content-Type':'application/json',Accept:'application/json',...(options.headers||{})}});const t=await r.text();if(!r.ok)throw new Error(t||('HTTP '+r.status));return t?JSON.parse(t):null;}
  function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function cpf(v){const d=String(v||'').replace(/\D/g,'').slice(0,11);return d.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2');}
  function cpfValido(v){const d=String(v||'').replace(/\D/g,'');if(d.length!==11||/^(\d)\1{10}$/.test(d))return false;let s=0;for(let i=0;i<9;i++)s+=Number(d[i])*(10-i);let x=(s*10)%11;if(x===10)x=0;if(x!==Number(d[9]))return false;s=0;for(let i=0;i<10;i++)s+=Number(d[i])*(11-i);x=(s*10)%11;if(x===10)x=0;return x===Number(d[10]);}
  let pessoas=[];let pessoaEditando=null;let consultaSeq=0;
  async function carregar(){pessoas=await supabaseFetch('treinamento_pessoas?select=id,nome,cpf,telefone,email,data_nascimento,genero,instrutor,ativo,criado_em&order=nome.asc')||[];}
  async function carregarInstrutor(pessoaId){const r=await supabaseFetch('treinamento_instrutores?pessoa_id=eq.'+encodeURIComponent(pessoaId)+'&select=*&limit=1');return r?.[0]||null;}
  function cards(){return `<div class="card"><span class="status">Central de cadastros</span><h2 style="margin:12px 0 18px">🗂️ Cadastros</h2><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px"><button class="card btn" id="cardPessoas" style="margin:0;padding:22px;text-align:left"><strong style="font-size:17px">👤 Pessoas</strong><div style="font-size:12px;color:#6c757d;margin-top:6px">Participantes e instrutores</div></button><button class="card btn" style="margin:0;padding:22px;text-align:left;opacity:.55" disabled><strong style="font-size:17px">🏢 Empresas</strong><div style="font-size:12px;color:#6c757d;margin-top:6px">Próxima etapa</div></button><button class="card btn" style="margin:0;padding:22px;text-align:left;opacity:.55" disabled><strong style="font-size:17px">📚 Treinamentos</strong><div style="font-size:12px;color:#6c757d;margin-top:6px">Próxima etapa</div></button><button class="card btn" id="cardFeriados" type="button" style="margin:0;padding:22px;text-align:left"><strong style="font-size:17px">📅 Feriados</strong><div style="font-size:12px;color:#6c757d;margin-top:6px">Datas sem treinamento</div></button></div></div>`;}
  function telaPessoas(){return `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><div><button class="btn" id="voltarCadastros">← Cadastros</button><h2 style="margin:16px 0 0">👤 Pessoas</h2></div></div><p style="color:#6c757d">Digite o CPF. Ao completar os 11 dígitos, o sistema verifica automaticamente se a pessoa já está cadastrada.</p><label style="max-width:360px">CPF<input id="cpfEntrada" inputmode="numeric" autocomplete="off" placeholder="000.000.000-00"></label><div id="statusCpf" class="aviso"></div><div id="formPessoa" style="display:none;margin-top:18px;padding-top:18px;border-top:1px solid #dde6e3"><h3 id="tituloPessoa">Nova pessoa</h3><div class="grid-form"><label>Nome *<input id="pNome"></label><label>CPF<input id="pCpf" disabled></label><label>Telefone<input id="pTelefone"></label><label>E-mail<input id="pEmail" type="email"></label><label>Data de nascimento<input id="pNascimento" type="date"></label><label>Gênero<select id="pGenero"><option value="">Selecione</option><option value="Feminino">Feminino</option><option value="Masculino">Masculino</option><option value="Outro">Outro</option><option value="Prefere não informar">Prefere não informar</option></select></label><label class="full" style="display:flex;align-items:center;gap:8px"><input id="pInstrutor" type="checkbox" style="width:auto;margin:0"> Esta pessoa também é instrutor</label></div><div id="dadosInstrutor" style="display:none;margin-top:12px;padding-top:12px;border-top:1px solid #dde6e3"><h4 style="margin:0 0 10px">Dados do instrutor</h4><div class="grid-form"><label>Cor do card na agenda<input id="pCorCard" type="color" value="#b7dfc6" style="height:42px;cursor:pointer"></label><label>Conselho<input id="pConselho" placeholder="CREA, CRM, CRQ..."></label><label>Nº do registro<input id="pRegistro"></label><label>UF do registro<input id="pUf" maxlength="2"></label><label>Formação / Habilitação<input id="pFormacao"></label><label class="full">Especialidade<input id="pEspecialidade"></label><div class="full" style="padding:12px;border:1px solid #dde6e3;border-radius:9px"><strong>Habilitações específicas para treinamentos</strong><div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:10px"><label style="display:flex;align-items:center;gap:6px;margin:0"><input id="pHabNr33" type="checkbox" style="width:auto;margin:0"> NR-33 – Espaço Confinado</label><label style="display:flex;align-items:center;gap:6px;margin:0"><input id="pHabNr35" type="checkbox" style="width:auto;margin:0"> NR-35 – Trabalho em Altura</label><label style="display:flex;align-items:center;gap:6px;margin:0"><input id="pHabIt12" type="checkbox" style="width:auto;margin:0"> IT-12 – Brigada de Incêndio Orgânica</label></div></div><label class="full">Assinatura - URL pública<input id="pAssinatura" type="url" placeholder="https://..."><small style="display:block;margin-top:5px;color:#6c757d;font-weight:normal">A assinatura fica vinculada a esta pessoa e será usada nos certificados das turmas em que ela for instrutor.</small></label><div id="previewAssinatura" class="full"></div></div></div><div id="avisoPessoa" class="aviso"></div><div class="acoes"><button class="btn secundario" id="limparPessoa">Limpar</button><button class="btn primario" id="salvarPessoa">Salvar</button></div></div></div>`;}
  function alternarInstrutor(){document.getElementById('dadosInstrutor').style.display=document.getElementById('pInstrutor').checked?'block':'none';}
  function previewAssinatura(){const box=document.getElementById('previewAssinatura');const url=document.getElementById('pAssinatura').value.trim();box.innerHTML=url?`<div style="font-size:12px;color:#6c757d;margin-bottom:5px">Prévia da assinatura</div><img src="${esc(url)}" style="max-width:220px;max-height:90px;object-fit:contain;border:1px solid #dde6e3;border-radius:8px;padding:6px;background:#fff" onerror="this.style.display='none'">`:'';}
  function limparFormulario(manterCpf=false){pessoaEditando=null;['pNome','pTelefone','pEmail','pNascimento','pGenero','pConselho','pRegistro','pUf','pFormacao','pEspecialidade','pAssinatura'].forEach(id=>{const e=document.getElementById(id);if(e)e.value='';});['pHabNr33','pHabNr35','pHabIt12'].forEach(id=>{const e=document.getElementById(id);if(e)e.checked=false;});const cor=document.getElementById('pCorCard');if(cor)cor.value='#b7dfc6';const chk=document.getElementById('pInstrutor');if(chk)chk.checked=false;const di=document.getElementById('dadosInstrutor');if(di)di.style.display='none';const pa=document.getElementById('previewAssinatura');if(pa)pa.innerHTML='';const av=document.getElementById('avisoPessoa');if(av)av.textContent='';if(!manterCpf){document.getElementById('cpfEntrada').value='';document.getElementById('pCpf').value='';document.getElementById('formPessoa').style.display='none';document.getElementById('statusCpf').textContent='';} }
  async function preencherPessoa(p){pessoaEditando=p;document.getElementById('tituloPessoa').textContent='Editar pessoa';document.getElementById('pNome').value=p.nome||'';document.getElementById('pCpf').value=cpf(p.cpf);document.getElementById('pTelefone').value=p.telefone||'';document.getElementById('pEmail').value=p.email||'';document.getElementById('pNascimento').value=p.data_nascimento||'';document.getElementById('pGenero').value=p.genero||'';document.getElementById('pInstrutor').checked=Boolean(p.instrutor);alternarInstrutor();if(p.instrutor){try{const i=await carregarInstrutor(p.id);if(i){document.getElementById('pCorCard').value=/^#[0-9a-fA-F]{6}$/.test(i.cor_card||'')?i.cor_card:'#b7dfc6';document.getElementById('pConselho').value=i.conselho||'';document.getElementById('pRegistro').value=i.numero_registro||'';document.getElementById('pUf').value=i.uf_registro||'';document.getElementById('pFormacao').value=i.formacao||'';document.getElementById('pEspecialidade').value=i.especialidade||'';document.getElementById('pHabNr33').checked=Boolean(i.habilitado_nr33);document.getElementById('pHabNr35').checked=Boolean(i.habilitado_nr35);document.getElementById('pHabIt12').checked=Boolean(i.habilitado_it12);document.getElementById('pAssinatura').value=i.assinatura_path||'';previewAssinatura();}}catch(e){document.getElementById('avisoPessoa').textContent='Não foi possível carregar os dados do instrutor.';}}}
  async function consultarCpf(){const entrada=document.getElementById('cpfEntrada');const status=document.getElementById('statusCpf');const form=document.getElementById('formPessoa');const d=entrada.value.replace(/\D/g,'');entrada.value=cpf(d);const minhaSeq=++consultaSeq;if(d.length<11){form.style.display='none';status.textContent=d.length?'Complete os 11 dígitos do CPF.':'';return;}if(!cpfValido(d)){form.style.display='none';status.textContent='CPF inválido. Confira os números informados.';return;}status.textContent='Verificando CPF...';try{const r=await supabaseFetch('treinamento_pessoas?cpf=eq.'+encodeURIComponent(d)+'&select=id,nome,cpf,telefone,email,data_nascimento,genero,instrutor,ativo&limit=1');if(minhaSeq!==consultaSeq)return;limparFormulario(true);document.getElementById('pCpf').value=cpf(d);form.style.display='block';if(r?.[0]){status.textContent='CPF já cadastrado. Cadastro carregado para edição.';await preencherPessoa(r[0]);}else{status.textContent='CPF não cadastrado. Preencha os dados para criar a pessoa.';document.getElementById('tituloPessoa').textContent='Nova pessoa';document.getElementById('pNome').focus();}}catch(e){if(minhaSeq!==consultaSeq)return;form.style.display='none';status.textContent='Não foi possível verificar o CPF: '+e.message;}}
  async function salvar(){const nome=document.getElementById('pNome').value.trim();const cpfLimpo=document.getElementById('pCpf').value.replace(/\D/g,'');const isInstrutor=document.getElementById('pInstrutor').checked;if(!nome){document.getElementById('avisoPessoa').textContent='Informe o nome.';return;}const dados={nome,cpf:cpfLimpo,telefone:document.getElementById('pTelefone').value.trim()||null,email:document.getElementById('pEmail').value.trim()||null,data_nascimento:document.getElementById('pNascimento').value||null,genero:document.getElementById('pGenero').value||null,instrutor:isInstrutor,ativo:true,atualizado_em:new Date().toISOString()};try{let retorno;if(pessoaEditando){retorno=await supabaseFetch('treinamento_pessoas?id=eq.'+encodeURIComponent(pessoaEditando.id),{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(dados)});}else{retorno=await supabaseFetch('treinamento_pessoas',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(dados)});}const pessoa=retorno?.[0]||pessoaEditando;if(isInstrutor&&pessoa?.id){const instrutor={pessoa_id:pessoa.id,cor_card:document.getElementById('pCorCard').value,conselho:document.getElementById('pConselho').value.trim()||null,numero_registro:document.getElementById('pRegistro').value.trim()||null,uf_registro:document.getElementById('pUf').value.trim().toUpperCase()||null,formacao:document.getElementById('pFormacao').value.trim()||null,especialidade:document.getElementById('pEspecialidade').value.trim()||null,habilitado_nr33:document.getElementById('pHabNr33').checked,habilitado_nr35:document.getElementById('pHabNr35').checked,habilitado_it12:document.getElementById('pHabIt12').checked,assinatura_path:document.getElementById('pAssinatura').value.trim()||null,ativo:true,atualizado_em:new Date().toISOString()};const existente=await carregarInstrutor(pessoa.id);if(existente)await supabaseFetch('treinamento_instrutores?id=eq.'+encodeURIComponent(existente.id),{method:'PATCH',body:JSON.stringify(instrutor)});else await supabaseFetch('treinamento_instrutores',{method:'POST',body:JSON.stringify(instrutor)});}document.getElementById('avisoPessoa').textContent=pessoaEditando?'Cadastro atualizado com sucesso.':'Pessoa cadastrada com sucesso.';pessoaEditando=pessoa;await carregar();}catch(e){const msg=String(e.message||'');document.getElementById('avisoPessoa').textContent=msg.includes('pessoas_cpf_key')?'Este CPF já pertence a outra pessoa cadastrada.':'Erro ao salvar: '+msg;}}
  function configurarBuscaNome(){
    const entrada=document.getElementById('cpfEntrada');
    const atalho=document.createElement('button');
    atalho.type='button';
    atalho.className='btn';
    atalho.textContent='Pesquisar por nome (F2)';
    atalho.style.cssText='margin-top:8px;padding:9px 14px;border:1px solid #12678a;color:#105779;background:#eff8ff;border-radius:8px;cursor:pointer';
    entrada.closest('label').after(atalho);
    entrada.setAttribute('aria-keyshortcuts','F2');
    function abrir(){
      const dialogo=document.createElement('dialog');
      dialogo.style.cssText='width:min(520px,90vw);max-height:86vh;padding:20px;border:0;border-radius:14px;color:#19364a;box-shadow:0 10px 45px #001c3540';
      dialogo.setAttribute('aria-label','Pesquisar pessoa por nome');
      dialogo.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;gap:10px"><strong>Pesquisar pessoa por nome</strong><button type="button" style="padding:8px;cursor:pointer">Fechar</button></div><input type="search" aria-label="Nome ou sobrenome" placeholder="Digite parte do nome ou sobrenome" autocomplete="off" autofocus style="width:100%;margin:14px 0;padding:12px;font-size:16px;border:1px solid #8eabbf;border-radius:8px"><div role="status" style="font-size:13px;padding-bottom:8px">Carregando…</div><div style="overflow:auto;max-height:46vh"></div>';
      entrada.closest('.card').append(dialogo);
      const campo=dialogo.querySelector('input'),info=dialogo.querySelector('[role=status]'),lista=dialogo.lastElementChild;
      const normalizar=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
      let dados=[],limite=40,carregando=true,erro=false;
      function mostrar(){
        const palavras=normalizar(campo.value).split(/\s+/);
        const encontrados=dados.filter(p=>palavras.every(x=>p.chave.includes(x)));
        info.textContent=erro?'Falha na consulta. Feche e tente novamente.':carregando?'Carregando…':encontrados.length?encontrados.length+' resultado(s). Selecione para abrir o cadastro.':'Nenhuma pessoa encontrada.';
        lista.replaceChildren();
        for(const p of encontrados.slice(0,limite)){
          const b=document.createElement('button');
          b.type='button';
          b.style.cssText='display:block;width:100%;text-align:left;padding:12px 8px;border:0;border-bottom:1px solid #dae5ed;background:white;color:#123c55;cursor:pointer';
          b.textContent=p.nome+' · CPF final '+(String(p.cpf||'').replace(/\D/g,'').slice(-4)||'não informado');
          b.onclick=async()=>{
            b.disabled=true;
            try{
              const [registro]=await supabaseFetch('treinamento_pessoas?id=eq.'+encodeURIComponent(p.id)+'&select=id,nome,cpf,telefone,email,data_nascimento,genero,instrutor,ativo&limit=1');
              if(!dialogo.open)return;
              if(!registro)throw Error();
              ++consultaSeq;
              limparFormulario(true);
              entrada.value=cpf(registro.cpf);
              document.getElementById('formPessoa').style.display='block';
              document.getElementById('statusCpf').textContent='Cadastro localizado pelo nome.';
              dialogo.close();
              await preencherPessoa(registro);
              document.getElementById('pNome')?.focus();
            }catch(e){info.textContent='Não foi possível abrir o cadastro. Tente novamente.';b.disabled=false;}
          };
          lista.append(b);
        }
        if(encontrados.length>limite){
          const mais=document.createElement('button');
          mais.type='button';mais.textContent='Mostrar mais';mais.onclick=()=>{limite+=40;mostrar()};lista.append(mais);
        }
      }
      dialogo.querySelector('button').onclick=()=>dialogo.close();
      dialogo.onclose=()=>{dialogo.remove();if(document.activeElement===atalho||document.activeElement===document.body)entrada.focus()};
      campo.oninput=()=>{limite=40;lista.scrollTop=0;mostrar()};
      campo.onkeydown=e=>{
        if(e.key==='Enter'){e.preventDefault();lista.querySelector('button')?.click()}
        if(e.key==='ArrowDown'){e.preventDefault();lista.querySelector('button')?.focus()}
      };
      dialogo.showModal();campo.focus();
      (async()=>{
        try{
          while(dialogo.open){
            const parte=await supabaseFetch('treinamento_pessoas?select=id,nome,cpf&order=nome.asc,id.asc&limit=500&offset='+dados.length);
            if(!dialogo.open)return;
            dados.push(...parte.map(p=>({...p,chave:normalizar(p.nome)})));
            if(parte.length<500)break;
            mostrar();
          }
        }catch(e){erro=true}
        carregando=false;
        if(dialogo.open)mostrar();
      })();
    }
    atalho.onclick=abrir;
    entrada.addEventListener('keydown',e=>{
      if(e.key!=='F2'&&e.code!=='F2'&&e.keyCode!==113)return;
      e.preventDefault();e.stopPropagation();
      if(!e.repeat)abrir();
    },true);
  }
  function abrirPessoas(){const area=document.getElementById('conteudoPrincipal');area.innerHTML=telaPessoas();configurarBuscaNome();document.getElementById('voltarCadastros').onclick=()=>window.renderCadastrosGithub();document.getElementById('cpfEntrada').oninput=consultarCpf;document.getElementById('limparPessoa').onclick=()=>limparFormulario(false);document.getElementById('salvarPessoa').onclick=salvar;document.getElementById('pInstrutor').onchange=alternarInstrutor;document.getElementById('pAssinatura').oninput=previewAssinatura;document.getElementById('cpfEntrada').focus();}
  window.renderPessoasGithub=abrirPessoas;
  window.renderCadastrosGithub=async function(){const area=document.getElementById('conteudoPrincipal');if(!configurado()){area.innerHTML='<div class="card"><h2>🗂️ Cadastros</h2><div class="aviso">Supabase não configurado.</div></div>';return;}area.innerHTML=cards();document.getElementById('cardPessoas').onclick=abrirPessoas;document.getElementById('cardFeriados').onclick=()=>window.FeriadosTreinamento.abrirCadastro();try{await carregar();}catch(e){console.warn('Pessoas não carregadas:',e);}};
})();
