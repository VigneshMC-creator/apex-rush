(() => {
  async function update() {
    if (document.hidden) return;
    try {
      const track = await chrome.runtime.sendMessage({ type: "cockpit-track" });
      window.postMessage(
        { type: "APEX_COCKPIT_TRACK", track },
        location.origin,
      );
    } catch {
      // The extension might have been reloaded while the game was open.
    }
  }
  document.addEventListener("visibilitychange", update);
  setInterval(update, 1200);
  void update();
})();
