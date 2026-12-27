import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";

type FieldProps = React.ComponentProps<"input"> & {
  label: string;
  name: string;
  errors?: string[];
};

// লেবেল + ইনপুট + এরর বার্তা একসাথে
export function Field({ label, name, errors, ...props }: FieldProps) {
  const errorId = `${name}-error`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      {props.type === "password" ? (
        <PasswordInput
          id={name}
          name={name}
          aria-invalid={!!errors?.length}
          aria-describedby={errors?.length ? errorId : undefined}
          {...props}
        />
      ) : (
        <Input
          id={name}
          name={name}
          aria-invalid={!!errors?.length}
          aria-describedby={errors?.length ? errorId : undefined}
          {...props}
        />
      )}
      {errors?.length ? (
        <p id={errorId} className="text-destructive text-sm">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}
