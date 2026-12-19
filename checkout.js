'use strict';

/*
 * 包子电竞 · 纯静态下单
 * 静态部署（Git Pages 等）专用：不登录、不请求后台。
 * 本地生成订单号 + 本地计价，用户点支付后显示收款码并复制订单文本发给客服。
 */
(function () {
  if (window.BZ_CHECKOUT) return;

  const originalShowPayQr = window.showPayQr;
  const originalChoosePay = window.choosePay;
  let lastOrder = null;

  function normalizeItems() {
    if (window.BZ_CART && typeof window.BZ_CART.normalizeItems === 'function') {
      return window.BZ_CART.normalizeItems();
    }
    return [];
  }

  function makeOrderNo() {
    const d = new Date();
    const p = function (n) { return String(n).padStart(2, '0'); };
    const stamp = '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate())
      + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
    const rand = Math.floor(Math.random() * 9000 + 1000);
    return 'BZ' + stamp + rand;
  }

  function orderText() {
    if (!lastOrder) return '';
    const lines = lastOrder.items.map(function (item) {
      const target = item.target ? '（送给：' + item.target + '）' : '';
      return item.name + ' ×' + item.count + '，小计 ' + item.subtotal + ' 元' + target;
    });
    return '订单号：' + lastOrder.orderNo + '\n'
      + lines.join('\n') + '\n'
      + '合计：' + lastOrder.amount + ' 元\n'
      + '（支付后请把本订单内容和支付截图发给客服派单）';
  }

  function copyText(text, onDone) {
    function fallback() {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      document.body.removeChild(ta);
      if (ok) onDone(); else prompt('请手动复制：', text);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onDone).catch(fallback);
    } else {
      fallback();
    }
  }

  // 本地准备订单：不登录、不请求后台
  function prepare() {
    const items = normalizeItems();
    if (!items.length) {
      alert('购物车是空的！');
      return false;
    }
    const amount = items.reduce(function (sum, item) {
      return sum + (Number(item.subtotal) || 0);
    }, 0);
    lastOrder = {
      orderNo: makeOrderNo(),
      items: items,
      amount: Math.round(amount * 100) / 100,
      createdAt: Date.now(),
    };
    return true;
  }

  function enhance() {
    if (!lastOrder) return;

    // 复制功能与容器无关，先绑定，保证任何页面点支付后都能复制
    const doCopy = function () {
      copyText(orderText(), function () { alert('订单内容已复制，请发给客服派单！'); });
    };
    window.copyOrderText = doCopy;
    const copyBtn = document.getElementById('copyOrderBtn');
    if (copyBtn) copyBtn.onclick = doCopy;

    const container = document.getElementById('maskPayQr')
      ? document.querySelector('#maskPayQr .modal')
      : document.querySelector('#payModal .modal-box');
    if (!container) return;

    let info = document.getElementById('bzOrderInfo');
    if (!info) {
      info = document.createElement('div');
      info.id = 'bzOrderInfo';
      info.style.cssText = 'margin:12px 0;padding:10px;border:1px dashed #ff9ed1;border-radius:12px;background:#fff7fb;color:#7a4460;font-size:13px;line-height:1.7;';
      container.appendChild(info);
    }
    info.innerHTML = '订单号：' + lastOrder.orderNo + '<br>金额：' + lastOrder.amount
      + ' 元<br>状态：待支付（支付后请把订单内容和截图发给客服派单）';
  }

  function wrap(name) {
    const original = window[name];
    if (typeof original !== 'function') return;
    window[name] = function (type) {
      if (!prepare()) return;
      original(type);
      enhance();
    };
  }

  wrap('showPayQr');
  wrap('choosePay');

  window.BZ_CHECKOUT = true;
})();
