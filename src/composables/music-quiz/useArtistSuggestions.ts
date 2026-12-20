import type { ArtistSuggestion } from "@/composables/music-quiz/useMusicQuiz";
import { $t } from "@/plugins/i18n";
import { toast } from "vue-sonner";
import {
  inject,
  onScopeDispose,
  ref,
  watch,
  type InjectionKey,
  type Ref,
} from "vue";

/** Private per-player artist lookup: the view closes over the player id. */
export type ArtistLookup = (
  token: string,
  query: string,
  entries: string[],
) => Promise<ArtistSuggestion[]>;

export const artistLookupKey: InjectionKey<ArtistLookup> = Symbol(
  "music-quiz-artist-lookup",
);

export interface ArtistSuggestionsInput {
  enabled: boolean;
  token: string;
  query: string;
  entries: string[];
}

const DEBOUNCE_MS = 250;
const MIN_QUERY_LENGTH = 2;

function entriesChanged(previous: string[], current: string[]) {
  return (
    previous.length !== current.length ||
    previous.some((name, index) => name !== current[index])
  );
}

/**
 * Private artist-name autocomplete for the multi-artist answer box. Requests
 * are debounced and dropped whenever the input changes, so the list only ever
 * mirrors the player's current keystrokes — and never outlives them.
 */
export function useArtistSuggestions(
  input: Readonly<Ref<ArtistSuggestionsInput>>,
): Readonly<Ref<ArtistSuggestion[]>> {
  const lookup = inject(artistLookupKey, null);
  const suggestions = ref<ArtistSuggestion[]>([]);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  let failureNotified = false;

  function stop() {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    // Bump so already-open requests can no longer write to the list.
    generation++;
  }

  watch(
    input,
    (value, previous) => {
      const roundChanged =
        !!previous &&
        (previous.token !== value.token ||
          entriesChanged(previous.entries, value.entries));
      stop();
      if (roundChanged) {
        failureNotified = false;
        // A new round or entry set must never show the previous cycle's
        // private matches.
        suggestions.value = [];
      }
      const query = value.query.trim();
      if (!value.enabled || !lookup || query.length < MIN_QUERY_LENGTH) {
        suggestions.value = [];
        return;
      }
      const request = ++generation;
      timer = setTimeout(async () => {
        timer = undefined;
        try {
          const matches = await lookup(value.token, query, value.entries);
          if (request !== generation) return; // superseded by a newer input
          suggestions.value = matches;
          failureNotified = false;
        } catch {
          if (request !== generation) return;
          suggestions.value = [];
          if (!failureNotified) {
            failureNotified = true;
            toast.error($t("providers.music_quiz.artist_suggestions_error"));
          }
        }
      }, DEBOUNCE_MS);
    },
    { deep: true },
  );

  onScopeDispose(() => {
    stop();
    suggestions.value = [];
  });

  return suggestions;
}
