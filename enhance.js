/* ============================================================
   包子电竞 · 全站增强脚本（统一文件）
   包含：回到顶部按钮 / 图片懒加载 / 页面淡入兜底
   不依赖任何框架，纯静态可用。
   ============================================================ */
(function () {
    'use strict';

    /* ---------- 1. 回到顶部按钮 ---------- */
    function initBackTop() {
        if (document.getElementById('backTop')) return;
        var btn = document.createElement('button');
        btn.id = 'backTop';
        btn.type = 'button';
        btn.textContent = '↑';
        btn.setAttribute('aria-label', '回到顶部');
        btn.onclick = function () {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        };
        document.body.appendChild(btn);

        function onScroll() {
            if (window.scrollY > 320) {
                btn.classList.add('show');
            } else {
                btn.classList.remove('show');
            }
        }
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
    }

    /* ---------- 2. 图片懒加载 ---------- */
    function initLazyLoad() {
        var imgs = document.querySelectorAll('img');
        imgs.forEach(function (img) {
            // 首屏轮播图不懒加载，避免轮播闪动
            if (img.closest('.banner-track')) return;
            if (img.hasAttribute('loading')) return;
            img.setAttribute('loading', 'lazy');
            img.setAttribute('decoding', 'async');
        });
    }

    /* ---------- 3. 初始化 ---------- */
    function init() {
        initBackTop();
        initLazyLoad();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
