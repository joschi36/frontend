<template>
  <div class="grid gap-4 sm:grid-cols-2">
    <Field>
      <FieldLabel for="quiz-rounds">
        {{ $t("providers.music_quiz.rounds") }}
      </FieldLabel>
      <NumberField
        id="quiz-rounds"
        v-model="roundCount"
        :min="MIN_ROUNDS"
        :max="MAX_ROUNDS"
      >
        <NumberFieldContent>
          <NumberFieldDecrement />
          <NumberFieldInput />
          <NumberFieldIncrement />
        </NumberFieldContent>
      </NumberField>
    </Field>

    <Field>
      <FieldLabel for="quiz-seconds">
        {{ $t("providers.music_quiz.answer_seconds") }}
      </FieldLabel>
      <NumberField
        id="quiz-seconds"
        v-model="answerDuration"
        :min="MIN_SECONDS"
        :max="MAX_SECONDS"
      >
        <NumberFieldContent>
          <NumberFieldDecrement />
          <NumberFieldInput />
          <NumberFieldIncrement />
        </NumberFieldContent>
      </NumberField>
    </Field>

    <Field
      orientation="horizontal"
      class="items-center justify-between gap-4 rounded-lg border p-4 sm:col-span-2"
    >
      <div class="flex flex-col gap-1">
        <FieldLabel for="guess-the-artist-suggestions">
          {{ $t("providers.music_quiz.artist_suggestions") }}
        </FieldLabel>
        <FieldDescription id="guess-the-artist-suggestions-help">
          {{ $t("providers.music_quiz.artist_suggestions_help") }}
        </FieldDescription>
      </div>
      <Switch
        id="guess-the-artist-suggestions"
        v-model="artistSuggestions"
        aria-describedby="guess-the-artist-suggestions-help"
      />
    </Field>
  </div>
</template>

<script setup lang="ts">
import type { MusicQuizSetupAdapterProps } from "@/components/music-quiz/adapter_contracts";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  NumberField,
  NumberFieldContent,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldInput,
} from "@/components/ui/number-field";
import { Switch } from "@/components/ui/switch";
import type { MusicQuizCreateRequest } from "@/composables/music-quiz/useMusicQuiz";
import { $t } from "@/plugins/i18n";
import { computed, ref } from "vue";

const MIN_ROUNDS = 2;
const MAX_ROUNDS = 50;
const DEFAULT_ROUNDS = 5;
const MIN_SECONDS = 5;
const MAX_SECONDS = 120;
const DEFAULT_SECONDS = 30;

const props = defineProps<MusicQuizSetupAdapterProps>();

const roundCount = ref(DEFAULT_ROUNDS);
const answerDuration = ref(DEFAULT_SECONDS);
const artistSuggestions = ref(true);
const rulesValid = computed(
  () =>
    Number.isInteger(roundCount.value) &&
    roundCount.value >= MIN_ROUNDS &&
    roundCount.value <= MAX_ROUNDS &&
    Number.isInteger(answerDuration.value) &&
    answerDuration.value >= MIN_SECONDS &&
    answerDuration.value <= MAX_SECONDS,
);

function buildRequest(uris: string[]): MusicQuizCreateRequest {
  return {
    quiz_type: "guess_the_artist",
    answer_type: "multi_artist",
    config: {
      round_count: roundCount.value,
      answer_duration: answerDuration.value,
      source_uris: uris,
      include_similar_music: props.includeSimilarMusic,
      artist_suggestions: artistSuggestions.value,
    },
  };
}

defineExpose({ buildRequest, rulesValid });
</script>
