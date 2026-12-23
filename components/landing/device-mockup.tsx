import type { CSSProperties, ReactNode } from "react";
import { Shot } from "./shot";

// Real screenshots of the app inside drawn Apple-style devices: a MacBook for
// overviews, an iPad for detailed views and an iPhone for the phone views.
// The frames are small inline SVGs (no extra downloads), drawn to the real
// devices' proportions; the screen is a plain HTML box on top, so the picture
// inside keeps its own pixels and is never stretched.

export type Device = "macbook" | "ipad" | "iphone";

type Geometry = {
  /** The frame's viewBox: x, y, width, height. */
  box: [number, number, number, number];
  /** The screen inside it, in the same units. */
  screen: { x: number; y: number; w: number; h: number; r: number };
};

const GEOMETRY: Record<Device, Geometry> = {
  // A 13-inch MacBook with a 16:10 screen and thin bezels, seen from the front.
  macbook: {
    box: [0, 0, 1000, 612],
    screen: { x: 86, y: 18, w: 828, h: 517.5, r: 5 },
  },
  // An 11-inch iPad Pro in landscape: equal bezels, 1194 × 834 points.
  ipad: {
    box: [0, -4, 1000, 729],
    screen: { x: 36.5, y: 36.5, w: 927, h: 648, r: 15 },
  },
  // A 6.1-inch iPhone: 390 × 844 points, thin bezels, side buttons.
  iphone: {
    box: [-8, 0, 1016, 2076],
    screen: { x: 42.5, y: 48, w: 915, h: 1980, r: 128 },
  },
};

/** The status bar's share of the iPhone screen (47 of 844 points). */
const PHONE_STATUS = 47 / 844;

