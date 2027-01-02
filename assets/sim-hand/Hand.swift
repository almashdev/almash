import XCTest

// A finger on the app that the caller has already opened on the right page (REQ-120, REQ-135; sim-hand.mjs starts it). STEPS is a JSON list of steps, each a list of words:
//   shot NAME                    a picture, and what the page says beside it (.txt)
//   wait SECONDS
//   see WORDS                    waits until the page says these words (a part of them is enough)
//   tap LABEL, press LABEL       a button, a row, a tab or a switch that stands still, or one further down the page
//   tap LABEL WORDS, press LABEL WORDS   the same, and the page says WORDS after it. A busy Mac can lose a touch: then once more, three times at most
//   type FIELD WORDS NAME        words in a field: a picture with the keyboard up and one with the words; the keyboard must not cover it
//   enter                        the return key
//   stroke NAME X Y X2 Y2        a line in the signature box, in parts of the box; the page must stand still
//   photo NAME                   the first photo in the phone's own picker
@MainActor final class Hand: XCTestCase {
  private let env = ProcessInfo.processInfo.environment
  private lazy var app = XCUIApplication(bundleIdentifier: env["BUNDLE"] ?? "")

  override func setUp() { continueAfterFailure = false; app.activate() }
  private func wait(_ s: Double) { Thread.sleep(forTimeInterval: s) }
  private func shot(_ name: String) {
    let file = "\(env["OUT"] ?? "/tmp")/\(name)"
    // an iPhone Duo has two screens, and the closed one is black: open, the large one is the right one
    let screen = env["OPENED"] == nil ? XCUIScreen.main : XCUIScreen.screens.max { $0.screenshot().image.size.width < $1.screenshot().image.size.width } ?? XCUIScreen.main
    try? screen.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: file + ".png"))
    try? app.debugDescription.write(toFile: file + ".txt", atomically: true, encoding: .utf8)
  }
  private func at(_ x: CGFloat, _ y: CGFloat) -> XCUICoordinate { app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: x, dy: y)) }

  private var page: XCUIElement? { app.scrollViews.allElementsBoundByIndex.max { $0.frame.width * $0.frame.height < $1.frame.width * $1.frame.height } }
  /// One stroke of the finger that moves the page. It goes along the very side of the page: in the middle it could draw in the signature box.
  /// On an OPENED Duo a finger at a place on the screen moves nothing (Ajar, Jan 1: 60 strokes, the page stood still), and one on the page itself does: then that one.
  private var sideWorks = true
  private func move(down: Bool) {
    guard let page else { return }
    let h = app.frame.height, x = max(app.frame.width * 0.03, page.frame.minX + 8), mark = page.staticTexts.firstMatch, was = mark.exists ? mark.frame.minY : 0
    if sideWorks { at(x, h * (down ? 0.7 : 0.35)).press(forDuration: 0.05, thenDragTo: at(x, h * (down ? 0.35 : 0.7))); wait(0.8); if mark.exists && abs(mark.frame.minY - was) >= 1 { return }; sideWorks = false }
    down ? page.swipeUp() : page.swipeDown(); wait(0.8)
  }

  /// Whatever a person presses: a row that opens a page is a link to the phone, a chip or a tab another kind, a switch its own.
  private lazy var pressed: XCUIElementQuery = {
    let kinds: [XCUIElement.ElementType] = [.button, .link, .switch, .toggle, .tab, .radioButton, .checkBox, .menuItem, .other]
    return app.descendants(matching: .any).matching(NSPredicate(format: "elementType IN %@", kinds.map { NSNumber(value: $0.rawValue) }))
  }()
  private func button(_ label: String) -> XCUIElement {
    for _ in 0..<30 {
      for how in ["label == %@", "label BEGINSWITH %@"] {
        for kind in [app.buttons, pressed] {
          let all = kind.matching(NSPredicate(format: how, label)); if let e = all.allElementsBoundByIndex.first(where: { $0.isHittable }) ?? (all.count > 0 ? all.firstMatch : nil) { return e }
        }
      }
      wait(1)
    }
    shot("missing"); XCTFail("\"\(label)\" is not on the page"); return app.buttons.firstMatch
  }
  /// an empty long box is named by its label and its hint together
  private func field(_ label: String) -> XCUIElement {
    let e = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@ AND (elementType == %d OR elementType == %d)", label, XCUIElement.ElementType.textView.rawValue, XCUIElement.ElementType.textField.rawValue)).firstMatch
    // a long page draws its lower part only when a finger comes near it
    if !e.waitForExistence(timeout: 10) { for _ in 0..<60 where !e.exists { move(down: true) } }
    if !e.exists { shot("missing"); XCTFail("the field \"\(label)\" is not on the page") }
    return e
  }
  private func says(_ words: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", words)).firstMatch }
  /// Apple's tool calls a layer of a photo, or a button of a busy app, "not hittable" with nothing over it: then its middle is touched, when that is on the screen.
  /// Under the keyboard it would be a letter that is touched: there the tool moves the page itself
  private func touch(_ e: XCUIElement) {
    let keys = app.keyboards.firstMatch, free = keys.exists ? keys.frame.minY - 50 : app.frame.maxY
    if !e.isHittable && e.frame.midY < free && app.frame.contains(CGPoint(x: e.frame.midX, y: e.frame.midY)) { e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() } else { e.tap() }
  }
  /// Down the page until a finger can reach it.
  private func reach(_ e: XCUIElement) {
    let h = app.frame.height
    for _ in 0..<60 where !(e.isHittable && e.frame.midY < h * 0.85) {
      let was = e.frame.minY; move(down: e.frame.midY > h * 0.5)
      if abs(e.frame.minY - was) < 1 { break }
    }
  }
  private func write(_ label: String, _ words: String, _ name: String) {
    let box = field(label); reach(box); box.tap(); wait(2)
    let keys = app.keyboards.firstMatch; let up = keys.waitForExistence(timeout: 10); shot("\(name)-keyboard")
    XCTAssertTrue(up, "\(name): no keyboard came up")
    for letter in words { app.typeText(String(letter)) }; wait(1.5); shot("\(name)-typed")
    let now = field(label), said = now.value as? String ?? ""
    print("SEEN \(name): field \(now.frame), keyboard \(keys.frame), words \(said)")
    XCTAssertTrue(said.contains(words), "\(name): the words are not in the field")
    XCTAssertLessThanOrEqual(now.frame.maxY, keys.frame.minY + 1, "\(name): the keyboard covers the field")
  }
  private func stroke(_ name: String, _ p: [CGFloat]) {
    let under = button("Clear the signature"); reach(under); let f = under.frame, h: CGFloat = 160, y = f.minY - 8 - h // the box stands over its button
    at(f.minX + f.width * p[0], y + h * p[1]).press(forDuration: 0.05, thenDragTo: at(f.minX + f.width * p[2], y + h * p[3])); wait(1.5); shot(name)
    XCTAssertTrue(under.exists, "\(name): the page went away under the stroke")
    XCTAssertEqual(under.frame.minY, f.minY, accuracy: 3, "\(name): the page moved under the stroke")
  }
  private func photo(_ name: String) {
    // the phone's own picker is another program: its photos show as images named by their date ("Photo, March 30, 2018"). The app behind it
    // can have pictures of its own called "Photo 1": those are not it
    let all = app.images.matching(NSPredicate(format: "label BEGINSWITH[c] 'Photo, ' OR label BEGINSWITH[c] 'Screenshot, ' OR identifier CONTAINS 'PXGGridLayout'"))
    let there = all.firstMatch.waitForExistence(timeout: 60)
    // the photos come one after the other: wait until their number stands still, or one is asked for that is already drawn anew
    var was = -1; for _ in 0..<15 { wait(2); let n = all.count; if n > 0 && n == was { break }; was = n }
    shot("\(name)-picker"); XCTAssertTrue(there, "the photo library shows no photo")
    let h = app.frame.height; let it = (0..<min(all.count, 30)).map { all.element(boundBy: $0) }.first { $0.exists && $0.frame.minY > h * 0.2 && $0.frame.maxY < h * 0.9 } ?? all.firstMatch, one = it.frame
    touch(it)
    wait(2); shot("\(name)-chosen") // the photo itself, not its place on the screen: on an opened Duo that place is another one
    let add = app.buttons.matching(NSPredicate(format: "label == 'Add' OR label == 'Done' OR label BEGINSWITH 'Add ('"))
    _ = add.firstMatch.waitForExistence(timeout: 5)
    if let b = add.allElementsBoundByIndex.last(where: { $0.isEnabled && $0.isHittable }) { b.tap() } else if all.firstMatch.exists {
      // the picker's button can be a tick with no word: the last button above the photos
      app.buttons.allElementsBoundByIndex.filter { $0.isHittable && $0.isEnabled && $0.frame.maxY < one.minY && !["Photos", "Collections", "Cancel"].contains($0.label) }.max { $0.frame.maxX < $1.frame.maxX }?.tap()
    }
    wait(2.5); shot("\(name)-sending")
  }

  func testSteps() throws {
    let steps = try XCTUnwrap(JSONSerialization.jsonObject(with: Data((env["STEPS"] ?? "[]").utf8)) as? [[String]])
    for s in steps {
      switch s[0] {
      case "shot": shot(s[1])
      case "wait": wait(Double(s[1]) ?? 1)
      case "see":
        if !says(s[1]).waitForExistence(timeout: 60) { shot("missing"); XCTFail("the page does not say \"\(s[1])\"") }
      case "tap", "press":
        for turn in 1...3 {
          let b = button(s[1]); if s[0] == "press" { reach(b) }
          touch(b); wait(1.5)
          if s.count < 3 || says(s[2]).waitForExistence(timeout: 15) { break }
          if turn == 3 { shot("missing"); XCTFail("after \"\(s[1])\" the page does not say \"\(s[2])\"") }
        }
      case "type": write(s[1], s[2], s[3])
      case "enter": app.typeText("\n"); wait(1.5)
      case "stroke": stroke(s[1], s[2...].map { CGFloat(Double($0) ?? 0) })
      case "photo": photo(s[1])
      default: XCTFail("no such step: \(s[0])")
      }
    }
  }
}
