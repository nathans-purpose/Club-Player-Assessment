import type { ReactNode } from "react";

/**
 * Holds a device on the start page: a soft glow behind it, and the scroll
 * motion that settles the device in place (CSS in app/globals.css).
 */
export function DeviceStage({
  children,
  hero = false,
  className = "",
}: {
  children: ReactNode;
  hero?: boolean;
  className?: string;
}) {
  return (
    <div className={`device-stage ${hero ? "device-stage-hero" : ""} ${className}`}>
      <span aria-hidden="true" className="device-backdrop" />
      <div className="device-float">{children}</div>
    </div>
  );
}

// Simple drawn devices around the start page's screenshots: a laptop, a
// tablet and a phone. Drawn with CSS so they stay sharp at any size, follow
// the page's width, and need no image files of their own. Generic shapes,
// not any maker's artwork. The screen is whatever is passed in.

/** A laptop seen from the front: thin dark bezel with a camera notch, and a base. */
export function Laptop({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={className}>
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
        <div aria-hidden="true" className="device-phone-status">
          <span>9:41</span>
          <svg viewBox="0 0 28 12" className="h-[0.9em] w-auto" fill="currentColor">
            <rect x="0.5" y="0.5" width="23" height="11" rx="3" fill="none" stroke="currentColor" opacity="0.45" />
            <rect x="2" y="2" width="18" height="8" rx="1.8" />
            <rect x="25" y="4" width="2" height="4" rx="1" opacity="0.45" />
          </svg>
        </div>
        {children}
      </div>
    </div>
  );
}
