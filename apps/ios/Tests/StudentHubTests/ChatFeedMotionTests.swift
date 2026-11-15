import SwiftUI
import XCTest

@testable import StudentHub

/// Перевёрнутая лента и движение по числам Telegram (`ChatFeedMotion.swift`): кривые,
/// свайп «ответить», вдавливание, геометрия смещений и разбор среза — без экрана.
final class ChatFeedMotionTests: XCTestCase {
    // MARK: - Кривые

    func testCurvesStartAndEndAtTheEnds() {
        for curve in [MotionCurve.telegram, .sendVertical, .sendHorizontal] {
            XCTAssertEqual(curve.value(at: 0), 0, accuracy: 1e-9)
            XCTAssertEqual(curve.value(at: 1), 1, accuracy: 1e-9)
            XCTAssertEqual(curve.value(at: -0.5), 0, accuracy: 1e-9, "до начала — начало")
            XCTAssertEqual(curve.value(at: 1.5), 1, accuracy: 1e-9, "после конца — конец")
        }
    }

    /// Кривые без перелёта: значение не убывает и не выходит за 1 — лента не проскакивает
    /// цель и не возвращается.
    func testCurvesAreMonotonicWithoutOvershoot() {
        for curve in [MotionCurve.telegram, .sendVertical, .sendHorizontal] {
            var previous = 0.0
            for step in 1...240 {
                let value = curve.value(at: Double(step) / 240)
                XCTAssertGreaterThanOrEqual(value, previous - 1e-9, "\(curve): назад на шаге \(step)")
                XCTAssertLessThanOrEqual(value, 1 + 1e-9, "\(curve): перелёт на шаге \(step)")
                previous = value
            }
        }
    }

    /// Характер кривых: `.spring` Telegram быстро набирает ход, вертикаль полёта отправки
    /// сначала медлит, горизонталь — уходит почти сразу.
    func testCurveShapes() {
        XCTAssertGreaterThan(MotionCurve.telegram.value(at: 0.25), 0.55)
        XCTAssertGreaterThan(MotionCurve.sendHorizontal.value(at: 0.2), 0.6)
        XCTAssertLessThan(MotionCurve.sendVertical.value(at: 0.2), MotionCurve.sendHorizontal.value(at: 0.2) - 0.3)
        // Совпадает с решением по параметру: точка кривой (x(s), y(s)) при s = 0,5.
        let s = 0.5
        let curve = MotionCurve.telegram
        let x = 3 * (1 - s) * (1 - s) * s * curve.x1 + 3 * (1 - s) * s * s * curve.x2 + s * s * s
        let y = 3 * (1 - s) * (1 - s) * s * curve.y1 + 3 * (1 - s) * s * s * curve.y2 + s * s * s
        XCTAssertEqual(curve.value(at: x), y, accuracy: 1e-5)
    }

    // MARK: - Свайп «ответить»

    func testSwipeThresholdsByAuthor() {
        XCTAssertEqual(SwipeReplyMetrics.threshold(isOwn: true), 60)
        XCTAssertEqual(SwipeReplyMetrics.threshold(isOwn: false), 45)
    }

    /// До порога — один к одному, после — резина Telegram, не дальше 180 pt.
    func testSwipeOffsetFollowsTelegramFormula() {
        let s: CGFloat = 60
        XCTAssertEqual(SwipeReplyMetrics.offset(pulled: 0, threshold: s), 0)
        XCTAssertEqual(SwipeReplyMetrics.offset(pulled: 30, threshold: s), 30)
        XCTAssertEqual(SwipeReplyMetrics.offset(pulled: 60, threshold: s), 60)
        XCTAssertEqual(SwipeReplyMetrics.offset(pulled: -10, threshold: s), 0, "вправо — нет сдвига")
        let x: CGFloat = 160
        let expected = s + (1 - 1 / ((x - s) * 0.4 / 100 + 1)) * 100
        XCTAssertEqual(SwipeReplyMetrics.offset(pulled: x, threshold: s), expected, accuracy: 1e-6)
        XCTAssertLessThan(SwipeReplyMetrics.offset(pulled: x, threshold: s), x, "за порогом пузырь отстаёт от пальца")
        XCTAssertLessThanOrEqual(SwipeReplyMetrics.offset(pulled: 100_000, threshold: s), SwipeReplyMetrics.maxOffset)
        // Без разрыва на пороге.
        XCTAssertEqual(SwipeReplyMetrics.offset(pulled: s + 0.001, threshold: s), s, accuracy: 0.01)
    }

