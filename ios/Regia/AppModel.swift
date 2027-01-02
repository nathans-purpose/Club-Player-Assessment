import Foundation
import Observation

/// One page in the person's menu, as the site sends it.
struct MenuEntry: Identifiable, Hashable, Decodable {
    /// The site's name for the page, e.g. "home", "squad" (lib/navigation/menu.ts).
    let item: String
    let label: String
    /// Full path, e.g. /klubb/<id>/hem.
    let path: String
    let badge: Int?

    var id: String { path }
}

/// What the site sends over the bridge.
private struct BridgeMessage: Decodable {
    let type: String
    let clubId: String?
    let tabs: [MenuEntry]?
    let more: [MenuEntry]?
    let path: String?
}

@MainActor
@Observable
final class AppModel {
    /// The club whose pages the tabs show; nil before sign-in.
    private(set) var clubId: String?
    /// Shown as tabs at the bottom (the site picks them: the first pages of the person's menu).
    private(set) var tabs: [MenuEntry] = []
    /// Shown under "Mer".
    private(set) var more: [MenuEntry] = []

    /// The chosen tab: a tab's path, or `AppModel.moreTab`.
    var selected: String = ""

    /// A page to open in a tab once that tab's web view exists (from a link in another tab).
    private(set) var pending: [String: URL] = [:]

    /// The pages opened under "Mer", so tapping Mer again can go back to its list.
    var morePath: [MenuEntry] = []

    /// Whether the page shown is dark (the site has its own light/dark choice);
    /// the clock and the tab bar follow it.
    var pageIsDark: Bool?

    static let moreTab = "__more"

    var hasTabs: Bool { !tabs.isEmpty }

    /// The account pages, always last under "Mer".
    var accountEntries: [MenuEntry] {
        var list = [MenuEntry(item: "account", label: "Mitt konto", path: "/konto", badge: nil)]
        if let clubId {
            list.insert(MenuEntry(item: "settings", label: "Inställningar", path: "/klubb/\(clubId)/installningar", badge: nil), at: 0)
        }
        return list
    }

    func receive(_ body: Any) {
        guard JSONSerialization.isValidJSONObject(body),
              let data = try? JSONSerialization.data(withJSONObject: body),
              let message = try? JSONDecoder().decode(BridgeMessage.self, from: data)
        else { return }

        switch message.type {
        case "menu":
            let newTabs = message.tabs ?? []
            let firstTime = tabs.isEmpty || clubId != message.clubId
            clubId = message.clubId
            tabs = newTabs
            more = message.more ?? []
            if firstTime || !(tabs.contains { $0.path == selected } || selected == Self.moreTab) {
                selected = tabs.first?.path ?? ""
            }
        case "open":
            if let path = message.path { open(path: path) }
        case "page":
            // Back at the sign-in page: the person signed out, so the tabs go away.
            // After this message, not during it: signing out closes the web view that sent it.
            if hasTabs, let path = message.path, path.hasPrefix("/logga-in") {
                DispatchQueue.main.async { [weak self] in self?.signOut() }
            }
        default:
            break
        }
    }

    /// Opens a page of the site in the tab it belongs to, or in the current one.
    func open(path: String) {
        let url = AppConfig.url(path: path)
        if let tab = tabFor(path: path) {
            pending[tab.path] = url
            selected = tab.path
        }
    }

    /// A tab was tapped while already open.
    func reselect(_ tab: String) {
        if tab == Self.moreTab {
            morePath = []
        } else {
            WebViewStore.shared.existing(tab)?.reselect()
        }
    }

    func takePending(for tabPath: String) -> URL? {
        pending.removeValue(forKey: tabPath)
    }

    func signOut() {
        clubId = nil
        tabs = []
        more = []
        selected = ""
        pending = [:]
        morePath = []
        WebViewStore.shared.removeAll()
    }

    /// The tab whose page `path` is, or is under (the longest match wins).
    func tabFor(path: String) -> MenuEntry? {
        tabs
            .filter { path == $0.path || path.hasPrefix($0.path + "/") || path.hasPrefix($0.path + "?") }
            .max { $0.path.count < $1.path.count }
    }
}
