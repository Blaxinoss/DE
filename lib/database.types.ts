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
  public: {
    Tables: {
      activation_attempts: {
        Row: {
          answer: string
          correct: boolean
          corrected_answer: string | null
          created_at: string
          errors_json: NonNullable<Json>
          evaluator_version: number
          feedback_ar: string
          grammar_score: number
          id: string
          language: string
          meaning_score: number
          model: string
          natural_suggestion: string | null
          naturalness_score: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          correct: boolean
          corrected_answer?: string | null
          created_at?: string
          errors_json?: NonNullable<Json>
          evaluator_version: number
          feedback_ar: string
          grammar_score: number
          id: string
          language: string
          meaning_score: number
          model: string
          natural_suggestion?: string | null
          naturalness_score: number
          user_id?: string
        }
        Update: {
          answer?: string
          correct?: boolean
          corrected_answer?: string | null
          created_at?: string
          errors_json?: NonNullable<Json>
          evaluator_version?: number
          feedback_ar?: string
          grammar_score?: number
          id?: string
          language?: string
          meaning_score?: number
          model?: string
          natural_suggestion?: string | null
          naturalness_score?: number
          user_id?: string
        }
        Relationships: []
      }
      activation_word_results: {
        Row: {
          attempt_id: string
          collocation_correct: boolean
          created_at: string
          feedback_ar: string | null
          grammar_correct: boolean
          id: string
          meaning_correct: boolean
          natural_usage: boolean
          review_id: string | null
          usage_score: number
          used: boolean
          vocabulary_id: string | null
          word_snapshot: string
        }
        ComputedFields: never
        Insert: {
          attempt_id: string
          collocation_correct: boolean
          created_at?: string
          feedback_ar?: string | null
          grammar_correct: boolean
          id?: string
          meaning_correct: boolean
          natural_usage: boolean
          review_id?: string | null
          usage_score: number
          used: boolean
          vocabulary_id?: string | null
          word_snapshot: string
        }
        Update: {
          attempt_id?: string
          collocation_correct?: boolean
          created_at?: string
          feedback_ar?: string | null
          grammar_correct?: boolean
          id?: string
          meaning_correct?: boolean
          natural_usage?: boolean
          review_id?: string | null
          usage_score?: number
          used?: boolean
          vocabulary_id?: string | null
          word_snapshot?: string
        }
        Relationships: [
          {
            foreignKeyName: "activation_word_results_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "activation_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activation_word_results_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: true
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activation_word_results_vocabulary_id_fkey"
            columns: ["vocabulary_id"]
            isOneToOne: false
            referencedRelation: "vocabulary"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_daily_usage: {
        Row: {
          action: string
          request_count: number
          usage_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          request_count?: number
          usage_date?: string
          user_id: string
        }
        Update: {
          action?: string
          request_count?: number
          usage_date?: string
          user_id?: string
        }
        Relationships: []
      }
      global_lexicon: {
        Row: {
          audio_config_version: number | null
          audio_generated_at: string | null
          audio_path: string | null
          audio_source_text: string | null
          chunk: string | null
          commonness: string | null
          created_at: string
          example: string | null
          grammar_json: NonNullable<Json>
          id: string
          language: string
          level_cerf: string | null
          meaning_ar: string
          model: string
          normalized_word: string
          schema_version: number
          search_terms: string[]
          sense_key: string
          state: string
          type: string
          updated_at: string
          verb_tree_node_id: string | null
          word: string
        }
        ComputedFields: never
        Insert: {
          audio_config_version?: number | null
          audio_generated_at?: string | null
          audio_path?: string | null
          audio_source_text?: string | null
          chunk?: string | null
          commonness?: string | null
          created_at?: string
          example?: string | null
          grammar_json?: NonNullable<Json>
          id?: string
          language: string
          level_cerf?: string | null
          meaning_ar: string
          model: string
          normalized_word: string
          schema_version?: number
          search_terms?: string[]
          sense_key: string
          state?: string
          type: string
          updated_at?: string
          verb_tree_node_id?: string | null
          word: string
        }
        Update: {
          audio_config_version?: number | null
          audio_generated_at?: string | null
          audio_path?: string | null
          audio_source_text?: string | null
          chunk?: string | null
          commonness?: string | null
          created_at?: string
          example?: string | null
          grammar_json?: NonNullable<Json>
          id?: string
          language?: string
          level_cerf?: string | null
          meaning_ar?: string
          model?: string
          normalized_word?: string
          schema_version?: number
          search_terms?: string[]
          sense_key?: string
          state?: string
          type?: string
          updated_at?: string
          verb_tree_node_id?: string | null
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "global_lexicon_verb_tree_node_id_fkey"
            columns: ["verb_tree_node_id"]
            isOneToOne: false
            referencedRelation: "verb_tree_nodes"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          activation_attempt_id: string | null
          id: string
          result: string
          review_type: string
          reviewed_at: string
          vocabulary_id: string
        }
        ComputedFields: never
        Insert: {
          activation_attempt_id?: string | null
          id?: string
          result: string
          review_type: string
          reviewed_at?: string
          vocabulary_id: string
        }
        Update: {
          activation_attempt_id?: string | null
          id?: string
          result?: string
          review_type?: string
          reviewed_at?: string
          vocabulary_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_vocabulary_id_fkey"
            columns: ["vocabulary_id"]
            isOneToOne: false
            referencedRelation: "vocabulary"
            referencedColumns: ["id"]
          },
        ]
      }
      user_language_preferences: {
        Row: {
          cefr_level: Database["public"]["Enums"]["cefr_level"]
          language: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cefr_level: Database["public"]["Enums"]["cefr_level"]
          language: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cefr_level?: Database["public"]["Enums"]["cefr_level"]
          language?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_preferences: {
        Row: {
          learning_language: string
          seeded_languages: string[] | null
          show_guide: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          learning_language?: string
          seeded_languages?: string[] | null
          show_guide?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          learning_language?: string
          seeded_languages?: string[] | null
          show_guide?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      verb_tree_nodes: {
        Row: {
          created_at: string
          id: string
          language: string
          lemma: string
          normalized_lemma: string
          parent_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          language: string
          lemma: string
          normalized_lemma: string
          parent_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          language?: string
          lemma?: string
          normalized_lemma?: string
          parent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "verb_tree_nodes_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "verb_tree_nodes"
            referencedColumns: ["id"]
          },
        ]
      }
      vocabulary: {
        Row: {
          chunk: string | null
          commonness: string | null
          created_at: string
          example: string | null
          grammar_json: NonNullable<Json>
          id: string
          language: string
          lexicon_id: string | null
          meaning_ar: string
          next_review_at: string | null
          state: string
          target: string
          type: string
          updated_at: string
          user_id: string
          word: string
        }
        ComputedFields: never
        Insert: {
          chunk?: string | null
          commonness?: string | null
          created_at?: string
          example?: string | null
          grammar_json?: NonNullable<Json>
          id?: string
          language?: string
          lexicon_id?: string | null
          meaning_ar?: string
          next_review_at?: string | null
          state?: string
          target: string
          type: string
          updated_at?: string
          user_id?: string
          word: string
        }
        Update: {
          chunk?: string | null
          commonness?: string | null
          created_at?: string
          example?: string | null
          grammar_json?: NonNullable<Json>
          id?: string
          language?: string
          lexicon_id?: string | null
          meaning_ar?: string
          next_review_at?: string | null
          state?: string
          target?: string
          type?: string
          updated_at?: string
          user_id?: string
          word?: string
        }
        Relationships: [
          {
            foreignKeyName: "vocabulary_lexicon_id_fkey"
            columns: ["lexicon_id"]
            isOneToOne: false
            referencedRelation: "global_lexicon"
            referencedColumns: ["id"]
          },
        ]
      }
      voice_quotas: {
        Row: {
          created_at: string
          granted_seconds: number
          reserved_seconds: number
          updated_at: string
          used_seconds: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_seconds?: number
          reserved_seconds?: number
          updated_at?: string
          used_seconds?: number
          user_id?: string
        }
        Update: {
          created_at?: string
          granted_seconds?: number
          reserved_seconds?: number
          updated_at?: string
          used_seconds?: number
          user_id?: string
        }
        Relationships: []
      }
      voice_session_feedback: {
        Row: {
          created_at: string
          feedback: string | null
          rating: number
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          feedback?: string | null
          rating: number
          session_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          feedback?: string | null
          rating?: number
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_session_feedback_session_owner_fkey"
            columns: ["session_id", "user_id"]
            isOneToOne: true
            referencedRelation: "voice_sessions"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      voice_sessions: {
        Row: {
          cached_input_audio_tokens: number
          cached_input_text_tokens: number
          cached_input_tokens: number
          charged_seconds: number
          created_at: string
          end_reason: string | null
          ended_at: string | null
          id: string
          input_audio_tokens: number
          input_text_tokens: number
          input_tokens: number
          language: string
          last_heartbeat_at: string | null
          model: string | null
          output_audio_tokens: number
          output_text_tokens: number
          output_tokens: number
          provider_session_id: string | null
          reserved_seconds: number
          review_json: Json | null
          review_model: string | null
          reviewed_at: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["voice_session_status"]
          total_tokens: number
          transcript_json: NonNullable<Json>
          transcription_model: string | null
          transcription_seconds: number
          updated_at: string
          user_id: string
          voice: string | null
        }
        ComputedFields: never
        Insert: {
          cached_input_audio_tokens?: number
          cached_input_text_tokens?: number
          cached_input_tokens?: number
          charged_seconds?: number
          created_at?: string
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          input_audio_tokens?: number
          input_text_tokens?: number
          input_tokens?: number
          language?: string
          last_heartbeat_at?: string | null
          model?: string | null
          output_audio_tokens?: number
          output_text_tokens?: number
          output_tokens?: number
          provider_session_id?: string | null
          reserved_seconds?: number
          review_json?: Json | null
          review_model?: string | null
          reviewed_at?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["voice_session_status"]
          total_tokens?: number
          transcript_json?: NonNullable<Json>
          transcription_model?: string | null
          transcription_seconds?: number
          updated_at?: string
          user_id?: string
          voice?: string | null
        }
        Update: {
          cached_input_audio_tokens?: number
          cached_input_text_tokens?: number
          cached_input_tokens?: number
          charged_seconds?: number
          created_at?: string
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          input_audio_tokens?: number
          input_text_tokens?: number
          input_tokens?: number
          language?: string
          last_heartbeat_at?: string | null
          model?: string | null
          output_audio_tokens?: number
          output_text_tokens?: number
          output_tokens?: number
          provider_session_id?: string | null
          reserved_seconds?: number
          review_json?: Json | null
          review_model?: string | null
          reviewed_at?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["voice_session_status"]
          total_tokens?: number
          transcript_json?: NonNullable<Json>
          transcription_model?: string | null
          transcription_seconds?: number
          updated_at?: string
          user_id?: string
          voice?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activate_voice_session: {
        Args: {
          p_model: string
          p_provider_session_id: string
          p_session_id: string
          p_transcription_model?: string
          p_voice: string
        }
        Returns: {
          reserved_seconds: number
          session_id: string
          started_at: string
        }[]
      }
      consume_ai_quota: { Args: { p_action: string }; Returns: boolean }
      finalize_voice_session: {
        Args: {
          p_cached_input_audio_tokens?: number
          p_cached_input_text_tokens?: number
          p_cached_input_tokens?: number
          p_end_reason: string
          p_input_audio_tokens?: number
          p_input_text_tokens?: number
          p_input_tokens?: number
          p_output_audio_tokens?: number
          p_output_text_tokens?: number
          p_output_tokens?: number
          p_session_id: string
          p_status: Database["public"]["Enums"]["voice_session_status"]
          p_total_tokens?: number
          p_transcript_json?: Json
          p_transcription_seconds?: number
        }
        Returns: {
          charged_seconds: number
          remaining_seconds: number
          session_id: string
        }[]
      }
      get_remaining_seconds: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_user_verb_forest: {
        Args: { p_language: string }
        Returns: {
          depth: number
          id: string
          language: string
          lemma: string
          normalized_lemma: string
          parent_id: string
          root_id: string
        }[]
      }
      get_verb_family: {
        Args: { p_language: string; p_lemma: string }
        Returns: {
          depth: number
          id: string
          language: string
          lemma: string
          normalized_lemma: string
          parent_id: string
          root_id: string
        }[]
      }
      get_voice_session_review_source: {
        Args: { p_session_id: string }
        Returns: {
          language: string
          review_json: Json
          transcript_json: Json
        }[]
      }
      heartbeat_voice_session: {
        Args: {
          p_cached_input_audio_tokens?: number
          p_cached_input_text_tokens?: number
          p_cached_input_tokens?: number
          p_input_audio_tokens?: number
          p_input_text_tokens?: number
          p_input_tokens?: number
          p_output_audio_tokens?: number
          p_output_text_tokens?: number
          p_output_tokens?: number
          p_session_id: string
          p_total_tokens?: number
          p_transcript_json?: Json
          p_transcription_seconds?: number
        }
        Returns: {
          session_id: string
          session_remaining_seconds: number
        }[]
      }
      record_learning_result:
        | {
            Args: {
              p_next_review_at: string
              p_result: string
              p_review_type: string
              p_reviewed_at: string
              p_state: string
              p_vocabulary_id: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_activation_attempt_id: string
              p_next_review_at: string
              p_result: string
              p_review_type: string
              p_reviewed_at: string
              p_state: string
              p_vocabulary_id: string
            }
            Returns: Json
          }
      record_learning_results: { Args: { p_results: Json }; Returns: Json }
      recover_stale_voice_session: {
        Args: { p_now?: string; p_user_id: string }
        Returns: undefined
      }
      save_activation_history: {
        Args: { p_attempts: Json; p_word_results: Json }
        Returns: Json
      }
      save_generated_lexicon_entries: {
        Args: {
          p_entries: Json
          p_language: string
          p_model: string
          p_schema_version: number
        }
        Returns: {
          audio_config_version: number | null
          audio_generated_at: string | null
          audio_path: string | null
          audio_source_text: string | null
          chunk: string | null
          commonness: string | null
          created_at: string
          example: string | null
          grammar_json: NonNullable<Json>
          id: string
          language: string
          level_cerf: string | null
          meaning_ar: string
          model: string
          normalized_word: string
          schema_version: number
          search_terms: string[]
          sense_key: string
          state: string
          type: string
          updated_at: string
          verb_tree_node_id: string | null
          word: string
        }[]
        SetofOptions: {
          from: "*"
          to: "global_lexicon"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      save_voice_session_review: {
        Args: {
          p_review_json: Json
          p_review_model: string
          p_session_id: string
        }
        Returns: Json
      }
      search_global_lexicon: {
        Args: { p_language: string; p_limit?: number; p_query: string }
        Returns: {
          chunk: string
          commonness: string
          example: string
          grammar_json: Json
          id: string
          language: string
          meaning_ar: string
          score: number
          search_terms: string[]
          sense_key: string
          type: string
          word: string
        }[]
      }
      search_global_lexicon_bulk: {
        Args: { p_inputs: Json; p_language: string; p_limit?: number }
        Returns: {
          input_id: string
          id: string | null
          language: string | null
          sense_key: string | null
          word: string | null
          meaning_ar: string | null
          type: string | null
          grammar_json: Json | null
          commonness: string | null
          chunk: string | null
          example: string | null
          search_terms: string[] | null
          score: number | null
        }[]
      }
      start_voice_session: {
        Args: { p_language: string }
        Returns: {
          reserved_seconds: number
          session_id: string
        }[]
      }
    }
    Enums: {
      cefr_level: "A1" | "A2" | "B1" | "B2" | "C1" | "C2"
      voice_session_status:
        | "created"
        | "active"
        | "completed"
        | "failed"
        | "abandoned"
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
  public: {
    Enums: {
      cefr_level: ["A1", "A2", "B1", "B2", "C1", "C2"],
      voice_session_status: [
        "created",
        "active",
        "completed",
        "failed",
        "abandoned",
      ],
    },
  },
} as const
