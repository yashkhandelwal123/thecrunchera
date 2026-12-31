import React from "react";
/** Lightweight, self-hosted approved product reel. Nothing plays or downloads
 * automatically on mobile; visitors choose to start the 15-second clip. */
export default function EdamameVideo() {
  return (
    <figure className="edamame-video">
      <video
        controls
        playsInline
        preload="none"
        poster="/product-videos/edamame-reel-poster.webp"
        width={360}
        height={640}
        aria-label="The Crunch Era Classic Salt roasted edamame beans promotional video"
      >
        <source src="/product-videos/edamame-reel.mp4" type="video/mp4" />
        <a href="/product-videos/edamame-reel.mp4">Watch the edamame video</a>
      </video>
      <figcaption>15-second product video · AI-generated promotional content</figcaption>
    </figure>
  );
}
