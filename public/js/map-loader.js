/* Wanderlust — lazy Mapbox loader + shared map helpers.
   Keeps the ~360 KB Mapbox GL bundle off the critical path: it is only fetched
   when a map container is about to scroll into view on a WebGL-capable device. */
(function () {
  'use strict';

  var CSS_URL = 'https://api.mapbox.com/mapbox-gl-js/v3.18.1/mapbox-gl.css';
  var JS_URL = 'https://api.mapbox.com/mapbox-gl-js/v3.18.1/mapbox-gl.js';
  var state = 'idle';
  var readyCallbacks = [];
  var errorCallbacks = [];

  function supportsWebGL() {
    try {
      var canvas = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (
        canvas.getContext('webgl2') ||
        canvas.getContext('webgl') ||
        canvas.getContext('experimental-webgl')
      ));
    } catch (e) {
      return false;
    }
  }

  function flush(list) {
    var cbs = list.slice();
    list.length = 0;
    cbs.forEach(function (cb) {
      try { cb(); } catch (e) { /* isolated */ }
    });
  }

  function loadMapbox(onReady, onError) {
    if (window.mapboxgl) {
      if (onReady) onReady();
      return;
    }
    if (onReady) readyCallbacks.push(onReady);
    if (onError) errorCallbacks.push(onError);
    if (state === 'loading') return;

    state = 'loading';
    if (!document.querySelector('link[data-wl-mapbox]')) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = CSS_URL;
      link.setAttribute('data-wl-mapbox', '');
      document.head.appendChild(link);
    }

    var script = document.createElement('script');
    script.src = JS_URL;
    script.async = true;
    script.onload = function () {
      state = 'ready';
      flush(readyCallbacks);
      errorCallbacks.length = 0;
    };
    script.onerror = function () {
      state = 'error';
      readyCallbacks.length = 0;
      flush(errorCallbacks);
    };
    document.head.appendChild(script);
  }

  function whenNear(el, callback, rootMargin) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) {
      callback();
      return;
    }
    var fired = false;
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          if (fired) return;
          fired = true;
          io.disconnect();
          callback();
          return;
        }
      }
    }, { rootMargin: rootMargin || '400px 0px' });
    io.observe(el);
  }

  function fallback(el, message) {
    if (!el) return;
    var wrap = document.createElement('div');
    wrap.className = 'map-fallback';
    var icon = document.createElement('i');
    icon.className = 'fa-solid fa-map-location-dot';
    icon.setAttribute('aria-hidden', 'true');
    var text = document.createElement('span');
    text.textContent = message || 'Map preview is unavailable on this device.';
    wrap.appendChild(icon);
    wrap.appendChild(text);
    el.innerHTML = '';
    el.appendChild(wrap);
  }

  window.wlSupportsWebGL = supportsWebGL;
  window.wlLoadMapbox = loadMapbox;
  window.wlWhenNear = whenNear;
  window.wlMapFallback = fallback;
})();
