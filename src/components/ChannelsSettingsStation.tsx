import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  CheckCircle2,
  KeyRound,
  Server,
  Send,
  Download,
  Upload,
  Smartphone,
  RefreshCw,
} from 'lucide-react';
import type {
  AppSettings,
  BackendHealth,
  BatchJob,
  ChannelItem,
} from '../types/studio';
import { sendTelegramProgress } from '../utils/aiClient';

interface ChannelsSettingsStationProps {
  channels: ChannelItem[];
  jobs: BatchJob[];
  settings: AppSettings;
  backendHealth: BackendHealth;
  onAddChannel: (ch: ChannelItem) => void;
  onDeleteChannel: (id: string) => void;
  onToggleJobPosted: (jobId: string) => void;
  onChangeSettings: (next: AppSettings) => void;
  onRefreshHealth: () => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (jsonStr: string) => void;
  onNotify: (msg: string) => void;
}

export const ChannelsSettingsStation: React.FC<ChannelsSettingsStationProps> = ({
  channels,
  jobs,
  settings,
  backendHealth,
  onAddChannel,
  onDeleteChannel,
  onToggleJobPosted,
  onChangeSettings,
  onRefreshHealth,
  onExportBackup,
  onImportBackup,
  onNotify,
}) => {
  const [newHandle, setNewHandle] = useState('');
  const [newName, setNewName] = useState('');
  const [newNiche, setNewNiche] = useState('Gia dụng & Decor');
  const [testingTg, setTestingTg] = useState(false);
  const [checkingServer, setCheckingServer] = useState(false);

  const handleCreateChannel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHandle.trim()) return;
    const handle = newHandle.trim().startsWith('@')
      ? newHandle.trim()
      : `@${newHandle.trim()}`;
    onAddChannel({
      id: `ch-${Date.now()}`,
      handle,
      name: newName.trim() || handle,
      niche: newNiche.trim() || 'Đa ngành',
      dailyTarget: 6,
    });
    setNewHandle('');
    setNewName('');
    onNotify(`Đã thêm kênh ${handle} vào kho quản lý!`);
  };

  const handleTestTelegram = async () => {
    setTestingTg(true);
    try {
      const ok = await sendTelegramProgress(
        settings,
        '✅ <b>AffStudio AI</b> kết nối thành công! Báo cáo tiến độ render hàng loạt sẽ gửi về đây.'
      );
      onNotify(
        ok
          ? 'Đã gửi tin nhắn thử nghiệm tới Telegram thành công!'
          : 'Không gửi được Telegram — hãy kiểm tra lại Bot Token và Chat ID.'
      );
    } finally {
      setTestingTg(false);
    }
  };

  const handleCheckBackend = async () => {
    setCheckingServer(true);
    try {
      await onRefreshHealth();
    } finally {
      setCheckingServer(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onImportBackup(text);
    e.target.value = '';
  };

  const shortcutEndpoint = `${
    settings.backendUrl.trim().replace(/\/+$/, '') || window.location.origin
  }/api/intake/shortcut`;

  return (
    <section aria-label="Trạm 4: Kho Kênh và Cài Đặt Hệ Thống">
      <div className="station-header-row">
        <div>
          <h1 className="page-h1">Trạm 4 · Quản Lý Kênh TikTok & Cài Đặt Kết Nối</h1>
          <p className="page-desc">
            Theo dõi video chờ gắn giỏ hàng từng kênh, cấu hình Gemini API miễn phí (không cần thẻ), Backend FFmpeg/Edge-TTS và Telegram.
          </p>
        </div>
        <div className="row">
          <button className="btn btn-sm" onClick={onExportBackup}>
            <Download size={14} />
            Sao lưu JSON
          </button>
          <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
            <Upload size={14} />
            Khôi phục JSON
            <input
              type="file"
              accept="application/json"
              onChange={handleImportFile}
              style={{ display: 'none' }}
            />
          </label>
        </div>
      </div>

      <div className="settings-grid">
        {/* Left: Channel Warehouse */}
        <div className="col" style={{ gap: 14 }}>
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Kho kênh TikTok chờ đăng ({channels.length})</h2>
              <span className="tag tag-emerald">An toàn · Không nuôi phone lách luật</span>
            </div>
            <div className="panel-body col" style={{ gap: 12 }}>
              <form className="col" style={{ gap: 8 }} onSubmit={handleCreateChannel}>
                <div className="grid-2">
                  <input
                    className="input"
                    placeholder="@tenkenh.tiktok"
                    value={newHandle}
                    onChange={(e) => setNewHandle(e.target.value)}
                  />
                  <input
                    className="input"
                    placeholder="Ngành hàng (VD: Gia dụng)"
                    value={newNiche}
                    onChange={(e) => setNewNiche(e.target.value)}
                  />
                </div>
                <div className="row">
                  <input
                    className="input"
                    placeholder="Tên gợi nhớ của kênh"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-sm">
                    <Plus size={14} />
                    Thêm kênh
                  </button>
                </div>
              </form>

              <div className="col" style={{ gap: 10 }}>
                {channels.map((ch) => {
                  const chJobs = jobs.filter((j) => j.channelId === ch.id);
                  const readyCount = chJobs.filter((j) => j.status === 'done' && !j.posted).length;
                  const postedCount = chJobs.filter((j) => j.posted).length;
                  return (
                    <div key={ch.id} className="channel-card">
                      <div className="row-between">
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 14 }}>{ch.handle}</div>
                          <div className="small-muted">
                            {ch.name} · {ch.niche}
                          </div>
                        </div>
                        <div className="row">
                          <span className="tag tag-emerald mono">{readyCount} sẵn sàng</span>
                          <span className="tag mono">{postedCount} đã đăng</span>
                          {channels.length > 1 && (
                            <button
                              className="btn btn-ghost btn-xs"
                              onClick={() => onDeleteChannel(ch.id)}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>

                      {chJobs.length > 0 && (
                        <div className="col" style={{ gap: 6, marginTop: 4 }}>
                          {chJobs.slice(0, 4).map((j) => (
                            <div
                              key={j.id}
                              className="row-between"
                              style={{
                                fontSize: 12,
                                padding: '6px 9px',
                                background: 'var(--bg-canvas)',
                                borderRadius: 8,
                              }}
                            >
                              <span
                                title={`${j.productName} (${j.variantLabel})`}
                                style={{
                                  textDecoration: j.posted ? 'line-through' : 'none',
                                  color: j.posted ? 'var(--ink-muted)' : 'var(--ink-primary)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  minWidth: 0,
                                  flex: 1,
                                }}
                              >
                                {j.productName} · {j.variantLabel.split('·')[0].trim()}
                              </span>
                              <button
                                className="btn btn-xs"
                                onClick={() => onToggleJobPosted(j.id)}
                              >
                                <CheckCircle2 size={12} />
                                {j.posted ? 'Đã đăng' : 'Đánh dấu đã đăng'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* iOS Shortcut Integration Guide (mirrors user's video workflow!) */}
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Smartphone size={15} />
                Lưu nhanh sản phẩm từ iPhone (iOS Shortcut Webhook)
              </h2>
            </div>
            <div className="panel-body col" style={{ gap: 8 }}>
              <p className="muted" style={{ margin: 0 }}>
                Giống thao tác chia sẻ link TikTok trên iPhone trong video mẫu: tạo Shortcut gửi POST JSON về endpoint bên dưới (khi chạy Backend trên Render hoặc máy nhà) để sản phẩm tự rơi vào Trạm 1:
              </p>
              <pre className="code-block">{`POST ${shortcutEndpoint}
Content-Type: application/json

{
  "name": "Miếng Lưới Cắm Hoa",
  "tiktokProductId": "1738152826915096409",
  "price": 13000,
  "commissionPct": 22,
  "refVideoUrl": "https://vt.tiktok.com/ZSs3BkLKA/"
}`}</pre>
            </div>
          </div>
        </div>

        {/* Right: Free API Keys, Backend FFmpeg/Edge-TTS & Telegram Settings */}
        <div className="col" style={{ gap: 14 }}>
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <KeyRound size={15} color="#e5422c" />
                Gemini & Veo API (Miễn phí không cần thẻ)
              </h2>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-xs"
                style={{ textDecoration: 'none' }}
              >
                Lấy Key miễn phí ↗
              </a>
            </div>
            <div className="panel-body col" style={{ gap: 11 }}>
              <p className="small-muted" style={{ margin: 0 }}>
                API key chỉ lưu cục bộ trên trình duyệt của bạn, gọi trực tiếp Google AI Studio (Free Tier miễn phí viết hàng trăm kịch bản/ngày, không yêu cầu thẻ tín dụng).
              </p>
              <div className="field">
                <label className="field-label" htmlFor="set-gemini-key">
                  Google AI Studio API Key
                </label>
                <input
                  id="set-gemini-key"
                  type="password"
                  className="input mono"
                  placeholder="AIzaSy..."
                  value={settings.geminiApiKey}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, geminiApiKey: e.target.value })
                  }
                />
              </div>
              <div className="grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="set-gemini-model">
                    Model viết kịch bản
                  </label>
                  <input
                    id="set-gemini-model"
                    className="input mono"
                    value={settings.geminiModel}
                    onChange={(e) =>
                      onChangeSettings({ ...settings, geminiModel: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="set-veo-model">
                    Model Veo AI (tùy chọn)
                  </label>
                  <input
                    id="set-veo-model"
                    className="input mono"
                    value={settings.veoModel}
                    onChange={(e) =>
                      onChangeSettings({ ...settings, veoModel: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Server size={15} />
                Backend FFmpeg & Giọng Việt Edge-TTS
              </h2>
              <span className={`tag ${backendHealth.online ? 'tag-emerald' : 'tag-amber'}`}>
                {backendHealth.online ? 'Đã kết nối' : 'Đang chạy Thuần Web'}
              </span>
            </div>
            <div className="panel-body col" style={{ gap: 10 }}>
              <p className="small-muted" style={{ margin: 0 }}>
                Để trống nếu dùng bản Thuần Web trên Vercel/Cloudflare Pages (render GPU 0đ ngay trên trình duyệt). Điền URL server Render Free hoặc máy cá nhân (<code>http://localhost:8787</code>) để bật giọng đọc Neural tiếng Việt miễn phí & xuất MP4 H.264 bằng FFmpeg.
              </p>
              <div className="row">
                <input
                  id="set-backend-url"
                  className="input mono"
                  placeholder="https://your-affstudio.onrender.com (hoặc để trống)"
                  value={settings.backendUrl}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, backendUrl: e.target.value })
                  }
                />
                <button
                  className="btn btn-sm"
                  disabled={checkingServer}
                  onClick={handleCheckBackend}
                >
                  <RefreshCw size={13} />
                  Kiểm tra
                </button>
              </div>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <span className={`tag ${backendHealth.edgeTts ? 'tag-emerald' : ''}`}>
                  Edge-TTS Tiếng Việt: {backendHealth.edgeTts ? 'Sẵn sàng' : 'Chế độ trình duyệt'}
                </span>
                <span className={`tag ${backendHealth.ffmpeg ? 'tag-emerald' : ''}`}>
                  FFmpeg MP4: {backendHealth.ffmpeg ? 'Sẵn sàng' : 'Xuất GPU trình duyệt'}
                </span>
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Send size={15} />
                Báo cáo tiến độ qua Bot Telegram (Tùy chọn)
              </h2>
            </div>
            <div className="panel-body col" style={{ gap: 10 }}>
              <div className="grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="set-tg-token">
                    Telegram Bot Token
                  </label>
                  <input
                    id="set-tg-token"
                    type="password"
                    className="input mono"
                    placeholder="123456:ABC..."
                    value={settings.telegramBotToken}
                    onChange={(e) =>
                      onChangeSettings({ ...settings, telegramBotToken: e.target.value })
                    }
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="set-tg-chat">
                    Telegram Chat ID
                  </label>
                  <input
                    id="set-tg-chat"
                    className="input mono"
                    placeholder="-100123456789"
                    value={settings.telegramChatId}
                    onChange={(e) =>
                      onChangeSettings({ ...settings, telegramChatId: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="row-between">
                <label className="row" style={{ fontSize: 12.5, fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={settings.autoNotifyTelegram}
                    onChange={(e) =>
                      onChangeSettings({
                        ...settings,
                        autoNotifyTelegram: e.target.checked,
                      })
                    }
                  />
                  Tự gửi báo cáo khi render xong lô hàng loạt
                </label>
                <button
                  className="btn btn-sm"
                  disabled={testingTg}
                  onClick={handleTestTelegram}
                >
                  Gửi tin thử
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
