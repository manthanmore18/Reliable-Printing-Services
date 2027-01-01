import "server-only";
import { authClient } from "./auth";

// The logged-in user, or null for visitors who did not log in.
export async function currentUser() {
  const { data } = await (await authClient()).auth.getUser();
  return data.user ?? null;
}
