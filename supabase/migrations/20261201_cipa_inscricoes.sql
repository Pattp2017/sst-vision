begin;

create table public.cipa_eleicoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id),
  responsavel_id uuid not null default auth.uid() references auth.users(id),
  unidade text check (char_length(unidade) <= 160),
  ano_gestao smallint not null check (ano_gestao between 2000 and 2199),
  inicio_inscricoes date not null,
  fim_inscricoes date not null,
  token_inscricao uuid not null unique default gen_random_uuid(),
  inscricoes_habilitadas boolean not null default false,
  criado_em timestamptz not null default now(),
  constraint cipa_eleicoes_periodo_valido check (inicio_inscricoes <= fim_inscricoes)
);

create table public.cipa_inscricoes (
  protocolo uuid primary key default gen_random_uuid(),
  eleicao_id uuid not null references public.cipa_eleicoes(id),
  nome text not null check (char_length(btrim(nome)) between 1 and 160),
  cargo text not null check (char_length(btrim(cargo)) between 1 and 120),
  setor text not null check (char_length(btrim(setor)) between 1 and 120),
  apelido text check (char_length(btrim(apelido)) between 1 and 80),
  inscrito_em timestamptz not null default now()
);

create index cipa_eleicoes_responsavel_idx on public.cipa_eleicoes (responsavel_id);
create index cipa_inscricoes_eleicao_data_idx on public.cipa_inscricoes (eleicao_id, inscrito_em);

alter table public.cipa_eleicoes enable row level security;
alter table public.cipa_inscricoes enable row level security;

revoke all on public.cipa_eleicoes, public.cipa_inscricoes from public, anon, authenticated;

grant select on public.cipa_eleicoes, public.cipa_inscricoes to authenticated;
grant insert (empresa_id, unidade, ano_gestao, inicio_inscricoes, fim_inscricoes, inscricoes_habilitadas)
  on public.cipa_eleicoes to authenticated;
grant update (unidade, ano_gestao, inicio_inscricoes, fim_inscricoes, inscricoes_habilitadas)
  on public.cipa_eleicoes to authenticated;

create policy cipa_eleicoes_consultar_proprias on public.cipa_eleicoes
  for select to authenticated
  using (responsavel_id = (select auth.uid()));

create policy cipa_eleicoes_criar_proprias on public.cipa_eleicoes
  for insert to authenticated
  with check (responsavel_id = (select auth.uid()));

create policy cipa_eleicoes_atualizar_proprias on public.cipa_eleicoes
  for update to authenticated
  using (responsavel_id = (select auth.uid()))
  with check (responsavel_id = (select auth.uid()));

create policy cipa_inscricoes_consultar_por_eleicao on public.cipa_inscricoes
  for select to authenticated
  using (exists (
    select 1
    from public.cipa_eleicoes as eleicao
    where eleicao.id = eleicao_id
      and eleicao.responsavel_id = (select auth.uid())
  ));

commit;
