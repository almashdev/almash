import SwiftUI
import WidgetKit
import ActivityKit

// What a card shows when its drawing code is not there (the app was updated and not opened yet, or never opened since it was
// installed): its own words, which come with it, in the brand's colours. Added to expo-widgets by the kit's glance-plugin, so
// the box on the Lock Screen is never empty.
struct GlanceCard {
  let title: String
  let step: String
  let until: Date?
  let url: URL?
  let tint: Color
  let back: Color

  init(props: String?) {
    let p = props.flatMap { $0.data(using: .utf8) }.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? [:]
    func word(_ key: String, _ other: String = "") -> String {
      guard let s = p[key] as? String, !s.isEmpty else { return other }
      return s
    }
    title = word("title", "__NAME__")
    step = word("step", word("short", "Open the app to see more"))
    url = URL(string: word("url"))
    tint = GlanceCard.colour(word("brand", "__BRAND__"))
    back = GlanceCard.colour(word("bg", "__BACK__"))
    let f = ISO8601DateFormatter()
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    let u = word("endsAt")
    let d = f.date(from: u) ?? ISO8601DateFormatter().date(from: u)
    until = d.flatMap { $0 > Date() ? $0 : nil }
  }

  private static func colour(_ hex: String) -> Color {
    let n = UInt32(hex.dropFirst(), radix: 16) ?? 0x101010
    return Color(red: Double((n >> 16) & 255) / 255, green: Double((n >> 8) & 255) / 255, blue: Double(n & 255) / 255)
  }
}

struct GlanceFallback: View {
  private let card: GlanceCard

  init(props: String?) { card = GlanceCard(props: props) }

  var body: some View {
    HStack(spacing: 12) {
      Image(systemName: "__SYMBOL__").foregroundStyle(card.tint)
      VStack(alignment: .leading, spacing: 2) {
        Text(card.title).font(.system(size: 17, weight: .bold)).foregroundStyle(.white).lineLimit(1)
        Text(card.step).font(.system(size: 13)).foregroundStyle(.white.opacity(0.7)).lineLimit(1)
      }
      Spacer(minLength: 4)
      if let until = card.until {
        Text(timerInterval: Date()...until).font(.system(size: 22, weight: .bold)).monospacedDigit().foregroundStyle(.white)
          .multilineTextAlignment(.trailing).frame(width: 104, alignment: .trailing)
      }
    }
    .padding(16)
    .activityBackgroundTint(card.back)
    .widgetURL(card.url)
  }
}

struct GlanceSectionFallback: View {
  let sectionName: String
  let props: String?

  var body: some View {
    switch sectionName {
    case "compactLeading", "minimal": Image(systemName: "__SYMBOL__").foregroundStyle(GlanceCard(props: props).tint)
    case "expandedBottom": GlanceFallback(props: props)
    default: EmptyView()
    }
  }
}
