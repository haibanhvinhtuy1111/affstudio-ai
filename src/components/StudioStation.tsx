import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Download,
  Volume2,
  Sparkles,
  Plus,
  Trash2,
  Upload,
  ShieldCheck,
  Copy,
  Check,
  Layers,
  Film,
  Sliders,
} from 'lucide-react';
import type {
  AppSettings,
  BackendHealth,
  BgMusicId,
  CharacterPreset,
  MotionPreset,
  PipPosition,
  ProductItem,
  SceneItem,
  StudioProject,
  SubtitleStyleId,
  TemplateId,
  TransitionPreset,
} from '../types/studio';
import {
  SUBTITLE_STYLES,
  TEMPLATE_PRESETS,
  estimateProjectCostVnd,
  formatVnd,
} from '../data/presets';
import {
  exportProjectToVideo,
  getSceneAtTime,
  getTotalDuration,
  renderStudioFrame,
  sharedMediaCache,
} from '../engine/canvasRenderer';
import {
  generateVeoHookClip,
  resolveBackendBase,
  synthesizeVietnameseVoice,
} from '../utils/aiClient';
import { renderProceduralBgmBuffer } from '../utils/bgmSynth';
import { fileToDataUrl } from '../utils/storage';

interface StudioStationProps {
  project: StudioProject;
  product: ProductItem | undefined;
  characters: CharacterPreset[];
  settings: AppSettings;
  backendHealth: BackendHealth;
  onChangeProject: (next: StudioProject) => void;
  onAddCharacter: (char: CharacterPreset) => void;
  onExportCompleted: (info: {
    blob: Blob;
    ext: 'mp4' | 'webm';
    costVnd: number;
    projectSnapshot: StudioProject;
  }) => void;
  onAddToBatch: (projectSnapshot: StudioProject) => void;
  onNotify: (msg: string) => void;
}

type LeftSubTab = 'template' | 'pip' | 'subtitles' | 'audio';

