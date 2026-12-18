import type {
  AppSettings,
  ChannelItem,
  CharacterPreset,
  ProductItem,
  ScriptVariant,
  StudioProject,
  SubtitleStyleId,
  TemplateId,
} from '../types/studio';

export const DEFAULT_SETTINGS: AppSettings = {
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  veoModel: 'veo-3.0-fast-generate-001',
  backendUrl: '',
  telegramBotToken: '',
  telegramChatId: '',
  autoNotifyTelegram: false,
  defaultVoice: 'vi-VN-HoaiMyNeural',
};

export const DEMO_CHARACTERS: CharacterPreset[] = [
  {
    id: 'nv-taphoa',
    name: 'NV1 — Minh Thư',
    role: 'Chủ tiệm tạp hóa gần gũi',
    avatarUrl: '/demo/presenter_taphoa.jpg',
    stylePrompt:
      'Young friendly Vietnamese woman in a tidy neighborhood convenience store wearing a black-and-white gingham shirt, holding and demonstrating the product naturally in warm daylight, 9:16 vertical UGC',
  },
  {
    id: 'nv-beauty',
    name: 'NV2 — Khánh Linh',
    role: 'Review làm đẹp & chăm da',
    avatarUrl: '/demo/presenter_beauty.jpg',
    stylePrompt:
      'Glowing young Vietnamese woman in a minimalist sunlit bedroom wearing a soft cream knit top, natural beauty creator demonstrating skincare product clearly to camera, 9:16 vertical UGC',
  },
  {
    id: 'nv-studio',
    name: 'NV3 — Cận Cảnh SP',
    role: 'Không mặt / tập trung sản phẩm',
    avatarUrl: '/demo/product_kitchen_rack.jpg',
    stylePrompt:
      'Clean overhead studio tabletop product demo with bright morning window light, crisp hands-on showcase, high-conversion TikTok Shop commercial framing, 9:16 vertical',
  },
];

export const DEMO_PRODUCTS: ProductItem[] = [
  {
    id: 'sp-luoi-cam-hoa',
    name: 'Miếng Lưới Cắm Hoa Giữ Dáng Lọ Thủy Tinh',
    tiktokProductId: '1738152826915096409',
    category: 'Gia dụng & Decor',
    price: 13000,
    originalPrice: 29000,
    commissionPct: 22,
    imageUrl: '/demo/presenter_taphoa.jpg',
    pipImageUrl: '/demo/product_vase_closeup.jpg',
    refVideoUrl: 'https://vt.tiktok.com/ZSs3BkLKA/',
    sellingPoints: [
      'Đặt lên miệng bình là cắm hoa đứng form ngay, không cần xốp hay băng dính',
      'Thép không gỉ sáng bóng, tái sử dụng quanh năm cực tiết kiệm',
      'Vừa nhiều cỡ miệng bình phổ biến 10cm – 15cm, giá chỉ 13k quá hời',
    ],
    notes: 'Sản phẩm win tỷ lệ chuyển đổi cao, phù hợp phong cách Tạp Hóa PiP.',
    createdAt: Date.now() - 86400000 * 2,
  },
  {
    id: 'sp-ke-gia-vi',
    name: 'Kệ Gia Vị Xoay 360° Thép Sơn Tĩnh Điện 2 Tầng',
    tiktokProductId: '1739204518293041122',
    category: 'Nhà bếp thông minh',
    price: 149000,
    originalPrice: 245000,
    commissionPct: 15,
    imageUrl: '/demo/product_kitchen_rack.jpg',
    pipImageUrl: '/demo/product_kitchen_rack.jpg',
    sellingPoints: [
      'Xoay 360 độ siêu êm, lấy lọ gia vị tận góc trong chỉ 1 giây',
      'Chịu tải tới 25kg, thép carbon sơn tĩnh điện chống gỉ tuyệt đối',
      'Tiết kiệm 70% diện tích bàn bếp, nhìn gọn sang như bếp mẫu',
    ],
    notes: 'Rất hợp template Split-Screen So Sánh hoặc Flash Sale.',
    createdAt: Date.now() - 86400000,
  },
  {
    id: 'sp-serum-collagen',
    name: 'Serum Vitamin C + Collagen Sáng Da Mờ Thâm 30ml',
    tiktokProductId: '1739881204912308811',
    category: 'Làm đẹp & Chăm da',
    price: 189000,
    originalPrice: 320000,
    commissionPct: 20,
    imageUrl: '/demo/presenter_beauty.jpg',
    pipImageUrl: '/demo/product_serum_closeup.jpg',
    sellingPoints: [
      'Kết cấu thấm nhanh 5 giây, không bết dính dưới lớp kem chống nắng',
      'Hỗ trợ đều màu da, giảm vết thâm mụn rõ sau 2 tuần dùng đều',
      'Tặng kèm mini toner khi chốt đơn trong giỏ hàng góc trái hôm nay',
    ],
    notes: 'Hợp nhân vật NV2 — Khánh Linh + Template Review Chân Thực.',
    createdAt: Date.now() - 3600000 * 6,
  },
];

