'use strict';
/*
 * 包子电竞 · 图片点击放大（灯箱）
 * 通用：事件委托，动态生成的图片也生效；所有页面引入即可。
 */
(function () {
  if (window.BZ_LIGHTBOX) return;
  window.BZ_LIGHTBOX = true;

  var box = null, bigImg = null;

  function ensure() {
    if (box) return;
    var style = document.createElement('style');
    style.textContent = 'img{cursor:zoom-in;}#bzLightbox,#bzLightbox img{cursor:zoom-out;}';
    document.head.appendChild(style);

    box = document.createElement('div');
    box.id = 'bzLightbox';
    box.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:99999;display:none;align-items:center;justify-content:center;padding:24px;';
    bigImg = document.createElement('img');
    bigImg.id = 'bzLightboxImg';
    bigImg.style.cssText = 'max-width:100%;max-height:92vh;object-fit:contain;border-radius:10px;box-shadow:0 8px 40px rgba(0,0,0,.6);';
    box.appendChild(bigImg);
    var tip = document.createElement('div');
    tip.textContent = '点击任意处关闭';
    tip.style.cssText = 'position:absolute;bottom:20px;left:0;right:0;text-align:center;color:#fff;font-size:14px;opacity:.8;';
    box.appendChild(tip);
    document.body.appendChild(box);
    box.addEventListener('click', close);
  }

  function open(src) {
    ensure();
    bigImg.src = src;
    box.style.display = 'flex';
  }
  function close() {
    if (box) box.style.display = 'none';
  }

  // 捕获阶段拦截，避免图片父元素的 onclick 抢先触发
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'IMG' || t.id === 'bzLightboxImg') return;
    var src = t.getAttribute('src');
    if (!src) return;
    e.preventDefault();
    e.stopPropagation();
    open(src);
  }, true);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
  });
})();
