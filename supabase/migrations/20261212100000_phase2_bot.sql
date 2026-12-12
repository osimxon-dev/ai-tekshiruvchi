-- 2-bosqich: tanlangan hujjat, suhbat tarixi va desktop ulanish kodlari.

-- Foydalanuvchi hozir qaysi hujjat bo'yicha savol beryapti (o'chirilsa — null).
alter table public.users
  add column selected_document_id uuid references public.documents (id) on delete set null;

-- Suhbat tarixi (bot va desktop bir xil tarixni ko'radi). Javob mantig'ida ishlatilmaydi.
create table public.chat_messages (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users (id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  content    text not null,
  sources    jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index chat_messages_user_idx on public.chat_messages (user_id, created_at desc);

-- Desktop uchun bir martalik kodlar: faqat sha256 xeshi saqlanadi.
create table public.connect_codes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users (id) on delete cascade,
  code_hash  text not null,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create unique index connect_codes_active_hash_idx on public.connect_codes (code_hash) where used_at is null;
create index connect_codes_user_idx on public.connect_codes (user_id);

alter table public.chat_messages enable row level security;
alter table public.connect_codes enable row level security;

-- 3-bosqich (desktop) uchun: kodni atomar ishlatadi, foydalanuvchi ID sini qaytaradi.
-- Muddati o'tgan yoki ishlatilgan kod uchun hech narsa qaytarmaydi.
create or replace function public.redeem_connect_code(p_code_hash text)
returns uuid
language sql
volatile
set search_path = public
as $$
  update public.connect_codes
     set used_at = now()
   where code_hash = p_code_hash
     and used_at is null
     and expires_at > now()
  returning user_id;
$$;

revoke execute on function public.redeem_connect_code from public, anon, authenticated;
grant execute on function public.redeem_connect_code to service_role;