    func testSwipeIconScale() {
        XCTAssertEqual(SwipeReplyMetrics.iconScale(progress: 0), 0.65, accuracy: 1e-9)
        XCTAssertEqual(SwipeReplyMetrics.iconScale(progress: 0.5), 0.65 + 0.35 * 0.6, accuracy: 1e-9)
        XCTAssertEqual(SwipeReplyMetrics.iconScale(progress: 1 / 1.2), 1, accuracy: 1e-6)
        XCTAssertEqual(SwipeReplyMetrics.iconScale(progress: 3), 1, accuracy: 1e-9)
    }

    // MARK: - Вдавливание

    func testPressScale() {
        XCTAssertEqual(ChatFeedMetrics.pressScale(bubbleWidth: 300), 285.0 / 300, accuracy: 1e-9)
        XCTAssertEqual(ChatFeedMetrics.pressScale(bubbleWidth: 40), 0.7, accuracy: 1e-9, "узкий пузырь — не меньше 0,7")
        XCTAssertEqual(ChatFeedMetrics.pressScale(bubbleWidth: 0), 1)
    }

    // MARK: - Геометрия перевёрнутой ленты

    func testInvertedBottomAndTopOffsets() {
        XCTAssertEqual(InvertedFeedGeometry.bottomOffset(insetTop: 56), -56)
        XCTAssertEqual(InvertedFeedGeometry.distanceFromBottom(offset: -56, insetTop: 56), 0)
        XCTAssertEqual(InvertedFeedGeometry.distanceFromBottom(offset: 44, insetTop: 56), 100)
        // Длинная переписка: верх — конец содержимого с запасом под панелями.
        XCTAssertEqual(
            InvertedFeedGeometry.topOffset(contentHeight: 3000, boundsHeight: 800, insetTop: 0, insetBottom: 100), 2300)
        // Короткая — прокрутки нет, верх совпадает с низом.
        XCTAssertEqual(
            InvertedFeedGeometry.topOffset(contentHeight: 300, boundsHeight: 800, insetTop: 20, insetBottom: 100), -20)
    }

    /// Начало содержимого (строка 0, самое новое) — у нижнего края экрана.
    func testVisualYPutsContentStartAtTheBottom() {
        XCTAssertEqual(InvertedFeedGeometry.visualY(contentY: 0, offset: 0, boundsHeight: 800), 800)
        XCTAssertEqual(InvertedFeedGeometry.visualY(contentY: 800, offset: 0, boundsHeight: 800), 0)
        XCTAssertEqual(InvertedFeedGeometry.visualY(contentY: 300, offset: 100, boundsHeight: 800), 600)
    }

    /// Далёкая цель — встать в одном экране от неё (с нужной стороны), близкая — ехать.
    func testApproachStartJumpsToOneScreenAway() {
        XCTAssertNil(InvertedFeedGeometry.approachStart(current: 0, target: 1000, screen: 800, nearScreens: 1.5))
        XCTAssertEqual(InvertedFeedGeometry.approachStart(current: 0, target: 5000, screen: 800, nearScreens: 1.5), 4200)
        XCTAssertEqual(InvertedFeedGeometry.approachStart(current: 5000, target: 0, screen: 800, nearScreens: 1.5), 800)
    }

    /// Строка по центру — одна формула в обоих направлениях; «у верха» в перевёрнутой
    /// ленте — по её `maxY` (верх строки на экране), в прежней — по `minY`.
    func testFocusOffset() {
        func focus(atTop: Bool, inverted: Bool) -> CGFloat {
            InvertedFeedGeometry.focusOffset(
                minY: 1000, maxY: 1100, atTop: atTop, inverted: inverted,
                boundsHeight: 800, contentHeight: 5000, insetTop: 50, insetBottom: 150)
        }
        // Видимое — 600 pt между отступами; середина строки (1050) — в его середине.
        XCTAssertEqual(focus(atTop: false, inverted: true), 1050 - 50 - 300)
        XCTAssertEqual(focus(atTop: false, inverted: false), 1050 - 50 - 300)
        XCTAssertEqual(focus(atTop: true, inverted: false), 1000 - 50)
        // Верх экрана перевёрнутой ленты: offset + bounds − insetBottom = maxY.
        XCTAssertEqual(focus(atTop: true, inverted: true), 1100 - 800 + 150)
        // Зажата в пределы прокрутки.
        let nearStart = InvertedFeedGeometry.focusOffset(
            minY: 0, maxY: 40, atTop: false, inverted: true,
            boundsHeight: 800, contentHeight: 5000, insetTop: 50, insetBottom: 150)
        XCTAssertEqual(nearStart, -50)
    }

