'use strict';

/*
 * 包子电竞 · 共享商品目录
 * 同时被浏览器（window.BZ_CATALOG）与 Node 服务端（require）使用。
 * 所有价格与计价规则只在此处定义，前端展示与服务端结算必须一致。
 *
 * mode:
 *   'step'  —— 逐份递增：第 n 份 = 底价 + 10*(n-1)
 *   'fixed' —— 固定价：每份都是底价
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BZ_CATALOG = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const STEP = 10;

  const PRODUCTS = {
    // 体验单（逐份递增：第 n 份 = 底价 + 10*(n-1)）
    '绝密788w体验单': { price: 99, mode: 'step', category: 'tiyan' },
    '绝密1488w体验单': { price: 168, mode: 'step', category: 'tiyan' },
    '绝密2288w体验单': { price: 278, mode: 'step', category: 'tiyan' },
    '机密1000w体验单': { price: 99, mode: 'step', category: 'tiyan' },

    // 保底单（固定价）
    '绝密788w保底单': { price: 138, mode: 'fixed', category: 'baodi' },
    '绝密1488w保底单': { price: 248, mode: 'fixed', category: 'baodi' },
    '绝密2288w保底单': { price: 358, mode: 'fixed', category: 'baodi' },
    '机密1000w保底单': { price: 148, mode: 'fixed', category: 'baodi' },
    '绝密2888w保底单': { price: 368, mode: 'fixed', category: 'baodi' },
    '绝密4688w保底单': { price: 588, mode: 'fixed', category: 'baodi' },
    '绝密6666w保底单': { price: 768, mode: 'fixed', category: 'baodi' },
    '绝密1个亿保底单': { price: 1288, mode: 'fixed', category: 'baodi' },

    // 礼物区（固定价）
    '小炸鸡': { price: 6, mode: 'fixed', category: 'gift' },
    '冰激凌': { price: 18, mode: 'fixed', category: 'gift' },
    '薯条': { price: 20, mode: 'fixed', category: 'gift' },
    '火鸡面': { price: 25, mode: 'fixed', category: 'gift' },
    '酸奶碗': { price: 30, mode: 'fixed', category: 'gift' },
    '草莓蛋糕': { price: 40, mode: 'fixed', category: 'gift' },

    // 陪玩专区（固定价）
    '小秋 x1h': { price: 88, mode: 'fixed', category: 'player' },
    '蛋蛋 x1h': { price: 88, mode: 'fixed', category: 'player' },
    '橙子 x1h': { price: 88, mode: 'fixed', category: 'player' },
    '包子 x1h': { price: 88, mode: 'fixed', category: 'player' },
    '凡曦 x1h': { price: 78, mode: 'fixed', category: 'player' },
    '龙王 x1h': { price: 128, mode: 'fixed', category: 'player' },
    '樱花 x1h': { price: 128, mode: 'fixed', category: 'player' },
    '雪球 x1h': { price: 128, mode: 'fixed', category: 'player' },
    '小艾 x1h': { price: 88, mode: 'fixed', category: 'player' },
    '承诺 x1h': { price: 88, mode: 'fixed', category: 'player' },
    '小雅 x1h': { price: 88, mode: 'fixed', category: 'player' },
    'oi x1h': { price: 52, mode: 'fixed', category: 'player' },

    // 趣味单（固定价，每个档位作为一个独立商品）
    // ① 包子の龟包收集者
    '包子の龟包收集者 588档': { price: 588, mode: 'fixed', category: 'quwei' },
    '包子の龟包收集者 788档': { price: 788, mode: 'fixed', category: 'quwei' },
    '包子の龟包收集者 1288档': { price: 1288, mode: 'fixed', category: 'quwei' },
    // ② 包子の重返绝密
    '包子の重返绝密 体验版': { price: 428, mode: 'fixed', category: 'quwei' },
    '包子の重返绝密 进阶版': { price: 688, mode: 'fixed', category: 'quwei' },
    // ③ 包子电竞 节节高升
    '包子电竞 节节高升 体验版': { price: 398, mode: 'fixed', category: 'quwei' },
    '包子电竞 节节高升 进阶版': { price: 888, mode: 'fixed', category: 'quwei' },
    // ④ 大哥别杀我
    '大哥别杀我': { price: 628, mode: 'fixed', category: 'quwei' },
  };

  // 旧名称 → 新名称，兼容历史购物车/订单里存的旧短名，避免金额算成 0
  const ALIASES = {
    '体验单788w': '绝密788w体验单',
    '体验单1488w': '绝密1488w体验单',
    '体验单2288w': '绝密2288w体验单',
    '体验单1000w': '机密1000w体验单',
  };

  function get(name) {
    const key = Object.prototype.hasOwnProperty.call(ALIASES, name) ? ALIASES[name] : name;
    return Object.prototype.hasOwnProperty.call(PRODUCTS, key) ? PRODUCTS[key] : null;
  }

  function basePrice(name) {
    const p = get(name);
    return p ? p.price : 0;
  }

  // 第 nth 份的单价（nth 从 1 开始）
  function unitPrice(name, nth) {
    const p = get(name);
    if (!p) return 0;
    nth = Math.max(1, Math.floor(Number(nth) || 1));
    if (p.mode === 'step') return p.price + (nth - 1) * STEP;
    return p.price;
  }

  // 某商品 count 份的小计
  // step: sum(price + (i-1)*10, i=1..count) = count*price + 10*count*(count-1)/2
  function lineTotal(name, count) {
    const p = get(name);
    if (!p) return 0;
    count = Math.max(0, Math.floor(Number(count) || 0));
    if (p.mode === 'step') {
      return count * p.price + STEP * count * (count - 1) / 2;
    }
    return p.price * count;
  }

  function isKnown(name) {
    return get(name) !== null;
  }

  return {
    STEP: STEP,
    PRODUCTS: PRODUCTS,
    get: get,
    basePrice: basePrice,
    unitPrice: unitPrice,
    lineTotal: lineTotal,
    isKnown: isKnown,
  };
});
