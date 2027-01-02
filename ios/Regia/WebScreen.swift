import SwiftUI
import WebKit

/// Keeps one web view per tab alive, so a tab keeps its page and scroll
/// position when the person switches away and back, like a native app.
@MainActor
final class WebViewStore {
    static let shared = WebViewStore()
    private var views: [String: RegiaWebView] = [:]

    func view(for key: String, start: URL, model: AppModel) -> RegiaWebView {
        if let view = views[key] { return view }
        let view = RegiaWebView(key: key, model: model)
        view.load(URLRequest(url: start))
        views[key] = view
        return view
    }

    /// After signing out every tab starts over.
    func removeAll() {
        views.values.forEach { $0.removeFromSuperview() }
        views = [:]
    }
}

/// A page of the site in one tab.
struct WebScreen: View {
    @Environment(AppModel.self) private var model
    /// Which tab (or "Mer" page) this is; each has its own web view.
    let key: String
    let start: URL

    @State private var offline = false

    var body: some View {
        WebViewContainer(key: key, start: start, offline: $offline)
            // The page colour reaches every edge; the page itself keeps its
            // content clear of the clock, the home indicator and the tab bar
            // with env(safe-area-inset-*) (see RegiaWebView.safeAreaScript).
            .ignoresSafeArea()
            .background(Color(uiColor: .systemBackground))
            .overlay {
                if offline {
                    OfflineView {
                        offline = false
                        WebViewStore.shared.view(for: key, start: start, model: model).reload()
                    }
                }
            }
            .onChange(of: model.selected, initial: true) { _, selected in
                // A link in another tab asked for a page in this one.
                guard selected == key, let url = model.takePending(for: key) else { return }
                WebViewStore.shared.view(for: key, start: start, model: model).load(URLRequest(url: url))
            }
    }
}

private struct WebViewContainer: UIViewRepresentable {
    @Environment(AppModel.self) private var model
    let key: String
    let start: URL
    @Binding var offline: Bool

    func makeUIView(context: Context) -> UIView {
        let holder = UIView()
        holder.backgroundColor = .systemBackground
        let web = WebViewStore.shared.view(for: key, start: start, model: model)
        web.onOffline = { offline = $0 }
        web.removeFromSuperview()
        web.translatesAutoresizingMaskIntoConstraints = false
        holder.addSubview(web)
        NSLayoutConstraint.activate([
            web.leadingAnchor.constraint(equalTo: holder.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: holder.trailingAnchor),
            web.topAnchor.constraint(equalTo: holder.topAnchor),
            web.bottomAnchor.constraint(equalTo: holder.bottomAnchor),
        ])
        return holder
    }

    func updateUIView(_ uiView: UIView, context: Context) {}
}

