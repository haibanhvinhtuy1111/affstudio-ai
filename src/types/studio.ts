export type StationTab = 'products' | 'studio' | 'batch' | 'channels';

export type TemplateId =
  | 'taphoa-pip'
  | 'split-compare'
  | 'flash-editorial'
  | 'ugc-review'
  | 'hybrid-veo';

export type SubtitleStyleId =
  | 'tiktok-gold'
  | 'editorial-pill'
  | 'glass-clean'
  | 'coral-pop';

export type PipPosition = 'top-left' | 'top-right' | 'bottom-right';
export type RenderMode = 'economy' | 'hybrid-ai';
export type BgMusicId = 'none' | 'upbeat-shop' | 'chill-review' | 'lofi-warm';
export type SceneRole = 'hook' | 'demo' | 'proof' | 'cta';
export type MotionPreset = 'ken-burns-in' | 'ken-burns-out' | 'pan-left' | 'pan-right' | 'static';
export type TransitionPreset = 'fade' | 'slide' | 'zoom' | 'cut';

export interface ProductItem {
  id: string;
  name: string;
  tiktokProductId: string;
  category: string;
  price: number;
  originalPrice: number;
  commissionPct: number;
  imageUrl: string;
  pipImageUrl: string;
  videoUrl?: string;
  refVideoUrl?: string;
  sellingPoints: string[];
  notes?: string;
  createdAt: number;
}

export interface CharacterPreset {
  id: string;
  name: string;
  role: string;
  avatarUrl: string;
  stylePrompt: string;
  isCustom?: boolean;
}

export interface WordTiming {
  word: string;
  startMs: number;
  endMs: number;
}

export interface SceneItem {
  id: string;
  role: SceneRole;
  label: string;
  durationSec: number;
  narration: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  motion: MotionPreset;
  transition: TransitionPreset;
  useVeoAi: boolean;
  veoPrompt?: string;
  pipOverrideUrl?: string;
  badgeText?: string;
}

export interface PipConfig {
  enabled: boolean;
  position: PipPosition;
  scale: number; // 0.24 - 0.42 of canvas width
  label: string;
  mediaUrl: string;
  showFrameGlow: boolean;
}

export interface SubtitleConfig {
  enabled: boolean;
  style: SubtitleStyleId;
  fontSize: number; // 40 - 68 on 1080w
  yPositionPct: number; // 0.62 - 0.80
  maxWordsPerChunk: number;
}

export interface AudioConfig {
  voiceId: 'vi-VN-HoaiMyNeural' | 'vi-VN-NamMinhNeural' | 'browser-vi';
  speechRate: number; // 0.85 - 1.35
  bgMusic: BgMusicId;
  voiceVolume: number; // 0 - 1
  musicVolume: number; // 0 - 1
  autoDucking: boolean;
  customAudioUrl?: string;
  generatedAudioUrl?: string;
  wordTimings?: WordTiming[];
}

export interface StudioProject {
  id: string;
  name: string;
  productId: string;
  characterId: string;
  templateId: TemplateId;
  renderMode: RenderMode;
  aspectRatio: '9:16';
  fps: 30 | 60;
  showPriceCard: boolean;
  showSafeZone: boolean;
  topBannerText: string;
  ctaText: string;
  pip: PipConfig;
  subtitles: SubtitleConfig;
  audio: AudioConfig;
  scenes: SceneItem[];
  caption: string;
  hashtags: string[];
  updatedAt: number;
}

export interface BatchJob {
  id: string;
  productId: string;
  productName: string;
  tiktokProductId: string;
  variantLabel: string;
  templateId: TemplateId;
  renderMode: RenderMode;
  projectSnapshot: StudioProject;
  status: 'queued' | 'rendering' | 'done' | 'error';
  progress: number;
  outputUrl?: string;
  outputExt?: 'mp4' | 'webm';
  outputSizeMb?: number;
  costVnd: number;
  channelId?: string;
  posted?: boolean;
  errorMsg?: string;
  createdAt: number;
}

export interface ChannelItem {
  id: string;
  handle: string;
  name: string;
  niche: string;
  dailyTarget: number;
}

export interface AppSettings {
  geminiApiKey: string;
  geminiModel: string;
  veoModel: string;
  backendUrl: string;
  telegramBotToken: string;
  telegramChatId: string;
  autoNotifyTelegram: boolean;
  defaultVoice: 'vi-VN-HoaiMyNeural' | 'vi-VN-NamMinhNeural' | 'browser-vi';
}

export interface BackendHealth {
  online: boolean;
  ffmpeg: boolean;
  edgeTts: boolean;
  hasServerGeminiKey: boolean;
  version?: string;
}

export interface ScriptVariant {
  id: string;
  angle: string;
  hookLine: string;
  caption: string;
  hashtags: string[];
  scenes: Array<{
    role: SceneRole;
    label: string;
    durationSec: number;
    narration: string;
    badgeText?: string;
    veoPrompt?: string;
  }>;
}
