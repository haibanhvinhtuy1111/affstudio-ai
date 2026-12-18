import type { ProductItem, SceneItem, StudioProject } from '../types/studio';
import { formatVnd } from '../data/presets';
import { renderProceduralBgmBuffer } from '../utils/bgmSynth';

export const LOGICAL_W = 1080;
export const LOGICAL_H = 1920;

export interface LoadedMedia {
  kind: 'image' | 'video';
  el: HTMLImageElement | HTMLVideoElement;
  width: number;
  height: number;
}

export class StudioMediaCache {
  private cache = new Map<string, LoadedMedia>();
  private loading = new Map<string, Promise<LoadedMedia | null>>();

  async preloadUrls(urls: string[]): Promise<void> {
    const unique = Array.from(new Set(urls.filter(Boolean)));
    await Promise.all(unique.map((u) => this.load(u)));
  }

  get(url?: string): LoadedMedia | null {
    if (!url) return null;
    return this.cache.get(url) || null;
  }

  load(url: string): Promise<LoadedMedia | null> {
    if (!url) return Promise.resolve(null);
    const hit = this.cache.get(url);
    if (hit) return Promise.resolve(hit);
    const inflight = this.loading.get(url);
    if (inflight) return inflight;

    const isVideo =
      /\.(mp4|webm|mov)(\?|$)/i.test(url) ||
      url.startsWith('data:video/') ||
      url.includes('#video');

    const isCrossOrigin =
      /^https?:\/\//i.test(url) &&
      typeof window !== 'undefined' &&
      !url.startsWith(window.location.origin);

    const promise = new Promise<LoadedMedia | null>((resolve) => {
      if (isVideo) {
        const video = document.createElement('video');
        if (isCrossOrigin) video.crossOrigin = 'anonymous';
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.onloadeddata = () => {
          const item: LoadedMedia = {
            kind: 'video',
            el: video,
            width: video.videoWidth || 1080,
            height: video.videoHeight || 1920,
          };
          this.cache.set(url, item);
          resolve(item);
        };
        video.onerror = () => resolve(null);
        video.src = url;
        video.load();
      } else {
        const img = new Image();
        if (isCrossOrigin) img.crossOrigin = 'anonymous';
        img.onload = () => {
          const item: LoadedMedia = {
            kind: 'image',
            el: img,
            width: img.naturalWidth || 1080,
            height: img.naturalHeight || 1920,
          };
          this.cache.set(url, item);
          resolve(item);
        };
        img.onerror = () => resolve(null);
        img.src = url;
      }
    });

    this.loading.set(url, promise);
    promise.finally(() => this.loading.delete(url));
    return promise;
  }
}

export const sharedMediaCache = new StudioMediaCache();

export function getTotalDuration(project: StudioProject): number {
  return Math.max(1, project.scenes.reduce((sum, s) => sum + Math.max(1, s.durationSec), 0));
}

export function getSceneAtTime(
  project: StudioProject,
  timeSec: number
): {
  scene: SceneItem;
  prevScene: SceneItem | null;
  index: number;
  localTime: number;
  progress: number;
} {
  let acc = 0;
  for (let i = 0; i < project.scenes.length; i++) {
    const sc = project.scenes[i];
    const dur = Math.max(1, sc.durationSec);
    if (timeSec < acc + dur || i === project.scenes.length - 1) {
      const localTime = Math.max(0, Math.min(dur, timeSec - acc));
      return {
        scene: sc,
        prevScene: i > 0 ? project.scenes[i - 1] : null,
        index: i,
        localTime,
        progress: Math.min(1, localTime / dur),
      };
    }
    acc += dur;
  }
  const fallback = project.scenes[0];
  return { scene: fallback, prevScene: null, index: 0, localTime: 0, progress: 0 };
}

