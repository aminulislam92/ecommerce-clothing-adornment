import type { Metadata } from "next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = { title: "পাসওয়ার্ড ভুলে গেছেন", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">পাসওয়ার্ড ভুলে গেছেন?</CardTitle>
        <CardDescription>মোবাইলে SMS বা ইমেইলে কোড পাঠিয়ে নতুন পাসওয়ার্ড দিন</CardDescription>
      </CardHeader>
      <CardContent>
        <ForgotPasswordForm />
      </CardContent>
    </Card>
  );
}
