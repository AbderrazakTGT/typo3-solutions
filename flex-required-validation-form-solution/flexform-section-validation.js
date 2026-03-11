/**
 * FlexForm Section Validation Fix — TYPO3 v11
 *
 * Fixes the bug where `required` fields inside deleted dynamic FlexForm sections
 * still block form submission via native HTML5 validation.
 *
 * Optimisations vs v1:
 *  - Un seul listener `click` (délégation unifiée) au lieu de trois.
 *  - Zéro appel `getComputedStyle` (reflow) : détection de visibilité via
 *    `offsetParent` + attribut `hidden` + style inline uniquement.
 *  - Boucles `for...of` sur NodeList (plus rapide que `.forEach` sur grands DOM).
 *  - Sélecteurs CSS pré-construits comme constantes (pas de re-parsing).
 *  - Early-return systématique pour court-circuiter sans branchement inutile.
 *  - MutationObserver limité à `childList` direct sur `<body>` (pas `subtree`).
 *
 * Compatibility: TYPO3 v11, ES6+, sans dépendance externe.
 * @module flexform-section-validation
 */

(function () {
  'use strict';

  // ─── Sélecteurs (compilés une seule fois) ────────────────────────────────────

  const SEL_SECTION        = '.t3js-flex-section';
  const SEL_DELETE_BTN     = '.t3js-flex-section-delete';
  const SEL_CONFIRM_BTN    = '.t3js-modal-confirm, [name="ok"]';
  const SEL_CANCEL_BTN     = '.t3js-modal-cancel, [data-dismiss="modal"]';
  const SEL_FORM           = 'form[name="editform"]';

  // Attribut posé sur chaque champ dont on a retiré `required`.
  const ATTR_WAS_REQUIRED  = 'data-ffsv-req';
  // Attribut posé sur la section marquée supprimée.
  const ATTR_DELETED       = 'data-ffsv-del';

  // Sélecteur combiné pour le submit safety-net : sections marquées OU invisibles.
  // Note : on évite getComputedStyle ; on cible uniquement le style inline direct.
  const SEL_DELETED_SECTIONS =
    `${SEL_SECTION}[${ATTR_DELETED}], ${SEL_SECTION}[hidden], ${SEL_SECTION}[style*="display:none"], ${SEL_SECTION}[style*="display: none"]`;

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  /**
   * Retire `required` de tous les champs d'une section et la marque supprimée.
   * @param {Element} section
   */
  function disableSection(section) {
    for (const field of section.querySelectorAll('[required]')) {
      field.removeAttribute('required');
      field.setAttribute(ATTR_WAS_REQUIRED, '');
    }
    section.setAttribute(ATTR_DELETED, '');
  }

  /**
   * Restaure `required` sur les champs précédemment nettoyés (annulation).
   * @param {Element} section
   */
  function restoreSection(section) {
    for (const field of section.querySelectorAll(`[${ATTR_WAS_REQUIRED}]`)) {
      field.setAttribute('required', '');
      field.removeAttribute(ATTR_WAS_REQUIRED);
    }
    section.removeAttribute(ATTR_DELETED);
  }

  /**
   * Vérifie si une section est visuellement masquée sans appeler getComputedStyle.
   * Couvre : offsetParent null (display:none sur ancêtre), attribut hidden,
   * et style inline direct sur l'élément lui-même.
   * @param {HTMLElement} el
   * @returns {boolean}
   */
  function isHidden(el) {
    return el.offsetParent === null || el.hidden;
  }

  // ─── État ────────────────────────────────────────────────────────────────────

  /** Section en attente de confirmation de suppression. @type {Element|null} */
  let pending = null;

  // ─── Handler unifié (1 seul listener click) ──────────────────────────────────

  /**
   * Point d'entrée unique pour tous les clics délégués sur document.
   * Réduit le nombre de listeners de 3 à 1 et limite les traversées du DOM.
   * @param {MouseEvent} e
   */
  function onClick(e) {
    const t = e.target;

    // 1. Clic sur bouton de suppression de section → mémoriser.
    const delBtn = t.closest(SEL_DELETE_BTN);
    if (delBtn) {
      pending = delBtn.closest(SEL_SECTION) ?? null;
      return;
    }

    // 2. Clic sur confirmation modale → appliquer le fix.
    if (t.closest(SEL_CONFIRM_BTN)) {
      if (pending) {
        disableSection(pending);
        pending = null;
      }
      return;
    }

    // 3. Clic sur annulation modale → abandonner.
    if (t.closest(SEL_CANCEL_BTN)) {
      pending = null;
    }
  }

  // ─── Safety-net au submit (capture phase) ────────────────────────────────────

  /**
   * Appelé avant la validation native du navigateur (capture = true).
   * Nettoie toute section encore marquée supprimée ou masquée par TYPO3.
   * N'appelle pas getComputedStyle → pas de reflow forcé.
   * @param {Event} e
   */
  function onSubmit(e) {
    const form = e.currentTarget;

    // Sections déjà marquées par notre logique ou cachées via style inline / hidden.
    for (const s of form.querySelectorAll(SEL_DELETED_SECTIONS)) {
      disableSection(s);
    }

    // Sections masquées via offsetParent (display:none sur ancêtre, ex: wrapper TYPO3).
    // On limite aux sections non déjà traitées.
    for (const s of form.querySelectorAll(SEL_SECTION)) {
      if (!s.hasAttribute(ATTR_DELETED) && isHidden(s)) {
        disableSection(s);
      }
    }
  }

  // ─── Init ────────────────────────────────────────────────────────────────────

  function init() {
    // Un seul listener délégué pour tous les clics backend.
    document.addEventListener('click', onClick, false);

    const form = document.querySelector(SEL_FORM);
    if (form) {
      form.addEventListener('submit', onSubmit, true);
      return;
    }

    // Formulaire pas encore dans le DOM (chargement asynchrone TYPO3).
    // Observer limité à childList direct sur body (moins coûteux que subtree).
    const obs = new MutationObserver(() => {
      const f = document.querySelector(SEL_FORM);
      if (!f) return;
      f.addEventListener('submit', onSubmit, true);
      obs.disconnect();
    });
    obs.observe(document.body, { childList: true });
  }

  // ─── Boot ────────────────────────────────────────────────────────────────────

  document.readyState === 'loading'
    ? document.addEventListener('DOMContentLoaded', init, { once: true })
    : init();

})();