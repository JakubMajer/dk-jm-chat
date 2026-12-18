-- DK & JM chat – spustit jednou v Supabase: SQL Editor → New query → vložit → Run.
-- Předpoklad: v Authentication → Sign In / Providers je vypnuté "Allow new users to sign up"
-- a oba uživatelé jsou založení ručně (Authentication → Users → Add user).
-- Díky tomu je "authenticated" = jen vy dva.

-- Profily (jméno, které se zobrazuje u zpráv)
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);

-- Zprávy
create table public.messages (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text check (char_length(body) <= 5000),
  media_path text,            -- soubor v Supabase Storage (bucket "media")
  media_url text,             -- externí GIF (GIPHY)
  media_type text check (media_type in ('image', 'video', 'gif')),
  created_at timestamptz not null default now(),
  constraint message_not_empty check (
    coalesce(nullif(trim(body), ''), media_path, media_url) is not null
  )
);

create index messages_created_at_idx on public.messages (created_at desc);

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.messages enable row level security;

create policy "profiles: read" on public.profiles
  for select to authenticated using (true);
create policy "profiles: insert own" on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "messages: read" on public.messages
  for select to authenticated using (true);
create policy "messages: insert own" on public.messages
  for insert to authenticated with check (user_id = auth.uid());

-- Realtime (nové zprávy se objeví okamžitě)
alter publication supabase_realtime add table public.messages;

-- Úložiště pro obrázky / videa / GIFy (soukromé, max 50 MB na soubor)
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', false, 52428800);

create policy "media: read" on storage.objects
  for select to authenticated using (bucket_id = 'media');
create policy "media: upload to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
