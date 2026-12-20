<template>
  <template v-if="state.phase === 'answering'">
    <h2 class="text-lg font-semibold">{{ prompt }}</h2>
    <template v-if="lockedAnswer">
      <p class="text-muted-foreground text-sm" role="status">
        {{ lockedLabel }}
      </p>
      <ul
        v-if="lockedAnswer.artist_entries.length"
        class="flex list-none flex-wrap gap-2"
      >
        <li
          v-for="entry in lockedAnswer.artist_entries"
          :key="entry"
          class="bg-muted max-w-full rounded-lg px-3 py-2 wrap-anywhere"
        >
          {{ entry }}
        </li>
      </ul>
    </template>
    <p
      v-else-if="!eligible"
      class="text-muted-foreground text-center"
      role="status"
    >
      {{ $t("providers.music_quiz.waiting_for_next") }}
    </p>
    <div v-else class="flex min-w-0 flex-col gap-3">
      <ul v-if="entries.length" class="flex list-none flex-wrap gap-2">
        <li
          v-for="(entry, index) in entries"
          :key="entry"
          class="bg-muted flex max-w-full items-center rounded-lg"
        >
          <Button
            type="button"
            variant="ghost"
            class="h-auto min-h-11 min-w-0 text-start whitespace-normal wrap-anywhere"
            :aria-label="$t('providers.music_quiz.multi_artist_edit', [entry])"
            :aria-pressed="editingIndex === index"
            :disabled="blocked || !!pendingEntry || editingIndex !== null"
            data-testid="multi-artist-edit"
            @click="editEntry(index, entry)"
          >
            {{ entry }}
            <Pencil class="size-3.5 shrink-0" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            class="size-11 shrink-0"
            :aria-label="
              $t('providers.music_quiz.multi_artist_remove', [entry])
            "
            :disabled="blocked"
            data-testid="multi-artist-remove"
            @click="removeEntry(index)"
          >
            <X class="size-4" aria-hidden="true" />
          </Button>
        </li>
      </ul>

      <Label :for="inputId">
        {{
          $t(
            editingIndex === null
              ? "providers.music_quiz.multi_artist_input"
              : "providers.music_quiz.multi_artist_edit_input",
          )
        }}
      </Label>
      <div class="flex items-center gap-2">
        <Input
          :id="inputId"
          ref="artistInput"
          v-model="pending"
          class="h-11 flex-1 text-base"
          :disabled="blocked || atLimit"
          :aria-invalid="!!entryError || undefined"
          :aria-describedby="statusId"
          role="combobox"
          aria-haspopup="listbox"
          aria-autocomplete="list"
          :aria-expanded="showSuggestions"
          :aria-controls="suggestionListId"
          :aria-activedescendant="
            activeIndex === null
              ? undefined
              : `${suggestionListId}-${activeIndex}`
          "
          autocomplete="off"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="done"
          @keydown="onKeydown"
          @focus="dismissed = false"
          @blur="dismissed = true"
        />
        <Button
          type="button"
          variant="outline"
          size="lg"
          :disabled="!canSaveEntry"
          data-testid="multi-artist-add"
          @click="saveEntry"
        >
          {{
            $t(
              editingIndex === null
                ? "providers.music_quiz.multi_artist_add"
                : "providers.music_quiz.multi_artist_save",
            )
          }}
        </Button>
      </div>
      <ul
        v-if="showSuggestions"
        :id="suggestionListId"
        class="border-input bg-popover max-h-60 flex list-none flex-col overflow-y-auto rounded-lg border p-1 shadow-sm"
        role="listbox"
        :aria-label="$t('providers.music_quiz.multi_artist_suggestions')"
        data-testid="multi-artist-suggestions"
      >
        <li
          v-for="(suggestion, index) in suggestions"
          :id="`${suggestionListId}-${index}`"
          :key="suggestion.key"
          role="option"
          :aria-selected="activeIndex === index"
          class="cursor-pointer rounded-md px-3 py-2 text-base wrap-anywhere"
          :class="activeIndex === index ? 'bg-accent' : ''"
          data-testid="multi-artist-suggestion"
          @pointerdown.prevent
          @click="selectSuggestion(suggestion)"
        >
          {{ suggestion.name }}
        </li>
      </ul>
      <p
        :id="statusId"
        class="text-sm"
        :class="entryError ? 'text-destructive' : 'text-muted-foreground'"
        role="status"
      >
        {{
          entryError ||
          $t("providers.music_quiz.multi_artist_entry_limit", [
            currentRound.artist_count,
          ])
        }}
      </p>

      <div class="flex flex-wrap gap-2">
        <Button
          v-if="editingIndex !== null"
          type="button"
          variant="ghost"
          size="lg"
          :disabled="blocked"
          @click="clearPending"
        >
          {{ $t("cancel") }}
        </Button>
        <Button
          type="button"
          size="lg"
          :disabled="!canSubmit"
          data-testid="multi-artist-submit"
          @click="submit('submit')"
        >
          {{ $t("providers.music_quiz.multi_artist_submit") }}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="lg"
          :disabled="blocked"
          data-testid="multi-artist-skip"
          @click="submit('skip')"
        >
          {{ $t("providers.music_quiz.multi_artist_skip") }}
        </Button>
      </div>
    </div>
  </template>
  <template v-else-if="state.phase === 'reveal'">
    <p v-if="!eligible" class="text-muted-foreground text-center" role="status">
      {{ $t("providers.music_quiz.waiting_for_next") }}
    </p>
    <MultiArtistResults
      v-else-if="artistLabels.length"
      :artist-labels="artistLabels"
      :players="roundPlayers"
      :you="{ name: state.you.name, answer: state.you.answer }"
    />
  </template>
