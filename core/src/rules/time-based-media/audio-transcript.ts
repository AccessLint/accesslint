import { defineElementRule } from "../define-rule";
import { isComputedHidden } from "../utils/aria";

export const audioTranscript = defineElementRule({
  id: "time-based-media/audio-transcript",
  actRuleIds: ["e7aa44"],
  wcag: ["1.2.1"],
  level: "A",
  fixability: "contextual",
  browserHint:
    "Inspect the page around the audio element for existing transcript links or associated text content.",
  description: "Audio elements should have a text alternative or transcript.",
  guidance:
    "Audio-only content like podcasts or recordings needs a text alternative for deaf users. Provide a transcript either on the same page or linked nearby. The transcript should include all spoken content and descriptions of relevant sounds.",
  selector: "audio",
  check(audio, doc) {
    if (isComputedHidden(audio)) return;

    // Check for track element with captions or descriptions
    const track = audio.querySelector('track[kind="captions"]');
    if (track) return;

    // Check for aria-describedby pointing to transcript
    const descriptions = audio.getAttribute("aria-describedby")?.trim().split(/\s+/);
    if (descriptions?.some((id) => doc.getElementById(id)?.textContent?.trim())) return;

    // Check for nearby transcript link or content
    const transcriptLink = audio.parentElement?.querySelector(
      'a[href*="transcript"], a[href*="text"]',
    );
    if (transcriptLink) return;

    return {
      impact: "critical",
      message:
        "Audio element has no transcript or text alternative. Add a transcript or track element.",
    };
  },
});
