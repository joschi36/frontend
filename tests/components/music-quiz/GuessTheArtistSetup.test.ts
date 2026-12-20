import GuessTheArtistSetup from "@/components/music-quiz/game-types/guess-the-artist/GuessTheArtistSetup.vue";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/plugins/i18n", () => ({ $t: (key: string) => key }));

enableAutoUnmount(afterEach);

function mountSetup(includeSimilarMusic = false) {
  return mount(GuessTheArtistSetup, { props: { includeSimilarMusic } });
}

describe("GuessTheArtistSetup", () => {
  it("builds artist-only config", () => {
    const wrapper = mountSetup();
    const uris = ["library://playlist/1"];
    const request = wrapper.vm.buildRequest(uris);

    expect(request.quiz_type).toBe("guess_the_artist");
    expect(request.answer_type).toBe("multi_artist");
    expect(request.config).toEqual({
      round_count: 5,
      answer_duration: 30,
      source_uris: uris,
      include_similar_music: false,
      artist_suggestions: true,
    });
    expect(wrapper.findAll("input")).toHaveLength(2);
    expect(wrapper.findAll('[role="switch"]')).toHaveLength(1);
  });

  it("can disable suggestions and uses the shared similar music setting", async () => {
    const wrapper = mountSetup(true);
    const suggestions = wrapper.get('[role="switch"]');
    expect(suggestions.attributes("aria-checked")).toBe("true");
    await suggestions.trigger("click");
    expect(suggestions.attributes("aria-checked")).toBe("false");
    expect(
      wrapper.vm.buildRequest(["library://artist/1"]).config,
    ).toMatchObject({
      artist_suggestions: false,
      include_similar_music: true,
    });
  });
});
