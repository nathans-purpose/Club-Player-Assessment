/// SF Symbols for the site's menu items (names from lib/navigation/menu.ts).
enum MenuSymbols {
    static func name(for item: String) -> String {
        switch item {
        case "home": "house"
        case "notices": "bell"
        case "messages": "bubble.left.and.bubble.right"
        case "calendar": "calendar"
        case "board": "building.columns"
        case "finance": "chart.bar"
        case "staff": "person.2"
        case "squad": "person.3"
        case "datahub": "chart.xyaxis.line"
        case "tactics": "sportscourt"
        case "scouting": "binoculars"
        case "training": "figure.run"
        case "match": "soccerball"
        case "table": "list.number"
        case "playingIdea": "lightbulb"
        case "season": "flag.checkered"
        case "marketing": "megaphone"
        case "settings": "gearshape"
        case "account": "person.crop.circle"
        default: "circle"
        }
    }
}
