begin;

grant insert (id) on public.cipa_eleicoes to authenticated;

alter table public.cipa_inscricoes
  add column solicitacao_id uuid,
  add unique (eleicao_id, solicitacao_id);

create function public.cipa_formulario_inscricao(p_token uuid)
returns table (empresa text, unidade text, ano_gestao smallint, inicio date, fim date, aberta boolean)
language sql stable security definer set search_path = ''
as $$
  select empresa.nome::text, eleicao.unidade, eleicao.ano_gestao,
         eleicao.inicio_inscricoes, eleicao.fim_inscricoes,
         eleicao.inscricoes_habilitadas and
           (now() at time zone 'America/Sao_Paulo')::date
             between eleicao.inicio_inscricoes and eleicao.fim_inscricoes
  from public.cipa_eleicoes as eleicao
  join public.empresas as empresa on empresa.id = eleicao.empresa_id
  where eleicao.token_inscricao = p_token;
$$;

create function public.cipa_enviar_inscricao(
  p_token uuid, p_solicitacao uuid, p_nome text, p_cargo text, p_setor text, p_apelido text
)
returns table (protocolo uuid, inscrito_em timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  eleicao public.cipa_eleicoes%rowtype;
  recibo public.cipa_inscricoes%rowtype;
  agora timestamptz;
begin
  p_nome := btrim(p_nome);
  p_cargo := btrim(p_cargo);
  p_setor := btrim(p_setor);
  p_apelido := nullif(btrim(p_apelido), '');

  if p_solicitacao is null or p_nome is null or p_cargo is null or p_setor is null
      or char_length(p_nome) not between 1 and 160
      or char_length(p_cargo) not between 1 and 120
      or char_length(p_setor) not between 1 and 120
      or char_length(p_apelido) > 80 then
    raise exception 'Confira nome, cargo, setor e apelido.';
  end if;

  select e.* into eleicao
  from public.cipa_eleicoes as e
  where e.token_inscricao = p_token
  for update;

  if not found then
    raise exception 'Link de inscrição inválido.';
  end if;

  select i.* into recibo
  from public.cipa_inscricoes as i
  where i.eleicao_id = eleicao.id and i.solicitacao_id = p_solicitacao;
  if found then
    if recibo.nome <> p_nome or recibo.cargo <> p_cargo or recibo.setor <> p_setor
        or recibo.apelido is distinct from p_apelido then
      raise exception 'Este envio já foi registrado com outros dados.';
    end if;
    return query select recibo.protocolo, recibo.inscrito_em;
    return;
  end if;

  agora := clock_timestamp();
  if not eleicao.inscricoes_habilitadas or (agora at time zone 'America/Sao_Paulo')::date
      not between eleicao.inicio_inscricoes and eleicao.fim_inscricoes then
    raise exception 'As inscrições estão fechadas.';
  end if;

  insert into public.cipa_inscricoes as i (eleicao_id, solicitacao_id, nome, cargo, setor, apelido, inscrito_em)
  values (eleicao.id, p_solicitacao, p_nome, p_cargo, p_setor, p_apelido, agora)
  returning i.* into recibo;
  return query select recibo.protocolo, recibo.inscrito_em;
end;
$$;

revoke all on function public.cipa_formulario_inscricao(uuid) from public, anon, authenticated;
revoke all on function public.cipa_enviar_inscricao(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.cipa_formulario_inscricao(uuid) to anon, authenticated;
grant execute on function public.cipa_enviar_inscricao(uuid, uuid, text, text, text, text) to anon, authenticated;

commit;
