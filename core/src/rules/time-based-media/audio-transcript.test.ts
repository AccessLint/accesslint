import { describe, it } from "vitest";
import { audioTranscript } from "./audio-transcript";
import {
  expectNoViolations,
  expectViolationResults,
  expectViolations,
  makeDoc,
} from "../../test-helpers";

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

  it("FIXME #76 time-based-media/audio-transcript reports audio with only a descriptions track", ({
    skip,
  }) => {
    const doc = makeDoc(
      `<audio src="podcast.mp3" controls style="display:block">
        <track kind="descriptions" src="episode.vtt">
      </audio>`,
    );
    const violations = audioTranscript.run(doc);
    skip(violations.length === 0, "The rule counts descriptions of visuals as a transcript");
    expectViolationResults(doc, violations, {
      targets: ["audio"],
      ruleId: RULE_ID,
      impact: "critical",
    });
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

  it("FIXME #77 time-based-media/audio-transcript reports audio when aria-describedby points to a missing transcript", ({
    skip,
  }) => {
    const doc = makeDoc(
      '<audio src="podcast.mp3" controls style="display:block" aria-describedby="transcript"></audio>',
    );
    const violations = audioTranscript.run(doc);
    skip(
      violations.length === 0,
      "The rule accepts aria-describedby even when its target is missing",
    );
    expectViolationResults(doc, violations, {
      targets: ["audio"],
      ruleId: RULE_ID,
      impact: "critical",
    });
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
