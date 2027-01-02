/**
 * Controller giao diện Web App Tính Số Thùng Gạch, Báo Giá & Lời Lãi.
 */
(function () {
  'use strict';

  const {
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
  } = window.TileAppData;

  const STORAGE_KEYS = {
    catalog: 'tinh_gach_catalog_v1',
    currentOrder: 'tinh_gach_current_order_v1',
    savedOrders: 'tinh_gach_saved_orders_v1',
    cuttingRates: 'tinh_gach_cutting_rates_v1',
  };

  // === STATE ===
  let catalog = loadCatalog();
  let cuttingRates = loadCuttingRates();
  let currentOrder = loadCurrentOrder();
  let savedOrders = loadSavedOrders();
  let isCustomerMode = false;
  let activeTab = 'order';

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function makeUid() {
    return 'row_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function loadCatalog() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.catalog);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return deepClone(DEFAULT_CATALOG);
  }

  function persistCatalog() {
    try {
      localStorage.setItem(STORAGE_KEYS.catalog, JSON.stringify(catalog));
    } catch (_) {}
  }

  function loadCuttingRates() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.cuttingRates);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) {}
    return deepClone(DEFAULT_CUTTING_RATES);
  }

  function persistCuttingRates() {
    try {
      localStorage.setItem(STORAGE_KEYS.cuttingRates, JSON.stringify(cuttingRates));
    } catch (_) {}
  }

  function hydrateOrderItems(orderObj) {
    const copy = deepClone(orderObj);
    copy.items = (copy.items || []).map((it) => ({
      uid: it.uid || makeUid(),
      ...it,
    }));
    return copy;
  }

  function loadCurrentOrder() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.currentOrder);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.items)) return hydrateOrderItems(parsed);
      }
    } catch (_) {}
    // Lần đầu mở app: nạp sẵn đơn mẫu Vinh Hiền để người dùng kiểm chứng ngay
    return hydrateOrderItems(SAMPLE_ORDER_VINH_HIEN);
  }

  function persistCurrentOrder() {
    try {
      localStorage.setItem(STORAGE_KEYS.currentOrder, JSON.stringify(currentOrder));
    } catch (_) {}
  }

  function loadSavedOrders() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.savedOrders);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (_) {}
    return [];
  }

  function persistSavedOrders() {
    try {
      localStorage.setItem(STORAGE_KEYS.savedOrders, JSON.stringify(savedOrders));
    } catch (_) {}
  }

  function getCatalogMap() {
    const map = {};
    for (const p of catalog) map[p.id] = p;
    return map;
  }

  // === DOM HELPERS ===
  const $ = (id) => document.getElementById(id);

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Chuẩn hóa tiếng Việt không dấu để gõ gợi ý nhanh (vd: "gach tuong" -> "Gạch tường 40x80")
  function normalizeText(str) {
    return String(str ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  }

  /**
   * Tạo ô chọn vật tư có gõ gợi ý (searchable combobox) mượt trên cả máy tính & điện thoại.
   */
  function createProductCombobox(cfg) {
    const wrap = $(cfg.wrapId);
    const hiddenInput = $(cfg.hiddenId);
    const textInput = $(cfg.inputId);
    const clearBtn = $(cfg.clearId);
    const dropdown = $(cfg.dropdownId);

    let highlightIndex = -1;
    let currentFiltered = [];

    function getItems() {
      return cfg.getItems();
    }

    function formatDisplayLabel(p) {
      if (!p) return '';
      if (p.isTile && p.m2PerTile > 0 && p.tilesPerBox > 0) {
        return `${p.name} (${roundDecimals(p.m2PerTile * p.tilesPerBox, 2)} m²/thùng · ${p.tilesPerBox}v)`;
      }
      return `${p.name} (${p.unit})`;
    }

    function renderList(query) {
      const items = getItems();
      const q = normalizeText(query);
      const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

      currentFiltered = items.filter((p) => {
        if (tokens.length === 0) return true;
        const haystack = normalizeText(
          `${p.name} ${p.note || ''} ${p.unit || ''} ${GROUPS[p.group] ? GROUPS[p.group].name : ''}`
        );
        return tokens.every((tok) => haystack.includes(tok));
      });

      if (currentFiltered.length === 0) {
        dropdown.innerHTML = `<div class="combo-empty">Không tìm thấy vật tư phù hợp với "${escapeHtml(query)}"</div>`;
        highlightIndex = -1;
        return;
      }

      const selectedId = hiddenInput.value;
      const groupOrder = ['gach', 'ngoi', 'phukien'];
      let html = '';
      let flatIdx = 0;

      if (cfg.grouped) {
        const ordered = [];
        for (const grpKey of groupOrder) {
          const grpItems = currentFiltered.filter((p) => p.group === grpKey);
          if (grpItems.length === 0) continue;
          const grp = GROUPS[grpKey];
          html += `<div class="combo-group-header">${escapeHtml(grp.roman + '. ' + grp.name)}</div>`;
          for (const p of grpItems) {
            ordered.push(p);
            const spec = p.isTile
              ? `${p.m2PerTile} m²/v · ${p.tilesPerBox} v/thùng (${roundDecimals(p.m2PerTile * p.tilesPerBox, 2)} m²/thùng)`
              : `ĐVT: ${p.unit}`;
            const isSel = p.id === selectedId;
            html += `
              <div class="combo-option${isSel ? ' selected' : ''}" role="option" data-combo-idx="${flatIdx}" data-pid="${escapeHtml(p.id)}">
                <div>
                  <div class="combo-opt-name">${escapeHtml(p.name)}</div>
                  <div class="combo-opt-meta">${escapeHtml(spec)}</div>
                </div>
                <div class="combo-opt-price mono">${p.sellPrice > 0 ? formatVND(p.sellPrice) + 'đ' : 'Chưa giá'}</div>
              </div>
            `;
            flatIdx += 1;
          }
        }
        currentFiltered = ordered;
      } else {
        for (const p of currentFiltered) {
          const spec = `${p.m2PerTile} m²/v · ${p.tilesPerBox} v/thùng (${roundDecimals(p.m2PerTile * p.tilesPerBox, 2)} m²/thùng)`;
          const isSel = p.id === selectedId;
          html += `
            <div class="combo-option${isSel ? ' selected' : ''}" role="option" data-combo-idx="${flatIdx}" data-pid="${escapeHtml(p.id)}">
              <div>
                <div class="combo-opt-name">${escapeHtml(p.name)}</div>
                <div class="combo-opt-meta">${escapeHtml(spec)}</div>
              </div>
              <div class="combo-opt-price mono">${p.sellPrice > 0 ? formatVND(p.sellPrice) + 'đ' : ''}</div>
            </div>
          `;
          flatIdx += 1;
        }
      }

      dropdown.innerHTML = html;
      highlightIndex = 0;
      applyHighlight();
    }

    function applyHighlight() {
      const opts = dropdown.querySelectorAll('.combo-option');
      opts.forEach((el, idx) => {
        el.classList.toggle('highlighted', idx === highlightIndex);
      });
      if (highlightIndex >= 0 && opts[highlightIndex]) {
        opts[highlightIndex].scrollIntoView({ block: 'nearest' });
      }
    }

    function open(showAll) {
      renderList(showAll ? '' : textInput.value);
      dropdown.classList.add('open');
    }

    function close(restoreSelectedLabel) {
      dropdown.classList.remove('open');
      if (restoreSelectedLabel) {
        const cur = getItems().find((p) => p.id === hiddenInput.value);
        if (cur) textInput.value = formatDisplayLabel(cur);
      }
    }

    function selectProduct(pid, triggerChange) {
      const prod = getItems().find((p) => p.id === pid);
      if (!prod) return;
      hiddenInput.value = prod.id;
      textInput.value = formatDisplayLabel(prod);
      close(false);
      if (triggerChange && cfg.onChange) cfg.onChange(prod);
    }

    textInput.addEventListener('focus', () => {
      textInput.select();
      open(true);
    });

    textInput.addEventListener('input', () => {
      renderList(textInput.value);
      dropdown.classList.add('open');
    });

    textInput.addEventListener('keydown', (e) => {
      if (!dropdown.classList.contains('open') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        open(true);
        e.preventDefault();
        return;
      }
      if (!dropdown.classList.contains('open')) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (currentFiltered.length > 0) {
          highlightIndex = (highlightIndex + 1) % currentFiltered.length;
          applyHighlight();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (currentFiltered.length > 0) {
          highlightIndex = (highlightIndex - 1 + currentFiltered.length) % currentFiltered.length;
          applyHighlight();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (highlightIndex >= 0 && currentFiltered[highlightIndex]) {
          selectProduct(currentFiltered[highlightIndex].id, true);
        }
      } else if (e.key === 'Escape') {
        close(true);
        textInput.blur();
      }
    });

    dropdown.addEventListener('mousedown', (e) => {
      const opt = e.target.closest('.combo-option');
      if (!opt) return;
      e.preventDefault();
      selectProduct(opt.dataset.pid, true);
    });

    clearBtn.addEventListener('click', () => {
      textInput.value = '';
      textInput.focus();
      open(true);
    });

    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target) && dropdown.classList.contains('open')) {
        close(true);
      }
    });

    return {
      syncSelection() {
        const items = getItems();
        if (items.length === 0) {
          hiddenInput.value = '';
          textInput.value = '';
          return;
        }
        const existing = items.find((p) => p.id === hiddenInput.value) || items[0];
        selectProduct(existing.id, false);
      },
      selectProduct,
    };
  }

  let qaCombo = null;
  let convCombo = null;
  let cutCombo = null;

  // === MODE SWITCH ===
  function setCustomerMode(enabled) {
    isCustomerMode = Boolean(enabled);
    document.body.classList.toggle('customer-mode', isCustomerMode);
    $('btnModeInternal').classList.toggle('active', !isCustomerMode);
    $('btnModeCustomer').classList.toggle('active', isCustomerMode);
    $('btnModeCustomer').classList.toggle('customer-active', isCustomerMode);
  }

  // === TABS ===
  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === 'tab-' + tabName);
    });
    if (tabName === 'converter') renderConverter();
    if (tabName === 'catalog') renderCatalogTable();
    if (tabName === 'history') renderHistory();
  }

  // === POPULATE SELECTS (COMBOBOXES) ===
  function populateProductSelects() {
    if (!qaCombo) {
      qaCombo = createProductCombobox({
        wrapId: 'qaComboWrap',
        hiddenId: 'qaProduct',
        inputId: 'qaProductSearch',
        clearId: 'qaProductClear',
        dropdownId: 'qaProductDropdown',
        grouped: true,
        getItems: () => catalog,
        onChange: () => syncQuickAddProductDefaults(false),
      });
    }
    if (!convCombo) {
      convCombo = createProductCombobox({
        wrapId: 'convComboWrap',
        hiddenId: 'convProduct',
        inputId: 'convProductSearch',
        clearId: 'convProductClear',
        dropdownId: 'convProductDropdown',
        grouped: false,
        getItems: () => catalog.filter((p) => p.isTile && p.m2PerTile > 0 && p.tilesPerBox > 0),
        onChange: () => renderConverter(),
      });
    }
    if (!cutCombo) {
      cutCombo = createProductCombobox({
        wrapId: 'cutComboWrap',
        hiddenId: 'cutProduct',
        inputId: 'cutProductSearch',
        clearId: 'cutProductClear',
        dropdownId: 'cutProductDropdown',
        grouped: false,
        getItems: () => catalog.filter((p) => p.isTile && p.m2PerTile > 0 && p.tilesPerBox > 0),
        onChange: () => syncCutProductDefaults(),
      });
    }

    qaCombo.syncSelection();
    convCombo.syncSelection();
    // Mặc định chọn gạch 80x80 lần đầu để khớp đúng ví dụ 80x80 / 52m / len 12cm
    if (!$('cutProduct').value && catalog.some((p) => p.id === 'gach-nen-80x80')) {
      cutCombo.selectProduct('gach-nen-80x80', false);
    } else {
      cutCombo.syncSelection();
    }

    $('navCatalogCount').textContent = catalog.length;
    syncQuickAddProductDefaults(false);
    syncCutProductDefaults();
  }

  // === QUICK ADD LOGIC ===
  function syncQuickAddProductDefaults(preserveInput) {
    const product = catalog.find((p) => p.id === $('qaProduct').value);
    if (!product) return;

    const isTile = Boolean(product.isTile && product.m2PerTile > 0 && product.tilesPerBox > 0);
    $('qaModeField').style.display = isTile ? '' : 'none';
    $('qaRoundFullWrap').style.display = isTile && $('qaInputMode').value === 'm2' ? 'inline-flex' : 'none';

    if (!preserveInput) {
      $('qaSellPrice').value = product.sellPrice || '';
      $('qaCostPrice').value = product.costPrice || '';
    }

    const mode = isTile ? $('qaInputMode').value : 'qty';
    const isBoxesMode = isTile && mode === 'boxes';

    $('qaQtySingleField').style.display = isBoxesMode ? 'none' : '';
    $('qaQtyBoxesField').style.display = isBoxesMode ? '' : 'none';

    if (!isTile) {
      $('qaQtyLabel').textContent = `Số lượng (${product.unit})`;
      $('qaQty').placeholder = `VD: 10`;
    } else if (mode === 'm2') {
      $('qaQtyLabel').textContent = 'Số m² khách yêu cầu';
      $('qaQty').placeholder = 'VD: 80';
    } else if (mode === 'm2_exact') {
      $('qaQtyLabel').textContent = 'Số m² tính đúng';
      $('qaQty').placeholder = 'VD: 136.52';
    } else if (mode === 'tiles') {
      $('qaQtyLabel').textContent = 'Tổng số viên';
      $('qaQty').placeholder = 'VD: 125';
    }

    updateQuickAddPreview();
  }

  function buildQuickAddItem() {
    const product = catalog.find((p) => p.id === $('qaProduct').value);
    if (!product) return null;

    const isTile = Boolean(product.isTile && product.m2PerTile > 0 && product.tilesPerBox > 0);
    const sellPrice = Number($('qaSellPrice').value) || 0;
    const costRaw = $('qaCostPrice').value;
    const costPrice = costRaw === '' ? 0 : Number(costRaw) || 0;

    if (!isTile) {
      return {
        productId: product.id,
        inputMode: 'qty',
        quantity: Number($('qaQty').value) || 0,
        sellPrice,
        costPrice,
        note: '',
      };
    }

    const mode = $('qaInputMode').value;
    if (mode === 'boxes') {
      return {
        productId: product.id,
        inputMode: 'boxes',
        boxes: Math.floor(Number($('qaBoxes').value) || 0),
        looseTiles: Math.floor(Number($('qaLoose').value) || 0),
        sellPrice,
        costPrice,
        note: '',
      };
    }
    if (mode === 'tiles') {
      return {
        productId: product.id,
        inputMode: 'tiles',
        tiles: Math.floor(Number($('qaQty').value) || 0),
        sellPrice,
        costPrice,
        note: '',
      };
    }
    return {
      productId: product.id,
      inputMode: mode,
      requestedM2: Number($('qaQty').value) || 0,
      roundFullBox: mode === 'm2' ? $('qaRoundFullBox').checked : false,
      sellPrice,
      costPrice,
      note: '',
    };
  }

  function updateQuickAddPreview() {
    const previewEl = $('qaPreview');
    const item = buildQuickAddItem();
    const product = item ? catalog.find((p) => p.id === item.productId) : null;
    if (!item || !product) {
      previewEl.innerHTML = '<span>Chọn loại vật tư để bắt đầu tính.</span>';
      return;
    }

    const calc = calculateLine(item, product);
    if (calc.actualQty <= 0) {
      const specInfo = calc.isTile
        ? `Quy cách: <strong>${product.m2PerTile} m²/viên</strong> · <strong>${product.tilesPerBox} viên/thùng</strong> (${roundDecimals(product.m2PerTile * product.tilesPerBox, 2)} m²/thùng)`
        : `Đơn vị tính: <strong>${escapeHtml(product.unit)}</strong>`;
      previewEl.innerHTML = `<span>${specInfo} — Nhập số lượng khách yêu cầu để xem quy đổi tức thì.</span>`;
      return;
    }

    const profitPillClass = calc.profit > 0 ? 'pill-green' : calc.profit < 0 ? 'pill-red' : 'pill-amber';
    const tilePart = calc.isTile
      ? `<span class="preview-highlight">📦 ${escapeHtml(calc.packingText)}</span>
         <span>(${calc.totalTiles} viên · <strong>${formatQty(calc.actualQty)} m²</strong> thực${calc.diffM2 > 0 ? `, dư +${formatQty(calc.diffM2)} m²` : ''})</span>`
      : `<span class="preview-highlight">📦 ${formatQty(calc.actualQty)} ${escapeHtml(product.unit)}</span>`;

    const fullBoxHint =
      calc.isTile && calc.looseTiles > 0 && !item.roundFullBox
        ? `<span style="font-size:12px;color:var(--text-muted);">Gợi ý nguyên thùng: ${calc.fullBoxesIfRounded} thùng (${formatQty(calc.fullBoxM2)} m²)</span>`
        : '';

    previewEl.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        ${tilePart}
        ${fullBoxHint}
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="preview-pill pill-blue mono">Bán: ${formatVND(calc.sellTotal)} đ</span>
        <span class="preview-pill ${profitPillClass} mono internal-only">
          ${calc.hasCost ? `Lãi: ${formatVND(calc.profit)} đ (${formatPct(calc.marginPct)})` : 'Chưa nhập giá nhập'}
        </span>
      </div>
    `;
  }

  function handleQuickAdd() {
    const item = buildQuickAddItem();
    const product = item ? catalog.find((p) => p.id === item.productId) : null;
    if (!item || !product) return;

    const calc = calculateLine(item, product);
    if (calc.actualQty <= 0) {
      showToast('Vui lòng nhập số lượng lớn hơn 0.');
      return;
    }

    currentOrder.items.push({ uid: makeUid(), ...item });
    persistCurrentOrder();
    renderOrder();

    // Reset quantity fields for fast next entry
    $('qaQty').value = '';
    $('qaBoxes').value = '';
    $('qaLoose').value = '';
    updateQuickAddPreview();
    showToast(`Đã thêm "${product.name}" (${calc.packingText}) vào đơn.`);
  }

  // === TÍNH CẮT GẠCH & TIỀN CÔNG CẮT THEO KÍCH THƯỚC ===
  function syncCutProductDefaults() {
    const product = catalog.find((p) => p.id === $('cutProduct').value);
    if (!product) return;

    const dims = parseTileDimensionsCm(product);
    const orientSel = $('cutOrientation');

    if (dims.sideA === dims.sideB) {
      orientSel.innerHTML = `<option value="${dims.sideB}x${dims.sideA}">Gạch vuông ${dims.sideA}×${dims.sideB} cm (thanh dài ${dims.sideB} cm)</option>`;
    } else {
      orientSel.innerHTML = `
        <option value="${dims.sideB}x${dims.sideA}">Thanh dài ${dims.sideB} cm (chia cạnh ${dims.sideA} cm)</option>
        <option value="${dims.sideA}x${dims.sideB}">Thanh dài ${dims.sideA} cm (chia cạnh ${dims.sideB} cm)</option>
      `;
    }

    const rate = findCuttingRateForSize(dims.sizeKey, cuttingRates);
    $('cutSizeBadge').textContent = dims.sizeKey;
    $('cutSellRate').value = rate.sellRate;
    $('cutCostRate').value = rate.costRate;

    renderCuttingCalculation();
  }

  function getCutParamsFromUI() {
    const product = catalog.find((p) => p.id === $('cutProduct').value);
    const orientVal = ($('cutOrientation').value || '80x80').split('x');
    const tileLengthCm = Number(orientVal[0]) || 80;
    const tileWidthCm = Number(orientVal[1]) || 80;

    return {
      product,
      tileLengthCm,
      tileWidthCm,
      stripHeightCm: Number($('cutStripHeightCm').value) || 12,
      requiredLengthM: Number($('cutLengthM').value) || 0,
      wasteTiles: Math.floor(Number($('cutWasteTiles').value) || 0),
      cutStyle: $('cutStyle').value || 'exact_size',
      cutMode: $('cutMode').value || 'full_tile',
      cutSellRate: Number($('cutSellRate').value) || 0,
      cutCostRate: Number($('cutCostRate').value) || 0,
    };
  }

  function renderCuttingRatesTable() {
    const tbody = $('cutRatesTableBody');
    if (!tbody) return;
    tbody.innerHTML = cuttingRates
      .map(
        (r) => `
        <tr>
          <td><strong>${escapeHtml(r.label)}</strong> <span class="cut-size-tag">${escapeHtml(r.sizeKey)}</span></td>
          <td class="num">
            <input class="input input-inline input-price mono" type="number" min="0" step="500"
              data-cut-rate-id="${escapeHtml(r.id)}" data-cut-rate-field="sellRate" value="${r.sellRate}" />
          </td>
          <td class="num cost-cell internal-only">
            <input class="input input-inline input-price input-cost mono" type="number" min="0" step="500"
              data-cut-rate-id="${escapeHtml(r.id)}" data-cut-rate-field="costRate" value="${r.costRate}" />
          </td>
        </tr>
      `
      )
      .join('');
  }

  function renderCuttingCalculation() {
    const area = $('cutResultArea');
    if (!area) return;

    const params = getCutParamsFromUI();
    const res = calculateTileCutting(params);
    const prodName = params.product ? params.product.name : 'Gạch';

    if (!res.valid) {
      area.innerHTML = `
        <div class="cut-steps-box" style="grid-column:1 / -1;">
          <span style="color:var(--text-muted);">${escapeHtml(res.error || 'Nhập tổng số mét dài khách cần để tính số viên cần cắt và tiền công cắt.')}</span>
        </div>
      `;
      return;
    }

    const styleLabel = res.cutStyle === 'even_split' ? 'Chia đều' : 'Đúng kích thước';
    const remainderDesc = res.isExactDivisible
      ? `chia khít, dư 0 cm → chỉ cần <strong>${res.cutsPerFullTile} nhát cắt/viên</strong>`
      : res.cutStyle === 'even_split'
      ? `chia đều thành <strong>${formatQty(res.actualStripHeightCm)} cm/thanh</strong>, không dư biên → chỉ cần <strong>${res.cutsPerFullTile} nhát cắt/viên</strong>`
      : `dư biên ${formatQty(res.remainderCm)} cm → cần <strong>${res.cutsPerFullTile} nhát cắt/viên</strong>`;

    const spareText =
      res.spareStrips > 0
        ? ` (thu được ${res.totalStripsProduced} thanh, dư ${res.spareStrips} thanh dự phòng)`
        : ' (vừa tròn số thanh)';

    const wasteDetail = res.wasteTiles > 0 ? ` + ${res.wasteTiles} viên hao hụt` : '';

    const altNoteHtml =
      res.lastTileStrips > 0 && res.totalCutMetersFull !== res.totalCutMetersExact
        ? `<div class="cut-note">
             💡 <strong>Viên cuối (${escapeHtml(styleLabel)}):</strong>
             Cắt trọn viên = <strong>${formatQty(res.totalCutMetersFull)} m</strong> (${formatVND(res.cutSellTotalFull)} đ) ·
             Chỉ xẻ đúng ${res.lastTileStrips} thanh cuối = <strong>${formatQty(res.totalCutMetersExact)} m</strong> (${formatVND(res.cutSellTotalExact)} đ).
           </div>`
        : '';

    const cmp = res.comparison;
    const cmpStatusHtml = res.isExactDivisible
      ? `<span class="preview-pill pill-blue">Chia khít (MOD(${res.tileWidthCm}, ${formatQty(res.stripHeightCm)}) = 0) — 2 kiểu cắt cho cùng kết quả</span>`
      : cmp.savedMoney > 0
      ? `<span class="preview-pill pill-green">Chia đều tiết kiệm ${formatQty(cmp.savedMeters)} m (${formatVND(cmp.savedMoney)} đ công cắt)</span>`
      : '';

    const compareRowsHtml = [cmp.exactSize, cmp.evenSplit]
      .map((opt) => {
        const isActive = opt.styleKey === res.cutStyle;
        return `
          <tr class="${isActive ? 'cut-style-active' : ''}" data-select-cut-style="${opt.styleKey}">
            <td>
              <span class="cut-style-radio">
                <span class="cut-style-dot"></span>
                <span>${escapeHtml(opt.label)}</span>
              </span>
            </td>
            <td><strong class="mono">${formatQty(opt.actualStripHeightCm)} cm</strong> <span style="color:var(--text-muted);font-size:12px;">(${escapeHtml(opt.heightNote)})</span></td>
            <td class="num mono"><strong>${opt.cutsPerFullTile}</strong></td>
            <td class="num mono">${opt.totalCuts}</td>
            <td class="num mono"><strong>${formatQty(opt.totalCutMeters)} m</strong></td>
            <td class="num mono"><strong style="color:var(--primary);">${formatVND(opt.cutSellTotal)} đ</strong></td>
          </tr>
        `;
      })
      .join('');

    area.innerHTML = `
      <div class="cut-steps-box">
        <div class="cut-steps-title">📐 Cách tính cụ thể (${escapeHtml(prodName)} · Kiểu: ${escapeHtml(styleLabel)} · Bản thực tế ${formatQty(res.actualStripHeightCm)} cm):</div>
        <ul class="cut-steps-list">
          <li><strong>Số thanh cần:</strong> <span class="mono">⌈${formatQty(res.requiredLengthM)} ÷ ${formatQty(res.stripLengthM)}⌉ = <strong>${res.stripsNeeded} thanh</strong></span></li>
          <li><strong>Số thanh / viên:</strong> <span class="mono">⌊${res.tileWidthCm} ÷ ${formatQty(res.stripHeightCm)}⌋ = <strong>${res.stripsPerTile} thanh</strong></span> (${remainderDesc})</li>
          <li><strong>Số viên cần cắt:</strong> <span class="mono">⌈${res.stripsNeeded} ÷ ${res.stripsPerTile}⌉${wasteDetail} = <strong>${res.tilesNeeded} viên</strong></span>${spareText}</li>
          <li><strong>Tổng mét tới cắt:</strong> <span class="mono">${res.totalCuts} nhát × ${formatQty(res.stripLengthM)} m = <strong>${formatQty(res.totalCutMeters)} m</strong></span></li>
          <li><strong>Thành tiền công cắt:</strong> <span class="mono">${formatQty(res.totalCutMeters)} m × ${formatVND(res.cutSellRate)} đ = <strong>${formatVND(res.cutSellTotal)} đ</strong></span></li>
        </ul>
        ${altNoteHtml}
      </div>

      <div class="cut-summary-box">
        <div class="cut-summary-metrics">
          <div>
            <div class="cut-metric-label">Số viên gạch cần cắt</div>
            <div class="cut-metric-val mono">${res.tilesNeeded} viên</div>
            <div class="cut-metric-sub">${escapeHtml(res.tilePackingText)} · ${formatQty(res.tileAreaM2)} m²</div>
          </div>
          <div>
            <div class="cut-metric-label">Tiền công cắt (${escapeHtml(styleLabel)})</div>
            <div class="cut-metric-val mono" style="color:#fde68a;">${formatVND(res.cutSellTotal)} đ</div>
            <div class="cut-metric-sub">${formatQty(res.totalCutMeters)} m × ${formatVND(res.cutSellRate)} đ/m</div>
          </div>
          <div>
            <div class="cut-metric-label">Tiền gạch cắt</div>
            <div class="cut-metric-val mono">${res.tileSellTotal > 0 ? formatVND(res.tileSellTotal) + ' đ' : 'Chưa giá'}</div>
            <div class="cut-metric-sub">${params.product && params.product.sellPrice > 0 ? formatVND(params.product.sellPrice) + ' đ/m²' : 'Nhập giá trong Danh mục'}</div>
          </div>
          <div>
            <div class="cut-metric-label">Tổng (Gạch + Công cắt)</div>
            <div class="cut-metric-val mono">${formatVND(res.combinedSellTotal)} đ</div>
            <div class="cut-metric-sub internal-only">Lãi dự kiến: ${formatVND(res.combinedProfit)} đ</div>
          </div>
        </div>

        <div class="cut-actions">
          <button id="btnAddCutBoth" class="btn btn-accent btn-sm" type="button" style="flex:1;">
            + Thêm Gạch cắt &amp; Công cắt vào BÁN HÀNG
          </button>
          <button id="btnAddCutLaborOnly" class="btn btn-sm" type="button">
            + Chỉ thêm Công cắt
          </button>
        </div>
      </div>

      <div class="cut-compare-wrap">
        <div class="cut-compare-head">
          <strong>⚖️ So sánh 2 kiểu cắt (bấm trực tiếp vào dòng để chọn):</strong>
          ${cmpStatusHtml}
        </div>
        <div class="table-wrap">
          <table class="cut-compare-table">
            <thead>
              <tr>
                <th>Kiểu cắt</th>
                <th>Kích thước thực tế</th>
                <th class="num">Nhát/viên</th>
                <th class="num">Tổng số nhát</th>
                <th class="num">Tổng mét tới</th>
                <th class="num">Thành tiền (VNĐ)</th>
              </tr>
            </thead>
            <tbody>${compareRowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;
  }

  function addCuttingToOrder(includeTiles) {
    const params = getCutParamsFromUI();
    const res = calculateTileCutting(params);
    if (!res.valid || !params.product) {
      showToast('Vui lòng nhập số mét dài hợp lệ trước khi thêm.');
      return;
    }

    const dims = parseTileDimensionsCm(params.product);
    const styleNote = res.cutStyle === 'even_split'
      ? `Chia đều ${formatQty(res.actualStripHeightCm)}cm`
      : `Đúng ${formatQty(res.actualStripHeightCm)}cm`;

    if (includeTiles) {
      currentOrder.items.push({
        uid: makeUid(),
        productId: params.product.id,
        inputMode: 'tiles',
        tiles: res.tilesNeeded,
        sellPrice: params.product.sellPrice || 0,
        costPrice: params.product.costPrice || 0,
        note: `Gạch cắt len (${styleNote} · ${formatQty(res.requiredLengthM)}m dài · ${res.tilesNeeded} viên)`,
      });
    }

    // Đảm bảo mục "Công cắt" có trong danh mục
    let laborProd = catalog.find((p) => p.id === 'cong-cat');
    if (!laborProd) {
      laborProd = {
        id: 'cong-cat',
        name: 'Công cắt',
        group: 'gach',
        unit: 'm',
        isTile: false,
        m2PerTile: 0,
        tilesPerBox: 0,
        sellPrice: res.cutSellRate,
        costPrice: res.cutCostRate,
        note: 'Phí gia công cắt gạch',
      };
      catalog.push(laborProd);
      persistCatalog();
    }

    currentOrder.items.push({
      uid: makeUid(),
      productId: laborProd.id,
      inputMode: 'qty',
      quantity: res.totalCutMeters,
      sellPrice: res.cutSellRate,
      costPrice: res.cutCostRate,
      note: `Cắt ${dims.sizeKey} (${styleNote} · ${res.tilesNeeded} viên × ${res.cutsPerFullTile} nhát)`,
    });

    persistCurrentOrder();
    renderOrder();
    showToast(
      includeTiles
        ? `Đã thêm ${res.tilesNeeded} viên ${params.product.name} + ${formatQty(res.totalCutMeters)} m công cắt vào BÁN HÀNG.`
        : `Đã thêm ${formatQty(res.totalCutMeters)} m công cắt (${formatVND(res.cutSellTotal)} đ) vào BÁN HÀNG.`
    );
  }

  // === RENDER ORDER TAB ===
  function syncOrderMetaInputs() {
    $('orderCustomerName').value = currentOrder.customerName || '';
    $('orderCustomerAddress').value = currentOrder.customerAddress || '';
    $('orderDate').value = currentOrder.date || new Date().toISOString().slice(0, 10);
    $('orderNote').value = currentOrder.note || '';
    $('orderDiscount').value = currentOrder.discount || 0;
    $('orderExtraCost').value = currentOrder.extraCost || 0;
  }

  function renderOrder() {
    const catalogMap = getCatalogMap();
    const summary = calculateOrderSummary(
      currentOrder.items,
      catalogMap,
      currentOrder.extraCost,
      currentOrder.discount
    );

    $('navOrderCount').textContent = currentOrder.items.length;

    // Print header
    $('printCustomer').textContent = currentOrder.customerName || 'Khách lẻ';
    $('printAddress').textContent = currentOrder.customerAddress || '—';
    $('printDate').textContent = currentOrder.date || new Date().toISOString().slice(0, 10);
    $('printNoteWrap').textContent = currentOrder.note ? 'Ghi chú: ' + currentOrder.note : '';

    // KPI Strip
    const boxSummaryText =
      summary.totalBoxes > 0 || summary.totalLooseTiles > 0
        ? `${formatVND(summary.totalBoxes)} thùng${summary.totalLooseTiles > 0 ? ` + ${summary.totalLooseTiles} viên` : ''}`
        : '0 thùng';
    $('kpiBoxes').textContent = boxSummaryText;
    $('kpiM2').textContent = `Tổng diện tích gạch: ${formatQty(summary.totalTileM2)} m²`;

    $('kpiSell').textContent = `${formatVND(summary.grandSell)} đ`;
    $('kpiSellSub').textContent =
      summary.discountVal > 0
        ? `Tạm tính ${formatVND(summary.subtotalSell)} đ − CK ${formatVND(summary.discountVal)} đ`
        : `${currentOrder.items.length} hạng mục vật tư`;

    $('kpiCost').textContent = `${formatVND(summary.grandCost)} đ`;
    $('kpiCostSub').textContent =
      summary.extraCostVal > 0
        ? `Hàng ${formatVND(summary.subtotalCost)} đ + CP khác ${formatVND(summary.extraCostVal)} đ`
        : 'Tổng giá vốn hàng hóa';

    const profitCard = $('kpiProfitCard');
    profitCard.classList.toggle('profit', summary.netProfit >= 0);
    profitCard.classList.toggle('loss', summary.netProfit < 0);
    $('kpiProfit').textContent = `${summary.netProfit >= 0 ? '+' : ''}${formatVND(summary.netProfit)} đ`;
    $('kpiProfitSub').textContent =
      `Tỷ suất lợi nhuận: ${formatPct(summary.netMarginPct)}` +
      (summary.missingCostCount > 0 ? ` · ⚠️ ${summary.missingCostCount} dòng chưa có giá nhập` : '');

    // Summary card
    $('sumSubSell').textContent = `${formatVND(summary.subtotalSell)} đ`;
    $('sumGrandSell').textContent = `${formatVND(summary.grandSell)} đ`;
    $('sumSubCost').textContent = `${formatVND(summary.subtotalCost)} đ`;
    $('sumNetProfit').textContent = `${summary.netProfit >= 0 ? '+' : ''}${formatVND(summary.netProfit)} đ (${formatPct(summary.netMarginPct)})`;
    $('sumNetProfitRow').style.color = summary.netProfit >= 0 ? 'var(--green)' : 'var(--red)';

    const warnEl = $('sumMissingWarning');
    if (summary.missingCostCount > 0) {
      warnEl.style.display = 'block';
      warnEl.textContent = `⚠️ Lưu ý: Có ${summary.missingCostCount} hạng mục chưa nhập "Đơn giá nhập", nên lãi gộp đang chưa trừ phần vốn của các dòng đó.`;
    } else {
      warnEl.style.display = 'none';
    }

    // Group breakdown bars
    renderGroupBreakdown(summary);

    // Table body
    const tbody = $('orderTableBody');
    if (summary.computedLines.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="11">
            <div class="empty-state">
              <h3>Chưa có vật tư nào trong đơn</h3>
              <p>Chọn loại gạch ở khung phía trên rồi nhập số m² khách cần, hoặc nhấn <strong>"Tải mẫu Vinh Hiền"</strong> để xem dữ liệu thực tế từ file của bạn.</p>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    const groupOrder = ['gach', 'ngoi', 'phukien'];
    let html = '';
    let stt = 0;

    for (const grpKey of groupOrder) {
      const grpLines = summary.computedLines.filter(
        (entry) => (entry.product ? entry.product.group : 'gach') === grpKey
      );
      if (grpLines.length === 0) continue;

      const grp = GROUPS[grpKey];
      html += `
        <tr class="group-row">
          <td colspan="11">${escapeHtml(grp.roman + '. ' + grp.name)}</td>
        </tr>
      `;

      for (const { item, product, calc } of grpLines) {
        stt += 1;
        const pName = product ? product.name : item.productId;
        const unit = product ? product.unit : '';
        const specSub = calc.isTile
          ? `${product.m2PerTile} m²/viên · ${product.tilesPerBox} viên/thùng (${calc.m2PerBox} m²/thùng)`
          : `ĐVT: ${unit}`;

        const profitClass = !calc.hasCost
          ? 'profit-zero'
          : calc.profit > 0
          ? 'profit-pos'
          : calc.profit < 0
          ? 'profit-neg'
          : 'profit-zero';

        const qtyEditorHtml = renderInlineQtyEditor(item, product, calc);

        const packingHtml = calc.isTile
          ? `
            <span class="packing-badge">${escapeHtml(calc.packingText)}</span>
            <div class="packing-sub">
              ${calc.totalTiles} viên${item.inputMode === 'm2_exact' ? ' (ước tính)' : ''}
              ${
                calc.looseTiles > 0 && item.inputMode === 'm2'
                  ? `<button class="btn-ghost no-print" data-action="round-box" data-uid="${escapeHtml(item.uid)}" style="border:none;padding:0 4px;font-size:11px;cursor:pointer;color:var(--accent);text-decoration:underline;" title="Làm tròn lên ${calc.fullBoxesIfRounded} thùng (${formatQty(calc.fullBoxM2)} m²)">→ Tròn ${calc.fullBoxesIfRounded}th</button>`
                  : ''
              }
            </div>
          `
          : `<span style="color:var(--text-muted);">${formatQty(calc.actualQty)} ${escapeHtml(unit)}</span>`;

        html += `
          <tr data-uid="${escapeHtml(item.uid)}">
            <td style="text-align:center;color:var(--text-muted);font-weight:600;">${stt}</td>
            <td>
              <div class="cell-product-name">${escapeHtml(pName)}</div>
              <div class="cell-product-sub">${escapeHtml(specSub)}${item.note ? ' · ' + escapeHtml(item.note) : ''}</div>
            </td>
            <td>${qtyEditorHtml}</td>
            <td data-cell="packing">${packingHtml}</td>
            <td class="num mono" data-cell="actualQty">
              <strong>${formatQty(calc.actualQty)}</strong> <span style="color:var(--text-muted);font-size:11.5px;">${escapeHtml(unit)}</span>
              ${calc.isTile && calc.diffM2 > 0 ? `<div style="font-size:11px;color:var(--text-light);">+${formatQty(calc.diffM2)} m²</div>` : ''}
            </td>
            <td class="num">
              <input class="input input-inline input-price mono" type="number" min="0" step="500"
                data-field="sellPrice" data-uid="${escapeHtml(item.uid)}" value="${calc.sellPrice}" />
            </td>
            <td class="num cost-cell internal-only">
              <input class="input input-inline input-price input-cost mono" type="number" min="0" step="500"
                data-field="costPrice" data-uid="${escapeHtml(item.uid)}" value="${calc.hasCost ? calc.costPrice : ''}" placeholder="Nhập giá..." />
            </td>
            <td class="num mono" data-cell="sellTotal"><strong>${formatVND(calc.sellTotal)}</strong></td>
            <td class="num mono cost-cell internal-only" data-cell="costTotal">${calc.hasCost ? formatVND(calc.costTotal) : '<span style="color:var(--text-light);">—</span>'}</td>
            <td class="num mono internal-only ${profitClass}" data-cell="profit">
              ${
                calc.hasCost
                  ? `${calc.profit >= 0 ? '+' : ''}${formatVND(calc.profit)}<div style="font-size:11px;font-weight:500;">${formatPct(calc.marginPct)}</div>`
                  : '<span style="font-size:11.5px;font-weight:500;">Chưa có vốn</span>'
              }
            </td>
            <td class="no-print" style="text-align:center;">
              <button class="btn-danger-ghost" type="button" data-action="delete-row" data-uid="${escapeHtml(item.uid)}" title="Xóa dòng này">✕</button>
            </td>
          </tr>
        `;
      }

      const gSum = summary.byGroup[grpKey];
      const gMargin = gSum.sellTotal > 0 ? (gSum.profit / gSum.sellTotal) * 100 : 0;
      html += `
        <tr class="subtotal-row" data-subtotal-group="${grpKey}">
          <td colspan="6">Cộng ${escapeHtml(grp.roman)} — ${escapeHtml(grp.shortName)}</td>
          <td class="internal-only"></td>
          <td class="num mono" data-sub-cell="sell">${formatVND(gSum.sellTotal)}</td>
          <td class="num mono internal-only" data-sub-cell="cost">${formatVND(gSum.costTotal)}</td>
          <td class="num mono internal-only" data-sub-cell="profit">${formatVND(gSum.profit)} (${formatPct(gMargin)})</td>
          <td class="no-print"></td>
        </tr>
      `;
    }

    html += `
      <tr class="grand-total-row" data-grand-total="true">
        <td colspan="6">TỔNG CỘNG TOÀN BỘ</td>
        <td class="internal-only"></td>
        <td class="num mono" data-grand-cell="sell">${formatVND(summary.subtotalSell)}</td>
        <td class="num mono internal-only" data-grand-cell="cost">${formatVND(summary.subtotalCost)}</td>
        <td class="num mono internal-only" data-grand-cell="profit">${formatVND(summary.subtotalProfit)} (${formatPct(summary.grossMarginPct)})</td>
        <td class="no-print"></td>
      </tr>
    `;

    tbody.innerHTML = html;
  }

  function renderInlineQtyEditor(item, product, calc) {
    const uid = escapeHtml(item.uid);
    if (!calc.isTile) {
      return `
        <div class="inline-qty-group">
          <input class="input input-inline input-compact mono" type="number" min="0" step="any"
            data-field="quantity" data-uid="${uid}" value="${item.quantity ?? 0}" />
          <span style="font-size:12px;color:var(--text-muted);">${escapeHtml(product ? product.unit : '')}</span>
        </div>
      `;
    }

    if (item.inputMode === 'boxes') {
      return `
        <div class="inline-qty-group">
          <input class="input input-inline mono" style="width:62px;text-align:right;" type="number" min="0" step="1"
            data-field="boxes" data-uid="${uid}" value="${item.boxes ?? 0}" title="Số thùng" />
          <span style="font-size:11.5px;color:var(--text-muted);">th</span>
          <input class="input input-inline mono" style="width:48px;text-align:right;" type="number" min="0" step="1"
            data-field="looseTiles" data-uid="${uid}" value="${item.looseTiles ?? 0}" title="Viên lẻ" />
          <span style="font-size:11.5px;color:var(--text-muted);">v</span>
        </div>
      `;
    }

    if (item.inputMode === 'tiles') {
      return `
        <div class="inline-qty-group">
          <input class="input input-inline input-compact mono" type="number" min="0" step="1"
            data-field="tiles" data-uid="${uid}" value="${item.tiles ?? 0}" />
          <span style="font-size:12px;color:var(--text-muted);">viên</span>
        </div>
      `;
    }

    return `
      <div class="inline-qty-group">
        <input class="input input-inline input-compact mono" type="number" min="0" step="any"
          data-field="requestedM2" data-uid="${uid}" value="${item.requestedM2 ?? 0}" />
        <span style="font-size:12px;color:var(--text-muted);">m²${item.inputMode === 'm2_exact' ? ' (đúng)' : ''}</span>
      </div>
    `;
  }

  function renderGroupBreakdown(summary) {
    const container = $('groupBreakdown');
    const maxSell = Math.max(
      1,
      summary.byGroup.gach.sellTotal,
      summary.byGroup.ngoi.sellTotal,
      summary.byGroup.phukien.sellTotal
    );

    const rows = ['gach', 'ngoi', 'phukien'].map((key) => {
      const grp = GROUPS[key];
      const data = summary.byGroup[key];
      const pctOfTotal = summary.subtotalSell > 0 ? (data.sellTotal / summary.subtotalSell) * 100 : 0;
      const barWidth = data.sellTotal > 0 ? Math.max(3, (data.sellTotal / maxSell) * 100) : 0;
      return `
        <div class="breakdown-item">
          <div class="breakdown-head">
            <span><strong>${escapeHtml(grp.roman + '. ' + grp.shortName)}</strong> <span style="color:var(--text-muted);">(${data.count} mục)</span></span>
            <span class="mono">
              <strong>${formatVND(data.sellTotal)} đ</strong> (${formatPct(pctOfTotal)})
              <span class="internal-only" style="color:var(--green);margin-left:6px;">· Lãi ${formatVND(data.profit)} đ</span>
            </span>
          </div>
          <div class="breakdown-bar-track">
            <div class="breakdown-bar-fill" style="width:${barWidth.toFixed(1)}%;background:${grp.color};"></div>
          </div>
        </div>
      `;
    });

    container.innerHTML = rows.join('');
  }

  // === CONVERTER TAB ===
  function renderConverter() {
    const product = catalog.find((p) => p.id === $('convProduct').value);
    if (!product) return;

    const mode = $('convMode').value;
    const isBoxes = mode === 'boxes';
    $('convSingleField').style.display = isBoxes ? 'none' : '';
    $('convBoxesField').style.display = isBoxes ? '' : 'none';
    $('convRoundWrap').style.display = mode === 'm2' ? 'inline-flex' : 'none';
    $('convQtyLabel').textContent = mode === 'tiles' ? 'Tổng số viên' : 'Số m² khách cần';

    const item = {
      productId: product.id,
      inputMode: mode,
      requestedM2: Number($('convQty').value) || 0,
      boxes: Math.floor(Number($('convBoxes').value) || 0),
      looseTiles: Math.floor(Number($('convLoose').value) || 0),
      tiles: Math.floor(Number($('convQty').value) || 0),
      roundFullBox: mode === 'm2' ? $('convRoundFull').checked : false,
      sellPrice: product.sellPrice,
      costPrice: product.costPrice,
    };

    const calc = calculateLine(item, product);

    $('convResultBox').innerHTML = `
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.04em;opacity:0.8;">Tư vấn xuất kho / giao khách</div>
      <div class="converter-big mono">${escapeHtml(calc.packingText)}</div>
      <div style="font-size:13px;opacity:0.9;">
        ${
          calc.looseTiles > 0 && mode === 'm2' && !item.roundFullBox
            ? `Gợi ý lấy tròn thùng: <strong>${calc.fullBoxesIfRounded} thùng</strong> (${formatQty(calc.fullBoxM2)} m²)`
            : `Đóng gói ${product.tilesPerBox} viên/thùng (${calc.m2PerBox} m²/thùng)`
        }
      </div>
      <div class="converter-stats">
        <div>
          <div class="converter-stat-label">Tổng số viên</div>
          <div class="converter-stat-val mono">${formatVND(calc.totalTiles)} viên</div>
        </div>
        <div>
          <div class="converter-stat-label">Diện tích thực (m²)</div>
          <div class="converter-stat-val mono">${formatQty(calc.actualQty)} m²</div>
        </div>
        <div>
          <div class="converter-stat-label">Quy cách thùng</div>
          <div class="converter-stat-val mono">${calc.m2PerBox} m²/thùng</div>
        </div>
        <div>
          <div class="converter-stat-label">Tạm tính bán</div>
          <div class="converter-stat-val mono">${calc.sellPrice > 0 ? formatVND(calc.sellTotal) + ' đ' : 'Chưa có giá'}</div>
        </div>
      </div>
    `;

    // Bảng so sánh tất cả loại gạch với cùng diện tích m²
    const compareM2 = mode === 'm2' ? Math.max(0, Number($('convQty').value) || 0) : calc.actualQty;
    $('convCompareM2Label').textContent = formatQty(compareM2);

    const tileProducts = catalog.filter((p) => p.isTile && p.m2PerTile > 0 && p.tilesPerBox > 0);
    $('convCompareBody').innerHTML = tileProducts
      .map((p) => {
        const c = calculateLine(
          {
            productId: p.id,
            inputMode: 'm2',
            requestedM2: compareM2,
            roundFullBox: $('convRoundFull').checked,
            sellPrice: p.sellPrice,
            costPrice: p.costPrice,
          },
          p
        );
        const isSelected = p.id === product.id;
        return `
          <tr style="${isSelected ? 'background:#eef3f9;' : ''}">
            <td><strong>${escapeHtml(p.name)}</strong></td>
            <td class="num mono">${p.m2PerTile}</td>
            <td class="num mono">${p.tilesPerBox}</td>
            <td class="num mono">${c.m2PerBox}</td>
            <td><span class="packing-badge">${escapeHtml(c.packingText)}</span></td>
            <td class="num mono">${formatQty(c.actualQty)} m²</td>
            <td class="num mono">${p.sellPrice > 0 ? formatVND(p.sellPrice) : '<span style="color:var(--text-light);">—</span>'}</td>
            <td class="num mono"><strong>${p.sellPrice > 0 ? formatVND(c.sellTotal) : '—'}</strong></td>
            <td style="text-align:center;">
              <button class="btn btn-sm" type="button" data-action="conv-quick-add" data-pid="${escapeHtml(p.id)}" data-m2="${compareM2}">+ Đơn</button>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  // === CATALOG TAB ===
  function renderCatalogTable() {
    const query = ($('catalogSearch').value || '').trim().toLowerCase();
    const grpFilter = $('catalogGroupFilter').value;

    const filtered = catalog.filter((p) => {
      if (grpFilter !== 'all' && p.group !== grpFilter) return false;
      if (query && !(p.name.toLowerCase().includes(query) || (p.note || '').toLowerCase().includes(query))) {
        return false;
      }
      return true;
    });

    const tbody = $('catalogTableBody');
    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="10"><div class="empty-state">Không tìm thấy vật tư phù hợp.</div></td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((p) => {
        const grp = GROUPS[p.group] || GROUPS.gach;
        const m2PerBox = p.isTile && p.m2PerTile && p.tilesPerBox ? roundDecimals(p.m2PerTile * p.tilesPerBox, 3) : null;
        const unitProfit = p.sellPrice > 0 && p.costPrice > 0 ? p.sellPrice - p.costPrice : null;
        const unitMargin = unitProfit !== null && p.sellPrice > 0 ? (unitProfit / p.sellPrice) * 100 : 0;

        return `
          <tr>
            <td>
              <div class="cell-product-name">${escapeHtml(p.name)}</div>
              ${p.note ? `<div class="cell-product-sub">${escapeHtml(p.note)}</div>` : ''}
            </td>
            <td><span class="preview-pill pill-blue">${escapeHtml(grp.roman + '. ' + grp.shortName)}</span></td>
            <td style="text-align:center;">${escapeHtml(p.unit)}</td>
            <td class="num mono">${p.isTile ? p.m2PerTile : '—'}</td>
            <td class="num mono">${p.isTile ? p.tilesPerBox : '—'}</td>
            <td class="num mono">${m2PerBox !== null ? m2PerBox : '—'}</td>
            <td class="num">
              <input class="input input-inline input-price mono" type="number" min="0" step="500"
                data-cat-field="sellPrice" data-pid="${escapeHtml(p.id)}" value="${p.sellPrice || 0}" />
            </td>
            <td class="num cost-cell internal-only">
              <input class="input input-inline input-price input-cost mono" type="number" min="0" step="500"
                data-cat-field="costPrice" data-pid="${escapeHtml(p.id)}" value="${p.costPrice || ''}" placeholder="Nhập giá..." />
            </td>
            <td class="num mono internal-only ${unitProfit > 0 ? 'profit-pos' : unitProfit < 0 ? 'profit-neg' : 'profit-zero'}">
              ${unitProfit !== null ? `${unitProfit >= 0 ? '+' : ''}${formatVND(unitProfit)} (${formatPct(unitMargin)})` : '—'}
            </td>
            <td style="text-align:center;">
              <button class="btn btn-sm btn-ghost" type="button" data-action="edit-product" data-pid="${escapeHtml(p.id)}" title="Sửa quy cách">✏️</button>
              <button class="btn-danger-ghost" type="button" data-action="delete-product" data-pid="${escapeHtml(p.id)}" title="Xóa vật tư">✕</button>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  // === PRODUCT MODAL ===
  function openProductModal(productId) {
    const product = productId ? catalog.find((p) => p.id === productId) : null;
    $('productModalTitle').textContent = product ? 'Chỉnh sửa vật tư' : 'Thêm loại gạch / vật tư mới';
    $('pmId').value = product ? product.id : '';
    $('pmName').value = product ? product.name : '';
    $('pmGroup').value = product ? product.group : 'gach';
    $('pmUnit').value = product ? product.unit : 'm²';
    $('pmIsTile').checked = product ? Boolean(product.isTile) : true;
    $('pmM2PerTile').value = product && product.m2PerTile ? product.m2PerTile : '';
    $('pmTilesPerBox').value = product && product.tilesPerBox ? product.tilesPerBox : '';
    $('pmSellPrice').value = product ? product.sellPrice || 0 : 0;
    $('pmCostPrice').value = product ? product.costPrice || 0 : 0;
    $('pmNote').value = product ? product.note || '' : '';

    toggleModalTileFields();
    $('productModalBackdrop').classList.add('open');
  }

  function closeProductModal() {
    $('productModalBackdrop').classList.remove('open');
  }

  function toggleModalTileFields() {
    const show = $('pmIsTile').checked;
    $('pmM2Field').style.display = show ? '' : 'none';
    $('pmTilesField').style.display = show ? '' : 'none';
  }

  function handleSaveProductForm(e) {
    e.preventDefault();
    const id = $('pmId').value.trim();
    const isTile = $('pmIsTile').checked;
    const m2PerTile = isTile ? Number($('pmM2PerTile').value) || 0 : 0;
    const tilesPerBox = isTile ? Math.max(1, Math.round(Number($('pmTilesPerBox').value) || 1)) : 0;

    if (isTile && m2PerTile <= 0) {
      showToast('Vui lòng nhập diện tích 1 viên (m²/viên) lớn hơn 0.');
      return;
    }

    const record = {
      id: id || 'custom_' + Date.now().toString(36),
      name: $('pmName').value.trim(),
      group: $('pmGroup').value,
      unit: $('pmUnit').value.trim() || (isTile ? 'm²' : 'cái'),
      isTile,
      m2PerTile,
      tilesPerBox,
      sellPrice: Math.max(0, Math.round(Number($('pmSellPrice').value) || 0)),
      costPrice: Math.max(0, Math.round(Number($('pmCostPrice').value) || 0)),
      note: $('pmNote').value.trim(),
    };

    const idx = catalog.findIndex((p) => p.id === record.id);
    if (idx >= 0) {
      catalog[idx] = record;
      showToast(`Đã cập nhật "${record.name}".`);
    } else {
      catalog.unshift(record);
      showToast(`Đã thêm "${record.name}" vào danh mục.`);
    }

    persistCatalog();
    populateProductSelects();
    renderCatalogTable();
    renderOrder();
    closeProductModal();
  }

  // === HISTORY TAB ===
  function renderHistory() {
    $('navHistoryCount').textContent = savedOrders.length;
    const container = $('historyContainer');
    if (savedOrders.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>Chưa có đơn hàng nào được lưu</h3>
          <p>Nhấn nút <strong>"💾 Lưu đơn"</strong> ở tab Lập đơn để lưu lại báo giá của khách hàng.</p>
        </div>
      `;
      return;
    }

    const catalogMap = getCatalogMap();
    const rows = savedOrders
      .map((ord) => {
        const s = calculateOrderSummary(ord.items || [], catalogMap, ord.extraCost, ord.discount);
        return `
          <tr>
            <td class="mono">${escapeHtml(ord.date || '')}</td>
            <td>
              <strong>${escapeHtml(ord.customerName || 'Khách lẻ')}</strong>
              <div class="cell-product-sub">${escapeHtml(ord.customerAddress || '')}</div>
            </td>
            <td class="mono">${(ord.items || []).length} mục · ${s.totalBoxes} thùng${s.totalLooseTiles ? ' +' + s.totalLooseTiles + 'v' : ''}</td>
            <td class="num mono"><strong>${formatVND(s.grandSell)} đ</strong></td>
            <td class="num mono internal-only">${formatVND(s.grandCost)} đ</td>
            <td class="num mono internal-only ${s.netProfit >= 0 ? 'profit-pos' : 'profit-neg'}">
              ${s.netProfit >= 0 ? '+' : ''}${formatVND(s.netProfit)} đ (${formatPct(s.netMarginPct)})
            </td>
            <td style="text-align:right;white-space:nowrap;">
              <button class="btn btn-sm btn-primary" type="button" data-action="load-saved" data-oid="${escapeHtml(ord.savedId)}">Mở lại</button>
              <button class="btn-danger-ghost" type="button" data-action="delete-saved" data-oid="${escapeHtml(ord.savedId)}" title="Xóa">✕</button>
            </td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Ngày</th>
              <th>Khách hàng</th>
              <th>Quy mô đơn</th>
              <th class="num">Khách trả</th>
              <th class="num internal-only">Tổng vốn</th>
              <th class="num internal-only">Lãi ròng</th>
              <th style="text-align:right;">Thao tác</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  // === EXPORT / COPY / PRINT ===
  function copyZaloQuote() {
    const catalogMap = getCatalogMap();
    const s = calculateOrderSummary(currentOrder.items, catalogMap, currentOrder.extraCost, currentOrder.discount);
    if (s.computedLines.length === 0) {
      showToast('Đơn hàng đang trống.');
      return;
    }

    const lines = [];
    lines.push('📋 BẢNG BÁO GIÁ VẬT TƯ');
    if (currentOrder.customerName) lines.push(`👤 Khách hàng: ${currentOrder.customerName}`);
    if (currentOrder.customerAddress) lines.push(`📍 Địa chỉ: ${currentOrder.customerAddress}`);
    if (currentOrder.date) lines.push(`📅 Ngày: ${currentOrder.date}`);
    lines.push('────────────────────');

    s.computedLines.forEach(({ item, product, calc }, idx) => {
      const name = product ? product.name : item.productId;
      const unit = product ? product.unit : '';
      const qtyPart = calc.isTile
        ? `${calc.packingText} (${formatQty(calc.actualQty)} m²)`
        : `${formatQty(calc.actualQty)} ${unit}`;
      lines.push(`${idx + 1}. ${name}: ${qtyPart} × ${formatVND(calc.sellPrice)}đ = ${formatVND(calc.sellTotal)}đ`);
    });

    lines.push('────────────────────');
    if (s.totalBoxes > 0 || s.totalLooseTiles > 0) {
      lines.push(`📦 Tổng gạch: ${s.totalBoxes} thùng${s.totalLooseTiles > 0 ? ' + ' + s.totalLooseTiles + ' viên' : ''} (${formatQty(s.totalTileM2)} m²)`);
    }
    if (s.discountVal > 0) {
      lines.push(`Tạm tính: ${formatVND(s.subtotalSell)} đ`);
      lines.push(`Chiết khấu: -${formatVND(s.discountVal)} đ`);
    }
    lines.push(`💰 TỔNG CỘNG: ${formatVND(s.grandSell)} đ`);
    if (currentOrder.note) lines.push(`📝 Ghi chú: ${currentOrder.note}`);

    const text = lines.join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast('Đã sao chép báo giá khách (đã ẩn giá nhập & lãi) — dán vào Zalo ngay!'),
        () => fallbackCopy(text)
      );
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast('Đã sao chép báo giá khách!');
  }

  function printCustomerQuote() {
    const wasCustomerMode = isCustomerMode;
    if (!wasCustomerMode) setCustomerMode(true);
    setTimeout(() => {
      window.print();
      if (!wasCustomerMode) setCustomerMode(false);
    }, 80);
  }

  function exportOrderCSV() {
    const catalogMap = getCatalogMap();
    const s = calculateOrderSummary(currentOrder.items, catalogMap, currentOrder.extraCost, currentOrder.discount);
    if (s.computedLines.length === 0) {
      showToast('Đơn hàng đang trống.');
      return;
    }

    const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = isCustomerMode
      ? ['STT', 'Nhóm', 'Loại vật tư', 'Quy đổi thùng/viên', 'SL thực tính', 'ĐVT', 'Đơn giá bán', 'Thành tiền bán']
      : ['STT', 'Nhóm', 'Loại vật tư', 'Quy đổi thùng/viên', 'SL thực tính', 'ĐVT', 'Đơn giá bán', 'Đơn giá nhập', 'Thành tiền bán', 'Thành tiền nhập', 'Lãi gộp'];

    const rows = [headers.map(csvEscape).join(',')];
    s.computedLines.forEach(({ product, calc }, idx) => {
      const grpName = product && GROUPS[product.group] ? GROUPS[product.group].shortName : '';
      const base = [
        idx + 1,
        grpName,
        product ? product.name : '',
        calc.packingText,
        calc.actualQty,
        product ? product.unit : '',
        calc.sellPrice,
      ];
      if (isCustomerMode) {
        rows.push([...base, calc.sellTotal].map(csvEscape).join(','));
      } else {
        rows.push([...base, calc.costPrice, calc.sellTotal, calc.costTotal, calc.profit].map(csvEscape).join(','));
      }
    });

    // UTF-8 BOM để Excel mở tiếng Việt không bị lỗi font
    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (currentOrder.customerName || 'bao-gia').replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF_-]+/g, '-');
    a.href = url;
    a.download = `${safeName}-${currentOrder.date || 'don-hang'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất file CSV (mở trực tiếp bằng Excel).');
  }

  function saveCurrentOrderToHistory() {
    if (currentOrder.items.length === 0) {
      showToast('Đơn hàng đang trống, không thể lưu.');
      return;
    }
    const snapshot = deepClone(currentOrder);
    snapshot.savedId = 'ord_' + Date.now().toString(36);
    snapshot.savedAt = new Date().toISOString();
    savedOrders.unshift(snapshot);
    persistSavedOrders();
    renderHistory();
    showToast(`Đã lưu đơn "${snapshot.customerName || 'Khách lẻ'}" vào lịch sử.`);
  }

  // === EVENT WIRING ===
  function bindEvents() {
    // Mode buttons
    $('btnModeInternal').addEventListener('click', () => setCustomerMode(false));
    $('btnModeCustomer').addEventListener('click', () => setCustomerMode(true));
    $('btnBackInternal').addEventListener('click', () => setCustomerMode(false));

    // Tabs
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Order meta fields
    $('orderCustomerName').addEventListener('input', (e) => {
      currentOrder.customerName = e.target.value;
      persistCurrentOrder();
    });
    $('orderCustomerAddress').addEventListener('input', (e) => {
      currentOrder.customerAddress = e.target.value;
      persistCurrentOrder();
    });
    $('orderDate').addEventListener('change', (e) => {
      currentOrder.date = e.target.value;
      persistCurrentOrder();
    });
    $('orderNote').addEventListener('input', (e) => {
      currentOrder.note = e.target.value;
      persistCurrentOrder();
    });
    $('orderDiscount').addEventListener('input', (e) => {
      currentOrder.discount = Number(e.target.value) || 0;
      persistCurrentOrder();
      renderOrder();
    });
    $('orderExtraCost').addEventListener('input', (e) => {
      currentOrder.extraCost = Number(e.target.value) || 0;
      persistCurrentOrder();
      renderOrder();
    });

    // Sample loaders & clear
    $('btnLoadVinhHien').addEventListener('click', () => {
      currentOrder = hydrateOrderItems(SAMPLE_ORDER_VINH_HIEN);
      persistCurrentOrder();
      syncOrderMetaInputs();
      renderOrder();
      showToast('Đã nạp đơn mẫu BẢNG GIÁ VINH HIỀN (148.975.800 đ).');
    });
    $('btnLoadTrangTinh1').addEventListener('click', () => {
      currentOrder = hydrateOrderItems(SAMPLE_ORDER_TRANG_TINH_1);
      persistCurrentOrder();
      syncOrderMetaInputs();
      renderOrder();
      showToast('Đã nạp đơn mẫu Trang tính 1.');
    });
    $('btnClearOrder').addEventListener('click', () => {
      currentOrder = {
        customerName: '',
        customerAddress: '',
        date: new Date().toISOString().slice(0, 10),
        note: '',
        extraCost: 0,
        discount: 0,
        items: [],
      };
      persistCurrentOrder();
      syncOrderMetaInputs();
      renderOrder();
      showToast('Đã tạo đơn hàng mới.');
    });

    // Quick add controls (qaProduct handled by combobox onChange)
    $('qaInputMode').addEventListener('change', () => syncQuickAddProductDefaults(true));
    $('qaRoundFullBox').addEventListener('change', updateQuickAddPreview);
    ['qaQty', 'qaBoxes', 'qaLoose', 'qaSellPrice', 'qaCostPrice'].forEach((id) => {
      $(id).addEventListener('input', updateQuickAddPreview);
      $(id).addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleQuickAdd();
        }
      });
    });
    $('btnQuickAdd').addEventListener('click', handleQuickAdd);

    // Tile cutting calculator controls
    $('btnToggleCutPanel').addEventListener('click', () => {
      const body = $('cutPanelBody');
      const isHidden = body.style.display === 'none';
      body.style.display = isHidden ? '' : 'none';
      $('btnToggleCutPanel').textContent = isHidden ? 'Thu gọn ▲' : 'Mở rộng ▼';
    });

    $('btnToggleCutRates').addEventListener('click', () => {
      const drawer = $('cutRatesDrawer');
      const open = drawer.style.display === 'none';
      drawer.style.display = open ? '' : 'none';
      if (open) renderCuttingRatesTable();
    });

    $('btnResetCutRates').addEventListener('click', () => {
      cuttingRates = deepClone(DEFAULT_CUTTING_RATES);
      persistCuttingRates();
      renderCuttingRatesTable();
      syncCutProductDefaults();
      showToast('Đã khôi phục bảng giá công cắt mặc định.');
    });

    $('cutRatesTableBody').addEventListener('change', (e) => {
      const rid = e.target.dataset.cutRateId;
      const field = e.target.dataset.cutRateField;
      if (!rid || !field) return;
      const row = cuttingRates.find((r) => r.id === rid);
      if (!row) return;
      row[field] = Math.max(0, Math.round(Number(e.target.value) || 0));
      persistCuttingRates();
      syncCutProductDefaults();
      showToast(`Đã cập nhật giá công cắt cho ${row.label}.`);
    });

    $('btnSaveSizeRate').addEventListener('click', () => {
      const product = catalog.find((p) => p.id === $('cutProduct').value);
      if (!product) return;
      const dims = parseTileDimensionsCm(product);
      const sellRate = Math.max(0, Math.round(Number($('cutSellRate').value) || 0));
      const costRate = Math.max(0, Math.round(Number($('cutCostRate').value) || 0));
      let existing = cuttingRates.find((r) => r.sizeKey === dims.sizeKey);
      if (existing) {
        existing.sellRate = sellRate;
        existing.costRate = costRate;
      } else {
        cuttingRates.push({
          id: 'size-' + dims.sizeKey,
          label: `Gạch ${dims.sizeKey}`,
          sizeKey: dims.sizeKey,
          widthCm: dims.sideA,
          lengthCm: dims.sideB,
          sellRate,
          costRate,
        });
      }
      persistCuttingRates();
      renderCuttingRatesTable();
      showToast(`Đã lưu đơn giá công cắt ${formatVND(sellRate)} đ/m cho cỡ ${dims.sizeKey}.`);
    });

    ['cutOrientation', 'cutStyle', 'cutMode'].forEach((id) => {
      $(id).addEventListener('change', renderCuttingCalculation);
    });
    ['cutLengthM', 'cutStripHeightCm', 'cutWasteTiles', 'cutSellRate', 'cutCostRate'].forEach((id) => {
      $(id).addEventListener('input', () => {
        if (id === 'cutStripHeightCm') {
          const val = String($('cutStripHeightCm').value);
          $('cutHeightPresets').querySelectorAll('.chip-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.height === val);
          });
        }
        renderCuttingCalculation();
      });
    });

    $('cutHeightPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('.chip-btn');
      if (!btn) return;
      $('cutStripHeightCm').value = btn.dataset.height;
      $('cutHeightPresets').querySelectorAll('.chip-btn').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      renderCuttingCalculation();
    });

    $('cutResultArea').addEventListener('click', (e) => {
      const styleRow = e.target.closest('tr[data-select-cut-style]');
      if (styleRow) {
        $('cutStyle').value = styleRow.dataset.selectCutStyle;
        renderCuttingCalculation();
        return;
      }
      if (e.target.closest('#btnAddCutBoth')) {
        addCuttingToOrder(true);
      } else if (e.target.closest('#btnAddCutLaborOnly')) {
        addCuttingToOrder(false);
      }
    });

    // Order table inline edits & actions (event delegation)
    $('orderTableBody').addEventListener('input', (e) => {
      const target = e.target;
      const uid = target.dataset.uid;
      const field = target.dataset.field;
      if (!uid || !field) return;

      const row = currentOrder.items.find((it) => it.uid === uid);
      if (!row) return;

      if (field === 'costPrice' && target.value === '') {
        row.costPrice = 0;
      } else {
        row[field] = Number(target.value) || 0;
      }
      if (field === 'requestedM2') row.roundFullBox = false;
      persistCurrentOrder();
      // Cập nhật trực tiếp dòng đang sửa, các dòng tổng nhóm và KPI mà không mất focus
      refreshOrderComputedCellsOnly(uid);
    });

    $('orderTableBody').addEventListener('change', (e) => {
      if (e.target.dataset.uid) renderOrder();
    });

    $('orderTableBody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const uid = btn.dataset.uid;
      if (action === 'delete-row') {
        currentOrder.items = currentOrder.items.filter((it) => it.uid !== uid);
        persistCurrentOrder();
        renderOrder();
        showToast('Đã xóa hạng mục khỏi đơn.');
      } else if (action === 'round-box') {
        const row = currentOrder.items.find((it) => it.uid === uid);
        const product = row ? catalog.find((p) => p.id === row.productId) : null;
        if (row && product) {
          const calc = calculateLine(row, product);
          row.inputMode = 'boxes';
          row.boxes = calc.fullBoxesIfRounded;
          row.looseTiles = 0;
          persistCurrentOrder();
          renderOrder();
          showToast(`Đã làm tròn lên ${calc.fullBoxesIfRounded} thùng (${formatQty(calc.fullBoxM2)} m²).`);
        }
      }
    });

    // Export / Copy / Print / Save
    $('btnCopyZalo').addEventListener('click', copyZaloQuote);
    $('btnPrintCustomer').addEventListener('click', printCustomerQuote);
    $('btnExportCSV').addEventListener('click', exportOrderCSV);
    $('btnSaveOrder').addEventListener('click', saveCurrentOrderToHistory);

    // Converter tab events (convProduct handled by combobox onChange)
    ['convMode', 'convRoundFull'].forEach((id) => {
      $(id).addEventListener('change', renderConverter);
    });
    ['convQty', 'convBoxes', 'convLoose'].forEach((id) => {
      $(id).addEventListener('input', renderConverter);
    });
    $('btnConvAddToOrder').addEventListener('click', () => {
      const product = catalog.find((p) => p.id === $('convProduct').value);
      if (!product) return;
      const mode = $('convMode').value;
      const newItem = {
        uid: makeUid(),
        productId: product.id,
        inputMode: mode,
        requestedM2: Number($('convQty').value) || 0,
        boxes: Math.floor(Number($('convBoxes').value) || 0),
        looseTiles: Math.floor(Number($('convLoose').value) || 0),
        tiles: Math.floor(Number($('convQty').value) || 0),
        roundFullBox: mode === 'm2' ? $('convRoundFull').checked : false,
        sellPrice: product.sellPrice,
        costPrice: product.costPrice,
        note: '',
      };
      const calc = calculateLine(newItem, product);
      if (calc.actualQty <= 0) {
        showToast('Nhập số lượng lớn hơn 0 trước khi thêm.');
        return;
      }
      currentOrder.items.push(newItem);
      persistCurrentOrder();
      renderOrder();
      switchTab('order');
      showToast(`Đã thêm ${product.name} (${calc.packingText}) vào đơn.`);
    });

    $('convCompareBody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action="conv-quick-add"]');
      if (!btn) return;
      const product = catalog.find((p) => p.id === btn.dataset.pid);
      const m2 = Number(btn.dataset.m2) || 0;
      if (!product || m2 <= 0) return;
      currentOrder.items.push({
        uid: makeUid(),
        productId: product.id,
        inputMode: 'm2',
        requestedM2: m2,
        roundFullBox: $('convRoundFull').checked,
        sellPrice: product.sellPrice,
        costPrice: product.costPrice,
        note: '',
      });
      persistCurrentOrder();
      renderOrder();
      showToast(`Đã thêm ${product.name} (${formatQty(m2)} m²) vào đơn.`);
    });

    // Catalog tab events
    $('catalogSearch').addEventListener('input', renderCatalogTable);
    $('catalogGroupFilter').addEventListener('change', renderCatalogTable);

    $('catalogTableBody').addEventListener('change', (e) => {
      const field = e.target.dataset.catField;
      const pid = e.target.dataset.pid;
      if (!field || !pid) return;
      const prod = catalog.find((p) => p.id === pid);
      if (!prod) return;
      prod[field] = Math.max(0, Math.round(Number(e.target.value) || 0));
      persistCatalog();
      populateProductSelects();
      renderCatalogTable();
      showToast(`Đã lưu ${field === 'sellPrice' ? 'giá bán' : 'giá nhập'} cho "${prod.name}".`);
    });

    $('catalogTableBody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const pid = btn.dataset.pid;
      if (btn.dataset.action === 'edit-product') {
        openProductModal(pid);
      } else if (btn.dataset.action === 'delete-product') {
        const prod = catalog.find((p) => p.id === pid);
        if (!prod) return;
        if (!confirm(`Xóa vật tư "${prod.name}" khỏi danh mục?`)) return;
        catalog = catalog.filter((p) => p.id !== pid);
        persistCatalog();
        populateProductSelects();
        renderCatalogTable();
        showToast(`Đã xóa "${prod.name}".`);
      }
    });

    $('btnOpenAddProduct').addEventListener('click', () => openProductModal(null));
    $('btnCloseProductModal').addEventListener('click', closeProductModal);
    $('btnCancelProductModal').addEventListener('click', closeProductModal);
    $('productModalBackdrop').addEventListener('click', (e) => {
      if (e.target === $('productModalBackdrop')) closeProductModal();
    });
    $('pmIsTile').addEventListener('change', toggleModalTileFields);
    $('productForm').addEventListener('submit', handleSaveProductForm);

    $('btnBackupCatalog').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(catalog, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `danh-muc-gach-bang-gia-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Đã tải file sao lưu bảng giá JSON.');
    });

    $('inputImportCatalog').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('Invalid');
          catalog = parsed;
          persistCatalog();
          populateProductSelects();
          renderCatalogTable();
          renderOrder();
          showToast(`Đã nạp ${catalog.length} vật tư từ file JSON.`);
        } catch (_) {
          showToast('File JSON không hợp lệ.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    $('btnResetCatalog').addEventListener('click', () => {
      if (!confirm('Khôi phục toàn bộ bảng giá & danh mục về mặc định từ 2 file Excel gốc?')) return;
      catalog = deepClone(DEFAULT_CATALOG);
      persistCatalog();
      populateProductSelects();
      renderCatalogTable();
      renderOrder();
      showToast('Đã khôi phục bảng giá mặc định từ 2 file Excel.');
    });

    // History tab events
    $('historyContainer').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const oid = btn.dataset.oid;
      if (btn.dataset.action === 'load-saved') {
        const found = savedOrders.find((o) => o.savedId === oid);
        if (!found) return;
        currentOrder = hydrateOrderItems(found);
        persistCurrentOrder();
        syncOrderMetaInputs();
        renderOrder();
        switchTab('order');
        showToast(`Đã mở lại đơn "${currentOrder.customerName || 'Khách lẻ'}".`);
      } else if (btn.dataset.action === 'delete-saved') {
        savedOrders = savedOrders.filter((o) => o.savedId !== oid);
        persistSavedOrders();
        renderHistory();
        showToast('Đã xóa đơn khỏi lịch sử.');
      }
    });
  }

  /**
   * Khi người dùng đang gõ số trong ô input của bảng, cập nhật dòng đó,
   * tổng nhóm, tổng cộng và KPI ngay lập tức mà không re-render toàn bộ DOM.
   */
  function refreshOrderComputedCellsOnly(editedUid) {
    const catalogMap = getCatalogMap();
    const summary = calculateOrderSummary(
      currentOrder.items,
      catalogMap,
      currentOrder.extraCost,
      currentOrder.discount
    );

    if (editedUid) {
      const entry = summary.computedLines.find((e) => e.item.uid === editedUid);
      const tr = $('orderTableBody').querySelector(`tr[data-uid="${editedUid}"]`);
      if (entry && tr) {
        const { item, product, calc } = entry;
        const unit = product ? product.unit : '';
        const packTd = tr.querySelector('[data-cell="packing"]');
        if (packTd) {
          packTd.innerHTML = calc.isTile
            ? `<span class="packing-badge">${escapeHtml(calc.packingText)}</span>
               <div class="packing-sub">${calc.totalTiles} viên${item.inputMode === 'm2_exact' ? ' (ước tính)' : ''}</div>`
            : `<span style="color:var(--text-muted);">${formatQty(calc.actualQty)} ${escapeHtml(unit)}</span>`;
        }
        const qtyTd = tr.querySelector('[data-cell="actualQty"]');
        if (qtyTd) {
          qtyTd.innerHTML = `<strong>${formatQty(calc.actualQty)}</strong> <span style="color:var(--text-muted);font-size:11.5px;">${escapeHtml(unit)}</span>` +
            (calc.isTile && calc.diffM2 > 0 ? `<div style="font-size:11px;color:var(--text-light);">+${formatQty(calc.diffM2)} m²</div>` : '');
        }
        const sellTd = tr.querySelector('[data-cell="sellTotal"]');
        if (sellTd) sellTd.innerHTML = `<strong>${formatVND(calc.sellTotal)}</strong>`;
        const costTd = tr.querySelector('[data-cell="costTotal"]');
        if (costTd) costTd.innerHTML = calc.hasCost ? formatVND(calc.costTotal) : '<span style="color:var(--text-light);">—</span>';
        const profTd = tr.querySelector('[data-cell="profit"]');
        if (profTd) {
          profTd.className = 'num mono internal-only ' + (!calc.hasCost ? 'profit-zero' : calc.profit > 0 ? 'profit-pos' : calc.profit < 0 ? 'profit-neg' : 'profit-zero');
          profTd.innerHTML = calc.hasCost
            ? `${calc.profit >= 0 ? '+' : ''}${formatVND(calc.profit)}<div style="font-size:11px;font-weight:500;">${formatPct(calc.marginPct)}</div>`
            : '<span style="font-size:11.5px;font-weight:500;">Chưa có vốn</span>';
        }
      }
    }

    // Cập nhật các dòng Cộng nhóm & Tổng cộng
    ['gach', 'ngoi', 'phukien'].forEach((grpKey) => {
      const subRow = $('orderTableBody').querySelector(`tr[data-subtotal-group="${grpKey}"]`);
      if (!subRow) return;
      const gSum = summary.byGroup[grpKey];
      const gMargin = gSum.sellTotal > 0 ? (gSum.profit / gSum.sellTotal) * 100 : 0;
      const sCell = subRow.querySelector('[data-sub-cell="sell"]');
      const cCell = subRow.querySelector('[data-sub-cell="cost"]');
      const pCell = subRow.querySelector('[data-sub-cell="profit"]');
      if (sCell) sCell.textContent = formatVND(gSum.sellTotal);
      if (cCell) cCell.textContent = formatVND(gSum.costTotal);
      if (pCell) pCell.textContent = `${formatVND(gSum.profit)} (${formatPct(gMargin)})`;
    });

    const grandRow = $('orderTableBody').querySelector('tr[data-grand-total="true"]');
    if (grandRow) {
      const gs = grandRow.querySelector('[data-grand-cell="sell"]');
      const gc = grandRow.querySelector('[data-grand-cell="cost"]');
      const gp = grandRow.querySelector('[data-grand-cell="profit"]');
      if (gs) gs.textContent = formatVND(summary.subtotalSell);
      if (gc) gc.textContent = formatVND(summary.subtotalCost);
      if (gp) gp.textContent = `${formatVND(summary.subtotalProfit)} (${formatPct(summary.grossMarginPct)})`;
    }

    const boxSummaryText =
      summary.totalBoxes > 0 || summary.totalLooseTiles > 0
        ? `${formatVND(summary.totalBoxes)} thùng${summary.totalLooseTiles > 0 ? ` + ${summary.totalLooseTiles} viên` : ''}`
        : '0 thùng';
    $('kpiBoxes').textContent = boxSummaryText;
    $('kpiM2').textContent = `Tổng diện tích gạch: ${formatQty(summary.totalTileM2)} m²`;
    $('kpiSell').textContent = `${formatVND(summary.grandSell)} đ`;
    $('kpiCost').textContent = `${formatVND(summary.grandCost)} đ`;
    const profitCard = $('kpiProfitCard');
    profitCard.classList.toggle('profit', summary.netProfit >= 0);
    profitCard.classList.toggle('loss', summary.netProfit < 0);
    $('kpiProfit').textContent = `${summary.netProfit >= 0 ? '+' : ''}${formatVND(summary.netProfit)} đ`;
    $('kpiProfitSub').textContent = `Tỷ suất lợi nhuận: ${formatPct(summary.netMarginPct)}`;

    $('sumSubSell').textContent = `${formatVND(summary.subtotalSell)} đ`;
    $('sumGrandSell').textContent = `${formatVND(summary.grandSell)} đ`;
    $('sumSubCost').textContent = `${formatVND(summary.subtotalCost)} đ`;
    $('sumNetProfit').textContent = `${summary.netProfit >= 0 ? '+' : ''}${formatVND(summary.netProfit)} đ (${formatPct(summary.netMarginPct)})`;
    $('sumNetProfitRow').style.color = summary.netProfit >= 0 ? 'var(--green)' : 'var(--red)';
    renderGroupBreakdown(summary);
  }

  // === INIT ===
  function init() {
    populateProductSelects();
    syncOrderMetaInputs();
    renderOrder();
    renderHistory();
    bindEvents();
  }

  init();
})();
