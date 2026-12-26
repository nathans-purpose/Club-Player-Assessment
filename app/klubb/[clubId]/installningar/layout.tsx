export default function SettingsLayout({ children }: LayoutProps<"/klubb/[clubId]/installningar">) {
  return <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-6 has-[.home-editor]:max-w-none has-[.home-editor]:gap-4 has-[.home-editor]:py-4 has-[.menu-editor]:max-w-6xl">{children}</main>;
}
