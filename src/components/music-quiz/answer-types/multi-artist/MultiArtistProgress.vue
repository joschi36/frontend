<template>
  <div
    v-if="state.phase === 'answering' || state.phase === 'reveal'"
    class="grid min-w-0 gap-4"
    :class="{
      'lg:grid-cols-2': state.phase === 'answering' && $slots.leaderboard,
    }"
  >
    <Card v-if="state.phase === 'answering'" class="py-4">
      <CardContent
        class="flex flex-wrap items-center justify-between gap-2 px-4"
      >
        <p class="font-semibold">{{ prompt }}</p>
        <p class="text-muted-foreground" role="status">{{ answeredLabel }}</p>
      </CardContent>
    </Card>
    <MultiArtistResults
      v-else-if="artistLabels.length"
      :artist-labels="artistLabels"
      :players="roundPlayers"
    />
    <slot name="leaderboard" />
  </div>
</template>

<script setup lang="ts">
import type {
  MusicQuizAnswerAdapterSlots,
  MusicQuizPresentAnswerAdapterProps,
} from "@/components/music-quiz/adapter_contracts";
import MultiArtistResults from "@/components/music-quiz/answer-types/multi-artist/MultiArtistResults.vue";
import { Card, CardContent } from "@/components/ui/card";
import type {
  MusicQuizGuessTheArtistPublicState,
  MusicQuizMultiArtistRound,
} from "@/composables/music-quiz/useMusicQuiz";
import { getMusicQuizRoundPlayers } from "@/helpers/music_quiz";
import { $t } from "@/plugins/i18n";
import { computed } from "vue";

const props =
  defineProps<
    MusicQuizPresentAnswerAdapterProps<
      MusicQuizGuessTheArtistPublicState,
      MusicQuizMultiArtistRound
    >
  >();
defineSlots<MusicQuizAnswerAdapterSlots>();

const prompt = computed(() =>
  $t(
    "providers.music_quiz.multi_artist_prompt",
    props.currentRound.artist_count,
    { named: { count: props.currentRound.artist_count } },
  ),
);
const answeredLabel = computed(() => {
  const players = getMusicQuizRoundPlayers(
    props.state.players,
    props.currentRound.round_index,
  );
  const answered = players.filter((player) => player.answered).length;
  return $t("providers.music_quiz.multi_artist_answered_count", [
    answered,
    players.length,
  ]);
});
const artistLabels = computed(() => props.currentRound.artist_labels ?? []);
const roundPlayers = computed(() =>
  getMusicQuizRoundPlayers(props.state.players, props.currentRound.round_index),
);
</script>
