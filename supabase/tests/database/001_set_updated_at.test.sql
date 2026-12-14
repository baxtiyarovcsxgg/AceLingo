-- private.set_updated_at(): the shared timestamps trigger (task 1.9).
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(4);

create table public.ci_stamped (
  id int primary key,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ci_stamped enable row level security;
create policy ci_stamped_all on public.ci_stamped for all to authenticated using (true) with check (true);
grant select, insert, update on public.ci_stamped to authenticated;
create trigger set_updated_at before update on public.ci_stamped
  for each row execute function private.set_updated_at();

insert into public.ci_stamped (id, note, created_at, updated_at)
values (1, 'a', '2020-01-01', '2020-01-01');

update public.ci_stamped set note = 'b', created_at = '1999-01-01', updated_at = '1999-01-01' where id = 1;

select is((select created_at from public.ci_stamped where id = 1), '2020-01-01'::timestamptz,
  'created_at cannot be changed by an update');
select is((select updated_at from public.ci_stamped where id = 1), now(),
  'updated_at is set to the transaction time');

-- The trigger fires for a signed-in user, who has no EXECUTE on the function itself.
select ok(not has_function_privilege('authenticated', 'private.set_updated_at()', 'execute'),
  'authenticated cannot call set_updated_at directly');
set local role authenticated;
update public.ci_stamped set note = 'c' where id = 1;
reset role;
select is((select note from public.ci_stamped where id = 1), 'c', 'the trigger runs for authenticated updates');

select * from finish();
rollback;
