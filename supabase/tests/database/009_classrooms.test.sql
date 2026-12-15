-- Classrooms and teacher access (task 1.18; architecture R2, R3, section 7).
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(66);

create function pg_temp.act_as(p_user uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function pg_temp.as_postgres() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

create function pg_temp.adult(p_id uuid, p_name text) returns void language sql as $$
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  values (p_id, p_name || '@example.test', now(),
    jsonb_build_object('display_name', p_name, 'residence_country', 'UZ', 'terms_accepted', true,
                       'birth_month', to_char(current_date - interval '30 years', 'YYYY-MM')));
$$;

-- Personas: ffffffff-0000-4000-8000-0000000000NN
create temp table p (name text primary key, id uuid);
insert into p values
  ('admin', 'ffffffff-0000-4000-8000-000000000001'), ('teacher', 'ffffffff-0000-4000-8000-000000000002'),
  ('teacher2', 'ffffffff-0000-4000-8000-000000000003'), ('s1', 'ffffffff-0000-4000-8000-000000000004'),
  ('s2', 'ffffffff-0000-4000-8000-000000000005'), ('suspended', 'ffffffff-0000-4000-8000-000000000006'),
  ('revoked', 'ffffffff-0000-4000-8000-000000000007'), ('left', 'ffffffff-0000-4000-8000-000000000008'),
  ('expired', 'ffffffff-0000-4000-8000-000000000009'), ('archived', 'ffffffff-0000-4000-8000-00000000000a'),
  ('deleted', 'ffffffff-0000-4000-8000-00000000000b'), ('zadmin', 'ffffffff-0000-4000-8000-00000000000c'),
  ('outsider', 'ffffffff-0000-4000-8000-00000000000d'), ('yteacher', 'ffffffff-0000-4000-8000-00000000000e'),
  ('wrongrole', 'ffffffff-0000-4000-8000-00000000000f'), ('yadmin', 'ffffffff-0000-4000-8000-000000000010'),
  ('promoted', 'ffffffff-0000-4000-8000-000000000011');
grant select on p to authenticated;
select pg_temp.adult(id, name) from p;
create function pg_temp.u(p_name text) returns uuid language sql stable as $$ select id from p where name = p_name $$;
grant execute on function pg_temp.u(text) to authenticated;

-- Organizations X, Y and Z (Z is soft-deleted later).
insert into public.organizations (id, slug, name, type, country_code) values
  ('ffffffff-0000-4000-8000-0000000000a1', 'class-x', 'X', 'school', 'UZ'),
  ('ffffffff-0000-4000-8000-0000000000a2', 'class-y', 'Y', 'school', 'UZ'),
  ('ffffffff-0000-4000-8000-0000000000a3', 'class-z', 'Z', 'school', 'UZ');
insert into public.organization_members (org_id, user_id, role)
select 'ffffffff-0000-4000-8000-0000000000a1'::uuid, pg_temp.u(n), r::public.org_role
  from (values ('admin', 'institution_admin'), ('teacher', 'teacher'), ('teacher2', 'teacher'),
               ('s1', 'student'), ('s2', 'student'), ('suspended', 'student'), ('revoked', 'student'),
               ('left', 'student'), ('expired', 'student'), ('archived', 'student'),
               ('wrongrole', 'student'), ('promoted', 'student')) as v(n, r);
insert into public.organization_members (org_id, user_id, role)
select 'ffffffff-0000-4000-8000-0000000000a2'::uuid, pg_temp.u(n), r::public.org_role
  from (values ('yadmin', 'institution_admin'), ('yteacher', 'teacher')) as v(n, r);
insert into public.organization_members (org_id, user_id, role)
select 'ffffffff-0000-4000-8000-0000000000a3'::uuid, pg_temp.u(n), r::public.org_role
  from (values ('zadmin', 'institution_admin'), ('teacher', 'teacher'), ('deleted', 'student')) as v(n, r);

-- Classrooms: C (main), C2 (teacher2 only), CA (archived later), CY (org Y), CZ (org Z).
insert into public.classrooms (id, org_id, name, language_code, framework_code) values
  ('ffffffff-0000-4000-8000-0000000000c1', 'ffffffff-0000-4000-8000-0000000000a1', 'English A2', 'en', 'cefr'),
  ('ffffffff-0000-4000-8000-0000000000c2', 'ffffffff-0000-4000-8000-0000000000a1', 'German A1', 'de', 'cefr'),
  ('ffffffff-0000-4000-8000-0000000000c3', 'ffffffff-0000-4000-8000-0000000000a1', 'Old class', 'en', null),
  ('ffffffff-0000-4000-8000-0000000000c4', 'ffffffff-0000-4000-8000-0000000000a2', 'Y class', 'en', null),
  ('ffffffff-0000-4000-8000-0000000000c5', 'ffffffff-0000-4000-8000-0000000000a3', 'Z class', 'ru', null);
create function pg_temp.c(p_name text) returns uuid language sql immutable as $$
  select case p_name when 'C' then 'ffffffff-0000-4000-8000-0000000000c1'::uuid
                     when 'C2' then 'ffffffff-0000-4000-8000-0000000000c2'::uuid
                     when 'CA' then 'ffffffff-0000-4000-8000-0000000000c3'::uuid
                     when 'CY' then 'ffffffff-0000-4000-8000-0000000000c4'::uuid
                     when 'CZ' then 'ffffffff-0000-4000-8000-0000000000c5'::uuid end $$;
grant execute on function pg_temp.c(text) to authenticated;

insert into public.classroom_members (classroom_id, org_id, user_id, role)
select pg_temp.c(c), o::uuid, pg_temp.u(n), r
  from (values ('C', 'ffffffff-0000-4000-8000-0000000000a1', 'teacher', 'teacher'),
               ('C', 'ffffffff-0000-4000-8000-0000000000a1', 's1', 'student'),
               ('C', 'ffffffff-0000-4000-8000-0000000000a1', 'suspended', 'student'),
               ('C', 'ffffffff-0000-4000-8000-0000000000a1', 'revoked', 'student'),
               ('C', 'ffffffff-0000-4000-8000-0000000000a1', 'left', 'student'),
               ('C', 'ffffffff-0000-4000-8000-0000000000a1', 'expired', 'student'),
               ('C', 'ffffffff-0000-4000-8000-0000000000a1', 'wrongrole', 'teacher'),
               ('C', 'ffffffff-0000-4000-8000-0000000000a1', 'promoted', 'student'),
               ('C2', 'ffffffff-0000-4000-8000-0000000000a1', 'teacher2', 'teacher'),
               ('C2', 'ffffffff-0000-4000-8000-0000000000a1', 's2', 'student'),
               ('CA', 'ffffffff-0000-4000-8000-0000000000a1', 'teacher', 'teacher'),
               ('CA', 'ffffffff-0000-4000-8000-0000000000a1', 'archived', 'student'),
               ('CY', 'ffffffff-0000-4000-8000-0000000000a2', 'yteacher', 'teacher'),
               ('CZ', 'ffffffff-0000-4000-8000-0000000000a3', 'teacher', 'teacher'),
               ('CZ', 'ffffffff-0000-4000-8000-0000000000a3', 'deleted', 'student')) as v(c, o, n, r);

-- What a persona can read of a classroom: classroom rows, member rows, the teacher's profile.
create function pg_temp.reads(p_class text) returns text language sql as $$
  select (select count(*) from public.classrooms where id = pg_temp.c(p_class))::text || '/'
      || (select count(*) from public.classroom_members where classroom_id = pg_temp.c(p_class))::text || '/'
      || (select count(*) from public.profiles where id = pg_temp.u('teacher'))::text $$;
grant execute on function pg_temp.reads(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Baseline: who reads classroom C (classrooms / members / teacher's profile)
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('s1'));
select is(pg_temp.reads('C'), '1/8/1', 'student of C: reads C, its members and the teacher');
select is((select count(*)::int from public.profiles where id = pg_temp.u('s2')), 0,
  'student of C: does not see a student of another classroom');
select is((select count(*)::int from public.profiles where id = pg_temp.u('admin')), 0,
  'student of C: does not see the admin''s profile');
reset role;
select pg_temp.act_as(pg_temp.u('s2'));
select is(pg_temp.reads('C'), '0/0/0', 'student of another classroom in the same org: reads nothing of C');
select is((select count(*)::int from public.profiles where id = pg_temp.u('s1')), 0,
  'student of another classroom: does not see s1''s profile');
reset role;
select pg_temp.act_as(pg_temp.u('yteacher'));
select is(pg_temp.reads('C'), '0/0/0', 'teacher in another organization: reads nothing of C');
select is((select count(*)::int from public.profiles where id = pg_temp.u('s1')), 0,
  'teacher in another organization: does not see s1');
reset role;
select pg_temp.act_as(pg_temp.u('outsider'));
select is(pg_temp.reads('C'), '0/0/0', 'outsider: reads nothing of C');
select is((select count(*)::int from public.profiles where id = pg_temp.u('s1')), 0, 'outsider: does not see s1');
reset role;
select pg_temp.act_as(pg_temp.u('teacher'));
select is(pg_temp.reads('C'), '1/8/1', 'teacher of C: reads C and its members');
select is((select count(*)::int from public.profiles where id = pg_temp.u('s1')), 1, 'teacher of C: sees s1');
select ok(private.can_teach_student(pg_temp.u('s1')), 'teacher of C: can teach s1');
select ok(not private.can_teach_student(pg_temp.u('s2')), 'teacher of C: cannot teach s2');
select is((select count(*)::int from public.organization_members where user_id = pg_temp.u('s1')), 1,
  'teacher of C: sees s1''s organization membership');
select is((select count(*)::int from public.organization_members where user_id = pg_temp.u('s2')), 0,
  'teacher of C: does not see s2''s organization membership');
reset role;
select pg_temp.act_as(pg_temp.u('admin'));
select is((select count(*)::int from public.classrooms), 3, 'admin of X: sees every classroom of X');
select is((select count(*)::int from public.profiles where id = pg_temp.u('s2')), 1,
  'admin of X: sees the profiles of X''s members');
select is((select count(*)::int from public.profiles where id = pg_temp.u('yteacher')), 0,
  'admin of X: does not see members of Y');
reset role;

-- R3: a classroom membership with the wrong organization role grants nothing.
select is(private.classroom_role(pg_temp.c('C'), pg_temp.u('wrongrole')), null,
  'a student org member listed as classroom teacher has no classroom role');
select pg_temp.act_as(pg_temp.u('wrongrole'));
select is(pg_temp.reads('C'), '0/0/0', 'wrong organization role: reads nothing of C');
select ok(not private.can_teach_student(pg_temp.u('s1')), 'wrong organization role: cannot teach s1');
select is((select count(*)::int from public.profiles where id = pg_temp.u('s1')), 0,
  'wrong organization role: does not see s1');
reset role;

-- Positive checks before the state changes below.
select pg_temp.act_as(pg_temp.u('suspended'));
select is(pg_temp.reads('C'), '1/8/1', 'before suspension: the student reads C');
reset role;
select pg_temp.act_as(pg_temp.u('archived'));
select is(pg_temp.reads('CA'), '1/2/1', 'before archiving: the student reads CA');
reset role;
select pg_temp.act_as(pg_temp.u('deleted'));
select is(pg_temp.reads('CZ'), '1/2/1', 'before the org is deleted: the student reads CZ');
reset role;

-- ---------------------------------------------------------------------------
-- R3: suspended, revoked, left, expired, org deleted, classroom archived => 0 rows at once
-- ---------------------------------------------------------------------------
update public.organization_members set status = 'suspended' where user_id = pg_temp.u('suspended');
update public.organization_members set status = 'revoked', revoked_at = now() where user_id = pg_temp.u('revoked');
update public.organization_members set status = 'left', revoked_at = now() where user_id = pg_temp.u('left');
update public.organization_members set joined_at = now() - interval '10 days', expires_at = now() - interval '1 second'
 where user_id = pg_temp.u('expired');
update public.classrooms set archived_at = now() where id = pg_temp.c('CA');
update public.organizations set deleted_at = now() where id = 'ffffffff-0000-4000-8000-0000000000a3';

select pg_temp.act_as(pg_temp.u('suspended'));
select is(pg_temp.reads('C'), '0/0/0', 'suspended: the same session reads nothing of C');
reset role;
select pg_temp.act_as(pg_temp.u('revoked'));
select is(pg_temp.reads('C'), '0/0/0', 'revoked: reads nothing of C');
reset role;
select pg_temp.act_as(pg_temp.u('left'));
select is(pg_temp.reads('C'), '0/0/0', 'left: reads nothing of C');
reset role;
select pg_temp.act_as(pg_temp.u('expired'));
select is(pg_temp.reads('C'), '0/0/0', 'expired: reads nothing of C');
reset role;
select pg_temp.act_as(pg_temp.u('archived'));
select is(pg_temp.reads('CA'), '0/0/0', 'classroom archived: its student reads nothing of it');
reset role;
select pg_temp.act_as(pg_temp.u('deleted'));
select is(pg_temp.reads('CZ'), '0/0/0', 'organization deleted: its student reads nothing of the classroom');
reset role;

select pg_temp.act_as(pg_temp.u('teacher'));
select is((select count(*)::int from public.profiles
            where id in (pg_temp.u('suspended'), pg_temp.u('revoked'), pg_temp.u('left'),
                         pg_temp.u('expired'), pg_temp.u('archived'), pg_temp.u('deleted'))), 0,
  'the teacher no longer sees any of those students');
select is((select count(*)::int from public.classroom_members where classroom_id = pg_temp.c('C')), 8,
  'the teacher still reads C''s member list');
select ok(not private.can_teach_student(pg_temp.u('suspended')) and not private.can_teach_student(pg_temp.u('deleted')),
  'the teacher cannot teach them');
select is((select count(*)::int from public.classrooms where id = pg_temp.c('CA')), 0,
  'the teacher no longer reads the archived classroom');
reset role;
select pg_temp.act_as(pg_temp.u('admin'));
select is((select count(*)::int from public.classrooms where id = pg_temp.c('CA')), 1,
  'the admin still reads the archived classroom');
reset role;

-- The rows were pruned for revoked and left members, not for a suspension.
select is((select string_agg(p.name || ':' || cm.status, ',' order by p.name)
             from public.classroom_members cm join p on p.id = cm.user_id
            where cm.classroom_id = pg_temp.c('C') and p.name in ('suspended', 'revoked', 'left')),
  'left:removed,revoked:removed,suspended:active', 'revoked and left members are removed from classrooms');

-- ---------------------------------------------------------------------------
-- Writes
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('admin'));
select lives_ok($$insert into public.classrooms (org_id, name, language_code, framework_code)
                  values ('ffffffff-0000-4000-8000-0000000000a1', '  Spanish B1 ', 'es', 'cefr')$$,
  'an admin creates a classroom');
select is((select name || ':' || (created_by = pg_temp.u('admin'))::text from public.classrooms where language_code = 'es'),
  'Spanish B1:true', 'the name is trimmed and the creator recorded by the server');
select throws_ok($$insert into public.classrooms (org_id, name, language_code)
                   values ('ffffffff-0000-4000-8000-0000000000a2', 'Into Y', 'en')$$,
  '42501', null, 'an admin cannot create a classroom in another organization');
select throws_ok($$insert into public.classroom_members (classroom_id, org_id, user_id, role)
                   values (pg_temp.c('C'), 'ffffffff-0000-4000-8000-0000000000a1', pg_temp.u('s2'), 'student')$$,
  '42501', null, 'even an admin cannot write classroom members directly');
reset role;
select is((select count(*)::int from public.audit_logs where action = 'classroom.created'
            and org_id = 'ffffffff-0000-4000-8000-0000000000a1' and actor_id = pg_temp.u('admin')), 1,
  'classroom creation is audited');

select pg_temp.act_as(pg_temp.u('teacher'));
select throws_ok($$insert into public.classrooms (org_id, name, language_code)
                   values ('ffffffff-0000-4000-8000-0000000000a1', 'Mine', 'en')$$,
  '42501', null, 'a teacher cannot create classrooms');
select lives_ok($$update public.classrooms set name = 'English A2 (morning)' where id = pg_temp.c('C')$$,
  'the teacher renames their classroom');
select throws_ok($$update public.classrooms set archived_at = now() where id = pg_temp.c('C')$$,
  '42501', 'not_org_admin', 'a teacher cannot archive the classroom');
reset role;
select pg_temp.act_as(pg_temp.u('teacher2'));
update public.classrooms set name = 'Hijacked' where id = pg_temp.c('C');
reset role;
select isnt((select name from public.classrooms where id = pg_temp.c('C')), 'Hijacked',
  'a teacher of another classroom cannot rename C');

select throws_ok($$insert into public.classroom_members (classroom_id, org_id, user_id, role)
                   values (pg_temp.c('C'), 'ffffffff-0000-4000-8000-0000000000a2', pg_temp.u('yteacher'), 'teacher')$$,
  '23503', null, 'a member whose org differs from the classroom''s is rejected by the composite key');

-- set_classroom_member
select pg_temp.act_as(pg_temp.u('teacher'));
select lives_ok($$select public.set_classroom_member(pg_temp.c('C'), pg_temp.u('s2'), 'student', true)$$,
  'the teacher adds a student of the organization');
select throws_ok($$select public.set_classroom_member(pg_temp.c('C'), pg_temp.u('teacher2'), 'teacher', true)$$,
  '42501', 'not_allowed', 'a teacher cannot add teachers');
select throws_ok($$select public.set_classroom_member(pg_temp.c('C'), pg_temp.u('outsider'), 'student', true)$$,
  '22023', 'not_org_member', 'only students of the organization can be added');
select throws_ok($$select public.set_classroom_member(pg_temp.c('C2'), pg_temp.u('s1'), 'student', true)$$,
  '42501', 'not_allowed', 'a teacher cannot add students to someone else''s classroom');
reset role;
select pg_temp.act_as(pg_temp.u('s2'));
select is(pg_temp.reads('C'), '1/9/1', 'the added student reads C at once');
select throws_ok($$select public.set_classroom_member(pg_temp.c('C'), pg_temp.u('s2'), 'student', false)$$,
  '42501', 'not_allowed', 'students cannot change classroom membership');
reset role;
select pg_temp.act_as(pg_temp.u('yadmin'));
select throws_ok($$select public.set_classroom_member(pg_temp.c('C'), pg_temp.u('s1'), 'student', false)$$,
  '42501', 'not_allowed', 'an admin of another organization cannot change C');
reset role;
select pg_temp.act_as(pg_temp.u('admin'));
select lives_ok($$select public.set_classroom_member(pg_temp.c('C'), pg_temp.u('teacher2'), 'teacher', true)$$,
  'the admin adds a teacher');
select throws_ok($$select public.set_classroom_member(pg_temp.c('C'), pg_temp.u('s1'), 'teacher', true)$$,
  '22023', 'not_org_member', 'a student cannot be made a classroom teacher');
select throws_ok($$select public.set_classroom_member(pg_temp.c('CA'), pg_temp.u('s1'), 'student', true)$$,
  '22023', 'classroom_archived', 'nobody joins an archived classroom');
reset role;
select pg_temp.act_as(pg_temp.u('teacher'));
select lives_ok($$select public.set_classroom_member(pg_temp.c('C'), pg_temp.u('s2'), 'student', false)$$,
  'the teacher removes the student');
reset role;
select pg_temp.act_as(pg_temp.u('s2'));
select is(pg_temp.reads('C'), '0/0/0', 'the removed student reads nothing of C at once');
reset role;
select is((select string_agg(action || ':' || (metadata ->> 'role'), ',' order by id) from public.audit_logs
            where target_id = pg_temp.u('s2') and metadata ->> 'classroom_id' = pg_temp.c('C')::text),
  'classroom.member_added:student,classroom.member_removed:student', 'classroom membership changes are audited');

-- A role change through the RPC removes the old classroom role.
select pg_temp.act_as(pg_temp.u('admin'));
select lives_ok($$select public.change_member_role(
                   (select id from public.organization_members where user_id = pg_temp.u('promoted')), 'teacher')$$,
  'the admin makes a student a teacher');
reset role;
select is((select status from public.classroom_members where user_id = pg_temp.u('promoted')), 'removed',
  'the old student classroom membership is removed');

-- Inventory
select ok(not has_function_privilege('anon', 'public.set_classroom_member(uuid,uuid,text,boolean)', 'execute'),
  'signed-out visitors cannot call set_classroom_member');
select ok(not has_table_privilege('authenticated', 'public.classroom_members', 'insert')
          and not has_table_privilege('authenticated', 'public.classroom_members', 'update')
          and not has_table_privilege('authenticated', 'public.classroom_members', 'delete'),
  'classroom members are written only by the RPC');
select ok(not has_table_privilege('authenticated', 'public.classrooms', 'delete'),
  'classrooms are archived, never deleted by users');
select ok(not has_column_privilege('authenticated', 'public.classrooms', 'org_id', 'update'),
  'a classroom cannot move to another organization');

select * from finish();
rollback;
