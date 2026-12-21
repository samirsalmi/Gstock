import { useState } from "react";
import { Loader2, Lock, Wrench } from "lucide-react";
import type { AppInfo } from "../lib/types";
import { errorMessage } from "../lib/backend";
import { Button } from "../components/ui/button";
import { Field, Input } from "../components/ui/input";

export function LoginPage({ info, onLogin }: { info: AppInfo; onLogin: (u: string, p: string) => Promise<void> }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onLogin(username, password);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full items-center justify-center bg-slate-900 p-6">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex size-12 items-center justify-center rounded-xl bg-amber-500 text-slate-900">
            <Wrench className="size-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">{info.shopName}</h1>
          <p className="mt-1 text-sm text-slate-500">Connectez-vous pour continuer</p>
        </div>
        <div className="grid gap-4">
          <Field label="Nom d'utilisateur">
            <Input autoFocus value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
          </Field>
          <Field label="Mot de passe" error={error}>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </Field>
          <Button type="submit" disabled={busy || !username || !password} className="mt-2 w-full">
            {busy ? <Loader2 className="animate-spin" /> : <Lock />}
            Se connecter
          </Button>
        </div>
      </form>
    </div>
  );
}
