<?php

declare(strict_types=1);

namespace YourVendor\YourExt\Hook;

use TYPO3\CMS\Core\Page\PageRenderer;
use TYPO3\CMS\Core\Utility\GeneralUtility;
use TYPO3\CMS\Core\Utility\PathUtility;
use TYPO3\CMS\Backend\Controller\EditDocumentController;

/**
 * BackendPageRendererHook
 *
 * Injects the FlexForm section validation fix JavaScript into the TYPO3 backend
 * page renderer — but ONLY on record editing pages where a FlexForm is present.
 *
 * Registered via $GLOBALS['TYPO3_CONF_VARS']['SC_OPTIONS'] in ext_localconf.php.
 */
class BackendPageRendererHook
{
    /**
     * Path to the fix script, relative to the extension root.
     */
    private const JS_ASSET_PATH = 'EXT:your_ext/Resources/Public/JavaScript/flexform-section-validation.js';

    /**
     * Hook: called by PageRenderer before it renders the page.
     *
     * @param array                $params  Hook parameters (unused but required by signature).
     * @param PageRenderer         $pageRenderer
     */
    public function addFlexFormValidationFix(array $params, PageRenderer $pageRenderer): void
    {
        // Only inject on backend editing contexts.
        if (!$this->isBackendEditingContext()) {
            return;
        }

        // Only inject if the current request concerns a table that may carry FlexForms.
        if (!$this->requestInvolvesFlexForm()) {
            return;
        }

        $scriptPath = PathUtility::getAbsoluteWebPath(
            GeneralUtility::getFileAbsFileName(self::JS_ASSET_PATH)
        );

        // Load after DOM is ready; defer avoids blocking page render.
        $pageRenderer->addJsFile(
            $scriptPath,
            'text/javascript',
            false,   // compress
            false,   // force-on-top
            '',      // allWrap
            false,   // excludeFromConcatenation
            '|',     // splitChar
            false,   // async
            true     // defer
        );
    }

    // ─── Private helpers ──────────────────────────────────────────────────────

    /**
     * Returns true when we are in the TYPO3 backend edit document context.
     * Checks the current script name to avoid injecting into unrelated modules.
     */
    private function isBackendEditingContext(): bool
    {
        // TYPO3 v11 backend edit routes all go through EditDocumentController.
        // We detect this via the server script path as a lightweight heuristic.
        $scriptFilename = $_SERVER['SCRIPT_FILENAME'] ?? '';

        if (str_contains($scriptFilename, '/typo3/index.php')) {
            $route = GeneralUtility::_GET('route') ?? '';
            // Standard edit route in v11.
            return str_contains($route, '/record/edit')
                || str_contains($route, 'record_edit');
        }

        return false;
    }

    /**
     * Returns true if the current edit request targets a table registered
     * with FlexForm fields in TCA.
     *
     * Checks the `table` GET parameter against TCA to see if any column
     * uses `flex` type — avoiding injection on unrelated record editors.
     */
    private function requestInvolvesFlexForm(): bool
    {
        $table = GeneralUtility::_GET('edit');

        if (empty($table) || !is_array($table)) {
            // Could not determine table; inject to be safe.
            return true;
        }

        $tableName = array_key_first($table);

        if (!isset($GLOBALS['TCA'][$tableName]['columns'])) {
            return true;
        }

        foreach ($GLOBALS['TCA'][$tableName]['columns'] as $columnConfig) {
            if (($columnConfig['config']['type'] ?? '') === 'flex') {
                return true;
            }
        }

        return false;
    }
}
