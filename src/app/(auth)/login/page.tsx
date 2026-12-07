import { ActionForm } from "@/components/Forms";
import { signIn } from "@/app/actions";
export default function Login() {
  return (
    <main className="login">
      <div className="brand">TradeMetrics</div>
      <section className="panel">
        <h1>Sign in</h1>
        <ActionForm action={signIn} submit="Sign in" busy="Signing in…">
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
        </ActionForm>
      </section>
    </main>
  );
}
