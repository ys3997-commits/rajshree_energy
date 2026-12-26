import { Router } from "express";
import { changePasswordSchema, loginSchema } from "@rajshree/shared";
import { getAdminClient } from "../lib/supabase";
import { AppError, sendError } from "../lib/errors";
import { AuthedRequest, requireAuth } from "../middleware/auth";
import { clearCachedAuthProfile, setCachedAuthProfile } from "../lib/auth-cache";
import { config } from "../config";
import {
  recordLogin,
  recordLogout,
  resumeSession,
  touchPresence,
} from "../lib/sessions";
import { createClient } from "@supabase/supabase-js";
import type { Profile } from "@rajshree/shared";
import { hubBaseUrl, readSsoTicket } from "../lib/sso";
import { ensureTaskeasyProfile } from "../lib/provision-sso-profile";

const router = Router();

router.post("/logout", requireAuth, async (req: AuthedRequest, res) => {
  try {
    await recordLogout(req.user!.id);
    clearCachedAuthProfile(req.accessToken);
    res.json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
});

/** Tab/window close or browser quit — record logout without clearing auth (keepalive). */
router.post("/session-end", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const closedAt =
      typeof req.body?.closed_at === "string" ? req.body.closed_at.trim() : undefined;
    await recordLogout(req.user!.id, { fromUnload: true, closedAt });
    res.json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
});

/** Page refresh / second tab still open — undo unload logout stamp. */
router.post("/session-resume", requireAuth, async (req: AuthedRequest, res) => {
  try {
    await resumeSession(req.user!.id);
    res.json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
});

/** Periodic keepalive while the app is open. */
router.post("/presence", requireAuth, async (req: AuthedRequest, res) => {
  try {
    await touchPresence(req.user!.id);
    res.json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
});

async function issueTaskeasySession(payload: {
  kind: "owner" | "staff";
  staffId: string | null;
  username: string;
  name: string;
  role?: "admin" | "staff";
}) {
  const admin = getAdminClient();
  const profile = await ensureTaskeasyProfile({
    v: 1,
    jti: "hub-session",
    aud: "taskeasy",
    kind: payload.kind,
    staffId: payload.staffId,
    username: payload.username,
    name: payload.name,
    role: payload.role,
    exp: Math.floor(Date.now() / 1000) + 60,
  });

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: profile.email,
  });
  const hashed = linkData?.properties?.hashed_token;
  if (linkError || !hashed) {
    throw new AppError(500, "Could not start TaskEasy session", "sso_failed");
  }

  const anon = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await anon.auth.verifyOtp({
    type: "email",
    token_hash: hashed,
  });
  if (error || !data.session) {
    throw new AppError(500, "Could not start TaskEasy session", "sso_failed");
  }

  if (profile.must_change_password) {
    await admin.from("profiles").update({ must_change_password: false }).eq("id", profile.id);
    profile.must_change_password = false;
  }

  await recordLogin(profile.id);
  setCachedAuthProfile(data.session.access_token, profile as Profile);

  return {
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_in: data.session.expires_in,
    user: profile,
  };
}

router.post("/from-hub", async (req, res) => {
  try {
    const secret = process.env.SSO_SECRET?.trim();
    const header = req.headers.authorization;
    if (!secret || header !== `Bearer ${secret}`) {
      throw new AppError(401, "Unauthorized", "unauthorized");
    }
    const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const kind = req.body?.kind === "owner" ? "owner" : "staff";
    if (!username || !name) {
      throw new AppError(400, "Missing Hub user", "invalid_hub_user");
    }
    const session = await issueTaskeasySession({
      kind,
      staffId: typeof req.body?.staffId === "string" ? req.body.staffId : null,
      username,
      name,
      role: req.body?.role === "admin" ? "admin" : "staff",
    });
    res.json(session);
  } catch (err) {
    sendError(res, err);
  }
});

