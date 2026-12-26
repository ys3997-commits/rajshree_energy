import { capitalizeName } from "@rajshree/shared";
import type { Profile } from "@rajshree/shared";
import { getAdminClient } from "./supabase";
import { generateTemporaryPassword } from "./password";
import { AppError } from "./errors";
import type { SsoPayload } from "./sso";

const USERNAME_FORMAT = /^[a-z0-9]+(\.[a-z0-9]+)+[0-9]*$/;

function namesFromTicket(payload: SsoPayload): {
  first_name: string;
  last_name: string;
} {
  const usernameParts = payload.username.split(".").filter(Boolean);
  const nameParts = payload.name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const useTicketName =
    nameParts.length >= 2 && payload.name.trim().toLowerCase() !== "owner";
  const first = useTicketName ? nameParts[0] : usernameParts[0] || "User";
  const last = useTicketName
    ? nameParts[nameParts.length - 1]
    : usernameParts[1] || "User";
  return {
    first_name: capitalizeName(first),
    last_name: capitalizeName(last),
  };
}

function roleFromTicket(payload: SsoPayload): "admin" | "staff" {
  if (payload.kind === "owner" || payload.role === "admin") return "admin";
  return "staff";
}

export async function ensureTaskeasyProfile(
  payload: SsoPayload,
): Promise<Profile> {
  const username = payload.username.trim().toLowerCase();
  if (!USERNAME_FORMAT.test(username)) {
    throw new AppError(400, "This login cannot open TaskEasy", "invalid_username");
  }

  const admin = getAdminClient();
  const { data: existing } = await admin
    .from("profiles")
    .select("*")
    .eq("username", username)
    .maybeSingle();

  if (existing) {
    if (!existing.is_active) {
      const { data: reactivated, error } = await admin
        .from("profiles")
        .update({ is_active: true, must_change_password: false })
        .eq("id", existing.id)
        .select("*")
        .single();
      if (error || !reactivated) {
        throw new AppError(500, "Could not start TaskEasy session", "sso_failed");
      }
      return reactivated as Profile;
    }
    return existing as Profile;
  }

  const names = namesFromTicket(payload);
  const email = `${username}@users.rajshree.internal`;
  const { data: authUser, error: authError } = await admin.auth.admin.createUser({
    email,
    password: generateTemporaryPassword(24),
    email_confirm: true,
    user_metadata: {
      first_name: names.first_name,
      last_name: names.last_name,
      username,
    },
  });

  if (authError || !authUser.user) {
    const { data: raced } = await admin
      .from("profiles")
      .select("*")
      .eq("username", username)
      .maybeSingle();
    if (raced) return raced as Profile;
    throw new AppError(500, "Could not create TaskEasy account", "sso_failed");
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .insert({
      id: authUser.user.id,
      first_name: names.first_name,
      last_name: names.last_name,
      username,
      email,
      role: roleFromTicket(payload),
      work_days: 7,
      is_active: true,
      must_change_password: false,
    })
    .select("*")
    .single();

  if (profileError || !profile) {
    await admin.auth.admin.deleteUser(authUser.user.id);
    const { data: raced } = await admin
      .from("profiles")
      .select("*")
      .eq("username", username)
      .maybeSingle();
    if (raced) return raced as Profile;
    throw new AppError(500, "Could not create TaskEasy account", "sso_failed");
  }

  return profile as Profile;
}
