import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Package,
  Film,
  Layers,
  Settings2,
  CheckCircle2,
} from 'lucide-react';
import type {
  AppSettings,
  BackendHealth,
  BatchJob,
  ChannelItem,
  CharacterPreset,
  ProductItem,
  ScriptVariant,
  StationTab,
  StudioProject,
  TemplateId,
} from './types/studio';
import {
  TEMPLATE_PRESETS,
  createProjectFromProduct,
  estimateProjectCostVnd,
} from './data/presets';
import { loadInitialState, persistState } from './utils/storage';
import { checkBackendHealth, resolveBackendBase } from './utils/aiClient';
import { ProductsStation } from './components/ProductsStation';
import { StudioStation } from './components/StudioStation';
import { BatchStation } from './components/BatchStation';
import { ChannelsSettingsStation } from './components/ChannelsSettingsStation';

export function App() {
  const initial = useMemo(() => loadInitialState(), []);

  const [activeTab, setActiveTab] = useState<StationTab>('studio');
  const [products, setProducts] = useState<ProductItem[]>(initial.products);
  const [characters, setCharacters] = useState<CharacterPreset[]>(initial.characters);
  const [activeProject, setActiveProject] = useState<StudioProject>(initial.activeProject);
  const [channels, setChannels] = useState<ChannelItem[]>(initial.channels);
  const [settings, setSettings] = useState<AppSettings>(initial.settings);
  const [batchJobs, setBatchJobs] = useState<BatchJob[]>(initial.batchJobs);
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initial.activeProject.productId || initial.products[0]?.id || ''
  );
  const [backendHealth, setBackendHealth] = useState<BackendHealth>({
    online: false,
    ffmpeg: false,
    edgeTts: false,
    hasServerGeminiKey: false,
  });
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist workspace to localStorage
  useEffect(() => {
    persistState({
      products,
      characters,
      activeProject,
      channels,
      settings,
      batchJobs,
    });
  }, [products, characters, activeProject, channels, settings, batchJobs]);

  const refreshHealth = useCallback(async () => {
    const health = await checkBackendHealth(settings);
    setBackendHealth(health);
    // Also pull any products submitted via iOS Shortcut webhook if backend is online
    if (health.online) {
      try {
        const res = await fetch(`${resolveBackendBase(settings)}/api/intake/queue`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.items) && data.items.length > 0) {
            setProducts((prev) => {
              const existingIds = new Set(prev.map((p) => p.tiktokProductId));
              const incoming: ProductItem[] = data.items
                .filter((it: ProductItem) => !existingIds.has(it.tiktokProductId))
                .map((it: Partial<ProductItem>, idx: number) => ({
                  id: it.id || `sp-shortcut-${Date.now()}-${idx}`,
                  name: it.name || 'Sản phẩm từ iPhone Shortcut',
                  tiktokProductId: it.tiktokProductId || String(Date.now()),
                  category: it.category || 'TikTok Shop',
                  price: Number(it.price) || 49000,
                  originalPrice: Number(it.originalPrice) || (Number(it.price) || 49000) * 1.5,
                  commissionPct: Number(it.commissionPct) || 18,
                  imageUrl: it.imageUrl || '/demo/presenter_taphoa.jpg',
                  pipImageUrl: it.pipImageUrl || '/demo/product_vase_closeup.jpg',
                  refVideoUrl: it.refVideoUrl,
                  sellingPoints: it.sellingPoints?.length
                    ? it.sellingPoints
                    : ['Sản phẩm nhận tự động từ iOS Shortcut'],
                  createdAt: Date.now(),
                }));
              return incoming.length ? [...incoming, ...prev] : prev;
            });
          }
        }
      } catch {
        // Ignore intake sync errors
      }
    }
  }, [settings]);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  const activeProduct = useMemo(
    () => products.find((p) => p.id === activeProject.productId) || products[0],
    [products, activeProject.productId]
  );

  const handleOpenInStudio = (
    product: ProductItem,
    variant: ScriptVariant,
    templateId: TemplateId,
    characterId: string
  ) => {
    const char = characters.find((c) => c.id === characterId) || characters[0];
    const base = createProjectFromProduct(product, char, templateId, 0);
    base.name = `${product.name.slice(0, 32)} · ${variant.angle}`;
    base.caption = variant.caption;
    base.hashtags = variant.hashtags;
    base.scenes = variant.scenes.map((sc, idx) => ({
      id: `sc-${idx + 1}-${Date.now()}`,
      role: sc.role,
      label: sc.label,
      durationSec: sc.durationSec,
      narration: sc.narration,
      mediaUrl:
        idx === 0 || idx === variant.scenes.length - 1
          ? char.avatarUrl || product.imageUrl
          : product.pipImageUrl || product.imageUrl,
      mediaType: 'image',
      motion: idx % 2 === 0 ? 'ken-burns-in' : 'ken-burns-out',
      transition: idx === 0 ? 'fade' : idx === 1 ? 'zoom' : 'slide',
      useVeoAi: templateId === 'hybrid-veo' && idx === 0,
      veoPrompt: sc.veoPrompt,
      badgeText: sc.badgeText,
    }));
    setActiveProject(base);
    setSelectedProductId(product.id);
    setActiveTab('studio');
    notify(`Đã nạp kịch bản "${variant.angle}" vào Trạm 2 Studio!`);
  };

  const handleSendProductToBatch = (product: ProductItem, count: number) => {
    const templates: TemplateId[] = ['taphoa-pip', 'split-compare', 'flash-editorial'];
    const newJobs: BatchJob[] = Array.from({ length: count }).map((_, i) => {
      const tpl = templates[i % templates.length];
      const char = characters[i % characters.length] || characters[0];
      const proj = createProjectFromProduct(product, char, tpl, i);
      return {
        id: `job-${Date.now()}-${i}`,
        productId: product.id,
        productName: product.name,
        tiktokProductId: product.tiktokProductId,
        variantLabel: `Biến thể #${i + 1} · ${
          TEMPLATE_PRESETS.find((t) => t.id === tpl)?.name || tpl
        }`,
        templateId: tpl,
        renderMode: proj.renderMode,
        projectSnapshot: proj,
        status: 'queued',
        progress: 0,
        costVnd: estimateProjectCostVnd(proj, false).totalVnd,
        channelId: channels[0]?.id,
        createdAt: Date.now() + i,
      };
    });
    setBatchJobs((prev) => [...newJobs, ...prev]);
    setActiveTab('batch');
    notify(`Đã đẩy ${count} biến thể của "${product.name}" sang Trạm 3 Hàng Đợi!`);
  };

  const handleAddProjectToBatch = (proj: StudioProject) => {
    const prod = products.find((p) => p.id === proj.productId) || products[0];
    const job: BatchJob = {
      id: `job-${Date.now()}`,
      productId: prod?.id || proj.productId,
      productName: prod?.name || proj.name,
      tiktokProductId: prod?.tiktokProductId || '',
      variantLabel: `Studio Custom · ${
        TEMPLATE_PRESETS.find((t) => t.id === proj.templateId)?.name || proj.templateId
      }`,
      templateId: proj.templateId,
      renderMode: proj.renderMode,
      projectSnapshot: proj,
      status: 'queued',
      progress: 0,
      costVnd: estimateProjectCostVnd(proj, Boolean(settings.geminiApiKey)).totalVnd,
      channelId: channels[0]?.id,
      createdAt: Date.now(),
    };
    setBatchJobs((prev) => [job, ...prev]);
    notify('Đã thêm dự án hiện tại vào Trạm 3 Hàng Đợi!');
  };

  const handleStudioExportCompleted = (info: {
    blob: Blob;
    ext: 'mp4' | 'webm';
    costVnd: number;
    projectSnapshot: StudioProject;
  }) => {
    const prod = products.find((p) => p.id === info.projectSnapshot.productId) || products[0];
    const doneJob: BatchJob = {
      id: `job-done-${Date.now()}`,
      productId: prod?.id || info.projectSnapshot.productId,
      productName: prod?.name || info.projectSnapshot.name,
      tiktokProductId: prod?.tiktokProductId || '',
      variantLabel: `Xuất trực tiếp · ${
        TEMPLATE_PRESETS.find((t) => t.id === info.projectSnapshot.templateId)?.name || ''
      }`,
      templateId: info.projectSnapshot.templateId,
      renderMode: info.projectSnapshot.renderMode,
      projectSnapshot: info.projectSnapshot,
      status: 'done',
      progress: 100,
      outputUrl: URL.createObjectURL(info.blob),
      outputExt: info.ext,
      outputSizeMb: Number((info.blob.size / (1024 * 1024)).toFixed(2)),
      costVnd: info.costVnd,
      channelId: channels[0]?.id,
      createdAt: Date.now(),
    };
    setBatchJobs((prev) => [doneJob, ...prev]);
  };

  const handleExportBackup = () => {
    const payload = JSON.stringify(
      { products, characters, channels, activeProject },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `affstudio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Đã tải file sao lưu dữ liệu AffStudio JSON!');
  };

  const handleImportBackup = (jsonStr: string) => {
    try {
      const data = JSON.parse(jsonStr);
      if (Array.isArray(data.products) && data.products.length) setProducts(data.products);
      if (Array.isArray(data.characters) && data.characters.length) setCharacters(data.characters);
      if (Array.isArray(data.channels) && data.channels.length) setChannels(data.channels);
      if (data.activeProject?.scenes?.length) setActiveProject(data.activeProject);
      notify('Đã khôi phục dữ liệu từ file sao lưu thành công!');
    } catch {
      notify('File JSON không hợp lệ — vui lòng kiểm tra lại.');
    }
  };

  const queuedCount = batchJobs.filter((j) => j.status === 'queued').length;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            AF
          </div>
          <div>
            <div className="brand-title">AffStudio AI</div>
            <span className="brand-sub">Xưởng Video Affiliate 9:16 · Tối ưu 0đ</span>
          </div>
        </div>

        <nav className="station-nav" aria-label="Điều hướng 4 trạm sản xuất">
          <button
            id="nav-products"
            className={`station-btn ${activeTab === 'products' ? 'active' : ''}`}
            onClick={() => setActiveTab('products')}
          >
            <span className="station-num">1</span>
            <Package size={14} />
            Kho SP & Kịch bản
          </button>
          <button
            id="nav-studio"
            className={`station-btn ${activeTab === 'studio' ? 'active' : ''}`}
            onClick={() => setActiveTab('studio')}
          >
            <span className="station-num">2</span>
            <Film size={14} />
            Studio Dựng 9:16
          </button>
          <button
            id="nav-batch"
            className={`station-btn ${activeTab === 'batch' ? 'active' : ''}`}
            onClick={() => setActiveTab('batch')}
          >
            <span className="station-num">3</span>
            <Layers size={14} />
            Hàng Đợi Render
            {queuedCount > 0 && <span className="station-badge">{queuedCount}</span>}
          </button>
          <button
            id="nav-channels"
            className={`station-btn ${activeTab === 'channels' ? 'active' : ''}`}
            onClick={() => setActiveTab('channels')}
          >
            <span className="station-num">4</span>
            <Settings2 size={14} />
            Kênh & Cài đặt
          </button>
        </nav>

        <div className="topbar-right">
          <button
            className="status-chip"
            title="Kiểm tra trạng thái kết nối Backend FFmpeg & Edge-TTS"
            onClick={() => setActiveTab('channels')}
          >
            <span className={`status-dot ${backendHealth.online ? 'online' : 'local'}`} />
            {backendHealth.online ? 'Backend FFmpeg + TTS' : 'Chế độ Web 0đ'}
          </button>
        </div>
      </header>

      <main className="main-content">
        {activeTab === 'products' && (
          <ProductsStation
            products={products}
            characters={characters}
            settings={settings}
            selectedProductId={selectedProductId}
            onSelectProduct={setSelectedProductId}
            onAddProduct={(p) => setProducts((prev) => [p, ...prev])}
            onDeleteProduct={(id) =>
              setProducts((prev) => prev.filter((p) => p.id !== id))
            }
            onOpenInStudio={handleOpenInStudio}
            onSendToBatch={handleSendProductToBatch}
            onNotify={notify}
          />
        )}

        {activeTab === 'studio' && (
          <StudioStation
            project={activeProject}
            product={activeProduct}
            characters={characters}
            settings={settings}
            backendHealth={backendHealth}
            onChangeProject={setActiveProject}
            onAddCharacter={(c) => setCharacters((prev) => [...prev, c])}
            onExportCompleted={handleStudioExportCompleted}
            onAddToBatch={handleAddProjectToBatch}
            onNotify={notify}
          />
        )}

        {activeTab === 'batch' && (
          <BatchStation
            products={products}
            characters={characters}
            channels={channels}
            jobs={batchJobs}
            settings={settings}
            backendHealth={backendHealth}
            onEnqueueJobs={(newJobs) => setBatchJobs((prev) => [...newJobs, ...prev])}
            onUpdateJob={(id, patch) =>
              setBatchJobs((prev) =>
                prev.map((j) => (j.id === id ? { ...j, ...patch } : j))
              )
            }
            onDeleteJob={(id) =>
              setBatchJobs((prev) => prev.filter((j) => j.id !== id))
            }
            onOpenJobInStudio={(proj) => {
              setActiveProject(proj);
              setActiveTab('studio');
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'channels' && (
          <ChannelsSettingsStation
            channels={channels}
            jobs={batchJobs}
            settings={settings}
            backendHealth={backendHealth}
            onAddChannel={(c) => setChannels((prev) => [...prev, c])}
            onDeleteChannel={(id) =>
              setChannels((prev) => prev.filter((c) => c.id !== id))
            }
            onToggleJobPosted={(jobId) =>
              setBatchJobs((prev) =>
                prev.map((j) => (j.id === jobId ? { ...j, posted: !j.posted } : j))
              )
            }
            onChangeSettings={setSettings}
            onRefreshHealth={async () => {
              await refreshHealth();
              notify('Đã kiểm tra trạng thái kết nối Backend.');
            }}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onNotify={notify}
          />
        )}
      </main>

      {toast && (
        <div className="toast-banner" role="status" aria-live="polite">
          <CheckCircle2 size={16} color="#4ade80" style={{ flexShrink: 0 }} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
