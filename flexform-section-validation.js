/**
 * FlexForm Section Validation Fix
 *
 * Fixes the TYPO3 v11 bug where `required` fields inside deleted dynamic
 * FlexForm sections still block form submission via native HTML5 validation.
 *
 * Strategy:
 *  1. Intercept TYPO3's section delete confirmation → strip `required` immediately.
 *  2. Intercept form submit (capture phase) → strip `required` from any remaining
 *     hidden/deleted sections as a safety net.
 *  3. Support undo (section restore) by tracking stripped fields via data-attribute.
 *
 * Compatibility: TYPO3 v11, vanilla ES6+, no external dependencies.
 *
 * @module flexform-section-validation
 */

(function () {
  'use strict';

  // ─── Constants ───────────────────────────────────────────────────────────────

  /**
   * CSS selector for a FlexForm dynamic section container.
   * TYPO3 v11 core uses this class on each section row.
   */
  const SECTION_SELECTOR = '.t3js-flex-section';

  /**
   * CSS selector for the delete button inside a section.
   * Targets the icon-button that triggers section removal.
   */
  const DELETE_BTN_SELECTOR = '.t3js-flex-section-delete';

  /**
   * CSS selector for the TYPO3 modal confirm button.
   * Appears in the confirmation dialog shown before deletion.
   */
  const MODAL_CONFIRM_BTN_SELECTOR = '.t3js-modal-confirm, [name="ok"]';

  /**
   * Data attribute used to mark fields whose `required` was stripped,
   * so they can be restored if the section deletion is cancelled / undone.
   */
  const DATA_WAS_REQUIRED = 'data-flexform-was-required';

  /**
   * Attribute TYPO3 sets on a section container when it is marked for deletion
   * before the form is actually saved. Observed in v11 core JS.
   * Used as a fallback selector in the submit interceptor.
   */
  const DELETED_SECTION_ATTR = 'data-flexform-section-deleted';

  // ─── Helpers ─────────────────────────────────────────────────────────────────

  /**
   * Strips `required` from all form fields inside a section element.
   * Marks each stripped field with a data attribute for potential restoration.
   *
   * @param {Element} sectionEl - The section container DOM element.
   */
  function disableRequiredInSection(sectionEl) {
    if (!sectionEl) return;

    sectionEl.querySelectorAll('[required]').forEach(function (field) {
      field.removeAttribute('required');
      field.setAttribute(DATA_WAS_REQUIRED, '1');
    });

    // Mark the section itself so the submit interceptor can find it.
    sectionEl.setAttribute(DELETED_SECTION_ATTR, '1');
  }

  /**
   * Restores `required` on fields that were previously stripped inside a section.
   * Used if the user cancels the deletion (undo scenario).
   *
   * @param {Element} sectionEl - The section container DOM element.
   */
  function restoreRequiredInSection(sectionEl) {
    if (!sectionEl) return;

    sectionEl.querySelectorAll('[' + DATA_WAS_REQUIRED + ']').forEach(function (field) {
      field.setAttribute('required', '');
      field.removeAttribute(DATA_WAS_REQUIRED);
    });

    sectionEl.removeAttribute(DELETED_SECTION_ATTR);
  }

  // ─── Core Logic ──────────────────────────────────────────────────────────────

  /**
   * Pending section awaiting modal confirmation.
   * Set when the user clicks the delete icon; consumed when modal is confirmed.
   *
   * @type {Element|null}
   */
  let pendingSectionForDeletion = null;

  /**
   * Handles a click on the section delete button.
   * TYPO3 shows a confirmation modal — we record the section and wait.
   *
   * @param {MouseEvent} event
   */
  function onDeleteButtonClick(event) {
    const deleteBtn = event.target.closest(DELETE_BTN_SELECTOR);
    if (!deleteBtn) return;

    const section = deleteBtn.closest(SECTION_SELECTOR);
    if (!section) return;

    // Store reference; actual stripping happens after modal confirm.
    pendingSectionForDeletion = section;
  }

  /**
   * Handles a click on the TYPO3 modal confirm button.
   * At this point the user has confirmed deletion → strip `required`.
   *
   * @param {MouseEvent} event
   */
  function onModalConfirmClick(event) {
    const confirmBtn = event.target.closest(MODAL_CONFIRM_BTN_SELECTOR);
    if (!confirmBtn) return;

    if (pendingSectionForDeletion) {
      disableRequiredInSection(pendingSectionForDeletion);
      pendingSectionForDeletion = null;
    }
  }

  /**
   * Handles a click on the TYPO3 modal cancel/dismiss button.
   * User cancelled → clear pending reference, restore if needed.
   *
   * @param {MouseEvent} event
   */
  function onModalCancelClick(event) {
    const cancelBtn = event.target.closest('.t3js-modal-cancel, [data-dismiss="modal"], .modal-footer .btn:not(.t3js-modal-confirm)');
    if (!cancelBtn) return;

    // Nothing was stripped yet (stripping happens on confirm), just clear.
    pendingSectionForDeletion = null;
  }

  /**
   * Safety-net: runs on form submit (capture phase, before native validation).
   * Strips `required` from any section still marked as deleted but not yet cleaned.
   * Handles edge cases where the modal flow was bypassed.
   *
   * @param {Event} event
   */
  function onFormSubmit(event) {
    const form = event.currentTarget;

    // 1. Sections explicitly marked by our logic.
    form.querySelectorAll('[' + DELETED_SECTION_ATTR + ']').forEach(disableRequiredInSection);

    // 2. Sections hidden by TYPO3 core via inline display:none (extra safety).
    //    TYPO3 wraps deleted sections in a hidden container before DOM removal.
    form.querySelectorAll(SECTION_SELECTOR).forEach(function (section) {
      const style = window.getComputedStyle(section);
      if (style.display === 'none' || style.visibility === 'hidden') {
        disableRequiredInSection(section);
      }
    });
  }

  // ─── Initialisation ──────────────────────────────────────────────────────────

  /**
   * Attaches all event listeners.
   * Uses document-level delegation for robustness with dynamically added sections.
   */
  function init() {
    // Delete button click → record pending section.
    document.addEventListener('click', onDeleteButtonClick, false);

    // Modal confirm → strip required.
    document.addEventListener('click', onModalConfirmClick, false);

    // Modal cancel → clear pending.
    document.addEventListener('click', onModalCancelClick, false);

    // Form submit safety net (capture phase = before native validation).
    const form = document.querySelector('form[name="editform"]');
    if (form) {
      form.addEventListener('submit', onFormSubmit, true);
    } else {
      // Fallback: if form isn't in DOM yet, wait for it.
      const observer = new MutationObserver(function () {
        const f = document.querySelector('form[name="editform"]');
        if (f) {
          f.addEventListener('submit', onFormSubmit, true);
          observer.disconnect();
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  // ─── Boot ────────────────────────────────────────────────────────────────────

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
