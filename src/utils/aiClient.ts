import type {
  AppSettings,
  BackendHealth,
  ProductItem,
  ScriptVariant,
  WordTiming,
} from '../types/studio';
import { buildLocalScriptVariants, formatVnd } from '../data/presets';

export function resolveBackendBase(settings: AppSettings): string {
  const custom = settings.backendUrl.trim().replace(/\/+$/, '');
  if (custom) return custom;
  // When served by our own Node/Express server, same-origin /api works automatically
  return '';
}

export async function checkBackendHealth(settings: AppSettings): Promise<BackendHealth> {
  const base = resolveBackendBase(settings);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3200);
    const res = await fetch(`${base}/api/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('Backend offline');
    const data = await res.json();
    return {
      online: true,
      ffmpeg: Boolean(data.ffmpeg),
      edgeTts: Boolean(data.edgeTts),
      hasServerGeminiKey: Boolean(data.hasServerGeminiKey),
      version: data.version,
    };
  } catch {
    return {
      online: false,
      ffmpeg: false,
      edgeTts: false,
      hasServerGeminiKey: false,
    };
  }
}

/**
 * Generates 3 tailored Vietnamese affiliate script variants using Gemini 2.5 Flash
 * (free tier Google AI Studio key, zero credit card required) or falls back cleanly
 * to the local conversion formula engine.
 */
export async function generateScriptVariantsWithAI(
  product: ProductItem,
  settings: AppSettings,
  refStyleNotes?: string
): Promise<{ variants: ScriptVariant[]; source: 'gemini' | 'local'; note?: string }> {
  const prompt = `Bạn là chuyên gia viết kịch bản video ngắn TikTok Shop Affiliate tại Việt Nam (tỷ lệ chốt đơn cao, tự nhiên như người thật nói chuyện, tuyệt đối không sáo rỗng).
Thông tin sản phẩm:
- Tên sản phẩm: ${product.name}
- Ngành hàng: ${product.category}
- Giá bán ưu đãi: ${formatVnd(product.price)} (giá gốc ${formatVnd(product.originalPrice)})
- Hoa hồng affiliate: ${product.commissionPct}%
- Điểm bán hàng chính: ${product.sellingPoints.join(' | ')}
${product.refVideoUrl ? `- Link video tham khảo phong cách: ${product.refVideoUrl}` : ''}
${refStyleNotes ? `- Yêu cầu phong cách thêm: ${refStyleNotes}` : ''}

Hãy trả về ĐÚNG JSON hợp lệ (không markdown, không giải thích ngoài JSON) theo mảng gồm 3 biến thể kịch bản khác nhau (1: Kiểu Tạp Hóa/Gần gũi, 2: Đánh trúng nỗi đau, 3: Săn Deal 15 giây):
[
  {
    "id": "v1",
    "angle": "Tên góc tiếp cận ngắn",
    "hookLine": "Câu hook 3s đầu",
    "caption": "Caption đăng TikTok tự nhiên có CTA giỏ hàng góc trái",
    "hashtags": ["#tag1", "#tag2", "#tag3", "#tag4"],
    "scenes": [
      {
        "role": "hook",
        "label": "Cảnh 1 · Hook 3s đầu",
        "durationSec": 4,
        "narration": "Lời thoại tiếng Việt tự nhiên khoảng 12-20 từ",
        "badgeText": "NHÃN NGẮN 2-4 TỪ",
        "veoPrompt": "English visual prompt for 9:16 vertical short UGC clip of Vietnamese creator"
      },
      { "role": "demo", "label": "Cảnh 2 · Demo thực tế", "durationSec": 5, "narration": "...", "badgeText": "..." },
      { "role": "proof", "label": "Cảnh 3 · Chứng minh", "durationSec": 4.5, "narration": "...", "badgeText": "..." },
      { "role": "cta", "label": "Cảnh 4 · Chốt đơn CTA", "durationSec": 4, "narration": "...", "badgeText": "..." }
    ]
  }
]`;

  // 1) Direct Gemini API via user's free Google AI Studio key
  if (settings.geminiApiKey.trim()) {
    try {
      const model = settings.geminiModel || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(settings.geminiApiKey.trim())}`;

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.85,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (!res.ok) {
        const errBody = await res.text();
        throw new Error(`Gemini HTTP ${res.status}: ${errBody.slice(0, 140)}`);
      }
      const data = await res.json();
      const rawText: string =
        data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned) as ScriptVariant[];
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].scenes?.length) {
        return { variants: parsed, source: 'gemini' };
      }
    } catch (err) {
      return {
        variants: buildLocalScriptVariants(product),
        source: 'local',
        note: `Không gọi được Gemini (${err instanceof Error ? err.message : 'lỗi mạng'}), đã dùng bộ công thức bán hàng nội bộ.`,
      };
    }
  }

  // 2) Try backend proxy if server has GEMINI_API_KEY configured
  const base = resolveBackendBase(settings);
  try {
    const res = await fetch(`${base}/api/ai/script`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.variants) && data.variants.length > 0) {
        return { variants: data.variants, source: 'gemini' };
      }
    }
  } catch {
    // Fallback below
  }

  return {
    variants: buildLocalScriptVariants(product),
    source: 'local',
    note: 'Đang dùng Bộ Công Thức Chốt Đơn nội bộ (0đ). Thêm Gemini API Key miễn phí ở Trạm 4 để mở khóa AI phân tích sâu hơn.',
  };
}

