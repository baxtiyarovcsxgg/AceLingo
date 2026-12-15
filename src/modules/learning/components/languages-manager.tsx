import { getTranslations } from "next-intl/server";
import { getLearnableLanguages, getMyLanguages } from "../languages";
import { maxLanguages } from "../levels";
import { AddLanguageForm } from "./add-language-form";
import { LanguageRow } from "./language-row";

/**
 * The "My languages" page: every language the learner studies, with its level, status and
 * the primary choice, and a form to add another. Archived languages keep their history and
 * can be restored.
 */
export async function LanguagesManager() {
  const t = await getTranslations("Languages");
  const [mine, learnable] = await Promise.all([getMyLanguages(), getLearnableLanguages()]);
  const current = mine.filter((item) => item.status !== "archived");
  const archived = mine.filter((item) => item.status === "archived");
  const inList = new Set(mine.map((item) => item.code));
  const full = current.length >= maxLanguages;

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="current-languages" className="flex flex-col gap-3">
        <h2 id="current-languages" className="text-lg font-semibold">
          {t("currentTitle")}
        </h2>
        {current.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("emptyBody")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {current.map((language) => (
              <LanguageRow key={language.id} language={language} canRestore={!full} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="add-language" className="flex flex-col gap-3">
        <h2 id="add-language" className="text-lg font-semibold">
          {t("addTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("limitNote", { max: maxLanguages })}</p>
        {full ? (
          <p className="text-sm">{t("errors.tooManyLanguages", { max: maxLanguages })}</p>
        ) : (
          <AddLanguageForm languages={learnable.filter((item) => !inList.has(item.code))} />
        )}
      </section>

      {archived.length > 0 ? (
        <section aria-labelledby="archived-languages" className="flex flex-col gap-3">
          <h2 id="archived-languages" className="text-lg font-semibold">
            {t("archivedTitle")}
          </h2>
          <ul className="flex flex-col gap-3">
            {archived.map((language) => (
              <LanguageRow key={language.id} language={language} canRestore={!full} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
