export const COSMETIC_FILTERS = `
/* High-performance cosmetic ad hiding rules */
.ad-container,
.ad-banner,
.adsbox,
.ad-wrapper,
[id^="div-gpt-ad"],
[class*="ad-slot"],
[class*="AdSlot"],
[id*="google_ads_iframe"],
iframe[name^="google_ads_iframe"],
.pub_300x250,
.pub_728x90,
.mrec,
.leaderboard,
.sponsored-post,
.native-ad {
  display: none !important;
  height: 0 !important;
  width: 0 !important;
  opacity: 0 !important;
  pointer-events: none !important;
  visibility: hidden !important;
  position: absolute !important;
}
`;
