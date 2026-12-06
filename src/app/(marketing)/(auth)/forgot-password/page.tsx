import type { Metadata } from "next";
import { ForgotPasswordModalContent } from "@/components/auth/forgot-password-modal-content";

export const metadata: Metadata = {
  title: "Reset Password",
  robots: {
    index: false,
    follow: false,
  },
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordModalContent />;
}
