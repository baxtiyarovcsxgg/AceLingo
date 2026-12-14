import { getTranslations } from "next-intl/server";
import { getCurrentAccount } from "../account";
import { SignOutButton } from "./sign-out-button";

/** Name of the signed-in user and a sign-out button, for the app header. */
export async function AccountMenu({ locale }: { locale: string }) {
  const account = await getCurrentAccount();
  if (!account) return null;
  const t = await getTranslations("Auth");
  return (
    <div className="flex min-w-0 items-center gap-2">
      <p className="hidden max-w-40 truncate text-sm md:block">
        <span className="sr-only">{t("signedInAs")} </span>
        <span data-testid="account-name">{account.displayName}</span>
      </p>
      <SignOutButton locale={locale} label={t("signOut")} compact />
    </div>
  );
}
