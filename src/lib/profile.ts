import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchIsAdmin } from "./roles";

export type Profile = {
  id: string;
  username: string;
  coins: number;
  owned_dinos: string[];
  growth: Record<string, number>;
  isAdmin: boolean;
};

export const profileQuery = queryOptions({
  queryKey: ["profile"],
  queryFn: async (): Promise<Profile> => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) throw new Error("not signed in");
    const { data, error } = await supabase
      .from("profiles")
      .select("id, username, coins, owned_dinos, growth")
      .eq("id", auth.user.id)
      .single();
    if (error) throw error;
    const isAdmin = await fetchIsAdmin(auth.user.id);
    return { ...data, growth: (data.growth ?? {}) as Record<string, number>, isAdmin };
  },
});
