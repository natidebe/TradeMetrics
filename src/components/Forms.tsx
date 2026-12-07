"use client";
import { useActionState, useState, type ReactNode } from "react";
import type { Reply } from "@/lib/schemas";
export function Feedback({ state }: { state: Reply }) {
  return (
    <span
      role={state.error ? "alert" : "status"}
      className={state.error ? "danger" : "feedback"}
    >
      {state.error ?? state.message}
    </span>
  );
}
export function ActionForm({
  action,
  children,
  submit,
  busy,
  confirm = false,
}: {
  action: (s: Reply, d: FormData) => Promise<Reply>;
  children?: ReactNode;
  submit: string;
  busy: string;
  confirm?: boolean;
}) {
  const [state, run, pending] = useActionState(action, {});
  const [armed, arm] = useState(false);
  return (
    <form
      action={(data) => {
        arm(false);
        run(data);
      }}
    >
      {children}
      <div className="actions">
        {confirm && !armed ? (
          <button type="button" className="quiet" onClick={() => arm(true)}>
            {submit}
          </button>
        ) : (
          <button disabled={pending}>
            {pending
              ? busy
              : confirm
                ? "Confirm " + submit.toLowerCase()
                : submit}
          </button>
        )}
        {armed && (
          <button type="button" className="quiet" onClick={() => arm(false)}>
            Cancel
          </button>
        )}
        <Feedback state={state} />
      </div>
    </form>
  );
}
