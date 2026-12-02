"use client";

import { useEffect, useRef, useState } from "react";
import { useFormAction, type ActionState } from "./action-form";
import { ACCEPT_ATTR } from "@/lib/files";

/** Small inline uploader for one checklist document. */
export function DocUpload({
  docId, label, action,
}: { docId: string; label: string; action: (s: ActionState, fd: FormData) => Promise<ActionState> }) {
  const [state, onSubmit, pending] = useFormAction(action);
  const [name, setName] = useState("");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) { ref.current?.reset(); setName(""); }
  }, [state]);
  const inputId = `file-${docId}`;
  return (
    <form ref={ref} onSubmit={onSubmit} className="flex flex-wrap items-center gap-2" aria-label={`Upload ${label}`}>
      <input type="hidden" name="docId" value={docId} />
      <label htmlFor={inputId} className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[13px] text-link hover:border-line-2 focus-within:ring-[3px] focus-within:ring-focus/50">
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></svg>
        {name ? "Change file" : "Attach file"}
        <input
          id={inputId}
          name="file"
          type="file"
          accept={ACCEPT_ATTR}
          className="sr-only"
          onChange={(e) => setName(e.target.files?.[0]?.name ?? "")}
        />
      </label>
      {name && (
        <>
          <span className="max-w-[200px] truncate text-[13px] text-muted">{name}</span>
          <button className="min-h-8 cursor-pointer rounded-full bg-blue px-3 py-1 text-[13px] text-white hover:bg-blue-dk disabled:opacity-50" disabled={pending}>
            {pending ? "Uploading…" : "Upload"}
          </button>
        </>
      )}
      {state?.error && <span role="alert" className="w-full text-[13px] text-bad">{state.error}</span>}
    </form>
  );
}
