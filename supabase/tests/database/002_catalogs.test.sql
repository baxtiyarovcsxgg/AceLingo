-- Catalog tables (task 1.10): reference data, composite foreign keys, read-only access.
begin;

create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public;

select plan(19);

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------
select is((select count(*)::int from public.ui_locales where is_enabled), 13, '13 interface locales are enabled');
select is((select direction from public.ui_locales where code = 'ar'), 'rtl', 'Arabic interface is right-to-left');
select is((select count(*)::int from public.languages where is_learnable), 13, '13 learnable languages');
select is(
  array(select framework_code || ':' || count(*) from public.proficiency_levels
         group by framework_code order by framework_code),
  array['acelingo_levels:5', 'cefr:6', 'hsk:9', 'jlpt:5', 'topik:6'],
  'each framework has its levels'
);
select is_empty(
  $$select l.code from public.languages l
     where l.is_learnable
       and (select count(*) from public.language_frameworks f
             where f.language_code = l.code and f.is_default) <> 1$$,
  'every learnable language has exactly one default framework'
);
select is(
  array(select language_code || ':' || framework_code from public.language_frameworks
         where is_default and language_code in ('ja', 'ko', 'zh') order by 1),
  array['ja:jlpt', 'ko:topik', 'zh:hsk'],
  'Japanese, Korean and Chinese default to their own framework'
);
select is_empty(
  $$select code from public.proficiency_levels
     where framework_code <> 'cefr' and mapping_quality <> 'approximate'$$,
  'only CEFR levels claim an official CEFR band'
);

-- ---------------------------------------------------------------------------
-- Composite foreign keys (done-when for task 1.10)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.language_level_coverage (language_code, framework_code, level_id)
    select 'ja', 'jlpt', id from public.proficiency_levels
     where framework_code = 'topik' and code = 'TOPIK_3'$$,
  '23503', null,
  'a TOPIK level cannot be recorded under JLPT'
);
select throws_ok(
  $$insert into public.language_level_coverage (language_code, framework_code, level_id)
    select 'ko', 'jlpt', id from public.proficiency_levels
     where framework_code = 'jlpt' and code = 'N3'$$,
  '23503', null,
  'a framework the language does not use is rejected'
);
select lives_ok(
  $$insert into public.language_level_coverage (language_code, framework_code, level_id)
    select 'ja', 'jlpt', id from public.proficiency_levels
     where framework_code = 'jlpt' and code = 'N3'$$,
  'a matching language, framework and level is accepted'
);

-- ---------------------------------------------------------------------------
-- Other constraints
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into public.language_frameworks (language_code, framework_code, is_default)
    values ('ja', 'acelingo_levels', true)$$,
  '23505', null,
  'a language cannot have two default frameworks'
);
select throws_ok(
  $$insert into public.proficiency_levels (framework_code, code, rank, cefr_min, cefr_max)
    values ('acelingo_levels', 'X', 9, 'C1', 'A1')$$,
  '23514', null,
  'cefr_min must not be above cefr_max'
);
select throws_ok(
  $$delete from public.proficiency_frameworks where code = 'jlpt'$$,
  '23503', null,
  'a framework in use cannot be deleted'
);

-- ---------------------------------------------------------------------------
-- Access: everyone reads, nobody writes through the API
-- ---------------------------------------------------------------------------
set local role anon;
select is((select count(*)::int from public.languages), 13, 'signed-out visitors can read languages');
select is((select count(*)::int from public.proficiency_levels), 31, 'signed-out visitors can read levels');
select throws_ok(
  $$insert into public.languages (code, name_native, script, direction) values ('xx', 'X', 'Latn', 'ltr')$$,
  '42501', null,
  'anon cannot add a language'
);
reset role;

set local role authenticated;
select is((select count(*)::int from public.ui_locales), 13, 'signed-in users can read interface locales');
select throws_ok(
  $$update public.languages set is_learnable = false where code = 'en'$$,
  '42501', null,
  'signed-in users cannot change a language'
);
select throws_ok(
  $$delete from public.proficiency_levels$$,
  '42501', null,
  'signed-in users cannot delete levels'
);
reset role;

select * from finish();
rollback;
