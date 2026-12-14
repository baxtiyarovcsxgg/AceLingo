-- Task 1.10: catalog tables and their reference data.
-- Design: architecture section 6 ("Proficiency framework"), ADR 0009, ADR 0014.
-- Catalogs change only through migrations. Everyone, including signed-out visitors, may read
-- them; nobody may write them through the API.

-- ---------------------------------------------------------------------------
-- Interface locales. Mirrors src/modules/i18n/locales.ts (a unit test keeps them in sync).
-- ---------------------------------------------------------------------------
create table public.ui_locales (
  code        text primary key check (code ~ '^[a-z]{2,3}(-[A-Z][a-z]{3})?(-[A-Z]{2})?$'),
  name_native text not null check (length(name_native) between 1 and 40),
  direction   text not null check (direction in ('ltr', 'rtl')),
  is_enabled  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Learning languages (independent of the interface locale, ADR 0004).
-- ---------------------------------------------------------------------------
create table public.languages (
  code         text primary key check (code ~ '^[a-z]{2,3}(-[A-Z][a-z]{3})?(-[A-Z]{2})?$'),
  name_native  text not null check (length(name_native) between 1 and 40),
  script       text not null check (script ~ '^[A-Z][a-z]{3}$'),  -- ISO 15924
  direction    text not null check (direction in ('ltr', 'rtl')),
  is_learnable boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Proficiency frameworks and their ordered levels (ADR 0009).
-- ---------------------------------------------------------------------------
create type public.cefr_band as enum ('A1', 'A2', 'B1', 'B2', 'C1', 'C2');

create table public.proficiency_frameworks (
  code          text primary key check (code ~ '^[a-z0-9_]{2,32}$'),
  name          text not null check (length(name) between 1 and 80),
  authority_url text check (authority_url ~ '^https://'),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.proficiency_levels (
  id              uuid primary key default gen_random_uuid(),
  framework_code  text not null references public.proficiency_frameworks on delete restrict,
  code            text not null check (code ~ '^[A-Za-z0-9_]{1,32}$'),  -- 'B1', 'N3', 'TOPIK_4'
  rank            smallint not null check (rank between 1 and 20),
  cefr_min        public.cefr_band,
  cefr_max        public.cefr_band,
  mapping_quality text not null default 'approximate'
                    check (mapping_quality in ('official', 'approximate', 'none')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (framework_code, code),
  unique (framework_code, rank),
  unique (framework_code, id),  -- target for composite foreign keys
  check (cefr_min is null or cefr_max is null or cefr_min <= cefr_max),
  check ((mapping_quality = 'none') = (cefr_min is null and cefr_max is null))
);

-- Which frameworks a language uses; exactly one default per language.
create table public.language_frameworks (
  language_code  text not null references public.languages on delete restrict,
  framework_code text not null references public.proficiency_frameworks on delete restrict,
  is_default     boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (language_code, framework_code)
);
create unique index language_frameworks_one_default
  on public.language_frameworks (language_code) where is_default;
create index language_frameworks_framework_code_idx on public.language_frameworks (framework_code);

-- Which levels have published content. Written by the content system from Phase 2; empty now,
-- so the interface shows every level as "coming soon".
create table public.language_level_coverage (
  language_code  text not null,
  framework_code text not null,
  level_id       uuid not null,
  status         text not null default 'none' check (status in ('none', 'beta', 'published')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (language_code, level_id),
  foreign key (language_code, framework_code)
    references public.language_frameworks on delete cascade,
  foreign key (framework_code, level_id)
    references public.proficiency_levels (framework_code, id) on delete cascade
);
create index language_level_coverage_language_framework_idx
  on public.language_level_coverage (language_code, framework_code);
create index language_level_coverage_framework_level_idx
  on public.language_level_coverage (framework_code, level_id);

-- ---------------------------------------------------------------------------
-- Timestamps, RLS, grants: read-only for everyone.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['ui_locales', 'languages', 'proficiency_frameworks',
                           'proficiency_levels', 'language_frameworks', 'language_level_coverage']
  loop
    execute format('create trigger set_updated_at before update on public.%I '
                   'for each row execute function private.set_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)',
                   t || '_read', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Reference data.
-- ---------------------------------------------------------------------------
insert into public.ui_locales (code, name_native, direction, is_enabled) values
  ('en', 'English',   'ltr', true),
  ('ru', 'Русский',   'ltr', true),
  ('uz', 'Oʻzbekcha', 'ltr', true),
  ('de', 'Deutsch',   'ltr', true),
  ('es', 'Español',   'ltr', true),
  ('fr', 'Français',  'ltr', true),
  ('ar', 'العربية',   'rtl', true),
  ('zh', '中文',       'ltr', true),
  ('ko', '한국어',      'ltr', true),
  ('ja', '日本語',      'ltr', true),
  ('pt', 'Português', 'ltr', true),
  ('tr', 'Türkçe',    'ltr', true),
  ('it', 'Italiano',  'ltr', true);

insert into public.languages (code, name_native, script, direction, is_learnable) values
  ('en', 'English',   'Latn', 'ltr', true),
  ('ru', 'Русский',   'Cyrl', 'ltr', true),
  ('uz', 'Oʻzbekcha', 'Latn', 'ltr', true),
  ('de', 'Deutsch',   'Latn', 'ltr', true),
  ('es', 'Español',   'Latn', 'ltr', true),
  ('fr', 'Français',  'Latn', 'ltr', true),
  ('ar', 'العربية',   'Arab', 'rtl', true),
  ('zh', '中文',       'Hans', 'ltr', true),
  ('ko', '한국어',      'Kore', 'ltr', true),
  ('ja', '日本語',      'Jpan', 'ltr', true),
  ('pt', 'Português', 'Latn', 'ltr', true),
  ('tr', 'Türkçe',    'Latn', 'ltr', true),
  ('it', 'Italiano',  'Latn', 'ltr', true);

insert into public.proficiency_frameworks (code, name, authority_url) values
  ('cefr',            'Common European Framework of Reference for Languages',
                      'https://www.coe.int/en/web/common-european-framework-reference-languages'),
  ('jlpt',            'Japanese-Language Proficiency Test', 'https://www.jlpt.jp/e/'),
  ('topik',           'Test of Proficiency in Korean',      'https://www.topik.go.kr/'),
  ('hsk',             'Hanyu Shuiping Kaoshi (HSK 3.0)',    'https://www.chinesetest.cn/'),
  ('acelingo_levels', 'AceLingo levels',                     null);

-- CEFR levels are the bands themselves. Bands for JLPT, TOPIK, HSK and AceLingo levels are
-- approximate and disputed; the interface labels them "about", never as an equivalence.
insert into public.proficiency_levels (framework_code, code, rank, cefr_min, cefr_max, mapping_quality) values
  ('cefr', 'A1', 1, 'A1', 'A1', 'official'),
  ('cefr', 'A2', 2, 'A2', 'A2', 'official'),
  ('cefr', 'B1', 3, 'B1', 'B1', 'official'),
  ('cefr', 'B2', 4, 'B2', 'B2', 'official'),
  ('cefr', 'C1', 5, 'C1', 'C1', 'official'),
  ('cefr', 'C2', 6, 'C2', 'C2', 'official'),

  ('jlpt', 'N5', 1, 'A1', 'A1', 'approximate'),
  ('jlpt', 'N4', 2, 'A2', 'A2', 'approximate'),
  ('jlpt', 'N3', 3, 'B1', 'B1', 'approximate'),
  ('jlpt', 'N2', 4, 'B2', 'B2', 'approximate'),
  ('jlpt', 'N1', 5, 'B2', 'C1', 'approximate'),

  ('topik', 'TOPIK_1', 1, 'A1', 'A1', 'approximate'),
  ('topik', 'TOPIK_2', 2, 'A2', 'A2', 'approximate'),
  ('topik', 'TOPIK_3', 3, 'B1', 'B1', 'approximate'),
  ('topik', 'TOPIK_4', 4, 'B1', 'B2', 'approximate'),
  ('topik', 'TOPIK_5', 5, 'B2', 'C1', 'approximate'),
  ('topik', 'TOPIK_6', 6, 'C1', 'C1', 'approximate'),

  ('hsk', 'HSK_1', 1, 'A1', 'A1', 'approximate'),
  ('hsk', 'HSK_2', 2, 'A1', 'A2', 'approximate'),
  ('hsk', 'HSK_3', 3, 'A2', 'A2', 'approximate'),
  ('hsk', 'HSK_4', 4, 'A2', 'B1', 'approximate'),
  ('hsk', 'HSK_5', 5, 'B1', 'B1', 'approximate'),
  ('hsk', 'HSK_6', 6, 'B1', 'B2', 'approximate'),
  ('hsk', 'HSK_7', 7, 'B2', 'C1', 'approximate'),
  ('hsk', 'HSK_8', 8, 'C1', 'C1', 'approximate'),
  ('hsk', 'HSK_9', 9, 'C1', 'C2', 'approximate'),

  ('acelingo_levels', 'BEGINNER',     1, 'A1', 'A1', 'approximate'),
  ('acelingo_levels', 'ELEMENTARY',   2, 'A2', 'A2', 'approximate'),
  ('acelingo_levels', 'INTERMEDIATE', 3, 'B1', 'B1', 'approximate'),
  ('acelingo_levels', 'UPPER',        4, 'B2', 'B2', 'approximate'),
  ('acelingo_levels', 'ADVANCED',     5, 'C1', 'C2', 'approximate');

-- Japanese, Korean and Chinese default to their own framework, with CEFR also allowed for
-- Japanese. Every other language uses CEFR. acelingo_levels is for a language added later
-- that has no external framework.
insert into public.language_frameworks (language_code, framework_code, is_default)
select code, 'cefr', true from public.languages where code not in ('ja', 'ko', 'zh');

insert into public.language_frameworks (language_code, framework_code, is_default) values
  ('ja', 'jlpt',  true),
  ('ja', 'cefr',  false),
  ('ko', 'topik', true),
  ('zh', 'hsk',   true);
