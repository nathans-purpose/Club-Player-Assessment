import SwiftUI

/// "Mer": the person's other pages as a native list, then the account pages.
struct MoreView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        NavigationStack(path: $model.morePath) {
            List {
                if !model.more.isEmpty {
                    Section {
                        ForEach(model.more) { row($0) }
                    }
                }
                Section {
                    ForEach(model.accountEntries) { row($0) }
                }
            }
            .navigationTitle("Mer")
            .navigationDestination(for: MenuEntry.self) { entry in
                WebScreen(key: "more:" + entry.path, start: AppConfig.url(path: entry.path))
                    .navigationTitle(entry.label)
                    .navigationBarTitleDisplayMode(.inline)
            }
        }
    }

    private func row(_ entry: MenuEntry) -> some View {
        NavigationLink(value: entry) {
            Label(entry.label, systemImage: MenuSymbols.name(for: entry.item))
                .badge(entry.badge ?? 0)
        }
    }
}
