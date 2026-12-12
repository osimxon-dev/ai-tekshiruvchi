-- Ba'zi foydalanuvchilarni rate limitdan ozod qilish (backend API va bot).
-- Ustun bazada qo'lda qo'shilgan bo'lishi mumkin, shuning uchun "if not exists".
alter table public.users
  add column if not exists unlimited boolean not null default false;

-- Ozod qilish (SQL Editor'da, telegram_id o'rniga haqiqiy ID):
--   update public.users set unlimited = true where telegram_id = 123456789;