export const DEMO_CHANNELS: ChannelItem[] = [
  {
    id: 'ch-1',
    handle: '@taphoa.nhameo99',
    name: 'Tạp Hóa Nhà Mèo — Đồ Hay Giá Rẻ',
    niche: 'Gia dụng & Decor',
    dailyTarget: 10,
  },
  {
    id: 'ch-2',
    handle: '@bepgon.nhasang',
    name: 'Bếp Gọn Nhà Sang Official',
    niche: 'Nhà bếp thông minh',
    dailyTarget: 8,
  },
  {
    id: 'ch-3',
    handle: '@goclamdep.khanhlinh',
    name: 'Góc Làm Đẹp Khánh Linh',
    niche: 'Làm đẹp & Chăm da',
    dailyTarget: 6,
  },
];

export interface TemplateMeta {
  id: TemplateId;
  name: string;
  shortTag: string;
  description: string;
  bestFor: string;
}

export const TEMPLATE_PRESETS: TemplateMeta[] = [
  {
    id: 'taphoa-pip',
    name: 'Tạp Hóa PiP Pro',
    shortTag: 'Chuẩn clip mẫu',
    description:
      'Nhân vật cầm sản phẩm toàn màn hình + khung PiP góc trên trái bo góc đổ bóng mượt + thẻ giá chốt đơn.',
    bestFor: 'Gia dụng giá rẻ, chốt đơn nhanh',
  },
  {
    id: 'split-compare',
    name: 'Split-Screen So Sánh',
    shortTag: 'Giữ chân 3s đầu',
    description:
      'Chia khung so sánh trực quan cận cảnh sản phẩm & kết quả thực tế với đường phân cách động.',
    bestFor: 'Nhà bếp, dọn dẹp, trước & sau',
  },
  {
    id: 'flash-editorial',
    name: 'Flash Sale Cao Cấp',
    shortTag: 'Chuyển đổi cao',
    description:
      'Bố cục thương mại sắc nét, hiệu ứng zoom Ken Burns mượt, thanh ưu đãi và nhãn giảm giá nổi bật.',
    bestFor: 'Sản phẩm không cần lộ mặt',
  },
  {
    id: 'ugc-review',
    name: 'Review UGC Tự Nhiên',
    shortTag: 'Độ tin cậy cao',
    description:
      'Khung review đời thực tối giản, thanh tiêu đề câu hỏi gây tò mò, phụ đề mềm mượt và thẻ giỏ hàng.',
    bestFor: 'Mỹ phẩm, TPCN, thời trang',
  },
  {
    id: 'hybrid-veo',
    name: 'Hybrid AI Hook (Veo)',
    shortTag: 'Cảnh AI + SP thật',
    description:
      'Cảnh mở đầu 5s tạo bằng Veo AI hút mắt, chuyển cảnh mượt sang ảnh/clip sản phẩm thật + PiP để tiết kiệm 80% chi phí.',
    bestFor: 'Tối ưu view lẫn chi phí scale',
  },
];

