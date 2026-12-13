(() => {
  function sample() {
    const session = navigator.mediaSession;
    const metadata = session?.metadata;
    const media = [...document.querySelectorAll("audio, video")];
    const playing =
      session?.playbackState === "playing" ||
      media.some((element) => !element.paused && !element.ended);
    const state = playing
      ? "playing"
      : session?.playbackState === "paused" ||
          media.some((element) => element.currentTime > 0)
        ? "paused"
        : "unknown";
    window.postMessage(
      {
        type: "APEX_APPLE_MEDIA",
        track: metadata?.title
          ? { title: metadata.title, artist: metadata.artist, state }
          : null,
      },
      location.origin,
    );
  }

  setInterval(sample, 2000);
  document.addEventListener("visibilitychange", sample);
  document.addEventListener("playing", sample, true);
  document.addEventListener("pause", sample, true);
  sample();
})();
