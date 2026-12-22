export default function PlayingIdeaLayout({ children }: LayoutProps<"/klubb/[clubId]/spelide">) {
  return <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6">{children}</main>;
}
