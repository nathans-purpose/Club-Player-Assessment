-- Meddelanden: "Skicka som bild" (TJ, 2026-12-29). A recipient whose role
-- can't open what is sent along can still see that one thing, as it looked
-- when it was sent, and nothing else: a read-only copy kept with the message,
-- with no links into the rest of the app. The writer only copies what they
-- may read themselves (the app builds it with the writer's own rights), and
-- only the conversation's people read it.

create table public.message_snapshots (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  thread_id uuid not null references public.message_threads (id) on delete cascade,
  -- Which attachment of the message it copies, e.g. "match:<id>".
  attachment_key text not null check (attachment_key ~ '^[a-z]+:[0-9a-f-]{36}(/[A-Za-z0-9_-]{1,40})?$'),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 32768),
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (message_id, attachment_key)
);
create index message_snapshots_thread_idx on public.message_snapshots (thread_id);

alter table public.message_snapshots enable row level security;
revoke all on public.message_snapshots from anon;
grant select, insert on public.message_snapshots to authenticated;

create policy message_snapshots_select on public.message_snapshots for select to authenticated
  using (public.is_message_thread_member(thread_id));
-- Only with one's own message, in a conversation one is in.
create policy message_snapshots_insert on public.message_snapshots for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_message_thread_member(thread_id)
    and exists (
      select 1 from public.messages m
      where m.id = message_id and m.thread_id = message_snapshots.thread_id and m.author_id = auth.uid()
    )
  );
