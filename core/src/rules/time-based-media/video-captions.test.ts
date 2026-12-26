import { describe, it } from "vitest";
import { videoCaptions } from "./video-captions";
import { expectNoViolations, expectViolations } from "../../test-helpers";

const RULE_ID = "time-based-media/video-captions";

describe(RULE_ID, () => {
  it("reports a video without a text track", () => {
    expectViolations(videoCaptions, '<video src="movie.mp4"></video>', {
      targets: ["video"],
      ruleId: RULE_ID,
      impact: "critical",
    });
  });

  it("accepts a video with a captions track", () => {
    expectNoViolations(
      videoCaptions,
      `<video src="movie.mp4">
        <track kind="captions" src="movie.vtt" srclang="en">
      </video>`,
    );
  });

  it("treats a subtitles track as a caption signal without checking its cues", () => {
    // Subtitles are accepted as a valid caption alternative
    expectNoViolations(
      videoCaptions,
      `<video src="movie.mp4">
        <track kind="subtitles" src="movie.vtt" srclang="en">
      </video>`,
    );
  });

  it("reports a video with only a descriptions track", () => {
    expectViolations(
      videoCaptions,
      `<video src="movie.mp4">
        <track kind="descriptions" src="movie.vtt" srclang="en">
      </video>`,
      { targets: ["video"], impact: "critical" },
    );
  });

  it("exempts muted video without checking for an audio track", () => {
    expectNoViolations(videoCaptions, '<video src="movie.mp4" muted></video>');
  });

  it("exempts autoplay video even when it is not muted", () => {
    expectNoViolations(videoCaptions, '<video src="movie.mp4" autoplay></video>');
  });

  it("ignores a video hidden with aria-hidden", () => {
    expectNoViolations(videoCaptions, '<video src="movie.mp4" aria-hidden="true"></video>');
  });

  it("ignores a video hidden by CSS visibility", () => {
    expectNoViolations(videoCaptions, '<video src="movie.mp4" style="visibility:hidden"></video>');
  });
});
