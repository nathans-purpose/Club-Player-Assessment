// Each page sets its own width: the player profile uses the whole screen.
export default function PlayersLayout({ children }: LayoutProps<"/klubb/[clubId]/spelare">) {
  return <main className="flex w-full flex-col">{children}</main>;
}
