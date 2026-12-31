import React from "react";
/** Lightweight, self-hosted product reel. Muted inline autoplay supports
 * mobile playback while native controls let visitors pause or enable sound. */
export default function EdamameVideo() {
  return (
    <figure className="edamame-video">
      <video
        controls
        autoPlay
        muted
        loop
        playsInline
        preload="metadata"
        poster="/product-videos/edamame-reel-poster.webp"
        width={360}
        height={640}
        aria-label="The Crunch Era Classic Salt roasted edamame beans promotional video"
      >
        <source src="/product-videos/edamame-reel.mp4" type="video/mp4" />
        <a href="/product-videos/edamame-reel.mp4">Watch the edamame video</a>
      </video>
    </figure>
  );
}
