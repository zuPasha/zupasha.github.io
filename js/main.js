// ============================================================
//  HELPER: linkify text
// ============================================================
function linkify(text) {
  if (!text) return '';
  let escaped = text.replace(/&/g, '&amp;')
                    .replace(/</g, '&lt;')
                    .replace(/>/g, '&gt;');
  return escaped.replace(
    /(https?:\/\/[^\s]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
  );
}

// ============================================================
//  HELPER: thumbnail path
// ============================================================
function toThumbSrc(src) {
  if (!src) return src;
  return src.replace('images/portfolio/', 'images/portfolio/thumbs/');
}

// ============================================================
//  DOM READY
// ============================================================
document.addEventListener('DOMContentLoaded', function () {

  // ============================================================
  //  LIGHTBOX - FINAL WORKING VERSION
  // ============================================================
  const lightboxOverlay = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCaption = document.getElementById('lightbox-caption');
  const lightboxCounter = document.getElementById('lightbox-counter');
  const closeBtn = document.querySelector('.lightbox-close');
  const prevBtn = document.querySelector('.lightbox-prev');
  const nextBtn = document.querySelector('.lightbox-next');
  const resetBtn = document.getElementById('lightbox-reset');
  const imgWrap = document.getElementById('lightbox-wrap');

  let allImages = [];
  let currentIndex = 0;

  // Natural dimensions (set when image loads)
  let naturalW = 0, naturalH = 0;
  let fitScale = 1;
  let zoomLevel = 1;
  let panX = 0, panY = 0;
  const MAX_ZOOM = 10;

  // Progressive loading state
  let loadToken = 0;          // bumps on every image change, invalidates stale loads
  let showingThumb = false;   // true while the low-res thumbnail stands in
  const preloadCache = new Set();

  let isDragging = false;
  let hasDragged = false;
  let startX, startY, startPanX, startPanY;

  // ----- compute the scale that fits the image inside the container -----
  function computeFitScale() {
    if (naturalW === 0 || naturalH === 0) return 1;
    const rect = imgWrap.getBoundingClientRect();
    const w = rect.width, h = rect.height;
    if (w === 0 || h === 0) return 1;
    return Math.min(w / naturalW, h / naturalH, showingThumb ? Infinity : 1);
  }

  // ----- apply the transform (translate + scale) -----
  function applyTransform() {
    if (!lightboxImg || naturalW === 0 || naturalH === 0) return;
    const rect = imgWrap.getBoundingClientRect();
    const cw = rect.width, ch = rect.height;
    if (cw === 0 || ch === 0) return;

    const scaledW = naturalW * zoomLevel;
    const scaledH = naturalH * zoomLevel;

    // Clamp pan so the image never leaves the viewport
    const maxPanX = Math.max(0, (scaledW - cw) / 2);
    const maxPanY = Math.max(0, (scaledH - ch) / 2);
    panX = Math.min(maxPanX, Math.max(-maxPanX, panX));
    panY = Math.min(maxPanY, Math.max(-maxPanY, panY));

    // Top-left corner position to center the image, then apply pan
    const offsetX = (cw - scaledW) / 2 + panX;
    const offsetY = (ch - scaledH) / 2 + panY;

    lightboxImg.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${zoomLevel})`;
  }

  // ----- reset zoom to fit -----
  function resetZoom() {
    fitScale = computeFitScale();
    zoomLevel = fitScale;
    panX = 0;
    panY = 0;
    applyTransform();
  }

  // ----- progressive image display -----
  function isPixelArt(src) {
    return src.includes('pixel/') || src.includes('_sheet');
  }

  function display(loaded, src, isThumb) {
    naturalW = loaded.naturalWidth;
    naturalH = loaded.naturalHeight;
    showingThumb = isThumb;
    lightboxImg.src = src;
    lightboxImg.style.visibility = 'visible';
    resetZoom();
    requestAnimationFrame(resetZoom);
  }

  function preload(index) {
    const img = allImages[index];
    if (!img || preloadCache.has(img.src)) return;
    preloadCache.add(img.src);
    const p = new Image();
    p.decoding = 'async';
    p.src = img.src;
  }

  function loadLightboxImage() {
    const img = allImages[currentIndex];
    if (!img) return;
    const token = ++loadToken;
    const full = img.src;
    const thumb = isPixelArt(full) ? full : toThumbSrc(full);
    let fullShown = false;

    // Hide whatever was there so the previous image never lingers
    lightboxImg.style.visibility = 'hidden';
    naturalW = 0;
    naturalH = 0;

    const fullLoader = new Image();
    fullLoader.decoding = 'async';
    fullLoader.onload = function () {
      if (token !== loadToken) return;
      fullShown = true;
      preloadCache.add(full);
      display(fullLoader, full, false);
      // quietly warm the neighbours so next/prev feels instant
      if (allImages.length > 1) {
        preload((currentIndex + 1) % allImages.length);
        preload((currentIndex - 1 + allImages.length) % allImages.length);
      }
    };
    fullLoader.src = full;

    if (thumb !== full) {
      const thumbLoader = new Image();
      thumbLoader.onload = function () {
        if (token !== loadToken || fullShown) return;
        display(thumbLoader, thumb, true);
      };
      thumbLoader.src = thumb;
    }
  }

  // ----- update lightbox content -----
  function updateLightbox() {
    const img = allImages[currentIndex];
    if (!img) return;
    lightboxImg.alt = img.alt || '';
    lightboxCaption.innerHTML = linkify(img.caption || '');
    lightboxCounter.textContent = `${currentIndex + 1} / ${allImages.length}`;
    lightboxImg.classList.toggle('pixelated', isPixelArt(img.src));
    loadLightboxImage();
  }

  // ----- open / close / navigation -----
  function openLightbox(index) {
    currentIndex = index;
    lightboxOverlay.classList.add('is-open');
    document.body.style.overflow = 'hidden';
    hasDragged = false;
    updateLightbox();
  }

  function closeLightbox() {
    lightboxOverlay.classList.remove('is-open');
    document.body.style.overflow = '';
    loadToken++; // cancel any in-flight swap
    resetZoom();
  }

  function prevImage() {
    if (allImages.length === 0) return;
    currentIndex = (currentIndex - 1 + allImages.length) % allImages.length;
    updateLightbox();
  }

  function nextImage() {
    if (allImages.length === 0) return;
    currentIndex = (currentIndex + 1) % allImages.length;
    updateLightbox();
  }

  // ----- event listeners -----
  if (lightboxOverlay) {
    closeBtn.addEventListener('click', closeLightbox);
    prevBtn.addEventListener('click', prevImage);
    nextBtn.addEventListener('click', nextImage);
    resetBtn.addEventListener('click', resetZoom);

    lightboxOverlay.addEventListener('click', function (e) {
      if (e.target === this && !hasDragged) closeLightbox();
      hasDragged = false;
    });

    document.addEventListener('keydown', function (e) {
      if (!lightboxOverlay.classList.contains('is-open')) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') prevImage();
      if (e.key === 'ArrowRight') nextImage();
    });

    // ---- wheel zoom (centered on cursor) ----
    lightboxOverlay.addEventListener('wheel', function (e) {
      if (!lightboxOverlay.classList.contains('is-open')) return;
      e.preventDefault();

      const rect = imgWrap.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const delta = e.deltaY > 0 ? -0.12 : 0.12;
      let newZoom = zoomLevel + delta;
      newZoom = Math.min(MAX_ZOOM, Math.max(fitScale, newZoom));
      if (newZoom === zoomLevel) return;

      const oldZoom = zoomLevel;
      const cw = rect.width, ch = rect.height;
      const oldOffsetX = (cw - naturalW * oldZoom) / 2;
      const oldOffsetY = (ch - naturalH * oldZoom) / 2;
      // Point under mouse in image coordinates (relative to image origin)
      const imgX = (mx - (oldOffsetX + panX)) / oldZoom;
      const imgY = (my - (oldOffsetY + panY)) / oldZoom;

      const newOffsetX = (cw - naturalW * newZoom) / 2;
      const newOffsetY = (ch - naturalH * newZoom) / 2;
      panX = mx - newOffsetX - newZoom * imgX;
      panY = my - newOffsetY - newZoom * imgY;

      zoomLevel = newZoom;
      applyTransform();
    }, { passive: false });

    // ---- drag to pan ----
    if (imgWrap) {
      imgWrap.addEventListener('mousedown', function (e) {
        if (zoomLevel <= fitScale * 1.01) return;
        isDragging = true;
        hasDragged = false;
        startX = e.clientX;
        startY = e.clientY;
        startPanX = panX;
        startPanY = panY;
        imgWrap.style.cursor = 'grabbing';
        e.preventDefault();
      });

      document.addEventListener('mousemove', function (e) {
        if (!isDragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) hasDragged = true;
        panX = startPanX + dx;
        panY = startPanY + dy;
        applyTransform();
      });

      document.addEventListener('mouseup', function () {
        if (isDragging) {
          isDragging = false;
          if (imgWrap) imgWrap.style.cursor = 'grab';
        }
      });
    }

    // ---- resize ----
    window.addEventListener('resize', function () {
      if (lightboxOverlay.classList.contains('is-open')) resetZoom();
    });
  }

  // ---- helper ----
  function getImageIndex(imgObj) {
    return allImages.indexOf(imgObj);
  }

  // ============================================================
  //  SCREENSHOT GALLERY (game.html)
  // ============================================================
  const screenshotContainer = document.getElementById('screenshot-gallery');
  const galleryCount = document.getElementById('gallery-count');

  if (screenshotContainer && typeof IMAGE_DATA !== 'undefined') {
    const screenshots = IMAGE_DATA.screenshots || [];
    screenshots.forEach(img => allImages.push(img));

    screenshotContainer.innerHTML = '';
    screenshots.forEach(img => {
      const item = document.createElement('div');
      item.className = 'gallery-item';
      item.innerHTML = `
        <img src="${toThumbSrc(img.src)}" alt="${img.alt || ''}" loading="lazy" decoding="async"
             onerror="this.onerror=null;this.src='${img.src}';" />
        <p class="gallery-item-caption">${linkify(img.caption || '')}</p>
      `;
      const idx = getImageIndex(img);
      item.addEventListener('click', () => openLightbox(idx));
      screenshotContainer.appendChild(item);
    });

    if (galleryCount) {
      galleryCount.textContent = screenshots.length;
    }
  }

  // ============================================================
  //  PORTFOLIO GALLERIES (portfolio.html)
  // ============================================================
  const featuredContainer = document.getElementById('portfolio-featured');
  const featuredCount = document.getElementById('featured-count');
  const folderGrid = document.getElementById('folder-grid');
  const folderContent = document.getElementById('folder-content');

  const folderState = {};

  if ((featuredContainer || folderGrid) && typeof PORTFOLIO_DATA !== 'undefined') {
    const featuredImages = PORTFOLIO_DATA.featured || [];
    const categories = PORTFOLIO_DATA.categories || [];

    featuredImages.forEach(img => allImages.push(img));
    categories.forEach(cat => {
      (cat.images || []).forEach(item => {
        if (item.type !== 'video') {
          allImages.push(item);
        }
      });
    });

    // ---- render featured ----
    if (featuredContainer) {
      featuredContainer.innerHTML = '';
      featuredImages.forEach(img => {
        const item = document.createElement('div');
        item.className = 'gallery-item';

        const imgEl = document.createElement('img');
        imgEl.src = toThumbSrc(img.src);
        imgEl.alt = img.alt || '';
        imgEl.loading = 'lazy';
        imgEl.decoding = 'async';
        imgEl.onerror = function () {
          this.onerror = null;
          this.src = img.src;
        };
        // Apply top crop for character categories
        if (img.src.includes('/character') ||
            img.src.includes('/character2') ||
            img.src.includes('/character3')) {
          imgEl.classList.add('thumb-top');
        }
        item.appendChild(imgEl);

        const caption = document.createElement('p');
        caption.className = 'gallery-item-caption';
        caption.innerHTML = linkify(img.caption || '');
        item.appendChild(caption);

        const idx = getImageIndex(img);
        item.addEventListener('click', () => openLightbox(idx));
        featuredContainer.appendChild(item);
      });
      if (featuredCount) {
        featuredCount.textContent = featuredImages.length;
      }
    }

    // ---- folder cards ----
    let openFolderId = null;

    function renderFolders() {
      if (!folderGrid) return;
      folderGrid.innerHTML = '';
      categories.forEach(cat => {
        const card = document.createElement('div');
        card.className = 'folder-card';
        card.innerHTML = `
          <div class="folder-card-inner">
            <span class="folder-icon">${cat.icon || '📁'}</span>
            <h3>${cat.label}</h3>
            <span class="folder-count">${(cat.images || []).length} items</span>
          </div>
        `;
        card.addEventListener('click', () => toggleFolder(cat.id));
        folderGrid.appendChild(card);
      });
    }

    function renderFolderPage(category) {
      folderContent.innerHTML = '';

      const items = category.images || [];
      const total = items.length;
      if (total === 0) {
        folderContent.innerHTML = '<p style="color:var(--ink-dim);">No items in this category.</p>';
        return;
      }

      const perPage = 20;
      const currentPage = folderState[category.id]?.page || 0;
      const end = Math.min((currentPage + 1) * perPage, total);
      const slice = items.slice(0, end);

      const isVideo = category.type === 'video';
      const grid = document.createElement('div');
      grid.className = isVideo ? 'video-grid' : 'folder-image-grid';

      slice.forEach(item => {
        if (isVideo) {
          const container = document.createElement('div');
          container.className = 'video-item';
          container.innerHTML = `
            <div class="video-wrapper">
              <iframe src="https://www.youtube.com/embed/${item.videoId}" 
                      title="${item.title || ''}" 
                      frameborder="0" 
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                      allowfullscreen>
              </iframe>
            </div>
            <p class="video-caption">${item.title || ''}</p>
            ${item.caption ? `<p class="video-description">${item.caption}</p>` : ''}
          `;
          grid.appendChild(container);
        } else {
          const imgItem = document.createElement('div');
          imgItem.className = 'folder-image-item';
          
          const img = document.createElement('img');
          img.src = toThumbSrc(item.src);
          img.alt = item.alt || '';
          img.loading = 'lazy';
          img.decoding = 'async';
          img.onerror = function () {
            this.onerror = null;
            this.src = item.src;
          };
          // Apply top crop for character categories
          if (['character', 'character2', 'character3'].includes(category.id)) {
            img.classList.add('thumb-top');
          }
          imgItem.appendChild(img);

          const caption = document.createElement('p');
          caption.className = 'folder-image-caption';
          caption.innerHTML = linkify(item.caption || '');
          imgItem.appendChild(caption);

          const idx = getImageIndex(item);
          imgItem.addEventListener('click', () => openLightbox(idx));
          grid.appendChild(imgItem);
        }
      });

      folderContent.appendChild(grid);

      if (end < total) {
        const loadBtn = document.createElement('button');
        loadBtn.className = 'load-more-btn';
        loadBtn.textContent = `Load more (${total - end} remaining)`;
        loadBtn.addEventListener('click', function () {
          folderState[category.id].page += 1;
          renderFolderPage(category);
        });
        folderContent.appendChild(loadBtn);
      }
    }

    function toggleFolder(folderId) {
      if (openFolderId === folderId) {
        openFolderId = null;
        folderContent.innerHTML = '';
        return;
      }

      openFolderId = folderId;
      const category = categories.find(c => c.id === folderId);
      if (!category) return;

      if (!folderState[folderId]) {
        folderState[folderId] = { page: 0 };
      } else {
        folderState[folderId].page = 0;
      }

      renderFolderPage(category);
    }

    renderFolders();
  }

  // ============================================================
  //  PORTFOLIO FAB (floating category selector) - mobile only
  // ============================================================
  const fabToggle = document.getElementById('fab-toggle');
  const fabMenu = document.getElementById('fab-menu');

  if (fabToggle && fabMenu && typeof PORTFOLIO_DATA !== 'undefined') {
    // Build category buttons from data
    const categories = PORTFOLIO_DATA.categories || [];
    if (categories.length > 0) {
      fabMenu.innerHTML = '';
      categories.forEach(cat => {
        const btn = document.createElement('button');
        btn.textContent = cat.icon || '📁';
        btn.setAttribute('aria-label', cat.label);
        btn.title = cat.label;
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          // find the folder card element and click it
          const folderCards = document.querySelectorAll('.folder-card');
          let targetCard = null;
          folderCards.forEach(card => {
            const label = card.querySelector('h3')?.textContent;
            if (label === cat.label) {
              targetCard = card;
            }
          });
          if (targetCard) {
            targetCard.click();
            // close the menu
            fabMenu.classList.remove('is-open');
            // scroll to folder content (smoothly)
            const content = document.getElementById('folder-content');
            if (content) {
              setTimeout(() => {
                content.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 300);
            }
          }
        });
        fabMenu.appendChild(btn);
      });
    }

    // Toggle menu on button click
    fabToggle.addEventListener('click', function (e) {
      e.stopPropagation();
      fabMenu.classList.toggle('is-open');
    });

    // Close when clicking outside
    document.addEventListener('click', function (e) {
      if (!fabToggle.contains(e.target) && !fabMenu.contains(e.target)) {
        fabMenu.classList.remove('is-open');
      }
    });
  }

  // ---- filter buttons (if any) ----
  const filterButtons = document.querySelectorAll('.filter-btn');
  const portfolioItems = document.querySelectorAll('[data-category]');
  if (filterButtons.length && portfolioItems.length) {
    filterButtons.forEach(btn => {
      btn.addEventListener('click', function () {
        filterButtons.forEach(b => b.classList.remove('is-active'));
        this.classList.add('is-active');
        const category = this.getAttribute('data-filter');
        portfolioItems.forEach(item => {
          const show = category === 'all' || item.getAttribute('data-category') === category;
          item.style.display = show ? '' : 'none';
        });
      });
    });
  }

  // ============================================================
  //  COMMISSION STATUS BANNER (contact page)
  // ============================================================
  const statusBanner = document.querySelector('.status-banner');
  if (statusBanner) {
    const isOpen = typeof window.COMMISSIONS_OPEN === 'boolean'
      ? window.COMMISSIONS_OPEN
      : true;

    statusBanner.classList.remove('is-open', 'is-closed');
    statusBanner.classList.add(isOpen ? 'is-open' : 'is-closed');
  }
  

  // ============================================================
  //  BOOK DESCRIPTION "READ MORE" EXPANDERS (books.html)
  // ============================================================
  const bookDescs = document.querySelectorAll('.book-desc');

  bookDescs.forEach(function (desc) {
    const cover = desc.querySelector('.book-cover');
    const toggle = desc.nextElementSibling;
    if (!cover || !toggle || !toggle.classList.contains('read-more-toggle')) return;

    const label = toggle.querySelector('.label');

    function setCollapsed(isCollapsed) {
      if (isCollapsed) {
        desc.style.maxHeight = cover.offsetHeight + 'px';
        desc.classList.add('is-collapsed');
        toggle.setAttribute('aria-expanded', 'false');
        if (label) label.textContent = 'Read more';
      } else {
        desc.style.maxHeight = desc.scrollHeight + 'px';
        desc.classList.remove('is-collapsed');
        toggle.setAttribute('aria-expanded', 'true');
        if (label) label.textContent = 'Read less';
      }
    }

    function measure() {
      desc.style.maxHeight = 'none';
      desc.classList.remove('is-collapsed');
      const fullHeight = desc.scrollHeight;
      const coverHeight = cover.offsetHeight;

      if (fullHeight <= coverHeight + 20) {
        toggle.style.display = 'none';
        return;
      }

      toggle.style.display = '';
      setCollapsed(true);
    }

    toggle.addEventListener('click', function () {
      setCollapsed(!desc.classList.contains('is-collapsed'));
    });

    window.addEventListener('load', measure);
    window.addEventListener('resize', function () {
      if (desc.classList.contains('is-collapsed')) measure();
    });

    measure();
  });

  // ============================================================
  //  SCROLL BUTTONS
  // ============================================================
  const topBtn = document.getElementById('scroll-top');
  const bottomBtn = document.getElementById('scroll-bottom');

  if (topBtn) {
    topBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  if (bottomBtn) {
    bottomBtn.addEventListener('click', () => {
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    });
  }

  // ============================================================
  //  HEADER & TIMELINE MINIMISE BUTTONS (with re-initialisation)
  // ============================================================

  function initMinimiseButtons() {
    // ---- Header minimise ----
    const header = document.querySelector('.site-header');
    const headerMinBtn = document.querySelector('.header-minimise');
    const headerExpandBar = document.getElementById('header-expand-bar');
    const headerExpandBtn = headerExpandBar ? headerExpandBar.querySelector('.expand-btn') : null;

    if (header && headerMinBtn && headerExpandBar && headerExpandBtn) {
      // Remove old listeners to prevent duplicates
      const newMinBtn = headerMinBtn.cloneNode(true);
      headerMinBtn.parentNode.replaceChild(newMinBtn, headerMinBtn);
      // Re-fetch the reference
      const freshMinBtn = document.querySelector('.header-minimise');
      const freshExpandBtn = document.querySelector('#header-expand-bar .expand-btn');

      // Restore saved state
      if (localStorage.getItem('vantapsy_header_collapsed') === 'true') {
        header.classList.add('is-collapsed');
        freshMinBtn.classList.add('is-collapsed');
        freshMinBtn.textContent = 'Maximise ▼';
        headerExpandBar.classList.add('is-visible');
      }

      freshMinBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        const isCollapsed = header.classList.toggle('is-collapsed');
        this.classList.toggle('is-collapsed');
        this.textContent = isCollapsed ? 'Maximise ▼' : '▲';
        headerExpandBar.classList.toggle('is-visible', isCollapsed);
        localStorage.setItem('vantapsy_header_collapsed', isCollapsed ? 'true' : 'false');
        window.dispatchEvent(new Event('resize'));
      });

      if (freshExpandBtn) {
        freshExpandBtn.addEventListener('click', function () {
          header.classList.remove('is-collapsed');
          freshMinBtn.classList.remove('is-collapsed');
          freshMinBtn.textContent = '▲';
          headerExpandBar.classList.remove('is-visible');
          localStorage.setItem('vantapsy_header_collapsed', 'false');
          window.dispatchEvent(new Event('resize'));
        });
      }
    }

    // ---- Timeline minimise ----
    const timeline = document.querySelector('.lore-timeline');
    const timelineMinBtn = document.querySelector('.timeline-minimise');
    const timelineExpandBar = document.getElementById('timeline-expand-bar');
    const timelineExpandBtn = timelineExpandBar ? timelineExpandBar.querySelector('.expand-btn') : null;

    if (timeline && timelineMinBtn && timelineExpandBar && timelineExpandBtn) {
      // Remove old listeners
      const newTimelineBtn = timelineMinBtn.cloneNode(true);
      timelineMinBtn.parentNode.replaceChild(newTimelineBtn, timelineMinBtn);
      const freshTimelineBtn = document.querySelector('.timeline-minimise');
      const freshTimelineExpandBtn = document.querySelector('#timeline-expand-bar .expand-btn');

      // Restore saved state
      if (localStorage.getItem('vantapsy_timeline_collapsed') === 'true') {
        timeline.classList.add('is-collapsed');
        freshTimelineBtn.classList.add('is-collapsed');
        freshTimelineBtn.textContent = 'Maximise ▼';
        timelineExpandBar.classList.add('is-visible');
      }

      freshTimelineBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        const isCollapsed = timeline.classList.toggle('is-collapsed');
        this.classList.toggle('is-collapsed');
        this.textContent = isCollapsed ? 'Maximise ▼' : '▲';
        timelineExpandBar.classList.toggle('is-visible', isCollapsed);
        localStorage.setItem('vantapsy_timeline_collapsed', isCollapsed ? 'true' : 'false');
        // Dispatch custom event for renderer.js to pick up
        document.dispatchEvent(new CustomEvent('timelineToggled'));
        window.dispatchEvent(new Event('resize'));
      });

      if (freshTimelineExpandBtn) {
        freshTimelineExpandBtn.addEventListener('click', function () {
          timeline.classList.remove('is-collapsed');
          freshTimelineBtn.classList.remove('is-collapsed');
          freshTimelineBtn.textContent = '▲';
          timelineExpandBar.classList.remove('is-visible');
          localStorage.setItem('vantapsy_timeline_collapsed', 'false');
          document.dispatchEvent(new CustomEvent('timelineToggled'));
          window.dispatchEvent(new Event('resize'));
        });
      }
    }
  }

  // Initialise on DOM ready
  document.addEventListener('DOMContentLoaded', initMinimiseButtons);

  // Also re-initialise when partials are loaded (header re-injected)
  document.addEventListener('partials:loaded', function () {
    // Small delay to ensure DOM is updated
    setTimeout(initMinimiseButtons, 50);
  });

});