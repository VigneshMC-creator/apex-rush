window.addEventListener("message", ({ source, origin, data }) => {
  if (
    source !== window ||
    origin !== location.origin ||
    data?.type !== "APEX_APPLE_MEDIA"
  )
    return;
  void chrome.runtime
    .sendMessage({ type: "apple-track", track: data.track })
    .catch(() => {});
});
