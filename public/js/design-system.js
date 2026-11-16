/* @ds-bundle: {"format":3,"namespace":"ListaSmartDesignSystem_b999bd","components":[{"name":"Badge","sourcePath":"components/core/Badge.jsx"},{"name":"Button","sourcePath":"components/core/Button.jsx"},{"name":"Card","sourcePath":"components/core/Card.jsx"},{"name":"Input","sourcePath":"components/core/Input.jsx"},{"name":"MarketRow","sourcePath":"components/product/MarketRow.jsx"},{"name":"ProductTile","sourcePath":"components/product/ProductTile.jsx"}],"sourceHashes":{"components/core/Badge.jsx":"67873fd92e21","components/core/Button.jsx":"a6fed957d67f","components/core/Card.jsx":"c92c52f200f2","components/core/Input.jsx":"858b00745ec5","components/product/MarketRow.jsx":"f3b2cf6dcffe","components/product/ProductTile.jsx":"4987e465d299"},"inlinedExternals":[],"unexposedExports":[]} */

(() => {

const __ds_ns = (window.ListaSmartDesignSystem_b999bd = window.ListaSmartDesignSystem_b999bd || {});

const __ds_scope = {};

(__ds_ns.__errors = __ds_ns.__errors || []);

// components/core/Badge.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Small status pill. `count` renders the orange cart badge from the app
 * header; `tone` covers label chips like "MELHOR OPÇÃO" and savings tags.
 */
function Badge({
  children,
  tone = "accent",
  count = false,
  ...rest
}) {
  const tones = {
    accent: {
      background: "var(--accent)",
      color: "#fff"
    },
    success: {
      background: "var(--ls-success-tint)",
      color: "var(--ls-success)"
    },
    neutral: {
      background: "var(--surface-chip)",
      color: "var(--text-muted)"
    },
    dark: {
      background: "var(--ls-black)",
      color: "#fff"
    }
  };
  const t = tones[tone] || tones.accent;
  if (count) {
    return /*#__PURE__*/React.createElement("span", _extends({
      style: {
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: 18,
        height: 18,
        padding: "0 5px",
        borderRadius: "var(--r-pill)",
        fontFamily: "var(--font-sans)",
        fontSize: 10,
        fontWeight: 700,
        background: "var(--accent)",
        color: "#fff",
        ...rest.style
      }
    }, rest), children);
  }
  return /*#__PURE__*/React.createElement("span", _extends({
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 5,
      padding: "5px 10px",
      borderRadius: "var(--r-pill)",
      fontFamily: "var(--font-sans)",
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: "var(--ls-caps)",
      textTransform: "uppercase",
      ...t,
      ...rest.style
    }
  }, rest), children);
}
Object.assign(__ds_scope, { Badge });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Badge.jsx", error: String((e && e.message) || e) }); }

// components/core/Button.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * ListaSmart primary action button. Mirrors Btn.Primary / Btn.Secondary in
 * the app (12dp radius, Material3). Default is the solid near-black button;
 * `accent` is the orange CTA used on marketing surfaces.
 */
function Button({
  children,
  variant = "primary",
  size = "md",
  fullWidth = false,
  icon = null,
  disabled = false,
  ...rest
}) {
  const sizes = {
    md: {
      height: 48,
      padding: "0 20px",
      font: 14
    },
    lg: {
      height: 56,
      padding: "0 28px",
      font: 16
    },
    sm: {
      height: 38,
      padding: "0 14px",
      font: 13
    }
  };
  const s = sizes[size] || sizes.md;
  const variants = {
    primary: {
      background: "var(--ls-black)",
      color: "#fff",
      border: "1px solid var(--ls-black)"
    },
    secondary: {
      background: "#fff",
      color: "var(--ls-black)",
      border: "1px solid var(--ls-black)"
    },
    accent: {
      background: "var(--accent)",
      color: "var(--text-on-accent)",
      border: "1px solid var(--accent)",
      boxShadow: "var(--shadow-accent)"
    },
    ghost: {
      background: "transparent",
      color: "var(--ls-black)",
      border: "1px solid var(--border-card)"
    }
  };
  const v = variants[variant] || variants.primary;
  return /*#__PURE__*/React.createElement("button", _extends({
    disabled: disabled,
    style: {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      height: s.height,
      padding: s.padding,
      width: fullWidth ? "100%" : "auto",
      fontFamily: "var(--font-sans)",
      fontSize: s.font,
      fontWeight: 700,
      lineHeight: 1,
      borderRadius: "var(--r-md)",
      cursor: disabled ? "not-allowed" : "pointer",
      opacity: disabled ? 0.45 : 1,
      transition: "transform .12s ease, filter .12s ease, opacity .12s ease",
      ...v
    },
    onMouseDown: e => !disabled && (e.currentTarget.style.transform = "scale(0.97)"),
    onMouseUp: e => e.currentTarget.style.transform = "scale(1)",
    onMouseLeave: e => e.currentTarget.style.transform = "scale(1)"
  }, rest), icon ? /*#__PURE__*/React.createElement("span", {
    className: "material-symbols-outlined",
    style: {
      fontSize: s.font + 6
    }
  }, icon) : null, children);
}
Object.assign(__ds_scope, { Button });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Button.jsx", error: String((e && e.message) || e) }); }

// components/core/Card.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Surface container. Flat white with a 1px outline by default (the app's
 * MaterialCardView at 0 elevation); `elevated` floats it for marketing use;
 * `sunken` is the gray recommended-market panel.
 */
