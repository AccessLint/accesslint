// Selectors for sectioning elements that scope landmarks
export const SECTIONING_SELECTOR =
  'article, aside, main, nav, section, [role="article"], [role="complementary"], [role="main"], [role="navigation"], [role="region"]';

// Landmark selectors
export const MAIN_SELECTOR = 'main, [role="main"]';
export const LANDMARK_SELECTOR = [
  MAIN_SELECTOR,
  'header, [role="banner"]',
  'footer, [role="contentinfo"]',
  'nav, [role="navigation"]',
  'aside, [role="complementary"]',
  "section[aria-label], section[aria-labelledby]",
  '[role="region"][aria-label], [role="region"][aria-labelledby]',
  "form[aria-label], form[aria-labelledby]",
  '[role="form"][aria-label], [role="form"][aria-labelledby]',
  '[role="search"]',
].join(", ");