</template>

<script setup lang="ts">
import type {
  MusicQuizPlayerAnswerAdapterEmits,
  MusicQuizPlayerAnswerAdapterProps,
} from "@/components/music-quiz/adapter_contracts";
import MultiArtistResults from "@/components/music-quiz/answer-types/multi-artist/MultiArtistResults.vue";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  artistLookupKey,
  useArtistSuggestions,
  type ArtistSuggestionsInput,
} from "@/composables/music-quiz/useArtistSuggestions";
import type {
  ArtistSuggestion,
  MusicQuizGuessTheArtistPersonalizedState,
  MusicQuizMultiArtistRound,
  MusicQuizMultiArtistSubmission,
} from "@/composables/music-quiz/useMusicQuiz";
import { getMusicQuizRoundPlayers } from "@/helpers/music_quiz";
import { $t } from "@/plugins/i18n";
import { Pencil, X } from "@lucide/vue";
import {
  computed,
  inject,
  nextTick,
  ref,
  useId,
  useTemplateRef,
  watch,
} from "vue";

const MAX_ARTIST_ENTRY_LENGTH = 200;
const IME_PROCESS_KEY_CODE = 229;
const props =
  defineProps<
    MusicQuizPlayerAnswerAdapterProps<
      MusicQuizGuessTheArtistPersonalizedState,
      MusicQuizMultiArtistRound
    >
  >();
const emit = defineEmits<MusicQuizPlayerAnswerAdapterEmits<"multi_artist">>();

const inputId = useId();
const statusId = useId();
const suggestionListId = useId();
const artistInput = useTemplateRef<InstanceType<typeof Input>>("artistInput");
const entries = ref<string[]>([]);
const pending = ref("");
const editingIndex = ref<number | null>(null);
// Bridge the tick before the parent's request is reflected in the busy prop.
const dispatching = ref(false);
const lockedAnswer = computed(() => props.state.you.answer);
const eligible = computed(
  () => props.state.you.active_from_round <= props.currentRound.round_index,
);
const artistLabels = computed(() => props.currentRound.artist_labels ?? []);
const roundPlayers = computed(() =>
  getMusicQuizRoundPlayers(props.state.players, props.currentRound.round_index),
);
const blocked = computed(
  () =>
    props.busy ||
    dispatching.value ||
    !!lockedAnswer.value ||
    !eligible.value ||
    props.state.phase !== "answering",
);
const lockedLabel = computed(() =>
  $t(
    lockedAnswer.value?.skipped
      ? "providers.music_quiz.multi_artist_skipped"
      : "providers.music_quiz.answered",
  ),
);
const prompt = computed(() =>
  $t(
    "providers.music_quiz.multi_artist_prompt",
    props.currentRound.artist_count,
    { named: { count: props.currentRound.artist_count } },
  ),
);
const atLimit = computed(
  () =>
    editingIndex.value === null &&
    entries.value.length >= props.currentRound.artist_count,
);
const pendingEntry = computed(() => pending.value.trim());
const entryError = computed(() => {
  const entry = pendingEntry.value;
  if (!entry) return "";
  if (atLimit.value)
    return $t("providers.music_quiz.multi_artist_entry_limit", [
      props.currentRound.artist_count,
    ]);
  // The server counts Unicode code points, not UTF-16 code units.
  if ([...entry].length > MAX_ARTIST_ENTRY_LENGTH) {
    return $t("providers.music_quiz.multi_artist_entry_too_long", [
      MAX_ARTIST_ENTRY_LENGTH,
    ]);
  }
  const key = entry.normalize().toLowerCase();
  if (
    entries.value.some(
      (name, index) =>
        index !== editingIndex.value && name.normalize().toLowerCase() === key,
    )
  ) {
    return $t("providers.music_quiz.multi_artist_duplicate");
  }
  return "";
});
const canSaveEntry = computed(
  () =>
    !blocked.value &&
    !atLimit.value &&
    !!pendingEntry.value &&
    !entryError.value,
);
const canSubmit = computed(
  () =>
    !blocked.value &&
    (pendingEntry.value || editingIndex.value !== null
      ? canSaveEntry.value
      : entries.value.length > 0),
);

