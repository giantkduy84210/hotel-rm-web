"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BedDouble, LogIn } from "lucide-react";
import { homeOf } from "@/lib/accounts";
import { useSession } from "@/hooks/use-role";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const router = useRouter();
  const { signIn } = useSession();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const account = signIn(username, password);
    if (!account) {
      setError("Wrong email or password.");
      return;
    }
    router.replace(homeOf(account.role));
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-10">
      <div className="w-full max-w-[400px] space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <BedDouble className="size-6" strokeWidth={2} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Hotel RM</h1>
            <p className="mt-1 text-sm text-muted-foreground">Sign in with your staff account</p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
          <div className="space-y-1.5">
            <Label htmlFor="username">Email</Label>
            <Input
              id="username"
              type="email"
              autoComplete="email"
              placeholder="name@role.com"
              autoFocus
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setError(null);
              }}
              className="h-10"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              className="h-10"
            />
          </div>
          {error ? (
            <p role="alert" className="text-[13px] font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <LogIn className="size-4" aria-hidden="true" /> Sign in
          </button>
        </form>
      </div>
    </div>
  );
}