export function DeviceMockup({
  device,
  children,
  className = "",
  style,
}: {
  device: Device;
  /** What shows on the screen; it fills the screen box. */
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const { box, screen } = GEOMETRY[device];
  const [bx, by, bw, bh] = box;
  const screenStyle: CSSProperties = {
    left: `${((screen.x - bx) / bw) * 100}%`,
    top: `${((screen.y - by) / bh) * 100}%`,
    width: `${(screen.w / bw) * 100}%`,
    height: `${(screen.h / bh) * 100}%`,
    borderRadius: `${(screen.r / screen.w) * 100}% / ${(screen.r / screen.h) * 100}%`,
  };
  return (
    <div
      className={`device device-${device} relative ${className}`}
      style={{ aspectRatio: `${bw} / ${bh}`, ...style }}
    >
      <svg
        viewBox={box.join(" ")}
        className="device-body absolute inset-0 h-full w-full overflow-visible"
        aria-hidden="true"
        focusable="false"
      >
        {device === "macbook" && <MacBookBody />}
        {device === "ipad" && <IPadBody />}
        {device === "iphone" && <IPhoneBody />}
      </svg>
      <div
        className="device-screen absolute overflow-hidden"
        style={screenStyle}
      >
        {device === "iphone" ? (
          <>
            <PhoneStatusBar />
            <div
              className="absolute inset-x-0 bottom-0"
              style={{ top: `${PHONE_STATUS * 100}%` }}
            >
              {children}
            </div>
          </>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

/** A screenshot from public/startsida/ on a device's screen, light or dark to match the page. */
export function DeviceShot({
  device,
  name,
  alt,
  width,
  height,
  sizes,
  eager,
  className,
  style,
}: {
  device: Device;
  name: string;
  alt: string;
  width: number;
  height: number;
  sizes: string;
  eager?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <DeviceMockup device={device} className={className} style={style}>
      <Shot
        name={name}
        alt={alt}
        width={width}
        height={height}
        sizes={sizes}
        eager={eager}
        className="h-full w-full object-cover object-top"
      />
    </DeviceMockup>
  );
}

// The metal of the frames comes from CSS variables (app/globals.css), silver
// on the light page and graphite on the dark one. The gradient ids are the
// same on every copy, so repeated frames share one definition.

function Metal({ id, vertical = true }: { id: string; vertical?: boolean }) {
  return (
    <linearGradient
      id={id}
      x1="0"
      y1="0"
      x2={vertical ? "0" : "1"}
      y2={vertical ? "1" : "0"}
    >
      <stop offset="0" stopColor="var(--device-metal-hi)" />
      <stop offset="0.5" stopColor="var(--device-metal)" />
      <stop offset="1" stopColor="var(--device-metal-lo)" />
    </linearGradient>
  );
}

function MacBookBody() {
  return (
    <>
      <defs>
        <Metal id="device-mac-lid" />
        <linearGradient id="device-mac-base" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--device-metal-hi)" />
          <stop offset="0.25" stopColor="var(--device-metal)" />
          <stop offset="1" stopColor="var(--device-metal-lo)" />
        </linearGradient>
        <linearGradient id="device-mac-hinge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2b2c2f" />
          <stop offset="1" stopColor="#0d0d0f" />
        </linearGradient>
        <filter
          id="device-mac-shadow"
          x="-10%"
          y="-200%"
          width="120%"
          height="500%"
        >
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <filter
          id="device-mac-shadow-tight"
          x="-10%"
          y="-300%"
          width="120%"
          height="700%"
        >
          <feGaussianBlur stdDeviation="2" />
        </filter>
      </defs>
      {/* The shadow on the table: wide and soft, and a tight dark line where it touches. */}
      <ellipse
        cx="500"
        cy="586"
        rx="490"
        ry="10"
        fill="var(--device-shadow)"
        opacity="0.22"
        filter="url(#device-mac-shadow)"
      />
      <ellipse
        cx="500"
        cy="581"
        rx="460"
        ry="2.5"
        fill="var(--device-shadow)"
        opacity="0.45"
        filter="url(#device-mac-shadow-tight)"
      />
      {/* Lid: a thin metal edge around black glass. */}
      <rect
        x="70"
        y="0"
        width="860"
        height="557"
        rx="24"
        fill="url(#device-mac-lid)"
      />
      <rect
        x="72.5"
        y="2.5"
        width="855"
        height="552"
        rx="21.5"
        fill="#09090b"
      />
      <circle cx="500" cy="10" r="2.6" fill="#1d2127" />
      <circle cx="499.4" cy="9.4" r="0.8" fill="#3b4757" />
      {/* Hinge, then the base with its finger notch. */}
      <rect
        x="96"
        y="555"
        width="808"
        height="9"
        rx="2"
        fill="url(#device-mac-hinge)"
      />
      <path
        d="M0 563 H1000 V569 C1000 575.5 993 580 978 580 H22 C7 580 0 575.5 0 569 Z"
        fill="url(#device-mac-base)"
      />
      <path d="M0 563 H1000 V564.6 H0 Z" fill="var(--device-metal-hi)" />
      <path
        d="M432 563 H568 V566 C568 569.5 564 571.5 558 571.5 H442 C436 571.5 432 569.5 432 566 Z"
        fill="var(--device-metal-lo)"
        opacity="0.7"
      />
      <path
        d="M22 580 H978"
        stroke="var(--device-metal-lo)"
        strokeWidth="0.8"
      />
    </>
  );
}

function IPadBody() {
  return (
    <>
      <defs>
        <Metal id="device-ipad-edge" />
      </defs>
      {/* Top button. */}
      <rect
        x="806"
        y="-3.2"
        width="64"
        height="6"
        rx="2.5"
        fill="var(--device-metal-lo)"
      />
      <rect
        x="0"
        y="0"
        width="1000"
        height="721"
        rx="73"
        fill="url(#device-ipad-edge)"
      />
      <rect x="3.5" y="3.5" width="993" height="714" rx="69.5" fill="#09090b" />
      <circle cx="500" cy="18.5" r="3.6" fill="#1d2127" />
      <circle cx="499.2" cy="17.7" r="1.1" fill="#3b4757" />
    </>
  );
}

function IPhoneBody() {
  return (
    <>
      <defs>
        <Metal id="device-iphone-edge" vertical={false} />
      </defs>
      {/* Action button and volume on the left, side button on the right. */}
      <rect
        x="-6"
        y="330"
        width="9"
        height="72"
        rx="3.5"
        fill="var(--device-metal-lo)"
      />
      <rect
        x="-6"
        y="470"
        width="9"
        height="132"
        rx="3.5"
        fill="var(--device-metal-lo)"
      />
      <rect
        x="-6"
        y="640"
        width="9"
        height="132"
        rx="3.5"
        fill="var(--device-metal-lo)"
      />
      <rect
        x="997"
        y="540"
        width="9"
        height="210"
        rx="3.5"
        fill="var(--device-metal-lo)"
      />
      <rect
        x="0"
        y="0"
        width="1000"
        height="2076"
        rx="156"
        fill="url(#device-iphone-edge)"
      />
      <rect x="14" y="14" width="972" height="2048" rx="143" fill="#060607" />
    </>
  );
}

/** The phone's status bar and Dynamic Island, in the app's own top colour. */
function PhoneStatusBar() {
  return (
    <div
      className="device-status absolute inset-x-0 top-0 flex items-center justify-between bg-surface text-foreground"
      style={{ height: `${PHONE_STATUS * 100}%`, padding: "0 8.5%" }}
      aria-hidden="true"
    >
      <span className="device-status-time font-semibold">9:41</span>
      <span
        className="absolute left-1/2 -translate-x-1/2 rounded-full bg-black"
        style={{ top: "23%", width: "32.3%", height: "78%" }}
      />
      <svg viewBox="0 0 27 13" className="h-[38%] w-auto" fill="currentColor">
        <rect
          x="0.5"
          y="0.5"
          width="22"
          height="12"
          rx="3.5"
          fill="none"
          stroke="currentColor"
          opacity="0.4"
        />
        <rect x="2" y="2" width="19" height="9" rx="2" />
        <path d="M24.5 4.5 C25.8 4.9 25.8 8.1 24.5 8.5 Z" opacity="0.4" />
      </svg>
    </div>
  );
}
