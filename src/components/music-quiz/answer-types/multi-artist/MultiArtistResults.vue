<template>
  <div class="flex flex-col gap-4" data-testid="multi-artist-results">
    <section class="flex flex-col gap-2">
      <h3 class="text-muted-foreground text-sm font-semibold">
        {{ $t("providers.music_quiz.multi_artist_credits_heading") }}
      </h3>
      <ul
        class="flex flex-wrap gap-2"
        data-testid="multi-artist-credits"
        :aria-label="$t('providers.music_quiz.multi_artist_credits_heading')"
      >
        <li
          v-for="label in artistLabels"
          :key="label"
          class="bg-primary/10 text-primary max-w-full rounded-full px-3 py-1 text-sm font-semibold wrap-anywhere"
        >
          {{ label }}
        </li>
      </ul>
    </section>
    <ul class="flex flex-col gap-2">
      <li
        v-for="row in rows"
        :key="row.name"
        class="flex flex-col gap-1 rounded-xl border border-solid px-4 py-3"
        data-testid="multi-artist-result-row"
      >
        <p class="text-sm font-semibold wrap-break-word">{{ row.name }}</p>
        <p class="font-semibold">{{ row.outcome }}</p>
        <p v-if="row.detail" class="text-muted-foreground text-sm">
          {{ row.detail }}
        </p>
        <ul v-if="row.matched.length" class="flex flex-wrap gap-1.5">
          <li
            v-for="label in row.matched"
            :key="label"
            class="bg-muted max-w-full rounded-full px-2.5 py-0.5 text-xs font-semibold wrap-anywhere"
          >
            {{ label }}
          </li>
        </ul>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import type {
  MusicQuizMultiArtistPlayer,
  MusicQuizMultiArtistYourAnswer,
} from "@/composables/music-quiz/useMusicQuiz";
import { $t, canonicalizeLocale, i18n } from "@/plugins/i18n";
import { computed } from "vue";

/** The requesting player's private answer, when this view has one. */
interface MultiArtistPersonalDetail {
  name: string;
  answer?: MusicQuizMultiArtistYourAnswer;
}

interface MultiArtistResultRow {
  name: string;
  outcome: string;
  detail: string;
  matched: string[];
}

// Callers pass only the players the round belongs to; late joiners are
// filtered out upstream.
const props = defineProps<{
  artistLabels: string[];
  players: MusicQuizMultiArtistPlayer[];
  you?: MultiArtistPersonalDetail;
}>();

const total = computed(() => props.artistLabels.length);

function formatPercent(fraction: number): string {
  return new Intl.NumberFormat(canonicalizeLocale(i18n.global.locale.value), {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(fraction);
}

// The server scales the base score by (total + matched) / (2 * total), so the
// multiplier is derived from the match count alone — never from the points.
function multiplierLabel(matchedCount: number): string {
  if (total.value <= 0) return "";
  const fraction =
    matchedCount <= 0 ? 0 : (total.value + matchedCount) / (2 * total.value);
  return $t("providers.music_quiz.multi_artist_multiplier", [
    formatPercent(fraction),
  ]);
}

function outcomeLabel(skipped: boolean, matchedCount: number): string {
  if (skipped) {
    return $t("providers.music_quiz.multi_artist_result_skipped");
  }
  if (matchedCount <= 0) {
    return $t("providers.music_quiz.multi_artist_result_zero");
  }
  if (total.value > 0 && matchedCount >= total.value) {
    return $t("providers.music_quiz.multi_artist_result_all");
  }
  return $t("providers.music_quiz.multi_artist_result_partial");
}

const rows = computed<MultiArtistResultRow[]>(() =>
  props.players.map((player) => {
    const answer =
      props.you?.name === player.name ? props.you?.answer : undefined;
    const lastAnswer = player.last_answer;
    const skipped = answer?.skipped ?? false;
    const matchedCount =
      answer?.matched_count ?? lastAnswer?.matched_count ?? 0;
    const matched =
      answer?.matched_artists ?? lastAnswer?.matched_artists ?? [];
    const points = answer?.points ?? lastAnswer?.points ?? 0;
    const hasResult = !!answer || !!lastAnswer;
    const detailParts = hasResult
      ? [
          $t("providers.music_quiz.multi_artist_matched_count", [
            matchedCount,
            total.value,
          ]),
          ...(skipped ? [] : [multiplierLabel(matchedCount)]),
          $t("providers.music_quiz.result_points", [points]),
        ].filter(Boolean)
      : [];
    return {
      name: player.name,
      outcome: hasResult
        ? outcomeLabel(skipped, matchedCount)
        : $t("providers.music_quiz.multi_artist_result_no_answer"),
      detail: detailParts.join(" · "),
      // The server's canonical labels, never the player's typed entries.
      matched,
    };
  }),
);
</script>