export interface SubtitleStyleMeta {
  id: SubtitleStyleId;
  name: string;
  previewBg: string;
  previewText: string;
  previewHighlight: string;
}

export const SUBTITLE_STYLES: SubtitleStyleMeta[] = [
  {
    id: 'tiktok-gold',
    name: 'TikTok Vàng Nổi Bật',
    previewBg: '#18181B',
    previewText: '#FFFFFF',
    previewHighlight: '#FACC15',
  },
  {
    id: 'editorial-pill',
    name: 'Thẻ Trắng Đỏ Sắc Nét',
    previewBg: '#FFFFFF',
    previewText: '#18181B',
    previewHighlight: '#E8432E',
  },
  {
    id: 'glass-clean',
    name: 'Kính Mờ Tối Giản',
    previewBg: 'rgba(17,18,20,0.78)',
    previewText: '#F8FAFC',
    previewHighlight: '#34D399',
  },
  {
    id: 'coral-pop',
    name: 'San Hô Chốt Sale',
    previewBg: '#E8432E',
    previewText: '#FFFFFF',
    previewHighlight: '#FEF08A',
  },
];

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

export function buildLocalScriptVariants(product: ProductItem): ScriptVariant[] {
  const p1 = product.sellingPoints[0] || `Giải quyết gọn gàng vấn đề hằng ngày với ${product.name}`;
  const p2 = product.sellingPoints[1] || 'Thiết kế chắc chắn, dùng bền quanh năm cực kỳ tiện lợi';
  const p3 = product.sellingPoints[2] || `Giá đang trợ giá chỉ còn ${formatVnd(product.price)}`;
  const priceStr = formatVnd(product.price);
  const origStr = formatVnd(product.originalPrice);

  return [
    {
      id: 'var-taphoa',
      angle: 'Tò mò thực tế (Style Tạp Hóa)',
      hookLine: `Ủa có thật món ${priceStr} này giúp xử lý gọn trong 5 giây không mấy bà?`,
      caption: `Phát hiện chân ái mới: ${product.name} đang trợ giá chỉ ${priceStr} (gốc ${origStr}). Ai hay gặp cảnh loay hoay thì bấm giỏ hàng góc trái săn liền kẻo hết deal nha!`,
      hashtags: ['#reviewthat', '#giadungthongminh', '#tiktokshop', '#affiliate', '#sandeal'],
      scenes: [
        {
          role: 'hook',
          label: 'Cảnh 1 · Hook 3s đầu',
          durationSec: 4.5,
          narration: `Mấy bà ơi, chỉ ${priceStr} mà giải quyết gọn bâng nỗi khổ bấy lâu nay tin được không?`,
          badgeText: 'SỰ THẬT BẤT NGỜ',
          veoPrompt: `9:16 vertical UGC shot of a friendly Vietnamese shop owner smiling and holding up ${product.name}, energetic opening hook gesture, warm bright daylight`,
        },
        {
          role: 'demo',
          label: 'Cảnh 2 · Demo thực tế',
          durationSec: 5.5,
          narration: `Nhìn cận cảnh nè: ${p1}. Dùng lần đầu là mê liền luôn á!`,
          badgeText: 'KẾT QUẢ THỰC TẾ',
        },
        {
          role: 'proof',
          label: 'Cảnh 3 · Điểm ăn tiền',
          durationSec: 5,
          narration: `Điểm mình ưng nhất là ${p2}. So với mấy loại rẻ tiền ngoài chợ khác hẳn một trời một vực.`,
          badgeText: 'ĐÁNG ĐỒNG TIỀN',
        },
        {
          role: 'cta',
          label: 'Cảnh 4 · Chốt đơn CTA',
          durationSec: 4,
          narration: `Giá gốc ${origStr} nay shop trợ giá còn đúng ${priceStr}. Mình gắn giỏ hàng góc trái bên dưới, bấm ngay kẻo hết mã nha!`,
          badgeText: `CHỈ ${priceStr}`,
        },
      ],
    },
    {
      id: 'var-painpoint',
      angle: 'Đánh trúng nỗi đau (Chuyển đổi cao)',
      hookLine: `Đừng mua ${product.name} nếu bạn chưa xem hết 15 giây này!`,
      caption: `Tiết kiệm khối thời gian và tiền bạc nhờ ${product.name}. Đang có ưu đãi chỉ ${priceStr} ở giỏ hàng góc trái!`,
      hashtags: ['#gocnhadep', '#meovatcuocsong', '#tiktokmademebuyit', '#reviewcotam'],
      scenes: [
        {
          role: 'hook',
          label: 'Cảnh 1 · Cảnh báo Hook',
          durationSec: 4,
          narration: `Khoan đã! Trước khi tốn tiền mua đồ đắt đỏ, xem thử món ${priceStr} này trước nha.`,
          badgeText: 'KHOAN HÃY MUA',
          veoPrompt: `9:16 vertical close-up reaction of a Vietnamese creator raising a hand playfully toward camera then revealing ${product.name}, crisp natural studio light`,
        },
        {
          role: 'demo',
          label: 'Cảnh 2 · Giải pháp ngay',
          durationSec: 5.5,
          narration: `Thay vì loay hoay mãi không xong, chỉ cần em này: ${p1}.`,
          badgeText: 'GỌN TRONG 1 NỐT NHẠC',
        },
        {
          role: 'proof',
          label: 'Cảnh 3 · Chứng minh chất lượng',
          durationSec: 4.5,
          narration: `Cầm lên cực kỳ chắc tay. ${p3}. Hàng nghìn lượt bán 4.9 sao không phải tự nhiên đâu.`,
          badgeText: '4.9★ ĐÁNH GIÁ THẬT',
        },
        {
          role: 'cta',
          label: 'Cảnh 4 · Khẩn cấp ưu đãi',
          durationSec: 4,
          narration: `Deal ${priceStr} sắp hết lượt trợ giá rồi, nhấn giỏ hàng góc trái chốt ngay một bộ dùng thử nha!`,
          badgeText: 'SĂN DEAL NGAY',
        },
      ],
    },
    {
      id: 'var-fastdeal',
      angle: 'Flash Sale nhanh gọn (15 giây)',
      hookLine: `Săn được deal ${priceStr} này đúng là lãi to luôn mọi người ơi!`,
      caption: `Deal hời nhất tuần: ${product.name} giảm từ ${origStr} xuống ${priceStr}. Link chính hãng ngay giỏ hàng góc trái!`,
      hashtags: ['#flashsale', '#sandealtiktok', '#hangtotgiare', '#xuhuong'],
      scenes: [
        {
          role: 'hook',
          label: 'Cảnh 1 · Mở deal sốc',
          durationSec: 3.5,
          narration: `Không đùa đâu, từ ${origStr} mà hôm nay tụt còn ${priceStr} cho em ${product.name} này!`,
          badgeText: `GIẢM SỐC ${Math.max(10, Math.round((1 - product.price / Math.max(product.originalPrice, product.price)) * 100))}%`,
        },
        {
          role: 'demo',
          label: 'Cảnh 2 · Ưu điểm nhanh',
          durationSec: 5,
          narration: `${p1}. Lại còn ${p2}, mua một lần dùng mãi luôn.`,
          badgeText: 'CHẤT LƯỢNG CAO',
        },
        {
          role: 'cta',
          label: 'Cảnh 3 · Chốt gấp',
          durationSec: 3.5,
          narration: `Nhanh tay bấm giỏ hàng góc trái trước khi shop quay về giá cũ nhé cả nhà!`,
          badgeText: 'GIỎ HÀNG GÓC TRÁI ↓',
        },
      ],
    },
  ];
}

