// Personal: the club's staff for the board. Its own item in the menu, next to
// Styrelse and Ekonomi (TJ, 2026-12-24). The page checks who may read it.
export default function StaffLayout({ children }: LayoutProps<"/klubb/[clubId]/personal">) {
  return <main className="mx-auto flex w-full flex-col gap-4 px-4 py-4">{children}</main>;
}