/**
 * Generates natural Vietnamese neural voiceover (Edge-TTS via backend)
 * returning a playable audio URL + exact word timings for TikTok karaoke captions.
 */
export async function synthesizeVietnameseVoice(
  text: string,
  voiceId: 'vi-VN-HoaiMyNeural' | 'vi-VN-NamMinhNeural' | 'browser-vi',
  speechRate: number,
  settings: AppSettings
): Promise<{
  audioUrl?: string;
  wordTimings?: WordTiming[];
  durationSec?: number;
  engine: 'edge-tts' | 'browser-fallback';
  note?: string;
}> {
  const base = resolveBackendBase(settings);
  if (voiceId !== 'browser-vi') {
    try {
      const res = await fetch(`${base}/api/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice: voiceId, rate: speechRate }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.audioBase64) {
          const byteChars = atob(data.audioBase64);
          const bytes = new Uint8Array(byteChars.length);
          for (let i = 0; i < byteChars.length; i++) bytes[i] = byteChars.charCodeAt(i);
          const blob = new Blob([bytes], { type: 'audio/mpeg' });
          const audioUrl = URL.createObjectURL(blob);
          return {
            audioUrl,
            wordTimings: data.wordTimings,
            durationSec: data.durationSec,
            engine: 'edge-tts',
          };
        }
      }
    } catch {
      // Fall through cleanly to browser fallback
    }
  }

  return {
    engine: 'browser-fallback',
    note: 'Chưa kết nối Backend Edge-TTS — Studio đang dùng chế độ đọc trình duyệt & tự động đồng bộ phụ đề theo nhịp nói (0đ).',
  };
}

/**
 * Optional Google Veo video generation for Hybrid AI Hook scene
 * (runs only when user explicitly clicks "Tạo cảnh Veo AI" and provides key).
 */
export async function generateVeoHookClip(
  prompt: string,
  settings: AppSettings
): Promise<{ videoUrl?: string; error?: string }> {
  const apiKey = settings.geminiApiKey.trim();
  const model = settings.veoModel || 'veo-3.0-fast-generate-001';

  if (!apiKey) {
    // Try server proxy if available
    const base = resolveBackendBase(settings);
    try {
      const res = await fetch(`${base}/api/ai/veo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, model }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.videoUrl) return { videoUrl: data.videoUrl };
      }
    } catch {
      // Fall through
    }
    return {
      error:
        'Chế độ tạo clip Veo AI cần Gemini/Veo API Key (Trạm 4 → Cài đặt). Bạn vẫn có thể dựng và xuất video 9:16 mượt miễn phí 0đ bằng Chế độ Lai Template ngay bây giờ!',
    };
  }

  try {
    const startRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:predictLongRunning?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { aspectRatio: '9:16', durationSeconds: 5 },
        }),
      }
    );

    if (!startRes.ok) {
      const txt = await startRes.text();
      return {
        error: `Veo API trả về ${startRes.status}. Lưu ý Veo yêu cầu API key đã mở quyền tạo video (${txt.slice(0, 120)}).`,
      };
    }

    const op = await startRes.json();
    const opName = op.name;
    if (!opName) return { error: 'Không nhận được mã tác vụ từ Veo API.' };

    // Poll up to ~90s
    for (let i = 0; i < 18; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      const pollRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/${opName}?key=${encodeURIComponent(apiKey)}`
      );
      if (!pollRes.ok) continue;
      const pollData = await pollRes.json();
      if (pollData.done) {
        const uri =
          pollData?.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
        if (uri) {
          const dlRes = await fetch(`${uri}&key=${encodeURIComponent(apiKey)}`);
          const blob = await dlRes.blob();
          return { videoUrl: URL.createObjectURL(blob) };
        }
        return { error: pollData?.error?.message || 'Veo hoàn tất nhưng không trả về video.' };
      }
    }
    return { error: 'Veo xử lý lâu hơn 90s — vui lòng thử lại sau.' };
  } catch (err) {
    return {
      error: `Lỗi gọi Veo API: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export async function sendTelegramProgress(
  settings: AppSettings,
  message: string
): Promise<boolean> {
  if (!settings.telegramBotToken.trim() || !settings.telegramChatId.trim()) return false;
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${encodeURIComponent(
        settings.telegramBotToken.trim()
      )}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: settings.telegramChatId.trim(),
          text: message,
          parse_mode: 'HTML',
        }),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}