    func testOrderReversesDaysAndMessages() {
        let days = [("пн", ["a", "b"]), ("вт", ["c", "d", "e"])]
        let inverted = InvertedFeedGeometry.order(days, inverted: true)
        XCTAssertEqual(inverted.map(\.0), ["вт", "пн"])
        XCTAssertEqual(inverted.map(\.1), [["e", "d", "c"], ["b", "a"]])
        let plain = InvertedFeedGeometry.order(days, inverted: false)
        XCTAssertEqual(plain.map(\.1), [["a", "b"], ["c", "d", "e"]])
    }

    // MARK: - Разбор среза

    func testFeedChangeClassification() {
        let before = ["m5", "m4", "m3", "m2", "m1"]
        XCTAssertEqual(FeedChange.classify(previous: before, current: before), .none)
        XCTAssertEqual(FeedChange.classify(previous: before, current: ["m6"] + before), .liveInsert(["m6"]))
        XCTAssertEqual(FeedChange.classify(previous: before, current: ["m7", "m6"] + before), .liveInsert(["m7", "m6"]))
        // Страница свежего (больше трёх) — не «живое».
        XCTAssertEqual(FeedChange.classify(previous: before, current: ["a", "b", "c", "d"] + before), .other)
        // Страница истории в конце — тоже.
        XCTAssertEqual(FeedChange.classify(previous: before, current: before + ["m0"]), .other)
        XCTAssertEqual(FeedChange.classify(previous: before, current: ["m5", "m3", "m2", "m1"]), .liveDelete(count: 1))
        // Удаление вместе с новым — не одно и не другое.
        XCTAssertEqual(FeedChange.classify(previous: before, current: ["m6", "m5", "m3", "m2", "m1"]), .other)
        XCTAssertEqual(FeedChange.classify(previous: [], current: before), .other)
        // Окно сменилось целиком.
        XCTAssertEqual(FeedChange.classify(previous: before, current: ["x", "y"]), .other)
    }

    // MARK: - Прочтение в перевёрнутой ленте

    /// Нижняя на экране строка перевёрнутой ленты — с наименьшим `minY`; краешек не в счёт.
    func testLowestVisibleInInvertedFeed() {
        let frames = [
            ReadVisibility.Frame(id: "newest", minY: 0, maxY: 100),
            ReadVisibility.Frame(id: "b", minY: 100, maxY: 300),
            ReadVisibility.Frame(id: "oldest", minY: 300, maxY: 400),
        ]
        // Полоса 90…400: «newest» торчит на 10 pt под полем ввода — не в счёт.
        XCTAssertEqual(ReadVisibility.lowestVisible(frames, band: 90...400, inverted: true), "b")
        XCTAssertEqual(ReadVisibility.lowestVisible(frames, band: 0...400, inverted: true), "newest")
        XCTAssertEqual(ReadVisibility.lowestVisible(frames, band: 0...400), "oldest", "прежняя лента — как была")
    }

    // MARK: - Пружина меню

    /// Подъём пузыря в меню: лёгкий перелёт (ζ ≈ 0,78) и успокоение около 0,42 с, как у
    /// сжатой по времени пружины Telegram.
    func testMenuLiftSettlesLikeTelegram() {
        let spring = Motion.Springs.menuLift
        var overshoot = 0.0
        var settled = 0.0
        for step in 0...720 {
            let time = Double(step) / 240
            let value = spring.value(target: 1.0, time: time)
            overshoot = max(overshoot, value - 1)
            if abs(1 - value) > 0.01 { settled = time }
        }
        XCTAssertGreaterThan(overshoot, 0.005, "без перелёта — это не пружина Telegram")
        XCTAssertLessThan(overshoot, 0.05)
        XCTAssertLessThan(settled, 0.45)
        XCTAssertGreaterThan(settled, 0.25)
    }

    // MARK: - Флаг

    func testInvertedFeedIsOnByDefaultAndParses() {
        XCTAssertTrue(PerformanceFlags.Switch.chatInvertedFeed.defaultValue, "решение владельца — включено")
        XCTAssertEqual(PerformanceFlags.parse("chatInvertedFeed=0"), [.chatInvertedFeed: false])
    }
}