export const StudioStation: React.FC<StudioStationProps> = ({
  project,
  product,
  characters,
  settings,
  backendHealth,
  onChangeProject,
  onAddCharacter,
  onExportCompleted,
  onAddToBatch,
  onNotify,
}) => {
  const [leftTab, setLeftTab] = useState<LeftSubTab>('template');
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [exportStage, setExportStage] = useState('');
  const [isSynthesizingTts, setIsSynthesizingTts] = useState(false);
  const [isGeneratingVeo, setIsGeneratingVeo] = useState(false);
  const [lastExportUrl, setLastExportUrl] = useState<string | null>(null);
  const [lastExportExt, setLastExportExt] = useState<'mp4' | 'webm'>('webm');
  const [copiedCaption, setCopiedCaption] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaCacheRef = useRef(sharedMediaCache);
  const rafRef = useRef<number | null>(null);
  const playStartWallRef = useRef<number>(0);
  const playStartTimeRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const previewVoiceRef = useRef<HTMLAudioElement | null>(null);
  const bgmSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const totalDur = useMemo(() => getTotalDuration(project), [project]);
  const cost = useMemo(
    () => estimateProjectCostVnd(project, Boolean(settings.geminiApiKey.trim())),
    [project, settings.geminiApiKey]
  );

  const activeScene = project.scenes[activeSceneIdx] || project.scenes[0];

  const drawCurrentFrame = (timeSec: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderStudioFrame(ctx, project, product, mediaCacheRef.current, timeSec, {
      width: canvas.width,
      height: canvas.height,
      isExporting: false,
    });
  };

  const sceneMediaSig = project.scenes
    .map((s) => `${s.mediaUrl}|${s.pipOverrideUrl || ''}`)
    .join(',');

  // Preload all referenced images & video clips whenever project media URLs change
  useEffect(() => {
    const urls = [
      project.pip.mediaUrl,
      product?.imageUrl || '',
      product?.pipImageUrl || '',
      ...project.scenes.map((s) => s.mediaUrl),
      ...project.scenes.map((s) => s.pipOverrideUrl || ''),
    ];
    let cancelled = false;
    mediaCacheRef.current.preloadUrls(urls).then(() => {
      if (cancelled) return;
      drawCurrentFrame(currentTime);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.pip.mediaUrl, product?.imageUrl, product?.pipImageUrl, sceneMediaSig]);

  // Re-draw immediately on any visual setting edit while paused
  useEffect(() => {
    if (!isPlaying) {
      drawCurrentFrame(currentTime);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, product, currentTime, isPlaying]);

  const stopPreviewAudio = () => {
    if (previewVoiceRef.current) {
      previewVoiceRef.current.pause();
      previewVoiceRef.current = null;
    }
    if (bgmSourceRef.current) {
      try {
        bgmSourceRef.current.stop();
      } catch {
        // already stopped
      }
      bgmSourceRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  // Smooth 60fps playback loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      stopPreviewAudio();
      return;
    }

    playStartWallRef.current = performance.now();
    playStartTimeRef.current = currentTime >= totalDur - 0.05 ? 0 : currentTime;

    // Start preview voiceover if synthesized or uploaded
    const voiceUrl = project.audio.customAudioUrl || project.audio.generatedAudioUrl;
    if (voiceUrl) {
      const audioEl = new Audio(voiceUrl);
      audioEl.volume = project.audio.voiceVolume;
      audioEl.currentTime = Math.min(playStartTimeRef.current, Math.max(0, totalDur - 0.2));
      audioEl.play().catch(() => undefined);
      previewVoiceRef.current = audioEl;
    } else if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      playStartTimeRef.current < 1
    ) {
      // Optional lightweight Web Speech preview when Edge-TTS not generated yet
      const fullText = project.scenes.map((s) => s.narration).join('. ');
      if (fullText.trim()) {
        const utter = new SpeechSynthesisUtterance(fullText);
        utter.lang = 'vi-VN';
        utter.rate = project.audio.speechRate || 1.05;
        utter.volume = Math.min(1, project.audio.voiceVolume);
        window.speechSynthesis.speak(utter);
      }
    }

    // Start procedural BGM preview
    if (project.audio.bgMusic !== 'none') {
      try {
        const ctx = audioCtxRef.current || new AudioContext();
        audioCtxRef.current = ctx;
        if (ctx.state === 'suspended') ctx.resume();
        const buf = renderProceduralBgmBuffer(ctx, project.audio.bgMusic, totalDur + 0.5);
        if (buf) {
          const src = ctx.createBufferSource();
          const gain = ctx.createGain();
          gain.gain.value =
            project.audio.musicVolume * (project.audio.autoDucking ? 0.55 : 1);
          src.buffer = buf;
          src.connect(gain).connect(ctx.destination);
          src.start(0, playStartTimeRef.current);
          bgmSourceRef.current = src;
        }
      } catch {
        // AudioContext policy fallback
      }
    }

    const loop = () => {
      const elapsed = (performance.now() - playStartWallRef.current) / 1000;
      const nextT = playStartTimeRef.current + elapsed;
      if (nextT >= totalDur) {
        setCurrentTime(totalDur);
        drawCurrentFrame(totalDur);
        setIsPlaying(false);
        return;
      }
      setCurrentTime(nextT);
      drawCurrentFrame(nextT);
      const { index } = getSceneAtTime(project, nextT);
      setActiveSceneIdx(index);
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      stopPreviewAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying]);

  const updateProject = (patch: Partial<StudioProject>) => {
    onChangeProject({ ...project, ...patch, updatedAt: Date.now() });
  };

  const updateScene = (idx: number, patch: Partial<SceneItem>) => {
    const nextScenes = project.scenes.map((sc, i) =>
      i === idx ? { ...sc, ...patch } : sc
    );
    updateProject({ scenes: nextScenes });
  };

  const handleSelectTemplate = (tpl: TemplateId) => {
    updateProject({
      templateId: tpl,
      renderMode: tpl === 'hybrid-veo' ? 'hybrid-ai' : project.renderMode,
      pip: {
        ...project.pip,
        enabled: tpl === 'taphoa-pip' || tpl === 'hybrid-veo' || tpl === 'ugc-review',
      },
      scenes: project.scenes.map((s, i) => ({
        ...s,
        useVeoAi: tpl === 'hybrid-veo' && i === 0,
      })),
    });
  };

  const handleSelectCharacter = (char: CharacterPreset) => {
    updateProject({
      characterId: char.id,
      scenes: project.scenes.map((s, idx) =>
        idx === 0 || idx === project.scenes.length - 1
          ? { ...s, mediaUrl: char.avatarUrl, mediaType: 'image' }
          : s
      ),
    });
  };

  const handleUploadCharacter = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    const customChar: CharacterPreset = {
      id: `nv-custom-${Date.now()}`,
      name: `NV Riêng · ${file.name.slice(0, 10)}`,
      role: 'Nhân vật tự tải lên',
      avatarUrl: dataUrl,
      stylePrompt: 'Custom uploaded affiliate presenter character, 9:16 vertical UGC',
      isCustom: true,
    };
    onAddCharacter(customChar);
    handleSelectCharacter(customChar);
    onNotify('Đã lưu nhân vật vào Kho Nhân Vật và áp dụng cho cảnh mở đầu/chốt đơn!');
  };

  const handleUploadSceneMedia = async (
    e: React.ChangeEvent<HTMLInputElement>,
    idx: number
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const url = isVideo
      ? `${URL.createObjectURL(file)}#video`
      : await fileToDataUrl(file);
    updateScene(idx, {
      mediaUrl: url,
      mediaType: isVideo ? 'video' : 'image',
    });
    onNotify(`Đã cập nhật ${isVideo ? 'video clip' : 'hình ảnh'} cho Cảnh ${idx + 1}.`);
  };

  const handleUploadPipMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const url = isVideo
      ? `${URL.createObjectURL(file)}#video`
      : await fileToDataUrl(file);
    updateProject({ pip: { ...project.pip, mediaUrl: url, enabled: true } });
    onNotify('Đã cập nhật hình/clip cho khung PiP!');
  };

  const handleUploadVoiceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    updateProject({
      audio: { ...project.audio, customAudioUrl: url },
    });
    onNotify(`Đã gắn file giọng đọc "${file.name}" vào timeline!`);
  };

  const handleSynthesizeVoice = async () => {
    setIsSynthesizingTts(true);
    try {
      const fullNarration = project.scenes.map((s) => s.narration.trim()).join('. ');
      const res = await synthesizeVietnameseVoice(
        fullNarration,
        project.audio.voiceId,
        project.audio.speechRate,
        settings
      );
      if (res.audioUrl) {
        updateProject({
          audio: {
            ...project.audio,
            generatedAudioUrl: res.audioUrl,
            wordTimings: res.wordTimings,
          },
        });
        onNotify('Đã tạo giọng đọc tiếng Việt Neural miễn phí (Edge-TTS) & đồng bộ phụ đề!');
      } else {
        onNotify(res.note || 'Đã bật chế độ đọc trình duyệt miễn phí.');
      }
    } finally {
      setIsSynthesizingTts(false);
    }
  };

  const handleGenerateVeoForScene = async (idx: number) => {
    const sc = project.scenes[idx];
    if (!sc) return;
    setIsGeneratingVeo(true);
    try {
      const prompt =
        sc.veoPrompt ||
        `9:16 vertical UGC product showcase in Vietnam for ${product?.name || project.name}, bright natural daylight, smooth handheld camera`;
      const res = await generateVeoHookClip(prompt, settings);
      if (res.videoUrl) {
        updateScene(idx, {
          mediaUrl: `${res.videoUrl}#video`,
          mediaType: 'video',
          useVeoAi: true,
        });
        onNotify(`Đã tạo xong clip Veo AI cho Cảnh ${idx + 1}!`);
      } else {
        onNotify(res.error || 'Chưa tạo được clip Veo AI.');
      }
    } finally {
      setIsGeneratingVeo(false);
    }
  };

  const handleExportVideo = async (hd1080 = false) => {
    if (isExporting) return;
    setIsPlaying(false);
    setIsExporting(true);
    setExportPct(2);
    setExportStage('Đang khởi tạo bộ xuất video...');
    const ac = new AbortController();
    exportAbortRef.current = ac;

    try {
      const result = await exportProjectToVideo(
        project,
        product,
        mediaCacheRef.current,
        (pct, stage) => {
          setExportPct(pct);
          setExportStage(stage);
        },
        {
          width: hd1080 ? 1080 : 720,
          height: hd1080 ? 1920 : 1280,
          signal: ac.signal,
        }
      );

      let finalBlob = result.blob;
      let finalExt = result.ext;

      // Optional FFmpeg MP4 remux when backend server is online
      if (backendHealth.online && backendHealth.ffmpeg && finalExt !== 'mp4') {
        try {
          setExportStage('Đang đóng gói chuẩn MP4 H.264 qua FFmpeg...');
          const fd = new FormData();
          fd.append('video', result.blob, `render.${result.ext}`);
          const resp = await fetch(`${resolveBackendBase(settings)}/api/transcode-mp4`, {
            method: 'POST',
            body: fd,
          });
          if (resp.ok) {
            finalBlob = await resp.blob();
            finalExt = 'mp4';
          }
        } catch {
          // Keep smooth browser export blob
        }
      }

      const url = URL.createObjectURL(finalBlob);
      setLastExportUrl(url);
      setLastExportExt(finalExt);

      // Auto-download
      const a = document.createElement('a');
      a.href = url;
      a.download = `affstudio-${product?.tiktokProductId || 'video'}-${Date.now()}.${finalExt}`;
      document.body.appendChild(a);
      a.click();
      a.remove();

      onExportCompleted({
        blob: finalBlob,
        ext: finalExt,
        costVnd: cost.totalVnd,
        projectSnapshot: project,
      });
      onNotify(
        `Xuất thành công video 9:16 (.${finalExt.toUpperCase()} · ${(
          finalBlob.size /
          (1024 * 1024)
        ).toFixed(1)} MB) với chi phí ${formatVnd(cost.totalVnd)}!`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Lỗi xuất video');
    } finally {
      setIsExporting(false);
      exportAbortRef.current = null;
    }
  };

  const handleAddScene = () => {
    const newScene: SceneItem = {
      id: `sc-${Date.now()}`,
      role: 'demo',
      label: `Cảnh ${project.scenes.length + 1} · Bổ sung`,
      durationSec: 4,
      narration: `Xem thêm góc cận cảnh cực nét của ${product?.name || 'sản phẩm'} nè cả nhà!`,
      mediaUrl: product?.pipImageUrl || product?.imageUrl || '/demo/product_kitchen_rack.jpg',
      mediaType: 'image',
      motion: 'ken-burns-in',
      transition: 'fade',
      useVeoAi: false,
      badgeText: 'CẬN CẢNH CHI TIẾT',
    };
    updateProject({ scenes: [...project.scenes, newScene] });
    setActiveSceneIdx(project.scenes.length);
  };

  const handleDeleteScene = (idx: number) => {
    if (project.scenes.length <= 1) return;
    const next = project.scenes.filter((_, i) => i !== idx);
    updateProject({ scenes: next });
    setActiveSceneIdx(Math.max(0, idx - 1));
  };

  const jumpToScene = (idx: number) => {
    setActiveSceneIdx(idx);
    let acc = 0;
    for (let i = 0; i < idx; i++) acc += project.scenes[i].durationSec;
    setCurrentTime(acc + 0.05);
  };

  const copyCaptionBundle = () => {
    const bundle = `${project.caption}\n\n${project.hashtags.join(' ')}\nID SP: ${
      product?.tiktokProductId || ''
    }`;
    navigator.clipboard.writeText(bundle).catch(() => undefined);
    setCopiedCaption(true);
    setTimeout(() => setCopiedCaption(false), 1600);
  };

  return (
    <section aria-label="Trạm 2: Studio Dựng Video Lai 9:16">
      <div className="station-header-row" style={{ marginBottom: 14 }}>
        <div>
          <h1 className="page-h1">Trạm 2 · Studio Dựng Video Lai 9:16</h1>
          <p className="page-desc">
            Xem trước 60fps theo thời gian thực · Chỉnh mẫu, khung PiP, phụ đề động TikTok và xuất video trực tiếp 0đ server.
          </p>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button
            id="btn-queue-current"
            className="btn"
            onClick={() => onAddToBatch(project)}
          >
            <Layers size={15} />
            Đẩy vào Hàng Đợi
          </button>
          <button
            id="btn-export-720"
            className="btn btn-primary"
            disabled={isExporting}
            onClick={() => handleExportVideo(false)}
          >
            <Download size={15} />
            {isExporting ? `Đang xuất ${exportPct}%...` : 'Xuất Video 9:16 ngay'}
          </button>
          <button
            id="btn-export-1080"
            className="btn btn-dark"
            disabled={isExporting}
            onClick={() => handleExportVideo(true)}
            title="Xuất độ phân giải Full HD 1080×1920 sắc nét"
          >
            <Film size={15} />
            Xuất Full HD 1080p
          </button>
        </div>
      </div>

      <div className="studio-grid">
        {/* LEFT COLUMN: Templates, Character Bank, PiP, Subtitles, Audio & Cost */}
        <div className="studio-col">
          <div className="panel">
            <div className="panel-body col" style={{ gap: 12 }}>
              <div className="studio-tabs" role="tablist">
                <button
                  role="tab"
                  aria-selected={leftTab === 'template'}
                  className={`studio-tab ${leftTab === 'template' ? 'active' : ''}`}
                  onClick={() => setLeftTab('template')}
                >
                  Mẫu & NV
                </button>
                <button
                  role="tab"
                  aria-selected={leftTab === 'pip'}
                  className={`studio-tab ${leftTab === 'pip' ? 'active' : ''}`}
                  onClick={() => setLeftTab('pip')}
                >
                  Khung PiP
                </button>
                <button
                  role="tab"
                  aria-selected={leftTab === 'subtitles'}
                  className={`studio-tab ${leftTab === 'subtitles' ? 'active' : ''}`}
                  onClick={() => setLeftTab('subtitles')}
                >
                  Phụ đề
                </button>
                <button
                  role="tab"
                  aria-selected={leftTab === 'audio'}
                  className={`studio-tab ${leftTab === 'audio' ? 'active' : ''}`}
                  onClick={() => setLeftTab('audio')}
                >
                  Giọng/Nhạc
                </button>
              </div>

              {leftTab === 'template' && (
                <div className="col" style={{ gap: 12 }}>
                  <div className="row-between">
                    <span className="field-label">5 Template Dựng Chuyên Nghiệp</span>
                    <span className="tag tag-emerald">1-Click</span>
                  </div>
                  <div className="template-list">
                    {TEMPLATE_PRESETS.map((tpl) => (
                      <button
                        key={tpl.id}
                        id={`tpl-${tpl.id}`}
                        className={`template-option ${
                          project.templateId === tpl.id ? 'active' : ''
                        }`}
                        onClick={() => handleSelectTemplate(tpl.id)}
                      >
                        <div className="template-option-head">
                          <span className="template-option-name">{tpl.name}</span>
                          <span className="tag">{tpl.shortTag}</span>
                        </div>
                        <div className="template-option-desc">{tpl.description}</div>
                      </button>
                    ))}
                  </div>

                  <div className="divider" />

                  <div className="row-between">
                    <span className="field-label">Kho Nhân Vật (Character Bank)</span>
                    <label className="btn btn-xs" style={{ cursor: 'pointer' }}>
                      <Upload size={11} />
                      Tải NV
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadCharacter}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>
                  <div className="char-grid">
                    {characters.map((ch) => (
                      <button
                        key={ch.id}
                        className={`char-card ${
                          project.characterId === ch.id ? 'active' : ''
                        }`}
                        onClick={() => handleSelectCharacter(ch)}
                      >
                        <img src={ch.avatarUrl} alt={ch.name} />
                        <div className="char-card-label">{ch.name}</div>
                      </button>
                    ))}
                  </div>

                  <div className="row-between" style={{ marginTop: 2 }}>
                    <label className="row" style={{ fontSize: 12.5, fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={project.showPriceCard}
                        onChange={(e) => updateProject({ showPriceCard: e.target.checked })}
                      />
                      Hiện thẻ giá & Giỏ hàng góc trái
                    </label>
                  </div>
                </div>
              )}

              {leftTab === 'pip' && (
                <div className="col" style={{ gap: 12 }}>
                  <div className="row-between">
                    <label className="row" style={{ fontWeight: 700, fontSize: 13 }}>
                      <input
                        id="toggle-pip"
                        type="checkbox"
                        checked={project.pip.enabled}
                        onChange={(e) =>
                          updateProject({
                            pip: { ...project.pip, enabled: e.target.checked },
                          })
                        }
                      />
                      Bật khung Picture-in-Picture (PiP)
                    </label>
                    <span className="tag tag-accent">Chuẩn mẫu</span>
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="pip-position">
                      Vị trí khung PiP
                    </label>
                    <select
                      id="pip-position"
                      className="select"
                      value={project.pip.position}
                      onChange={(e) =>
                        updateProject({
                          pip: { ...project.pip, position: e.target.value as PipPosition },
                        })
                      }
                    >
                      <option value="top-left">Góc trên bên trái (Giống clip mẫu)</option>
                      <option value="top-right">Góc trên bên phải</option>
                      <option value="bottom-right">Góc dưới bên phải (Tránh icon TikTok)</option>
                    </select>
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="pip-scale">
                      <span>Kích thước khung PiP</span>
                      <span className="mono">{Math.round(project.pip.scale * 100)}%</span>
                    </label>
                    <input
                      id="pip-scale"
                      type="range"
                      min={0.24}
                      max={0.44}
                      step={0.01}
                      className="range-input"
                      value={project.pip.scale}
                      onChange={(e) =>
                        updateProject({
                          pip: { ...project.pip, scale: Number(e.target.value) },
                        })
                      }
                    />
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="pip-label">
                      Nhãn chú thích trên khung PiP
                    </label>
                    <input
                      id="pip-label"
                      className="input"
                      value={project.pip.label}
                      onChange={(e) =>
                        updateProject({
                          pip: { ...project.pip, label: e.target.value },
                        })
                      }
                    />
                  </div>

                  <div className="field">
                    <span className="field-label">Ảnh / Video hiển thị trong khung PiP</span>
                    <div className="row">
                      <img
                        src={project.pip.mediaUrl}
                        alt="PiP preview"
                        style={{
                          width: 54,
                          height: 54,
                          borderRadius: 10,
                          objectFit: 'cover',
                          border: '1px solid var(--line-subtle)',
                        }}
                      />
                      <label className="btn btn-sm" style={{ flex: 1, cursor: 'pointer' }}>
                        <Upload size={14} />
                        Đổi ảnh / clip PiP
                        <input
                          type="file"
                          accept="image/*,video/*"
                          onChange={handleUploadPipMedia}
                          style={{ display: 'none' }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {leftTab === 'subtitles' && (
                <div className="col" style={{ gap: 12 }}>
                  <label className="row" style={{ fontWeight: 700, fontSize: 13 }}>
                    <input
                      id="toggle-subtitles"
                      type="checkbox"
                      checked={project.subtitles.enabled}
                      onChange={(e) =>
                        updateProject({
                          subtitles: { ...project.subtitles, enabled: e.target.checked },
                        })
                      }
                    />
                    Phụ đề động Karaoke (tô sáng từng chữ)
                  </label>

                  <div className="col" style={{ gap: 6 }}>
                    <span className="field-label">Phong cách chữ chuẩn TikTok</span>
                    {SUBTITLE_STYLES.map((st) => (
                      <button
                        key={st.id}
                        className={`template-option ${
                          project.subtitles.style === st.id ? 'active' : ''
                        }`}
                        onClick={() =>
                          updateProject({
                            subtitles: { ...project.subtitles, style: st.id as SubtitleStyleId },
                          })
                        }
                      >
                        <div className="row-between">
                          <span style={{ fontWeight: 700, fontSize: 12.5 }}>{st.name}</span>
                          <span
                            style={{
                              background: st.previewBg,
                              color: st.previewText,
                              padding: '3px 8px',
                              borderRadius: 6,
                              fontSize: 11,
                              fontWeight: 800,
                              border: '1px solid var(--line-subtle)',
                            }}
                          >
                            Săn <span style={{ color: st.previewHighlight }}>ngay!</span>
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="sub-size">
                      <span>Cỡ chữ</span>
                      <span className="mono">{project.subtitles.fontSize}px</span>
                    </label>
                    <input
                      id="sub-size"
                      type="range"
                      min={38}
                      max={66}
                      step={2}
                      className="range-input"
                      value={project.subtitles.fontSize}
                      onChange={(e) =>
                        updateProject({
                          subtitles: { ...project.subtitles, fontSize: Number(e.target.value) },
                        })
                      }
                    />
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="sub-y">
                      <span>Độ cao phụ đề</span>
                      <span className="mono">{Math.round(project.subtitles.yPositionPct * 100)}%</span>
                    </label>
                    <input
                      id="sub-y"
                      type="range"
                      min={0.56}
                      max={0.78}
                      step={0.01}
                      className="range-input"
                      value={project.subtitles.yPositionPct}
                      onChange={(e) =>
                        updateProject({
                          subtitles: {
                            ...project.subtitles,
                            yPositionPct: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </div>
                </div>
              )}

              {leftTab === 'audio' && (
                <div className="col" style={{ gap: 12 }}>
                  <div className="field">
                    <label className="field-label" htmlFor="voice-select">
                      Giọng đọc AI tiếng Việt (0đ)
                    </label>
                    <select
                      id="voice-select"
                      className="select"
                      value={project.audio.voiceId}
                      onChange={(e) =>
                        updateProject({
                          audio: {
                            ...project.audio,
                            voiceId: e.target.value as StudioProject['audio']['voiceId'],
                          },
                        })
                      }
                    >
                      <option value="vi-VN-HoaiMyNeural">
                        Nữ Hoài My (Neural TikTok · Edge-TTS)
                      </option>
                      <option value="vi-VN-NamMinhNeural">
                        Nam Minh (Trầm ấm Review · Edge-TTS)
                      </option>
                      <option value="browser-vi">Giọng đọc trực tiếp trình duyệt (0đ)</option>
                    </select>
                  </div>

                  <div className="row">
                    <button
                      id="btn-synth-tts"
                      className="btn btn-dark btn-sm"
                      style={{ flex: 1 }}
                      disabled={isSynthesizingTts}
                      onClick={handleSynthesizeVoice}
                    >
                      <Volume2 size={14} />
                      {isSynthesizingTts ? 'Đang tạo giọng...' : 'Tạo giọng đọc AI'}
                    </button>
                    <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                      <Upload size={13} />
                      MP3 riêng
                      <input
                        type="file"
                        accept="audio/*"
                        onChange={handleUploadVoiceFile}
                        style={{ display: 'none' }}
                      />
                    </label>
                  </div>

                  {(project.audio.generatedAudioUrl || project.audio.customAudioUrl) && (
                    <div className="tag tag-emerald">
                      ✓ Đã gắn âm thanh giọng đọc sẵn sàng trộn khi xuất video
                    </div>
                  )}

                  <div className="field">
                    <label className="field-label" htmlFor="bgm-select">
                      Nhạc nền tự động (Không bản quyền)
                    </label>
                    <select
                      id="bgm-select"
                      className="select"
                      value={project.audio.bgMusic}
                      onChange={(e) =>
                        updateProject({
                          audio: { ...project.audio, bgMusic: e.target.value as BgMusicId },
                        })
                      }
                    >
                      <option value="upbeat-shop">Upbeat TikTok Shop (Sôi động chốt đơn)</option>
                      <option value="chill-review">Chill Review (Nhẹ nhàng thân thiện)</option>
                      <option value="lofi-warm">Warm Lo-Fi (Đời thực, mỹ phẩm)</option>
                      <option value="none">Tắt nhạc nền</option>
                    </select>
                  </div>

                  <div className="field">
                    <label className="field-label" htmlFor="music-vol">
                      <span>Âm lượng nhạc nền</span>
                      <span className="mono">{Math.round(project.audio.musicVolume * 100)}%</span>
                    </label>
                    <input
                      id="music-vol"
                      type="range"
                      min={0}
                      max={0.7}
                      step={0.02}
                      className="range-input"
                      value={project.audio.musicVolume}
                      onChange={(e) =>
                        updateProject({
                          audio: { ...project.audio, musicVolume: Number(e.target.value) },
                        })
                      }
                    />
                  </div>

                  <label className="row" style={{ fontSize: 12.5, fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={project.audio.autoDucking}
                      onChange={(e) =>
                        updateProject({
                          audio: { ...project.audio, autoDucking: e.target.checked },
                        })
                      }
                    />
                    Auto-ducking (tự giảm nhạc khi có lời thoại)
                  </label>
                </div>
              )}
            </div>
          </div>

          {/* Cost Optimizer Transparency Card */}
          <div className="cost-box">
            <div className="cost-row">
              <strong style={{ color: 'var(--emerald)' }}>Ước tính chi phí video này</strong>
              <span className="cost-total">{formatVnd(cost.totalVnd)}</span>
            </div>
            <div className="cost-row" style={{ color: '#166534' }}>
              <span>Render GPU trình duyệt + Phụ đề + TTS</span>
              <span className="mono">0đ</span>
            </div>
            {cost.veoVnd > 0 && (
              <div className="cost-row" style={{ color: '#92400e' }}>
                <span>Cảnh AI Hook (Veo API tùy chọn)</span>
                <span className="mono">{formatVnd(cost.veoVnd)}</span>
              </div>
            )}
            <div className="cost-row" style={{ fontSize: 11.5, color: '#166534' }}>
              <span>Tiết kiệm so với render 100% AI video:</span>
              <strong className="mono">
                -{Math.max(0, Math.round((1 - cost.totalVnd / Math.max(1, cost.fullAiBenchmarkVnd)) * 100))}%
              </strong>
            </div>
          </div>
        </div>

        {/* CENTER COLUMN: 9:16 Cinema Monitor & Scrubber */}
        <div className="cinema-stage">
          <div className="stage-toolbar">
            <div className="row">
              <span className="stage-pill">9:16 · 1080×1920</span>
              <span className="stage-pill">{project.fps} FPS</span>
            </div>
            <div className="row">
              <button
                id="btn-toggle-safezone"
                className={`stage-toggle-btn ${project.showSafeZone ? 'active' : ''}`}
                onClick={() => updateProject({ showSafeZone: !project.showSafeZone })}
              >
                <ShieldCheck size={13} />
                Khung an toàn TikTok
              </button>
            </div>
          </div>

          <div className="canvas-frame">
            <canvas
              ref={canvasRef}
              width={540}
              height={960}
              aria-label="Khung xem trước video affiliate 9:16"
            />
            {isExporting && (
              <div className="export-overlay">
                <Film size={28} color="#e5422c" />
                <div style={{ fontWeight: 800, fontSize: 16 }}>
                  Đang xuất video {exportPct}%
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${exportPct}%` }} />
                </div>
                <div style={{ fontSize: 12, color: 'var(--ink-on-dark-muted)' }}>
                  {exportStage}
                </div>
                <button
                  className="btn btn-sm"
                  onClick={() => exportAbortRef.current?.abort()}
                >
                  Hủy xuất
                </button>
              </div>
            )}
          </div>

          <div className="transport-bar">
            <div className="transport-row">
              <div className="row">
                <button
                  id="btn-play-pause"
                  className="play-btn"
                  aria-label={isPlaying ? 'Tạm dừng' : 'Phát xem trước'}
                  onClick={() => setIsPlaying((v) => !v)}
                >
                  {isPlaying ? <Pause size={18} /> : <Play size={18} style={{ marginLeft: 2 }} />}
                </button>
                <button
                  className="stage-toggle-btn"
                  title="Phát lại từ đầu"
                  onClick={() => {
                    setIsPlaying(false);
                    setCurrentTime(0);
                    setActiveSceneIdx(0);
                  }}
                >
                  <RotateCcw size={13} />
                </button>
                <span className="timecode">
                  {currentTime.toFixed(1)}s / {totalDur.toFixed(1)}s
                </span>
              </div>
              <span className="stage-pill">
                Cảnh {activeSceneIdx + 1}/{project.scenes.length}
              </span>
            </div>

            {/* Interactive Scene-Segmented Scrubber */}
            <div className="scrubber-segments" aria-label="Thanh thời gian phân cảnh">
              {project.scenes.map((sc, idx) => {
                let start = 0;
                for (let k = 0; k < idx; k++) start += project.scenes[k].durationSec;
                const fillPct = Math.max(
                  0,
                  Math.min(100, ((currentTime - start) / sc.durationSec) * 100)
                );
                return (
                  <div
                    key={sc.id}
                    className="scrubber-seg"
                    style={{ flex: sc.durationSec }}
                    title={`${sc.label} (${sc.durationSec}s)`}
                    onClick={() => jumpToScene(idx)}
                  >
                    <div className="scrubber-seg-fill" style={{ width: `${fillPct}%` }} />
                  </div>
                );
              })}
            </div>

            <input
              type="range"
              min={0}
              max={totalDur}
              step={0.05}
              className="range-input"
              aria-label="Tua thời gian video"
              value={currentTime}
              onChange={(e) => {
                const t = Number(e.target.value);
                setIsPlaying(false);
                setCurrentTime(t);
                const { index } = getSceneAtTime(project, t);
                setActiveSceneIdx(index);
              }}
            />

            {lastExportUrl && (
              <div className="row-between" style={{ paddingTop: 4 }}>
                <span style={{ fontSize: 12, color: '#86efac' }}>
                  ✓ Video mới nhất đã sẵn sàng (.{lastExportExt.toUpperCase()})
                </span>
                <a
                  href={lastExportUrl}
                  download={`affstudio-video.${lastExportExt}`}
                  className="btn btn-xs btn-primary"
                  style={{ textDecoration: 'none' }}
                >
                  Tải lại file
                </a>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Scene Timeline Editor & TikTok Caption Bundle */}
        <div className="studio-col studio-col-right">
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Sliders size={15} />
                Phân cảnh & Lời thoại ({project.scenes.length})
              </h2>
              <button id="btn-add-scene" className="btn btn-xs" onClick={handleAddScene}>
                <Plus size={12} />
                Thêm cảnh
              </button>
            </div>

            <div className="panel-body col" style={{ gap: 10 }}>
              <div className="scene-list">
                {project.scenes.map((sc, idx) => (
                  <div
                    key={sc.id}
                    className={`scene-card ${idx === activeSceneIdx ? 'active' : ''}`}
                    onClick={() => jumpToScene(idx)}
                  >
                    <div className="scene-card-head">
                      <span style={{ fontWeight: 700, fontSize: 12.5 }}>{sc.label}</span>
                      <div className="row" style={{ gap: 5 }}>
                        <span className="tag mono">{sc.durationSec}s</span>
                        {project.scenes.length > 1 && (
                          <button
                            className="btn btn-ghost btn-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteScene(idx);
                            }}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="scene-thumb-row">
                      <img
                        src={sc.mediaType === 'image' ? sc.mediaUrl : product?.imageUrl || '/demo/presenter_taphoa.jpg'}
                        alt={sc.label}
                        className="scene-mini-thumb"
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--ink-secondary)',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {sc.narration}
                        </div>
                        <div className="row" style={{ marginTop: 5, flexWrap: 'wrap' }}>
                          <span className="tag" style={{ fontSize: 10.5 }}>
                            {sc.motion}
                          </span>
                          {sc.useVeoAi && (
                            <span className="tag tag-amber" style={{ fontSize: 10.5 }}>
                              Veo Hook
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {activeScene && (
                <>
                  <div className="divider" />
                  <div className="col" style={{ gap: 9 }}>
                    <div className="row-between">
                      <strong style={{ fontSize: 13 }}>Chỉnh {activeScene.label}</strong>
                      <label className="btn btn-xs" style={{ cursor: 'pointer' }}>
                        <Upload size={11} />
                        Đổi ảnh/clip
                        <input
                          type="file"
                          accept="image/*,video/*"
                          onChange={(e) => handleUploadSceneMedia(e, activeSceneIdx)}
                          style={{ display: 'none' }}
                        />
                      </label>
                    </div>

                    <div className="field">
                      <label className="field-label" htmlFor="scene-narration">
                        Lời thoại & Phụ đề cảnh này
                      </label>
                      <textarea
                        id="scene-narration"
                        className="textarea"
                        style={{ minHeight: 62 }}
                        value={activeScene.narration}
                        onChange={(e) =>
                          updateScene(activeSceneIdx, { narration: e.target.value })
                        }
                      />
                    </div>

                    <div className="grid-2">
                      <div className="field">
                        <label className="field-label" htmlFor="scene-dur">
                          Thời lượng (giây)
                        </label>
                        <input
                          id="scene-dur"
                          type="number"
                          min={1.5}
                          max={15}
                          step={0.5}
                          className="input mono"
                          value={activeScene.durationSec}
                          onChange={(e) =>
                            updateScene(activeSceneIdx, {
                              durationSec: Math.max(1.5, Number(e.target.value) || 3),
                            })
                          }
                        />
                      </div>
                      <div className="field">
                        <label className="field-label" htmlFor="scene-badge">
                          Nhãn nổi bật trên video
                        </label>
                        <input
                          id="scene-badge"
                          className="input"
                          value={activeScene.badgeText || ''}
                          onChange={(e) =>
                            updateScene(activeSceneIdx, { badgeText: e.target.value })
                          }
                        />
                      </div>
                    </div>

                    <div className="grid-2">
                      <div className="field">
                        <label className="field-label" htmlFor="scene-motion">
                          Chuyển động máy quay
                        </label>
                        <select
                          id="scene-motion"
                          className="select"
                          value={activeScene.motion}
                          onChange={(e) =>
                            updateScene(activeSceneIdx, {
                              motion: e.target.value as MotionPreset,
                            })
                          }
                        >
                          <option value="ken-burns-in">Zoom mượt vào</option>
                          <option value="ken-burns-out">Zoom mượt ra</option>
                          <option value="pan-left">Lia ngang sang trái</option>
                          <option value="pan-right">Lia ngang sang phải</option>
                          <option value="static">Đứng yên</option>
                        </select>
                      </div>
                      <div className="field">
                        <label className="field-label" htmlFor="scene-trans">
                          Chuyển cảnh vào
                        </label>
                        <select
                          id="scene-trans"
                          className="select"
                          value={activeScene.transition}
                          onChange={(e) =>
                            updateScene(activeSceneIdx, {
                              transition: e.target.value as TransitionPreset,
                            })
                          }
                        >
                          <option value="fade">Crossfade mượt</option>
                          <option value="zoom">Zoom chuyển cảnh</option>
                          <option value="slide">Trượt ngang</option>
                          <option value="cut">Cắt nhanh TikTok</option>
                        </select>
                      </div>
                    </div>

                    {/* Optional Hybrid Veo AI Trigger */}
                    <button
                      id="btn-veo-scene"
                      className="btn btn-sm"
                      disabled={isGeneratingVeo}
                      onClick={() => handleGenerateVeoForScene(activeSceneIdx)}
                    >
                      <Sparkles size={13} color="#b45309" />
                      {isGeneratingVeo
                        ? 'Đang gọi Veo AI tạo clip 5s...'
                        : 'Nâng cấp cảnh này bằng Veo AI (Tùy chọn)'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* TikTok Ready Caption & Hashtags */}
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Caption & Hashtag đăng TikTok</h2>
              <button className="btn btn-xs" onClick={copyCaptionBundle}>
                {copiedCaption ? <Check size={12} /> : <Copy size={12} />}
                {copiedCaption ? 'Đã copy' : 'Copy trọn bộ'}
              </button>
            </div>
            <div className="panel-body col" style={{ gap: 8 }}>
              <textarea
                className="textarea"
                style={{ minHeight: 64 }}
                value={project.caption}
                onChange={(e) => updateProject({ caption: e.target.value })}
              />
              <input
                className="input mono"
                style={{ fontSize: 12 }}
                value={project.hashtags.join(' ')}
                onChange={(e) =>
                  updateProject({
                    hashtags: e.target.value
                      .split(/\s+/)
                      .map((h) => (h && !h.startsWith('#') ? `#${h}` : h))
                      .filter(Boolean),
                  })
                }
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