router.post("/sso", async (req, res) => {
  try {
    const ticket = typeof req.body?.ticket === "string" ? req.body.ticket.trim() : "";
    const payload = readSsoTicket(ticket);
    if (!payload) {
      throw new AppError(401, "Invalid or expired ticket", "unauthorized");
    }

    const redeem = await fetch(`${hubBaseUrl()}/api/sso/redeem`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket, aud: "taskeasy" }),
    });
    if (!redeem.ok) {
      throw new AppError(401, "Invalid or expired ticket", "unauthorized");
    }

    const admin = getAdminClient();
    const profile = await ensureTaskeasyProfile(payload);

    const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: profile.email,
    });
    const hashed = linkData?.properties?.hashed_token;
    if (linkError || !hashed) {
      throw new AppError(500, "Could not start TaskEasy session", "sso_failed");
    }

    const anon = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await anon.auth.verifyOtp({
      type: "email",
      token_hash: hashed,
    });
    if (error || !data.session) {
      throw new AppError(500, "Could not start TaskEasy session", "sso_failed");
    }

    if (profile.must_change_password) {
      await admin.from("profiles").update({ must_change_password: false }).eq("id", profile.id);
      profile.must_change_password = false;
    }

    await recordLogin(profile.id);
    setCachedAuthProfile(data.session.access_token, profile as Profile);

    res.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      user: profile,
    });
  } catch (err) {
    sendError(res, err);
  }
});

router.post("/login", async (req, res) => {
  try {
    const body = loginSchema.parse(req.body);
    const admin = getAdminClient();
    const username = body.username.trim().toLowerCase();

    const { data: loginProfile } = await admin
      .from("profiles")
      .select("email, is_active")
      .eq("username", username)
      .maybeSingle();
    if (!loginProfile) throw new AppError(401, "Invalid credentials", "invalid_credentials");
    if (!loginProfile.is_active) {
      throw new AppError(403, "Account is deactivated", "account_inactive");
    }

    const anon = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await anon.auth.signInWithPassword({
      email: loginProfile.email,
      password: body.password,
    });
    if (error || !data.session) {
      throw new AppError(401, "Invalid credentials", "invalid_credentials");
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("*")
      .eq("id", data.user.id)
      .maybeSingle();

    if (!profile || !profile.is_active) {
      throw new AppError(403, "Account is deactivated", "account_inactive");
    }

    await recordLogin(profile.id);
    setCachedAuthProfile(data.session.access_token, profile as Profile);

    res.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      user: profile,
    });
  } catch (err) {
    sendError(res, err);
  }
});

router.post("/refresh", async (req, res) => {
  try {
    const refreshToken =
      typeof req.body?.refresh_token === "string" ? req.body.refresh_token.trim() : "";
    if (!refreshToken) {
      throw new AppError(400, "refresh_token is required", "validation_error");
    }

    const anon = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await anon.auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (error || !data.session) {
      throw new AppError(401, "Session expired. Please sign in again.", "unauthorized");
    }

    const admin = getAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("*")
      .eq("id", data.session.user.id)
      .maybeSingle();
    if (!profile || !profile.is_active) {
      throw new AppError(403, "Account is deactivated", "account_inactive");
    }

    setCachedAuthProfile(data.session.access_token, profile as Profile);

    res.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_in: data.session.expires_in,
      user: profile,
    });
  } catch (err) {
    sendError(res, err);
  }
});

router.get("/me", requireAuth, async (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

router.post("/change-password", requireAuth, async (req: AuthedRequest, res) => {
  try {
    const body = changePasswordSchema.parse(req.body);
    const admin = getAdminClient();
    const userId = req.user!.id;

    if (req.user!.must_change_password && !body.currentPassword) {
      // First-time forced change allowed without current password when flagged
    } else if (body.currentPassword) {
      const anon = createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { error } = await anon.auth.signInWithPassword({
        email: req.user!.email,
        password: body.currentPassword,
      });
      if (error) throw new AppError(400, "Current password is incorrect", "bad_password");
    } else {
      throw new AppError(400, "Current password is required", "validation_error");
    }

    const { error } = await admin.auth.admin.updateUserById(userId, {
      password: body.newPassword,
    });
    if (error) throw new AppError(400, error.message, "password_update_failed");

    await admin
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", userId);

    if (req.accessToken && req.user) {
      setCachedAuthProfile(req.accessToken, {
        ...req.user,
        must_change_password: false,
      });
    } else {
      clearCachedAuthProfile(req.accessToken);
    }

    res.json({ ok: true });
  } catch (err) {
    sendError(res, err);
  }
});

export default router;
