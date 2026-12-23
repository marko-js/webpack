/******/ (() => { // webpackBootstrap
/******/ 	var __webpack_modules__ = ({

/***/ "./src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/components/nested/index.marko"
/*!*********************************************************************************************************!*\
  !*** ./src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/components/nested/index.marko ***!
  \*********************************************************************************************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__)
/* harmony export */ });
/* harmony import */ var marko_src_runtime_html_index_js__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! marko/src/runtime/html/index.js */ "marko/src/runtime/html/index.js");

const _marko_componentType = "src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/components/nested/index.marko",
  _marko_template = (0,marko_src_runtime_html_index_js__WEBPACK_IMPORTED_MODULE_0__.t)(_marko_componentType);
/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = (_marko_template);

const _marko_component = {
  onCreate() {
    console.log(__BUILD_ID__);
  }
};
_marko_template._ = (0,marko_src_runtime_html_index_js__WEBPACK_IMPORTED_MODULE_0__.f)(function (input, out, _componentDef, _component, state, $global) {
  out.w("<div></div>");
}, {
  t: _marko_componentType,
  d: true
}, _marko_component);

/***/ },

/***/ "./src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/test.marko"
/*!**************************************************************************************!*\
  !*** ./src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/test.marko ***!
  \**************************************************************************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__)
/* harmony export */ });
/* harmony import */ var marko_src_runtime_html_index_js__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! marko/src/runtime/html/index.js */ "marko/src/runtime/html/index.js");
/* harmony import */ var _components_nested_index_marko__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! ./components/nested/index.marko */ "./src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/components/nested/index.marko");
/* harmony import */ var marko_src_runtime_helpers_render_tag_js__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! marko/src/runtime/helpers/render-tag.js */ "marko/src/runtime/helpers/render-tag.js");
/* harmony import */ var marko_src_runtime_helpers_render_tag_js__WEBPACK_IMPORTED_MODULE_2___default = /*#__PURE__*/__webpack_require__.n(marko_src_runtime_helpers_render_tag_js__WEBPACK_IMPORTED_MODULE_2__);

const _marko_componentType = "src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/test.marko",
  _marko_template = (0,marko_src_runtime_html_index_js__WEBPACK_IMPORTED_MODULE_0__.t)(_marko_componentType);
/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = (_marko_template);



const _marko_component = {};
_marko_template._ = (0,marko_src_runtime_html_index_js__WEBPACK_IMPORTED_MODULE_0__.f)(function (input, out, _componentDef, _component, state, $global) {
  out.w("<h1>");
  out.w("Hello World");
  out.w("</h1>");
  marko_src_runtime_helpers_render_tag_js__WEBPACK_IMPORTED_MODULE_2___default()(_components_nested_index_marko__WEBPACK_IMPORTED_MODULE_1__["default"], {}, out, _componentDef, "1");
}, {
  t: _marko_componentType,
  i: true,
  d: true
}, _marko_component);

/***/ },

/***/ "./src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/test.marko?server-entry"
/*!***************************************************************************************************!*\
  !*** ./src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/test.marko?server-entry ***!
  \***************************************************************************************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__)
/* harmony export */ });
/* harmony import */ var _marko_webpack_loader_manifest__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! !!@marko/webpack/loader!?manifest */ "./src/loader/index.ts!?manifest");
/* harmony import */ var _test_marko__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(/*! ./test.marko */ "./src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/test.marko");
/* harmony import */ var marko_src_runtime_helpers_load_tag_js__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(/*! marko/src/runtime/helpers/load-tag.js */ "marko/src/runtime/helpers/load-tag.js");




/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = ((0,marko_src_runtime_helpers_load_tag_js__WEBPACK_IMPORTED_MODULE_2__.withPageAssets)("src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/test.marko", _test_marko__WEBPACK_IMPORTED_MODULE_1__["default"], _marko_webpack_loader_manifest__WEBPACK_IMPORTED_MODULE_0__.flush, "_marko_webpack"));

/***/ },

/***/ "./src/loader/index.ts!?manifest"
/*!***************************************!*\
  !*** ./src/loader/index.ts!?manifest ***!
  \***************************************/