export function createProjectFromProduct(
  product: ProductItem,
  character: CharacterPreset = DEMO_CHARACTERS[0],
  templateId: TemplateId = 'taphoa-pip',
  variantIndex = 0
): StudioProject {
  const variants = buildLocalScriptVariants(product);
  const chosen = variants[variantIndex % variants.length];

  return {
    id: `proj-${product.id}-${Date.now()}`,
    name: `${product.name.slice(0, 34)} · ${chosen.angle.split('(')[0].trim()}`,
    productId: product.id,
    characterId: character.id,
    templateId,
    renderMode: templateId === 'hybrid-veo' ? 'hybrid-ai' : 'economy',
    aspectRatio: '9:16',
    fps: 30,
    showPriceCard: true,
    showSafeZone: false,
    topBannerText: 'Kết quả thực tế',
    ctaText: `Chốt ngay ${formatVnd(product.price)} · Giỏ hàng góc trái`,
    pip: {
      enabled: templateId === 'taphoa-pip' || templateId === 'hybrid-veo' || templateId === 'ugc-review',
      position: 'top-left',
      scale: 0.34,
      label: 'Kết quả thực tế',
      mediaUrl: product.pipImageUrl || product.imageUrl,
      showFrameGlow: true,
    },
    subtitles: {
      enabled: true,
      style: templateId === 'flash-editorial' ? 'coral-pop' : 'tiktok-gold',
      fontSize: 50,
      yPositionPct: 0.72,
      maxWordsPerChunk: 5,
    },
    audio: {
      voiceId: 'vi-VN-HoaiMyNeural',
      speechRate: 1.08,
      bgMusic: 'upbeat-shop',
      voiceVolume: 1,
      musicVolume: 0.24,
      autoDucking: true,
    },
    scenes: chosen.scenes.map((sc, idx) => ({
      id: `sc-${idx + 1}-${Date.now()}`,
      role: sc.role,
      label: sc.label,
      durationSec: sc.durationSec,
      narration: sc.narration,
      mediaUrl:
        idx === 0 || idx === 3
          ? character.avatarUrl || product.imageUrl
          : product.pipImageUrl || product.imageUrl,
      mediaType: 'image',
      motion: idx % 2 === 0 ? 'ken-burns-in' : 'ken-burns-out',
      transition: idx === 0 ? 'fade' : idx === 1 ? 'zoom' : 'slide',
      useVeoAi: templateId === 'hybrid-veo' && idx === 0,
      veoPrompt: sc.veoPrompt,
      badgeText: sc.badgeText,
    })),
    caption: chosen.caption,
    hashtags: chosen.hashtags,
    updatedAt: Date.now(),
  };
}

export function estimateProjectCostVnd(project: StudioProject, usesGeminiScript: boolean): {
  scriptVnd: number;
  ttsVnd: number;
  veoVnd: number;
  renderVnd: number;
  totalVnd: number;
  fullAiBenchmarkVnd: number;
} {
  const scriptVnd = usesGeminiScript ? 45 : 0;
  const ttsVnd = 0; // Edge-TTS / Browser TTS is 100% free
  const veoScenes = project.renderMode === 'hybrid-ai' ? project.scenes.filter((s) => s.useVeoAi) : [];
  const veoSeconds = veoScenes.reduce((acc, s) => acc + Math.min(8, Math.max(4, s.durationSec)), 0);
  const veoVnd = Math.round(veoSeconds * 1650); // ~0.065 USD/sec Veo Fast approx
  const renderVnd = 0; // Browser GPU Canvas or local/free FFmpeg
  const totalVnd = scriptVnd + ttsVnd + veoVnd + renderVnd;
  const totalSec = project.scenes.reduce((a, s) => a + s.durationSec, 0);
  const fullAiBenchmarkVnd = Math.round(totalSec * 2500);
  return { scriptVnd, ttsVnd, veoVnd, renderVnd, totalVnd, fullAiBenchmarkVnd };
}
