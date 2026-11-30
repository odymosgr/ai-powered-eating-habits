import { useEffect, useState } from "react";

import { toDay } from "./days";
import { supabase } from "./supabase";

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return { error: error?.message ?? null };
}

export async function signOut() {
  // "local" signs out this phone only
  await supabase.auth.signOut({ scope: "local" });
}

/** The day the signed-in user signed up, in the phone's time zone; null when signed out. */
export async function signUpDay(): Promise<string | null> {
  // Reads the stored session, so it needs no network.
  const { data } = await supabase.auth.getSession();
  const createdAt = data.session?.user.created_at;
  return createdAt ? toDay(new Date(createdAt)) : null;
}

export function useAuth() {
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // The first event carries the session restored from the phone's storage.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setIsSignedIn(session !== null);
      setIsLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return { isSignedIn, isLoading };
}
