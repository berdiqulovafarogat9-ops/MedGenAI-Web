/* MedGen AI — Cabinet / Profile safe integration patch.
   This patch deliberately does not fabricate sessions, revoke actions,
   subscription entitlements, scores, or certificates. */
(function () {
  'use strict';

  const css = document.createElement('style');
  css.id = 'medgen-cabinet-patch-style';
  css.textContent = `
    .medgen-auth-loading { position:relative; opacity:.88; cursor:progress !important; }
    .medgen-auth-loading::before {
      content:""; display:inline-block; width:13px; height:13px; margin-right:9px;
      vertical-align:-2px; border:2px solid currentColor; border-right-color:transparent;
      border-radius:50%; animation:medgen-auth-spin .7s linear infinite;
    }
    @keyframes medgen-auth-spin { to { transform:rotate(360deg); } }
  `;
  (document.head || document.documentElement).appendChild(css);

  function normalizeRole(value) {
    return String(value || '').trim().toLowerCase().replace(/[\\s-]+/g, '_');
  }

  function isStudent() {
    const user = window.__MEDGEN_USER || {};
    const role = normalizeRole(user.role || user.user_role || user.type);
    return ['student', 'talaba', 'learner'].includes(role);
  }

  function updateAcademicVisibility() {
    const section = document.querySelector('#academicProfileSection, .academic-profile-section, #academic-profile-fields');
    if (!section) return;
    // Avoid hiding academic fields before authentication has resolved.
    if (!window.__MEDGEN_USER) return;
    section.hidden = !isStudent();
    section.setAttribute('aria-hidden', String(!isStudent()));
  }

  function applyTextCleanup() {
    document.querySelectorAll('[data-i18n="privateDevelopment"]').forEach(el => {
      if (el.textContent !== 'MEDGEN AI · BIOMEDICAL PLATFORM') {
        el.textContent = 'MEDGEN AI · BIOMEDICAL PLATFORM';
      }
      el.style.letterSpacing = '.08em';
    });
    document.querySelectorAll('[data-i18n="privateResearch"]').forEach(el => {
      if (el.textContent !== 'VIRTUAL MEDICAL EDUCATION & RESEARCH') {
        el.textContent = 'VIRTUAL MEDICAL EDUCATION & RESEARCH';
      }
    });

    const phone = document.querySelector('#registerPhone');
    if (phone) {
      phone.required = false;
      const label = phone.closest('label');
      const caption = label && label.querySelector('span');
      if (caption && caption.textContent !== 'Phone number (optional)') caption.textContent = 'Phone number (optional)';
    }
    updateAcademicVisibility();
  }

  function boot() {
    applyTextCleanup();
    const observer = new MutationObserver(() => {
      applyTextCleanup();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener('medgen:user-updated', updateAcademicVisibility);
    // Role state is published by the existing app after login.
    const rolePoll = window.setInterval(() => {
      if (window.__MEDGEN_USER) updateAcademicVisibility();
    }, 800);
    window.addEventListener('pagehide', () => window.clearInterval(rolePoll), { once: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
/* --- Universal Biotechnology 3D Lab embedder --- */
(function () {
  'use strict';

  function injectBiotechLabFrame() {
    var workspace = document.getElementById('workspace');
    if (!workspace) return;

    var isHidden = workspace.hidden || workspace.classList.contains('hidden');
    if (isHidden) return;

    var titleEl = document.getElementById('workspaceTitle');
    var titleText = ((titleEl && titleEl.textContent) || workspace.textContent || '').toLowerCase();
    var isBiotech = titleText.indexOf('biotechnology 3d lab') !== -1 || titleText.indexOf('virtual laboratory') !== -1;
    if (!isBiotech) return;

    var host = document.getElementById('virtualLabTool');
    if (!host) {
      host = document.createElement('div');
      host.id = 'virtualLabTool';
      workspace.appendChild(host);
    }

    host.hidden = false;
    host.classList.remove('hidden');
    host.style.cssText = 'display:block !important;visibility:visible !important;opacity:1 !important;width:100% !important;margin-top:12px !important;';

    var existingFrame = host.querySelector('iframe[data-biotech-lab-embed="1"]');
    if (!existingFrame) {
      host.innerHTML = '';
      var frame = document.createElement('iframe');
      frame.setAttribute('data-biotech-lab-embed', '1');
      frame.src = '/biotechnology-lab.html';
      frame.title = 'Biotechnology 3D Virtual Lab';
      frame.allow = 'fullscreen';
      frame.style.cssText = 'width:100% !important;height:80vh !important;min-height:640px !important;border:1px solid rgba(148,163,184,.25) !important;border-radius:14px !important;background:#071522 !important;display:block !important;';
      host.appendChild(frame);
    }
  }

  function startWatcher() {
    injectBiotechLabFrame();
    var obs = new MutationObserver(function () {
      injectBiotechLabFrame();
    });
    obs.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'hidden', 'style']
    });
    document.addEventListener('click', function () {
      setTimeout(injectBiotechLabFrame, 60);
      setTimeout(injectBiotechLabFrame, 250);
    }, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startWatcher, { once: true });
  } else {
    startWatcher();
  }
})();
