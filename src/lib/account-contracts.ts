import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// Existing runtime contracts; no database schema or generated files are changed.
type Profile = Database["public"]["Tables"]["profiles"];
type ProfileFields = { full_name?: string; avatar_url?: string | null };
export type ProfileDataClient = SupabaseClient<Database & { public: { Tables: {
  profiles: Profile & { Row: ProfileFields; Insert: ProfileFields; Update: ProfileFields };
} } }>;
export type CheckinDataClient = SupabaseClient<Omit<Database, "public"> & { public:
  Omit<Database["public"], "Functions"> & { Functions:
    Omit<Database["public"]["Functions"], "claim_daily_checkin"> & {
      claim_daily_checkin: { Args: { p_ad_session_id: string | null }; Returns: Database["public"]["Functions"]["claim_daily_checkin"]["Returns"] };
    };
  };
}>;