(__unused_webpack_module, __webpack_exports__, __webpack_require__) {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__),
/* harmony export */   flush: () => (/* binding */ flush),
/* harmony export */   renderAssets: () => (/* binding */ renderAssets)
/* harmony export */ });
const manifest = {
  getAssets(entry, buildName) {
    const buildAssets = this.builds[buildName];
    if (!buildAssets) {
      throw new Error("Unable to load assets for build with a '$global.buildName' of '" + buildName + "'.");
    }

    return buildAssets[entry];
  },
  builds: {"browser-A":{"test_xbSt":{"css":["test_xbSt.A.css"],"js":["test_xbSt.A.js"]}},"browser-B":{"test_xbSt":{"css":["test_xbSt.B.css"],"js":["test_xbSt.B.js"]}},"browser-C":{"test_xbSt":{"css":["test_xbSt.C.css"],"js":["test_xbSt.C.js"]}}},
  entries: {"src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/test.marko":"test_xbSt"}
};
/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = (manifest);

// Check if public path is relative, if not we'll set the crossorigin attribute on scripts.
const crossorigin = new URL(__webpack_require__.p, "file:").protocol !== "file:";

function flush($global, type, id) {
  const assets = manifest.getAssets(manifest.entries[id], $global.buildName);
  return type === "block"
    ? styles($global, assets?.css)
    : scripts($global, assets?.js, { crossorigin, async: true });
}

function renderAssets($global, { entry, scriptAttrs, styleAttrs }) {
  const assets = manifest.getAssets(entry, $global.buildName);
  return scripts($global, assets.js, scriptAttrs) + styles($global, assets.css, styleAttrs);
}

function scripts($global, files, attrs) {
  const nonce = $global.cspNonce;
  return link($global, files, src => `<script${toAttrs({ src, nonce, ...attrs })}></script>`);
}

function styles($global, files, attrs) {
  return link($global, files, href => `<link${toAttrs({ rel: "stylesheet", href, ...attrs })}>`);
}

// Skips what the page already has.
function link($global, files, toTag) {
  const written = ($global.___writtenAssets ||= new Set());
  let html = "";
  for (const file of files || []) {
    if (!written.has(file)) {
      written.add(file);
      html += toTag(__webpack_require__.p + file);
    }
  }
  return html;
}

function toAttrs(attrs) {
  let html = "";
  for (const name in attrs) {
    const value = attrs[name];
    if (value === true) html += ` ${name}`;
    else if (value != null && value !== false) {
      html += ` ${name}="${String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`;
    }
  }
  return html;
}


/***/ },

/***/ "http"
/*!***********************!*\
  !*** external "http" ***!
  \***********************/
(module) {

"use strict";
module.exports = require("http");

/***/ },

/***/ "marko/src/runtime/helpers/load-tag.js"
/*!********************************************************!*\
  !*** external "marko/src/runtime/helpers/load-tag.js" ***!
  \********************************************************/
(module) {

"use strict";
module.exports = require("marko/src/runtime/helpers/load-tag.js");

/***/ },

/***/ "marko/src/runtime/helpers/render-tag.js"
/*!**********************************************************!*\
  !*** external "marko/src/runtime/helpers/render-tag.js" ***!
  \**********************************************************/
(module) {

"use strict";
module.exports = require("marko/src/runtime/helpers/render-tag.js");

/***/ },

/***/ "marko/src/runtime/html/index.js"
/*!**************************************************!*\
  !*** external "marko/src/runtime/html/index.js" ***!
  \**************************************************/
(module) {

"use strict";
module.exports = require("marko/src/runtime/html/index.js");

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
/******/ 	/* webpack/runtime/publicPath */
/******/ 	__webpack_require__.p = "";
/******/ 	
/************************************************************************/
let __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be isolated against other modules in the chunk.
(() => {
/*!*************************************************************************************!*\
  !*** ./src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/server.js ***!
  \*************************************************************************************/
const http = __webpack_require__(/*! http */ "http");
const test = __webpack_require__(/*! ./test.marko */ "./src/__tests__/fixtures/with-class-component-plugin-dynamic-bundle/test.marko?server-entry");

http
  .createServer((req, res) => {
    test.render({ $global: { buildName: "A" } }, res);
  })
  .listen(0);

})();

/******/ })()
;