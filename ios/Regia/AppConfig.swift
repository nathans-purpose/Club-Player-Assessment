import Foundation

enum AppConfig {
    /// The live site. Change here when Regia gets its own domain.
    static let liveURL = URL(string: "https://club-player-assessment.vercel.app")!

    /// The site the app shows: the live site, unless the environment variable
    /// REGIA_BASE_URL names another (a preview deployment, or a local server
    /// during development). Only Xcode and `simctl launch` can set it, so an
    /// installed app always uses the live site.
    static let baseURL: URL = {
        if let value = ProcessInfo.processInfo.environment["REGIA_BASE_URL"],
           let url = URL(string: value), url.scheme?.hasPrefix("http") == true, url.host != nil {
            return url
        }
        return liveURL
    }()

    /// Where the app starts. Signed-in people are sent on to their club by the site.
    static let startPath = "/logga-in"

    /// Added to the browser's name so the site knows it is inside the app
    /// (`lib/app-shell.ts` on the web side looks for "RegiaApp").
    /// "Mobile/15E148 Safari/604.1" keeps it reading as an ordinary iPhone.
    static let userAgentName = "Mobile/15E148 Safari/604.1 RegiaApp/1.0"

    /// Name of the message channel the site posts to: window.webkit.messageHandlers.regia.
    static let bridgeName = "regia"

    /// Hosts that open inside the app. Everything else opens in Safari.
    static func opensInApp(_ url: URL) -> Bool {
        guard let host = url.host?.lowercased() else { return true }
        if host == baseURL.host?.lowercased() { return true }
        // Sign-in goes through Supabase.
        return host.hasSuffix(".supabase.co")
    }

    static func url(path: String) -> URL {
        URL(string: path, relativeTo: baseURL)?.absoluteURL ?? baseURL
    }
}
