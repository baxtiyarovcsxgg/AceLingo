-- Organizations and memberships (task 1.16; architecture section 7, T5, R7).
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(68);

create function pg_temp.act_as(p_user uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function pg_temp.adult(p_id uuid, p_name text) returns void language sql as $$
  insert into auth.users (id, email, raw_user_meta_data) values (p_id, p_name || '@example.test',
    jsonb_build_object('display_name', p_name, 'residence_country', 'UZ', 'terms_accepted', true,
                       'birth_month', to_char(current_date - interval '30 years', 'YYYY-MM')));
$$;

-- Personas
select pg_temp.adult('dddddddd-0000-4000-8000-00000000000a', 'admin');
select pg_temp.adult('dddddddd-0000-4000-8000-00000000000b', 'teacher');
select pg_temp.adult('dddddddd-0000-4000-8000-00000000000c', 'student');
select pg_temp.adult('dddddddd-0000-4000-8000-00000000000d', 'revoked');
select pg_temp.adult('dddddddd-0000-4000-8000-00000000000e', 'expired');
select pg_temp.adult('dddddddd-0000-4000-8000-00000000000f', 'otheradmin');
select pg_temp.adult('dddddddd-0000-4000-8000-000000000010', 'outsider');
select pg_temp.adult('dddddddd-0000-4000-8000-000000000011', 'platform');
select pg_temp.adult('dddddddd-0000-4000-8000-000000000012', 'deletedmember');
insert into auth.users (id, email, raw_user_meta_data) values
  ('dddddddd-0000-4000-8000-000000000013', 'pending@example.test', '{"display_name": "pending"}');
insert into private.platform_admins (user_id, reason)
values ('dddddddd-0000-4000-8000-000000000011', 'pgTAP persona');

-- Organizations X (by admin), Y (by otheradmin), Z (deleted)
select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000a');
create temp table ids as
select public.create_organization('Tashkent School', 'tashkent-school', 'school', 'UZ') as x;
grant select on ids to authenticated;
reset role;
select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000f');
insert into ids (x) select public.create_organization('Other School', 'other-school', 'school', 'uz');
reset role;

insert into public.organizations (id, slug, name, type, country_code, created_by, deleted_at)
values ('dddddddd-0000-4000-8000-0000000000aa', 'deleted-school', 'Deleted', 'school', 'UZ',
        'dddddddd-0000-4000-8000-000000000012', now());
insert into public.organization_members (org_id, user_id, role, status, revoked_at, joined_at, expires_at)
select o.id, m.user_id, m.role::public.org_role, m.status::public.membership_status, m.revoked_at, m.joined_at, m.expires_at
  from public.organizations o
  cross join (values
    ('dddddddd-0000-4000-8000-00000000000b'::uuid, 'teacher', 'active', null::timestamptz, now(), null::timestamptz),
    ('dddddddd-0000-4000-8000-00000000000c'::uuid, 'student', 'active', null, now(), null),
    ('dddddddd-0000-4000-8000-00000000000d'::uuid, 'student', 'revoked', now(), now() - interval '2 days', null),
    ('dddddddd-0000-4000-8000-00000000000e'::uuid, 'student', 'active', null, now() - interval '10 days', now() - interval '1 day')
  ) as m(user_id, role, status, revoked_at, joined_at, expires_at)
 where o.slug = 'tashkent-school';
insert into public.organization_members (org_id, user_id, role)
values ('dddddddd-0000-4000-8000-0000000000aa', 'dddddddd-0000-4000-8000-000000000012', 'institution_admin');

-- ---------------------------------------------------------------------------
-- create_organization
-- ---------------------------------------------------------------------------
select is((select count(*)::int from public.organization_members m join public.organizations o on o.id = m.org_id
            where o.slug = 'tashkent-school' and m.role = 'institution_admin'
              and m.user_id = 'dddddddd-0000-4000-8000-00000000000a'), 1,
  'the creator becomes the first institution_admin');
select is((select created_by from public.organizations where slug = 'tashkent-school'),
  'dddddddd-0000-4000-8000-00000000000a'::uuid, 'the creator is recorded');
select is((select country_code::text from public.organizations where slug = 'other-school'), 'UZ',
  'the country code is normalised');
select is((select action || ':' || (metadata ->> 'type') from public.audit_logs a
             join public.organizations o on o.id = a.org_id where o.slug = 'tashkent-school'),
  'organization.created:school', 'creation writes one audit row');

select null from pg_temp.act_as('dddddddd-0000-4000-8000-000000000010');
select throws_ok($$select public.create_organization('Mine', 'mine', 'personal', 'UZ')$$,
  '22023', 'personal_not_allowed', 'create_organization refuses the personal type');
select throws_ok($$select public.create_organization('Paris', 'paris-school', 'school', 'FR')$$,
  '22023', 'country_not_reviewed', 'an organization needs a country with a reviewed age rule');
select throws_ok($$select public.create_organization('Copy', 'tashkent-school', 'school', 'UZ')$$,
  '23505', 'slug_taken', 'slugs are unique');
select throws_ok($$select public.create_organization('Bad', 'Bad Slug!', 'school', 'UZ')$$,
  '23514', null, 'slugs must match the format');
select throws_ok($$select public.create_organization('  ', 'blank-name', 'school', 'UZ')$$,
  '23514', null, 'names cannot be blank');
select lives_ok($$select public.create_organization('One', 'outsider-1', 'company', 'UZ'),
                         public.create_organization('Two', 'outsider-2', 'company', 'UZ'),
                         public.create_organization('Three', 'outsider-3', 'company', 'UZ'),
                         public.create_organization('Four', 'outsider-4', 'company', 'UZ'),
                         public.create_organization('Five', 'outsider-5', 'company', 'UZ')$$,
  'a user may create five organizations a day');
select throws_ok($$select public.create_organization('Six', 'outsider-6', 'company', 'UZ')$$,
  '54000', 'rate_limited', 'the sixth in a day is refused');
reset role;

select null from pg_temp.act_as('dddddddd-0000-4000-8000-000000000013');
select throws_ok($$select public.create_organization('Pending', 'pending-org', 'school', 'UZ')$$,
  '42501', 'not_eligible', 'a pending account cannot create an organization');
select throws_ok($$select public.ensure_personal_organization()$$,
  '42501', 'not_eligible', 'a pending account cannot get a personal organization');
reset role;
select throws_ok($$select public.create_organization('Anon', 'anon-org', 'school', 'UZ')$$,
  '42501', null, 'the definer function refuses a caller without a session');

-- ---------------------------------------------------------------------------
-- ensure_personal_organization
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000b');
create temp table personal as select public.ensure_personal_organization() as id;
select is(public.ensure_personal_organization(), (select id from personal),
  'ensure_personal_organization is idempotent');
reset role;
select is((select type::text || ':' || name || ':' || country_code from public.organizations
            where id = (select id from personal)), 'personal:teacher:UZ',
  'the personal organization takes the owner''s name and country');
select is(array(select role::text from public.organization_members where org_id = (select id from personal) order by role::text),
  array['institution_admin', 'teacher'], 'the owner is its teacher and admin');
select is((select count(*)::int from public.organizations where personal_owner_id = 'dddddddd-0000-4000-8000-00000000000b'), 1,
  'one personal organization per user');

-- ---------------------------------------------------------------------------
-- Persona matrix: who sees which organization
-- ---------------------------------------------------------------------------
create function pg_temp.sees_x() returns boolean language sql as $$
  select exists (select 1 from public.organizations where slug = 'tashkent-school') $$;
grant execute on function pg_temp.sees_x() to authenticated;

select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000a');
select ok(pg_temp.sees_x(), 'admin: sees the organization');
select is((select count(*)::int from public.organization_members), 5, 'admin: sees all five memberships of X');
reset role;
select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000b');
select ok(pg_temp.sees_x(), 'teacher: sees the organization');
select is((select count(*)::int from public.organization_members
            where org_id = (select id from public.organizations where slug = 'tashkent-school')), 1,
  'teacher: sees only their own membership in X');
reset role;
select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000c');
select ok(pg_temp.sees_x(), 'student: sees the organization');
select is((select count(*)::int from public.organization_members), 1, 'student: sees only their own membership');
reset role;
select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000d');
select ok(not pg_temp.sees_x(), 'revoked member: no longer sees the organization');
select is((select status::text from public.organization_members), 'revoked', 'revoked member: still sees their own row');
reset role;
select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000e');
select ok(not pg_temp.sees_x(), 'expired member: no longer sees the organization');
reset role;
select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000f');
select ok(not pg_temp.sees_x(), 'admin of another organization: does not see X');
select is((select count(*)::int from public.organization_members m join public.organizations o on o.id = m.org_id
            where o.slug = 'tashkent-school'), 0, 'admin of another organization: sees no member of X');
select is((select count(*)::int from public.organizations), 1, 'admin of another organization: sees only their own');
reset role;
select null from pg_temp.act_as('dddddddd-0000-4000-8000-000000000010');
select ok(not pg_temp.sees_x(), 'outsider: does not see X');
select is((select count(*)::int from public.organization_members
            where user_id <> 'dddddddd-0000-4000-8000-000000000010'), 0, 'outsider: sees nobody else''s membership');
reset role;
select null from pg_temp.act_as('dddddddd-0000-4000-8000-000000000011', 'aal2');
select ok(pg_temp.sees_x(), 'platform admin with MFA: sees X');
select ok((select count(*) from public.organization_members) >= 7, 'platform admin with MFA: sees all memberships');
select ok(exists (select 1 from public.organizations where slug = 'deleted-school'),
  'platform admin with MFA: sees deleted organizations');
reset role;
select null from pg_temp.act_as('dddddddd-0000-4000-8000-000000000011', 'aal1');
select ok(not pg_temp.sees_x(), 'platform admin without MFA: sees nothing of X');
reset role;
select null from pg_temp.act_as('dddddddd-0000-4000-8000-000000000012');
select ok(not exists (select 1 from public.organizations where slug = 'deleted-school'),
  'member of a deleted organization: it is invisible');
select ok(not private.is_org_admin('dddddddd-0000-4000-8000-0000000000aa'),
  'member of a deleted organization: holds no active role');
reset role;

-- ---------------------------------------------------------------------------
-- Nobody writes memberships or protected columns directly
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000c');
select throws_ok($$update public.organization_members set role = 'institution_admin'$$, '42501', null,
  'student: cannot promote themselves');
select throws_ok($$insert into public.organization_members (org_id, user_id, role)
                   select id, 'dddddddd-0000-4000-8000-00000000000c', 'institution_admin'
                     from public.organizations where slug = 'tashkent-school'$$, '42501', null,
  'student: cannot add a membership');
select throws_ok($$delete from public.organization_members$$, '42501', null, 'student: cannot delete memberships');
select is_empty($$update public.organizations set name = 'Hacked' returning 1$$, 'student: cannot rename the organization');
reset role;
select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000a');
select throws_ok($$update public.organization_members set role = 'teacher'$$, '42501', null,
  'admin: cannot write memberships directly either');
select throws_ok($$insert into public.organizations (slug, name, type, country_code) values ('direct', 'Direct', 'school', 'UZ')$$,
  '42501', null, 'admin: cannot insert organizations directly');
select throws_ok($$update public.organizations set slug = 'renamed'$$, '42501', null,
  'admin: cannot change the slug');
select throws_ok($$update public.organizations set deleted_at = now()$$, '42501', null,
  'admin: cannot soft-delete directly');
select isnt_empty($$update public.organizations set name = 'Tashkent School No. 1'
                     where slug = 'tashkent-school' returning 1$$, 'admin: can rename their organization');
select is_empty($$update public.organizations set name = 'Taken over' where slug = 'other-school' returning 1$$,
  'admin: cannot rename another organization');
reset role;

-- ---------------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000a');
select is((select count(*)::int from public.audit_logs), 1, 'admin: reads the audit rows of their organization only');
select throws_ok($$select ip from public.audit_logs$$, '42501', null, 'admin: cannot read IP addresses');
select throws_ok($$update public.audit_logs set action = 'organization.renamed'$$, '42501', null,
  'admin: cannot change audit rows');
reset role;
select null from pg_temp.act_as('dddddddd-0000-4000-8000-00000000000b');
select is((select count(*)::int from public.audit_logs a join ids on ids.x = a.org_id), 0,
  'teacher: reads no audit rows of the school');
reset role;
select throws_ok($$update public.audit_logs set action = 'organization.renamed'$$, '42501', null,
  'audit rows are append-only even for the owner role');
select throws_ok($$insert into public.audit_logs (action, metadata) values ('organization.created', '{"email": "x@example.test"}')$$,
  '23514', null, 'audit metadata cannot carry personal data keys');

-- ---------------------------------------------------------------------------
-- Last-admin and personal-organization rules (deferred; checked immediately here)
-- ---------------------------------------------------------------------------
set constraints all immediate;
select throws_ok($$update public.organization_members set status = 'revoked', revoked_at = now()
                    where user_id = 'dddddddd-0000-4000-8000-00000000000a' and role = 'institution_admin'$$,
  '23514', null, 'the last active admin cannot be revoked');
select throws_ok($$delete from public.organization_members
                    where user_id = 'dddddddd-0000-4000-8000-00000000000a' and role = 'institution_admin'$$,
  '23514', null, 'the last active admin cannot be deleted');
select throws_ok($$update public.organization_members set expires_at = now() + interval '1 millisecond', joined_at = now() - interval '1 day'
                    where user_id = 'dddddddd-0000-4000-8000-00000000000a' and role = 'institution_admin';
                   update public.organization_members set expires_at = now() - interval '1 second'
                    where user_id = 'dddddddd-0000-4000-8000-00000000000a' and role = 'institution_admin'$$,
  '23514', null, 'the last admin cannot be expired');
select lives_ok($$insert into public.organization_members (org_id, user_id, role)
                   select id, 'dddddddd-0000-4000-8000-00000000000b', 'institution_admin'
                     from public.organizations where slug = 'tashkent-school';
                  update public.organization_members set status = 'left', revoked_at = now()
                    where user_id = 'dddddddd-0000-4000-8000-00000000000a' and role = 'institution_admin'$$,
  'with a second admin, the first can leave');
select throws_ok($$insert into public.organization_members (org_id, user_id, role)
                   values ((select id from personal), 'dddddddd-0000-4000-8000-00000000000c', 'teacher')$$,
  '23514', null, 'nobody but the owner teaches in a personal organization');
select lives_ok($$insert into public.organization_members (org_id, user_id, role)
                  values ((select id from personal), 'dddddddd-0000-4000-8000-00000000000c', 'student')$$,
  'students can join a personal organization');
select lives_ok($$delete from public.organization_members
                   where org_id = (select id from personal) and role = 'institution_admin'$$,
  'the last-admin rule does not apply to personal organizations');
set constraints all deferred;

-- ---------------------------------------------------------------------------
-- MFA and T5
-- ---------------------------------------------------------------------------
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), 'dddddddd-0000-4000-8000-000000000010', 'totp 1', 'totp', 'verified', now(), now());
select null from pg_temp.act_as('dddddddd-0000-4000-8000-000000000010', 'aal1');
select throws_ok($$select public.create_organization('Later', 'later-org', 'school', 'UZ')$$,
  '42501', 'not_signed_in', 'an MFA user at aal1 cannot create an organization');
select is((select count(*)::int from public.organizations), 0, 'an MFA user at aal1 sees no organization');
reset role;

select is_empty($$
  select p.oid::regprocedure::text
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private')
     and p.prosrc ~* 'insert\s+into\s+public\.(organization_members|account_state)'
     and p.prosrc !~* '(registration_allowed|apply_eligibility|assert_can_join)'$$,
  'T5: every function that inserts memberships or account state runs the age gate');
select ok(position('registration_allowed' in (select prosrc from pg_proc where oid = 'private.assert_can_join()'::regprocedure)) > 0,
  'T5: the shared membership check calls registration_allowed');
select ok(not has_function_privilege('anon', 'public.create_organization(text,text,public.org_type,text)', 'execute')
          and not has_function_privilege('anon', 'public.ensure_personal_organization()', 'execute'),
  'signed-out visitors cannot call the organization RPCs');
select ok(not has_function_privilege('authenticated', 'private.audit(text,uuid,text,uuid,jsonb)', 'execute'),
  'users cannot write audit rows themselves');
select ok(not has_table_privilege('authenticated', 'private.platform_admins', 'select'),
  'platform admins are not readable through the API');

select * from finish();
rollback;
