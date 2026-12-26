import { describe, it } from "vitest";
import { audioTranscript } from "./audio-transcript";
import { expectNoViolations, expectViolations } from "../../test-helpers";

const RULE_ID = "time-based-media/audio-transcript";

describe(RULE_ID, () => {
  it("reports visible audio without a text alternative", () => {
    // DOM-only runtimes don't apply UA stylesheet for audio, so explicit display is needed
    expectViolations(
      audioTranscript,
      '<audio src="podcast.mp3" controls style="display:block"></audio>',
      { targets: ["audio"], ruleId: RULE_ID, impact: "critical" },
    );
  });

  it("accepts audio with a captions track", () => {
    expectNoViolations(
      audioTranscript,
      `<audio src="podcast.mp3" controls style="display:block">
        <track kind="captions" src="episode.vtt">
      </audio>`,
    );
  });

  it("reports audio with only a descriptions track", () => {
    expectViolations(
      audioTranscript,
      `<audio src="podcast.mp3" controls style="display:block">
        <track kind="descriptions" src="episode.vtt">
      </audio>`,
      { targets: ["audio"], ruleId: RULE_ID, impact: "critical" },
    );
  });

  it("accepts audio with a descriptions track and a linked transcript", () => {
    expectNoViolations(
      audioTranscript,
      `<audio src="podcast.mp3" controls style="display:block">
        <track kind="descriptions" src="episode.vtt">
      </audio>
      <a href="#transcript">Read transcript</a>
      <p id="transcript">Host: Welcome to the show.</p>`,
    );
  });

  it("accepts audio when aria-describedby points to a transcript", () => {
    expectNoViolations(
      audioTranscript,
      `<audio src="podcast.mp3" controls style="display:block" aria-describedby="transcript"></audio>
      <p id="transcript">Host: Welcome to the show.</p>`,
    );
  });

  it("reports audio when aria-describedby points to a missing transcript", () => {
    expectViolations(
      audioTranscript,
      '<audio src="podcast.mp3" controls style="display:block" aria-describedby="transcript"></audio>',
      { targets: ["audio"], ruleId: RULE_ID, impact: "critical" },
    );
  });

  it("reports audio when the referenced transcript is empty", () => {
    expectViolations(
      audioTranscript,
      `<audio src="podcast.mp3" controls style="display:block" aria-describedby="transcript"></audio>
      <p id="transcript"> </p>`,
      { targets: ["audio"] },
    );
  });

  it("accepts a transcript when only the second description reference resolves", () => {
    expectNoViolations(
      audioTranscript,
      `<audio src="podcast.mp3" controls style="display:block" aria-describedby="missing transcript"></audio>
      <p id="transcript">Host: Welcome to the show.</p>`,
    );
  });

  it("accepts audio with a nearby transcript link", () => {
    expectNoViolations(
      audioTranscript,
      `<audio src="podcast.mp3" controls style="display:block"></audio>
      <a href="/transcript">View transcript</a>`,
    );
  });

  it("ignores audio hidden with aria-hidden", () => {
    expectNoViolations(
      audioTranscript,
      '<audio src="podcast.mp3" controls style="display:block" aria-hidden="true"></audio>',
    );
  });

  it("ignores audio hidden by CSS visibility", () => {
    expectNoViolations(
      audioTranscript,
      '<audio src="podcast.mp3" controls style="display:block; visibility:hidden"></audio>',
    );
  });
});
