"use client";

import Link from "next/link";
import { useFormAction } from "@/components/action-form";
import { login } from "../actions";
import { FormError } from "@/components/ui";

export default function LoginPage() {
  const [state, action, pending] = useFormAction(login);
  return (
    <>
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="mt-1 text-sm text-slate-600">Welcome back to oneSEVEN.</p>
      <form onSubmit={action} className="mt-6 space-y-4">
        <FormError message={state?.error} />
        <div>
          <label className="label" htmlFor="email">Work email</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input className="input" id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="mt-6 text-sm text-slate-600">
        New to oneSEVEN? <Link className="font-medium text-brand-600 hover:underline" href="/signup">Create an account</Link>
      </p>
    </>
  );
}
