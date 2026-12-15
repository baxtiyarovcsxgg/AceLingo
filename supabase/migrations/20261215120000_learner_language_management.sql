-- Task 1.21: managing learner languages after onboarding (architecture S3, section 10).
-- Status and the primary language now change only through definer functions, so the
-- ten-language limit holds when an archived language comes back and exactly one active
-- language stays primary.

-- Direct status updates could restore an archived language past the limit.
revoke update (status) on public.learner_languages from authenticated;

-- Pauses, resumes, archives or restores one of the caller's languages. The primary language
-- cannot be archived; the caller makes another language primary first.
create function public.set_learner_language_status(p_learner_language uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_eligible_user();
  v_row public.learner_languages;
begin
  if p_status is null or p_status not in ('active', 'paused', 'archived') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  select * into v_row from public.learner_languages
   where id = p_learner_language and user_id = v_user for update;
  if v_row.id is null then
    raise exception 'not_found' using errcode = '42501';
  end if;
  if p_status = 'archived' and v_row.is_primary then
    raise exception 'primary_language_archived' using errcode = '23514';
  end if;
  if v_row.status = 'archived' and p_status <> 'archived'
     and (select count(*) from public.learner_languages
           where user_id = v_user and status <> 'archived') >= 10 then
    raise exception 'too_many_languages' using errcode = '54000';
  end if;
  update public.learner_languages set status = p_status where id = v_row.id;
end
$$;
revoke execute on function public.set_learner_language_status(uuid, text) from public, anon;
grant execute on function public.set_learner_language_status(uuid, text) to authenticated;

-- Makes one of the caller's active or paused languages the primary one.
create function public.set_primary_language(p_learner_language uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := private.assert_eligible_user();
begin
  if not exists (select 1 from public.learner_languages
                  where id = p_learner_language and user_id = v_user and status <> 'archived') then
    raise exception 'not_found' using errcode = '42501';
  end if;
  -- Serialise concurrent calls for the same user on their rows.
  perform 1 from public.learner_languages where user_id = v_user for update;
  update public.learner_languages set is_primary = false
   where user_id = v_user and is_primary and id <> p_learner_language;
  update public.learner_languages set is_primary = true where id = p_learner_language;
end
$$;
revoke execute on function public.set_primary_language(uuid) from public, anon;
grant execute on function public.set_primary_language(uuid) to authenticated;
