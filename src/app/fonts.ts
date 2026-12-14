import {
  Noto_Sans_Arabic,
  Noto_Sans_JP,
  Noto_Sans_KR,
  Noto_Sans_SC,
  Onest,
  Unbounded,
} from "next/font/google";

/*
 * Fonts per script. Each family is exposed as a CSS variable and combined into stacks in
 * globals.css. Browsers download a font file only when the page contains characters in its
 * unicode-range, so a Japanese learner never downloads Arabic glyphs and vice versa.
 *
 * `subsets` controls preloading only: every subset's @font-face is still emitted. Only the
 * basic Latin files of the text and display faces are preloaded; Latin Extended, Cyrillic,
 * Arabic and CJK files load when text in those ranges appears.
 */

// Text face: Latin (incl. Uzbek oʻ gʻ, Turkish, Vietnamese-ready) and Cyrillic.
export const textFont = Onest({
  subsets: ["latin"],
  variable: "--ff-text",
  display: "swap",
});

// Display face for headings: wide, geometric, recognisable.
export const displayFont = Unbounded({
  subsets: ["latin"],
  variable: "--ff-display",
  display: "swap",
});

export const arabicFont = Noto_Sans_Arabic({
  subsets: ["arabic"],
  variable: "--ff-arabic",
  display: "swap",
  preload: false,
});

// CJK fonts are served in many small unicode-range slices; none is preloaded.
export const japaneseFont = Noto_Sans_JP({
  variable: "--ff-ja",
  display: "swap",
  preload: false,
});

export const chineseFont = Noto_Sans_SC({
  variable: "--ff-zh",
  display: "swap",
  preload: false,
});

export const koreanFont = Noto_Sans_KR({
  variable: "--ff-ko",
  display: "swap",
  preload: false,
});

export const fontVariables = [
  textFont,
  displayFont,
  arabicFont,
  japaneseFont,
  chineseFont,
  koreanFont,
]
  .map((font) => font.variable)
  .join(" ");