/// WKWebView with Regia's settings: shared sign-in across tabs, the bridge
/// to the site, pull to refresh, swipe back, links outside Regia in Safari,
/// and files (PDF, Excel) saved or shared through the share sheet.
@MainActor
final class RegiaWebView: WKWebView, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    let key: String
    private weak var model: AppModel?
    var onOffline: ((Bool) -> Void)?
    private var downloadURLs: [ObjectIdentifier: URL] = [:]

    init(key: String, model: AppModel) {
        self.key = key
        self.model = model

        let config = WKWebViewConfiguration()
        // The default store is shared by every web view, so signing in once signs in every tab.
        config.websiteDataStore = .default()
        config.applicationNameForUserAgent = AppConfig.userAgentName
        config.allowsInlineMediaPlayback = true
        config.defaultWebpagePreferences.preferredContentMode = .mobile
        let controller = WKUserContentController()
        controller.addUserScript(WKUserScript(source: Self.safeAreaScript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        controller.addUserScript(WKUserScript(source: Self.pageColourScript, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        config.userContentController = controller

        super.init(frame: .zero, configuration: config)

        controller.add(BridgeHandler(model: model), name: AppConfig.bridgeName)
        controller.add(PageColourHandler(view: self), name: "regiaPageColour")
        navigationDelegate = self
        uiDelegate = self
        allowsBackForwardNavigationGestures = true
        allowsLinkPreview = true
        isOpaque = false
        backgroundColor = .systemBackground
        scrollView.backgroundColor = .systemBackground
        // The page pads itself with env(safe-area-inset-*), so the scroll view
        // must not add the same insets again.
        scrollView.contentInsetAdjustmentBehavior = .never
        #if DEBUG
        if #available(iOS 16.4, *) { isInspectable = true }
        #endif

        let refresh = UIRefreshControl()
        refresh.addTarget(self, action: #selector(pulled(_:)), for: .valueChanged)
        scrollView.refreshControl = refresh
    }

    /// Lets the page draw under the clock and the home indicator
    /// (viewport-fit=cover), keeps its content clear of them with padding,
    /// and moves what the site pins to the top of the screen down as well.
    private static let safeAreaScript = """
    (function () {
      function fitViewport() {
        var meta = document.querySelector('meta[name="viewport"]');
        if (!meta) {
          meta = document.createElement('meta');
          meta.name = 'viewport';
          meta.content = 'width=device-width, initial-scale=1';
          (document.head || document.documentElement).appendChild(meta);
        }
        if (meta.content.indexOf('viewport-fit') === -1) meta.content += ', viewport-fit=cover';
      }
      var style = document.createElement('style');
      style.id = 'regia-app-safe-area';
      style.textContent = [
        'html { background: var(--background, Canvas); }',
        'body { padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom); }',
        '.site-header { padding-top: env(safe-area-inset-top); }',
        '.club-topbar.sticky { top: env(safe-area-inset-top); }'
      ].join('\\n');
      function install() {
        fitViewport();
        if (!document.getElementById(style.id)) (document.head || document.documentElement).appendChild(style);
      }
      install();
      document.addEventListener('DOMContentLoaded', install);
      // Client-side navigation may replace the head's viewport tag.
      new MutationObserver(fitViewport).observe(document.documentElement, { childList: true, subtree: true });
    })();
    """

    /// Reports the page's background colour, so pulling past the top or
    /// bottom of the page shows the same colour instead of a band.
    private static let pageColourScript = """
    (function () {
      function send() {
        var c = getComputedStyle(document.documentElement).backgroundColor;
        try { window.webkit.messageHandlers.regiaPageColour.postMessage(c); } catch (e) {}
      }
      send();
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', send);
    })();
    """

    func applyPageColour(_ css: String) {
        let parts = css.components(separatedBy: CharacterSet(charactersIn: "0123456789.").inverted)
            .filter { !$0.isEmpty }.compactMap(Double.init)
        guard parts.count >= 3 else { return }
        let alpha = parts.count >= 4 ? parts[3] : 1
        guard alpha > 0 else { return }
        let colour = UIColor(red: parts[0] / 255, green: parts[1] / 255, blue: parts[2] / 255, alpha: 1)
        underPageBackgroundColor = colour
        backgroundColor = colour
        scrollView.backgroundColor = colour
        superview?.backgroundColor = colour
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    @objc private func pulled(_ sender: UIRefreshControl) {
        reload()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { sender.endRefreshing() }
    }

    // MARK: Navigation

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        if action.shouldPerformDownload { return .download }
        guard let url = action.request.url else { return .allow }

        switch url.scheme?.lowercased() {
        case "http", "https":
            break
        case "about", "blob", "data":
            return .allow
        default:
            // mailto:, tel:, sms: and the like go to their own apps.
            _ = await UIApplication.shared.open(url)
            return .cancel
        }

        if !AppConfig.opensInApp(url) {
            if action.targetFrame?.isMainFrame ?? true {
                _ = await UIApplication.shared.open(url)
                return .cancel
            }
            return .allow
        }

        // Back at the sign-in page: the person signed out, so the tabs go away.
        if action.targetFrame?.isMainFrame == true, url.path == "/logga-in", model?.hasTabs == true {
            // After this decision, not during it: signing out closes this web view.
            DispatchQueue.main.async { [weak model] in model?.signOut() }
        }
        return .allow
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        if let http = response.response as? HTTPURLResponse,
           let disposition = http.value(forHTTPHeaderField: "Content-Disposition"),
           disposition.lowercased().hasPrefix("attachment") {
            return .download
        }
        return response.canShowMIMEType ? .allow : .download
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        onOffline?(false)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let code = (error as NSError).code
        let offlineCodes = [NSURLErrorNotConnectedToInternet, NSURLErrorNetworkConnectionLost, NSURLErrorTimedOut, NSURLErrorCannotFindHost, NSURLErrorCannotConnectToHost]
        if offlineCodes.contains(code) { onOffline?(true) }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        // iOS may stop a page in the background to save memory; load it again.
        reload()
    }

    // MARK: Windows (target="_blank")

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if AppConfig.opensInApp(url) {
                load(action.request)
            } else {
                UIApplication.shared.open(url)
            }
        }
        return nil
    }

    // MARK: Downloads

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appendingPathComponent(suggestedFilename.isEmpty ? "Regia" : suggestedFilename)
        downloadURLs[ObjectIdentifier(download)] = url
        return url
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let url = downloadURLs.removeValue(forKey: ObjectIdentifier(download)) else { return }
        share(url)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        downloadURLs.removeValue(forKey: ObjectIdentifier(download))
    }

    /// The share sheet: save to Filer, AirDrop, mail and so on.
    private func share(_ url: URL) {
        guard let presenter = window?.rootViewController?.topmost else { return }
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = self
        presenter.present(sheet, animated: true)
    }
}

/// Receives the site's messages. A separate object, because the content
/// controller keeps a strong reference to its handlers.
private final class BridgeHandler: NSObject, WKScriptMessageHandler {
    private weak var model: AppModel?

    init(model: AppModel) { self.model = model }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let body = message.body
        MainActor.assumeIsolated {
            model?.receive(body)
        }
    }
}

/// Receives the page's background colour (see RegiaWebView.pageColourScript).
private final class PageColourHandler: NSObject, WKScriptMessageHandler {
    private weak var view: RegiaWebView?

    init(view: RegiaWebView) { self.view = view }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let css = message.body as? String else { return }
        MainActor.assumeIsolated {
            view?.applyPageColour(css)
        }
    }
}

private extension UIViewController {
    var topmost: UIViewController {
        presentedViewController?.topmost ?? self
    }
}
