import XCTest

// REQ-120: puts a brand's widget on the Home and Lock Screen the way a person does, and takes a picture of each step. Started by
// scripts/native-widgets.mjs. From its environment: OUT (folder), APP (the app's name), NAME (the picture's name), WANT (words
// that must be on the screen, with | between them).
@MainActor final class WidgetCheck: XCTestCase {
  private let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private let env = ProcessInfo.processInfo.environment
  private var app: String { env["APP"] ?? "" }
  private var who: String { env["NAME"] ?? "" }  // not "name": XCTestCase has one

  private func shot(_ step: String, tree: Bool = false) {
    let file = "\(env["OUT"] ?? "/tmp")/\(step)"
    try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: file + ".png"))
    if tree { try? home.debugDescription.write(toFile: file + ".txt", atomically: true, encoding: .utf8) }
  }
  private func wait(_ s: Double) { Thread.sleep(forTimeInterval: s) }
  @discardableResult private func tap(_ e: XCUIElement, _ s: Double = 8) -> Bool {
    guard e.waitForExistence(timeout: s) else { return false }
    e.tap(); wait(1.5); return true
  }
  private func at(_ x: Double, _ y: Double) -> XCUICoordinate { home.coordinate(withNormalizedOffset: CGVector(dx: x, dy: y)) }
  private func allow() { for l in ["Allow", "Always Allow"] where home.buttons[l].exists { home.buttons[l].tap(); wait(1) } }
  private func lockButton() { XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton")); wait(2) }
  private func locked() { lockButton(); lockButton(); wait(2); allow(); wait(1) }
  /// the next app would open behind the Lock Screen
  private func unlock() { XCUIDevice.shared.press(.home); wait(1); at(0.5, 0.99).press(forDuration: 0.05, thenDragTo: at(0.5, 0.3)); wait(2); XCUIDevice.shared.press(.home); wait(1) }
  private func check(_ step: String) {
    // one reading of the screen: a running clock changes it between two
    let all = home.debugDescription
    for w in (env["WANT"] ?? "").split(separator: "|") {
      let there = all.localizedCaseInsensitiveContains(String(w))
      print("SEEN \(step): \(w): \(there ? "yes" : "NO")")
      XCTAssertTrue(there, "\(step) does not show \"\(w)\"")
    }
  }

  /// adds one size of the widget from the gallery: 0 small, 1 medium, 2 large. A second try leaves out what the first one added
  private func add(_ size: Int, _ word: String) {
    if FileManager.default.fileExists(atPath: "\(env["OUT"] ?? "/tmp")/home-added-\(word).png") { return }
    XCUIDevice.shared.press(.home); wait(2)
    at(0.5, size == 2 ? 0.72 : 0.9).press(forDuration: 2.5); wait(1)
    if !tap(home.buttons["Edit"], 4) { shot("home-edit-\(word)", tree: true) }
    if !tap(home.buttons["Add Widget"], 4) { shot("home-menu-\(word)", tree: true) }
    let search = home.searchFields.firstMatch
    if tap(search) { search.typeText(app); wait(3) }
    tap(home.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@ AND (elementType == 75 OR elementType == 9)", app)).firstMatch); wait(3)
    if size == 2 { shot("gallery") }
    for _ in 0..<size { home.swipeLeft(); wait(2) }
    tap(home.buttons.matching(NSPredicate(format: "label CONTAINS 'Add Widget'")).firstMatch); wait(4)
    XCUIDevice.shared.press(.home); wait(4)
    shot("home-added-\(word)", tree: true)
  }

  func testHomeAdd() {
    allow(); XCUIDevice.shared.press(.home); wait(3); allow()
    add(2, "large"); add(1, "medium"); add(0, "small")
    check("Home Screen")
  }
  func testHome() {
    XCUIDevice.shared.press(.home); wait(2); XCUIDevice.shared.press(.home); wait(3)
    shot("home-\(who)", tree: true); check("Home Screen, \(who)")
    // the widget added in the middle size moved to the second page when the small one came
    home.swipeLeft(); wait(2.5); shot("home-medium-\(who)", tree: true); check("Home Screen, page 2, \(who)")
    XCUIDevice.shared.press(.home); wait(1)
  }
  func testIsland() {
    XCUIDevice.shared.press(.home); wait(3)
    shot("island-\(who)")
    at(0.5, 0.035).press(forDuration: 1.6); wait(0.8)
    shot("island-open-\(who)", tree: true); check("Dynamic Island, \(who)")
    XCUIDevice.shared.press(.home); wait(1)
  }
  func testLock() {
    locked(); shot("lock-\(who)", tree: true); check("Lock Screen, \(who)")
    unlock()
  }
  func testMenu() {
    XCUIDevice.shared.press(.home); wait(2)
    // the widgets carry the app's name too: the icon is the small one
    let named = home.icons.matching(NSPredicate(format: "label == %@", app))
    func icon() -> XCUIElement? { named.allElementsBoundByIndex.first { $0.isHittable && $0.frame.width < 120 && ($0.value as? String) != "Widget" } }
    var found = icon()
    for _ in 0..<4 where found == nil { home.swipeLeft(); wait(2); found = icon() }
    guard let found else { shot("menu", tree: true); return XCTFail("the app icon is on no page of the Home Screen") }
    found.press(forDuration: 1.6); wait(1.5)
    shot("menu", tree: true); check("Icon menu")
    XCUIDevice.shared.press(.home); wait(1)
  }
  /// the small widgets of the Lock Screen: added in the editor, then read on the Lock Screen itself
  func testLockAdd() {
    locked(); at(0.5, 0.45).press(forDuration: 2.5); wait(2)
    XCTAssertTrue(tap(home.buttons["Customize"], 6), "no Customize button"); wait(5); shot("lock-edit-1", tree: true)
    // the editor and its list can belong to the wallpaper's own process: both are read
    let mine = NSPredicate(format: "label BEGINSWITH %@", app), poster = XCUIApplication(bundleIdentifier: "com.apple.PosterBoard")
    func row() -> XCUIElement? { [home, poster].lazy.flatMap { $0.descendants(matching: .any).matching(mine).allElementsBoundByIndex }.first { $0.isHittable && $0.frame.minY > 300 } }
    let place = home.buttons["grouped-widgets-reticle-view"].firstMatch
    XCTAssertTrue(place.waitForExistence(timeout: 40), "no place for widgets")
    let low = place.frame.minY
    // a tap while the editor still moves is lost. When the list opens, the place for widgets moves up or goes
    for n in 1...4 {
      place.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).press(forDuration: 0.1); wait(4)
      shot("lock-edit-2-\(n)", tree: true)
      if !place.exists || place.frame.minY < low - 20 || row() != nil { break }
    }
    try? poster.debugDescription.write(toFile: "\(env["OUT"] ?? "/tmp")/lock-poster.txt", atomically: true, encoding: .utf8)
    var found = row()
    for _ in 0..<8 where found == nil { at(0.5, 0.88).press(forDuration: 0.05, thenDragTo: at(0.5, 0.55)); wait(1.5); found = row() }
    shot("lock-edit-3", tree: true)
    guard let found else { return XCTFail("\(app) is not in the list of Lock Screen widgets") }
    found.tap(); wait(2.5); shot("lock-widgets-1", tree: true)
    // its sizes stand side by side, each a button that says its own size: a tap adds it
    for (n, size) in ["Rectangular", "Circular"].enumerated() {
      let kind = NSPredicate(format: "label BEGINSWITH %@ AND value CONTAINS %@", app, size)
      guard let b = [home, poster].lazy.map({ $0.buttons.matching(kind).firstMatch }).first(where: { $0.exists }) else { XCTFail("no \(size) Lock Screen widget to add"); continue }
      b.tap(); wait(2); shot("lock-widgets-\(n + 2)", tree: true)
    }
    for l in ["Close", "close", "xmark"] where home.buttons[l].firstMatch.isHittable { home.buttons[l].firstMatch.tap(); wait(1.5); break }
    // the list of apps stays open and hides Done: it is pulled down by its grip, else the edit is never kept
    let done = home.buttons["Done"].firstMatch
    for _ in 0..<4 where !(done.exists && done.isHittable) {
      let grip = home.buttons["Sheet Grabber"].firstMatch
      let from = grip.exists ? grip.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)) : at(0.5, 0.45)
      from.press(forDuration: 0.1, thenDragTo: at(0.5, 0.98)); wait(2)
    }
    XCTAssertTrue(tap(done, 6), "no Done button: the Lock Screen edit is not kept"); wait(2)
    for l in ["Set as Wallpaper Pair", "Set as Wallpaper"] where home.buttons[l].exists { home.buttons[l].tap(); wait(2); break }
    shot("lock-done", tree: true)
    unlock(); locked(); shot("lock-widgets", tree: true); check("Lock Screen widgets")
  }
}
