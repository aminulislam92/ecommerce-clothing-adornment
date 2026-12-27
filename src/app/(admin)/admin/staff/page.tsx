import { redirect } from "next/navigation";

// স্টাফ এখন “ইউজার” পেজের ভেতরে — পুরনো লিংক ভাঙবে না
export default function StaffRedirect() {
  redirect("/admin/users?f=staff");
}
