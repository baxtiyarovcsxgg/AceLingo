/**
 * Public API of the `learning` module: the languages a learner studies and their levels
 * (tasks 1.19, 1.21). Courses, lessons and progress join this module in later phases.
 */
export { getLearnableLanguages, type LearnableLanguage } from "./languages";
export { LanguagesManager } from "./components/languages-manager";
export { MyLanguagesCard } from "./components/my-languages-card";
