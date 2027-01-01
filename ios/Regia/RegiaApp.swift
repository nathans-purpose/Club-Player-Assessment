import SwiftUI

/// Regia for iPhone: the club's pages from the website, inside a native tab bar.
///
/// The pages themselves come from the live site, so nothing is built twice.
/// The site tells the app which pages the person's role uses (see
/// `WebBridge`), and the app shows the first of them as tabs and the rest
/// under "Mer". Pages can be made fully native one at a time later.
@main
struct RegiaApp: App {
    @State private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .tint(Color.accentColor)
        }
    }
}
