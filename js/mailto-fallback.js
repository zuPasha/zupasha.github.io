// Mailto fallback for every mailto: link on the site.

(function () {
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    // Fallback for older browsers or non-HTTPS local testing.
    return new Promise(function (resolve, reject) {
      try {
        var textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        resolve();
      } catch (err) {
        reject(err);
      }
    });
  }

  function showToast(message) {
    var existing = document.querySelector('.toast');
    if (existing) existing.remove();

    var toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    requestAnimationFrame(function () {
      toast.classList.add('is-visible');
    });

    setTimeout(function () {
      toast.classList.remove('is-visible');
      setTimeout(function () { toast.remove(); }, 300);
    }, 3500);
  }

  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('a[href^="mailto:"]');
    if (!link) return;

    var email = link.getAttribute('href').replace('mailto:', '').split('?')[0];


    copyText(email).catch(function () {
    });

    var blurred = false;
    function onBlur() { blurred = true; }
    window.addEventListener('blur', onBlur);

    setTimeout(function () {
      window.removeEventListener('blur', onBlur);
      if (!blurred) {
        showToast('Copied email address to clipboard: ' + email);
      }
    }, 1200);
  });
})();
