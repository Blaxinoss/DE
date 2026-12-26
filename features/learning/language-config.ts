import { LearningLanguage } from "./types";

type LanguageDetails = {
  code: LearningLanguage;
  name: string;
  arabicName: string;
  nativeName: string;
  locale: string;
  adjective: string;
  wordPlaceholder: string;
  chunkPlaceholder: string;
  examplePlaceholder: string;
  activationTask: {
    title: string;
    instructions: string;
    answerPlaceholder: string;
  };
};

export const languageDetails: Record<LearningLanguage, LanguageDetails> = {
  de: {
    code: "de",
    name: "German",
    arabicName: "الألمانية",
    nativeName: "Deutsch",
    locale: "de-DE",
    adjective: "German",
    wordPlaceholder: "vermeiden",
    chunkPlaceholder: "Fehler vermeiden",
    examplePlaceholder: "Ich versuche, unnötige Fehler zu vermeiden.",
    activationTask: {
      title: "احكِ عن قرار صعب اضطررت لاتخاذه.",
      instructions:
        "اكتب من 3 إلى 5 جمل بالألمانية، واستخدم الكلمات المطلوبة بشكل طبيعي.",
      answerPlaceholder: "Ich musste mich entscheiden, ob…",
    },
  },
  en: {
    code: "en",
    name: "English",
    arabicName: "الإنجليزية",
    nativeName: "English",
    locale: "en-US",
    adjective: "English",
    wordPlaceholder: "avoid",
    chunkPlaceholder: "avoid making a mistake",
    examplePlaceholder: "I try to avoid making the same mistake twice.",
    activationTask: {
      title: "احكِ عن قرار صعب اضطررت لاتخاذه.",
      instructions:
        "اكتب من 3 إلى 5 جمل بالإنجليزية، واستخدم الكلمات المطلوبة بشكل طبيعي.",
      answerPlaceholder: "I had to decide whether…",
    },
  },
};
