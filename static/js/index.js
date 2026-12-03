// Video loading and playback.
// Every <video> has width/height attributes, so its box has its final size before any data arrives.
// The teaser loads immediately (it has a real src and a poster). Every other video carries its source
// in <source data-src="..."> and its first-frame poster in data-poster, with preload="none":
//   - videos outside tab groups and videos in the active tab of each group get their poster and
//     source when they come within 300 px of the viewport;
//   - videos in a hidden tab pane get their poster and source when the pointer enters or touches
//     their tab, at the latest when the tab is clicked; a click restarts the pane from the start;
//   - after the page has loaded, the posters of hidden tab panes are fetched in idle time.
// Videos in hidden panes or more than about one screen away from the viewport are paused and resume
// when they come back. Every clip behaves like an animated GIF: no controls, autoplay, muted, loop.
(function () {
  'use strict';

  function playVideo(v) {
    v.muted = true;
    v.loop = true;
    var p = v.play();
    if (p && p.catch) { p.catch(function () {}); }
  }

  function inHiddenPane(v) {
    var pane = v.closest('.video-content');
    return !!pane && !pane.classList.contains('is-active');
  }

  // data-near is kept up to date by an IntersectionObserver ('0' = more than one screen away).
  function shouldPlay(v) {
    return v.dataset.near !== '0' && !inHiddenPane(v);
  }

  function isLoaded(v) {
    return v.dataset.loaded === '1' || !!v.querySelector('source[src]');
  }

  function setPoster(v) {
    var url = v.getAttribute('data-poster');
    if (url) {
      v.setAttribute('poster', url);
      // The same image under the video, shown if the video layer is briefly empty (e.g. when a
      // hidden pane is shown again and its clips restart from the first frame).
      v.style.backgroundImage = 'url("' + url + '")';
      v.removeAttribute('data-poster');
    }
  }

  // Give a video its poster and source (once).
  function attach(v) {
    setPoster(v);
    if (v.dataset.loaded === '1') { return; }
    var sources = v.querySelectorAll('source[data-src]');
    if (!sources.length) { return; }
    sources.forEach(function (s) {
      s.setAttribute('src', s.getAttribute('data-src'));
      s.removeAttribute('data-src');
    });
    v.dataset.loaded = '1';
    v.preload = 'auto';
    v.addEventListener('loadeddata', function () { if (shouldPlay(v)) { playVideo(v); } }, { once: true });
    v.load();
    if (shouldPlay(v)) { playVideo(v); }
  }

  function paneVideos(pane) {
    return Array.prototype.slice.call(pane.querySelectorAll('video'));
  }

  // Play the teaser and every loaded clip that is on screen (used on the first touch/click and
  // when the WeChat bridge is ready).
  function playVisible() {
    document.querySelectorAll('video').forEach(function (v) {
      if (v.id === 'teaser') {
        playVideo(v);
        if (!shouldPlay(v)) { v.pause(); }
      } else if (isLoaded(v) && shouldPlay(v)) {
        playVideo(v);
      }
    });
  }

  function onFirstGesture() {
    document.removeEventListener('touchend', onFirstGesture, true);
    document.removeEventListener('click', onFirstGesture, true);
    playVisible();
  }
  document.addEventListener('touchend', onFirstGesture, true);
  document.addEventListener('click', onFirstGesture, true);

  function onWeixinReady() {
    try { window.WeixinJSBridge.invoke('getNetworkType', {}, playVisible); } catch (e) { playVisible(); }
  }
  if (window.WeixinJSBridge) { onWeixinReady(); }
  else { document.addEventListener('WeixinJSBridgeReady', onWeixinReady, false); }

  document.addEventListener('DOMContentLoaded', function () {
    var all = Array.prototype.slice.call(document.querySelectorAll('video'));
    var lazy = all.filter(function (v) { return !!v.querySelector('source[data-src]'); });

    // A video that starts (e.g. through the autoplay attribute) while hidden or far away is paused.
    all.forEach(function (v) {
      v.addEventListener('play', function () { if (!shouldPlay(v)) { v.pause(); } });
    });

    if ('IntersectionObserver' in window) {
      var loadIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting || inHiddenPane(e.target)) { return; }
          loadIO.unobserve(e.target);
          attach(e.target);
        });
      }, { rootMargin: '300px 0px' });
      lazy.forEach(function (v) { loadIO.observe(v); });

      var playIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var v = e.target;
          v.dataset.near = e.isIntersecting ? '1' : '0';
          if (shouldPlay(v)) {
            if (isLoaded(v) && v.paused) { playVideo(v); }
          } else if (!v.paused) {
            v.pause();
          }
        });
      }, { rootMargin: '100% 0px' });
      all.forEach(function (v) { playIO.observe(v); });
    } else {
      lazy.forEach(function (v) { if (!inHiddenPane(v)) { attach(v); } });
    }

    document.querySelectorAll('.video-tabs').forEach(function (group) {
      var tabs = group.querySelectorAll(':scope > .tabs li');
      var panes = group.querySelectorAll(':scope > .video-content');
      tabs.forEach(function (tab) {
        var pane = group.querySelector('#' + tab.getAttribute('data-target'));
        if (!pane) { return; }
        function warm() { paneVideos(pane).forEach(attach); }
        tab.addEventListener('pointerenter', warm);
        tab.addEventListener('touchstart', warm, { passive: true });
        tab.addEventListener('click', function () {
          tabs.forEach(function (t) { t.classList.remove('is-active'); });
          tab.classList.add('is-active');
          panes.forEach(function (p) {
            if (p === pane) { return; }
            p.classList.remove('is-active');
            paneVideos(p).forEach(function (v) { if (!v.paused) { v.pause(); } });
          });
          pane.classList.add('is-active');
          paneVideos(pane).forEach(function (v) {
            attach(v);
            v.dataset.near = '1';
            if (v.readyState > 0) {
              try { v.currentTime = 0; } catch (e) {}
            }
            playVideo(v);
          });
        });
      });
    });
  });

  // After the page has loaded, fetch the posters of hidden tab panes in idle time, a few at a time.
  window.addEventListener('load', function () {
    var queue = [];
    document.querySelectorAll('.video-content:not(.is-active) video[data-poster]').forEach(function (v) {
      queue.push(v.getAttribute('data-poster'));
    });
    var idle = window.requestIdleCallback || function (cb) { return setTimeout(cb, 200); };
    var kept = [];
    function next() {
      if (!queue.length) { return; }
      var batch = queue.splice(0, 4);
      var left = batch.length;
      batch.forEach(function (url) {
        var img = new Image();
        img.onload = img.onerror = function () { if (--left === 0) { idle(next); } };
        img.src = url;
        kept.push(img);
      });
    }
    idle(next);
  });
})();
