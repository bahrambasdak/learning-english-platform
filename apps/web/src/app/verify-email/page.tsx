import { Suspense } from "react";
import { AccountActionForm } from "../account-action-form";

export const metadata = { referrer: "no-referrer" };

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <AccountActionForm action="verify-email" />
    </Suspense>
  );
}
