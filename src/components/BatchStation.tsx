import React, { useMemo, useRef, useState } from 'react';
import {
  Play,
  Square,
  Download,
  Trash2,
  Layers,
  Copy,
  Check,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import type {
  AppSettings,
  BackendHealth,
  BatchJob,
  ChannelItem,
  CharacterPreset,
  ProductItem,
  StudioProject,
  SubtitleStyleId,
  TemplateId,
} from '../types/studio';
import {
  TEMPLATE_PRESETS,
  createProjectFromProduct,
  estimateProjectCostVnd,
  formatVnd,
} from '../data/presets';
import { StudioMediaCache, exportProjectToVideo } from '../engine/canvasRenderer';
import {
  resolveBackendBase,
  sendTelegramProgress,
  synthesizeVietnameseVoice,
} from '../utils/aiClient';

interface BatchStationProps {
  products: ProductItem[];
  characters: CharacterPreset[];
  channels: ChannelItem[];
  jobs: BatchJob[];
  settings: AppSettings;
  backendHealth: BackendHealth;
  onEnqueueJobs: (newJobs: BatchJob[]) => void;
  onUpdateJob: (id: string, patch: Partial<BatchJob>) => void;
  onDeleteJob: (id: string) => void;
  onOpenJobInStudio: (project: StudioProject) => void;
  onNotify: (msg: string) => void;
}

const ROTATE_TEMPLATES: TemplateId[] = [
  'taphoa-pip',
  'split-compare',
  'flash-editorial',
  'ugc-review',
];
const ROTATE_SUBS: SubtitleStyleId[] = [
  'tiktok-gold',
  'editorial-pill',
  'glass-clean',
  'coral-pop',
];

export const BatchStation: React.FC<BatchStationProps> = ({
  products,
  characters,
  channels,
  jobs,
  settings,
  backendHealth,
  onEnqueueJobs,
  onUpdateJob,
  onDeleteJob,
  onOpenJobInStudio,
  onNotify,
}) => {
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '');
  const [variantCount, setVariantCount] = useState(3);
  const [targetChannelId, setTargetChannelId] = useState(channels[0]?.id || '');
  const [autoTts, setAutoTts] = useState(true);
  const [isRunningQueue, setIsRunningQueue] = useState(false);
  const [copiedJobId, setCopiedJobId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cacheRef = useRef<StudioMediaCache>(new StudioMediaCache());

  const stats = useMemo(() => {
    const done = jobs.filter((j) => j.status === 'done').length;
    const queued = jobs.filter((j) => j.status === 'queued').length;
    const totalCost = jobs.reduce((sum, j) => sum + (j.costVnd || 0), 0);
    return { done, queued, total: jobs.length, totalCost };
  }, [jobs]);

  const handleGenerateBatchVariants = () => {
    const prod = products.find((p) => p.id === selectedProdId) || products[0];
    if (!prod) return;

    const created: BatchJob[] = [];
    for (let i = 0; i < variantCount; i++) {
      const tpl = ROTATE_TEMPLATES[i % ROTATE_TEMPLATES.length];
      const char = characters[i % characters.length] || characters[0];
      const proj = createProjectFromProduct(prod, char, tpl, i);
      proj.subtitles.style = ROTATE_SUBS[i % ROTATE_SUBS.length];
      proj.pip.position = i % 2 === 0 ? 'top-left' : 'top-right';
      const cost = estimateProjectCostVnd(proj, false).totalVnd;

      created.push({
        id: `job-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        productId: prod.id,
        productName: prod.name,
        tiktokProductId: prod.tiktokProductId,
        variantLabel: `Biến thể #${i + 1} · ${
          TEMPLATE_PRESETS.find((t) => t.id === tpl)?.name || tpl
        }`,
        templateId: tpl,
        renderMode: proj.renderMode,
        projectSnapshot: proj,
        status: 'queued',
        progress: 0,
        costVnd: cost,
        channelId: targetChannelId || undefined,
        createdAt: Date.now() + i,
      });
    }
    onEnqueueJobs(created);
    onNotify(
      `Đã tạo ${created.length} biến thể chống trùng lặp cho "${prod.name}" vào hàng đợi!`
    );
  };

  const handleRunBatchQueue = async () => {
    if (isRunningQueue) return;
    const pending = jobs.filter((j) => j.status === 'queued' || j.status === 'error');
    if (pending.length === 0) {
      onNotify('Không có video nào đang chờ render trong hàng đợi.');
      return;
    }

    setIsRunningQueue(true);
    const ac = new AbortController();
    abortRef.current = ac;
    let successCount = 0;

    for (const job of pending) {
      if (ac.signal.aborted) break;
      onUpdateJob(job.id, { status: 'rendering', progress: 3, errorMsg: undefined });

      try {
        const prod = products.find((p) => p.id === job.productId);
        let snap = job.projectSnapshot;

        // Synthesize free Vietnamese Edge-TTS voice if backend online
        if (autoTts && backendHealth.online && backendHealth.edgeTts) {
          const text = snap.scenes.map((s) => s.narration).join('. ');
          const ttsRes = await synthesizeVietnameseVoice(
            text,
            snap.audio.voiceId,
            snap.audio.speechRate,
            settings
          );
          if (ttsRes.audioUrl) {
            snap = {
              ...snap,
              audio: { ...snap.audio, generatedAudioUrl: ttsRes.audioUrl },
            };
          }
        }

        const result = await exportProjectToVideo(
          snap,
          prod,
          cacheRef.current,
          (pct) => onUpdateJob(job.id, { progress: pct }),
          { width: 720, height: 1280, signal: ac.signal }
        );

        let finalBlob = result.blob;
        let finalExt = result.ext;

        if (backendHealth.online && backendHealth.ffmpeg && finalExt !== 'mp4') {
          try {
            const fd = new FormData();
            fd.append('video', result.blob, `batch.${result.ext}`);
            const resp = await fetch(`${resolveBackendBase(settings)}/api/transcode-mp4`, {
              method: 'POST',
              body: fd,
            });
            if (resp.ok) {
              finalBlob = await resp.blob();
              finalExt = 'mp4';
            }
          } catch {
            // Keep smooth browser export
          }
        }

        const outputUrl = URL.createObjectURL(finalBlob);
        onUpdateJob(job.id, {
          status: 'done',
          progress: 100,
          outputUrl,
          outputExt: finalExt,
          outputSizeMb: Number((finalBlob.size / (1024 * 1024)).toFixed(2)),
        });
        successCount++;
      } catch (err) {
        onUpdateJob(job.id, {
          status: 'error',
          errorMsg: err instanceof Error ? err.message : 'Lỗi render',
        });
        if (ac.signal.aborted) break;
      }
    }

    setIsRunningQueue(false);
    abortRef.current = null;

    if (successCount > 0) {
      onNotify(`Hoàn tất render hàng loạt ${successCount}/${pending.length} video!`);
      if (settings.autoNotifyTelegram && settings.telegramBotToken && settings.telegramChatId) {
        sendTelegramProgress(
          settings,
          `🎬 <b>AffStudio AI · Báo cáo Trạm Render</b>\n✅ Hoàn tất: <b>${successCount}/${pending.length} video 9:16</b>\n💰 Tổng chi phí lô: <b>${formatVnd(
            stats.totalCost
          )}</b>\n📂 Sẵn sàng tải & gắn giỏ hàng trên Web Studio!`
        );
      }
    }
  };

  const copyJobMeta = (job: BatchJob) => {
    const text = `${job.projectSnapshot.caption}\n\n${job.projectSnapshot.hashtags.join(
      ' '
    )}\nID SP: ${job.tiktokProductId}`;
    navigator.clipboard.writeText(text).catch(() => undefined);
    setCopiedJobId(job.id);
    setTimeout(() => setCopiedJobId(null), 1500);
  };

  return (
    <section aria-label="Trạm 3: Hàng đợi Render Hàng Loạt">
      <div className="station-header-row">
        <div>
          <h1 className="page-h1">Trạm 3 · Xưởng Render Hàng Loạt & Nhân Bản Biến Thể</h1>
          <p className="page-desc">
            Tự động xoay vòng Hook, Template, Màu phụ đề và Vị trí PiP để tạo nhiều video khác biệt cho từng kênh mà vẫn 0đ server.
          </p>
        </div>
        <div className="row">
          <span className="tag tag-emerald mono">
            Xong {stats.done}/{stats.total} · Tổng phí {formatVnd(stats.totalCost)}
          </span>
          {isRunningQueue ? (
            <button
              id="btn-stop-batch"
              className="btn btn-dark"
              onClick={() => abortRef.current?.abort()}
            >
              <Square size={14} />
              Dừng hàng đợi
            </button>
          ) : (
            <button
              id="btn-start-batch"
              className="btn btn-primary"
              disabled={stats.queued === 0}
              onClick={handleRunBatchQueue}
            >
              <Play size={15} />
              Chạy render {stats.queued} video chờ
            </button>
          )}
        </div>
      </div>

      <div className="batch-layout">
        {/* Left: Variant Generator Controls */}
        <aside className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <Sparkles size={15} color="#e5422c" />
              Tạo lô biến thể chống trùng lặp
            </h2>
          </div>
          <div className="panel-body col" style={{ gap: 13 }}>
            <div className="field">
              <label className="field-label" htmlFor="batch-product">
                Chọn sản phẩm nhân bản
              </label>
              <select
                id="batch-product"
                className="select"
                value={selectedProdId}
                onChange={(e) => setSelectedProdId(e.target.value)}
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatVnd(p.price)})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="batch-count">
                <span>Số biến thể muốn sinh</span>
                <span className="mono">{variantCount} video</span>
              </label>
              <input
                id="batch-count"
                type="range"
                min={1}
                max={6}
                step={1}
                className="range-input"
                value={variantCount}
                onChange={(e) => setVariantCount(Number(e.target.value))}
              />
              <span className="small-muted">
                Mỗi biến thể tự động khác kịch bản Hook, bố cục Template, vị trí PiP và màu phụ đề.
              </span>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="batch-channel">
                Phân bổ vào kênh TikTok
              </label>
              <select
                id="batch-channel"
                className="select"
                value={targetChannelId}
                onChange={(e) => setTargetChannelId(e.target.value)}
              >
                <option value="">Chưa gán kênh</option>
                {channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.handle} — {ch.name}
                  </option>
                ))}
              </select>
            </div>

            <label className="row" style={{ fontSize: 12.5, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={autoTts}
                onChange={(e) => setAutoTts(e.target.checked)}
              />
              Tự động lồng giọng đọc tiếng Việt Edge-TTS (khi kết nối Backend)
            </label>

            <button
              id="btn-enqueue-variants"
              className="btn btn-dark btn-full"
              onClick={handleGenerateBatchVariants}
            >
              <Layers size={15} />
              Tạo {variantCount} biến thể vào hàng đợi
            </button>

            <div className="cost-box">
              <div className="cost-row">
                <span>Chi phí render lô {variantCount} video (Lai 0đ)</span>
                <strong className="mono" style={{ color: 'var(--emerald)' }}>
                  0đ
                </strong>
              </div>
              <div className="cost-row small-muted">
                <span>So với render Full AI ngoài</span>
                <span className="mono" style={{ textDecoration: 'line-through' }}>
                  ~{formatVnd(variantCount * 42000)}
                </span>
              </div>
            </div>
          </div>
        </aside>

        {/* Right: Active Queue & Completed MP4/WebM Warehouse */}
        <div className="col" style={{ gap: 12 }}>
          {jobs.length === 0 ? (
            <div className="panel">
              <div
                className="panel-body col"
                style={{ alignItems: 'center', textAlign: 'center', padding: '42px 24px' }}
              >
                <Layers size={28} color="var(--ink-muted)" />
                <div style={{ fontWeight: 700, fontSize: 15 }}>
                  Hàng đợi render đang trống
                </div>
                <p className="muted" style={{ maxWidth: 420, margin: 0 }}>
                  Chọn sản phẩm bên trái để sinh nhanh 3–6 biến thể video khác nhau, hoặc bấm “Đẩy vào Hàng Đợi” từ Trạm 2 Studio.
                </p>
              </div>
            </div>
          ) : (
            <div className="job-table">
              {jobs.map((job) => {
                const channel = channels.find((c) => c.id === job.channelId);
                return (
                  <div key={job.id} className="job-row">
                    <div className="col" style={{ gap: 4 }}>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{job.productName}</div>
                      <div className="row" style={{ flexWrap: 'wrap' }}>
                        <span className="tag">{job.variantLabel}</span>
                        {channel && <span className="tag tag-accent">{channel.handle}</span>}
                        <span className="small-muted mono">ID: {job.tiktokProductId}</span>
                      </div>
                      {job.errorMsg && (
                        <div style={{ fontSize: 12, color: 'var(--danger)' }}>
                          {job.errorMsg}
                        </div>
                      )}
                    </div>

                    <div className="col" style={{ gap: 5 }}>
                      <div className="row-between" style={{ fontSize: 12 }}>
                        <span style={{ fontWeight: 700 }}>
                          {job.status === 'done'
                            ? 'Hoàn tất'
                            : job.status === 'rendering'
                              ? 'Đang render...'
                              : job.status === 'error'
                                ? 'Lỗi'
                                : 'Đang chờ'}
                        </span>
                        <span className="mono">{job.progress}%</span>
                      </div>
                      <div
                        className="progress-track"
                        style={{ background: 'var(--bg-subtle)' }}
                      >
                        <div
                          className="progress-fill"
                          style={{
                            width: `${job.progress}%`,
                            background:
                              job.status === 'done'
                                ? '#16a34a'
                                : job.status === 'error'
                                  ? '#dc2626'
                                  : 'var(--accent)',
                          }}
                        />
                      </div>
                    </div>

                    <div className="col" style={{ gap: 3 }}>
                      <span className="mono" style={{ fontWeight: 700, color: 'var(--emerald)' }}>
                        {formatVnd(job.costVnd)}
                      </span>
                      {job.outputSizeMb && (
                        <span className="small-muted mono">
                          {job.outputExt?.toUpperCase()} · {job.outputSizeMb} MB
                        </span>
                      )}
                    </div>

                    <div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                      {job.outputUrl && (
                        <a
                          href={job.outputUrl}
                          download={`affstudio-${job.tiktokProductId}.${job.outputExt || 'webm'}`}
                          className="btn btn-primary btn-xs"
                          style={{ textDecoration: 'none' }}
                        >
                          <Download size={12} />
                          Tải video
                        </a>
                      )}
                      <button
                        className="btn btn-xs"
                        title="Copy Caption + Hashtag + Mã SP"
                        onClick={() => copyJobMeta(job)}
                      >
                        {copiedJobId === job.id ? <Check size={12} /> : <Copy size={12} />}
                        {copiedJobId === job.id ? 'Đã chép' : 'Caption'}
                      </button>
                      <button
                        className="btn btn-xs"
                        title="Mở biến thể này trong Studio để chỉnh tay"
                        onClick={() => onOpenJobInStudio(job.projectSnapshot)}
                      >
                        <ExternalLink size={12} />
                        Sửa
                      </button>
                      <button
                        className="btn btn-ghost btn-xs"
                        title="Xóa khỏi hàng đợi"
                        onClick={() => onDeleteJob(job.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
