import SwiftUI

/// Shown over a page that could not load because there is no connection.
struct OfflineView: View {
    let retry: () -> Void

    var body: some View {
        ContentUnavailableView {
            Label("Ingen anslutning", systemImage: "wifi.slash")
        } description: {
            Text("Regia behöver internet. Kontrollera anslutningen och försök igen.")
        } actions: {
            Button("Försök igen", action: retry)
                .buttonStyle(.borderedProminent)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(uiColor: .systemBackground))
    }
}
