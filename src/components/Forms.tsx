"use client";
import { useActionState, type ReactNode } from "react";
import type { Reply } from "@/lib/schemas";
export function Feedback({ state }: { state: Reply }) {
  return (
    <p role={state.error ? "alert" : "status"} className={state.error ? "feedback danger" : "feedback"}>
      {state.error ?? state.message}
    </p>
  );
}
export function ActionForm({
  action,
  children,
  submit,
  busy,
}: {
  action: (s: Reply, d: FormData) => Promise<Reply>;
  children?: ReactNode;
  submit: string;
  busy: string;
}) {
  const [state, run, pending] = useActionState(action, {});
  return (
    <form action={run}>
      {children}
      <button disabled={pending} style={{ minHeight: 52 }}>
        {pending ? busy : submit}
      </button>
      <Feedback state={state} />
    </form>
  );
}
