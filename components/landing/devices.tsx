import type { ReactNode } from "react";

// Simple drawn devices around the start page's screenshots: a laptop, a
// tablet and a phone. Drawn with CSS so they stay sharp at any size, follow
// the page's width, and need no image files of their own. Generic shapes,
// not any maker's artwork. The screen is whatever is passed in.

/** A laptop seen from the front: thin dark bezel with a camera notch, and a base. */
export function Laptop({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`device-laptop ${className}`}>
      <div className="device-laptop-lid">
        <span aria-hidden="true" className="device-laptop-notch" />
        <div className="device-screen rounded-[0.35rem]">{children}</div>
      </div>
      <div aria-hidden="true" className="device-laptop-base">
        <span className="device-laptop-groove" />
      </div>
    </div>
  );
}

/** A tablet standing upright: even dark bezel, rounded corners, a camera dot. */
export function Tablet({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`device-tablet ${className}`}>
      <span aria-hidden="true" className="device-tablet-camera" />
      <div className="device-screen rounded-[1.1rem]">{children}</div>
    </div>
  );
}

/** A phone: narrow bezel, round corners, a camera pill above the screen. */
export function Phone({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`device-phone ${className}`}>
      <div className="device-screen device-phone-screen">
        <span aria-hidden="true" className="device-phone-island" />
        {children}
      </div>
    </div>
  );
}