function easeOutCubic(x: number): number {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawMediaCover(
  ctx: CanvasRenderingContext2D,
  media: LoadedMedia | null,
  x: number,
  y: number,
  w: number,
  h: number,
  motion: SceneItem['motion'],
  progress: number,
  localTimeSec: number
) {
  if (!media) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, '#23252d');
    grad.addColorStop(1, '#121318');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    return;
  }

  if (media.kind === 'video') {
    const vid = media.el as HTMLVideoElement;
    if (vid.readyState >= 2 && vid.duration && Number.isFinite(vid.duration)) {
      const targetT = localTimeSec % vid.duration;
      if (Math.abs(vid.currentTime - targetT) > 0.25) {
        try {
          vid.currentTime = targetT;
        } catch {
          // Ignore seek errors while loading
        }
      }
    }
  }

  // Smooth Ken Burns / Pan transform
  let scale = 1.04;
  let offsetX = 0;
  let offsetY = 0;
  const smoothP = progress;

  if (motion === 'ken-burns-in') {
    scale = 1.02 + smoothP * 0.11;
  } else if (motion === 'ken-burns-out') {
    scale = 1.13 - smoothP * 0.1;
  } else if (motion === 'pan-left') {
    scale = 1.12;
    offsetX = (0.5 - smoothP) * w * 0.08;
  } else if (motion === 'pan-right') {
    scale = 1.12;
    offsetX = (smoothP - 0.5) * w * 0.08;
  } else {
    scale = 1.02;
  }

  const srcRatio = media.width / Math.max(1, media.height);
  const dstRatio = w / Math.max(1, h);

  let drawW = w;
  let drawH = h;
  if (srcRatio > dstRatio) {
    drawH = h * scale;
    drawW = drawH * srcRatio;
  } else {
    drawW = w * scale;
    drawH = drawW / srcRatio;
  }

  const dx = x + (w - drawW) / 2 + offsetX;
  const dy = y + (h - drawH) / 2 + offsetY;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(media.el, dx, dy, drawW, drawH);
  ctx.restore();
}

function drawPipOverlay(
  ctx: CanvasRenderingContext2D,
  project: StudioProject,
  scene: SceneItem,
  mediaCache: StudioMediaCache,
  localTime: number
) {
  if (!project.pip.enabled) return;
  const pipUrl = scene.pipOverrideUrl || project.pip.mediaUrl;
  const pipMedia = mediaCache.get(pipUrl);
  if (!pipMedia) return;

  const pipW = Math.round(LOGICAL_W * project.pip.scale);
  const pipH = Math.round(pipW * 1.16);
  const marginX = 48;
  const topOffset = project.templateId === 'flash-editorial' ? 210 : 165;

  let x = marginX;
  let y = topOffset;
  if (project.pip.position === 'top-right') {
    x = LOGICAL_W - pipW - marginX;
    y = topOffset;
  } else if (project.pip.position === 'bottom-right') {
    x = LOGICAL_W - pipW - marginX - 96; // clear TikTok right action rail
    y = LOGICAL_H - pipH - 460;
  }

  // Smooth spring-in pop on scene entry while staying 100% crisp on Frame 0 thumbnail
  const enterT = localTime < 0.05 ? 1 : easeOutCubic(Math.min(1, localTime / 0.35));
  const popScale = 0.95 + 0.05 * enterT;

  ctx.save();
  ctx.translate(x + pipW / 2, y + pipH / 2);
  ctx.scale(popScale, popScale);
  ctx.translate(-(x + pipW / 2), -(y + pipH / 2));
  ctx.globalAlpha = 1;

  // Soft broadcast drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 16;
  drawRoundedRectPath(ctx, x, y, pipW, pipH, 30);
  ctx.fillStyle = '#141518';
  ctx.fill();
  ctx.restore();

  // Clip & draw media inside rounded PiP
  ctx.save();
  drawRoundedRectPath(ctx, x, y, pipW, pipH, 30);
  ctx.clip();
  drawMediaCover(ctx, pipMedia, x, y, pipW, pipH, 'ken-burns-in', (localTime % 6) / 6, localTime);

  // Subtle bottom gradient inside PiP for label legibility
  if (project.pip.label.trim()) {
    const g = ctx.createLinearGradient(x, y + pipH - 92, x, y + pipH);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(14,15,18,0.84)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y + pipH - 92, pipW, 92);

    ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(project.pip.label.trim(), x + pipW / 2, y + pipH - 34, pipW - 28);
  }
  ctx.restore();

  // Crisp outer white border
  drawRoundedRectPath(ctx, x, y, pipW, pipH, 30);
  ctx.lineWidth = project.pip.showFrameGlow ? 6 : 4;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.stroke();

  ctx.restore();
}