// Optional private autocomplete: only the game's own config enables it, and
// the player id stays behind the injected lookup closure.
const artistLookup = inject(artistLookupKey, null);
const activeIndex = ref<number | null>(null);
const dismissed = ref(false);
const suggestionInput = computed<ArtistSuggestionsInput>(() => ({
  enabled:
    !!artistLookup &&
    props.state.artist_suggestions &&
    !blocked.value &&
    !atLimit.value,
  token: props.currentRound.round_token,
  query: pending.value,
  entries: entries.value,
}));
const suggestions = useArtistSuggestions(suggestionInput);
const showSuggestions = computed(
  () => !dismissed.value && suggestions.value.length > 0,
);

// A new keystroke restarts navigation and reopens the list.
watch(pending, () => {
  activeIndex.value = null;
  dismissed.value = false;
});
// A refreshed reply invalidates the highlight position.
watch(suggestions, () => {
  activeIndex.value = null;
});

watch([() => props.currentRound.round_token, () => props.state.phase], () => {
  entries.value = [];
  clearPending();
});

function clearPending() {
  pending.value = "";
  editingIndex.value = null;
}

function editEntry(index: number, entry: string) {
  editingIndex.value = index;
  pending.value = entry;
  void nextTick(() => artistInput.value?.focus());
}

function removeEntry(index: number) {
  entries.value.splice(index, 1);
  if (editingIndex.value === index) clearPending();
  else if (editingIndex.value !== null && editingIndex.value > index)
    editingIndex.value--;
}

function entriesWithPending(): string[] {
  const next = [...entries.value];
  if (editingIndex.value === null) next.push(pendingEntry.value);
  else next[editingIndex.value] = pendingEntry.value;
  return next;
}

function saveEntry() {
  if (!canSaveEntry.value) return;
  entries.value = entriesWithPending();
  clearPending();
  if (!atLimit.value) artistInput.value?.focus();
}

function selectSuggestion(suggestion: ArtistSuggestion) {
  // Suggestions insert through the same Add path as typed text, so the
  // trim/duplicate/limit rules apply unchanged.
  pending.value = suggestion.name;
  activeIndex.value = null;
  dismissed.value = true;
  saveEntry();
  artistInput.value?.focus();
}

function onKeydown(event: KeyboardEvent) {
  // Some browsers report composition's confirming Enter as key code 229.
  if (event.isComposing || event.keyCode === IME_PROCESS_KEY_CODE) return;
  if (event.key === "Escape" && showSuggestions.value) {
    event.preventDefault();
    dismissed.value = true;
    activeIndex.value = null;
    return;
  }
  if (
    (event.key === "ArrowDown" || event.key === "ArrowUp") &&
    showSuggestions.value
  ) {
    event.preventDefault();
    if (activeIndex.value === null)
      activeIndex.value =
        event.key === "ArrowDown" ? 0 : suggestions.value.length - 1;
    else if (event.key === "ArrowDown")
      activeIndex.value = Math.min(
        activeIndex.value + 1,
        suggestions.value.length - 1,
      );
    else activeIndex.value = Math.max(activeIndex.value - 1, 0);
    return;
  }
  if (event.key !== "Enter") return;
  event.preventDefault();
  // Selecting a highlighted name commits it instead of the typed draft.
  if (showSuggestions.value && activeIndex.value !== null)
    selectSuggestion(suggestions.value[activeIndex.value]);
  else saveEntry();
}

function submit(action: MusicQuizMultiArtistSubmission["action"]) {
  if (blocked.value || (action === "submit" && !canSubmit.value)) return;
  const artistEntries =
    action === "skip"
      ? []
      : pendingEntry.value
        ? entriesWithPending()
        : [...entries.value];
  dispatching.value = true;
  emit("submit", {
    answer_type: "multi_artist",
    round_token: props.currentRound.round_token,
    action,
    artist_entries: artistEntries,
  });
  // Leave the draft intact until the server reports the lock or the round ends.
  void nextTick(() => {
    dispatching.value = false;
  });
}
</script>
