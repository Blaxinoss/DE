"use client";

import { LoadingState, PageHeader } from "@/components/ui";
import { VoiceSessionScreen } from "@/features/voice/components/voice-session-screen";
import { useVocabulary } from "@/features/vocabulary/components/vocabulary-provider";

export default function VoicePage() {
  const { language, loading, saveLanguageLevel } = useVocabulary();

  if (loading) return <LoadingState />;

  return (
    <>
      <PageHeader
        eyebrow="Personalized speaking"
        title="Talk it through"
        description="Practice a real conversation with a tutor that follows your learning language and gives you space to speak."
      />
      <VoiceSessionScreen
        language={language}
        saveLanguageLevel={saveLanguageLevel}
      />
    </>
  );
}
