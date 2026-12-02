// Video loading and playback.
// The teaser loads immediately (it has a real src). Every other video carries its source in
// <source data-src="..."> with preload="none" and downloads only when needed:
//   - videos outside tab groups and videos in the active tab of each group load when they come
//     within 300 px of the viewport;
//   - videos in hidden tab panes load when their tab is clicked.
// Every clip behaves like an animated GIF: no controls, autoplay, muted, looping on its own.

function playVideo(v) {
  v.muted = true;
  v.loop = true;
  var p = v.play();
  if (p && p.catch) { p.catch(function () {}); }
}

function loadVideo(v) {
  if (v.dataset.loaded === '1') { return false; }
  var sources = v.querySelectorAll('source[data-src]');
  if (!sources.length) { return false; }
  sources.forEach(function (s) {
    s.setAttribute('src', s.getAttribute('data-src'));
    s.removeAttribute('data-src');
  });
  v.dataset.loaded = '1';
  v.preload = 'auto';
  v.addEventListener('loadeddata', function () { playVideo(v); }, { once: true });
  v.load();
  playVideo(v);
  return true;
}

function loadAndPlay(root) {
  root.querySelectorAll('video.gif').forEach(function (v) {
    if (!loadVideo(v)) { playVideo(v); }
  });
}

function restartPane(pane) {
  pane.querySelectorAll('video.gif').forEach(function (v) {
    if (v.dataset.loaded === '1') {
      try { v.currentTime = 0; } catch (e) {}
    }
  });
  loadAndPlay(pane);
}

function inHiddenPane(v) {
  var pane = v.closest('.video-content');
  return pane && !pane.classList.contains('is-active');
}

document.addEventListener('DOMContentLoaded', function () {
  var lazy = Array.prototype.slice.call(document.querySelectorAll('video.gif'));

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) { return; }
        var v = e.target;
        if (inHiddenPane(v)) { return; }
        io.unobserve(v);
        if (!loadVideo(v)) { playVideo(v); }
      });
    }, { rootMargin: '300px 0px' });
    lazy.forEach(function (v) { io.observe(v); });
  } else {
    lazy.forEach(function (v) { if (!inHiddenPane(v)) { loadVideo(v); } });
  }

  document.querySelectorAll('.video-tabs').forEach(function (group) {
    var tabs = group.querySelectorAll(':scope > .tabs li');
    var panes = group.querySelectorAll(':scope > .video-content');
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) { t.classList.remove('is-active'); });
        tab.classList.add('is-active');
        panes.forEach(function (p) { p.classList.remove('is-active'); });
        var pane = group.querySelector('#' + tab.getAttribute('data-target'));
        if (pane) { pane.classList.add('is-active'); restartPane(pane); }
      });
    });
  });
});
