"use client";

import { FormEvent, useState } from "react";
import { signInToHub } from "@/lib/actions/hub-auth";
import { markBrowserSession } from "@/lib/auth/browserSession";

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const username = String(form.get("username") || "");
    const password = String(form.get("password") || "");
    const result = await signInToHub(username, password);
    if (result.ok) {
      markBrowserSession();
      window.location.assign("/");
      return;
    }
    setLoading(false);
    if ("reason" in result && result.reason === "no-pages") {
      setError("This login has no pages assigned. Ask the owner to grant access.");
      return;
    }
    setError("Invalid username or password");
  }

  return (
    <div className="login-shell">
      <form className="login-card" onSubmit={onSubmit}>
        <div className="login-brand">
          <img src="/logo.png" alt="" width={48} height={48} />
          <div>
            <p className="brand">
              Rajshree <span>Hub</span>
            </p>
            <p className="lede">
              Sign in once to open Task Easy, Yura Books, or Documents.
            </p>
          </div>
        </div>
        {error ? <div className="error-box">{error}</div> : null}
        <div className="login-field">
          <label htmlFor="username">Username</label>
          <input
            id="username"
            name="username"
            type="text"
            required
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="prakash.surana"
          />
        </div>
        <div className="login-field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        </div>
        <button type="submit" className="btn" disabled={loading}>
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
