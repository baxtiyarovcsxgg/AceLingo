"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";
import { describedBy, Field, FormError } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { requestAccountDeletion } from "../actions";

/** Re-authenticates and requests deletion; the database refuses sole admins. */
export function DeleteAccountForm({ hasPassword }: { hasPassword: boolean }) {
  const t = useTranslations("Privacy.deletion");
  const te = useTranslations("Privacy.deletion.errors");
  const locale = useLocale();
  const id = useId();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const errorText = error
    ? te.has(error as never)
      ? te(error as never)
      : te("unexpected")
    : undefined;
  const passwordError = error === "passwordRequired" || error === "passwordWrong";

  return (
    <form
      noValidate
      aria-busy={pending}
      className="flex flex-col gap-4 rounded-lg border border-destructive/40 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        setError(undefined);
        startTransition(async () => {
          const result = await requestAccountDeletion(
            { password: hasPassword ? password : undefined, confirm: confirm as true },
            locale,
          );
          if (!result.ok) setError(result.error);
        });
      }}
    >
      {passwordError ? null : <FormError message={errorText} />}
      {hasPassword ? (
        <Field
          id={`${id}-password`}
          label={t("password")}
          hint={t("passwordHint")}
          error={passwordError ? errorText : undefined}
        >
          <Input
            id={`${id}-password`}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            {...describedBy(`${id}-password`, passwordError ? errorText : undefined, true)}
          />
        </Field>
      ) : (
        <p className="text-sm text-muted-foreground">{t("recentSignInHint")}</p>
      )}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-destructive"
          checked={confirm}
          onChange={(event) => setConfirm(event.target.checked)}
        />
        <span>{t("confirm", { days: 30 })}</span>
      </label>
      <div>
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? <Spinner aria-hidden /> : null}
          {t("submit")}
        </Button>
      </div>
    </form>
  );
}
