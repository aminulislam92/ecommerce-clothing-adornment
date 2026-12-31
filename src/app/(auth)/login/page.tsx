import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "লগইন", robots: { index: false } };

export default function LoginPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">লগইন</CardTitle>
        <CardDescription>ইমেইল বা মোবাইল নম্বর দিয়ে প্রবেশ করুন</CardDescription>
      </CardHeader>
      <CardContent>
        {/* useSearchParams রিকোয়েস্ট-নির্ভর, তাই Suspense-এর ভেতরে */}
        <Suspense>
          <LoginForm />
        </Suspense>
      </CardContent>
    </Card>
  );
}
