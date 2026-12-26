import { defineElementRule } from "../define-rule";
import { isComputedHidden } from "../utils/aria";

export const videoCaptions = defineElementRule({
  id: "time-based-media/video-captions",
  actRuleIds: ["eac66b"],
  wcag: ["1.2.2"],
  level: "A",
  fixability: "contextual",
  browserHint:
    "Screenshot the video element to see its poster or content for context when writing captions.",
  description:
    "Video elements must have captions via <track kind='captions'> or <track kind='subtitles'>.",
  guidance:
    "Captions provide text alternatives for audio content in videos, benefiting deaf users and those who cannot hear audio. Add a <track> element with kind='captions' pointing to a WebVTT caption file. Captions should include both dialogue and important sound effects.",
  selector: "video",
  check(video) {
    if (isComputedHidden(video)) return;

    // Skip muted or autoplay videos — typically decorative/background with no audio to caption
    if (video.hasAttribute("muted")) return;
    if (video.hasAttribute("autoplay")) return;

    // Accept either captions or subtitles tracks
    const track = video.querySelector('track[kind="captions"], track[kind="subtitles"]');
    if (track) return;

    return {
      impact: "critical",
      message: "Video element has no captions track.",
    };
  },
});
