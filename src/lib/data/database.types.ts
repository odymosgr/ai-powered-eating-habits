export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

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
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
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
      bodyweight_entry_attempts: {
        Row: {
          confirmed: boolean;
          day: string;
          id: string;
          saved_at: string;
          timezone: string;
          user_id: string;
          weight_kg: number | null;
        };
        ComputedFields: never;
        Insert: {
          confirmed: boolean;
          day: string;
          id: string;
          saved_at?: string;
          timezone: string;
          user_id?: string;
          weight_kg?: number | null;
        };
        Update: {
          confirmed?: boolean;
          day?: string;
          id?: string;
          saved_at?: string;
          timezone?: string;
          user_id?: string;
          weight_kg?: number | null;
        };
        Relationships: [];
      };
      log_messages: {
        Row: {
          id: string;
          sent_at: string;
          text: string;
          thread_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          sent_at?: string;
          text: string;
          thread_id: string;
          user_id?: string;
        };
        Update: {
          id?: string;
          sent_at?: string;
          text?: string;
          thread_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "log_messages_thread_fkey";
            columns: ["user_id", "thread_id"];
            isOneToOne: false;
            referencedRelation: "log_threads";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      log_threads: {
        Row: {
          id: string;
          parse_requested_at: string;
          parse_status: string;
          started_at: string;
          state: string;
          timezone: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          parse_requested_at?: string;
          parse_status?: string;
          started_at?: string;
          state?: string;
          timezone: string;
          user_id?: string;
        };
        Update: {
          id?: string;
          parse_requested_at?: string;
          parse_status?: string;
          started_at?: string;
          state?: string;
          timezone?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      thread_parses: {
        Row: {
          error: string | null;
          id: string;
          is_active: boolean;
          message_id: string;
          model: string;
          outcome: string;
          output: Json | null;
          parsed_at: string;
          prompt_version: string;
          thread_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          error?: string | null;
          id: string;
          is_active?: boolean;
          message_id: string;
          model: string;
          outcome: string;
          output?: Json | null;
          parsed_at?: string;
          prompt_version: string;
          thread_id: string;
          user_id?: string;
        };
        Update: {
          error?: string | null;
          id?: string;
          is_active?: boolean;
          message_id?: string;
          model?: string;
          outcome?: string;
          output?: Json | null;
          parsed_at?: string;
          prompt_version?: string;
          thread_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "thread_parses_message_fkey";
            columns: ["user_id", "thread_id", "message_id"];
            isOneToOne: false;
            referencedRelation: "log_messages";
            referencedColumns: ["user_id", "thread_id", "id"];
          },
          {
            foreignKeyName: "thread_parses_thread_fkey";
            columns: ["user_id", "thread_id"];
            isOneToOne: false;
            referencedRelation: "log_threads";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
    };
    Views: {
      bodyweights: {
        Row: {
          day: string;
          user_id: string;
          weight_kg: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
    };
    Functions: {
      save_thread_parse: {
        Args: {
          error: string;
          message_id: string;
          model: string;
          outcome: string;
          output: Json;
          parse_id: string;
          prompt_version: string;
          thread_id: string;
          user_id: string;
        };
        Returns: undefined;
      };
      send_log_message: {
        Args: {
          message_id: string;
          message_text: string;
          thread_id: string;
          timezone: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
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
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
