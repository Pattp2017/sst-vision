begin;

create table public.cipa_inscricoes_teste (
  protocolo uuid primary key default gen_random_uuid(),
  codigo_teste uuid not null,
  solicitacao_id uuid not null,
  nome text not null check (char_length(btrim(nome)) between 1 and 160),
  cargo text not null check (char_length(btrim(cargo)) between 1 and 120),
  setor text not null check (char_length(btrim(setor)) between 1 and 120),
  apelido text check (char_length(btrim(apelido)) between 1 and 80),
  inscrito_em timestamptz not null default now(),
  unique (codigo_teste, solicitacao_id)
);

alter table public.cipa_inscricoes_teste enable row level security;
revoke all on public.cipa_inscricoes_teste from public, anon, authenticated;

create function public.cipa_enviar_inscricao_teste(
  p_token uuid, p_solicitacao uuid, p_nome text, p_cargo text, p_setor text, p_apelido text
)
returns table (protocolo uuid, inscrito_em timestamptz)
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.cipa_inscricoes_teste (codigo_teste, solicitacao_id, nome, cargo, setor, apelido)
  values (p_token, p_solicitacao, btrim(p_nome), btrim(p_cargo), btrim(p_setor), nullif(btrim(p_apelido), ''))
  on conflict (codigo_teste, solicitacao_id) do nothing;

  return query
  select teste.protocolo, teste.inscrito_em
  from public.cipa_inscricoes_teste as teste
  where teste.codigo_teste = p_token
    and teste.solicitacao_id = p_solicitacao
    and teste.nome = btrim(p_nome)
    and teste.cargo = btrim(p_cargo)
    and teste.setor = btrim(p_setor)
    and teste.apelido is not distinct from nullif(btrim(p_apelido), '');

  if not found then
    raise exception 'Este envio já foi registrado com outros dados.';
  end if;
end;
$$;

revoke all on function public.cipa_enviar_inscricao_teste(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.cipa_enviar_inscricao_teste(uuid, uuid, text, text, text, text) to anon, authenticated;

commit;
