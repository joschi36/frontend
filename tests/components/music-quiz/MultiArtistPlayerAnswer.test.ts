import MultiArtistPlayerAnswer from "@/components/music-quiz/answer-types/multi-artist/MultiArtistPlayerAnswer.vue";
import {
  artistLookupKey,
  type ArtistLookup,
} from "@/composables/music-quiz/useArtistSuggestions";
import type {
  ArtistSuggestion,
  MusicQuizGuessTheArtistPersonalizedState,
  MusicQuizMultiArtistRound,
  MusicQuizMultiArtistSubmission,
} from "@/composables/music-quiz/useMusicQuiz";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "vue-sonner";

vi.mock("vue-sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
afterEach(() => vi.clearAllMocks());

vi.mock("@/plugins/i18n", () => ({
  $t: (key: string, args: unknown[] = []) =>
    args.length ? `${key}:${args.join(",")}` : key,
}));

enableAutoUnmount(afterEach);

const round: MusicQuizMultiArtistRound = {
  question: null,
  round_index: 0,
  started_at: 1,
  deadline: 31,
  auto_advance_at: null,
  artist_count: 2,
  round_token: "r1",
};
const state: MusicQuizGuessTheArtistPersonalizedState = {
  quiz_type: "guess_the_artist",
  answer_type: "multi_artist",
  phase: "answering",
  artist_suggestions: false,
  name: null,
  include_similar_music: false,
  auto_start_at: null,
  mode: "remote",
  round_count: 5,
  answer_duration: 30,
  players: [],
  current_round: round,
  you: { name: "Player", score: 0, ready: false, active_from_round: 0 },
};

function mountAnswer(
  overrides: Partial<
    InstanceType<typeof MultiArtistPlayerAnswer>["$props"]
  > = {},
) {
  return mount(MultiArtistPlayerAnswer, {
    props: { state, currentRound: round, busy: false, ...overrides },
  });
}

const INPUT = "input";
const ADD = '[data-testid="multi-artist-add"]';
const SUBMIT = '[data-testid="multi-artist-submit"]';
const SKIP = '[data-testid="multi-artist-skip"]';
const EDIT = '[data-testid="multi-artist-edit"]';
const REMOVE = '[data-testid="multi-artist-remove"]';

async function add(wrapper: ReturnType<typeof mountAnswer>, text: string) {
  await wrapper.get(INPUT).setValue(text);
  await wrapper.get(ADD).trigger("click");
}

describe("MultiArtistPlayerAnswer", () => {
  it("locks pending names once", async () => {
    const wrapper = mountAnswer();
    await add(wrapper, " AC/DC ");
    await wrapper.get(INPUT).setValue("Earth, Wind & Fire");
    const submit = wrapper.get(SUBMIT);
    await Promise.all([submit.trigger("click"), submit.trigger("click")]);

    expect(wrapper.emitted("submit")).toEqual([
      [
        {
          answer_type: "multi_artist",
          round_token: "r1",
          action: "submit",
          artist_entries: ["AC/DC", "Earth, Wind & Fire"],
        },
      ],
    ]);
  });

  it("edits without splitting punctuation", async () => {
    const wrapper = mountAnswer();
    await add(wrapper, "Earth, Wind & Fire");
    await add(wrapper, "AC/DC");
    expect(wrapper.findAll(EDIT).map((chip) => chip.text())).toEqual([
      "Earth, Wind & Fire",
      "AC/DC",
    ]);
    await wrapper.get(EDIT).trigger("click");
    expect(wrapper.get<HTMLInputElement>(INPUT).element.value).toBe(
      "Earth, Wind & Fire",
    );
    await wrapper.get(INPUT).setValue("  Simon & Garfunkel  ");
    await wrapper.get(INPUT).trigger("keydown", { key: "Enter" });
    await wrapper.findAll(REMOVE)[1].trigger("click");
    expect(wrapper.findAll(EDIT).map((chip) => chip.text())).toEqual([
      "Simon & Garfunkel",
    ]);
    expect(wrapper.emitted("submit")).toBeUndefined();
  });

  it("skips explicitly", async () => {
    const wrapper = mountAnswer();
    await add(wrapper, "AC/DC");
    await wrapper.get(INPUT).setValue("Pending");
    await wrapper.get(SKIP).trigger("click");
    expect(wrapper.emitted("submit")).toEqual([
      [
        {
          answer_type: "multi_artist",
          round_token: "r1",
          action: "skip",
          artist_entries: [],
        },
      ],
    ]);
  });

  it("bounds the number of entries and exposes the limit", async () => {
    const wrapper = mountAnswer();
    await add(wrapper, "First");
    await add(wrapper, "Second");
    expect(wrapper.get(INPUT).attributes("disabled")).toBeDefined();
    expect(wrapper.get(ADD).attributes("disabled")).toBeDefined();
    expect(wrapper.text()).toContain(
      "providers.music_quiz.multi_artist_entry_limit:2",
    );
    expect(wrapper.findAll(EDIT)).toHaveLength(2);
    await wrapper.get(REMOVE).trigger("click");
    expect(wrapper.get(INPUT).attributes("disabled")).toBeUndefined();
  });

  it("rejects duplicates, blanks and overlong names without truncating them", async () => {
    const wrapper = mountAnswer();
    const input = wrapper.get<HTMLInputElement>(INPUT);
    await input.setValue("  ");
    expect(wrapper.get(SUBMIT).attributes("disabled")).toBeDefined();
    await add(wrapper, "Björk");
    await input.setValue("  BJÖRK  ");
    expect(wrapper.get(ADD).attributes("disabled")).toBeDefined();
    expect(wrapper.get(SUBMIT).attributes("disabled")).toBeDefined();
    expect(wrapper.text()).toContain(
      "providers.music_quiz.multi_artist_duplicate",
    );

    const longName = "🎵".repeat(200);
    await input.setValue(longName + "x");
    expect(wrapper.get(ADD).attributes("disabled")).toBeDefined();
    expect(wrapper.get(SUBMIT).attributes("disabled")).toBeDefined();
    expect(wrapper.text()).toContain(
      "providers.music_quiz.multi_artist_entry_too_long:200",
    );
    expect(input.element.value).toBe(longName + "x");
    await add(wrapper, longName);
    expect(wrapper.findAll(EDIT).map((chip) => chip.text())).toEqual([
      "Björk",
      longName,
    ]);
  });

  it("does not add or submit when Enter commits IME composition", async () => {
    const wrapper = mountAnswer();
    const input = wrapper.get(INPUT);
    await input.setValue("宇多田ヒカル");
    await input.trigger("keydown", { key: "Enter", isComposing: true });
    expect(wrapper.findAll(EDIT)).toHaveLength(0);
    expect(wrapper.emitted("submit")).toBeUndefined();
    await input.trigger("keydown", { key: "Enter" });
    expect(wrapper.get(EDIT).text()).toBe("宇多田ヒカル");
    expect(wrapper.emitted("submit")).toBeUndefined();
  });

  it("disables entry while busy and keeps a failed submission's draft for retry", async () => {
    const wrapper = mountAnswer();
    await add(wrapper, "AC/DC");
    await wrapper.get(INPUT).setValue("Pending");
    await wrapper.get(SUBMIT).trigger("click");
    await wrapper.setProps({ busy: true });
    for (const control of [INPUT, EDIT, REMOVE, ADD, SUBMIT, SKIP]) {
      expect(wrapper.get(control).attributes("disabled")).toBeDefined();
    }
    await wrapper.setProps({ busy: false });
    expect(wrapper.get(EDIT).text()).toBe("AC/DC");
    expect(wrapper.get<HTMLInputElement>(INPUT).element.value).toBe("Pending");
    await wrapper.get(SUBMIT).trigger("click");
    expect(wrapper.emitted("submit")).toHaveLength(2);
    expect(wrapper.emitted("submit")?.[1]).toEqual(
      wrapper.emitted("submit")?.[0],
    );
  });

  it.each([
    { artist_entries: ["AC/DC"], skipped: false, answered_at: 3 },
    { artist_entries: [], skipped: true, answered_at: 3 },
  ])("restores a locked answer on reconnect ($skipped)", (answer) => {
    const wrapper = mountAnswer({
      state: { ...state, you: { ...state.you, answer } },
    });
    expect(wrapper.find(INPUT).exists()).toBe(false);
    expect(wrapper.find(SUBMIT).exists()).toBe(false);
    expect(wrapper.find(SKIP).exists()).toBe(false);
    expect(wrapper.text()).toContain(
      answer.skipped ? "providers.music_quiz.multi_artist_skipped" : "AC/DC",
    );
    expect(wrapper.emitted("submit")).toBeUndefined();
  });

  it("waits for the next round when the player joined late", () => {
    const wrapper = mountAnswer({
      state: { ...state, you: { ...state.you, active_from_round: 1 } },
    });
    expect(wrapper.find(INPUT).exists()).toBe(false);
    expect(wrapper.find(SKIP).exists()).toBe(false);
    expect(wrapper.text()).toContain("providers.music_quiz.waiting_for_next");
  });

  it("clears the draft on a round token or phase change without submitting", async () => {
    const wrapper = mountAnswer();
    await add(wrapper, "AC/DC");
    await wrapper.get(INPUT).setValue("Pending");
    await wrapper.setProps({ currentRound: { ...round, round_token: "r2" } });
    expect(wrapper.findAll(EDIT)).toHaveLength(0);
    expect(wrapper.get<HTMLInputElement>(INPUT).element.value).toBe("");
    await add(wrapper, "New draft");
    await wrapper.setProps({ state: { ...state, phase: "reveal" } });
    expect(wrapper.find(INPUT).exists()).toBe(false);
    await wrapper.setProps({ state });
    expect(wrapper.findAll(EDIT)).toHaveLength(0);
    expect(wrapper.get<HTMLInputElement>(INPUT).element.value).toBe("");
    expect(wrapper.emitted("submit")).toBeUndefined();
  });
});

describe("MultiArtistPlayerAnswer suggestions", () => {
  const LIST = '[data-testid="multi-artist-suggestions"]';
  const SUGGESTION = '[data-testid="multi-artist-suggestion"]';
  const bjork: ArtistSuggestion = { key: "b1", name: "Björk" };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => {
      resolve = res;
    });
    return { promise, resolve };
  }

  function wrapperInput(wrapper: ReturnType<typeof mountWithLookup>) {
    return wrapper.get<HTMLInputElement>(INPUT);
  }

  function mountWithLookup(
    lookup: ArtistLookup | null,
    overrides: Partial<
      InstanceType<typeof MultiArtistPlayerAnswer>["$props"]
    > = {},
  ) {
    return mount(MultiArtistPlayerAnswer, {
      props: {
        state: { ...state, artist_suggestions: true },
        currentRound: round,
        busy: false,
        ...overrides,
      },
      ...(lookup
        ? { global: { provide: { [artistLookupKey as symbol]: lookup } } }
        : {}),
    });
  }

  it("stays silent when disabled, one character or without a player", async () => {
    const lookup = vi.fn().mockResolvedValue([bjork]);
    const input = wrapperInput(mountWithLookup(lookup));
    await input.setValue("b");
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).not.toHaveBeenCalled();

    await input.setValue("bj");
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).toHaveBeenCalledWith("r1", "bj", []);

    const configuredOff = wrapperInput(mountWithLookup(lookup, { state }));
    await configuredOff.setValue("bj");
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).toHaveBeenCalledTimes(1);

    const anonymous = wrapperInput(mountWithLookup(null));
    await anonymous.setValue("bj");
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it("debounces and discards stale replies", async () => {
    const first = deferred<ArtistSuggestion[]>();
    const second = deferred<ArtistSuggestion[]>();
    const lookup = vi.fn((token: string, query: string) =>
      query === "bj" ? first.promise : second.promise,
    );
    const wrapper = mountWithLookup(lookup);
    await add(wrapper, "Air");
    const input = wrapper.get<HTMLInputElement>(INPUT);
    await input.setValue("bj");
    expect(lookup).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).toHaveBeenCalledWith("r1", "bj", ["Air"]);
    expect(wrapper.find(LIST).exists()).toBe(false);

    await input.setValue("bjo");
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).toHaveBeenCalledTimes(2);

    // the r1-era reply lands after r2 opened: it must never render
    first.resolve([bjork]);
    await vi.advanceTimersByTimeAsync(0);
    expect(wrapper.text()).not.toContain("Björk");

    second.resolve([{ key: "b2", name: "Björk" }]);
    await vi.advanceTimersByTimeAsync(0);
    expect(wrapper.text()).toContain("Björk");
    expect(wrapper.get(LIST).attributes("role")).toBe("listbox");
    expect(wrapper.get(SUGGESTION).attributes("role")).toBe("option");
  });

  it("keeps free text on errors", async () => {
    const lookup = vi.fn().mockRejectedValue(new Error("offline"));
    const wrapper = mountWithLookup(lookup);
    await add(wrapper, "Air");
    const input = wrapper.get<HTMLInputElement>(INPUT);
    await input.setValue("bj");
    await vi.advanceTimersByTimeAsync(250);
    await vi.advanceTimersByTimeAsync(0);
    expect(wrapper.find(LIST).exists()).toBe(false);
    expect(input.element.value).toBe("bj");
    expect(toast.error).toHaveBeenCalledOnce();
    expect(toast.error).toHaveBeenCalledWith(
      "providers.music_quiz.artist_suggestions_error",
    );

    // a second failure does not repeat the notice
    await input.setValue("bjo");
    await vi.advanceTimersByTimeAsync(250);
    expect(toast.error).toHaveBeenCalledOnce();

    // ordinary free text stays usable after failures
    await input.setValue("Björk Trio");
    await wrapper.get(ADD).trigger("click");
    expect(wrapper.findAll(EDIT).map((chip) => chip.text())).toEqual([
      "Air",
      "Björk Trio",
    ]);
  });

  it("selects by keyboard and touch", async () => {
    const lookup = vi.fn((token: string, query: string) =>
      query === "bj"
        ? Promise.resolve([bjork])
        : Promise.resolve([{ key: "s1", name: "Simon & Garfunkel" }]),
    );
    const wrapper = mountWithLookup(lookup);
    await add(wrapper, "Air");
    const input = wrapper.get<HTMLInputElement>(INPUT);
    expect(input.attributes("aria-expanded")).toBe("false");
    await input.setValue("bj");
    await vi.advanceTimersByTimeAsync(250);
    expect(input.attributes("aria-expanded")).toBe("true");

    // keyboard: the list follows arrows and Enter inserts through Add
    await input.trigger("keydown", { key: "ArrowDown" });
    const listId = wrapper.get(LIST).attributes("id");
    expect(input.attributes("aria-activedescendant")).toBe(`${listId}-0`);
    await input.trigger("keydown", { key: "Enter" });
    expect(wrapper.findAll(EDIT).map((chip) => chip.text())).toEqual([
      "Air",
      "Björk",
    ]);
    expect(wrapper.find(LIST).exists()).toBe(false);
    expect(wrapper.emitted("submit")).toBeUndefined();

    await wrapper.get(SUBMIT).trigger("click");
    const submissions = wrapper.emitted("submit");
    expect(submissions).toHaveLength(1);
    const submission = submissions![0][0] as MusicQuizMultiArtistSubmission;
    expect(submission.artist_entries).toEqual(["Air", "Björk"]);

    // touch: pointerdown keeps the input's focus, click commits the name
    await wrapper.get(REMOVE).trigger("click");
    await input.setValue("si");
    await vi.advanceTimersByTimeAsync(250);
    const option = wrapper.get(SUGGESTION);
    await option.trigger("pointerdown");
    await option.trigger("click");
    expect(wrapper.findAll(EDIT).map((chip) => chip.text())).toEqual([
      "Björk",
      "Simon & Garfunkel",
    ]);
  });

  it("dismisses with Escape and blur without clearing the draft", async () => {
    const lookup = vi.fn().mockResolvedValue([bjork]);
    const wrapper = mountWithLookup(lookup);
    const input = wrapper.get<HTMLInputElement>(INPUT);
    await input.setValue("bj");
    await vi.advanceTimersByTimeAsync(250);
    expect(wrapper.find(LIST).exists()).toBe(true);

    await input.trigger("keydown", { key: "Escape" });
    expect(wrapper.find(LIST).exists()).toBe(false);
    expect(input.element.value).toBe("bj");

    await input.trigger("focus");
    expect(wrapper.find(LIST).exists()).toBe(true);

    await input.trigger("blur");
    expect(wrapper.find(LIST).exists()).toBe(false);
    expect(input.element.value).toBe("bj");

    // the dismissed draft still adds as ordinary free text
    await wrapper.get(ADD).trigger("click");
    expect(wrapper.findAll(EDIT).map((chip) => chip.text())).toEqual(["bj"]);
  });

  it("clears suggestions on round change and lock", async () => {
    const lookup = vi.fn().mockResolvedValue([bjork]);
    const wrapper = mountWithLookup(lookup);
    const input = wrapper.get<HTMLInputElement>(INPUT);
    await input.setValue("bj");
    await vi.advanceTimersByTimeAsync(250);
    expect(wrapper.find(LIST).exists()).toBe(true);

    await wrapper.setProps({ currentRound: { ...round, round_token: "r2" } });
    expect(wrapper.find(LIST).exists()).toBe(false);
    expect(input.element.value).toBe("");

    await input.setValue("bj");
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).toHaveBeenLastCalledWith("r2", "bj", []);

    await wrapper.setProps({
      state: {
        ...state,
        artist_suggestions: true,
        you: {
          ...state.you,
          answer: { artist_entries: [], skipped: true, answered_at: 1 },
        },
      },
    });
    expect(wrapper.find(INPUT).exists()).toBe(false);
    expect(wrapper.find(LIST).exists()).toBe(false);
  });
});
