import XCTest

/// Дрожание поля поиска в шапке при медленном жесте — числами датчика приложения
/// (`SearchJitterProbe`, `SH_SEARCH_PROBE=1`), а не на глаз.
///
/// Длинный список чатов (`SH_UITEST_LARGE`), поле поиска спрятано прокруткой. Палец медленно
/// тянет список вниз (поле выезжает) и потом вверх (поле уходит). Датчик считает, сколько
/// раз поле поиска и список меняли направление, пока палец шёл в одну сторону, и самые
/// большие скачки за один сдвиг. Варианты — чтобы найти виновника: как в сборке, без
/// доводки поля после отпускания (`SH_PULL_NO_SEARCH_GUARD`), без панели папок под поиском
/// (`SH_CHATS_NO_FOLDER_BAR`).
///
/// Тест ничего не утверждает — это замер: строки `SEARCH_PROBE` в логе и вложения.
/// Только `scripts/test.sh search`.
final class SearchJitterUITests: MockUITestCase {
    private static let variants: [(name: String, environment: [String: String])] = [
        ("build", [:]),
        ("noGuard", ["SH_PULL_NO_SEARCH_GUARD": "1"]),
        ("noFolders", ["SH_CHATS_NO_FOLDER_BAR": "1"]),
    ]

    override func setUpWithError() throws {
        guard ProcessInfo.processInfo.environment["SH_SEARCH_JITTER"] == "1" else {
            throw XCTSkip("Замер — только в scripts/test.sh search (SH_SEARCH_JITTER=1)")
        }
        try super.setUpWithError()
    }

    func testSlowDragAroundSearch() {
        for variant in Self.variants {
            var environment = variant.environment
            environment["SH_UITEST_LARGE"] = "1"
            environment["SH_SEARCH_PROBE"] = "1"
            relaunch(environment: environment)
            openTab("Чаты")
            let list = app.collectionViews.firstMatch
            XCTAssertTrue(list.waitForExistence(timeout: timeout))
            settle(1.0)

            // Прокрутить вниз — поле поиска уходит под шапку.
            list.swipeUp(velocity: .slow)
            settle(1.0)
            measure(variant.name, "reveal", list: list, from: 0.35, to: 0.60)
            measure(variant.name, "hide", list: list, from: 0.60, to: 0.40)
            // Короткий медленный жест у самого верха — поле на полпути.
            measure(variant.name, "half", list: list, from: 0.40, to: 0.46)

            for key in variant.environment.keys { app.launchEnvironment.removeValue(forKey: key) }
        }
    }

    /// Медленный жест пальцем от `from` до `to` (доли высоты списка) и отчёт датчика.
    private func measure(_ variant: String, _ step: String, list: XCUIElement, from: CGFloat, to: CGFloat) {
        let probe = app.descendants(matching: .any)["debug.searchProbe"].firstMatch
        let before = probe.exists ? probe.label : ""
        let start = list.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: from))
        let end = list.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: to))
        start.press(forDuration: 0.05, thenDragTo: end, withVelocity: XCUIGestureVelocity(120), thenHoldForDuration: 0.05)
        var report = "нет отчёта"
        let deadline = Date().addingTimeInterval(5)
        while Date() < deadline {
            if probe.exists, probe.label != before {
                report = String(probe.label.split(separator: " ", maxSplits: 1).last ?? "")
                break
            }
            Thread.sleep(forTimeInterval: 0.2)
        }
        let line = "SEARCH_PROBE variant=\(variant) step=\(step) \(report)"
        print(line)
        let attachment = XCTAttachment(string: line)
        attachment.name = line
        attachment.lifetime = .keepAlways
        add(attachment)
        attachScreenshot("\(variant) \(step)")
    }
}
