export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      account_state: {
        Row: {
          age_basis: string;
          age_declared_at: string | null;
          birth_month: string | null;
          created_at: string;
          deletion_requested_at: string | null;
          deletion_scheduled_for: string | null;
          eligibility: string;
          eligibility_checked_at: string | null;
          eligibility_reason: string | null;
          onboarding_intent: string | null;
          onboarding_step: string;
          residence_country: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          age_basis?: string;
          age_declared_at?: string | null;
          birth_month?: string | null;
          created_at?: string;
          deletion_requested_at?: string | null;
          deletion_scheduled_for?: string | null;
          eligibility?: string;
          eligibility_checked_at?: string | null;
          eligibility_reason?: string | null;
          onboarding_intent?: string | null;
          onboarding_step?: string;
          residence_country?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          age_basis?: string;
          age_declared_at?: string | null;
          birth_month?: string | null;
          created_at?: string;
          deletion_requested_at?: string | null;
          deletion_scheduled_for?: string | null;
          eligibility?: string;
          eligibility_checked_at?: string | null;
          eligibility_reason?: string | null;
          onboarding_intent?: string | null;
          onboarding_step?: string;
          residence_country?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "account_state_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      age_rules: {
        Row: {
          age_of_majority: number;
          country_code: string;
          created_at: string;
          digital_consent_age: number;
          guardian_consent_ok: boolean;
          is_placeholder: boolean;
          next_review_due: string;
          reviewed_at: string;
          reviewed_by: string;
          school_attestation_ok: boolean;
          source_ref: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          age_of_majority: number;
          country_code: string;
          created_at?: string;
          digital_consent_age: number;
          guardian_consent_ok?: boolean;
          is_placeholder?: boolean;
          next_review_due: string;
          reviewed_at: string;
          reviewed_by: string;
          school_attestation_ok?: boolean;
          source_ref: string;
          updated_at?: string;
        };
        Update: {
          age_of_majority?: number;
          country_code?: string;
          created_at?: string;
          digital_consent_age?: number;
          guardian_consent_ok?: boolean;
          is_placeholder?: boolean;
          next_review_due?: string;
          reviewed_at?: string;
          reviewed_by?: string;
          school_attestation_ok?: boolean;
          source_ref?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          id: number;
          ip: unknown;
          metadata: NonNullable<Json>;
          org_id: string | null;
          target_id: string | null;
          target_type: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          id?: never;
          ip?: unknown;
          metadata?: NonNullable<Json>;
          org_id?: string | null;
          target_id?: string | null;
          target_type?: string | null;
          updated_at?: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          id?: never;
          ip?: unknown;
          metadata?: NonNullable<Json>;
          org_id?: string | null;
          target_id?: string | null;
          target_type?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      classroom_members: {
        Row: {
          added_by: string | null;
          classroom_id: string;
          created_at: string;
          org_id: string;
          removed_at: string | null;
          role: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_by?: string | null;
          classroom_id: string;
          created_at?: string;
          org_id: string;
          removed_at?: string | null;
          role: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          added_by?: string | null;
          classroom_id?: string;
          created_at?: string;
          org_id?: string;
          removed_at?: string | null;
          role?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "classroom_members_added_by_fkey";
            columns: ["added_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "classroom_members_classroom_id_org_id_fkey";
            columns: ["classroom_id", "org_id"];
            isOneToOne: false;
            referencedRelation: "classrooms";
            referencedColumns: ["id", "org_id"];
          },
          {
            foreignKeyName: "classroom_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      classrooms: {
        Row: {
          archived_at: string | null;
          created_at: string;
          created_by: string | null;
          framework_code: string | null;
          id: string;
          language_code: string;
          name: string;
          org_id: string;
          target_level_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          framework_code?: string | null;
          id?: string;
          language_code: string;
          name: string;
          org_id: string;
          target_level_id?: string | null;
          updated_at?: string;
        };
        Update: {
          archived_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          framework_code?: string | null;
          id?: string;
          language_code?: string;
          name?: string;
          org_id?: string;
          target_level_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "classrooms_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "classrooms_framework_code_target_level_id_fkey";
            columns: ["framework_code", "target_level_id"];
            isOneToOne: false;
            referencedRelation: "proficiency_levels";
            referencedColumns: ["framework_code", "id"];
          },
          {
            foreignKeyName: "classrooms_language_code_fkey";
            columns: ["language_code"];
            isOneToOne: false;
            referencedRelation: "languages";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "classrooms_language_code_framework_code_fkey";
            columns: ["language_code", "framework_code"];
            isOneToOne: false;
            referencedRelation: "language_frameworks";
            referencedColumns: ["language_code", "framework_code"];
          },
          {
            foreignKeyName: "classrooms_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      consent_records: {
        Row: {
          created_at: string;
          granted: boolean;
          id: string;
          policy_version: string;
          purpose: string;
          subject_pseudonym: string | null;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          granted: boolean;
          id?: string;
          policy_version: string;
          purpose: string;
          subject_pseudonym?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          granted?: boolean;
          id?: string;
          policy_version?: string;
          purpose?: string;
          subject_pseudonym?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      data_requests: {
        Row: {
          completed_at: string | null;
          created_at: string;
          file_expires_at: string | null;
          file_path: string | null;
          id: string;
          kind: string;
          requested_at: string;
          scheduled_for: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          created_at?: string;
          file_expires_at?: string | null;
          file_path?: string | null;
          id?: string;
          kind: string;
          requested_at?: string;
          scheduled_for?: string | null;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          completed_at?: string | null;
          created_at?: string;
          file_expires_at?: string | null;
          file_path?: string | null;
          id?: string;
          kind?: string;
          requested_at?: string;
          scheduled_for?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "data_requests_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      language_frameworks: {
        Row: {
          created_at: string;
          framework_code: string;
          is_default: boolean;
          language_code: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          framework_code: string;
          is_default?: boolean;
          language_code: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          framework_code?: string;
          is_default?: boolean;
          language_code?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "language_frameworks_framework_code_fkey";
            columns: ["framework_code"];
            isOneToOne: false;
            referencedRelation: "proficiency_frameworks";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "language_frameworks_language_code_fkey";
            columns: ["language_code"];
            isOneToOne: false;
            referencedRelation: "languages";
            referencedColumns: ["code"];
          },
        ];
      };
      language_level_coverage: {
        Row: {
          created_at: string;
          framework_code: string;
          language_code: string;
          level_id: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          framework_code: string;
          language_code: string;
          level_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          framework_code?: string;
          language_code?: string;
          level_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "language_level_coverage_framework_code_level_id_fkey";
            columns: ["framework_code", "level_id"];
            isOneToOne: false;
            referencedRelation: "proficiency_levels";
            referencedColumns: ["framework_code", "id"];
          },
          {
            foreignKeyName: "language_level_coverage_language_code_framework_code_fkey";
            columns: ["language_code", "framework_code"];
            isOneToOne: false;
            referencedRelation: "language_frameworks";
            referencedColumns: ["language_code", "framework_code"];
          },
        ];
      };
      languages: {
        Row: {
          code: string;
          created_at: string;
          direction: string;
          is_learnable: boolean;
          name_native: string;
          script: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          direction: string;
          is_learnable?: boolean;
          name_native: string;
          script: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          direction?: string;
          is_learnable?: boolean;
          name_native?: string;
          script?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      learner_languages: {
        Row: {
          created_at: string;
          framework_code: string;
          goals: NonNullable<Json>;
          id: string;
          is_primary: boolean;
          language_code: string;
          placement_level_id: string | null;
          self_level_id: string | null;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          framework_code: string;
          goals?: NonNullable<Json>;
          id?: string;
          is_primary?: boolean;
          language_code: string;
          placement_level_id?: string | null;
          self_level_id?: string | null;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          framework_code?: string;
          goals?: NonNullable<Json>;
          id?: string;
          is_primary?: boolean;
          language_code?: string;
          placement_level_id?: string | null;
          self_level_id?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_languages_framework_code_placement_level_id_fkey";
            columns: ["framework_code", "placement_level_id"];
            isOneToOne: false;
            referencedRelation: "proficiency_levels";
            referencedColumns: ["framework_code", "id"];
          },
          {
            foreignKeyName: "learner_languages_framework_code_self_level_id_fkey";
            columns: ["framework_code", "self_level_id"];
            isOneToOne: false;
            referencedRelation: "proficiency_levels";
            referencedColumns: ["framework_code", "id"];
          },
          {
            foreignKeyName: "learner_languages_language_code_framework_code_fkey";
            columns: ["language_code", "framework_code"];
            isOneToOne: false;
            referencedRelation: "language_frameworks";
            referencedColumns: ["language_code", "framework_code"];
          },
          {
            foreignKeyName: "learner_languages_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      learner_level_events: {
        Row: {
          created_at: string;
          evidence_ref: string | null;
          framework_code: string;
          id: number;
          kind: string;
          learner_language_id: string;
          level_id: string;
          recorded_at: string;
          recorded_by: string | null;
          source_org_id: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          evidence_ref?: string | null;
          framework_code: string;
          id?: never;
          kind: string;
          learner_language_id: string;
          level_id: string;
          recorded_at?: string;
          recorded_by?: string | null;
          source_org_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          evidence_ref?: string | null;
          framework_code?: string;
          id?: never;
          kind?: string;
          learner_language_id?: string;
          level_id?: string;
          recorded_at?: string;
          recorded_by?: string | null;
          source_org_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learner_level_events_framework_code_level_id_fkey";
            columns: ["framework_code", "level_id"];
            isOneToOne: false;
            referencedRelation: "proficiency_levels";
            referencedColumns: ["framework_code", "id"];
          },
          {
            foreignKeyName: "learner_level_events_learner_language_id_user_id_fkey";
            columns: ["learner_language_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "learner_languages";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      organization_invitations: {
        Row: {
          accepted_at: string | null;
          accepted_by: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          org_id: string;
          revoked_at: string | null;
          revoked_by: string | null;
          role: Database["public"]["Enums"]["org_role"];
          token_hash: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email: string;
          expires_at: string;
          id?: string;
          invited_by?: string | null;
          org_id: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role: Database["public"]["Enums"]["org_role"];
          token_hash: string;
          updated_at?: string;
        };
        Update: {
          accepted_at?: string | null;
          accepted_by?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          org_id?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role?: Database["public"]["Enums"]["org_role"];
          token_hash?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_invitations_accepted_by_fkey";
            columns: ["accepted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_invitations_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_invitations_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_invitations_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_members: {
        Row: {
          created_at: string;
          expires_at: string | null;
          id: string;
          joined_at: string;
          org_id: string;
          revoked_at: string | null;
          revoked_by: string | null;
          role: Database["public"]["Enums"]["org_role"];
          status: Database["public"]["Enums"]["membership_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          joined_at?: string;
          org_id: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role: Database["public"]["Enums"]["org_role"];
          status?: Database["public"]["Enums"]["membership_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          joined_at?: string;
          org_id?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role?: Database["public"]["Enums"]["org_role"];
          status?: Database["public"]["Enums"]["membership_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_members_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_members_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          country_code: string;
          created_at: string;
          created_by: string | null;
          default_ui_locale: string | null;
          deleted_at: string | null;
          id: string;
          logo_path: string | null;
          name: string;
          personal_owner_id: string | null;
          slug: string;
          type: Database["public"]["Enums"]["org_type"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          country_code: string;
          created_at?: string;
          created_by?: string | null;
          default_ui_locale?: string | null;
          deleted_at?: string | null;
          id?: string;
          logo_path?: string | null;
          name: string;
          personal_owner_id?: string | null;
          slug: string;
          type: Database["public"]["Enums"]["org_type"];
          updated_at?: string;
        };
        Update: {
          country_code?: string;
          created_at?: string;
          created_by?: string | null;
          default_ui_locale?: string | null;
          deleted_at?: string | null;
          id?: string;
          logo_path?: string | null;
          name?: string;
          personal_owner_id?: string | null;
          slug?: string;
          type?: Database["public"]["Enums"]["org_type"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organizations_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organizations_default_ui_locale_fkey";
            columns: ["default_ui_locale"];
            isOneToOne: false;
            referencedRelation: "ui_locales";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "organizations_personal_owner_id_fkey";
            columns: ["personal_owner_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      proficiency_frameworks: {
        Row: {
          authority_url: string | null;
          code: string;
          created_at: string;
          is_active: boolean;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          authority_url?: string | null;
          code: string;
          created_at?: string;
          is_active?: boolean;
          name: string;
          updated_at?: string;
        };
        Update: {
          authority_url?: string | null;
          code?: string;
          created_at?: string;
          is_active?: boolean;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      proficiency_levels: {
        Row: {
          cefr_max: Database["public"]["Enums"]["cefr_band"] | null;
          cefr_min: Database["public"]["Enums"]["cefr_band"] | null;
          code: string;
          created_at: string;
          framework_code: string;
          id: string;
          mapping_quality: string;
          rank: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cefr_max?: Database["public"]["Enums"]["cefr_band"] | null;
          cefr_min?: Database["public"]["Enums"]["cefr_band"] | null;
          code: string;
          created_at?: string;
          framework_code: string;
          id?: string;
          mapping_quality?: string;
          rank: number;
          updated_at?: string;
        };
        Update: {
          cefr_max?: Database["public"]["Enums"]["cefr_band"] | null;
          cefr_min?: Database["public"]["Enums"]["cefr_band"] | null;
          code?: string;
          created_at?: string;
          framework_code?: string;
          id?: string;
          mapping_quality?: string;
          rank?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "proficiency_levels_framework_code_fkey";
            columns: ["framework_code"];
            isOneToOne: false;
            referencedRelation: "proficiency_frameworks";
            referencedColumns: ["code"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          display_name: string;
          id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          display_name: string;
          id: string;
          updated_at?: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      school_agreements: {
        Row: {
          accepted_at: string;
          accepted_by: string | null;
          created_at: string;
          id: string;
          org_id: string;
          updated_at: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string;
          accepted_by?: string | null;
          created_at?: string;
          id?: string;
          org_id: string;
          updated_at?: string;
          version: string;
        };
        Update: {
          accepted_at?: string;
          accepted_by?: string | null;
          created_at?: string;
          id?: string;
          org_id?: string;
          updated_at?: string;
          version?: string;
        };
        Relationships: [
          {
            foreignKeyName: "school_agreements_accepted_by_fkey";
            columns: ["accepted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "school_agreements_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      student_attestations: {
        Row: {
          agreement_version: string;
          attested_at: string;
          attested_by: string;
          basis: string;
          created_at: string;
          id: string;
          invitation_id: string;
          org_id: string;
          revoked_at: string | null;
          revoked_by: string | null;
          school_reference: string | null;
          statement_version: string;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          agreement_version: string;
          attested_at?: string;
          attested_by: string;
          basis: string;
          created_at?: string;
          id?: string;
          invitation_id: string;
          org_id: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          school_reference?: string | null;
          statement_version: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          agreement_version?: string;
          attested_at?: string;
          attested_by?: string;
          basis?: string;
          created_at?: string;
          id?: string;
          invitation_id?: string;
          org_id?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          school_reference?: string | null;
          statement_version?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "student_attestations_attested_by_fkey";
            columns: ["attested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_attestations_invitation_id_fkey";
            columns: ["invitation_id"];
            isOneToOne: true;
            referencedRelation: "organization_invitations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_attestations_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_attestations_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "student_attestations_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      ui_locales: {
        Row: {
          code: string;
          created_at: string;
          direction: string;
          is_enabled: boolean;
          name_native: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          direction: string;
          is_enabled?: boolean;
          name_native: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          direction?: string;
          is_enabled?: boolean;
          name_native?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_settings: {
        Row: {
          created_at: string;
          daily_goal_minutes: number;
          share_external_assessments: boolean;
          theme: string;
          timezone: string;
          ui_locale: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          daily_goal_minutes?: number;
          share_external_assessments?: boolean;
          theme?: string;
          timezone?: string;
          ui_locale?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          daily_goal_minutes?: number;
          share_external_assessments?: boolean;
          theme?: string;
          timezone?: string;
          ui_locale?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_settings_ui_locale_fkey";
            columns: ["ui_locale"];
            isOneToOne: false;
            referencedRelation: "ui_locales";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "user_settings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      current_consents: {
        Row: {
          created_at: string;
          granted: boolean;
          policy_version: string;
          purpose: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      accept_invitation: { Args: { p_token: string }; Returns: string };
      add_learner_language: {
        Args: { p_framework?: string; p_language: string; p_self_level?: string };
        Returns: string;
      };
      attest_student: {
        Args: {
          p_basis: string;
          p_invitation: string;
          p_school_reference: string;
          p_statement_version: string;
        };
        Returns: string;
      };
      cancel_account_deletion: { Args: Record<PropertyKey, never>; Returns: undefined };
      change_member_role: {
        Args: { p_member: string; p_role: Database["public"]["Enums"]["org_role"] };
        Returns: undefined;
      };
      choose_onboarding_intent: { Args: { p_intent: string }; Returns: undefined };
      complete_data_export: { Args: { p_request: string }; Returns: undefined };
      complete_eligibility: {
        Args: {
          p_birth_month: string;
          p_country: string;
          p_invite_token?: string;
          p_terms_accepted: boolean;
        };
        Returns: string;
      };
      create_organization: {
        Args: {
          p_country: string;
          p_name: string;
          p_slug: string;
          p_type: Database["public"]["Enums"]["org_type"];
        };
        Returns: string;
      };
      ensure_personal_organization: { Args: Record<PropertyKey, never>; Returns: string };
      fail_data_export: { Args: { p_request: string }; Returns: undefined };
      invite_member: {
        Args: {
          p_email: string;
          p_org: string;
          p_role: Database["public"]["Enums"]["org_role"];
          p_valid_days?: number;
        };
        Returns: {
          invitation_id: string;
          token: string;
        }[];
      };
      leave_organization: { Args: { p_org: string }; Returns: undefined };
      purge_claim_account: { Args: { p_user: string }; Returns: string };
      purge_claimed_account: { Args: { p_user: string }; Returns: undefined };
      purge_due_accounts: {
        Args: { p_limit?: number };
        Returns: {
          blocked: string;
          user_id: string;
        }[];
      };
      purge_ledger_status: {
        Args: { p_users: string[] };
        Returns: {
          files: string[];
          has_login: boolean;
          has_profile: boolean;
          user_id: string;
        }[];
      };
      record_consent: {
        Args: { p_granted: boolean; p_purpose: string };
        Returns: {
          created_at: string;
          granted: boolean;
          id: string;
          policy_version: string;
          purpose: string;
          subject_pseudonym: string | null;
          updated_at: string;
          user_id: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "consent_records";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      request_account_deletion: { Args: Record<PropertyKey, never>; Returns: string };
      request_data_export: { Args: Record<PropertyKey, never>; Returns: string };
      revoke_attestation: { Args: { p_attestation: string }; Returns: undefined };
      revoke_invitation: { Args: { p_invitation: string }; Returns: undefined };
      revoke_membership: { Args: { p_member: string }; Returns: undefined };
      set_classroom_member: {
        Args: { p_active: boolean; p_classroom: string; p_role: string; p_user: string };
        Returns: undefined;
      };
      set_learner_language_status: {
        Args: { p_learner_language: string; p_status: string };
        Returns: undefined;
      };
      set_onboarding_step: { Args: { p_step: string }; Returns: string };
      set_primary_language: { Args: { p_learner_language: string }; Returns: undefined };
      set_self_level: { Args: { p_learner_language: string; p_level: string }; Returns: undefined };
      tidy_export_files: { Args: { p_limit?: number }; Returns: string[] };
      tidy_records: { Args: Record<PropertyKey, never>; Returns: Json };
    };
    Enums: {
      cefr_band: "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
      membership_status: "active" | "suspended" | "revoked" | "left";
      org_role: "student" | "teacher" | "institution_admin";
      org_type: "school" | "language_school" | "company" | "other" | "personal";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      cefr_band: ["A1", "A2", "B1", "B2", "C1", "C2"],
      membership_status: ["active", "suspended", "revoked", "left"],
      org_role: ["student", "teacher", "institution_admin"],
      org_type: ["school", "language_school", "company", "other", "personal"],
    },
  },
} as const;
