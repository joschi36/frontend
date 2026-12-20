import type { ArtistSuggestion } from "@/composables/music-quiz/useMusicQuiz";
import {
  artistLookupKey,
  type ArtistLookup,
  type ArtistSuggestionsInput,
  useArtistSuggestions,
} from "@/composables/music-quiz/useArtistSuggestions";
import { mount } from "@vue/test-utils";
import { defineComponent, nextTick, ref, type Ref } from "vue";
import { toast } from "vue-sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The composable reports lookup failures through a localized toast.
vi.mock("@/plugins/i18n", () => ({
  $t: (key: string) => key,
}));

vi.mock("vue-sonner", () => ({
  toast: { error: vi.fn() },
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setInput(
  input: Ref<ArtistSuggestionsInput>,
  patch: Partial<ArtistSuggestionsInput>,
) {
  input.value = { ...input.value, ...patch };
}

function mountSuggestions(
  input: Ref<ArtistSuggestionsInput>,
  lookup?: ArtistLookup,
) {
  let suggestions!: Readonly<Ref<ArtistSuggestion[]>>;
  const Consumer = defineComponent({
    setup() {
      suggestions = useArtistSuggestions(input);
      return () => null;
    },
  });
  // An absent provider means no player: the composable must stay silent.
  const wrapper = mount(
    Consumer,
    lookup
      ? { global: { provide: { [artistLookupKey as symbol]: lookup } } }
      : {},
  );
  return { wrapper, suggestions };
}

const bjork: ArtistSuggestion = { key: "b1", name: "Björk" };

describe("useArtistSuggestions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("sends one debounced request with the trimmed query and entries", async () => {
    const lookup = vi.fn().mockResolvedValue([bjork]);
    const input = ref<ArtistSuggestionsInput>({
      enabled: true,
      token: "r1",
      query: "",
      entries: [],
    });
    const { wrapper, suggestions } = mountSuggestions(input, lookup);
    setInput(input, { query: " bjo ", entries: ["Air"] });
    await vi.advanceTimersByTimeAsync(249);
    expect(lookup).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(lookup).toHaveBeenCalledOnce();
    expect(lookup).toHaveBeenCalledWith("r1", "bjo", ["Air"]);
    expect(suggestions.value).toEqual([bjork]);
    wrapper.unmount();
  });

  it("stays silent when disabled, too short or without a player", async () => {
    const lookup = vi.fn().mockResolvedValue([bjork]);
    const input = ref<ArtistSuggestionsInput>({
      enabled: false,
      token: "r1",
      query: "bj",
      entries: [],
    });
    const { wrapper } = mountSuggestions(input, lookup);
    setInput(input, { enabled: true, query: "b" });
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).not.toHaveBeenCalled();
    setInput(input, { query: "  " });
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).not.toHaveBeenCalled();
    setInput(input, { enabled: false, query: "bj" });
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).not.toHaveBeenCalled();

    const anonymous = mountSuggestions(
      ref<ArtistSuggestionsInput>({
        enabled: true,
        token: "r1",
        query: "bj",
        entries: [],
      }),
    );
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).not.toHaveBeenCalled();
    wrapper.unmount();
    anonymous.wrapper.unmount();
  });

  it("discards stale replies and clears on round or entry changes", async () => {
    const first = deferred<ArtistSuggestion[]>();
    const second = deferred<ArtistSuggestion[]>();
    const lookup = vi.fn((token: string, query: string) =>
      query === "bj" ? first.promise : second.promise,
    );
    const input = ref<ArtistSuggestionsInput>({
      enabled: true,
      token: "r1",
      query: "",
      entries: [],
    });
    const { wrapper, suggestions } = mountSuggestions(input, lookup);
    setInput(input, { query: "bj" });
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).toHaveBeenCalledOnce();

    setInput(input, { query: "bjo" });
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).toHaveBeenCalledTimes(2);

    first.resolve([bjork]);
    await vi.advanceTimersByTimeAsync(0);
    expect(suggestions.value).toEqual([]);

    second.resolve([{ key: "b2", name: "Björk Trio" }]);
    await vi.advanceTimersByTimeAsync(0);
    expect(suggestions.value).toEqual([{ key: "b2", name: "Björk Trio" }]);

    setInput(input, { entries: ["Air"] });
    await nextTick();
    expect(suggestions.value).toEqual([]);
    setInput(input, { query: "air" });
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).toHaveBeenLastCalledWith("r1", "air", ["Air"]);
    setInput(input, { token: "r2" });
    await nextTick();
    expect(suggestions.value).toEqual([]);
    wrapper.unmount();
  });

  it("reports one localized failure per streak and keeps the list empty", async () => {
    const lookup = vi.fn().mockRejectedValue(new Error("offline"));
    const input = ref<ArtistSuggestionsInput>({
      enabled: true,
      token: "r1",
      query: "",
      entries: [],
    });
    const { wrapper, suggestions } = mountSuggestions(input, lookup);
    setInput(input, { query: "bj" });
    await vi.advanceTimersByTimeAsync(250);
    await vi.advanceTimersByTimeAsync(0);
    expect(suggestions.value).toEqual([]);
    expect(toast.error).toHaveBeenCalledOnce();
    expect(toast.error).toHaveBeenCalledWith(
      "providers.music_quiz.artist_suggestions_error",
    );

    setInput(input, { query: "bjo" });
    await vi.advanceTimersByTimeAsync(250);
    expect(toast.error).toHaveBeenCalledOnce();

    lookup.mockResolvedValue([bjork]);
    setInput(input, { query: "bjor" });
    await vi.advanceTimersByTimeAsync(250);
    expect(toast.error).toHaveBeenCalledOnce();
    expect(suggestions.value).toEqual([bjork]);

    lookup.mockRejectedValue(new Error("offline again"));
    setInput(input, { query: "björ" });
    await vi.advanceTimersByTimeAsync(250);
    expect(toast.error).toHaveBeenCalledTimes(2);
    wrapper.unmount();
  });

  it("stops asking and clears when the scope is disposed", async () => {
    const lookup = vi.fn().mockResolvedValue([bjork]);
    const input = ref<ArtistSuggestionsInput>({
      enabled: true,
      token: "r1",
      query: "",
      entries: [],
    });
    const { wrapper, suggestions } = mountSuggestions(input, lookup);
    setInput(input, { query: "bj" });
    await vi.advanceTimersByTimeAsync(250);
    expect(suggestions.value).toEqual([bjork]);
    wrapper.unmount();
    expect(suggestions.value).toEqual([]);
    setInput(input, { query: "bjo" });
    await vi.advanceTimersByTimeAsync(250);
    expect(lookup).toHaveBeenCalledOnce();
  });
});
