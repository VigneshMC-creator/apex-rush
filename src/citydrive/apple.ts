export const libraryUrl = "https://music.apple.com/in/library/songs";
type Track = {
  title: string;
  artist: string;
  state: "playing" | "paused" | "unknown";
  source: "tab" | "game";
};
type MediaItem = {
  title?: string;
  artistName?: string;
  attributes?: { name?: string; artistName?: string };
};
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
  nowPlayingItem?: MediaItem;
};
type Kit = {
  configure(options: object): Promise<unknown>;
  getInstance(): Player;
};
const token = import.meta.env.VITE_APPLE_MUSIC_TOKEN;
export class ApplePlayer {
  private player?: Player;
  private queued = false;
  private busy = false;
  private problem = "";
  private externalTrack?: Track;
  private externalUpdate = 0;

  listenForTab() {
    const receive = ({ source, origin, data }: MessageEvent) => {
      if (
        source !== window ||
        origin !== location.origin ||
        data?.type !== "APEX_COCKPIT_TRACK"
      )
        return;
      const track = data.track;
      this.externalTrack =
        typeof track?.title === "string" &&
        track.title.trim() &&
        typeof track.artist === "string" &&
        (track.state === "playing" ||
          track.state === "paused" ||
          track.state === "unknown")
          ? {
              title: track.title.trim().slice(0, 200),
              artist: track.artist.trim().slice(0, 200),
              state: track.state,
              source: "tab",
            }
          : undefined;
      this.externalUpdate = performance.now();
    };
    window.addEventListener("message", receive);
    return () => window.removeEventListener("message", receive);
  }

  get tabTrack() {
    return performance.now() - this.externalUpdate < 8000
      ? this.externalTrack
      : undefined;
  }

  get track(): Track | undefined {
    const item = this.player?.nowPlayingItem;
    const title = item?.title || item?.attributes?.name;
    const inGame: Track | undefined = title
      ? {
          title,
          artist: item?.artistName || item?.attributes?.artistName || "",
          state: this.playing ? "playing" : "paused",
          source: "game",
        }
      : undefined;
    return this.playing ? (inGame ?? this.tabTrack) : (this.tabTrack ?? inGame);
  }

  get showingTab() {
    return this.track?.source === "tab";
  }

  get configured() {
    return !!token;
  }
  get title() {
    return this.track?.title || this.problem || "Your songs";
  }
  get subtitle() {
    const track = this.track;
    if (!track)
      return this.configured
        ? "Apple Music library"
        : "Get the tab companion in Settings";
    return [
      track.artist,
      track.state === "playing"
        ? "Playing"
        : track.state === "paused"
          ? "Paused"
          : "",
    ]
      .filter(Boolean)
      .join(" · ");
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
            function cleanup() {
              clearTimeout(timer);
              document.removeEventListener("musickitloaded", onReady);
            }
            function onReady() {
              if (!sdk()) return;
              cleanup();
              resolve();
            }
            const timer = setTimeout(() => {
              cleanup();
              tag.remove();
              reject(new Error("SDK timeout"));
            }, 15000);
            document.addEventListener("musickitloaded", onReady);
            tag.src = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
            tag.onload = onReady;
            tag.onerror = () => {
              cleanup();
              tag.remove();
              reject(new Error("SDK unavailable"));
            };
            document.head.append(tag);
          });
        const kit = sdk()!;
        await kit.configure({
          developerToken: token,
          app: { name: "APEX RUSH", build: "11" },
        });
        this.player = kit.getInstance();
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