function Card({
  children,
  variant = "outlined",
  padding = 16,
  radius = "var(--r-md)",
  ...rest
}) {
  const variants = {
    outlined: {
      background: "var(--surface-card)",
      border: "1px solid var(--border-card)"
    },
    elevated: {
      background: "var(--surface-card)",
      border: "none",
      boxShadow: "var(--shadow-float)"
    },
    sunken: {
      background: "var(--surface-sunken)",
      border: "none"
    }
  };
  const v = variants[variant] || variants.outlined;
  return /*#__PURE__*/React.createElement("div", _extends({
    style: {
      borderRadius: radius,
      padding,
      fontFamily: "var(--font-sans)",
      color: "var(--text-strong)",
      ...v,
      ...rest.style
    }
  }, rest), children);
}
Object.assign(__ds_scope, { Card });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Card.jsx", error: String((e && e.message) || e) }); }

// components/core/Input.jsx
try { (() => {
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
/**
 * Outlined text field matching Input.Outlined (12dp radius, orange focus).
 * Set `search` for the rounded chip-style search bar from the home screen.
 */
function Input({
  label,
  icon = null,
  search = false,
  ...rest
}) {
  const [focus, setFocus] = React.useState(false);
  const [showPwd, setShowPwd] = React.useState(false);
  const isPwd = rest.type === "password";
  const actualType = isPwd ? (showPwd ? "text" : "password") : rest.type;
  const field = /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      height: 48,
      padding: "0 14px",
      borderRadius: search ? "var(--r-pill)" : "var(--r-md)",
      background: search ? "var(--surface-chip)" : "var(--surface-card)",
      border: search ? "1px solid transparent" : `1px solid ${focus ? "var(--accent)" : "var(--border-input)"}`,
      boxShadow: search ? "var(--shadow-search)" : "none",
      transition: "border-color .12s ease"
    }
  }, icon ? /*#__PURE__*/React.createElement("span", {
    className: "material-symbols-outlined",
    style: {
      fontSize: 20,
      color: "var(--text-muted)"
    }
  }, icon) : null, /*#__PURE__*/React.createElement("input", _extends({
    onFocus: () => setFocus(true),
    onBlur: () => setFocus(false),
    style: {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      fontFamily: "var(--font-sans)",
      fontSize: 14,
      color: "var(--text-strong)"
    }
  }, rest, {
    type: actualType
  })), isPwd ? /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: () => setShowPwd(s => !s),
    "aria-label": showPwd ? "Ocultar senha" : "Mostrar senha",
    style: {
      border: "none",
      background: "none",
      padding: 0,
      width: 32,
      height: 32,
      flex: "none",
      cursor: "pointer",
      color: "var(--text-muted)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, /*#__PURE__*/React.createElement("span", {
    className: "material-symbols-outlined",
    "aria-hidden": "true",
    style: {
      fontSize: 20
    }
  }, showPwd ? "visibility_off" : "visibility")) : null);
  if (!label) return field;
  return /*#__PURE__*/React.createElement("label", {
    style: {
      display: "block",
      fontFamily: "var(--font-sans)"
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      display: "block",
      fontSize: 13,
      fontWeight: 500,
      color: "var(--text-muted)",
      marginBottom: 6
    }
  }, label), field);
}
Object.assign(__ds_scope, { Input });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/core/Input.jsx", error: String((e && e.message) || e) }); }

