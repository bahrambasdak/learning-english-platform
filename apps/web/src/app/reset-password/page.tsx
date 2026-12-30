import { Suspense } from "react";
import { AccountActionForm } from "../account-action-form";

export const metadata = { referrer: "no-referrer" };

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <AccountActionForm action="password-reset" />
    </Suspense>
  );
}
