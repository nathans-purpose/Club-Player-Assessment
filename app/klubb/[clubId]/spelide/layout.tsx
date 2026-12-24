export default function PlayingIdeaLayout({ children }: LayoutProps<"/klubb/[clubId]/spelide">) {
  return <main className="mx-auto flex w-full flex-col gap-4 px-4 py-4 lg:flex-1 short:gap-3 short:py-3">{children}</main>;
}
