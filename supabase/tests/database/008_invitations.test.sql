-- Invitations and membership RPCs (task 1.17; architecture section 7 threat table, T5, U4).
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(95);

create function pg_temp.act_as(p_user uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
                     json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- An adult with a verified email (confirmed = false leaves it unverified).
create function pg_temp.adult(p_id uuid, p_name text, p_confirmed boolean default true) returns void language sql as $$
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  values (p_id, p_name || '@example.test', case when p_confirmed then now() end,
    jsonb_build_object('display_name', p_name, 'residence_country', 'UZ', 'terms_accepted', true,
                       'birth_month', to_char(current_date - interval '30 years', 'YYYY-MM')));
$$;

-- Personas
select pg_temp.adult('eeeeeeee-0000-4000-8000-00000000000a', 'admin');
select pg_temp.adult('eeeeeeee-0000-4000-8000-00000000000b', 'teacher');
select pg_temp.adult('eeeeeeee-0000-4000-8000-00000000000c', 'student');
select pg_temp.adult('eeeeeeee-0000-4000-8000-00000000000d', 'newcomer');
select pg_temp.adult('eeeeeeee-0000-4000-8000-00000000000e', 'outsider');
select pg_temp.adult('eeeeeeee-0000-4000-8000-00000000000f', 'otheradmin');
select pg_temp.adult('eeeeeeee-0000-4000-8000-000000000010', 'unverified', false);
select pg_temp.adult('eeeeeeee-0000-4000-8000-000000000011', 'tutor');
select pg_temp.adult('eeeeeeee-0000-4000-8000-000000000012', 'deputy');
-- An under-age student who signed in with Google: no declaration yet.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('eeeeeeee-0000-4000-8000-000000000013', 'minor@example.test', now(), '{"display_name": "minor"}');
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('eeeeeeee-0000-4000-8000-000000000014', 'minor2@example.test', now(), '{"display_name": "minor2"}');

create temp table ids (name text primary key, id uuid);
create temp table tok (name text primary key, id uuid, token text);
grant all on ids, tok to authenticated;

select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000a');
insert into ids values ('x', public.create_organization('School X', 'school-x', 'school', 'UZ'));
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000f');
insert into ids values ('y', public.create_organization('School Y', 'school-y', 'school', 'UZ'));
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000011');
insert into ids values ('p', public.ensure_personal_organization());
reset role;

insert into public.organization_members (org_id, user_id, role)
select (select id from ids where name = 'x'), u, r::public.org_role
  from (values ('eeeeeeee-0000-4000-8000-00000000000b'::uuid, 'teacher'),
               ('eeeeeeee-0000-4000-8000-00000000000c'::uuid, 'student'),
               ('eeeeeeee-0000-4000-8000-000000000012'::uuid, 'teacher')) as v(u, r);
insert into ids select 'm_student', id from public.organization_members
 where user_id = 'eeeeeeee-0000-4000-8000-00000000000c';
insert into ids select 'm_deputy', id from public.organization_members
 where user_id = 'eeeeeeee-0000-4000-8000-000000000012';
insert into ids select 'm_admin', id from public.organization_members
 where user_id = 'eeeeeeee-0000-4000-8000-00000000000a' and role = 'institution_admin';

-- ---------------------------------------------------------------------------
-- Threat: a member writes memberships or invitations directly
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000c');
select throws_ok($$update public.organization_members set role = 'institution_admin'
                    where user_id = auth.uid()$$,
  '42501', null, 'student: cannot update their own membership');
select throws_ok($$insert into public.organization_members (org_id, user_id, role)
                   select id, auth.uid(), 'institution_admin' from ids where name = 'x'$$,
  '42501', null, 'student: cannot insert a membership');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000a', 'aal2');
select throws_ok($$update public.organization_members set role = 'institution_admin'
                    where user_id = 'eeeeeeee-0000-4000-8000-00000000000c'$$,
  '42501', null, 'admin: cannot update memberships directly either');
select throws_ok($$delete from public.organization_members where user_id = 'eeeeeeee-0000-4000-8000-00000000000c'$$,
  '42501', null, 'admin: cannot delete memberships directly');
select throws_ok($$insert into public.organization_invitations (org_id, email, role, token_hash, expires_at)
                   select id, 'x@example.test', 'student', sha256('x'::bytea), now() + interval '1 day'
                     from ids where name = 'x'$$,
  '42501', null, 'admin: cannot insert invitations directly');
select throws_ok($$insert into public.student_attestations (org_id, invitation_id, basis, attested_by,
                     agreement_version, statement_version)
                   values (gen_random_uuid(), gen_random_uuid(), 'school_legal_basis', auth.uid(), 'v', 'v')$$,
  '42501', null, 'admin: cannot insert attestations directly');
reset role;

-- ---------------------------------------------------------------------------
-- invite_member: who may invite, and what
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000b');
select throws_ok($$select public.invite_member((select id from ids where name = 'x'), 'a@example.test', 'student')$$,
  '42501', 'not_org_admin', 'teachers cannot invite in Phase 1');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000c');
select throws_ok($$select public.invite_member((select id from ids where name = 'x'), 'a@example.test', 'student')$$,
  '42501', 'not_org_admin', 'students cannot invite');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000f', 'aal2');
select throws_ok($$select public.invite_member((select id from ids where name = 'x'), 'a@example.test', 'institution_admin')$$,
  '42501', 'not_org_admin', 'an admin of another organization cannot invite into X');
reset role;
select set_config('request.jwt.claims', '', true);
select throws_ok($$select public.invite_member((select id from ids where name = 'x'), 'a@example.test', 'student')$$,
  '42501', 'not_signed_in', 'no session, no invitation');

select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000a', 'aal1');
select throws_ok($$select public.invite_member((select id from ids where name = 'x'), 'boss@example.test', 'institution_admin')$$,
  '42501', 'aal2_required', 'an admin invitation needs MFA (forged AAL1 claims)');
select throws_ok($$select public.invite_member((select id from ids where name = 'x'), 'not-an-email', 'student')$$,
  '22023', 'invalid_email', 'the email must look like one');
select throws_ok($$select public.invite_member((select id from ids where name = 'x'), 'a@example.test', 'student', 15)$$,
  '22023', 'invalid_expiry', 'an invitation lives at most 14 days');
select throws_ok($$select public.invite_member((select id from ids where name = 'x'), 'student@example.test', 'student')$$,
  '23505', 'already_member', 'an active member is not invited again for the same role');
insert into tok select 'newcomer', * from public.invite_member((select id from ids where name = 'x'), ' NewComer@Example.test ', 'student');
select throws_ok($$select public.invite_member((select id from ids where name = 'x'), 'newcomer@example.test', 'student')$$,
  '23505', 'invitation_pending', 'one open invitation per address and role');
insert into tok select 'unverified', * from public.invite_member((select id from ids where name = 'x'), 'unverified@example.test', 'student');
insert into tok select 'revoked', * from public.invite_member((select id from ids where name = 'x'), 'outsider@example.test', 'teacher');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000a', 'aal2');
insert into tok select 'admin', * from public.invite_member((select id from ids where name = 'x'), 'outsider@example.test', 'institution_admin', 14);
select is((select count(*)::int from public.organization_invitations), 4, 'the admin sees the invitations of X');
reset role;

select is((select email::text from public.organization_invitations where id = (select id from tok where name = 'newcomer')),
  'newcomer@example.test', 'the address is trimmed and lower-cased');
select ok((select token_hash = sha256(convert_to((select token from tok where name = 'newcomer'), 'UTF8'))
             from public.organization_invitations where id = (select id from tok where name = 'newcomer')),
  'only the SHA-256 hash of the token is stored');
select ok((select octet_length(decode(translate(token, '-_', '+/') || '=', 'base64')) = 32 from tok where name = 'newcomer'),
  'the token carries 32 random bytes');
select is((select count(*)::int from public.organization_invitations i, tok t
            where t.name = 'newcomer' and i.token_hash = convert_to(t.token, 'UTF8')), 0,
  'the raw token is not stored');
select ok((select expires_at between now() + interval '7 days' - interval '1 minute' and now() + interval '7 days'
             from public.organization_invitations where id = (select id from tok where name = 'newcomer')),
  'invitations expire in 7 days by default');
select is((select action || ':' || (metadata ->> 'role') || ':' || (metadata ? 'email')::text from public.audit_logs
            where target_id = (select id from tok where name = 'newcomer')),
  'invitation.created:student:false', 'the invitation is audited without the email');
select ok(not has_column_privilege('authenticated', 'public.organization_invitations', 'token_hash', 'select'),
  'the token hash is not readable through the API');

select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000b');
select is((select count(*)::int from public.organization_invitations), 0, 'teachers do not see invitations');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000f');
select is((select count(*)::int from public.organization_invitations), 0,
  'an admin of another organization does not see X''s invitations');
reset role;

-- Personal organization: students only.
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000011', 'aal2');
select throws_ok($$select public.invite_member((select id from ids where name = 'p'), 'b@example.test', 'teacher')$$,
  '22023', 'personal_org_students_only', 'a personal organization cannot invite teachers');
select lives_ok($$select public.invite_member((select id from ids where name = 'p'), 'b@example.test', 'student')$$,
  'a personal organization can invite students');
reset role;

-- Rate limit: 50 per organization per hour.
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000f');
select is((select count(*)::int from generate_series(1, 50) g,
             lateral public.invite_member((select id from ids where name = 'y'), 'bulk' || g || '@example.test', 'student')),
  50, 'fifty invitations an hour are allowed');
select throws_ok($$select public.invite_member((select id from ids where name = 'y'), 'bulk51@example.test', 'student')$$,
  '54000', 'rate_limited', 'the fifty-first in an hour is refused');
reset role;

-- ---------------------------------------------------------------------------
-- revoke_invitation
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000f');
select throws_ok($$select public.revoke_invitation((select id from tok where name = 'revoked'))$$,
  '42501', 'not_org_admin', 'an admin of another organization cannot revoke X''s invitation');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000a');
select lives_ok($$select public.revoke_invitation((select id from tok where name = 'revoked'))$$,
  'the admin revokes a pending invitation');
select throws_ok($$select public.revoke_invitation((select id from tok where name = 'revoked'))$$,
  '22023', 'invitation_not_pending', 'only pending invitations can be revoked');
reset role;

-- ---------------------------------------------------------------------------
-- accept_invitation: forwarded, guessed, reused, expired
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000e');
select throws_ok($$select public.accept_invitation((select token from tok where name = 'newcomer'))$$,
  '42501', 'invitation_email_mismatch', 'a forwarded link does not work for another address');
select throws_ok($$select public.accept_invitation((select token from tok where name = 'revoked'))$$,
  '22023', 'invitation_invalid', 'a revoked invitation cannot be accepted');
select throws_ok($$select public.accept_invitation(encode(gen_random_bytes(32), 'hex'))$$,
  '22023', 'invitation_invalid', 'a guessed token matches nothing');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000010');
select throws_ok($$select public.accept_invitation((select token from tok where name = 'unverified'))$$,
  '42501', 'invitation_email_mismatch', 'an unverified email cannot accept');
reset role;

-- T5: an expired age rule closes acceptance; the invitation stays pending.
update public.age_rules set reviewed_at = current_date - 400, next_review_due = current_date - 1 where country_code = 'UZ';
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000d');
select throws_ok($$select public.accept_invitation((select token from tok where name = 'newcomer'))$$,
  '42501', 'country_not_reviewed', 'acceptance re-checks the age rule (T5)');
reset role;
update public.age_rules set reviewed_at = current_date, next_review_due = current_date + 365 where country_code = 'UZ';
select ok((select accepted_at is null from public.organization_invitations where id = (select id from tok where name = 'newcomer')),
  'a refused acceptance leaves the invitation pending');

select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000d');
select is(public.accept_invitation((select token from tok where name = 'newcomer')), (select id from ids where name = 'x'),
  'the invited user accepts and joins');
select ok(exists (select 1 from public.organizations where id = (select id from ids where name = 'x')),
  'the new member sees the organization');
select throws_ok($$select public.accept_invitation((select token from tok where name = 'newcomer'))$$,
  '22023', 'invitation_invalid', 'an invitation is single use');
reset role;
select is((select role::text || ':' || status::text from public.organization_members
            where user_id = 'eeeeeeee-0000-4000-8000-00000000000d'), 'student:active',
  'the membership carries the invitation''s role');
select ok((select accepted_by = 'eeeeeeee-0000-4000-8000-00000000000d' from public.organization_invitations
            where id = (select id from tok where name = 'newcomer')), 'the acceptance is recorded');

-- Expired invitation.
insert into public.organization_invitations (org_id, email, role, token_hash, expires_at, created_at)
select id, 'outsider@example.test', 'student', sha256(convert_to(repeat('e', 43), 'UTF8')),
       now() - interval '1 day', now() - interval '8 days'
  from ids where name = 'x';
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000e');
select throws_ok($$select public.accept_invitation(repeat('e', 43))$$,
  '22023', 'invitation_expired', 'an expired invitation cannot be accepted');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000a');
select lives_ok($$select public.invite_member((select id from ids where name = 'x'), 'outsider@example.test', 'student')$$,
  'a new invitation replaces an expired one for the same address');
reset role;

-- An admin invitation needs an adult on the accepting side too; accepted at AAL1 is fine.
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000e');
select lives_ok($$select public.accept_invitation((select token from tok where name = 'admin'))$$,
  'the outsider accepts the admin invitation');
reset role;

-- ---------------------------------------------------------------------------
-- change_member_role
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000a', 'aal1');
select throws_ok($$select public.change_member_role((select id from ids where name = 'm_admin'), 'teacher')$$,
  '42501', 'cannot_target_self', 'an admin cannot change their own role');
select throws_ok($$select public.change_member_role((select id from ids where name = 'm_deputy'), 'institution_admin')$$,
  '42501', 'aal2_required', 'promoting to admin needs MFA (forged AAL1 claims)');
select lives_ok($$select public.change_member_role((select id from ids where name = 'm_student'), 'teacher')$$,
  'an admin can make a student a teacher without MFA');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000f', 'aal2');
select throws_ok($$select public.change_member_role((select id from ids where name = 'm_deputy'), 'institution_admin')$$,
  '42501', 'not_org_admin', 'an admin of another organization cannot change X''s roles');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000b', 'aal2');
select throws_ok($$select public.change_member_role((select id from ids where name = 'm_deputy'), 'institution_admin')$$,
  '42501', 'not_org_admin', 'a teacher cannot change roles');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000a', 'aal2');
select lives_ok($$select public.change_member_role((select id from ids where name = 'm_deputy'), 'institution_admin')$$,
  'with MFA the admin promotes the deputy');
reset role;
select is((select action || ':' || (metadata ->> 'old_role') || '>' || (metadata ->> 'new_role') from public.audit_logs
            where target_id = (select id from ids where name = 'm_deputy')),
  'membership.role_changed:teacher>institution_admin', 'the role change is audited');

-- ---------------------------------------------------------------------------
-- revoke_membership: revoke, then the same session reads nothing
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000c');
select ok(exists (select 1 from public.organizations where id = (select id from ids where name = 'x')),
  'before revoking, the member sees the organization');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000a', 'aal1');
select throws_ok($$select public.revoke_membership((select id from ids where name = 'm_admin'))$$,
  '42501', 'cannot_target_self', 'an admin cannot revoke themselves');
select throws_ok($$select public.revoke_membership((select id from ids where name = 'm_deputy'))$$,
  '42501', 'aal2_required', 'revoking an admin needs MFA');
select lives_ok($$select public.revoke_membership((select id from ids where name = 'm_student'))$$,
  'the admin revokes a member');
select throws_ok($$select public.revoke_membership((select id from ids where name = 'm_student'))$$,
  '22023', 'membership_not_active', 'a revoked membership cannot be revoked twice');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000c');
select is((select count(*)::int from public.organizations where id = (select id from ids where name = 'x')), 0,
  'revoke, then the same session reads nothing of the organization');
reset role;
select is((select status::text || ':' || (revoked_by = 'eeeeeeee-0000-4000-8000-00000000000a')::text
             from public.organization_members where id = (select id from ids where name = 'm_student')),
  'revoked:true', 'the revocation records who did it');

-- ---------------------------------------------------------------------------
-- leave_organization
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000f');
select throws_ok($$select public.leave_organization((select id from ids where name = 'y'))$$,
  '23514', 'last_admin', 'the last admin cannot leave');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000011');
select throws_ok($$select public.leave_organization((select id from ids where name = 'p'))$$,
  '22023', 'personal_owner_cannot_leave', 'the owner cannot leave their personal organization');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000d');
select lives_ok($$select public.leave_organization((select id from ids where name = 'x'))$$,
  'a member leaves');
select is((select count(*)::int from public.organizations where id = (select id from ids where name = 'x')), 0,
  'after leaving, the organization is no longer visible');
select throws_ok($$select public.leave_organization((select id from ids where name = 'x'))$$,
  '22023', 'not_member', 'leaving twice is refused');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000a');
select lives_ok($$select public.leave_organization((select id from ids where name = 'x'))$$,
  'an admin can leave while another admin remains');
reset role;

-- ---------------------------------------------------------------------------
-- U4: school attestation for under-age students
-- ---------------------------------------------------------------------------
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000012', 'aal2');
insert into tok select 'minor', * from public.invite_member((select id from ids where name = 'x'), 'minor@example.test', 'student');
insert into tok select 'minor2', * from public.invite_member((select id from ids where name = 'x'), 'minor2@example.test', 'student');
insert into tok select 'teacher_inv', * from public.invite_member((select id from ids where name = 'x'), 'teacher2@example.test', 'teacher');
reset role;

select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000012', 'aal1');
select throws_ok($$select public.attest_student((select id from tok where name = 'minor'), 'school_legal_basis', 'F-1', 'v1')$$,
  '42501', 'aal2_required', 'attesting needs MFA');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000012', 'aal2');
select throws_ok($$select public.attest_student((select id from tok where name = 'minor'), 'school_legal_basis', 'F-1', 'v1')$$,
  '42501', 'no_school_agreement', 'attesting needs the current school agreement');
reset role;
insert into public.school_agreements (org_id, version, accepted_by)
select id, private.school_agreement_version(), 'eeeeeeee-0000-4000-8000-000000000012' from ids where name = 'x';
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000012', 'aal2');
select throws_ok($$select public.attest_student((select id from tok where name = 'minor'), 'school_legal_basis', 'F-1', 'v1')$$,
  '42501', 'attestation_not_allowed', 'attesting needs the country flag');
reset role;
update public.age_rules set school_attestation_ok = true where country_code = 'UZ';
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000012', 'aal2');
select throws_ok($$select public.attest_student((select id from tok where name = 'teacher_inv'), 'school_legal_basis', 'F-1', 'v1')$$,
  '22023', 'invitation_not_pending', 'only student invitations can be attested');
select throws_ok($$select public.attest_student((select id from tok where name = 'revoked'), 'school_legal_basis', 'F-1', 'v1')$$,
  '22023', 'invitation_not_pending', 'a revoked invitation cannot be attested');
insert into ids values ('att', public.attest_student((select id from tok where name = 'minor'), 'school_legal_basis', 'F-1', 'v1'));
select throws_ok($$select public.attest_student((select id from tok where name = 'minor'), 'school_legal_basis', 'F-1', 'v1')$$,
  '23505', 'already_attested', 'one attestation per invitation');
reset role;
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000f', 'aal2');
select throws_ok($$select public.attest_student((select id from tok where name = 'minor2'), 'school_legal_basis', 'F-2', 'v1')$$,
  '42501', 'not_org_admin', 'an admin of another organization cannot attest');
reset role;

-- The flag is off: still refused.
select is(private.registration_allowed('UZ', date_trunc('month', current_date - interval '13 years')::date,
                                       'school_invite', (select id from tok where name = 'minor')),
  'below_consent_age', 'with minor_onboarding off, an attested minor is still refused');
update private.feature_flags set enabled = true where name = 'minor_onboarding';

-- The attestation does not carry over to another invitation.
select is(private.registration_allowed('UZ', date_trunc('month', current_date - interval '13 years')::date,
                                       'school_invite', (select id from tok where name = 'minor2')),
  'below_consent_age', 'an attestation is bound to its own invitation');
select is(private.registration_allowed('KZ', date_trunc('month', current_date - interval '13 years')::date,
                                       'school_invite', (select id from tok where name = 'minor')),
  'country_not_reviewed', 'a resident of an unreviewed country is refused');

select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000014');
select throws_ok(format($$select public.complete_eligibility('UZ', %L::date, true, %L)$$,
                        date_trunc('month', current_date - interval '13 years')::date,
                        (select token from tok where name = 'minor')),
  '42501', 'invitation_email_mismatch', 'another student cannot use the attested invitation');
reset role;
select is((select eligibility from public.account_state where user_id = 'eeeeeeee-0000-4000-8000-000000000014'),
  'pending', 'the refused attempt stored nothing');

-- A minor whose own invitation has no attestation is refused, and the refusal is recorded.
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000014');
select is(public.complete_eligibility('UZ', date_trunc('month', current_date - interval '14 years')::date, true,
                                      (select token from tok where name = 'minor2')),
  'below_consent_age', 'without an attestation the minor is refused');
reset role;
select is((select (select eligibility from public.account_state where user_id = 'eeeeeeee-0000-4000-8000-000000000014')
                  || ':' || count(*)::text
             from public.organization_members where user_id = 'eeeeeeee-0000-4000-8000-000000000014'),
  'rejected:0', 'no membership for a refused minor');

select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000013');
select is(public.complete_eligibility('UZ', date_trunc('month', current_date - interval '13 years')::date, true,
                                      (select token from tok where name = 'minor')),
  'ok_school_attested', 'with the flag on, the attested minor becomes eligible on the school path');
reset role;
select is((select eligibility || ':' || age_basis from public.account_state
            where user_id = 'eeeeeeee-0000-4000-8000-000000000013'),
  'eligible:school_attested', 'the age basis is recorded as school_attested');
select is((select role::text || ':' || status::text from public.organization_members
            where user_id = 'eeeeeeee-0000-4000-8000-000000000013'),
  'student:active', 'the minor joins in the same transaction');
select is((select user_id from public.student_attestations where id = (select id from ids where name = 'att')),
  'eeeeeeee-0000-4000-8000-000000000013'::uuid, 'the attestation is linked to the student');

select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000013');
select throws_ok($$select public.create_organization('Kids', 'kids-org', 'company', 'UZ')$$,
  '42501', 'not_eligible', 'an attested minor cannot create organizations');
select throws_ok($$select public.ensure_personal_organization()$$,
  '42501', 'not_eligible', 'an attested minor cannot open a personal organization');
reset role;

select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-00000000000b');
select is((select count(*)::int from public.student_attestations), 0, 'teachers never see attestations');
reset role;

-- Withdrawal suspends the membership at once.
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000012');
select lives_ok($$select public.revoke_attestation((select id from ids where name = 'att'))$$,
  'the admin withdraws the attestation');
select throws_ok($$select public.revoke_attestation((select id from ids where name = 'att'))$$,
  '22023', 'attestation_not_active', 'an attestation is withdrawn once');
reset role;
select is((select status::text from public.organization_members where user_id = 'eeeeeeee-0000-4000-8000-000000000013'),
  'suspended', 'withdrawing the attestation suspends the membership');
select null from pg_temp.act_as('eeeeeeee-0000-4000-8000-000000000013');
select is((select count(*)::int from public.organizations), 0, 'the suspended student reads nothing');
reset role;

-- Production switch.
update private.feature_flags set enabled = false where name = 'minor_onboarding';
update private.deployment set environment = 'production';
select throws_ok($$update private.feature_flags set enabled = true where name = 'minor_onboarding'$$,
  '42501', 'minor_onboarding_not_reviewed',
  'minor_onboarding cannot be enabled in production without a reviewed UZ rule');
update private.deployment set environment = 'local';

-- ---------------------------------------------------------------------------
-- Inventory
-- ---------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.accept_invitation(text)', 'execute')
          and not has_function_privilege('anon', 'public.invite_member(uuid,text,public.org_role,integer)', 'execute'),
  'signed-out visitors cannot call the invitation RPCs');
select ok(not has_function_privilege('authenticated', 'private.join_by_invitation(uuid,text)', 'execute'),
  'the shared join is not callable directly');
select ok(not has_table_privilege('authenticated', 'private.feature_flags', 'update'),
  'users cannot flip feature flags');

select * from finish();
rollback;
