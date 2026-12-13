export const libraryUrl = "https://music.apple.com/in/library/songs";
type Player = {
  authorize(): Promise<string>;
  api: {
    music(
      path: string,
      options: Record<string, unknown>,
    ): Promise<{
      data: {
        data: { attributes?: { playParams?: { catalogId?: string } } }[];
      };
    }>;
  };
  setQueue(queue: { songs: string[] }): Promise<void>;
  play(): Promise<void>;
  pause(): void;
  skipToNextItem(): Promise<void>;
  skipToPreviousItem(): Promise<void>;
  isPlaying: boolean;
  nowPlayingItem?: { title?: string; artistName?: string };
};
type Kit = { configure(options: object): Promise<Player> };
const token = import.meta.env.VITE_APPLE_MUSIC_TOKEN;
export class ApplePlayer {
  private player?: Player;
  private queued = false;
  private busy = false;
  private problem = "";
  get configured() {
    return !!token;
  }
  get title() {
    return (
      this.problem || this.player?.nowPlayingItem?.title || "Library • Songs"
    );
  }
  get subtitle() {
    return this.player?.nowPlayingItem?.artistName || "";
  }
  get label() {
    if (this.busy) return "Loading…";
    if (!token) return "Open Songs ↗";
    if (!this.player) return "Connect";
    if (!this.queued) return "Sign in";
    return this.player.isPlaying ? "Pause" : "Play";
  }
  get playing() {
    return !!this.player?.isPlaying;
  }
  pause() {
    if (this.playing) this.player?.pause();
  }
  openLibrary() {
    window.open(libraryUrl, "_blank", "noopener,noreferrer");
  }
  async action(
    command: "previous" | "next" | "toggle",
    local: HTMLAudioElement | null,
  ) {
    if (this.busy) return;
    if (!token) {
      this.openLibrary();
      return;
    }
    this.problem = "";
    this.busy = true;
    try {
      if (!this.player) {
        const sdk = () => (window as Window & { MusicKit?: Kit }).MusicKit;
        if (!sdk())
          await new Promise<void>((resolve, reject) => {
            const tag = document.createElement("script");
            const timer = setTimeout(() => {
              tag.remove();
              reject(new Error("SDK timeout"));
            }, 15000);
            tag.src = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
            tag.onload = () => {
              clearTimeout(timer);
              resolve();
            };
            tag.onerror = () => {
              clearTimeout(timer);
              tag.remove();
              reject(new Error("SDK unavailable"));
            };
            document.head.append(tag);
          });
        this.player = await sdk()!.configure({
          developerToken: token,
          app: { name: "APEX RUSH", build: "11" },
        });
        return; // Keep authorize() inside the next user gesture for popup blockers.
      }
      const player = this.player;
      if (!this.queued) {
        await player.authorize();
        const response = await player.api.music("/v1/me/library/songs", {
          limit: 25,
        });
        const songs = response.data.data.flatMap((item) =>
          item.attributes?.playParams?.catalogId
            ? [item.attributes.playParams.catalogId]
            : [],
        );
        if (!songs.length) {
          this.problem = "No catalog matches";
          return;
        }
        await player.setQueue({ songs });
        this.queued = true;
      }
      local?.pause();
      if (command === "next") await player.skipToNextItem();
      else if (command === "previous") await player.skipToPreviousItem();
      else if (player.isPlaying) player.pause();
      else await player.play();
    } catch {
      this.problem = "Unavailable • Try again";
    } finally {
      this.busy = false;
    }
  }
}
