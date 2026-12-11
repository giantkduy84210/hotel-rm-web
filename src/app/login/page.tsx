"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { BedDouble, CalendarDays, Eye, EyeOff, LogIn, Tag, UsersRound } from "lucide-react";
import { homeOf } from "@/lib/accounts";
import { useSession } from "@/hooks/use-role";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/* What each person does here, in the words of the job. No account details. */
const JOBS = [
  { icon: Tag, who: "Revenue manager", what: "Sets the rate for the month, the booking limits and which groups to take." },
  { icon: UsersRound, who: "Reservations", what: "Answers groups that ask for rooms with a rate worth quoting." },
  { icon: CalendarDays, who: "Front office", what: "Sees each coming night and when to stop taking bookings." },
] as const;

const FIELD =
  "h-11 border-slate-300 bg-white text-[15px] text-slate-900 placeholder:text-slate-500 focus-visible:border-primary dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";

export default function LoginPage() {
  const router = useRouter();
  const { signIn } = useSession();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* Left: what the product is for (wide screens only) */}
      <aside className="hidden flex-col justify-between bg-primary p-12 text-primary-foreground lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-white/15">
            <BedDouble className="size-5" aria-hidden="true" />
          </span>
          <span className="text-lg font-semibold text-white">Hotel RM</span>
        </div>
        <div className="max-w-[460px] space-y-8">
          <h2 className="text-[34px] font-semibold leading-tight tracking-tight text-white">
            Rates, groups and booking limits, decided with the numbers in front of you.
          </h2>
          <ul className="space-y-5">
            {JOBS.map(({ icon: Icon, who, what }) => (
              <li key={who} className="flex gap-4">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[15px] font-semibold text-white">{who}</p>
                  <p className="text-[14px] leading-relaxed text-primary-foreground/85">{what}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[13px] text-primary-foreground/75">Hotel revenue management for the resort and the city hotel.</p>
      </aside>

      {/* Right: the form */}
      <main className="flex items-center justify-center bg-background px-5 py-10">
        <div className="w-full max-w-[400px] space-y-7">
          <div className="space-y-1.5">
            <span className="mb-3 flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground lg:hidden">
              <BedDouble className="size-5" aria-hidden="true" />
            </span>
            <h1 className="text-[28px] font-semibold tracking-tight text-foreground">Sign in</h1>
            <p className="text-[15px] text-foreground/75">Use your hotel work account.</p>
          </div>

          <form onSubmit={submit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="username" className="text-[14px] font-semibold text-foreground">
                Email
              </Label>
              <Input
                id="username"
                type="email"
                autoComplete="email"
                placeholder="Your work email"
                autoFocus
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setError(null);
                }}
                className={FIELD}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-[14px] font-semibold text-foreground">
                Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError(null);
                  }}
                  className={`${FIELD} pr-11`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-slate-500 hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                </button>
              </div>
            </div>
            {error ? (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[14px] font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
              >
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-[15px] font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
            >
              <LogIn className="size-4" aria-hidden="true" /> Sign in
            </button>
          </form>

          <p className="text-[14px] text-foreground/70">Forgot your password? Ask your manager.</p>
        </div>
      </main>
    </div>
  );
}
