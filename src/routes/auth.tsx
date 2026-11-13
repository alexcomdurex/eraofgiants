import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { isValidUsername, normalizeUsername, usernameToEmail } from "@/lib/account";
import hero from "@/assets/hero-era-of-giants.jpg";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Era Of Giants" },
      { name: "description", content: "Entre ou crie sua conta no Era Of Giants com usuário e senha." },
      { property: "og:title", content: "Entrar — Era Of Giants" },
      { property: "og:description", content: "Entre ou crie sua conta no Era Of Giants com usuário e senha." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const u = normalizeUsername(username);
    if (!isValidUsername(u)) { toast.error("Usuário: 3 a 20 caracteres (letras, números ou _)."); return; }
    if (password.length < 6) { toast.error("A senha precisa ter pelo menos 6 caracteres."); return; }
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: usernameToEmail(u),
          password,
          options: { data: { username: u } },
        });
        if (error) {
          toast.error(/registered|exists/i.test(error.message) ? "Esse nome de usuário já existe." : traduz(error.message));
          return;
        }
        if (!data.session) {
          const { error: e2 } = await supabase.auth.signInWithPassword({ email: usernameToEmail(u), password });
          if (e2) { toast.error(traduz(e2.message)); return; }
        }
        toast.success(`Bem-vindo, ${u}! Você ganhou 300 moedas e 2 dinossauros.`);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(u), password });
        if (error) { toast.error("Usuário ou senha incorretos."); return; }
      }
      navigate({ to: "/menu" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <img src={hero} alt="" className="auth-bg" width={1920} height={1088} />
      <div className="auth-veil" />
      <form onSubmit={submit} className="auth-card">
        <Link to="/" className="font-display auth-logo">Era Of Giants</Link>
        <div className="auth-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "login"} className="auth-tab" data-active={mode === "login"} onClick={() => setMode("login")}>Entrar</button>
          <button type="button" role="tab" aria-selected={mode === "signup"} className="auth-tab" data-active={mode === "signup"} onClick={() => setMode("signup")}>Criar conta</button>
        </div>
        <label className="auth-label">
          Usuário
          <input className="auth-input" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" placeholder="ex: rex_cacador" maxLength={20} />
        </label>
        <label className="auth-label">
          Senha
          <input className="auth-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder="••••••" />
        </label>
        <button className="menu-cta w-full" disabled={busy}>{busy ? "Aguarde…" : mode === "login" ? "Entrar" : "Criar conta"}</button>
        {mode === "signup" && <p className="auth-note">Guarde bem sua senha: não é possível recuperá-la por email.</p>}
      </form>
    </main>
  );
}

function traduz(msg: string) {
  if (/pwned|weak|leaked|compromised/i.test(msg)) return "Essa senha é muito comum. Escolha outra.";
  if (/rate/i.test(msg)) return "Muitas tentativas. Aguarde um pouco.";
  return msg;
}
