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
      day_marks: {
        Row: {
          cause: string;
          completed: boolean;
          day: string;
          id: string;
          marked_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cause: string;
          completed: boolean;
          day: string;
          id: string;
          marked_at?: string;
          user_id?: string;
        };
        Update: {
          cause?: string;
          completed?: boolean;
          day?: string;
          id?: string;
          marked_at?: string;
          user_id?: string;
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
          abandoned_at: string | null;
          done_at: string | null;
          id: string;
          parse_requested_at: string;
          parse_status: string;
          pinned_day: string | null;
          replaced_meal_event_id: string | null;
          started_at: string;
          state: string;
          timezone: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          abandoned_at?: string | null;
          done_at?: string | null;
          id: string;
          parse_requested_at?: string;
          parse_status?: string;
          pinned_day?: string | null;
          replaced_meal_event_id?: string | null;
          started_at?: string;
          state?: string;
          timezone: string;
          user_id?: string;
        };
        Update: {
          abandoned_at?: string | null;
          done_at?: string | null;
          id?: string;
          parse_requested_at?: string;
          parse_status?: string;
          pinned_day?: string | null;
          replaced_meal_event_id?: string | null;
          started_at?: string;
          state?: string;
          timezone?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "log_threads_replaced_meal_event_fkey";
            columns: ["user_id", "replaced_meal_event_id"];
            isOneToOne: false;
            referencedRelation: "meal_events";
            referencedColumns: ["user_id", "id"];
          },
          {
            foreignKeyName: "log_threads_replaced_meal_event_fkey";
            columns: ["user_id", "replaced_meal_event_id"];
            isOneToOne: false;
            referencedRelation: "visible_meal_events";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      meal_event_removals: {
        Row: {
          id: string;
          meal_event_id: string;
          removed_at: string;
          replacing_thread_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          meal_event_id: string;
          removed_at?: string;
          replacing_thread_id?: string | null;
          user_id?: string;
        };
        Update: {
          id?: string;
          meal_event_id?: string;
          removed_at?: string;
          replacing_thread_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meal_event_removals_meal_event_fkey";
            columns: ["user_id", "meal_event_id"];
            isOneToOne: true;
            referencedRelation: "meal_events";
            referencedColumns: ["user_id", "id"];
          },
          {
            foreignKeyName: "meal_event_removals_meal_event_fkey";
            columns: ["user_id", "meal_event_id"];
            isOneToOne: true;
            referencedRelation: "visible_meal_events";
            referencedColumns: ["user_id", "id"];
          },
          {
            foreignKeyName: "meal_event_removals_replacing_thread_fkey";
            columns: ["user_id", "replacing_thread_id"];
            isOneToOne: true;
            referencedRelation: "log_threads";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      meal_events: {
        Row: {
          comment: string;
          eaten_at: string;
          id: string;
          logged_at: string;
          name: string;
          occasion: string;
          part_of_day: string | null;
          thread_id: string;
          timezone: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          comment?: string;
          eaten_at: string;
          id: string;
          logged_at?: string;
          name: string;
          occasion: string;
          part_of_day?: string | null;
          thread_id: string;
          timezone: string;
          user_id?: string;
        };
        Update: {
          comment?: string;
          eaten_at?: string;
          id?: string;
          logged_at?: string;
          name?: string;
          occasion?: string;
          part_of_day?: string | null;
          thread_id?: string;
          timezone?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meal_events_thread_fkey";
            columns: ["user_id", "thread_id"];
            isOneToOne: true;
            referencedRelation: "log_threads";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      meal_items: {
        Row: {
          carbs_g: number;
          fat_g: number;
          id: string;
          kcal: number;
          key: string;
          meal_event_id: string;
          name: string;
          parent_key: string | null;
          portion: string | null;
          protein_g: number;
          quantity: number;
          status: string;
          unit: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          carbs_g: number;
          fat_g: number;
          id: string;
          kcal: number;
          key: string;
          meal_event_id: string;
          name: string;
          parent_key?: string | null;
          portion?: string | null;
          protein_g: number;
          quantity: number;
          status: string;
          unit: string;
          user_id?: string;
        };
        Update: {
          carbs_g?: number;
          fat_g?: number;
          id?: string;
          kcal?: number;
          key?: string;
          meal_event_id?: string;
          name?: string;
          parent_key?: string | null;
          portion?: string | null;
          protein_g?: number;
          quantity?: number;
          status?: string;
          unit?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "meal_items_meal_event_fkey";
            columns: ["user_id", "meal_event_id"];
            isOneToOne: false;
            referencedRelation: "meal_events";
            referencedColumns: ["user_id", "id"];
          },
          {
            foreignKeyName: "meal_items_meal_event_fkey";
            columns: ["user_id", "meal_event_id"];
            isOneToOne: false;
            referencedRelation: "visible_meal_events";
            referencedColumns: ["user_id", "id"];
          },
          {
            foreignKeyName: "meal_items_parent_fkey";
            columns: ["user_id", "meal_event_id", "parent_key"];
            isOneToOne: false;
            referencedRelation: "meal_items";
            referencedColumns: ["user_id", "meal_event_id", "key"];
          },
        ];
      };
      thread_choices: {
        Row: {
          id: string;
          kind: string;
          made_at: string;
          parse_id: string;
          target_key: string;
          thread_id: string;
          user_id: string;
          value: string | null;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          kind: string;
          made_at?: string;
          parse_id: string;
          target_key: string;
          thread_id: string;
          user_id?: string;
          value?: string | null;
        };
        Update: {
          id?: string;
          kind?: string;
          made_at?: string;
          parse_id?: string;
          target_key?: string;
          thread_id?: string;
          user_id?: string;
          value?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "thread_choices_parse_fkey";
            columns: ["user_id", "thread_id", "parse_id"];
            isOneToOne: false;
            referencedRelation: "thread_parses";
            referencedColumns: ["user_id", "thread_id", "id"];
          },
          {
            foreignKeyName: "thread_choices_thread_fkey";
            columns: ["user_id", "thread_id"];
            isOneToOne: false;
            referencedRelation: "log_threads";
            referencedColumns: ["user_id", "id"];
          },
        ];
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
      completed_days: {
        Row: {
          day: string;
          user_id: string;
        };
        ComputedFields: never;
        Relationships: [];
      };
      visible_meal_events: {
        Row: {
          comment: string;
          day: string | null;
          eaten_at: string;
          eaten_time: string | null;
          id: string;
          logged_at: string;
          name: string;
          occasion: string;
          part_of_day: string | null;
          thread_id: string;
          timezone: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          comment?: string | null;
          day?: never;
          eaten_at?: string | null;
          eaten_time?: never;
          id?: string | null;
          logged_at?: string | null;
          name?: string | null;
          occasion?: string | null;
          part_of_day?: string | null;
          thread_id?: string | null;
          timezone?: string | null;
          user_id?: string | null;
        };
        Update: {
          comment?: string | null;
          day?: never;
          eaten_at?: string | null;
          eaten_time?: never;
          id?: string | null;
          logged_at?: string | null;
          name?: string | null;
          occasion?: string | null;
          part_of_day?: string | null;
          thread_id?: string | null;
          timezone?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "meal_events_thread_fkey";
            columns: ["user_id", "thread_id"];
            isOneToOne: true;
            referencedRelation: "log_threads";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
    };
    Functions: {
      abandon_log_thread: { Args: { thread_id: string }; Returns: undefined };
      finish_log_thread: {
        Args: { meal_event_id: string; thread_id: string };
        Returns: undefined;
      };
      mark_day: {
        Args: {
          completed: boolean;
          day: string;
          mark_id: string;
          timezone: string;
        };
        Returns: undefined;
      };
      remove_meal: {
        Args: { meal_event_id: string; removal_id: string };
        Returns: undefined;
      };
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
          pinned_day?: string;
          replaced_meal_event_id?: string;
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
