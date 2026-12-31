import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = { title: "রেজিস্টার", robots: { index: false } };

export default function RegisterPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">নতুন অ্যাকাউন্ট</CardTitle>
        <CardDescription>অর্ডার ট্র্যাক ও দ্রুত চেকআউটের জন্য অ্যাকাউন্ট খুলুন</CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense>
          <RegisterForm />
        </Suspense>
      </CardContent>
    </Card>
  );
}
