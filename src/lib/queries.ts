import { useQuery } from "@tanstack/react-query";

import { signUpDay } from "./auth";
import { listBodyweights } from "./data/bodyweight";

// The reads two features share, so both show the same cached data.

// Every key starts with "bodyweights", so a save can refresh all of the
// bodyweight queries at once by that prefix.
export const bodyweightKeys = {
  all: ["bodyweights"] as const,
};

// All of them at once: a few thousand at most over years (spec #1).
export function useBodyweights() {
  return useQuery({
    queryKey: bodyweightKeys.all,
    queryFn: listBodyweights,
  });
}

export function useSignUpDay() {
  return useQuery({
    queryKey: ["signUpDay"],
    queryFn: signUpDay,
    // The sign-up day never changes, so it's read once.
    staleTime: Infinity,
  });
}
