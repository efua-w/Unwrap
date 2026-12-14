export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  private: {
    Tables: {
      assignments: {
        Row: {
          created_at: string
          draw_round: number
          exchange_id: string
          giver_member_id: string
          id: string
          kind: Database["private"]["Enums"]["assignment_kind"]
          list_last_opened_at: string | null
          receiver_member_id: string
          ref_salt: string
          revealed_at: string | null
          superseded_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          draw_round: number
          exchange_id: string
          giver_member_id: string
          id?: string
          kind: Database["private"]["Enums"]["assignment_kind"]
          list_last_opened_at?: string | null
          receiver_member_id: string
          ref_salt?: string
          revealed_at?: string | null
          superseded_at?: string | null
        }
        Update: {
          created_at?: string
          draw_round?: number
          exchange_id?: string
          giver_member_id?: string
          id?: string
          kind?: Database["private"]["Enums"]["assignment_kind"]
          list_last_opened_at?: string | null
          receiver_member_id?: string
          ref_salt?: string
          revealed_at?: string | null
          superseded_at?: string | null
        }
        Relationships: []
      }
      email_outbox: {
        Row: {
          attempts: number
          cancelled_at: string | null
          claimed_until: string | null
          created_at: string
          dedupe_key: string | null
          exchange_id: string | null
          for_at: string | null
          id: string
          last_error_code: string | null
          payload: NonNullable<Json>
          recipient_email: string | null
          recipient_user_id: string | null
          send_after: string
          sender_id: string | null
          sent_at: string | null
          template: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          cancelled_at?: string | null
          claimed_until?: string | null
          created_at?: string
          dedupe_key?: string | null
          exchange_id?: string | null
          for_at?: string | null
          id?: string
          last_error_code?: string | null
          payload?: NonNullable<Json>
          recipient_email?: string | null
          recipient_user_id?: string | null
          send_after?: string
          sender_id?: string | null
          sent_at?: string | null
          template: string
        }
        Update: {
          attempts?: number
          cancelled_at?: string | null
          claimed_until?: string | null
          created_at?: string
          dedupe_key?: string | null
          exchange_id?: string | null
          for_at?: string | null
          id?: string
          last_error_code?: string | null
          payload?: NonNullable<Json>
          recipient_email?: string | null
          recipient_user_id?: string | null
          send_after?: string
          sender_id?: string | null
          sent_at?: string | null
          template?: string
        }
        Relationships: []
      }
      gift_marks: {
        Row: {
          assignment_id: string
          created_at: string
          item_id: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          created_at?: string
          item_id: string
        }
        Update: {
          assignment_id?: string
          created_at?: string
          item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_marks_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          hits: number
          key: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          hits: number
          key: string
          window_start: string
        }
        Update: {
          hits?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      account_can_lose_login: { Args: { p_user: string }; Returns: boolean }
      add_activity_event: {
        Args: {
          p_exchange: string
          p_kind: Database["public"]["Enums"]["activity_kind"]
          p_subject: string
          p_user: string
        }
        Returns: undefined
      }
      assert_exchange_writable: {
        Args: { p_exchange: string }
        Returns: undefined
      }
      assert_pairs_shape: {
        Args: { p_first: string[]; p_second: string[] }
        Returns: undefined
      }
      cancel_pending_emails: {
        Args: { p_exchange: string; p_recipient: string }
        Returns: number
      }
      complete_exchange: { Args: { p_exchange: string }; Returns: boolean }
      compute_matching: {
        Args: {
          p_forbidden_first: string[]
          p_forbidden_second: string[]
          p_people: string[]
          p_seed: string
        }
        Returns: {
          giver: string
          receiver: string
        }[]
      }
      compute_rematch: {
        Args: {
          p_forb_first: string[]
          p_forb_second: string[]
          p_givers: string[]
          p_receivers: string[]
          p_seed: number
        }
        Returns: {
          giver: string
          receiver: string
        }[]
      }
      draw_people: { Args: { p_exchange: string }; Returns: string[] }
      drawn_people_count: { Args: { p_exchange: string }; Returns: number }
      enforce_rate_limit: { Args: { p_action: string }; Returns: undefined }
      enqueue_email: {
        Args: {
          p_dedupe_key?: string
          p_exchange: string
          p_recipient_email: string
          p_recipient_user: string
          p_send_after?: string
          p_sender: string
          p_subject: string
          p_template: string
        }
        Returns: string
      }
      exchange_drawn_at: { Args: { p_exchange: string }; Returns: string }
      exchange_status: {
        Args: { p_exchange: string }
        Returns: Database["public"]["Enums"]["exchange_status"]
      }
      exclusion_pairs: {
        Args: { p_exchange: string }
        Returns: {
          created_at: string
          first_member_id: string
          id: string
          second_member_id: string
        }[]
      }
      hit_rate_limit: {
        Args: { p_key: string; p_max: number; p_window: string }
        Returns: boolean
      }
      matching_feasible: {
        Args: {
          p_forbidden_first: string[]
          p_forbidden_second: string[]
          p_people: string[]
        }
        Returns: boolean
      }
      member_has_list: { Args: { p_wishlist: string }; Returns: boolean }
      notify_person_changed: {
        Args: { p_exchange: string; p_member: string }
        Returns: undefined
      }
      notify_repair: {
        Args: { p_exchange: string; p_leaver_member: string }
        Returns: undefined
      }
      orphans: {
        Args: { p_exchange: string }
        Returns: {
          givers: string[]
          receivers: string[]
        }[]
      }
      recently_nudged: {
        Args: { p_exchange: string; p_user: string }
        Returns: boolean
      }
      reminder_window: {
        Args: { p_gift_day: string; p_tz: string }
        Returns: {
          closes_at: string
          opens_at: string
        }[]
      }
      repair_kind: { Args: { p_exchange: string }; Returns: string }
      repair_member_removal: {
        Args: { p_exchange: string; p_member: string }
        Returns: undefined
      }
      reveal_flag: {
        Args: { p_exchange: string; p_user: string }
        Returns: boolean
      }
      run_draw: {
        Args: { p_exchange: string }
        Returns: {
          outcome: string
          pairs_excluded: number
          people_count: number
          told: number
        }[]
      }
      run_redraw: {
        Args: { p_exchange: string }
        Returns: {
          outcome: string
          people_count: number
          told: number
        }[]
      }
      supersede_for_leaver: {
        Args: { p_exchange: string; p_member: string }
        Returns: undefined
      }
      tick: {
        Args: Record<PropertyKey, never>
        Returns: {
          blocked: number
          completed: number
          drawn: number
          ran: boolean
          reminders: number
        }[]
      }
    }
    Enums: {
      assignment_kind: "full" | "rematch" | "assignment"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      activity_events: {
        Row: {
          created_at: string
          exchange_id: string
          id: string
          kind: Database["public"]["Enums"]["activity_kind"]
          read_at: string | null
          subject_user_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exchange_id: string
          id?: string
          kind: Database["public"]["Enums"]["activity_kind"]
          read_at?: string | null
          subject_user_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          exchange_id?: string
          id?: string
          kind?: Database["public"]["Enums"]["activity_kind"]
          read_at?: string | null
          subject_user_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_events_exchange_id_fkey"
            columns: ["exchange_id"]
            isOneToOne: false
            referencedRelation: "exchanges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_events_exchange_id_fkey"
            columns: ["exchange_id"]
            isOneToOne: false
            referencedRelation: "exchanges_visible"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_events_subject_user_id_fkey"
            columns: ["subject_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      email_invites: {
        Row: {
          created_at: string
          exchange_id: string
          id: string
          invited_address: string
          sent_by: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exchange_id: string
          id?: string
          invited_address: string
          sent_by: string
        }
        Update: {
          created_at?: string
          exchange_id?: string
          id?: string
          invited_address?: string
          sent_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_invites_exchange_id_fkey"
            columns: ["exchange_id"]
            isOneToOne: false
            referencedRelation: "exchanges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_invites_exchange_id_fkey"
            columns: ["exchange_id"]
            isOneToOne: false
            referencedRelation: "exchanges_visible"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_invites_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exchange_members: {
        Row: {
          attached_wishlist_id: string | null
          exchange_id: string
          id: string
          joined_at: string
          left_at: string | null
          state: Database["public"]["Enums"]["exchange_member_state"]
          taking_part: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attached_wishlist_id?: string | null
          exchange_id: string
          id?: string
          joined_at?: string
          left_at?: string | null
          state?: Database["public"]["Enums"]["exchange_member_state"]
          taking_part: boolean
          user_id: string
        }
        Update: {
          attached_wishlist_id?: string | null
          exchange_id?: string
          id?: string
          joined_at?: string
          left_at?: string | null
          state?: Database["public"]["Enums"]["exchange_member_state"]
          taking_part?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exchange_members_attached_wishlist_id_fkey"
            columns: ["attached_wishlist_id"]
            isOneToOne: false
            referencedRelation: "wishlists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exchange_members_exchange_id_fkey"
            columns: ["exchange_id"]
            isOneToOne: false
            referencedRelation: "exchanges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exchange_members_exchange_id_fkey"
            columns: ["exchange_id"]
            isOneToOne: false
            referencedRelation: "exchanges_visible"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exchange_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exchanges: {
        Row: {
          approval_required: boolean
          budget_max_kobo: number | null
          budget_min_kobo: number | null
          cancelled_at: string | null
          completed_at: string | null
          created_at: string
          draw_at: string | null
          draw_blocked_reason: string | null
          draw_mode: Database["public"]["Enums"]["exchange_draw_mode"]
          draw_round: number
          gift_day: string
          id: string
          invite_token: string
          join_by_at: string
          name: string
          note: string | null
          organiser_id: string
          organiser_tz: string
          reopened_join_by_at: string | null
          tint: Database["public"]["Enums"]["exchange_tint"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approval_required?: boolean
          budget_max_kobo?: number | null
          budget_min_kobo?: number | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          draw_at?: string | null
          draw_blocked_reason?: string | null
          draw_mode: Database["public"]["Enums"]["exchange_draw_mode"]
          draw_round?: number
          gift_day: string
          id?: string
          invite_token?: string
          join_by_at: string
          name: string
          note?: string | null
          organiser_id?: string
          organiser_tz: string
          reopened_join_by_at?: string | null
          tint: Database["public"]["Enums"]["exchange_tint"]
          updated_at?: string
        }
        Update: {
          approval_required?: boolean
          budget_max_kobo?: number | null
          budget_min_kobo?: number | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string
          draw_at?: string | null
          draw_blocked_reason?: string | null
          draw_mode?: Database["public"]["Enums"]["exchange_draw_mode"]
          draw_round?: number
          gift_day?: string
          id?: string
          invite_token?: string
          join_by_at?: string
          name?: string
          note?: string | null
          organiser_id?: string
          organiser_tz?: string
          reopened_join_by_at?: string | null
          tint?: Database["public"]["Enums"]["exchange_tint"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exchanges_organiser_id_fkey"
            columns: ["organiser_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exclusions: {
        Row: {
          created_at: string
          exchange_id: string
          first_member_id: string
          id: string
          second_member_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exchange_id: string
          first_member_id: string
          id?: string
          second_member_id: string
        }
        Update: {
          created_at?: string
          exchange_id?: string
          first_member_id?: string
          id?: string
          second_member_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exclusions_exchange_id_fkey"
            columns: ["exchange_id"]
            isOneToOne: false
            referencedRelation: "exchanges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exclusions_exchange_id_fkey"
            columns: ["exchange_id"]
            isOneToOne: false
            referencedRelation: "exchanges_visible"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exclusions_first_member_id_fkey"
            columns: ["first_member_id"]
            isOneToOne: false
            referencedRelation: "exchange_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exclusions_second_member_id_fkey"
            columns: ["second_member_id"]
            isOneToOne: false
            referencedRelation: "exchange_members"
            referencedColumns: ["id"]
          },
        ]
      }
      join_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          dismissed_at: string | null
          exchange_id: string
          id: string
          status: Database["public"]["Enums"]["join_request_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          dismissed_at?: string | null
          exchange_id: string
          id?: string
          status?: Database["public"]["Enums"]["join_request_status"]
          user_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          dismissed_at?: string | null
          exchange_id?: string
          id?: string
          status?: Database["public"]["Enums"]["join_request_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "join_requests_exchange_id_fkey"
            columns: ["exchange_id"]
            isOneToOne: false
            referencedRelation: "exchanges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "join_requests_exchange_id_fkey"
            columns: ["exchange_id"]
            isOneToOne: false
            referencedRelation: "exchanges_visible"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "join_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          anonymised_at: string | null
          avatar_path: string | null
          created_at: string
          display_name: string
          id: string
          onboarded_at: string | null
          photo_prompt_dismissed_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anonymised_at?: string | null
          avatar_path?: string | null
          created_at?: string
          display_name: string
          id: string
          onboarded_at?: string | null
          photo_prompt_dismissed_at?: string | null
          updated_at?: string
        }
        Update: {
          anonymised_at?: string | null
          avatar_path?: string | null
          created_at?: string
          display_name?: string
          id?: string
          onboarded_at?: string | null
          photo_prompt_dismissed_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          created_at: string
          default_wishlist_visibility: Database["public"]["Enums"]["wishlist_visibility"]
          notify_event_reminder: boolean
          notify_join_by_reminder: boolean
          notify_names_drawn: boolean
          notify_someone_joins: boolean
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_wishlist_visibility?: Database["public"]["Enums"]["wishlist_visibility"]
          notify_event_reminder?: boolean
          notify_join_by_reminder?: boolean
          notify_names_drawn?: boolean
          notify_someone_joins?: boolean
          timezone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          default_wishlist_visibility?: Database["public"]["Enums"]["wishlist_visibility"]
          notify_event_reminder?: boolean
          notify_join_by_reminder?: boolean
          notify_names_drawn?: boolean
          notify_someone_joins?: boolean
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      wishlist_items: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          link: string | null
          name: string
          note: string | null
          photo_path: string | null
          price_kobo: number | null
          priority: Database["public"]["Enums"]["wishlist_item_priority"]
          updated_at: string
          wishlist_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          link?: string | null
          name: string
          note?: string | null
          photo_path?: string | null
          price_kobo?: number | null
          priority: Database["public"]["Enums"]["wishlist_item_priority"]
          updated_at?: string
          wishlist_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          link?: string | null
          name?: string
          note?: string | null
          photo_path?: string | null
          price_kobo?: number | null
          priority?: Database["public"]["Enums"]["wishlist_item_priority"]
          updated_at?: string
          wishlist_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlist_items_wishlist_id_fkey"
            columns: ["wishlist_id"]
            isOneToOne: false
            referencedRelation: "wishlists"
            referencedColumns: ["id"]
          },
        ]
      }
      wishlists: {
        Row: {
          created_at: string
          deleted_at: string | null
          exchange_id: string | null
          id: string
          kind: Database["public"]["Enums"]["wishlist_kind"]
          name: string
          owner_id: string
          share_token: string
          updated_at: string
          visibility: Database["public"]["Enums"]["wishlist_visibility"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          exchange_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["wishlist_kind"]
          name: string
          owner_id?: string
          share_token?: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["wishlist_visibility"]
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          exchange_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["wishlist_kind"]
          name?: string
          owner_id?: string
          share_token?: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["wishlist_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "wishlists_exchange_id_fkey"
            columns: ["exchange_id"]
            isOneToOne: false
            referencedRelation: "exchanges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wishlists_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      exchanges_visible: {
        Row: {
          approval_required: boolean | null
          budget_max_kobo: number | null
          budget_min_kobo: number | null
          cancelled_at: string | null
          completed_at: string | null
          created_at: string | null
          draw_at: string | null
          draw_mode: Database["public"]["Enums"]["exchange_draw_mode"] | null
          draw_round: number | null
          gift_day: string | null
          id: string | null
          join_by_at: string | null
          name: string | null
          note: string | null
          organiser_id: string | null
          organiser_tz: string | null
          reopened_join_by_at: string | null
          tint: Database["public"]["Enums"]["exchange_tint"] | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          approval_required?: boolean | null
          budget_max_kobo?: number | null
          budget_min_kobo?: number | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string | null
          draw_at?: string | null
          draw_mode?: Database["public"]["Enums"]["exchange_draw_mode"] | null
          draw_round?: number | null
          gift_day?: string | null
          id?: string | null
          join_by_at?: string | null
          name?: string | null
          note?: string | null
          organiser_id?: string | null
          organiser_tz?: string | null
          reopened_join_by_at?: string | null
          tint?: Database["public"]["Enums"]["exchange_tint"] | null
          updated_at?: string | null
        }
        Update: {
          approval_required?: boolean | null
          budget_max_kobo?: number | null
          budget_min_kobo?: number | null
          cancelled_at?: string | null
          completed_at?: string | null
          created_at?: string | null
          draw_at?: string | null
          draw_mode?: Database["public"]["Enums"]["exchange_draw_mode"] | null
          draw_round?: number | null
          gift_day?: string | null
          id?: string | null
          join_by_at?: string | null
          name?: string | null
          note?: string | null
          organiser_id?: string | null
          organiser_tz?: string | null
          reopened_join_by_at?: string | null
          tint?: Database["public"]["Enums"]["exchange_tint"] | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exchanges_organiser_id_fkey"
            columns: ["organiser_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      approve_join_request: { Args: { p_request: string }; Returns: string }
      attach_wishlist: {
        Args: { p_exchange: string; p_wishlist: string }
        Returns: undefined
      }
      cancel_exchange: {
        Args: { p_exchange: string }
        Returns: {
          told: number
        }[]
      }
      check_exclusions: {
        Args: { p_exchange: string; p_first: string[]; p_second: string[] }
        Returns: {
          feasible: boolean
          people_count: number
          relax_first: string
          relax_second: string
        }[]
      }
      claim_due_emails: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          budget_max_kobo: number
          budget_min_kobo: number
          draw_at: string
          draw_mode: string
          exchange_id: string
          exchange_name: string
          gift_day: string
          id: string
          invite_token: string
          join_by_at: string
          note: string
          other_name: string
          people_count: number
          revealed: boolean
          template: string
          to_email: string
          to_name: string
          to_timezone: string
        }[]
      }
      complete_exchange: { Args: { p_exchange: string }; Returns: undefined }
      create_exchange: {
        Args: {
          p_approval_required: boolean
          p_budget_max_kobo: number
          p_budget_min_kobo: number
          p_draw_mode: Database["public"]["Enums"]["exchange_draw_mode"]
          p_draw_time: string
          p_gift_day: string
          p_join_by_date: string
          p_name: string
          p_note: string
          p_taking_part: boolean
          p_time_zone: string
        }
        Returns: string
      }
      decline_join_request: { Args: { p_request: string }; Returns: undefined }
      delete_my_account: { Args: { p_handovers?: Json }; Returns: undefined }
      delete_wishlist: { Args: { p_wishlist_id: string }; Returns: undefined }
      detach_wishlist: { Args: { p_exchange: string }; Returns: undefined }
      dismiss_join_request: { Args: { p_id: string }; Returns: undefined }
      draw_names: {
        Args: { p_exchange: string }
        Returns: {
          drawn_now: boolean
          emails_queued: number
          pairs_excluded: number
          people_count: number
        }[]
      }
      exchange_state: {
        Args: { p_exchange: string }
        Returns: Database["public"]["Enums"]["exchange_status"]
      }
      fix_pairs: {
        Args: { p_exchange: string }
        Returns: {
          people_changed: number
        }[]
      }
      get_account_deletion_preview: {
        Args: Record<PropertyKey, never>
        Returns: {
          drawn: boolean
          exchange_id: string
          exchange_name: string
          has_candidates: boolean
          organiser_name: string
          you_organise: boolean
        }[]
      }
      get_cancelled_exchange: {
        Args: { p_exchange: string }
        Returns: {
          cancelled_at: string
          cancelled_by_first: string
          exchange_name: string
        }[]
      }
      get_data_export: { Args: { p_outbox: string }; Returns: Json }
      get_data_export_allowance: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_draw_blocked_reason: {
        Args: { p_exchange: string }
        Returns: {
          reason: string
        }[]
      }
      get_draw_summary: {
        Args: { p_exchange: string }
        Returns: {
          drawn_at: string
          emails_queued: number
          people_count: number
        }[]
      }
      get_exchange_invite_token: {
        Args: { p_exchange: string }
        Returns: string
      }
      get_exchange_people: {
        Args: { p_exchange: string }
        Returns: {
          display_name: string
          is_me: boolean
          is_organiser: boolean
          taking_part: boolean
        }[]
      }
      get_exclusions: {
        Args: { p_exchange: string }
        Returns: {
          created_at: string
          first_member_id: string
          first_name: string
          id: string
          second_member_id: string
          second_name: string
        }[]
      }
      get_hand_over_candidates: {
        Args: { p_exchange: string }
        Returns: {
          display_name: string
          member_id: string
        }[]
      }
      get_invite_preview: { Args: { p_token: string }; Returns: Json }
      get_join_details: { Args: { p_token: string }; Returns: Json }
      get_join_requests: {
        Args: { p_exchange: string }
        Returns: {
          display_name: string
          email: string
          request_id: string
          requested_at: string
        }[]
      }
      get_my_activity: {
        Args: { p_before_at?: string; p_before_id?: string; p_limit?: number }
        Returns: {
          created_at: string
          exchange_id: string
          exchange_name: string
          exchange_tint: Database["public"]["Enums"]["exchange_tint"]
          id: string
          is_unread: boolean
          kind: Database["public"]["Enums"]["activity_kind"]
          subject_name: string
        }[]
      }
      get_my_assignment: {
        Args: { p_exchange: string }
        Returns: {
          assignment_id: string
          person_changed: boolean
          revealed: boolean
          waiting: boolean
        }[]
      }
      get_my_cancelled_exchanges: {
        Args: Record<PropertyKey, never>
        Returns: {
          cancelled_by_first: string
          exchange_id: string
        }[]
      }
      get_my_exchange_list: { Args: { p_exchange: string }; Returns: Json }
      get_my_recipient: {
        Args: { p_exchange: string }
        Returns: {
          avatar_path: string
          display_name: string
          list_state: string
          most_wanted: Json
        }[]
      }
      get_outbox_payload: { Args: { p_id: string }; Returns: Json }
      get_participants: {
        Args: { p_exchange: string }
        Returns: {
          display_name: string
          email: string
          has_wishlist: boolean
          is_me: boolean
          is_organiser: boolean
          member_id: string
          taking_part: boolean
        }[]
      }
      get_readiness: {
        Args: { p_exchange: string }
        Returns: {
          display_name: string
          has_wishlist: boolean
          is_me: boolean
          member_id: string
          nudged_recently: boolean
        }[]
      }
      get_removed_exchange_name: {
        Args: { p_exchange: string }
        Returns: string
      }
      get_repair_status: {
        Args: { p_exchange: string }
        Returns: {
          gift_day: string
          kind: string
          leaver_names: string[]
          people_needing: number
          remaining_names: string[]
          reopened_until: string
        }[]
      }
      get_shared_wishlist: { Args: { p_token: string }; Returns: Json }
      get_unread_activity_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_wishlist_exchanges: {
        Args: { p_wishlist: string }
        Returns: {
          exchange_name: string
        }[]
      }
      give_them_someone: {
        Args: { p_exchange: string; p_ignore_exclusions?: boolean }
        Returns: {
          people_changed: number
        }[]
      }
      hand_over_organiser: {
        Args: { p_exchange: string; p_member: string }
        Returns: {
          left_exchange: boolean
        }[]
      }
      has_deleted_wishlists: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_member: { Args: { p_exchange: string }; Returns: boolean }
      is_organiser: { Args: { p_exchange: string }; Returns: boolean }
      join_exchange: { Args: { p_token: string }; Returns: string }
      leave_exchange: {
        Args: { p_exchange: string }
        Returns: {
          drawn: boolean
        }[]
      }
      list_my_join_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          exchange_name: string
          exchange_tint: Database["public"]["Enums"]["exchange_tint"]
          organiser_name: string
          request_id: string
          requested_at: string
          status: Database["public"]["Enums"]["join_request_status"]
        }[]
      }
      mark_all_activity_read: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      mark_assignment_revealed: {
        Args: { p_exchange: string }
        Returns: string
      }
      mark_email_result: {
        Args: { p_error_code?: string; p_id: string }
        Returns: undefined
      }
      open_recipient_list: {
        Args: { p_exchange: string }
        Returns: {
          avatar_path: string
          display_name: string
          items: Json
          list_state: string
          taken_off: Json
        }[]
      }
      redraw_names: {
        Args: { p_exchange: string }
        Returns: {
          people_count: number
          told: number
        }[]
      }
      remove_member: { Args: { p_member: string }; Returns: undefined }
      remove_wishlist_item: { Args: { p_item_id: string }; Returns: undefined }
      reopen_joining: {
        Args: { p_exchange: string; p_join_by: string }
        Returns: {
          told: number
        }[]
      }
      request_data_export: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      request_to_join: { Args: { p_token: string }; Returns: string }
      reset_invite_token: { Args: { p_exchange: string }; Returns: string }
      restore_wishlist: { Args: { p_wishlist_id: string }; Returns: undefined }
      restore_wishlist_item: { Args: { p_item_id: string }; Returns: undefined }
      save_exclusions: {
        Args: { p_exchange: string; p_first: string[]; p_second: string[] }
        Returns: number
      }
      send_email_invite: {
        Args: { p_email: string; p_exchange: string }
        Returns: undefined
      }
      send_nudge: {
        Args: { p_exchange: string; p_members: string[] }
        Returns: {
          display_name: string
          member_id: string
        }[]
      }
      set_gift_mark: {
        Args: { p_exchange: string; p_got: boolean; p_ref: string }
        Returns: undefined
      }
      undo_nudge: { Args: { p_exchange: string }; Returns: number }
      update_exchange: {
        Args: {
          p_budget_max_kobo: number
          p_budget_min_kobo: number
          p_draw_mode: Database["public"]["Enums"]["exchange_draw_mode"]
          p_draw_time: string
          p_exchange: string
          p_gift_day: string
          p_join_by_date: string
          p_name: string
          p_note: string
          p_notify: boolean
          p_time_zone: string
        }
        Returns: undefined
      }
      use_exchange_ideas: { Args: { p_exchange: string }; Returns: string }
    }
    Enums: {
      activity_kind:
        | "member_joined"
        | "join_requested"
        | "names_drawn"
        | "join_by_reminder"
        | "event_reminder"
        | "exchange_completed"
        | "details_changed"
        | "names_drawn_again"
        | "person_changed"
        | "joining_reopened"
        | "became_organiser"
        | "organiser_changed"
      exchange_draw_mode: "at_join_by" | "organiser_chooses"
      exchange_member_state: "active" | "left" | "removed"
      exchange_status:
        | "open"
        | "joining_closed"
        | "drawn"
        | "event_passed"
        | "complete"
        | "cancelled"
      exchange_tint: "clay" | "peach" | "sand" | "mint"
      join_request_status: "pending" | "approved" | "declined" | "closed"
      wishlist_item_priority: "most_wanted" | "nice_to_have"
      wishlist_kind: "personal" | "exchange_ideas"
      wishlist_visibility: "private" | "link"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  private: {
    Enums: {
      assignment_kind: ["full", "rematch", "assignment"],
    },
  },
  public: {
    Enums: {
      activity_kind: [
        "member_joined",
        "join_requested",
        "names_drawn",
        "join_by_reminder",
        "event_reminder",
        "exchange_completed",
        "details_changed",
        "names_drawn_again",
        "person_changed",
        "joining_reopened",
        "became_organiser",
        "organiser_changed",
      ],
      exchange_draw_mode: ["at_join_by", "organiser_chooses"],
      exchange_member_state: ["active", "left", "removed"],
      exchange_status: [
        "open",
        "joining_closed",
        "drawn",
        "event_passed",
        "complete",
        "cancelled",
      ],
      exchange_tint: ["clay", "peach", "sand", "mint"],
      join_request_status: ["pending", "approved", "declined", "closed"],
      wishlist_item_priority: ["most_wanted", "nice_to_have"],
      wishlist_kind: ["personal", "exchange_ideas"],
      wishlist_visibility: ["private", "link"],
    },
  },
} as const
