// Small scripts that run in <head> before the page paints, so the page never
// flashes the wrong mode or jumps when it loads. Kept tiny and free of user data.
//
// They live here, in a plain module, and not beside the client components that
// use the same keys: a constant that app/layout.tsx imports from a "use client"
// file reaches the browser as a reference to that file, not as text. On a first
// visit (nothing cached) the browser then had to load that file before React
// could hydrate <head>, and React compared the page's first element with the
// wrong place in the HTML: "Minified React error #418" on every club page.

/** localStorage key for light or dark mode (components/theme-toggle.tsx). */
export const THEME_KEY = "theme";
/** localStorage key for the side menu kept open (components/side-rail.tsx). */
export const MENU_KEY = "menu";
/** localStorage key for where the menu sits on a computer: left (standard) or top. */
export const MENU_PLACE_KEY = "menu-place";
/** localStorage key for what the Meny button opens on a phone or tablet: the whole menu (standard) or the narrow bar of symbols first. */
export const PHONE_MENU_KEY = "phone-menu";

/** Sets <html data-theme="dark"> from the choice stored on this device. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`;

/** Sets <html data-menu="pinned"> and <html data-menu-place="top"> from the choices stored on this device. */
export const MENU_SCRIPT = `try{var d=document.documentElement.dataset;if(localStorage.getItem("${MENU_KEY}")==="pinned")d.menu="pinned";if(localStorage.getItem("${MENU_PLACE_KEY}")==="top")d.menuPlace="top"}catch(e){}`;
