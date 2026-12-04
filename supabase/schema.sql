-- Run this once in your Supabase SQL Editor.

create table if not exists public.flows (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null default '',
  edit_token text not null default '',
  state jsonb not null,
  summary text not null default '',
  thumb_url text not null default ''
);

-- Safe migration if you already created public.flows earlier:
alter table public.flows
  add column if not exists name text not null default '',
  add column if not exists edit_token text not null default '';

alter table public.flows enable row level security;

drop policy if exists "Public read flows" on public.flows;
create policy "Public read flows"
  on public.flows
  for select
  using (true);

insert into storage.buckets (id, name, public)
values ('flow-thumbs', 'flow-thumbs', true)
on conflict (id) do nothing;

drop policy if exists "Public read flow thumbs" on storage.objects;
create policy "Public read flow thumbs"
  on storage.objects
  for select
  using (bucket_id = 'flow-thumbs');
