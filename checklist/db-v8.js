// =========================================================
// db-v8.js - Integração do Checklist com Supabase
// Salvamento offline-first com fila local de sincronização
// =========================================================
(function () {
  const SUPABASE_URL = 'https://uofnninqxnsvaemxpwhh.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_kCX0kt1EFYYL0sR3zQHDzg_6rLVRJQ8';
  const TABELA_VISTORIAS = 'checklist_vistorias';
  const TABELA_ITENS = 'checklist_itens';
  const BUCKET_FOTOS = 'checklist-fotos';
  const FILA_PREFIX = 'checklist_sync_vistoria_v1_';
  let sincronizando = false, gravandoBanco = false;

  function getHeaders(prefer = 'return=representation') {
    return { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json', Prefer: prefer };
  }
  function getVistoriaId() { const params = new URLSearchParams(window.location.search); return params.get('vistoria_id') || localStorage.getItem('checklist_vistoria_id') || null; }
  function setVistoriaId(id) { if (id) localStorage.setItem('checklist_vistoria_id', id); }
  function clearVistoriaId() { localStorage.removeItem('checklist_vistoria_id'); }
  function filaKey(id) { return FILA_PREFIX + id; }

  function getDadosFormulario() {
    return {
      empresa_id: document.getElementById('meta-empresa-id')?.value || null,
      empresa_nome: document.getElementById('meta-empresa-nome')?.value.trim() || '',
      responsavel_tecnico: document.getElementById('meta-responsavel-tecnico')?.value.trim() || '',
      responsavel_auditoria: document.getElementById('meta-responsavel-auditoria')?.value.trim() || '',
      data_auditoria: document.getElementById('meta-data-auditoria')?.value || null,
      horario: document.getElementById('meta-horario')?.value.trim() || '',
      status: 'EM_ANDAMENTO'
    };
  }

  function validar(dados) {
    if (!dados.empresa_nome) { alert('Informe a empresa.'); return false; }
    if (!dados.responsavel_auditoria) { alert('Informe o responsável pela auditoria.'); return false; }
    if (!dados.data_auditoria) { alert('Informe a data da auditoria.'); return false; }
    return true;
  }

  async function criarVistoria(dados) {
    const resposta = await fetch(`${SUPABASE_URL}/rest/v1/${TABELA_VISTORIAS}`, { method: 'POST', headers: getHeaders(), body: JSON.stringify(dados) });
    const texto = await resposta.text();
    if (!resposta.ok) throw new Error(texto || 'Erro ao criar vistoria.');
    const registros = texto ? JSON.parse(texto) : [];
    if (!registros.length) throw new Error('Supabase não retornou a vistoria criada.');
    setVistoriaId(registros[0].id);
    return registros[0];
  }

  async function atualizarVistoria(id, dados) {
    const resposta = await fetch(`${SUPABASE_URL}/rest/v1/${TABELA_VISTORIAS}?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH', headers: getHeaders(), body: JSON.stringify({ ...dados, atualizado_em: new Date().toISOString() })
    });
    const texto = await resposta.text();
    if (!resposta.ok) throw new Error(texto || 'Erro ao atualizar vistoria.');
    if (!texto) return { id, ...dados };
    const registros = JSON.parse(texto);
    return registros[0] || { id, ...dados };
  }

  function getItensChecklist(vistoriaId) {
    if (!window.VistoriaPersist || typeof window.VistoriaPersist.collectResponses !== 'function') throw new Error('Persistência local não carregada.');
    return window.VistoriaPersist.collectResponses().map(resposta => ({
      vistoria_id: vistoriaId,
      setor: resposta.setor,
      item: resposta.item,
      status: resposta.status,
      observacao: resposta.status === 'NC' ? (resposta.obs || null) : null,
      responsavel_nc: resposta.status === 'NC' ? (resposta.responsavel_nc || null) : null,
      data_nc: resposta.status === 'NC' ? (resposta.data_nc || null) : null,
      arquivar_foto: !!resposta.photo,
      foto_path: null
    }));
  }

  async function apagarItens(vistoriaId) {
    const resposta = await fetch(`${SUPABASE_URL}/rest/v1/${TABELA_ITENS}?vistoria_id=eq.${encodeURIComponent(vistoriaId)}`, { method: 'DELETE', headers: getHeaders('return=minimal') });
    if (!resposta.ok) { const texto = await resposta.text(); throw new Error(texto || 'Erro ao apagar itens antigos.'); }
  }

  async function inserirItens(itens) {
    if (!itens.length) return [];
    const resposta = await fetch(`${SUPABASE_URL}/rest/v1/${TABELA_ITENS}`, { method: 'POST', headers: getHeaders('return=minimal'), body: JSON.stringify(itens) });
    if (!resposta.ok) { const texto = await resposta.text(); throw new Error(texto || 'Erro ao inserir itens.'); }
    return itens;
  }

  async function uploadFoto(vistoriaId, setor, item, arquivo) {
    if (!arquivo) return null;
    const extensao = arquivo.name && arquivo.name.includes('.') ? arquivo.name.split('.').pop().toLowerCase() : 'jpg';
    const idArquivo = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2);
    const caminho = vistoriaId + '/' + idArquivo + '.' + extensao;
    const resposta = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET_FOTOS}/${caminho}`, {
      method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': arquivo.type || 'image/jpeg', 'x-upsert': 'false' }, body: arquivo
    });
    if (!resposta.ok) { const texto = await resposta.text(); throw new Error('Erro ao enviar foto: ' + texto); }
    return caminho;
  }

  // Alterar apenas as linhas desta vistoria, preservando anexos e NC de outros aparelhos.
  async function gravarRespostas(id, itens, fila=false) {
    if (!itens.length) throw Error('Nenhuma resposta para gravar.');
    const url=SUPABASE_URL+'/rest/v1/'+TABELA_ITENS+'?vistoria_id=eq.'+encodeURIComponent(id);
    const consulta=await fetch(url+'&select=*',{headers:getHeaders(),cache:'no-store'});
    if(!consulta.ok) throw Error('Não foi possível consultar as respostas atuais.');
    const anteriores=await consulta.json();
    if(anteriores.length>=1000) throw Error('A consulta das respostas atingiu o limite de leitura.');
    const chave=x=>JSON.stringify([x.setor,x.item]);
    const grupos=new Map();
    for(const x of anteriores){
      if(!grupos.has(chave(x)))grupos.set(chave(x),[]);
      grupos.get(chave(x)).push(x);
    }
    const novos=[],mudancas=[];
    for(const item of itens){
      const grupo=grupos.get(chave(item));
      const iguais=x=>x.status===item.status && ['observacao','responsavel_nc','data_nc'].every(k=>(x[k]||'')===(item[k]||''));
      if(!grupo?.length){novos.push(item);continue}
      let i=grupo.findIndex(iguais);
      const anterior=grupo.splice(i<0?0:i,1)[0];
      if(iguais(anterior)&&!item.foto_path)continue;
      if(anterior.status==='NC' && (fila || !window.ncCarregadas?.has(chave(item))) && !iguais(anterior)){
        throw Error('Há uma NC diferente no banco em '+item.setor+'. Confira o relatório antes de salvar novamente.');
      }
      if(anterior.id==null && anteriores.filter(x=>chave(x)===chave(item)).length!==1)throw Error('Resposta ambígua. Confira os itens repetidos.');
      const campos={status:item.status,observacao:item.observacao,responsavel_nc:item.responsavel_nc,data_nc:item.data_nc};
      if(item.foto_path){campos.foto_path=item.foto_path;campos.arquivar_foto=true}
      mudancas.push({anterior,campos});
    }
    if(novos.length)await inserirItens(novos);
    for(let i=0;i<mudancas.length;i+=6)await Promise.all(mudancas.slice(i,i+6).map(async ({anterior,campos})=>{
      const filtro=new URLSearchParams({status:'eq.'+anterior.status,select:'status'});
      if(anterior.id!=null)filtro.set('id','eq.'+anterior.id);else{filtro.set('setor','eq.'+anterior.setor);filtro.set('item','eq.'+anterior.item)}
      if(anterior.status==='NC')for(const k of ['observacao','responsavel_nc','data_nc'])filtro.set(k,anterior[k]==null?'is.null':'eq.'+anterior[k]);
      const r=await fetch(url+'&'+filtro,{method:'PATCH',headers:getHeaders('return=representation'),body:JSON.stringify(campos)});
      if(!r.ok||(await r.json()).length!==1)throw Error('Resposta não confirmada em '+anterior.setor+'. Confira a sincronização.');
    }));
    if(!fila)window.ncCarregadas=new Set(itens.filter(x=>x.status==='NC').map(chave));
  }

  function verificarRespostas(itens,gravados){
    const assinatura=x=>JSON.stringify([x.setor,x.item,x.status,...(x.status==='NC'?[x.observacao||'',x.responsavel_nc||'',x.data_nc||'']:[])]);
    const saldo=new Map();
    for(const x of gravados)saldo.set(assinatura(x),(saldo.get(assinatura(x))||0)+1);
    for(const x of itens){
      const k=assinatura(x);
      if(!saldo.get(k))throw Error('Resposta não confirmada em '+x.setor+' — '+x.item);
      saldo.set(k,saldo.get(k)-1);
    }
    const total=gravados.filter(x=>x.status==='NC').length;
    if(total!==itens.filter(x=>x.status==='NC').length)throw Error('Existem outras NC no banco. Confira o relatório antes de continuar.');
    return total;
  }

  async function salvarItens(vistoriaId) {
    const itens = getItensChecklist(vistoriaId);
    // Primeiro gravar as respostas, mesmo se uma fotografia falhar depois.
    await gravarRespostas(vistoriaId,itens);
    let totalFotosEnviadas = 0;
    for (const item of itens) {
      if (!window.VistoriaFotos || typeof window.VistoriaFotos.getFotoPorDados !== 'function') break;
      const arquivos = window.VistoriaFotos.getFotosPorDados?.(item.setor, item.item) || [];
      if (!arquivos.length) continue;
      const caminhos = [];
      for (const arquivo of arquivos) caminhos.push(await uploadFoto(vistoriaId, item.setor, item.item, arquivo));
      // Persistir todos os caminhos em uma única coluna TEXT.
      item.foto_path = caminhos.length === 1 ? caminhos[0] : JSON.stringify(caminhos);
      item.arquivar_foto = true;
      totalFotosEnviadas += caminhos.length;
      console.info('[Fotos] Item:', item.item, 'selecionadas:', arquivos.length, 'enviadas:', caminhos.length);
    }
    if(totalFotosEnviadas)await gravarRespostas(vistoriaId,itens);
    // Conferência de leitura após gravação: evita declarar sucesso com fotos incompletas.
    const verificacao = await fetch(`${SUPABASE_URL}/rest/v1/${TABELA_ITENS}?vistoria_id=eq.${encodeURIComponent(vistoriaId)}&select=setor,item,status,observacao,responsavel_nc,data_nc,foto_path`, { headers: getHeaders(),cache:"no-store" });
    if (!verificacao.ok) throw new Error('Não foi possível conferir as fotografias salvas.');
    const gravados = await verificacao.json();
    const totalNC = verificarRespostas(itens,gravados);
    for (const item of itens) {
      if (!item.foto_path) continue;
      const encontrado = gravados.find(x => x.setor === item.setor && x.item === item.item);
      if (!encontrado || encontrado.foto_path !== item.foto_path) {
        throw new Error('A lista de fotografias do item "' + item.item + '" não foi gravada integralmente. Verifique o tipo e o tamanho do campo foto_path no Supabase.');
      }
    }
    const totalRegistrado = gravados.reduce((total, registro) => {
      if (!registro.foto_path) return total;
      try {
        const valor = JSON.parse(registro.foto_path);
        return total + (Array.isArray(valor) ? valor.length : 1);
      } catch (_) { return total + 1; }
    }, 0);
    if (totalFotosEnviadas && totalRegistrado < totalFotosEnviadas) {
      throw new Error('Foram enviadas ' + totalFotosEnviadas + ' fotos, mas somente ' + totalRegistrado + ' foram registradas no banco.');
    }
    return { itens, totalFotosEnviadas, totalRegistrado, totalNC };
  }

  function validarItensNC() {
    if (!window.VistoriaPersist || typeof window.VistoriaPersist.collectResponses !== 'function') return true;
    const respostas = window.VistoriaPersist.collectResponses();
    const pendentes = respostas.filter(item => item.status === 'NC' && (!item.obs || item.obs.trim().length < 3 || !item.responsavel_nc || !item.responsavel_nc.trim() || !item.data_nc));
    document.querySelectorAll('.obs-required').forEach(el => el.classList.remove('obs-required'));
    if (!pendentes.length) return true;
    const primeiro = pendentes[0];
    const row = Array.from(document.querySelectorAll('.item-row')).find(r => r.dataset.setor === primeiro.setor && r.dataset.item === primeiro.item);
    if (row) {
      const filtro=document.getElementById('select-local');
      if(filtro){filtro.value=primeiro.setor;filtro.dispatchEvent(new Event('change'))}
      const alvo = (!primeiro.obs || primeiro.obs.trim().length < 3) ? row.querySelector('textarea.obs') : (!primeiro.responsavel_nc || !primeiro.responsavel_nc.trim()) ? row.querySelector('.responsavel-nc') : row.querySelector('.data-nc');
      const campos = row.querySelector('.campos-nc'); if (campos) campos.style.display = 'block';
      if (alvo) { alvo.classList.add('obs-required'); alvo.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => alvo.focus(), 300); }
    }
    const detalhes = pendentes.slice(0, 8).map((item, indice) => { const faltam = []; if (!item.obs || item.obs.trim().length < 3) faltam.push('observação'); if (!item.responsavel_nc || !item.responsavel_nc.trim()) faltam.push('responsável'); if (!item.data_nc) faltam.push('data'); return `${indice + 1}. Local: ${item.setor || 'Não informado'}\nItem: ${item.item || 'Não informado'}\nFalta: ${faltam.join(', ')}`; }).join('\n\n'); alert(`${pendentes.length} item(ns) N/C com dados incompletos:\n\n${detalhes}${pendentes.length > 8 ? '\n\nE mais ' + (pendentes.length - 8) + ' item(ns).' : ''}`);
    return false;
  }

  function guardarPendente(vistoriaId, dados, itens) {
    if (!vistoriaId) return false;
    try {
      localStorage.setItem(filaKey(vistoriaId), JSON.stringify({ vistoria_id: vistoriaId, dados, itens, salvo_em: new Date().toISOString() }));
      return true;
    } catch (erro) {
      console.error('Falha ao guardar sincronização pendente:', erro);
      return false;
    }
  }

  function removerPendente(vistoriaId) { if (vistoriaId) localStorage.removeItem(filaKey(vistoriaId)); }

  function listarPendentes() {
    const lista = [];
    for (let i = 0; i < localStorage.length; i++) {
      const chave = localStorage.key(i);
      if (!chave || !chave.startsWith(FILA_PREFIX)) continue;
      try { const valor = JSON.parse(localStorage.getItem(chave)); if (valor?.vistoria_id) lista.push(valor); } catch (_) {}
    }
    return lista;
  }

  async function sincronizarRegistro(pendente) {
    const id = pendente.vistoria_id;
    await atualizarVistoria(id, pendente.dados);
    await gravarRespostas(id,(pendente.itens || []).map(item => ({ ...item, vistoria_id: id })),true);
    removerPendente(id);
    return true;
  }

  async function sincronizarPendentes() {
    if (gravandoBanco || sincronizando || !navigator.onLine) return false;
    const pendentes = listarPendentes();
    if (!pendentes.length) return true;
    sincronizando = true;
    try {
      for (const pendente of pendentes) {
        try {
          await sincronizarRegistro(pendente);
          console.log('Vistoria offline sincronizada:', pendente.vistoria_id);
        } catch (erro) {
          console.warn('Sincronização pendente mantida:', pendente.vistoria_id, erro);
        }
      }
      return listarPendentes().length === 0;
    } finally { sincronizando = false; }
  }

  async function salvarVistoria({rascunhoBanco=false}={}) {
    if(gravandoBanco || sincronizando){alert('Há uma sincronização em andamento. Aguarde e tente novamente.');return null;}
    if(rascunhoBanco && !navigator.onLine){window.VistoriaPersist?.saveAll();alert('Sem conexão. As respostas ainda não foram confirmadas no banco.');return null;}
    const botao = document.getElementById('btn-salvar-meta');
    const dados = getDadosFormulario();
    if (!validar(dados) || (!rascunhoBanco && !validarItensNC())) return null;
    if(!window.VistoriaPersist?.collectResponses().length){alert('Aguarde o carregamento dos itens.');return null;}
    gravandoBanco=true;
    if (window.VistoriaPersist?.saveAll) window.VistoriaPersist.saveAll();
    if (botao) { botao.disabled = true; botao.textContent = 'Salvando...'; }

    let vistoriaId = getVistoriaId();
    try {
      if (!navigator.onLine) {
        if (!vistoriaId) { alert('Esta vistoria precisa ser criada uma vez com internet antes de poder ser salva offline.'); return null; }
        const itens = getItensChecklist(vistoriaId);
        if (!guardarPendente(vistoriaId, dados, itens)) throw new Error('Não foi possível gravar os dados no aparelho.');
        if (window.VistoriaPersist?.saveAll) window.VistoriaPersist.saveAll();
        alert('Vistoria salva neste aparelho.\n\nA sincronização será feita quando a internet voltar.');
        return { id: vistoriaId, ...dados, pendente_sync: true };
      }

      if(rascunhoBanco){
        if(!vistoriaId)throw Error('Abra uma vistoria em andamento.');
        const consulta=await fetch(SUPABASE_URL+'/rest/v1/'+TABELA_VISTORIAS+'?id=eq.'+encodeURIComponent(vistoriaId)+'&select=status',{headers:getHeaders(),cache:'no-store'});
        if(!consulta.ok||(await consulta.json())[0]?.status!=='EM_ANDAMENTO')throw Error('Vistoria não está em andamento.');
      }
      let vistoria;
      if (vistoriaId) vistoria = await atualizarVistoria(vistoriaId, dados);
      else { vistoria = await criarVistoria(dados); vistoriaId = vistoria.id; }
      setVistoriaId(vistoriaId);
      const resultadoFotos = await salvarItens(vistoriaId);
      removerPendente(vistoriaId);
      if (window.VistoriaPersist?.saveAll) window.VistoriaPersist.saveAll();
      const incompletas=resultadoFotos.itens.filter(x=>x.status==='NC'&&((x.observacao||'').trim().length<3||!x.responsavel_nc||!x.data_nc)).length;
      const resumo=resultadoFotos.itens.length+' itens · '+resultadoFotos.totalNC+' NC · '+resultadoFotos.totalRegistrado+' foto(s)';
      alert('Confirmado no banco: '+resumo+(incompletas?'\\nComplete os dados de '+incompletas+' NC antes de concluir.':''));
      return { ...vistoria, id: vistoriaId, resumoBanco:resumo };
    } catch (erro) {
      console.error('Falha ao salvar:', erro);
      if(rascunhoBanco){
        alert('Gravação não confirmada integralmente. Mantenha os dados neste aparelho e confira o relatório.\\n'+erro.message);
        return null;
      }
      if (vistoriaId) {
        try {
          const itens = getItensChecklist(vistoriaId);
          if (guardarPendente(vistoriaId, dados, itens)) {
            alert('Não foi possível confirmar a gravação no Supabase.\n\nOs dados foram guardados neste aparelho para nova tentativa.\n\nMotivo: ' + (erro?.message || String(erro)));
            return { id: vistoriaId, ...dados, pendente_sync: true };
          }
        } catch (_) {}
      }
      alert('Não foi possível salvar a vistoria.\n\n' + (erro?.message || String(erro)));
      return null;
    } finally {
      gravandoBanco=false;
      if (botao) { botao.disabled = false; botao.textContent = 'Salvar'; }
    }
  }

  async function concluirVistoria() {
    const botao = document.getElementById('btn-concluir-checklist');
    if (!navigator.onLine) {
      await salvarVistoria();
      alert('A vistoria foi mantida no aparelho, mas a conclusão exige conexão para confirmar a gravação no servidor.');
      return false;
    }
    try {
      if (botao) { botao.disabled = true; botao.textContent = 'Concluindo...'; }
      const vistoria = await salvarVistoria(); if (!vistoria || vistoria.pendente_sync) return false;
      const vistoriaId = getVistoriaId(); if (!vistoriaId) throw new Error('ID da vistoria não encontrado.');
      const resposta = await fetch(`${SUPABASE_URL}/rest/v1/${TABELA_VISTORIAS}?id=eq.${encodeURIComponent(vistoriaId)}`, { method: 'PATCH', headers: getHeaders('return=representation'), body: JSON.stringify({ status: 'FINALIZADA', atualizado_em: new Date().toISOString() }) });
      const texto = await resposta.text(); if (!resposta.ok) throw new Error(texto || 'Não foi possível finalizar a vistoria.');
      if (window.VistoriaPersist?.clearCurrent) window.VistoriaPersist.clearCurrent();
      removerPendente(vistoriaId); clearVistoriaId(); localStorage.removeItem('checklist_nova_vistoria');
      window.AgendaChecklist?.atualizar(vistoriaId, 'FINALIZADA');
      alert('Checklist concluído com sucesso.'); window.location.href = 'index.html'; return true;
    } catch (erro) {
      console.error('Erro ao concluir checklist:', erro);
      alert('Não foi possível concluir o checklist.\n\n' + (erro?.message || String(erro)));
      return false;
    } finally { if (botao) { botao.disabled = false; botao.textContent = 'Concluir Checklist'; } }
  }

  async function cancelarVistoria() {
    const botao = document.getElementById('btn-cancelar-checklist');
    const vistoriaId = getVistoriaId();
    if (!vistoriaId) { alert('Nenhuma vistoria em andamento foi encontrada.'); return false; }
    if (!navigator.onLine) { alert('Para excluir um checklist, conecte-se à internet. Os dados offline foram mantidos no aparelho.'); return false; }
    const confirmar = confirm('Deseja excluir este checklist em andamento?\n\nEsta ação apaga o checklist iniciado por engano e não poderá ser desfeita.');
    if (!confirmar) return false;
    try {
      if (botao) { botao.disabled = true; botao.textContent = 'Excluindo...'; }
      const respostaVistoria = await fetch(`${SUPABASE_URL}/rest/v1/${TABELA_VISTORIAS}?id=eq.${encodeURIComponent(vistoriaId)}&select=id,status`, { method: 'GET', headers: getHeaders() });
      const textoVistoria = await respostaVistoria.text(); if (!respostaVistoria.ok) throw new Error(textoVistoria || 'Erro ao verificar a vistoria.');
      const vistoria = (textoVistoria ? JSON.parse(textoVistoria) : [])[0] || null;
      if (!vistoria) { window.AgendaChecklist?.atualizar(vistoriaId, null); if (window.VistoriaPersist?.clearCurrent) window.VistoriaPersist.clearCurrent(); removerPendente(vistoriaId); clearVistoriaId(); window.location.replace('checklists.html'); return true; }
      if (vistoria.status !== 'EM_ANDAMENTO') { alert('Este checklist não pode ser excluído porque já foi finalizado.'); return false; }

      const respostaItens = await fetch(`${SUPABASE_URL}/rest/v1/${TABELA_ITENS}?vistoria_id=eq.${encodeURIComponent(vistoriaId)}&select=id,status,observacao,responsavel_nc,data_nc,arquivar_foto,foto_path`, { method: 'GET', headers: getHeaders() });
      const textoItens = await respostaItens.text(); if (!respostaItens.ok) throw new Error(textoItens || 'Erro ao verificar os itens salvos.');
      const itensSalvos = textoItens ? JSON.parse(textoItens) : [];
      const possuiAlteracaoReal = itensSalvos.some(item => item.status !== 'C' || !!item.observacao || !!item.responsavel_nc || !!item.data_nc || item.arquivar_foto === true || !!item.foto_path);
      if (possuiAlteracaoReal) { alert('Este checklist possui alterações registradas e não pode ser excluído como checklist iniciado por engano.'); return false; }
      if (itensSalvos.length) await apagarItens(vistoriaId);

      const respostaExcluir = await fetch(`${SUPABASE_URL}/rest/v1/${TABELA_VISTORIAS}?id=eq.${encodeURIComponent(vistoriaId)}`, { method: 'DELETE', headers: getHeaders('return=minimal') });
      const textoExcluir = await respostaExcluir.text(); if (!respostaExcluir.ok) throw new Error(textoExcluir || 'Não foi possível excluir a vistoria.');
      if (window.VistoriaPersist?.clearCurrent) window.VistoriaPersist.clearCurrent();
      removerPendente(vistoriaId); clearVistoriaId();
      localStorage.removeItem('checklist_nova_vistoria'); localStorage.removeItem('checklist_modelo_id'); localStorage.removeItem('checklist_modelo_nome');
      window.AgendaChecklist?.atualizar(vistoriaId, null);
      window.location.replace('checklists.html'); return true;
    } catch (erro) {
      console.error('Erro ao excluir checklist:', erro);
      alert('Não foi possível excluir o checklist.\n\n' + (erro?.message || String(erro)));
      return false;
    } finally { if (botao) { botao.disabled = false; botao.textContent = 'Cancelar checklist'; } }
  }

  function novaVistoria() { if (window.VistoriaPersist?.clearCurrent) window.VistoriaPersist.clearCurrent(); clearVistoriaId(); console.log('Vistoria atual encerrada localmente.'); }

  window.addEventListener('online', () => { setTimeout(sincronizarPendentes, 800); });
  if (navigator.onLine) setTimeout(sincronizarPendentes, 1500);

  window.VistoriaDB = { salvarVistoria, concluirVistoria, cancelarVistoria, salvarItens, uploadFoto, novaVistoria, getVistoriaId, setVistoriaId, sincronizarPendentes };
})();
