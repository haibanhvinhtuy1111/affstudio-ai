import React, { useState } from 'react';
import {
  Sparkles,
  Plus,
  Upload,
  Wand2,
  Play,
  Copy,
  Trash2,
  Link2,
  FileSpreadsheet,
  Check,
  Layers,
} from 'lucide-react';
import type {
  AppSettings,
  CharacterPreset,
  ProductItem,
  ScriptVariant,
  TemplateId,
} from '../types/studio';
import {
  TEMPLATE_PRESETS,
  buildLocalScriptVariants,
  formatVnd,
} from '../data/presets';
import { generateScriptVariantsWithAI } from '../utils/aiClient';
import { fileToDataUrl } from '../utils/storage';

interface ProductsStationProps {
  products: ProductItem[];
  characters: CharacterPreset[];
  settings: AppSettings;
  selectedProductId: string;
  onSelectProduct: (id: string) => void;
  onAddProduct: (product: ProductItem) => void;
  onDeleteProduct: (id: string) => void;
  onOpenInStudio: (
    product: ProductItem,
    variant: ScriptVariant,
    templateId: TemplateId,
    characterId: string
  ) => void;
  onSendToBatch: (product: ProductItem, count: number) => void;
  onNotify: (msg: string) => void;
}

export const ProductsStation: React.FC<ProductsStationProps> = ({
  products,
  characters,
  settings,
  selectedProductId,
  onSelectProduct,
  onAddProduct,
  onDeleteProduct,
  onOpenInStudio,
  onSendToBatch,
  onNotify,
}) => {
  const selectedProduct =
    products.find((p) => p.id === selectedProductId) || products[0];

  const [showAddModal, setShowAddModal] = useState(false);
  const [refStyleNotes, setRefStyleNotes] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [variants, setVariants] = useState<ScriptVariant[]>(() =>
    selectedProduct ? buildLocalScriptVariants(selectedProduct) : []
  );
  const [variantSource, setVariantSource] = useState<'local' | 'gemini'>('local');
  const [chosenTemplate, setChosenTemplate] = useState<TemplateId>('taphoa-pip');
  const [chosenCharId, setChosenCharId] = useState<string>(characters[0]?.id || 'nv-taphoa');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New product form state
  const [formName, setFormName] = useState('');
  const [formTikTokId, setFormTikTokId] = useState('');
  const [formCategory, setFormCategory] = useState('Gia dụng & Decor');
  const [formPrice, setFormPrice] = useState('49000');
  const [formOriginalPrice, setFormOriginalPrice] = useState('89000');
  const [formComm, setFormComm] = useState('18');
  const [formRefUrl, setFormRefUrl] = useState('');
  const [formPoints, setFormPoints] = useState('');
  const [formImage, setFormImage] = useState('/demo/presenter_taphoa.jpg');
  const [formPipImage, setFormPipImage] = useState('/demo/product_vase_closeup.jpg');

  const handleSelectCard = (product: ProductItem) => {
    onSelectProduct(product.id);
    setVariants(buildLocalScriptVariants(product));
    setVariantSource('local');
  };

  const handleGenerateScripts = async () => {
    if (!selectedProduct) return;
    setIsGenerating(true);
    try {
      const res = await generateScriptVariantsWithAI(
        selectedProduct,
        settings,
        refStyleNotes
      );
      setVariants(res.variants);
      setVariantSource(res.source);
      onNotify(
        res.source === 'gemini'
          ? 'Đã tạo 3 biến thể kịch bản bằng Gemini AI!'
          : res.note || 'Đã sinh 3 biến thể kịch bản bán hàng (0đ).'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'main' | 'pip'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    if (target === 'main') {
      setFormImage(dataUrl);
      if (formPipImage.startsWith('/demo/')) setFormPipImage(dataUrl);
    } else {
      setFormPipImage(dataUrl);
    }
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    const newProd: ProductItem = {
      id: `sp-${Date.now()}`,
      name: formName.trim(),
      tiktokProductId: formTikTokId.trim() || String(Math.floor(1738000000000000000 + Math.random() * 999999999)),
      category: formCategory.trim() || 'Gia dụng',
      price: Math.max(1000, Number(formPrice) || 49000),
      originalPrice: Math.max(1000, Number(formOriginalPrice) || 89000),
      commissionPct: Math.max(1, Math.min(80, Number(formComm) || 15)),
      imageUrl: formImage,
      pipImageUrl: formPipImage || formImage,
      refVideoUrl: formRefUrl.trim() || undefined,
      sellingPoints: formPoints
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      createdAt: Date.now(),
    };
    if (newProd.sellingPoints.length === 0) {
      newProd.sellingPoints = [
        `Giải pháp gọn gàng, tiện dụng mỗi ngày với ${newProd.name}`,
        'Chất liệu bền đẹp, hoàn thiện chắc chắn dùng lâu dài',
        `Đang có deal trợ giá chỉ ${formatVnd(newProd.price)} tại giỏ hàng góc trái`,
      ];
    }
    onAddProduct(newProd);
    handleSelectCard(newProd);
    setShowAddModal(false);
    setFormName('');
    setFormTikTokId('');
    setFormRefUrl('');
    setFormPoints('');
    onNotify(`Đã thêm sản phẩm "${newProd.name}" vào kho!`);
  };

  const handleImportCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    let imported = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      if (!cols[0]) continue;
      const item: ProductItem = {
        id: `sp-csv-${Date.now()}-${i}`,
        name: cols[0],
        tiktokProductId: cols[1] || String(Date.now() + i),
        price: Number(cols[2]) || 49000,
        originalPrice: Number(cols[3]) || (Number(cols[2]) || 49000) * 1.5,
        commissionPct: Number(cols[4]) || 18,
        category: cols[5] || 'Gia dụng & Decor',
        imageUrl: '/demo/product_kitchen_rack.jpg',
        pipImageUrl: '/demo/product_kitchen_rack.jpg',
        sellingPoints: [
          cols[6] || `Ưu điểm nổi bật của ${cols[0]}`,
          'Chất lượng ổn định, tỷ lệ chuyển đổi cao trên TikTok Shop',
        ],
        createdAt: Date.now(),
      };
      onAddProduct(item);
      imported++;
    }
    e.target.value = '';
    onNotify(
      imported > 0
        ? `Đã nhập ${imported} sản phẩm từ CSV vào Trạm 1!`
        : 'File CSV cần có dòng tiêu đề và các cột: Tên SP, ID SP, Giá bán, Giá gốc, Hoa hồng %, Ngành hàng, Điểm bán hàng.'
    );
  };

  const copyText = (id: string, val: string) => {
    navigator.clipboard.writeText(val).catch(() => undefined);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <section aria-label="Trạm 1: Kho sản phẩm và kịch bản AI">
      <div className="station-header-row">
        <div>
          <h1 className="page-h1">Trạm 1 · Kho Sản Phẩm & Bóc Tách Kịch Bản</h1>
          <p className="page-desc">
            Quản lý danh sách sản phẩm Affiliate, phân tích phong cách video mẫu và tự sinh 3 biến thể kịch bản chốt đơn.
          </p>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <label className="btn" htmlFor="csv-import-input" style={{ cursor: 'pointer' }}>
            <FileSpreadsheet size={15} />
            Nhập CSV hàng loạt
            <input
              id="csv-import-input"
              type="file"
              accept=".csv,text/csv"
              onChange={handleImportCsv}
              style={{ display: 'none' }}
            />
          </label>
          <button
            id="btn-open-add-product"
            className="btn btn-primary"
            onClick={() => setShowAddModal(true)}
          >
            <Plus size={16} />
            Thêm sản phẩm mới
          </button>
        </div>
      </div>

      <div className="products-layout">
        {/* Left: Product Library Grid */}
        <div className="product-grid">
          {products.map((p) => {
            const isSelected = selectedProduct?.id === p.id;
            const estEarn = Math.round((p.price * p.commissionPct) / 100);
            return (
              <article
                key={p.id}
                className={`product-card ${isSelected ? 'selected' : ''}`}
                onClick={() => handleSelectCard(p)}
                style={{ cursor: 'pointer' }}
              >
                <div className="product-media-wrap">
                  <img src={p.imageUrl} alt={p.name} />
                  {p.pipImageUrl && p.pipImageUrl !== p.imageUrl && (
                    <img
                      src={p.pipImageUrl}
                      alt="Ảnh PiP sản phẩm"
                      className="product-pip-thumb"
                    />
                  )}
                  <span className="product-comm-pill">
                    HH {p.commissionPct}% · +{formatVnd(estEarn)}
                  </span>
                </div>
                <div className="product-body">
                  <div className="row-between">
                    <span className="tag">{p.category}</span>
                    {products.length > 1 && (
                      <button
                        className="btn btn-ghost btn-xs"
                        title="Xóa sản phẩm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteProduct(p.id);
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                  <h2 className="product-name">{p.name}</h2>
                  <div className="product-price-row">
                    <span className="price-now">{formatVnd(p.price)}</span>
                    {p.originalPrice > p.price && (
                      <span className="price-old">{formatVnd(p.originalPrice)}</span>
                    )}
                  </div>
                  <div className="row-between">
                    <span className="product-meta-line">ID: {p.tiktokProductId}</span>
                    <button
                      className="btn btn-ghost btn-xs"
                      onClick={(e) => {
                        e.stopPropagation();
                        copyText(p.id, p.tiktokProductId);
                      }}
                    >
                      {copiedId === p.id ? <Check size={12} /> : <Copy size={12} />}
                      {copiedId === p.id ? 'Đã chép' : 'Copy ID'}
                    </button>
                  </div>
                  <div className="product-actions">
                    <button
                      id={`btn-studio-${p.id}`}
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        const localVars = buildLocalScriptVariants(p);
                        onOpenInStudio(p, localVars[0], chosenTemplate, chosenCharId);
                      }}
                    >
                      <Play size={13} />
                      Dựng ngay
                    </button>
                    <button
                      id={`btn-batch-${p.id}`}
                      className="btn btn-sm"
                      title="Đẩy 3 biến thể sang hàng đợi render hàng loạt"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSendToBatch(p, 3);
                      }}
                    >
                      <Layers size={13} />
                      +3 Biến thể
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Right: AI Script & Reference Video Breakdown Panel */}
        {selectedProduct && (
          <aside className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Wand2 size={16} color="#e5422c" />
                AI Bóc Tách & Kịch Bản Đa Biến Thể
              </h2>
              <span className={`tag ${variantSource === 'gemini' ? 'tag-emerald' : 'tag-amber'}`}>
                {variantSource === 'gemini' ? 'Gemini AI' : 'Công thức 0đ'}
              </span>
            </div>

            <div className="panel-body col" style={{ gap: 14 }}>
              <div>
                <div className="small-muted">Sản phẩm đang chọn</div>
                <div style={{ fontWeight: 700, fontSize: 15, marginTop: 2 }}>
                  {selectedProduct.name}
                </div>
                {selectedProduct.refVideoUrl && (
                  <div className="row small-muted" style={{ marginTop: 4 }}>
                    <Link2 size={12} />
                    <span>Video mẫu: {selectedProduct.refVideoUrl}</span>
                  </div>
                )}
              </div>

              <div className="grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="intake-template-select">
                    Template mặc định
                  </label>
                  <select
                    id="intake-template-select"
                    className="select"
                    value={chosenTemplate}
                    onChange={(e) => setChosenTemplate(e.target.value as TemplateId)}
                  >
                    {TEMPLATE_PRESETS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="intake-char-select">
                    Nhân vật dẫn
                  </label>
                  <select
                    id="intake-char-select"
                    className="select"
                    value={chosenCharId}
                    onChange={(e) => setChosenCharId(e.target.value)}
                  >
                    {characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="ref-style-notes">
                  Phong cách / ghi chú bóc tách video mẫu (tùy chọn)
                </label>
                <textarea
                  id="ref-style-notes"
                  className="textarea"
                  style={{ minHeight: 58 }}
                  placeholder="Ví dụ: Giọng thân thiện kiểu chủ tiệm tạp hóa, nhấn mạnh giá chỉ 13k, chốt đơn gấp ở 4 giây cuối..."
                  value={refStyleNotes}
                  onChange={(e) => setRefStyleNotes(e.target.value)}
                />
              </div>

              <button
                id="btn-generate-ai-scripts"
                className="btn btn-dark btn-full"
                onClick={handleGenerateScripts}
                disabled={isGenerating}
              >
                <Sparkles size={15} />
                {isGenerating
                  ? 'Đang phân tích & viết 3 kịch bản...'
                  : settings.geminiApiKey
                    ? 'Tạo 3 biến thể mới bằng Gemini AI'
                    : 'Sinh lại 3 biến thể công thức chốt đơn (0đ)'}
              </button>

              <div className="divider" />

              <div className="col" style={{ gap: 10 }}>
                {variants.map((v, idx) => (
                  <div
                    key={v.id || idx}
                    style={{
                      border: '1px solid var(--line-subtle)',
                      borderRadius: 12,
                      padding: 12,
                      background: 'var(--bg-canvas)',
                    }}
                  >
                    <div className="row-between" style={{ marginBottom: 6 }}>
                      <span style={{ fontWeight: 700, fontSize: 13 }}>
                        #{idx + 1} · {v.angle}
                      </span>
                      <span className="tag mono">
                        {v.scenes.reduce((s, sc) => s + sc.durationSec, 0).toFixed(0)}s · {v.scenes.length} cảnh
                      </span>
                    </div>
                    <p
                      style={{
                        margin: '0 0 8px',
                        fontSize: 12.5,
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      <strong>Hook:</strong> “{v.hookLine}”
                    </p>
                    <div className="row-between">
                      <span className="small-muted">
                        {v.hashtags.slice(0, 3).join(' ')}
                      </span>
                      <button
                        id={`btn-use-variant-${idx}`}
                        className="btn btn-primary btn-xs"
                        onClick={() =>
                          onOpenInStudio(selectedProduct, v, chosenTemplate, chosenCharId)
                        }
                      >
                        <Play size={12} />
                        Đưa vào Studio
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Add Product Modal */}
      {showAddModal && (
        <div
          className="modal-backdrop"
          onClick={() => setShowAddModal(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-product-title"
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <h2 id="add-product-title" className="panel-title">
                Thêm sản phẩm Affiliate mới
              </h2>
              <button className="btn btn-ghost btn-sm" onClick={() => setShowAddModal(false)}>
                Đóng
              </button>
            </div>
            <form className="panel-body col" onSubmit={handleCreateProduct}>
              <div className="field">
                <label className="field-label" htmlFor="p-name">
                  Tên sản phẩm *
                </label>
                <input
                  id="p-name"
                  className="input"
                  required
                  placeholder="Ví dụ: Máy xay tỏi ớt mini cầm tay sạc USB"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                />
              </div>

              <div className="grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="p-id">
                    ID sản phẩm TikTok Shop
                  </label>
                  <input
                    id="p-id"
                    className="input mono"
                    placeholder="1738152826915096409"
                    value={formTikTokId}
                    onChange={(e) => setFormTikTokId(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="p-cat">
                    Ngành hàng
                  </label>
                  <input
                    id="p-cat"
                    className="input"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid-2" style={{ gridTemplateColumns: '1fr 1fr 0.8fr' }}>
                <div className="field">
                  <label className="field-label" htmlFor="p-price">
                    Giá deal (VNĐ)
                  </label>
                  <input
                    id="p-price"
                    type="number"
                    className="input mono"
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="p-orig">
                    Giá gốc (VNĐ)
                  </label>
                  <input
                    id="p-orig"
                    type="number"
                    className="input mono"
                    value={formOriginalPrice}
                    onChange={(e) => setFormOriginalPrice(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="p-comm">
                    Hoa hồng (%)
                  </label>
                  <input
                    id="p-comm"
                    type="number"
                    className="input mono"
                    value={formComm}
                    onChange={(e) => setFormComm(e.target.value)}
                  />
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="p-ref">
                  Link video mẫu tham khảo (TikTok / Facebook)
                </label>
                <input
                  id="p-ref"
                  className="input"
                  placeholder="https://vt.tiktok.com/..."
                  value={formRefUrl}
                  onChange={(e) => setFormRefUrl(e.target.value)}
                />
              </div>

              <div className="grid-2">
                <div className="field">
                  <span className="field-label">Ảnh/khung chính</span>
                  <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={14} />
                    Tải ảnh chính
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadImage(e, 'main')}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>
                <div className="field">
                  <span className="field-label">Ảnh khung PiP cận cảnh</span>
                  <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={14} />
                    Tải ảnh PiP
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadImage(e, 'pip')}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="p-points">
                  Điểm bán hàng chính (mỗi dòng 1 ý)
                </label>
                <textarea
                  id="p-points"
                  className="textarea"
                  placeholder={"Xay nhuyễn tỏi ớt trong 5 giây không cay mắt\nLưỡi dao inox 304 dễ rửa sạch\nPin sạc 1 lần dùng cả tháng"}
                  value={formPoints}
                  onChange={(e) => setFormPoints(e.target.value)}
                />
              </div>

              <div className="row" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setShowAddModal(false)}
                >
                  Hủy
                </button>
                <button id="btn-confirm-add-product" type="submit" className="btn btn-primary">
                  Lưu sản phẩm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
