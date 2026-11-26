import { basicOptionalReversePlugin, basicPlugin, basicReversePlugin, reverseOnlyPlugin } from "./basic";
import { clozePlugin } from "./cloze";
import { multipleChoicePlugin } from "./multiple-choice";
import { typeInPlugin } from "./type-in";
import type { FlashcardType, FlashcardTypePlugin } from "./plugin";

/** Every flashcard type, keyed by its name. Adding a type means adding one entry here. */
export const flashcardRegistry: Record<FlashcardType, FlashcardTypePlugin<any>> = {
  basic: basicPlugin,
  basic_reverse: basicReversePlugin,
  reverse_only: reverseOnlyPlugin,
  basic_optional_reverse: basicOptionalReversePlugin,
  type_in: typeInPlugin,
  cloze: clozePlugin,
  multiple_choice: multipleChoicePlugin,
};

export function pluginFor(type: FlashcardType): FlashcardTypePlugin<any> {
  return flashcardRegistry[type];
}
