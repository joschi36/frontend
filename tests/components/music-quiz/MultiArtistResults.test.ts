import MultiArtistResults from "@/components/music-quiz/answer-types/multi-artist/MultiArtistResults.vue";
import type {
  MusicQuizMultiArtistPlayer,
  MusicQuizMultiArtistYourAnswer,
} from "@/composables/music-quiz/useMusicQuiz";
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, values: unknown[] = []) => {
    const messages: Record<string, string> = {
      "providers.music_quiz.multi_artist_credits_heading": "Credited artists",
      "providers.music_quiz.multi_artist_result_partial": "Partial match",
      "providers.music_quiz.multi_artist_result_zero": "No artists matched",
      "providers.music_quiz.multi_artist_result_all": "All artists matched",
      "providers.music_quiz.multi_artist_result_skipped": "Skipped the round",
      "providers.music_quiz.multi_artist_result_no_answer": "No answer",
      "providers.music_quiz.multi_artist_matched_count": "{0} of {1}",
      "providers.music_quiz.multi_artist_multiplier": "{0} of the points",
      "providers.music_quiz.result_points": "+{0} points",
    };
    const message = messages[key] ?? key;
    return message
      .replace("{0}", String(values[0] ?? ""))
      .replace("{1}", String(values[1] ?? ""));
  },
  canonicalizeLocale: (locale: string) => locale,
  i18n: { global: { locale: { value: "en" } } },
}));

const ARTIST_LABELS = ["Alpha", "Beta", "Gamma", "Delta"];

function player(
  name: string,
  overrides: Partial<MusicQuizMultiArtistPlayer> = {},
): MusicQuizMultiArtistPlayer {
  return {
    name,
    score: 0,
    ready: false,
    answered: false,
    active_from_round: 1,
    ...overrides,
  };
}

function lockedAnswer(
  overrides: Partial<MusicQuizMultiArtistYourAnswer> = {},
): MusicQuizMultiArtistYourAnswer {
  return {
    artist_entries: ["Alpha"],
    skipped: false,
    answered_at: 2,
    ...overrides,
  };
}

function mountResults(
  overrides: Partial<InstanceType<typeof MultiArtistResults>["$props"]> = {},
) {
  return mount(MultiArtistResults, {
    props: {
      artistLabels: ARTIST_LABELS,
      players: [
        player("Ana", {
          answered: true,
          last_answer: {
            matched_artists: ["Alpha"],
            matched_count: 1,
            correct: true,
            points: 312,
          },
        }),
      ],
      ...overrides,
    },
  });
}

describe("MultiArtistResults", () => {
  it("renders the effective credits and a solo player's matches", () => {
    const wrapper = mountResults();

    const credits = wrapper.get('[data-testid="multi-artist-credits"]');
    expect(wrapper.text()).toContain("Credited artists");
    for (const label of ARTIST_LABELS) {
      expect(credits.text()).toContain(label);
    }

    const rows = wrapper.findAll('[data-testid="multi-artist-result-row"]');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.text()).toContain("Ana");
    // The server's own summary of the answer, not the raw typed entries.
    expect(rows[0]?.text()).toContain("Partial match");
    expect(rows[0]?.text()).toContain("1 of 4");
    expect(rows[0]?.text()).toContain("62.5% of the points");
    expect(rows[0]?.text()).toContain("+312 points");
    expect(rows[0]?.text()).toContain("Alpha");
    expect(rows[0]?.text()).not.toContain("All artists matched");
    expect(rows[0]?.text()).not.toContain("All artists correct");
  });

  it("derives the multiplier from the match count, never the points", () => {
    const labels = ["Alpha", "Beta", "Gamma"];
    const oneOfThree = player("Ana", {
      answered: true,
      last_answer: {
        matched_artists: ["Alpha"],
        matched_count: 1,
        correct: true,
        points: 333,
      },
    });
    const twoOfThree = player("Ben", {
      answered: true,
      last_answer: {
        matched_artists: ["Alpha", "Beta"],
        matched_count: 2,
        correct: true,
        points: 417,
      },
    });

    let wrapper = mountResults({ artistLabels: labels, players: [oneOfThree] });
    expect(wrapper.text()).toContain("1 of 3");
    expect(wrapper.text()).toContain("66.7% of the points");
    expect(wrapper.text()).not.toContain("33.3%");

    wrapper = mountResults({ artistLabels: labels, players: [twoOfThree] });
    expect(wrapper.text()).toContain("2 of 3");
    expect(wrapper.text()).toContain("83.3% of the points");
    // A partial answer stays partial even when the multiplier rounds high.
    expect(wrapper.text()).toContain("Partial match");
    expect(wrapper.text()).not.toContain("All artists matched");
  });

  it("marks a full-credit answer as complete with the whole credit list", () => {
    const wrapper = mountResults({
      players: [
        player("Ben", {
          answered: true,
          last_answer: {
            matched_artists: ARTIST_LABELS,
            matched_count: 4,
            correct: true,
            points: 500,
          },
        }),
      ],
    });

    expect(wrapper.text()).toContain("All artists matched");
    expect(wrapper.text()).toContain("4 of 4");
    expect(wrapper.text()).toContain("100% of the points");
    expect(wrapper.text()).toContain("+500 points");
  });

  it("labels an unmatched answer as an explicit zero", () => {
    const wrapper = mountResults({
      players: [
        player("Cleo", {
          answered: true,
          last_answer: {
            matched_artists: [],
            matched_count: 0,
            correct: false,
            points: 0,
          },
        }),
      ],
    });

    expect(wrapper.text()).toContain("No artists matched");
    expect(wrapper.text()).toContain("0 of 4");
    expect(wrapper.text()).toContain("0% of the points");
    expect(wrapper.text()).toContain("+0 points");
  });

  it("labels a skip from the player's private answer, not the public one", () => {
    const wrapper = mountResults({
      players: [player("Ana", { answered: true })],
      you: {
        name: "Ana",
        answer: lockedAnswer({
          artist_entries: [],
          skipped: true,
          matched_artists: [],
          matched_count: 0,
          correct: false,
          points: 0,
        }),
      },
    });

    expect(wrapper.text()).toContain("Skipped the round");
    expect(wrapper.text()).toContain("0 of 4");
    expect(wrapper.text()).toContain("+0 points");
    expect(wrapper.text()).not.toContain("No answer");
    expect(wrapper.text()).not.toContain("of the points");
  });

  it("keeps a player without a lock at no answer without inventing points", () => {
    const wrapper = mountResults({
      players: [player("Cleo", { answered: false })],
    });

    expect(wrapper.text()).toContain("No answer");
    expect(wrapper.text()).not.toContain("of the points");
    expect(wrapper.text()).not.toContain("+");
  });

  it("prefers the requesting player's private match detail", () => {
    const wrapper = mountResults({
      you: {
        name: "Ana",
        answer: lockedAnswer({
          artist_entries: ["alpaca", "Beta"],
          matched_artists: ["Alpha"],
          matched_count: 1,
          correct: true,
          points: 312,
        }),
      },
    });

    const row = wrapper.get('[data-testid="multi-artist-result-row"]');
    expect(row.text()).toContain("1 of 4");
    expect(row.text()).toContain("+312 points");
    // Raw typed entries never reach the shared summary.
    expect(row.text()).not.toContain("alpaca");
  });
});
