(() => {
  'use strict';

  // Bootstrap form validation
  const forms = document.querySelectorAll('.needs-validation');
  Array.from(forms).forEach(form => {
    form.addEventListener('submit', event => {
      if (!form.checkValidity()) {
        event.preventDefault();
        event.stopPropagation();
      }
      form.classList.add('was-validated');
    }, false);
  });

  // Tax Switch display listener
  const taxSwitch = document.getElementById("taxSwitch");
  if (taxSwitch) {
    taxSwitch.addEventListener("click", () => {
      document.querySelectorAll(".tax-info").forEach(el => {
        el.style.display = taxSwitch.checked ? "inline" : "none";
      });
    });
  }

  // Scroll reveal animation
  const revealEls = document.querySelectorAll('[data-reveal]');
  if (revealEls.length) {
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !('IntersectionObserver' in window)) {
      revealEls.forEach(el => el.classList.add('is-visible'));
    } else {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
      revealEls.forEach(el => observer.observe(el));
      // Safety net: make sure nothing stays hidden if observer misses
      setTimeout(() => revealEls.forEach(el => el.classList.add('is-visible')), 2500);
    }
  }
})();

// Global Toast Messenger
function showToast(message) {
  let toast = document.getElementById('wanderToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'wanderToast';
    toast.className = 'wander-toast';
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => {
    toast.classList.remove('show');
  }, 2400);
}

// Global Wishlist AJAX Toggle
async function toggleWishlist(event, listingId) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }

  const btn = event ? event.currentTarget : null;
  const isLoggedIn = btn && btn.dataset ? btn.dataset.loggedIn === 'true' : true;

  if (!isLoggedIn) {
    window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
    return;
  }

  try {
    const res = await fetch('/wishlists/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listingId })
    });

    const data = await res.json();
    if (res.ok && data.success) {
      if (btn) {
        const icon = btn.querySelector('i');
        if (data.saved) {
          btn.classList.add('liked');
          if (icon) {
            icon.className = 'fa-solid fa-heart text-danger';
          }
          btn.style.transform = 'scale(1.25)';
          setTimeout(() => btn.style.transform = 'scale(1)', 200);
        } else {
          btn.classList.remove('liked');
          if (icon) {
            icon.className = 'fa-regular fa-heart';
          }
        }
      }

      // Check if button has label on show page
      const label = document.getElementById('wishlistBtnLabel');
      if (label) {
        label.textContent = data.saved ? 'Saved' : 'Save';
      }

      showToast(data.message || (data.saved ? '❤️ Saved to Wishboard' : '🤍 Removed from Wishboard'));
    } else {
      showToast(data.error || 'Please login to save items.');
    }
  } catch (err) {
    console.error('Wishlist toggle error:', err);
    showToast('Unable to update wishlist right now.');
  }
}
