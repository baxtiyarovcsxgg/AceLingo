import type { Metadata } from "next";

export const metadata: Metadata = { title: "Typography · AceLingo" };

// One sample per interface or learning language, grouped by script. `lang` and `dir` are set
// per sample, as the product will do for learning-language content.
const SAMPLES = [
  { script: "Latin", lang: "en", text: "Learn any language, at your own pace." },
  { script: "Latin", lang: "uz", text: "Oʻzbek tilida gʻalaba va oʻqish." },
  { script: "Latin", lang: "tr", text: "Dil öğrenmek için şimdi başlayın: ığ şç." },
  { script: "Latin", lang: "de", text: "Größere Fortschritte – Schritt für Schritt." },
  { script: "Latin", lang: "fr", text: "Apprenez à parler avec élégance : œuvre, ça." },
  { script: "Latin", lang: "es", text: "¿Aprendemos español mañana? ¡Sí!" },
  { script: "Latin", lang: "pt", text: "Aprender português é fácil: ação, coração." },
  { script: "Latin", lang: "it", text: "Imparare l’italiano è più facile così." },
  { script: "Cyrillic", lang: "ru", text: "Учите языки в своём темпе. Ёлка, щука, эхо." },
  { script: "Arabic", lang: "ar", text: "تعلّم أي لغة بالسرعة التي تناسبك.", dir: "rtl" },
  { script: "Han (Simplified)", lang: "zh", text: "按照自己的节奏学习任何语言。直骨" },
  { script: "Japanese", lang: "ja", text: "自分のペースで、どんな言語でも学べます。直骨" },
  { script: "Hangul", lang: "ko", text: "나만의 속도로 어떤 언어든 배우세요." },
] as const;

export default function TypographyPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-10 p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-4xl font-semibold">Typography</h1>
        <p className="text-muted-foreground">
          Onest for text, Unbounded for Latin and Cyrillic headings, Noto Sans for Arabic, Chinese,
          Japanese and Korean. Each sample sets its own lang and dir.
        </p>
      </header>

      <section aria-labelledby="scale" className="flex flex-col gap-3">
        <h2 id="scale" className="text-2xl font-semibold">
          Scale
        </h2>
        <p className="font-display text-5xl font-semibold">Display 5xl</p>
        <p className="font-display text-3xl font-semibold">Heading 3xl</p>
        <p className="font-display text-xl font-medium">Heading xl</p>
        <p className="text-base">Body base: the quick brown fox jumps over the lazy dog.</p>
        <p className="text-sm text-muted-foreground">Small muted: captions and helper text.</p>
      </section>

      <section aria-labelledby="scripts" className="flex flex-col gap-4">
        <h2 id="scripts" className="text-2xl font-semibold">
          Scripts
        </h2>
        <ul className="flex flex-col divide-y rounded-lg border bg-surface">
          {SAMPLES.map((s) => (
            <li key={s.lang} className="grid gap-1 p-4 sm:grid-cols-[10rem_1fr] sm:gap-4">
              <span className="text-sm text-muted-foreground">
                {s.script} · {s.lang}
              </span>
              <div lang={s.lang} dir={"dir" in s ? s.dir : "ltr"} className="flex flex-col gap-1">
                <span className="font-display text-xl font-semibold" data-sample="heading">
                  {s.text}
                </span>
                <span className="text-base" data-sample="body">
                  {s.text}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
