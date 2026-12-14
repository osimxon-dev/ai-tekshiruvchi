-- Foydalanuvchi izolyatsiyasini chuqurlashtirish: match_chunks da d.user_id = p_user_id sharti.
create or replace function public.match_chunks(
  query_embedding extensions.vector(768),
  p_user_id       uuid,
  p_document_ids  uuid[] default null,
  match_count     integer default 5
)
returns table (
  id            uuid,
  document_id   uuid,
  document_name text,
  chunk_index   integer,
  page          integer,
  content       text,
  similarity    double precision
)
language sql
stable
set search_path = public, extensions
set hnsw.iterative_scan = relaxed_order
as $$
  select
    c.id,
    c.document_id,
    d.name as document_name,
    c.chunk_index,
    c.page,
    c.content,
    1 - (c.embedding <=> query_embedding) as similarity
  from public.chunks c
  join public.documents d on d.id = c.document_id
  where c.user_id = p_user_id
    and d.user_id = p_user_id
    and d.status = 'ready'
    and (p_document_ids is null or c.document_id = any (p_document_ids))
  order by c.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 50);
$$;

revoke execute on function public.match_chunks from public, anon, authenticated;
grant execute on function public.match_chunks to service_role;
