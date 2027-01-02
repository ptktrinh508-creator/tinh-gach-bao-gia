/**
 * Dữ liệu chuẩn hóa từ 2 file Google Drive:
 *  1) BẢNG GIÁ VINH HIỀN.xlsx (Tong hop vat tu)
 *  2) quy doi m2.xlsx (Data, Quy đổi m2, Trang tính1)
 *
 * Dùng cú pháp classic script (window.TileAppData) để mở được trực tiếp
 * qua file:// (double-click index.html) lẫn qua HTTP server.
 */

(function (global) {
  'use strict';

  const GROUPS = {
    gach: {
      id: 'gach',
      roman: 'I',
      name: 'Nhóm Gạch ốp lát, Đá & Thẻ gỗ',
      shortName: 'Gạch, Đá & Thẻ gỗ',
      color: '#1E3A5F',
    },
    ngoi: {
      id: 'ngoi',
      roman: 'II',
      name: 'Nhóm Ngói & Phụ kiện lợp mái',
      shortName: 'Ngói & Phụ kiện mái',
      color: '#C85A32',
    },
    phukien: {
      id: 'phukien',
      roman: 'III',
      name: 'Nhóm Phụ kiện ốp lát',
      shortName: 'Ke, Nêm & Phụ kiện',
      color: '#2E7D6F',
    },
  };

  /**
   * Danh mục vật tư mặc định (hợp nhất đầy đủ từ cả 2 file Excel).
   * - isTile: true => hỗ trợ quy đổi m² <-> Tổng viên <-> Số thùng + Viên lẻ.
   * - m2PerTile: diện tích 1 viên (m²/viên)
   * - tilesPerBox: số viên trong 1 thùng (viên/thùng)
   */
  const DEFAULT_CATALOG = [
    // === I. NHÓM GẠCH ỐP LÁT, ĐÁ & THẺ GỖ (có giá từ BẢNG GIÁ VINH HIỀN.xlsx) ===
    {
      id: 'gach-tuong-40x80',
      name: 'Gạch tường 40x80',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.32,
      tilesPerBox: 5,
      sellPrice: 180000,
      costPrice: 166000,
      note: '1.60 m²/thùng (5 viên) · Giá từ bảng Vinh Hiền',
    },
    {
      id: 'gach-nen-40x80',
      name: 'Gạch nền 40x80',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.32,
      tilesPerBox: 5,
      sellPrice: 200000,
      costPrice: 190000,
      note: '1.60 m²/thùng (5 viên) · Giá từ bảng Vinh Hiền',
    },
    {
      id: 'gach-nen-80x80',
      name: 'Gạch nền 80x80',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.64,
      tilesPerBox: 3,
      sellPrice: 175000,
      costPrice: 156000,
      note: '1.92 m²/thùng (3 viên) · Giá từ bảng Vinh Hiền',
    },
    {
      id: 'da-40x60-42502',
      name: 'Đá 40x60 (42502)',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.24,
      tilesPerBox: 6,
      sellPrice: 130000,
      costPrice: 123500,
      note: '1.44 m²/thùng (6 viên) · Giá từ bảng Vinh Hiền',
    },
    {
      id: 'the-go-15x90',
      name: 'Thẻ gỗ 15x90',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.135,
      tilesPerBox: 8,
      sellPrice: 260000,
      costPrice: 247000,
      note: '1.08 m²/thùng (8 viên) · Giá từ bảng Vinh Hiền',
    },
    {
      id: 'cat-chan',
      name: 'Cắt chân (gạch 80x80)',
      group: 'gach',
      unit: 'm',
      isTile: false,
      m2PerTile: 0,
      tilesPerBox: 0,
      sellPrice: 175000,
      costPrice: 156000,
      note: 'Tính theo mét dài / quy đổi viên cắt chân',
    },
    {
      id: 'cong-cat',
      name: 'Công cắt',
      group: 'gach',
      unit: 'm',
      isTile: false,
      m2PerTile: 0,
      tilesPerBox: 0,
      sellPrice: 10000,
      costPrice: 10000,
      note: 'Phí gia công cắt gạch',
    },

    // === CÁC QUY CÁCH GẠCH KHÁC TỪ FILE quy doi m2.xlsx ===
    {
      id: 'gach-60x60',
      name: 'Gạch 60x60',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.36,
      tilesPerBox: 4,
      sellPrice: 140000,
      costPrice: 0,
      note: '1.44 m²/thùng (4 viên) · Giá bán tham khảo từ Trang tính 1',
    },
    {
      id: 'gach-60x60-men',
      name: 'Gạch 60x60 Men',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.36,
      tilesPerBox: 5,
      sellPrice: 0,
      costPrice: 0,
      note: '1.80 m²/thùng (5 viên)',
    },
    {
      id: 'gach-60x120',
      name: 'Gạch 60x120',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.72,
      tilesPerBox: 2,
      sellPrice: 0,
      costPrice: 0,
      note: '1.44 m²/thùng (2 viên)',
    },
    {
      id: 'gach-1x1m',
      name: 'Gạch 1x1m',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 1.0,
      tilesPerBox: 2,
      sellPrice: 0,
      costPrice: 0,
      note: '2.00 m²/thùng (2 viên)',
    },
    {
      id: 'gach-30x60',
      name: 'Gạch 30x60',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.18,
      tilesPerBox: 8,
      sellPrice: 0,
      costPrice: 0,
      note: '1.44 m²/thùng (8 viên)',
    },
    {
      id: 'gach-40x80-hoasen',
      name: 'Gạch 40x80 HOA SEN',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.32,
      tilesPerBox: 4,
      sellPrice: 0,
      costPrice: 0,
      note: '1.28 m²/thùng (4 viên)',
    },
    {
      id: 'gach-30x30',
      name: 'Gạch 30x30 (3301)',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.09,
      tilesPerBox: 11,
      sellPrice: 152000,
      costPrice: 0,
      note: '0.99 m²/thùng (11 viên) · Giá bán tham khảo từ Trang tính 1',
    },
    {
      id: 'gach-50x50',
      name: 'Gạch 50x50',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.25,
      tilesPerBox: 4,
      sellPrice: 0,
      costPrice: 0,
      note: '1.00 m²/thùng (4 viên)',
    },
    {
      id: 'gach-50x50-hbm',
      name: 'Gạch 50x50 HBM',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.25,
      tilesPerBox: 6,
      sellPrice: 0,
      costPrice: 0,
      note: '1.50 m²/thùng (6 viên)',
    },
    {
      id: 'gach-40x40',
      name: 'Gạch 40x40',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.16,
      tilesPerBox: 8,
      sellPrice: 0,
      costPrice: 0,
      note: '1.28 m²/thùng (8 viên)',
    },
    {
      id: 'gach-40x40-cotto',
      name: 'Gạch 40x40 Cotto',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.16,
      tilesPerBox: 6,
      sellPrice: 0,
      costPrice: 0,
      note: '0.96 m²/thùng (6 viên)',
    },
    {
      id: 'gach-15x90-5506',
      name: 'Gạch 15x90 (5506)',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.135,
      tilesPerBox: 8,
      sellPrice: 190000,
      costPrice: 0,
      note: '1.08 m²/thùng (8 viên) · Giá bán tham khảo từ Trang tính 1',
    },
    {
      id: 'gach-15x80',
      name: 'Gạch 15x80',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.12,
      tilesPerBox: 10,
      sellPrice: 0,
      costPrice: 0,
      note: '1.20 m²/thùng (10 viên)',
    },
    {
      id: 'gach-40x60-6v',
      name: 'Gạch 40x60 (6 viên)',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.24,
      tilesPerBox: 6,
      sellPrice: 0,
      costPrice: 0,
      note: '1.44 m²/thùng (6 viên)',
    },
    {
      id: 'gach-40x60-5v',
      name: 'Gạch 40x60 (5 viên)',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.24,
      tilesPerBox: 5,
      sellPrice: 0,
      costPrice: 0,
      note: '1.20 m²/thùng (5 viên)',
    },
    {
      id: 'gach-30x30-viahe',
      name: 'Gạch 30x30 vỉa hè',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.09,
      tilesPerBox: 11,
      sellPrice: 0,
      costPrice: 0,
      note: 'Mặc định 0.09 m²/viên, 11 viên/thùng (chỉnh trong Danh mục nếu khác)',
    },
    {
      id: 'gach-20x20-vien',
      name: 'Gạch 20x20 (viền / góc)',
      group: 'gach',
      unit: 'm²',
      isTile: true,
      m2PerTile: 0.04,
      tilesPerBox: 25,
      sellPrice: 320000,
      costPrice: 0,
      note: '1.00 m²/thùng (25 viên) · Giá bán tham khảo từ Trang tính 1',
    },

    // === II. NHÓM NGÓI & PHỤ KIỆN LỢP MÁI ===
    {
      id: 'ngoi',
      name: 'Ngói',
      group: 'ngoi',
      unit: 'viên',
      isTile: false,
      m2PerTile: 0,
      tilesPerBox: 0,
      sellPrice: 17500,
      costPrice: 17500,
      note: 'Tính theo viên',
    },
    {
      id: 'noc',
      name: 'Nóc',
      group: 'ngoi',
      unit: 'viên',
      isTile: false,
      m2PerTile: 0,
      tilesPerBox: 0,
      sellPrice: 38000,
      costPrice: 33000,
      note: 'Tính theo viên',
    },
    {
      id: 'cuoi-noc',
      name: 'Cuối nóc',
      group: 'ngoi',
      unit: 'viên',
      isTile: false,
      m2PerTile: 0,
      tilesPerBox: 0,
      sellPrice: 60000,
      costPrice: 55000,
      note: 'Tính theo viên',
    },
    {
      id: 'ho-lo',
      name: 'Hồ lô',
      group: 'ngoi',
      unit: 'cái',
      isTile: false,
      m2PerTile: 0,
      tilesPerBox: 0,
      sellPrice: 100000,
      costPrice: 100000,
      note: 'Tính theo cái',
    },

    // === III. NHÓM PHỤ KIỆN ỐP LÁT ===
    {
      id: 'ke-1-5-ly',
      name: 'Ke 1,5 ly',
      group: 'phukien',
      unit: 'bì',
      isTile: false,
      m2PerTile: 0,
      tilesPerBox: 0,
      sellPrice: 80000,
      costPrice: 60000,
      note: 'Tính theo bì',
    },
    {
      id: 'nem',
      name: 'Nêm',
      group: 'phukien',
      unit: 'bì',
      isTile: false,
      m2PerTile: 0,
      tilesPerBox: 0,
      sellPrice: 80000,
      costPrice: 60000,
      note: 'Tính theo bì',
    },
    {
      id: 'ke-chu-thap',
      name: 'Ke chữ thập',
      group: 'phukien',
      unit: 'bì',
      isTile: false,
      m2PerTile: 0,
      tilesPerBox: 0,
      sellPrice: 20000,
      costPrice: 20000,
      note: 'Tính theo bì',
    },
  ];

  /**
   * Đơn mẫu 1: Khớp 100% với BẢNG GIÁ VINH HIỀN.xlsx
   * Tổng bán: 148,975,800đ | Tổng nhập: 139,734,860đ | Lãi gộp: 9,240,940đ
   */
  const SAMPLE_ORDER_VINH_HIEN = {
    customerName: 'A Nguyễn / A Vũ',
    customerAddress: 'Vinh Hiền, Phú Lộc',
    date: '2026-12-29',
    note: 'Đã cộng thêm 60 thùng gạch tường 40x80 (96 m²) và Đá 40x60 (42502) ngày 29/12/2026',
    extraCost: 0,
    discount: 0,
    items: [
      { productId: 'gach-tuong-40x80', inputMode: 'm2', requestedM2: 250.56, roundFullBox: false, sellPrice: 180000, costPrice: 166000, note: '' },
      { productId: 'gach-nen-40x80', inputMode: 'm2', requestedM2: 56.32, roundFullBox: false, sellPrice: 200000, costPrice: 190000, note: '' },
      { productId: 'gach-nen-80x80', inputMode: 'm2_exact', requestedM2: 136.52, roundFullBox: false, sellPrice: 175000, costPrice: 156000, note: 'Tính đúng 136.52 m² theo phiếu tổng hợp' },
      { productId: 'da-40x60-42502', inputMode: 'm2', requestedM2: 72, roundFullBox: false, sellPrice: 130000, costPrice: 123500, note: '' },
      { productId: 'cat-chan', inputMode: 'qty', quantity: 10.88, sellPrice: 175000, costPrice: 156000, note: '17 viên' },
      { productId: 'the-go-15x90', inputMode: 'boxes', boxes: 32, looseTiles: 4, sellPrice: 260000, costPrice: 247000, note: '32 thùng 4 viên' },
      { productId: 'cong-cat', inputMode: 'qty', quantity: 68, sellPrice: 10000, costPrice: 10000, note: '' },
      { productId: 'ngoi', inputMode: 'qty', quantity: 2100, sellPrice: 17500, costPrice: 17500, note: '' },
      { productId: 'noc', inputMode: 'qty', quantity: 230, sellPrice: 38000, costPrice: 33000, note: '' },
      { productId: 'cuoi-noc', inputMode: 'qty', quantity: 11, sellPrice: 60000, costPrice: 55000, note: '' },
      { productId: 'ho-lo', inputMode: 'qty', quantity: 5, sellPrice: 100000, costPrice: 100000, note: '' },
      { productId: 'ke-1-5-ly', inputMode: 'qty', quantity: 9, sellPrice: 80000, costPrice: 60000, note: '' },
      { productId: 'nem', inputMode: 'qty', quantity: 3, sellPrice: 80000, costPrice: 60000, note: '' },
      { productId: 'ke-chu-thap', inputMode: 'qty', quantity: 2, sellPrice: 20000, costPrice: 20000, note: '' },
    ],
  };

  /**
   * Đơn mẫu 2: Khớp với sheet "Trang tính1" trong quy doi m2.xlsx
   */
  const SAMPLE_ORDER_TRANG_TINH_1 = {
    customerName: 'Khách lẻ (mẫu Trang tính 1)',
    customerAddress: '',
    date: new Date().toISOString().slice(0, 10),
    note: 'Mẫu báo giá từ sheet Trang tính 1 (quy doi m2.xlsx)',
    extraCost: 0,
    discount: 0,
    items: [
      { productId: 'gach-60x60', inputMode: 'boxes', boxes: 6, looseTiles: 2, sellPrice: 140000, costPrice: 125000, note: '6 thùng 2 viên' },
      { productId: 'gach-15x90-5506', inputMode: 'boxes', boxes: 37, looseTiles: 1, sellPrice: 190000, costPrice: 175000, note: '37 thùng 1 viên' },
      { productId: 'gach-30x30', inputMode: 'boxes', boxes: 17, looseTiles: 4, sellPrice: 152000, costPrice: 138000, note: '17 thùng 4 viên' },
      { productId: 'gach-20x20-vien', inputMode: 'tiles', tiles: 160, sellPrice: 320000, costPrice: 290000, note: '20x20 viền (160 viên)' },
      { productId: 'gach-20x20-vien', inputMode: 'tiles', tiles: 8, sellPrice: 320000, costPrice: 290000, note: '20x20 góc (8 viên)' },
    ],
  };

  // === HÀM TÍNH TOÁN CHÍNH XÁC (khớp công thức Excel Quy đổi m2 & BẢNG GIÁ VINH HIỀN) ===

  function roundDecimals(val, digits) {
    const factor = Math.pow(10, digits);
    return Math.round((Number(val) + Number.EPSILON) * factor) / factor;
  }

  /**
   * Tính toán quy đổi cho 1 dòng gạch hoặc vật tư.
   *
   * Công thức Excel (sheet "Quy đổi m2"):
   *  - Tổng viên  = ROUNDUP(m2_khach / m2_vien, 0)
   *  - Số thùng   = INT(Tổng viên / Viên_thùng)
   *  - Viên lẻ    = MOD(Tổng viên, Viên_thùng)
   *  - m2 thực    = Tổng viên * m2_vien
   *  - Thành tiền bán  = billableQty * Đơn giá bán
   *  - Thành tiền nhập = billableQty * Đơn giá nhập
   *  - Lãi gộp         = Thành tiền bán - Thành tiền nhập
   */
  function calculateLine(item, product) {
    const sellPrice = Number(item.sellPrice ?? product?.sellPrice ?? 0) || 0;
    const costPrice = Number(item.costPrice ?? product?.costPrice ?? 0) || 0;
    const hasCost = item.costPrice !== '' && item.costPrice !== null && item.costPrice !== undefined && costPrice > 0;

    if (!product || !product.isTile || !product.m2PerTile || !product.tilesPerBox) {
      const qty = Math.max(0, Number(item.quantity) || 0);
      const sellTotal = Math.round(qty * sellPrice);
      const costTotal = hasCost ? Math.round(qty * costPrice) : 0;
      const profit = hasCost ? sellTotal - costTotal : 0;
      const marginPct = sellTotal > 0 && hasCost ? (profit / sellTotal) * 100 : 0;

      return {
        isTile: false,
        totalTiles: 0,
        boxes: 0,
        looseTiles: 0,
        fullBoxesIfRounded: 0,
        fullBoxM2: 0,
        m2PerBox: 0,
        requestedM2: qty,
        actualQty: roundDecimals(qty, 4),
        diffM2: 0,
        packingText: `${formatQty(qty)} ${product ? product.unit : ''}`.trim(),
        sellPrice,
        costPrice,
        hasCost,
        sellTotal,
        costTotal,
        profit,
        marginPct,
      };
    }

    const m2PerTile = Number(product.m2PerTile);
    const tilesPerBox = Math.max(1, Math.round(Number(product.tilesPerBox)));
    const m2PerBox = roundDecimals(m2PerTile * tilesPerBox, 4);
    const mode = item.inputMode || 'm2';

    let totalTiles = 0;
    let boxes = 0;
    let looseTiles = 0;
    let actualM2 = 0;
    let requestedM2 = 0;

    if (mode === 'm2') {
      requestedM2 = Math.max(0, Number(item.requestedM2) || 0);
      // Epsilon guard 1e-9 để tránh lỗi dấu phẩy động (vd 0.405 / 0.135 = 3.0000000000000004)
      totalTiles = requestedM2 > 0 ? Math.ceil(requestedM2 / m2PerTile - 1e-9) : 0;
      if (item.roundFullBox && totalTiles > 0) {
        const fullBoxes = Math.ceil(totalTiles / tilesPerBox);
        totalTiles = fullBoxes * tilesPerBox;
      }
      boxes = Math.floor(totalTiles / tilesPerBox);
      looseTiles = totalTiles % tilesPerBox;
      actualM2 = roundDecimals(totalTiles * m2PerTile, 4);
    } else if (mode === 'm2_exact') {
      requestedM2 = Math.max(0, Number(item.requestedM2) || 0);
      actualM2 = roundDecimals(requestedM2, 4);
      totalTiles = requestedM2 > 0 ? Math.ceil(requestedM2 / m2PerTile - 1e-9) : 0;
      boxes = Math.floor(totalTiles / tilesPerBox);
      looseTiles = totalTiles % tilesPerBox;
    } else if (mode === 'boxes') {
      const inBoxes = Math.max(0, Math.floor(Number(item.boxes) || 0));
      const inLoose = Math.max(0, Math.floor(Number(item.looseTiles) || 0));
      totalTiles = inBoxes * tilesPerBox + inLoose;
      boxes = Math.floor(totalTiles / tilesPerBox);
      looseTiles = totalTiles % tilesPerBox;
      actualM2 = roundDecimals(totalTiles * m2PerTile, 4);
      requestedM2 = actualM2;
    } else if (mode === 'tiles') {
      totalTiles = Math.max(0, Math.floor(Number(item.tiles) || 0));
      boxes = Math.floor(totalTiles / tilesPerBox);
      looseTiles = totalTiles % tilesPerBox;
      actualM2 = roundDecimals(totalTiles * m2PerTile, 4);
      requestedM2 = actualM2;
    }

    const fullBoxesIfRounded = totalTiles > 0 ? Math.ceil(totalTiles / tilesPerBox) : 0;
    const fullBoxM2 = roundDecimals(fullBoxesIfRounded * m2PerBox, 4);
    const diffM2 = roundDecimals(actualM2 - requestedM2, 4);

    let packingText = '0 thùng';
    if (boxes > 0 && looseTiles > 0) {
      packingText = `${boxes} thùng + ${looseTiles} viên`;
    } else if (boxes > 0) {
      packingText = `${boxes} thùng`;
    } else if (looseTiles > 0) {
      packingText = `${looseTiles} viên`;
    }

    const sellTotal = Math.round(actualM2 * sellPrice);
    const costTotal = hasCost ? Math.round(actualM2 * costPrice) : 0;
    const profit = hasCost ? sellTotal - costTotal : 0;
    const marginPct = sellTotal > 0 && hasCost ? (profit / sellTotal) * 100 : 0;

    return {
      isTile: true,
      totalTiles,
      boxes,
      looseTiles,
      fullBoxesIfRounded,
      fullBoxM2,
      m2PerBox,
      requestedM2,
      actualQty: actualM2,
      diffM2,
      packingText,
      sellPrice,
      costPrice,
      hasCost,
      sellTotal,
      costTotal,
      profit,
      marginPct,
    };
  }

  function calculateOrderSummary(items, catalogMap, extraCost, discount) {
    const byGroup = {
      gach: { sellTotal: 0, costTotal: 0, profit: 0, count: 0 },
      ngoi: { sellTotal: 0, costTotal: 0, profit: 0, count: 0 },
      phukien: { sellTotal: 0, costTotal: 0, profit: 0, count: 0 },
    };

    let subtotalSell = 0;
    let subtotalCost = 0;
    let subtotalProfit = 0;
    let totalBoxes = 0;
    let totalLooseTiles = 0;
    let totalTileM2 = 0;
    let missingCostCount = 0;
    let missingSellCount = 0;

    const computedLines = items.map((item) => {
      const product = catalogMap[item.productId];
      const calc = calculateLine(item, product);
      const grpKey = (product && byGroup[product.group]) ? product.group : 'gach';

      byGroup[grpKey].sellTotal += calc.sellTotal;
      byGroup[grpKey].costTotal += calc.costTotal;
      byGroup[grpKey].profit += calc.profit;
      byGroup[grpKey].count += 1;

      subtotalSell += calc.sellTotal;
      subtotalCost += calc.costTotal;
      subtotalProfit += calc.profit;

      if (calc.isTile) {
        totalBoxes += calc.boxes;
        totalLooseTiles += calc.looseTiles;
        totalTileM2 += calc.actualQty;
      }
      if (!calc.hasCost && calc.actualQty > 0) missingCostCount += 1;
      if (calc.sellPrice <= 0 && calc.actualQty > 0) missingSellCount += 1;

      return { item, product, calc };
    });

    const discountVal = Math.max(0, Math.round(Number(discount) || 0));
    const extraCostVal = Math.max(0, Math.round(Number(extraCost) || 0));
    const grandSell = Math.max(0, subtotalSell - discountVal);
    const grandCost = subtotalCost + extraCostVal;
    const netProfit = grandSell - grandCost;
    const grossMarginPct = subtotalSell > 0 ? (subtotalProfit / subtotalSell) * 100 : 0;
    const netMarginPct = grandSell > 0 ? (netProfit / grandSell) * 100 : 0;

    return {
      computedLines,
      byGroup,
      subtotalSell,
      subtotalCost,
      subtotalProfit,
      discountVal,
      extraCostVal,
      grandSell,
      grandCost,
      netProfit,
      grossMarginPct,
      netMarginPct,
      totalBoxes,
      totalLooseTiles,
      totalTileM2: roundDecimals(totalTileM2, 2),
      missingCostCount,
      missingSellCount,
    };
  }

  function formatVND(amount) {
    const n = Math.round(Number(amount) || 0);
    return n.toLocaleString('vi-VN');
  }

  function formatQty(num) {
    const n = Number(num) || 0;
    if (Number.isInteger(n)) return n.toLocaleString('vi-VN');
    return n.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  }

  function formatPct(pct) {
    const n = Number(pct) || 0;
    return n.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  }

  /**
   * Bảng đơn giá công cắt mặc định theo kích thước gạch (VNĐ / mét tới cắt).
   * Người dùng có thể điều chỉnh từng kích thước ngay trên web và tự lưu localStorage.
   */
  const DEFAULT_CUTTING_RATES = [
    { id: 'size-30x30', label: 'Gạch 30x30', sizeKey: '30x30', widthCm: 30, lengthCm: 30, sellRate: 8000, costRate: 8000 },
    { id: 'size-40x40', label: 'Gạch 40x40', sizeKey: '40x40', widthCm: 40, lengthCm: 40, sellRate: 8000, costRate: 8000 },
    { id: 'size-30x60', label: 'Gạch 30x60', sizeKey: '30x60', widthCm: 30, lengthCm: 60, sellRate: 8000, costRate: 8000 },
    { id: 'size-40x60', label: 'Gạch 40x60', sizeKey: '40x60', widthCm: 40, lengthCm: 60, sellRate: 8000, costRate: 8000 },
    { id: 'size-50x50', label: 'Gạch 50x50', sizeKey: '50x50', widthCm: 50, lengthCm: 50, sellRate: 8000, costRate: 8000 },
    { id: 'size-60x60', label: 'Gạch 60x60', sizeKey: '60x60', widthCm: 60, lengthCm: 60, sellRate: 10000, costRate: 10000 },
    { id: 'size-40x80', label: 'Gạch 40x80', sizeKey: '40x80', widthCm: 40, lengthCm: 80, sellRate: 10000, costRate: 10000 },
    { id: 'size-80x80', label: 'Gạch 80x80', sizeKey: '80x80', widthCm: 80, lengthCm: 80, sellRate: 10000, costRate: 10000 },
    { id: 'size-60x120', label: 'Gạch 60x120', sizeKey: '60x120', widthCm: 60, lengthCm: 120, sellRate: 15000, costRate: 15000 },
    { id: 'size-100x100', label: 'Gạch 1x1m (100x100)', sizeKey: '100x100', widthCm: 100, lengthCm: 100, sellRate: 15000, costRate: 15000 },
    { id: 'size-15x90', label: 'Gạch 15x90 / 15x80', sizeKey: '15x90', widthCm: 15, lengthCm: 90, sellRate: 10000, costRate: 10000 },
    { id: 'size-other', label: 'Kích thước khác', sizeKey: 'other', widthCm: 60, lengthCm: 60, sellRate: 10000, costRate: 10000 },
  ];

  /**
   * Trích xuất kích thước (rộng x dài theo cm) từ tên sản phẩm hoặc diện tích m2/viên.
   */
  function parseTileDimensionsCm(product) {
    if (!product) return { sideA: 80, sideB: 80, sizeKey: '80x80' };
    if (product.widthCm && product.lengthCm) {
      const a = Math.min(product.widthCm, product.lengthCm);
      const b = Math.max(product.widthCm, product.lengthCm);
      return { sideA: a, sideB: b, sizeKey: `${a}x${b}` };
    }
    const name = String(product.name || '').toLowerCase();
    if (/1\s*[x×]\s*1\s*m/.test(name)) {
      return { sideA: 100, sideB: 100, sizeKey: '100x100' };
    }
    const m = name.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)/);
    if (m) {
      const n1 = Number(m[1]);
      const n2 = Number(m[2]);
      if (n1 > 0 && n2 > 0) {
        const a = Math.min(n1, n2);
        const b = Math.max(n1, n2);
        return { sideA: a, sideB: b, sizeKey: `${a}x${b}` };
      }
    }
    if (product.m2PerTile > 0) {
      const side = Math.round(Math.sqrt(product.m2PerTile) * 100);
      return { sideA: side, sideB: side, sizeKey: `${side}x${side}` };
    }
    return { sideA: 80, sideB: 80, sizeKey: '80x80' };
  }

  function findCuttingRateForSize(sizeKey, ratesList) {
    const list = Array.isArray(ratesList) && ratesList.length ? ratesList : DEFAULT_CUTTING_RATES;
    const exact = list.find((r) => r.sizeKey === sizeKey);
    if (exact) return exact;
    if (sizeKey === '15x80') {
      const found15 = list.find((r) => r.sizeKey === '15x90');
      if (found15) return found15;
    }
    return list.find((r) => r.sizeKey === 'other') || { sizeKey: 'other', label: 'Kích thước khác', sellRate: 10000, costRate: 10000 };
  }

  /**
   * Tính toán số viên gạch cần cắt và tiền công cắt (cắt len chân tường / xẻ thanh).
   *
   * Công thức chuẩn (khớp 100% bảng Excel):
   *  - Chiều dài 1 thanh L (m)    = tileLengthCm / 100
   *  - Số thanh cần (G)           = IF(A=0, 0, ROUNDUP(A / C, 0))
   *  - Số thanh / 1 viên (H)      = INT(W / B)
   *  - Phần dư biên (cm)          = W - H * B   (tức MOD(W, B))
   *  - Số viên cần cắt (I)        = IF(G=0, 0, ROUNDUP(G / H, 0)) + wasteTiles
   *  - Kiểu cắt (F):
   *      + 'exact_size' ("Đúng kích thước"): giữ đúng bản len B (cm);
   *        nếu dư biên > 0 thì cần H nhát/viên, nếu chia khít (dư = 0) thì H - 1 nhát/viên.
   *      + 'even_split' ("Chia đều"): chia đều cạnh W thành H thanh (mỗi thanh = W / H cm),
   *        không dư biên nên luôn chỉ cần H - 1 nhát/viên.
   *  - Số nhát / 1 viên (J)       = IF(OR(MOD(W, B) = 0, F = "Chia đều"), H - 1, H)
   *  - Tổng mét tới cắt (K)       = I * J * L  (khi cắt trọn viên)
   *  - Thành tiền công cắt (L)    = K * E
   */
  function calculateTileCutting(params) {
    const tileLengthCm = Math.max(1, Number(params.tileLengthCm) || 80);
    const tileWidthCm = Math.max(1, Number(params.tileWidthCm) || 80);
    const stripHeightCm = Math.max(1, Number(params.stripHeightCm) || 12);
    const requiredLengthM = Math.max(0, Number(params.requiredLengthM) || 0);
    const wasteTiles = Math.max(0, Math.floor(Number(params.wasteTiles) || 0));
    const cutStyle = params.cutStyle === 'even_split' ? 'even_split' : 'exact_size';
    const cutMode = params.cutMode === 'exact_strips' ? 'exact_strips' : 'full_tile';
    const cutSellRate = Math.max(0, Number(params.cutSellRate) || 0);
    const cutCostRate = Math.max(0, Number(params.cutCostRate) || 0);
    const product = params.product || null;

    const stripLengthM = roundDecimals(tileLengthCm / 100, 4);
    const stripsPerTile = Math.floor(tileWidthCm / stripHeightCm + 1e-9);

    if (stripsPerTile <= 0 || requiredLengthM <= 0) {
      return {
        valid: false,
        error: stripsPerTile <= 0 ? 'Chiều cao thanh len lớn hơn cạnh gạch đem cắt.' : '',
        stripLengthM,
        stripsPerTile: Math.max(0, stripsPerTile),
        remainderCm: tileWidthCm,
        isExactDivisible: false,
        cutStyle,
        actualStripHeightCm: stripHeightCm,
        cutsPerFullTile: 0,
        stripsNeeded: 0,
        baseTilesNeeded: 0,
        wasteTiles,
        tilesNeeded: 0,
        fullTilesCount: 0,
        lastTileStrips: 0,
        spareStrips: 0,
        totalStripsProduced: 0,
        totalCutsFull: 0,
        totalCutMetersFull: 0,
        cutSellTotalFull: 0,
        totalCutsExact: 0,
        totalCutMetersExact: 0,
        cutSellTotalExact: 0,
        totalCuts: 0,
        totalCutMeters: 0,
        cutSellTotal: 0,
        cutCostTotal: 0,
        cutProfit: 0,
        comparison: null,
        tileAreaM2: 0,
        tileBoxes: 0,
        tileLoose: 0,
        tilePackingText: '0 viên',
        tileSellTotal: 0,
        tileCostTotal: 0,
        tileProfit: 0,
        combinedSellTotal: 0,
        combinedCostTotal: 0,
        combinedProfit: 0,
      };
    }

    const remainderCm = roundDecimals(tileWidthCm - stripsPerTile * stripHeightCm, 2);
    const isExactDivisible = remainderCm === 0;

    const stripsNeeded = Math.ceil(requiredLengthM / stripLengthM - 1e-9);
    const baseTilesNeeded = Math.ceil(stripsNeeded / stripsPerTile);
    const tilesNeeded = baseTilesNeeded + wasteTiles;

    const fullTilesCount = Math.floor(stripsNeeded / stripsPerTile);
    const lastTileStrips = stripsNeeded % stripsPerTile;
    const totalStripsProduced = tilesNeeded * stripsPerTile;
    const spareStrips = totalStripsProduced - stripsNeeded;

    function computeForStyle(styleKey) {
      const isEven = styleKey === 'even_split';
      // Công thức Excel: =IF(OR(MOD(B2,D2)=0, F2="Chia đều"), H2-1, H2)
      const cutsPerTile = (isExactDivisible || isEven)
        ? Math.max(0, stripsPerTile - 1)
        : stripsPerTile;
      const actualHeight = isEven
        ? roundDecimals(tileWidthCm / stripsPerTile, 2)
        : roundDecimals(stripHeightCm, 2);

      const totalCutsFull = tilesNeeded * cutsPerTile;
      const totalCutMetersFull = roundDecimals(totalCutsFull * stripLengthM, 4);
      const cutSellTotalFull = Math.round(totalCutMetersFull * cutSellRate);

      const lastTileCutsExact = lastTileStrips > 0 ? Math.min(lastTileStrips, cutsPerTile) : 0;
      const totalCutsExact = (fullTilesCount + wasteTiles) * cutsPerTile + lastTileCutsExact;
      const totalCutMetersExact = roundDecimals(totalCutsExact * stripLengthM, 4);
      const cutSellTotalExact = Math.round(totalCutMetersExact * cutSellRate);

      const totalCuts = cutMode === 'exact_strips' ? totalCutsExact : totalCutsFull;
      const totalCutMeters = cutMode === 'exact_strips' ? totalCutMetersExact : totalCutMetersFull;
      const cutSellTotal = Math.round(totalCutMeters * cutSellRate);

      let heightNote = '';
      if (isExactDivisible) {
        heightNote = 'chia khít, không dư biên';
      } else if (isEven) {
        heightNote = `chia đều ${tileWidthCm} ÷ ${stripsPerTile}, không dư biên`;
      } else {
        heightNote = `dư biên ${remainderCm} cm`;
      }

      return {
        styleKey,
        label: isEven ? 'Chia đều' : 'Đúng kích thước',
        actualStripHeightCm: actualHeight,
        heightNote,
        cutsPerFullTile: cutsPerTile,
        totalCutsFull,
        totalCutMetersFull,
        cutSellTotalFull,
        totalCutsExact,
        totalCutMetersExact,
        cutSellTotalExact,
        totalCuts,
        totalCutMeters,
        cutSellTotal,
      };
    }

    const exactSizeRes = computeForStyle('exact_size');
    const evenSplitRes = computeForStyle('even_split');
    const active = cutStyle === 'even_split' ? evenSplitRes : exactSizeRes;

    const cutCostTotal = cutCostRate > 0 ? Math.round(active.totalCutMeters * cutCostRate) : 0;
    const cutProfit = cutCostRate > 0 ? active.cutSellTotal - cutCostTotal : 0;

    // Quy đổi phần gạch cần lấy để cắt
    const m2PerTile = product && product.m2PerTile > 0
      ? Number(product.m2PerTile)
      : roundDecimals((tileLengthCm * tileWidthCm) / 10000, 4);
    const tilesPerBox = product && product.tilesPerBox > 0 ? Math.round(Number(product.tilesPerBox)) : 1;
    const tileAreaM2 = roundDecimals(tilesNeeded * m2PerTile, 4);
    const tileBoxes = product && product.tilesPerBox > 0 ? Math.floor(tilesNeeded / tilesPerBox) : 0;
    const tileLoose = product && product.tilesPerBox > 0 ? tilesNeeded % tilesPerBox : tilesNeeded;

    let tilePackingText = `${tilesNeeded} viên`;
    if (product && product.tilesPerBox > 0) {
      if (tileBoxes > 0 && tileLoose > 0) tilePackingText = `${tileBoxes} thùng + ${tileLoose} viên`;
      else if (tileBoxes > 0) tilePackingText = `${tileBoxes} thùng`;
      else tilePackingText = `${tileLoose} viên`;
    }

    const tileSellPrice = product ? Number(product.sellPrice) || 0 : 0;
    const tileCostPrice = product ? Number(product.costPrice) || 0 : 0;
    const tileSellTotal = Math.round(tileAreaM2 * tileSellPrice);
    const tileCostTotal = tileCostPrice > 0 ? Math.round(tileAreaM2 * tileCostPrice) : 0;
    const tileProfit = tileCostPrice > 0 ? tileSellTotal - tileCostTotal : 0;

    return {
      valid: true,
      error: '',
      tileLengthCm,
      tileWidthCm,
      stripHeightCm,
      requiredLengthM,
      stripLengthM,
      stripsPerTile,
      remainderCm,
      isExactDivisible,
      cutStyle,
      actualStripHeightCm: active.actualStripHeightCm,
      heightNote: active.heightNote,
      cutsPerFullTile: active.cutsPerFullTile,
      stripsNeeded,
      baseTilesNeeded,
      wasteTiles,
      tilesNeeded,
      fullTilesCount,
      lastTileStrips,
      spareStrips,
      totalStripsProduced,
      cutMode,
      cutSellRate,
      cutCostRate,
      totalCutsFull: active.totalCutsFull,
      totalCutMetersFull: active.totalCutMetersFull,
      cutSellTotalFull: active.cutSellTotalFull,
      totalCutsExact: active.totalCutsExact,
      totalCutMetersExact: active.totalCutMetersExact,
      cutSellTotalExact: active.cutSellTotalExact,
      totalCuts: active.totalCuts,
      totalCutMeters: active.totalCutMeters,
      cutSellTotal: active.cutSellTotal,
      cutCostTotal,
      cutProfit,
      comparison: {
        exactSize: exactSizeRes,
        evenSplit: evenSplitRes,
        savedMeters: roundDecimals(exactSizeRes.totalCutMeters - evenSplitRes.totalCutMeters, 4),
        savedMoney: exactSizeRes.cutSellTotal - evenSplitRes.cutSellTotal,
      },
      tileAreaM2,
      tileBoxes,
      tileLoose,
      tilePackingText,
      tileSellTotal,
      tileCostTotal,
      tileProfit,
      combinedSellTotal: tileSellTotal + active.cutSellTotal,
      combinedCostTotal: tileCostTotal + cutCostTotal,
      combinedProfit: tileProfit + cutProfit,
    };
  }

  global.TileAppData = {
    GROUPS,
    DEFAULT_CATALOG,
    DEFAULT_CUTTING_RATES,
    SAMPLE_ORDER_VINH_HIEN,
    SAMPLE_ORDER_TRANG_TINH_1,
    parseTileDimensionsCm,
    findCuttingRateForSize,
    calculateTileCutting,
    calculateLine,
    calculateOrderSummary,
    roundDecimals,
    formatVND,
    formatQty,
    formatPct,
  };
})(typeof window !== 'undefined' ? window : globalThis);
