import { Suspense } from "react";
import { AccountActionForm } from "../account-action-form";

export default function ResendVerificationPage() {
  return (
    <Suspense fallback={null}>
      <AccountActionForm action="resend-verification" />
    </Suspense>
  );
}
