import { Suspense } from "react";
import { AccountActionForm } from "../account-action-form";

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <AccountActionForm action="request-password-reset" />
    </Suspense>
  );
}
