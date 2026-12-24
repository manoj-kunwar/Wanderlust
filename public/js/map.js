if (typeof mapToken !== 'undefined' && mapToken && document.getElementById('map')) {
  try {
    const coords = (typeof listing !== 'undefined' && listing.geometry && listing.geometry.coordinates && listing.geometry.coordinates.length === 2 && !isNaN(listing.geometry.coordinates[0]))
      ? listing.geometry.coordinates
      : null;

    if (!coords) {
      document.getElementById('map').innerHTML = '<div class="d-flex align-items-center justify-content-center h-100 bg-light text-muted rounded-4 p-4"><i class="fa-solid fa-map-location-dot me-2"></i>Map location coordinates not specified for this stay.</div>';
    } else {
      mapboxgl.accessToken = mapToken;
      const map = new mapboxgl.Map({
        container: 'map',
        style: 'mapbox://styles/mapbox/streets-v12',
        center: coords,
        zoom: 11
      });

      map.addControl(new mapboxgl.NavigationControl(), 'top-right');

      const popupHtml = `
        <div style="font-family:'Plus Jakarta Sans',sans-serif; padding:4px;">
          <h6 style="font-weight:700; margin-bottom:4px;">${typeof listing !== 'undefined' ? listing.title : 'Wanderlust Stay'}</h6>
          <p style="font-size:0.8rem; color:#666; margin-bottom:4px;">${typeof listing !== 'undefined' ? listing.location : ''}</p>
          <span style="font-size:0.75rem; color:#ff385c; font-weight:600;">✓ Exact location confirmed upon booking</span>
        </div>
      `;

      new mapboxgl.Marker({ color: '#ff385c' })
        .setLngLat(coords)
        .setPopup(new mapboxgl.Popup({ offset: 25 }).setHTML(popupHtml))
        .addTo(map);

      window.changeStyle = function (style) {
        const styles = {
          streets: "mapbox://styles/mapbox/streets-v12",
          dark: "mapbox://styles/mapbox/dark-v11",
          light: "mapbox://styles/mapbox/light-v11",
          satellite: "mapbox://styles/mapbox/satellite-v9"
        };
        if (styles[style]) {
          map.setStyle(styles[style]);
        }
      };
    }
  } catch (err) {
    console.log("Mapbox initialization note:", err.message);
  }
}
