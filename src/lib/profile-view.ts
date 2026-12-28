import { prisma } from "@/lib/prisma";
import { getIntegrations, isEmailReady, isSmsReady } from "@/lib/integrations";
import { isDemoLocked, ROLE_LABEL } from "@/lib/user-security";
import type { ProfileView } from "@/components/profile-forms";

const dateFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Dhaka",
});

/** প্রোফাইল পেজের জন্য তথ্য — কাস্টমার ও অ্যাডমিন দুই পেজেই */
export async function profileView(userId: string, withRole: boolean): Promise<ProfileView> {
  const [u, integrations] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        emailVerified: true,
        phone: true,
        role: true,
        passwordChangedAt: true,
      },
    }),
    getIntegrations(),
  ]);
  return {
    name: u.name ?? "",
    email: u.email ?? "",
    phone: u.phone ?? "",
    roleLabel: withRole ? ROLE_LABEL[u.role] : undefined,
    smsReady: isSmsReady(integrations),
    emailReady: isEmailReady(integrations),
    emailVerified: !!u.emailVerified,
    demoLocked: isDemoLocked(u),
    passwordChanged: u.passwordChangedAt ? dateFmt.format(u.passwordChangedAt) : null,
  };
}
