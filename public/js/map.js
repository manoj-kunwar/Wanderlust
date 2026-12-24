/* Listing map — lazily loads Mapbox GL when the map nears the viewport and
   degrades to a friendly placeholder on devices without WebGL. */
(function () {
  'use strict';

  var mapEl = document.getElementById('map');
  if (!mapEl) return;

  var styles = {
    streets: 'mapbox://styles/mapbox/streets-v12',
    dark: 'mapbox://styles/mapbox/dark-v11',
    light: 'mapbox://styles/mapbox/light-v11',
    satellite: 'mapbox://styles/mapbox/satellite-v9'
  };
  var mapInstance = null;
  var pendingStyle = null;

  window.changeStyle = function (style) {
    if (!styles[style]) return;
    if (mapInstance) {
      mapInstance.setStyle(styles[style]);
    } else {
      pendingStyle = styles[style];
    }
  };

  function showFallback(message) {
    if (window.wlMapFallback) window.wlMapFallback(mapEl, message);
    else mapEl.innerHTML = '<div class="map-fallback"><span></span></div>';
  }

  if (typeof mapToken === 'undefined' || !mapToken) {
    showFallback('Map preview is not configured.');
    return;
  }

  var coords = (typeof listing !== 'undefined' && listing.geometry && listing.geometry.coordinates &&
    listing.geometry.coordinates.length === 2 && !isNaN(listing.geometry.coordinates[0]))
    ? listing.geometry.coordinates
    : null;

  if (!coords) {
    showFallback('Map location coordinates are not specified for this stay.');
    return;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function initMap() {
    try {
      mapboxgl.accessToken = mapToken;
      mapInstance = new mapboxgl.Map({
        container: 'map',
        style: pendingStyle || styles.streets,
        center: coords,
        zoom: 11
      });
      mapInstance.addControl(new mapboxgl.NavigationControl(), 'top-right');

      var title = (typeof listing !== 'undefined' && listing.title) ? listing.title : 'Wanderlust Stay';
      var location = (typeof listing !== 'undefined' && listing.location) ? listing.location : '';
      var popupHtml = '<div style="font-family:Manrope,sans-serif; padding:4px;">' +
        '<h6 style="font-weight:700; margin-bottom:4px;">' + escapeHtml(title) + '</h6>' +
        '<p style="font-size:0.8rem; color:#666; margin-bottom:4px;">' + escapeHtml(location) + '</p>' +
        '<span style="font-size:0.75rem; color:#b8431f; font-weight:600;">✓ Exact location confirmed upon booking</span>' +
        '</div>';

      new mapboxgl.Marker({ color: '#c24720' })
        .setLngLat(coords)
        .setPopup(new mapboxgl.Popup({ offset: 25 }).setHTML(popupHtml))
        .addTo(mapInstance);
    } catch (err) {
      showFallback('Interactive map is unavailable on this device.');
    }
  }

  function loadWhenNeeded() {
    if (!window.wlWhenNear || !window.wlLoadMapbox) return;
    window.wlWhenNear(mapEl, function () {
      if (!window.wlSupportsWebGL || !window.wlSupportsWebGL()) {
        showFallback((typeof listing !== 'undefined' && listing.location ? listing.location + ' — ' : '') + 'interactive map is unavailable on this device.');
        return;
      }
      window.wlLoadMapbox(initMap, function () {
        showFallback('Map preview could not be loaded right now.');
      });
    }, '400px 0px');
  }

  loadWhenNeeded();
})();
