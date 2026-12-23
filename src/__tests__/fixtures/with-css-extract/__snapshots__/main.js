/******/ (() => { // webpackBootstrap
/******/ 	var __webpack_modules__ = ({

/***/ "./src/__tests__/fixtures/with-css-extract/test.marko.css!=!./src/loader/index.ts!./src/__tests__/fixtures/with-css-extract/test.marko?marko-virtual=.css"
/*!****************************************************************************************************************************************************************!*\
  !*** ./src/__tests__/fixtures/with-css-extract/test.marko.css!=!./src/loader/index.ts!./src/__tests__/fixtures/with-css-extract/test.marko?marko-virtual=.css ***!
  \****************************************************************************************************************************************************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
// extracted by mini-css-extract-plugin


/***/ },

/***/ "./src/__tests__/fixtures/with-css-extract/test.marko?marko-virtual=.css"
/*!*******************************************************************************!*\
  !*** ./src/__tests__/fixtures/with-css-extract/test.marko?marko-virtual=.css ***!
  \*******************************************************************************/
(module, __unused_webpack_exports, __webpack_require__) {

module.exports = __webpack_require__(/*! ./test.marko.css!=!./src/loader/index.ts!./test.marko?marko-virtual=.css */ "./src/__tests__/fixtures/with-css-extract/test.marko.css!=!./src/loader/index.ts!./src/__tests__/fixtures/with-css-extract/test.marko?marko-virtual=.css");

/***/ },

/***/ "marko/src/runtime/components/defineComponent.js"
/*!******************************************************************!*\
  !*** external "marko/src/runtime/components/defineComponent.js" ***!
  \******************************************************************/
(module) {

"use strict";
module.exports = require("marko/src/runtime/components/defineComponent.js");

/***/ },

/***/ "marko/src/runtime/components/registry.js"
/*!***********************************************************!*\
  !*** external "marko/src/runtime/components/registry.js" ***!
  \***********************************************************/
(module) {

"use strict";
module.exports = require("marko/src/runtime/components/registry.js");

/***/ },

/***/ "marko/src/runtime/vdom/index.js"
/*!**************************************************!*\
  !*** external "marko/src/runtime/vdom/index.js" ***!
  \**************************************************/
(module) {

"use strict";
module.exports = require("marko/src/runtime/vdom/index.js");

/***/ }

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		if (!(moduleId in __webpack_modules__)) {
/******/ 			delete __webpack_module_cache__[moduleId];
/******/ 			var e = new Error("Cannot find module '" + moduleId + "'");
/******/ 			e.code = 'MODULE_NOT_FOUND';
/******/ 			throw e;
/******/ 		}
/******/ 		__webpack_modules__[moduleId](module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/compat get default export */
/******/ 	// getDefaultExport function for compatibility with non-harmony modules
/******/ 	__webpack_require__.n = (module) => {
/******/ 		var getter = module && module.__esModule ?
/******/ 			() => (module['default']) :
/******/ 			() => (module);
/******/ 		__webpack_require__.d(getter, { a: getter });
/******/ 		return getter;
/******/ 	};
/******/ 	
/******/ 	/* webpack/runtime/define property getters */
/******/ 	// define getter/value functions for harmony exports
/******/ 	__webpack_require__.d = (exports, definition) => {
/******/ 		for(var key in definition) {
/******/ 			if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 				Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 			}
/******/ 		}
/******/ 	};
/******/ 	
/******/ 	/* webpack/runtime/hasOwnProperty shorthand */
/******/ 	__webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop));
/******/ 	
/******/ 	/* webpack/runtime/make namespace object */
/******/ 	// define __esModule on exports
/******/ 	__webpack_require__.r = (exports) => (Object.defineProperties(exports, { [Symbol.toStringTag]: { value: 'Module' }, __esModule: { value: true } }));
/******/ 	
/************************************************************************/
let __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be in strict mode.
(() => {
"use strict";
/*!************************************************************!*\
  !*** ./src/__tests__/fixtures/with-css-extract/test.marko ***!
  \************************************************************/
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__)
/* harmony export */ });
/* harmony import */ var marko_src_runtime_vdom_index_js__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! marko/src/runtime/vdom/index.js */ "marko/src/runtime/vdom/index.js");
/* harmony import */ var _test_marko_marko_virtual_css__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! ./test.marko?marko-virtual=.css */ "./src/__tests__/fixtures/with-css-extract/test.marko?marko-virtual=.css");
/* harmony import */ var marko_src_runtime_components_registry_js__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! marko/src/runtime/components/registry.js */ "marko/src/runtime/components/registry.js");
/* harmony import */ var marko_src_runtime_components_defineComponent_js__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(/*! marko/src/runtime/components/defineComponent.js */ "marko/src/runtime/components/defineComponent.js");
/* harmony import */ var marko_src_runtime_components_defineComponent_js__WEBPACK_IMPORTED_MODULE_3___default = /*#__PURE__*/__webpack_require__.n(marko_src_runtime_components_defineComponent_js__WEBPACK_IMPORTED_MODULE_3__);

const _marko_componentType = "src/__tests__/fixtures/with-css-extract/test.marko",
  _marko_template = (0,marko_src_runtime_vdom_index_js__WEBPACK_IMPORTED_MODULE_0__.t)(_marko_componentType);
/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = (_marko_template);



(0,marko_src_runtime_components_registry_js__WEBPACK_IMPORTED_MODULE_2__.r)(_marko_componentType, () => _marko_template);
const _marko_component = {};
_marko_template._ = (0,marko_src_runtime_vdom_index_js__WEBPACK_IMPORTED_MODULE_0__.f)(function (input, out, _componentDef, _component, state, $global) {
  out.be("h1", null, "0", _component, null, 0);
  out.t("Hello World", _component);
  out.ee();
}, {
  t: _marko_componentType,
  i: true,
  d: true
}, _marko_component);

_marko_template.Component = marko_src_runtime_components_defineComponent_js__WEBPACK_IMPORTED_MODULE_3___default()(_marko_component, _marko_template._);
})();

/******/ })()
;