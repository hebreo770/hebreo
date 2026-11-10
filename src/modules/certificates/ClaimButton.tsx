"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { claimCertificateAction } from "./actions";

/** Pide el certificado de un curso terminado. Si el servidor lo emite, la página se actualiza con el enlace. */
export function ClaimButton({ courseId, label, errorText }: { courseId: string; label: string; errorText: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          const result = await claimCertificateAction(courseId);
          setPending(false);
          if (result === "issued" || result === "exists") router.refresh();
          else setFailed(true);
        }}
        className="btn bg-sun text-ink hover:bg-paper"
      >
        {label}
      </button>
      {failed && <p role="alert" className="text-sm font-medium text-sun">{errorText}</p>}
    </div>
  );
}
