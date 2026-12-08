import { ActionForm } from "@/components/Forms";
import { signIn } from "@/app/actions";
export const metadata = { title: "Sign in" };
export default function Login() {
  return (
    <main className="login">
      <span className="logo" aria-hidden="true">
        TM
      </span>
      <h1>Sign in to TradeMetrics</h1>
      <p className="muted" style={{ marginTop: 6 }}>
        You stay signed in on this device.
      </p>
      <ActionForm action={signIn} submit="Sign in" busy="Signing in…">
        <label className="field">
          Email
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label className="field">
          Password
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
      </ActionForm>
    </main>
  );
}
