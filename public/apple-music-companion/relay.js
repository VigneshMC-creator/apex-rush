const sources = new Map();
const expiresAfterMs = 90_000;

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!sender.url || sender.frameId !== 0) return;
  const url = new URL(sender.url);
  if (
    message.type === "apple-track" &&
    url.origin === "https://music.apple.com"
  ) {
    const tabId = sender.tab?.id;
    if (tabId === undefined) return;
    const track = message.track;
    if (typeof track?.title !== "string" || !track.title.trim()) {
      sources.delete(tabId);
      return;
    }
    const title = track.title.trim().slice(0, 200);
    const artist =
      typeof track.artist === "string" ? track.artist.trim().slice(0, 200) : "";
    const state = ["playing", "paused"].includes(track.state)
      ? track.state
      : sender.tab.audible
        ? "playing"
        : "unknown";
    const previous = sources.get(tabId);
    const updated = Date.now();
    const changed =
      !previous ||
      previous.title !== title ||
      previous.artist !== artist ||
      previous.state !== state;
    sources.set(tabId, {
      title,
      artist,
      state,
      updated,
      changed: changed ? updated : previous.changed,
    });
  }

  if (
    message.type === "cockpit-track" &&
    url.origin === "https://vigneshmc-creator.github.io" &&
    url.pathname.startsWith("/apex-rush/")
  ) {
    for (const [tabId, track] of sources)
      if (Date.now() - track.updated > expiresAfterMs) sources.delete(tabId);

    const [track] = [...sources.values()].sort(
      (a, b) =>
        Number(b.state === "playing") - Number(a.state === "playing") ||
        b.changed - a.changed,
    );
    reply(
      track
        ? { title: track.title, artist: track.artist, state: track.state }
        : null,
    );
  }
});

chrome.tabs.onRemoved.addListener((tabId) => sources.delete(tabId));
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.url && !change.url.startsWith("https://music.apple.com/"))
    sources.delete(tabId);
});
