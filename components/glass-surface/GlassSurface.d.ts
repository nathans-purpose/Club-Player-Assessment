import type { CSSProperties, ForwardRefExoticComponent, HTMLAttributes, ReactNode, RefAttributes, RefObject } from "react";

// Types for the React Bits GlassSurface (GlassSurface.jsx), for the props this app uses and the rest of the table.
export type GlassSurfaceProps = Omit<HTMLAttributes<HTMLDivElement>, "style"> & {
  children?: ReactNode;
  width?: number | string;
  height?: number | string;
  borderRadius?: number;
  shape?: string;
  backdrop?: RefObject<HTMLElement | null>;
  refraction?: number;
  depth?: number;
  zoom?: number;
  dispersion?: number;
  frost?: number;
  tint?: string;
  tintOpacity?: number;
  cutout?: boolean;
  bare?: boolean;
  saturation?: number;
  brightness?: number;
  shine?: number;
  lightAngle?: number;
  shadow?: number;
  elasticity?: number;
  interactive?: boolean;
  followPointer?: boolean;
  adaptive?: boolean;
  intro?: boolean;
  introDelay?: number;
  showFps?: boolean;
  className?: string;
  style?: CSSProperties;
};

declare const GlassSurface: ForwardRefExoticComponent<GlassSurfaceProps & RefAttributes<HTMLDivElement>>;
export default GlassSurface;
export const GlassGroup: ForwardRefExoticComponent<GlassSurfaceProps & { merge?: number } & RefAttributes<HTMLDivElement>>;
export const GlassLens: (props: Record<string, unknown>) => ReactNode;
