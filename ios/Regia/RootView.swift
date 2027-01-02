import SwiftUI

struct RootView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        Group {
            if model.hasTabs {
                TabView(selection: Binding(
                    get: { model.selected },
                    set: { tab in
                        // Tapping the open tab again: to the top, then to its first page.
                        if tab == model.selected { model.reselect(tab) } else { model.selected = tab }
                    }
                )) {
                    ForEach(model.tabs) { entry in
                        Tab(entry.label, systemImage: MenuSymbols.name(for: entry.item), value: entry.path) {
                            WebScreen(key: entry.path, start: AppConfig.url(path: entry.path))
                        }
                        .badge(entry.badge ?? 0)
                    }
                    Tab("Mer", systemImage: "ellipsis", value: AppModel.moreTab) {
                        MoreView()
                    }
                }
                .minimizingTabBarOnScroll()
                .sensoryFeedback(.selection, trigger: model.selected)
            } else {
                // Sign-in and the pages before a club is chosen: no tab bar.
                WebScreen(key: "start", start: AppConfig.url(path: AppConfig.startPath))
            }
        }
        .animation(.smooth, value: model.hasTabs)
        .preferredColorScheme(model.pageIsDark.map { $0 ? .dark : .light })
    }
}

private extension View {
    /// iOS 26: the Liquid Glass tab bar shrinks while scrolling down, so pages get the whole screen.
    @ViewBuilder
    func minimizingTabBarOnScroll() -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            self.tabBarMinimizeBehavior(.onScrollDown)
        } else {
            self
        }
        #else
        self
        #endif
    }
}
