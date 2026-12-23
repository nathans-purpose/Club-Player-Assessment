// The refraction of the glass surfaces (`glass` in app/globals.css), like
// Apple's Liquid Glass: near the edges, what lies behind the glass bends in,
// as through the rim of a lens. A displacement map stretched over each glass
// element pushes the backdrop: red steers it sideways, green up and down, and
// the flat middle (50 % grey) leaves it alone.
//
// Only Chromium draws an SVG filter inside backdrop-filter, so the CSS uses it
// only when REFRACT_SCRIPT has marked the page (see app/globals.css).

const MAP = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">` +
    `<defs>` +
    `<linearGradient id="x"><stop offset="0" stop-color="#000"/><stop offset=".16" stop-color="#800000"/><stop offset=".84" stop-color="#800000"/><stop offset="1" stop-color="#f00"/></linearGradient>` +
    `<linearGradient id="y" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset=".22" stop-color="#008000"/><stop offset=".78" stop-color="#008000"/><stop offset="1" stop-color="#0f0"/></linearGradient>` +
    `</defs>` +
    `<rect width="100" height="100" fill="url(#x)"/>` +
    `<rect width="100" height="100" fill="url(#y)" style="mix-blend-mode:screen"/>` +
    `</svg>`,
);

export function LiquidGlassFilter() {
  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: "absolute", width: 0, height: 0 }}>
      <filter id="liquid-glass" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage
          href={`data:image/svg+xml;charset=utf-8,${MAP}`}
          x="0"
          y="0"
          width="100%"
          height="100%"
          preserveAspectRatio="none"
          result="map"
        />
        <feDisplacementMap in="SourceGraphic" in2="map" scale="-22" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}

// Marks the page for refraction in Chromium (Chrome, Edge, Arc, Brave), the
// only engine that draws SVG filters in backdrop-filter. navigator.userAgentData
// exists only there.
export const REFRACT_SCRIPT = `try{var d=navigator.userAgentData;if(d&&d.brands.some(function(b){return/Chromium/.test(b.brand)}))document.documentElement.setAttribute("data-refract","")}catch(e){}`;