function drawKaraokeSubtitles(
  ctx: CanvasRenderingContext2D,
  project: StudioProject,
  scene: SceneItem,
  progress: number
) {
  if (!project.subtitles.enabled) return;
  const raw = scene.narration.trim();
  if (!raw) return;

  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const activeWordIdx = Math.min(words.length - 1, Math.floor(progress * words.length));
  const chunkSize = Math.max(3, Math.min(7, project.subtitles.maxWordsPerChunk || 5));
  const chunkIndex = Math.floor(activeWordIdx / chunkSize);
  const startIdx = chunkIndex * chunkSize;
  const chunkWords = words.slice(startIdx, startIdx + chunkSize);
  const localActiveIdx = activeWordIdx - startIdx;

  const fontSize = project.subtitles.fontSize || 50;
  const yCenter = Math.round(LOGICAL_H * project.subtitles.yPositionPct);
  const style = project.subtitles.style;

  ctx.save();
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // Split chunk into 1 or 2 balanced lines if wider than safe width (820px)
  const maxWidth = 820;
  const lines: Array<{ words: string[]; globalStart: number }> = [];
  let curLine: string[] = [];
  let curStart = 0;

  chunkWords.forEach((w, idx) => {
    const candidate = [...curLine, w].join(' ');
    if (curLine.length > 0 && ctx.measureText(candidate).width > maxWidth) {
      lines.push({ words: curLine, globalStart: curStart });
      curLine = [w];
      curStart = idx;
    } else {
      curLine.push(w);
    }
  });
  if (curLine.length) lines.push({ words: curLine, globalStart: curStart });

  const lineHeight = fontSize * 1.38;
  const totalHeight = lines.length * lineHeight;
  const startY = yCenter - totalHeight / 2 + lineHeight / 2;

  // Optional pill backdrop for pill/glass/coral styles
  if (style === 'editorial-pill' || style === 'glass-clean' || style === 'coral-pop') {
    const widest = Math.max(...lines.map((l) => ctx.measureText(l.words.join(' ')).width));
    const padX = 34;
    const padY = 20;
    const boxW = Math.min(920, widest + padX * 2);
    const boxH = totalHeight + padY * 1.4;
    const boxX = (LOGICAL_W - boxW) / 2;
    const boxY = yCenter - boxH / 2;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.34)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 24);
    ctx.fillStyle =
      style === 'editorial-pill'
        ? 'rgba(255, 255, 255, 0.96)'
        : style === 'coral-pop'
          ? 'rgba(229, 66, 44, 0.94)'
          : 'rgba(17, 18, 22, 0.78)';
    ctx.fill();
    ctx.restore();
  }

  // Render each word with active karaoke highlight
  lines.forEach((line, lineIdx) => {
    const lineText = line.words.join(' ');
    const lineWidth = ctx.measureText(lineText).width;
    let cursorX = (LOGICAL_W - lineWidth) / 2;
    const lineY = startY + lineIdx * lineHeight;
    const spaceW = ctx.measureText(' ').width;

    line.words.forEach((word, wIdx) => {
      const isSpoken = line.globalStart + wIdx === localActiveIdx;
      const wordW = ctx.measureText(word).width;
      const wordCx = cursorX + wordW / 2;

      ctx.save();
      if (isSpoken) {
        ctx.translate(wordCx, lineY);
        ctx.scale(1.08, 1.08);
        ctx.translate(-wordCx, -lineY);
      }

      if (style === 'tiktok-gold') {
        ctx.lineJoin = 'round';
        ctx.lineWidth = 13;
        ctx.strokeStyle = 'rgba(12, 12, 14, 0.92)';
        ctx.strokeText(word, cursorX, lineY);
        ctx.fillStyle = isSpoken ? '#FACC15' : '#FFFFFF';
        ctx.fillText(word, cursorX, lineY);
      } else if (style === 'editorial-pill') {
        ctx.fillStyle = isSpoken ? '#E5422C' : '#17171A';
        ctx.fillText(word, cursorX, lineY);
      } else if (style === 'coral-pop') {
        ctx.fillStyle = isSpoken ? '#FEF08A' : '#FFFFFF';
        ctx.fillText(word, cursorX, lineY);
      } else {
        ctx.fillStyle = isSpoken ? '#34D399' : '#F8FAFC';
        ctx.fillText(word, cursorX, lineY);
      }

      ctx.restore();
      cursorX += wordW + spaceW;
    });
  });

  ctx.restore();
}

