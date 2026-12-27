import type { BulkGenerationBatch } from "./bulk-import-schema";

export function buildBulkGenerationPrompt(
  input: BulkGenerationBatch,
  dictionaryInstructions: string,
): string {
  return `${dictionaryInstructions}

Bulk request:
- Process every input independently. Return exactly one results item per input, in the same order, with its unchanged inputId and one singular suggestion object. Do not add extra results.
- Use translationHint and grammarHint only to choose the intended sense. If the hints are not useful, choose the most common everyday sense.
- Generate each entry with the same linguistic depth expected from an individual dictionary request. Give the last input the same attention as the first.
- Essential inflections are the minimum, not the complete grammarFacts list. Include useful sense-specific synonyms, collocations, grammatical constructions, and usage notes whenever applicable. When several distinct high-value facts apply, do not stop after only one additional fact.
- Do not reduce the quality or depth of an entry because it belongs to a batch. Omit redundant or irrelevant facts; prioritize educational value over brevity. Never invent facts merely to fill the list.
- chunk already provides one collocation: do not repeat it in commonCollocation. Omit register when it is merely Standard, and omit separable for an ordinary verb where separability is not a useful distinction. Include synonyms only when they can replace this exact sense in a typical sentence.
- Include every required suggestion field. Use the exact grammarFacts key names from the dictionary instructions: for German, partizipII and separable, never participle or separability.

Inputs:
${JSON.stringify(
  input.entries.map(({ inputId, text, translationHint, grammarHint }) => ({
    inputId,
    query: text,
    translationHint,
    grammarHint,
  })),
)}`;
}
