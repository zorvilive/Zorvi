import XCTest
final class TVRemoteTests: XCTestCase {
    private let remote = XCUIRemote.shared
    override func setUp() { continueAfterFailure = false }
    private func focus(_ element: XCUIElement, direction: XCUIRemote.Button, attempts: Int = 8) {
        for _ in 0..<attempts {
            if element.hasFocus { return }
            remote.press(direction)
        }
        XCTAssertTrue(element.hasFocus, "Remote could not reach target")
    }
    func testFirstLaunchGuestAndThreeLooks() {
        let app=XCUIApplication()
        app.launchArguments=["-zorvi.tv.guest","NO","-zorvi.tv.appearance","zorvi"]
        app.launch()
        let signIn=app.buttons["Sign in / create account"]
        XCTAssertTrue(signIn.waitForExistence(timeout:25))
        let guest=app.buttons["Continue as guest"]
        focus(guest,direction:.down)
        remote.press(.select)
        let appearance=app.buttons["Appearance"]
        XCTAssertTrue(appearance.waitForExistence(timeout:10))
        // The account action is the next header button; move back left.
        focus(appearance,direction:.left)
        remote.press(.select)
        let netflix=app.buttons.containing(NSPredicate(format:"label CONTAINS %@","Netflix style")).firstMatch
        XCTAssertTrue(netflix.waitForExistence(timeout:8))
        focus(netflix,direction:.down)
        remote.press(.select)
        XCTAssertTrue(appearance.waitForExistence(timeout:8))
        focus(appearance,direction:.left)
        remote.press(.select)
        let prime=app.buttons.containing(NSPredicate(format:"label CONTAINS %@","Prime style")).firstMatch
        XCTAssertTrue(prime.waitForExistence(timeout:8))
        focus(prime,direction:.down)
        remote.press(.select)
        XCTAssertTrue(appearance.waitForExistence(timeout:8))
        focus(appearance,direction:.left)
        remote.press(.select)
        let original=app.buttons.containing(NSPredicate(format:"label CONTAINS %@","Original Zorvi")).firstMatch
        XCTAssertTrue(original.waitForExistence(timeout:8))
        focus(original,direction:.up)
        remote.press(.select)
        XCTAssertTrue(appearance.waitForExistence(timeout:8))
    }
}