function drawCommercePriceCard(
  ctx: CanvasRenderingContext2D,
  project: StudioProject,
  product: ProductItem | undefined,
  mediaCache: StudioMediaCache,
  timeSec: number,
  totalDur: number
) {
  if (!project.showPriceCard || !product) return;

  const cardW = 670;
  const cardH = 154;
  const x = 48;
  const y = LOGICAL_H - 350;

  // Subtle slide-up entrance
  const enter = easeOutCubic(Math.min(1, timeSec / 0.65));
  const slideY = (1 - enter) * 40;
  // Subtle pulse on final CTA 4 seconds
  const isNearEnd = totalDur - timeSec <= 4.2;
  const pulse = isNearEnd ? 1 + Math.sin(timeSec * 8) * 0.015 : 1;

  ctx.save();
  ctx.translate(x + cardW / 2, y + slideY + cardH / 2);
  ctx.scale(pulse, pulse);
  ctx.translate(-(x + cardW / 2), -(y + slideY + cardH / 2));

  // Glass commerce surface
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  drawRoundedRectPath(ctx, x, y + slideY, cardW, cardH, 26);
  ctx.fillStyle = 'rgba(18, 19, 23, 0.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Product thumbnail inside card
  const thumbSize = 114;
  const thumbX = x + 20;
  const thumbY = y + slideY + 20;
  const thumbMedia = mediaCache.get(product.pipImageUrl || product.imageUrl);
  ctx.save();
  drawRoundedRectPath(ctx, thumbX, thumbY, thumbSize, thumbSize, 18);
  ctx.clip();
  drawMediaCover(ctx, thumbMedia, thumbX, thumbY, thumbSize, thumbSize, 'static', 0, 0);
  ctx.restore();

  // Product name + price
  const tx = thumbX + thumbSize + 22;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  // Tiny cart badge
  drawRoundedRectPath(ctx, tx, thumbY + 2, 198, 32, 8);
  ctx.fillStyle = '#E5422C';
  ctx.fill();
  ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('GIỎ HÀNG GÓC TRÁI', tx + 11, thumbY + 9);

  // Title
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  const shortTitle =
    product.name.length > 29 ? `${product.name.slice(0, 29)}…` : product.name;
  ctx.fillText(shortTitle, tx, thumbY + 44, cardW - thumbSize - 68);

  // Deal Price & Strikethrough
  ctx.font = '800 34px "JetBrains Mono", monospace';
  ctx.fillStyle = '#FACC15';
  const nowStr = formatVnd(product.price);
  ctx.fillText(nowStr, tx, thumbY + 80);

  if (product.originalPrice > product.price) {
    const nowW = ctx.measureText(nowStr).width;
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.56)';
    const oldStr = formatVnd(product.originalPrice);
    ctx.fillText(oldStr, tx + nowW + 16, thumbY + 89);
    const oldW = ctx.measureText(oldStr).width;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(tx + nowW + 14, thumbY + 101);
    ctx.lineTo(tx + nowW + 18 + oldW, thumbY + 101);
    ctx.stroke();
  }

  ctx.restore();
}

