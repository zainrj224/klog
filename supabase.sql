create table if not exists sync_ops(id text primary key, entity text, op text, payload jsonb, created_at timestamptz);
alter table sync_ops enable row level security;
create policy "anon rw" on sync_ops for all using (true) with check (true); -- tighten with Supabase Auth before production
