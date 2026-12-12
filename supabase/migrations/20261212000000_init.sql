-- 1-bosqich: foydalanuvchilar, hujjatlar, vektorli bo'laklar va qidiruv funksiyasi.
-- Embedding o'lchami (768) EMBEDDING_DIMENSIONS env qiymati bilan bir xil bo'lishi SHART.

create extension if not exists vector with schema extensions;

-- Foydalanuvchilar: bot'da Telegram ID orqali aniqlanadi.
create table public.users (
  id          uuid primary key default gen_random_uuid(),
  telegram_id bigint not null unique,
  created_at  timestamptz not null default now()
);

-- Yuklangan hujjatlar (asl fayl Supabase Storage'da).
create table public.documents (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users (id) on delete cascade,
  name         text not null,
  mime_type    text not null,
  storage_path text not null unique,
  page_count   integer,
  chunk_count  integer not null default 0,
  status       text not null default 'processing'
               check (status in ('processing', 'ready', 'failed')),
  error        text,
  created_at   timestamptz not null default now()
);

create index documents_user_id_idx on public.documents (user_id, created_at desc);

-- Hujjat bo'laklari va ularning embeddinglari.
create table public.chunks (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id     uuid not null references public.users (id) on delete cascade,
  chunk_index integer not null,
  page        integer,                     -- PDF: sahifa raqami; DOCX/TXT: null
  content     text not null,               -- asl matn (javobda ko'rsatiladi)
  embedding   extensions.vector(768) not null,
  created_at  timestamptz not null default now(),
  unique (document_id, chunk_index)
);

create index chunks_document_id_idx on public.chunks (document_id);
create index chunks_user_id_idx on public.chunks (user_id);
-- Kosinus masofa bo'yicha taxminiy eng yaqin qo'shni qidiruvi.
create index chunks_embedding_hnsw_idx
  on public.chunks using hnsw (embedding extensions.vector_cosine_ops);

-- RLS yoqiladi, siyosat yo'q: faqat service_role (backend) kira oladi.
alter table public.users enable row level security;
alter table public.documents enable row level security;
alter table public.chunks enable row level security;

-- Savolga eng o'xshash bo'laklarni qaytaradi.
-- p_document_ids null bo'lsa — foydalanuvchining barcha tayyor hujjatlari bo'yicha.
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
-- pgvector ≥ 0.8: HNSW filtr (user_id/document_id) tufayli natijalar kamayib qolmasligi uchun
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
    and d.status = 'ready'
    and (p_document_ids is null or c.document_id = any (p_document_ids))
  order by c.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 50);
$$;

revoke execute on function public.match_chunks from public, anon, authenticated;
grant execute on function public.match_chunks to service_role;

-- Asl fayllar uchun yopiq (private) bucket.
insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;