function drawSafeZoneOverlay(ctx: CanvasRenderingContext2D) {
  ctx.save();
  // Right rail (TikTok like/comment/share buttons)
  ctx.fillStyle = 'rgba(229, 66, 44, 0.16)';
  ctx.fillRect(LOGICAL_W - 150, 740, 150, 760);
  // Bottom description & audio bar
  ctx.fillRect(0, LOGICAL_H - 220, LOGICAL_W, 220);
  // Top status bar
  ctx.fillRect(0, 0, LOGICAL_W, 130);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 130, LOGICAL_W - 186, LOGICAL_H - 350);

  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.textAlign = 'right';
  ctx.fillText('VÙNG ICON TIKTOK', LOGICAL_W - 18, 720);
  ctx.textAlign = 'center';
  ctx.fillText('VÙNG CAPTION / NHẠC TIKTOK', LOGICAL_W / 2, LOGICAL_H - 110);
  ctx.restore();
}

export function renderStudioFrame(
  ctx: CanvasRenderingContext2D,
  project: StudioProject,
  product: ProductItem | undefined,
  mediaCache: StudioMediaCache,
  timeSec: number,
  options: { width: number; height: number; isExporting?: boolean }
) {
  const { width, height, isExporting = false } = options;
  const scaleX = width / LOGICAL_W;
  const scaleY = height / LOGICAL_H;

  ctx.save();
  ctx.scale(scaleX, scaleY);

  // Clear background
  ctx.fillStyle = '#0e0f12';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  const totalDur = getTotalDuration(project);
  const { scene, prevScene, localTime, progress } = getSceneAtTime(project, timeSec);
  const mainMedia = mediaCache.get(scene.mediaUrl);
  const prevMedia = prevScene ? mediaCache.get(prevScene.mediaUrl) : null;

  const transDur = 0.42;
  const inTransition = Boolean(prevScene && localTime < transDur && scene.transition !== 'cut');
  const tNorm = inTransition ? easeOutCubic(localTime / transDur) : 1;

  // 1) Base Layout Rendering by Template
  if (project.templateId === 'split-compare') {
    // Top half: Main presenter / problem; Bottom half: Close-up product result
    const splitY = Math.round(LOGICAL_H * 0.48);
    drawMediaCover(ctx, mainMedia, 0, 0, LOGICAL_W, splitY, scene.motion, progress, localTime);

    const bottomMedia = mediaCache.get(scene.pipOverrideUrl || project.pip.mediaUrl) || mainMedia;
    drawMediaCover(
      ctx,
      bottomMedia,
      0,
      splitY,
      LOGICAL_W,
      LOGICAL_H - splitY,
      'ken-burns-in',
      progress,
      localTime
    );

    // Clean editorial split line
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, splitY - 4, LOGICAL_W, 8);

    // Split labels
    drawRoundedRectPath(ctx, 44, 152, 260, 52, 14);
    ctx.fillStyle = 'rgba(18, 19, 23, 0.78)';
    ctx.fill();
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(scene.badgeText || 'TRẢI NGHIỆM THẬT', 174, 178);

    drawRoundedRectPath(ctx, 44, splitY + 28, 280, 52, 14);
    ctx.fillStyle = '#E5422C';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(project.pip.label || 'KẾT QUẢ THỰC TẾ', 184, splitY + 54);
  } else {
    // Full-screen media with smooth transitions
    if (inTransition && prevMedia) {
      drawMediaCover(ctx, prevMedia, 0, 0, LOGICAL_W, LOGICAL_H, prevScene!.motion, 1, prevScene!.durationSec);
      ctx.save();
      if (scene.transition === 'fade') {
        ctx.globalAlpha = tNorm;
      } else if (scene.transition === 'slide') {
        ctx.translate((1 - tNorm) * LOGICAL_W, 0);
      } else if (scene.transition === 'zoom') {
        const z = 1.14 - 0.14 * tNorm;
        ctx.globalAlpha = tNorm;
        ctx.translate(LOGICAL_W / 2, LOGICAL_H / 2);
        ctx.scale(z, z);
        ctx.translate(-LOGICAL_W / 2, -LOGICAL_H / 2);
      }
      drawMediaCover(ctx, mainMedia, 0, 0, LOGICAL_W, LOGICAL_H, scene.motion, progress, localTime);
      ctx.restore();
    } else {
      drawMediaCover(ctx, mainMedia, 0, 0, LOGICAL_W, LOGICAL_H, scene.motion, progress, localTime);
    }

    // Subtle top & bottom gradient scrims for guaranteed typography legibility
    const topGrad = ctx.createLinearGradient(0, 0, 0, 320);
    topGrad.addColorStop(0, 'rgba(10, 11, 14, 0.56)');
    topGrad.addColorStop(1, 'rgba(10, 11, 14, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, LOGICAL_W, 320);

    const botGrad = ctx.createLinearGradient(0, LOGICAL_H - 640, 0, LOGICAL_H);
    botGrad.addColorStop(0, 'rgba(10, 11, 14, 0)');
    botGrad.addColorStop(0.65, 'rgba(10, 11, 14, 0.58)');
    botGrad.addColorStop(1, 'rgba(10, 11, 14, 0.86)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, LOGICAL_H - 640, LOGICAL_W, 640);
  }

  // 2) Template-specific top headers & editorial accents
  if (project.templateId === 'flash-editorial' && product) {
    const pct = Math.max(
      10,
      Math.round((1 - product.price / Math.max(product.originalPrice, product.price)) * 100)
    );
    ctx.fillStyle = '#E5422C';
    ctx.fillRect(0, 118, LOGICAL_W, 74);
    ctx.font = '800 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`DEAL TRỢ GIÁ HÔM NAY · GIẢM ${pct}% · CHỈ ${formatVnd(product.price)}`, LOGICAL_W / 2, 155);
  } else if (project.templateId === 'ugc-review') {
    const header = scene.badgeText || project.topBannerText || 'Review chân thực';
    ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
    const tw = Math.min(860, ctx.measureText(header).width + 64);
    drawRoundedRectPath(ctx, (LOGICAL_W - tw) / 2, 138, tw, 68, 20);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.fill();
    ctx.fillStyle = '#17171A';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(header, LOGICAL_W / 2, 172);
  } else if (project.templateId === 'taphoa-pip' || project.templateId === 'hybrid-veo') {
    const label = scene.badgeText || project.topBannerText;
    if (label && label.trim()) {
      ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
      const tw = Math.min(720, ctx.measureText(label.toUpperCase()).width + 64);
      const bx =
        project.pip.enabled && project.pip.position === 'top-left'
          ? Math.max((LOGICAL_W - tw) / 2, 450)
          : (LOGICAL_W - tw) / 2;
      drawRoundedRectPath(ctx, bx, 166, tw, 60, 18);
      ctx.fillStyle =
        project.templateId === 'hybrid-veo' && scene.useVeoAi
          ? 'rgba(229, 66, 44, 0.92)'
          : 'rgba(18, 19, 23, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label.toUpperCase(), bx + tw / 2, 196);
    }
  }

  // 3) Picture-in-Picture (PiP) Overlay (not duplicated in split-compare)
  if (project.templateId !== 'split-compare') {
    drawPipOverlay(ctx, project, scene, mediaCache, localTime);
  }

  // 4) Dynamic TikTok Karaoke Subtitles
  drawKaraokeSubtitles(ctx, project, scene, progress);

  // 5) TikTok Shop Price & Cart Card
  drawCommercePriceCard(ctx, project, product, mediaCache, timeSec, totalDur);

  // 6) Sleek thin playback progress bar at very top
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(0, 0, LOGICAL_W, 8);
  ctx.fillStyle = '#E5422C';
  ctx.fillRect(0, 0, LOGICAL_W * Math.min(1, timeSec / totalDur), 8);

  // 7) Safe Zone Guide (preview only)
  if (project.showSafeZone && !isExporting) {
    drawSafeZoneOverlay(ctx);
  }

  ctx.restore();
}

export function pickSupportedMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: '', ext: 'webm' };
}

