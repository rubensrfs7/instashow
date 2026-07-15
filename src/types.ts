export interface InstagramMedia {
  id: string;
  media_url: string;
  media_type: "IMAGE" | "VIDEO" | "CAROUSEL_ALBUM";
  timestamp: string;
  username?: string;
  source?: "feed" | "mention" | "story";
}

export interface AppSettings {
  interval: number; // in seconds
  theme: "dark" | "light";
  username: string;
  backgroundImageUrl?: string;
  customLogoUrl?: string;
  syncInterval?: number; // in minutes
}