// components/product/MarketRow.jsx
try { (() => {
/**
 * A single row in the supermarket price-analysis ranking (item_mercado).
 * Shows rank, market name + distance, the basket total, and a delta vs. the
 * cheapest. `best` highlights the winning market.
 */
function MarketRow({
  rank,
  name,
  distance,
  total,
  delta = null,
  best = false
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "14px 16px",
      borderRadius: "var(--r-md)",
      fontFamily: "var(--font-sans)",
      background: best ? "var(--accent-tint)" : "var(--surface-card)",
      border: best ? "1px solid var(--accent)" : "1px solid var(--border-card)"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      width: 28,
      height: 28,
      flex: "none",
      borderRadius: "var(--r-pill)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontWeight: 700,
      fontSize: 13,
      background: best ? "var(--accent)" : "var(--surface-sunken)",
      color: best ? "#fff" : "var(--text-muted)"
    }
  }, rank), /*#__PURE__*/React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 15,
      fontWeight: 700,
      color: "var(--text-strong)"
    }
  }, name), distance ? /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--text-muted)"
    }
  }, distance) : null), /*#__PURE__*/React.createElement("div", {
    style: {
      textAlign: "right"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      fontFamily: "var(--font-mono)",
      fontSize: 16,
      fontWeight: 700,
      color: "var(--text-strong)"
    }
  }, total), delta ? /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      fontWeight: 700,
      color: best ? "var(--ls-success)" : "var(--text-muted)"
    }
  }, delta) : null));
}
Object.assign(__ds_scope, { MarketRow });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/product/MarketRow.jsx", error: String((e && e.message) || e) }); }

// components/product/ProductTile.jsx
try { (() => {
/**
 * Product grid tile from the home screen: packshot on a soft surface, name +
 * brand, and a circular add-to-list button. Image is a URL (use the
 * /assets/products packshots) or any node.
 */
function ProductTile({
  name,
  brand,
  image,
  onAdd,
  added = false
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: {
      background: "var(--surface-card)",
      border: "1px solid var(--border-card)",
      borderRadius: "var(--r-md)",
      padding: 12,
      fontFamily: "var(--font-sans)",
      display: "flex",
      flexDirection: "column",
      gap: 8,
      position: "relative"
    }
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      height: 96,
      borderRadius: var_("--r-sm"),
      background: "var(--surface-chip)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden"
    }
  }, typeof image === "string" ? /*#__PURE__*/React.createElement("img", {
    src: image,
    alt: name,
    style: {
      maxHeight: "88%",
      maxWidth: "82%",
      objectFit: "contain",
      mixBlendMode: "multiply"
    }
  }) : image), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 14,
      fontWeight: 700,
      color: "var(--text-strong)"
    }
  }, name), /*#__PURE__*/React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--text-muted)"
    }
  }, brand)), /*#__PURE__*/React.createElement("button", {
    onClick: onAdd,
    "aria-label": "Adicionar \xE0 lista",
    style: {
      position: "absolute",
      top: 12,
      right: 12,
      width: 32,
      height: 32,
      borderRadius: "var(--r-pill)",
      border: "none",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: added ? "var(--ls-success)" : "var(--ls-black)",
      color: "#fff",
      transition: "background .15s ease"
    }
  }, /*#__PURE__*/React.createElement("span", {
    className: "material-symbols-outlined",
    style: {
      fontSize: 20
    }
  }, added ? "check" : "add")));
}
function var_(name) {
  return `var(${name})`;
}
Object.assign(__ds_scope, { ProductTile });
})(); } catch (e) { __ds_ns.__errors.push({ path: "components/product/ProductTile.jsx", error: String((e && e.message) || e) }); }

__ds_ns.Badge = __ds_scope.Badge;

__ds_ns.Button = __ds_scope.Button;

__ds_ns.Card = __ds_scope.Card;

__ds_ns.Input = __ds_scope.Input;

__ds_ns.MarketRow = __ds_scope.MarketRow;

__ds_ns.ProductTile = __ds_scope.ProductTile;

})();