/**
 * Exports a real downloadable HD 9:16 video directly in the browser using GPU-accelerated
 * HTML5 Canvas + WebAudio mixing (Voiceover + procedural BGM with auto-ducking).
 * Costs 0đ server compute and works 100% on static Vercel / Cloudflare Pages hosting!
 */
export async function exportProjectToVideo(
  project: StudioProject,
  product: ProductItem | undefined,
  mediaCache: StudioMediaCache,
  onProgress: (pct: number, stage: string) => void,
  options: { width?: number; height?: number; signal?: AbortSignal } = {}
): Promise<{ blob: Blob; ext: 'mp4' | 'webm'; durationSec: number }> {
  const width = options.width || 720;
  const height = options.height || 1280;
  const fps = project.fps || 30;
  const totalDur = getTotalDuration(project);

  onProgress(4, 'Đang nạp ảnh & tài nguyên cảnh...');
  const allUrls = [
    project.pip.mediaUrl,
    product?.imageUrl || '',
    product?.pipImageUrl || '',
    ...project.scenes.map((s) => s.mediaUrl),
    ...project.scenes.map((s) => s.pipOverrideUrl || ''),
  ];
  await mediaCache.preloadUrls(allUrls);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ Canvas 2D');

  // Set up WebAudio mixing stream (Voiceover + Procedural BGM)
  const audioCtx = new AudioContext();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }
  const dest = audioCtx.createMediaStreamDestination();

  let voiceBuffer: AudioBuffer | null = null;
  const voiceSrcUrl = project.audio.customAudioUrl || project.audio.generatedAudioUrl;
  if (voiceSrcUrl) {
    try {
      onProgress(10, 'Đang giải mã giọng đọc...');
      const resp = await fetch(voiceSrcUrl);
      const arr = await resp.arrayBuffer();
      voiceBuffer = await audioCtx.decodeAudioData(arr);
    } catch {
      voiceBuffer = null;
    }
  }

  const bgmBuffer = renderProceduralBgmBuffer(audioCtx, project.audio.bgMusic, totalDur + 0.5);

  const canvasStream = canvas.captureStream(fps);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const { mimeType, ext } = pickSupportedMimeType();
  const recorder = new MediaRecorder(
    combinedStream,
    mimeType
      ? { mimeType, videoBitsPerSecond: 4_800_000, audioBitsPerSecond: 128_000 }
      : { videoBitsPerSecond: 4_500_000 }
  );

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
    };
    recorder.onerror = (e) => reject(e);
  });

  // Start mixed audio sources synced to t=0
  const audioNodes: AudioBufferSourceNode[] = [];
  if (voiceBuffer) {
    const vNode = audioCtx.createBufferSource();
    const vGain = audioCtx.createGain();
    vGain.gain.value = project.audio.voiceVolume;
    vNode.buffer = voiceBuffer;
    vNode.connect(vGain).connect(dest);
    vNode.start();
    audioNodes.push(vNode);
  }
  if (bgmBuffer) {
    const bNode = audioCtx.createBufferSource();
    const bGain = audioCtx.createGain();
    const duckFactor = voiceBuffer && project.audio.autoDucking ? 0.52 : 1;
    bGain.gain.value = project.audio.musicVolume * duckFactor;
    bNode.buffer = bgmBuffer;
    bNode.connect(bGain).connect(dest);
    bNode.start();
    audioNodes.push(bNode);
  }

  // Render first frame before starting recorder
  renderStudioFrame(ctx, project, product, mediaCache, 0, {
    width,
    height,
    isExporting: true,
  });

  recorder.start(250);
  const startWall = performance.now();

  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      if (options.signal?.aborted) {
        reject(new Error('Đã hủy quá trình xuất video'));
        return;
      }
      const elapsedSec = (performance.now() - startWall) / 1000;
      const clamped = Math.min(totalDur, elapsedSec);

      renderStudioFrame(ctx, project, product, mediaCache, clamped, {
        width,
        height,
        isExporting: true,
      });

      const pct = Math.min(97, Math.round(12 + (clamped / totalDur) * 85));
      onProgress(pct, `Đang xuất khung hình ${clamped.toFixed(1)}s / ${totalDur.toFixed(1)}s...`);

      if (elapsedSec >= totalDur) {
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }).finally(() => {
    audioNodes.forEach((n) => {
      try {
        n.stop();
      } catch {
        // already stopped
      }
    });
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    canvasStream.getTracks().forEach((t) => t.stop());
    audioCtx.close().catch(() => undefined);
  });

  onProgress(99, 'Đang đóng gói file video...');
  const blob = await recordingDone;
  onProgress(100, 'Hoàn tất xuất video!');

  return { blob, ext, durationSec: totalDur };
}
