"use client";

import { useActionState } from "react";
import { login } from "@/app/admin/auth-actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <form action={action} className="form">
      <label>パスワード<input type="password" name="password" autoComplete="current-password" required /></label>
      <p className="form-message field-error" role="alert">{state.message}</p>
      <button className="btn primary" type="submit" disabled={pending}>ログイン</button>
    </form>
  );
}
