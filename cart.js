'use strict';

/*
 * 包子电竞 · 统一购物车
 * 所有页面共用同一个 localStorage key，商品结构统一为 { name, count, target }。
 * 金额一律通过 BZ_CATALOG 计算，购物车本身不存价格，避免价格不一致与篡改。
 */
(function () {
  if (window.BZ_CART) return;

  const KEY = 'bz_cart';

  function get() {
    try {
      const raw = localStorage.getItem(KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (err) {
      return [];
    }
  }

  function save(list) {
    localStorage.setItem(KEY, JSON.stringify(list));
  }

  // 同名 + 同 target 视为同一条；target 为空表示普通商品
  function add(name, count, target) {
    const list = get();
    count = Math.max(1, Math.floor(Number(count) || 1));
    target = target || '';
    const found = list.find(function (i) { return i.name === name && (i.target || '') === target; });
    if (found) found.count += count;
    else list.push({ name: name, count: count, target: target });
    save(list);
    return list;
  }

  function setCount(index, count) {
    const list = get();
    if (!list[index]) return list;
    if (count <= 0) list.splice(index, 1);
    else list[index].count = Math.floor(count);
    save(list);
    return list;
  }

  function plus(index) {
    const list = get();
    if (list[index]) setCount(index, list[index].count + 1);
    return get();
  }

  function minus(index) {
    const list = get();
    if (list[index]) setCount(index, list[index].count - 1);
    return get();
  }

  function remove(index) {
    const list = get();
    if (list[index]) list.splice(index, 1);
    save(list);
    return list;
  }

  function clear() {
    save([]);
  }

  function lineTotal(index) {
    const list = get();
    if (!list[index]) return 0;
    return window.BZ_CATALOG.lineTotal(list[index].name, list[index].count);
  }

  function total() {
    return get().reduce(function (sum, item) {
      return sum + window.BZ_CATALOG.lineTotal(item.name, item.count);
    }, 0);
  }

  function quantity() {
    return get().reduce(function (sum, item) { return sum + Number(item.count || 0); }, 0);
  }

  // 供下单使用的规范化条目（价格与金额均来自商品目录）
  function normalizeItems() {
    return get().map(function (item) {
      return {
        name: item.name,
        price: window.BZ_CATALOG.basePrice(item.name),
        count: Number(item.count),
        subtotal: window.BZ_CATALOG.lineTotal(item.name, item.count),
        target: item.target || '',
      };
    });
  }

  window.BZ_CART = {
    KEY: KEY,
    get: get,
    save: save,
    add: add,
    setCount: setCount,
    plus: plus,
    minus: minus,
    remove: remove,
    clear: clear,
    lineTotal: lineTotal,
    total: total,
    quantity: quantity,
    normalizeItems: normalizeItems,
  };

  // 购物车面板通用关闭功能：给使用 #cartWrap 的页面自动加 × 按钮和点击遮罩关闭
  function initCartClose() {
    if (typeof document === 'undefined') return;
    function setup() {
      const wrap = document.getElementById('cartWrap');
      if (!wrap || wrap.querySelector('.bz-cart-close')) return;

      const closeBtn = document.createElement('div');
      closeBtn.className = 'bz-cart-close';
      closeBtn.textContent = '×';
      closeBtn.title = '关闭购物车';
      closeBtn.style.cssText = 'position:absolute;top:10px;right:14px;width:32px;height:32px;line-height:30px;text-align:center;font-size:24px;color:#b05780;cursor:pointer;z-index:3;';
      closeBtn.onclick = function () { wrap.classList.remove('open'); };
      wrap.insertBefore(closeBtn, wrap.firstChild);

      const h3 = wrap.querySelector('h3');
      if (h3) h3.style.paddingRight = '36px';

      const overlay = document.createElement('div');
      overlay.className = 'bz-cart-overlay';
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.35);z-index:94;display:none;';
      overlay.onclick = function () { wrap.classList.remove('open'); };
      document.body.appendChild(overlay);

      function sync() {
        overlay.style.display = wrap.classList.contains('open') ? 'block' : 'none';
      }
      if (typeof MutationObserver !== 'undefined') {
        new MutationObserver(sync).observe(wrap, { attributes: true, attributeFilter: ['class'] });
      }
      sync();
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', setup);
    } else {
      setup();
    }
  }
  initCartClose();
})();
