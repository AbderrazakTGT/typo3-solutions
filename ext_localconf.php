<?php

declare(strict_types=1);

/**
 * ext_localconf.php — YourVendor/YourExt
 *
 * Global extension configuration loaded by TYPO3 on every request.
 * Registers the PageRenderer hook that injects the FlexForm section
 * validation fix into the backend.
 *
 * Replace:
 *   - "your_ext"    → your extension key (snake_case)
 *   - "YourVendor"  → your vendor namespace
 *   - "YourExt"     → your extension namespace (UpperCamelCase)
 */

defined('TYPO3') or die();

(static function (): void {

    // ─── FlexForm section required-field validation fix ───────────────────────
    //
    // Hooks into PageRenderer::render() (before output) to inject a JS fix
    // that prevents native HTML5 validation from blocking form submission
    // when `required` fields belong to a deleted FlexForm dynamic section.
    //
    // Hook slot: \TYPO3\CMS\Core\Page\PageRenderer → render-preProcess
    // ─────────────────────────────────────────────────────────────────────────
    $GLOBALS['TYPO3_CONF_VARS']['SC_OPTIONS']['t3lib/class.t3lib_pagerenderer.php']['render-preProcess']
        ['your_ext/flexform-section-validation'] =
            \YourVendor\YourExt\Hook\BackendPageRendererHook::class . '->addFlexFormValidationFix';

})();
