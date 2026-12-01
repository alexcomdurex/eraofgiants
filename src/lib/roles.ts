import { supabase } from "@/integrations/supabase/client";

/** The role comes from the protected database table, never from storage or a username. */
export async function fetchIsAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("user_roles")
    .select("id")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw error;
  return data !== null;
}
