import { logoutAction } from "@/actions/auth";
import { Button } from "@/components/ui/button";

export function LogoutButton(props: React.ComponentProps<typeof Button>) {
  return (
    <form action={logoutAction}>
      <Button type="submit" variant="outline" size="sm" {...props}>
        লগআউট
      </Button>
    </form>
  );
}
