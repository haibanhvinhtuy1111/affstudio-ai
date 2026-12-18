import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const app = express();
const PORT = Number(process.env.PORT) || 8787;

app.use(cors());
app.use(express.json({ limit: '20mb' }));

const upload = multer({
  dest: path.join(os.tmpdir(), 'affstudio-uploads'),
  limits: { fileSize: 120 * 1024 * 1024 },
});

let hasFfmpeg = false;
async function probeFfmpeg() {
  try {
    await execFileAsync('ffmpeg', ['-version']);
    hasFfmpeg = true;
  } catch {
    hasFfmpeg = false;
  }
}

// In-memory queue for iOS Shortcut intake items (auto-polled by Trạm 1)
const shortcutIntakeQueue = [];

app.get('/api/health', (_req, res) => {
  res.json({
    online: true,
    ffmpeg: hasFfmpeg,
    edgeTts: true,
    hasServerGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    version: '1.0.0',
  });
});

/**
 * Free Neural Vietnamese TTS powered by Microsoft Edge TTS
 * Voices: vi-VN-HoaiMyNeural (Female), vi-VN-NamMinhNeural (Male)
 */
app.post('/api/tts', async (req, res) => {
  const { text, voice = 'vi-VN-HoaiMyNeural', rate = 1.05 } = req.body || {};
  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Thiếu nội dung text cần đọc' });
  }

  const allowedVoices = new Set(['vi-VN-HoaiMyNeural', 'vi-VN-NamMinhNeural']);
  const safeVoice = allowedVoices.has(voice) ? voice : 'vi-VN-HoaiMyNeural';
  const clampedRate = Math.max(0.7, Math.min(1.5, Number(rate) || 1.05));
  const ratePct = Math.round((clampedRate - 1) * 100);
  const rateStr = `${ratePct >= 0 ? '+' : ''}${ratePct}%`;

  const tts = new MsEdgeTTS({ connectionTimeoutMs: 12000, synthesisTimeoutMs: 30000 });
  try {
    await tts.setMetadata(safeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, {
      wordBoundaryEnabled: true,
    });

    const { audioStream, metadataStream } = tts.toStream(text.trim(), { rate: rateStr });

    const audioChunks = [];
    const wordTimings = [];

    const audioPromise = new Promise((resolve, reject) => {
      audioStream.on('data', (chunk) => audioChunks.push(chunk));
      audioStream.on('end', resolve);
      audioStream.on('error', reject);
    });

    const metaPromise = metadataStream
      ? new Promise((resolve) => {
          metadataStream.on('data', (raw) => {
            try {
              const parsed = JSON.parse(raw.toString('utf8'));
              const list = parsed?.Metadata || [];
              for (const item of list) {
                if (item.Type === 'WordBoundary' && item.Data?.text?.Text) {
                  const startMs = Math.round((item.Data.Offset || 0) / 10000);
                  const durMs = Math.round((item.Data.Duration || 0) / 10000);
                  wordTimings.push({
                    word: item.Data.text.Text,
                    startMs,
                    endMs: startMs + durMs,
                  });
                }
              }
            } catch {
              // ignore non-json metadata fragments
            }
          });
          metadataStream.on('end', resolve);
          metadataStream.on('error', resolve);
        })
      : Promise.resolve();

    await Promise.all([audioPromise, metaPromise]);
    const audioBuf = Buffer.concat(audioChunks);
    const durationSec =
      wordTimings.length > 0
        ? wordTimings[wordTimings.length - 1].endMs / 1000
        : Math.max(2, audioBuf.length / 12000);

    res.json({
      audioBase64: audioBuf.toString('base64'),
      mimeType: 'audio/mpeg',
      wordTimings,
      durationSec,
    });
  } catch (err) {
    res.status(502).json({
      error: `Không tạo được giọng đọc Edge-TTS: ${err instanceof Error ? err.message : String(err)}`,
    });
  } finally {
    try {
      tts.close();
    } catch {
      // ignore
    }
  }
});

/**
 * FFmpeg MP4 H.264/AAC transcoder for 100% TikTok / iPhone / CapCut compatibility
 */
app.post('/api/transcode-mp4', upload.single('video'), async (req, res) => {
  if (!hasFfmpeg) {
    return res.status(503).json({ error: 'FFmpeg chưa được cài đặt trên server.' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Thiếu file video đầu vào.' });
  }

  const inputPath = req.file.path;
  const outputPath = `${inputPath}-tiktok.mp4`;

  try {
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      inputPath,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '22',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      outputPath,
    ]);

    const mp4Buf = await fs.readFile(outputPath);
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', 'attachment; filename="affstudio-tiktok.mp4"');
    res.send(mp4Buf);
  } catch (err) {
    res.status(500).json({
      error: `Lỗi FFmpeg transcode: ${err instanceof Error ? err.message : String(err)}`,
    });
  } finally {
    fs.unlink(inputPath).catch(() => undefined);
    fs.unlink(outputPath).catch(() => undefined);
  }
});

/**
 * Optional Gemini Script Proxy (when server has GEMINI_API_KEY env var)
 */
app.post('/api/ai/script', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(400).json({ error: 'Server chưa cấu hình GEMINI_API_KEY' });
  }
  const { prompt, model = 'gemini-2.5-flash' } = req.body || {};
  if (!prompt) return res.status(400).json({ error: 'Thiếu prompt' });

  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.85, responseMimeType: 'application/json' },
        }),
      }
    );
    if (!resp.ok) {
      return res.status(resp.status).json({ error: await resp.text() });
    }
    const data = await resp.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const variants = JSON.parse(cleaned);
    res.json({ variants });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

/**
 * iOS Shortcut Product Intake Webhook (mirrors mobile Share -> Save Product flow)
 */
app.post('/api/intake/shortcut', (req, res) => {
  const body = req.body || {};
  const item = {
    id: `sp-ios-${Date.now()}`,
    name: String(body.name || 'Sản phẩm TikTok Shop mới').slice(0, 140),
    tiktokProductId: String(body.tiktokProductId || body.productId || Date.now()),
    category: String(body.category || 'TikTok Shop'),
    price: Number(body.price) || 49000,
    originalPrice: Number(body.originalPrice) || (Number(body.price) || 49000) * 1.5,
    commissionPct: Number(body.commissionPct) || 18,
    refVideoUrl: body.refVideoUrl ? String(body.refVideoUrl) : undefined,
    sellingPoints: Array.isArray(body.sellingPoints) ? body.sellingPoints : [],
    createdAt: Date.now(),
  };
  shortcutIntakeQueue.unshift(item);
  if (shortcutIntakeQueue.length > 50) shortcutIntakeQueue.length = 50;
  res.json({ ok: true, saved: item });
});

app.get('/api/intake/queue', (_req, res) => {
  res.json({ items: shortcutIntakeQueue });
});

app.get('/favicon.ico', (_req, res) => {
  res.status(204).end();
});

// Serve built frontend in production (Render / Docker / Local full-stack)
app.use(express.static(distDir, { maxAge: '1d' }));
app.get('/{*splat}', async (_req, res, next) => {
  const indexHtml = path.join(distDir, 'index.html');
  try {
    await fs.access(indexHtml);
    res.sendFile(indexHtml);
  } catch {
    next();
  }
});

probeFfmpeg().then(() => {
  const host = process.env.HOST || '0.0.0.0';
  app.listen(PORT, host, () => {
    console.log(
      `AffStudio AI server running at http://localhost:${PORT} (FFmpeg: ${
        hasFfmpeg ? 'OK' : 'not found'
      }, Edge-TTS: OK)`
    );
  });
});
