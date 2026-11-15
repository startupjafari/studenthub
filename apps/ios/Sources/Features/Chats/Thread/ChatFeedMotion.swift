import QuartzCore
import UIKit

// Движение и геометрия ленты переписки по образцу Telegram-iOS и `apps/ios-chat-lab`
// (числа — `apps/ios-chat-lab/TELEGRAM_CHAT_ANALYSIS.md`, разделы 3, 4, 6, 8, 10). Чистые
// части — без UIKit-состояния, их проверяет `ChatFeedMotionTests`.

/// Кубическая кривая Безье с концами (0, 0) и (1, 1), как `CAMediaTimingFunction`, но
/// вычисляемая покадрово: прокрутку к сообщению ведёт display link, ячейки должны
/// подгружаться на каждом кадре, а анимация `contentOffset` через UIView этого не делает.
struct MotionCurve: Equatable {
    let x1: Double
    let y1: Double
    let x2: Double
    let y2: Double

    /// Кривая `.spring` Telegram для любой длительности, кроме 0,5 с (раздел 3 разбора):
    /// прокрутка к сообщению, кнопка «вниз», возврат пузыря после свайпа.
    static let telegram = MotionCurve(x1: 0.38, y1: 0.70, x2: 0.125, y2: 1.0)
    /// Вертикаль полёта своего сообщения из поля ввода (раздел 8).
    static let sendVertical = MotionCurve(x1: 0.199, y1: 0.011, x2: 0.279, y2: 0.910)
    /// Горизонталь того же полёта: быстрее уходит в сторону, чем поднимается.
    static let sendHorizontal = MotionCurve(x1: 0.23, y1: 1.0, x2: 0.32, y2: 1.0)

    var timingFunction: CAMediaTimingFunction {
        CAMediaTimingFunction(controlPoints: Float(x1), Float(y1), Float(x2), Float(y2))
    }

    /// Значение кривой в момент `t` (доля времени 0…1). Сначала ищется параметр `s`, при
    /// котором x(s) = t (Ньютон, при неудаче — деление пополам), затем берётся y(s).
    func value(at t: Double) -> Double {
        guard t > 0 else { return 0 }
        guard t < 1 else { return 1 }
        var s = t
        for _ in 0..<8 {
            let error = Self.coordinate(s, x1, x2) - t
            if abs(error) < 1e-7 { return Self.coordinate(s, y1, y2) }
            let slope = Self.slope(s, x1, x2)
            if abs(slope) < 1e-6 { break }
            s -= error / slope
        }
        if !(0...1).contains(s) || abs(Self.coordinate(s, x1, x2) - t) > 1e-5 {
            var low = 0.0
            var high = 1.0
            s = t
            for _ in 0..<40 {
                let x = Self.coordinate(s, x1, x2)
                if abs(x - t) < 1e-7 { break }
                if x < t { low = s } else { high = s }
                s = (low + high) / 2
            }
        }
        return Self.coordinate(s, y1, y2)
    }

    private static func coordinate(_ s: Double, _ a: Double, _ b: Double) -> Double {
        let inverse = 1 - s
        return 3 * inverse * inverse * s * a + 3 * inverse * s * s * b + s * s * s
    }

    private static func slope(_ s: Double, _ a: Double, _ b: Double) -> Double {
        let inverse = 1 - s
        return 3 * inverse * inverse * a + 6 * inverse * s * (b - a) + 3 * s * s * (1 - b)
    }
}

/// Числа ленты Telegram в одном месте.
enum ChatFeedMetrics {
    /// Вставка и удаление строк, перемер пузыря на месте (`insertionAnimationDuration`).
    static let batchDuration: TimeInterval = 0.4
    /// Новая строка въезжает снизу с −1,6 своей высоты.
    static let insertionOffset: CGFloat = 1.6
    /// Сколько новых строк у низа въезжает; больше — это уже догрузка, она встаёт молча.
    static let liveInsertionLimit = 3
    /// Сколько удалённых строк гаснет анимацией; больше — пачка (очистка, смена окна).
    static let liveDeletionLimit = 10
    /// До какого масштаба сжимается удаляемая строка.
    static let deletionScale: CGFloat = 0.1
    /// Полёт своего сообщения из поля ввода.
    static let sendDuration: TimeInterval = 0.3
    /// Прокрутка к сообщению и к низу.
    static let scrollDuration: TimeInterval = 0.4
    /// С какого расстояния от низа появляется кнопка «вниз».
    static let downButtonDistance: CGFloat = 40
    /// Подсветка цели перехода: держится, потом гаснет.
    static let highlightHold: TimeInterval = 0.7
    static let highlightFade: TimeInterval = 0.3
    /// Долгое нажатие: пауза до «вдавливания» и само вдавливание (линейно).
    static let pressDelay: TimeInterval = 0.12
    static let pressDuration: TimeInterval = 0.2
    /// Сдвиг пальца, после которого ожидающее меню отменяется (как `allowableMovement`).
    static let pressSlop: CGFloat = 10

    /// Масштаб вдавленного пузыря шириной `width`: на 15 pt уже, но не меньше 0,7.
    static func pressScale(bubbleWidth width: CGFloat) -> CGFloat {
        guard width > 0 else { return 1 }
        return max(0.7, (width - 15) / width)
    }
}

/// Свайп «ответить» (раздел 6 разбора).
enum SwipeReplyMetrics {
    /// Ширина кружка со стрелкой.
    static let iconSide: CGFloat = 33
    /// Дальше этого пузырь не уезжает.
    static let maxOffset: CGFloat = 180

    /// Порог срабатывания: у своих сообщений длиннее — они у правого края.
    static func threshold(isOwn: Bool) -> CGFloat { isOwn ? 60 : 45 }

    /// Сдвиг пузыря при оттяжке пальцем на `pulled` (pt, ≥ 0): до порога — один к
    /// одному, после — резина `s + (1 − 1/((x − s)·0,4/100 + 1))·100`, не дальше 180 pt.
    static func offset(pulled: CGFloat, threshold: CGFloat) -> CGFloat {
        let x = max(0, pulled)
        guard x > threshold else { return x }
        let resisted = threshold + (1 - 1 / ((x - threshold) * 0.4 / 100 + 1)) * 100
        return min(maxOffset, resisted)
    }

    /// Масштаб кружка при прогрессе `progress` (сырой сдвиг / порог).
    static func iconScale(progress: CGFloat) -> CGFloat {
        0.65 + 0.35 * min(1, 1.2 * max(0, progress))
    }
}

/// Геометрия перевёрнутой ленты в координатах содержимого. Строка 0 — самое новое
/// сообщение у `y = 0`; лента перевёрнута (`scaleY = −1`), поэтому `contentInset.top` —
/// запас у нижнего края экрана, `contentInset.bottom` — у верхнего (под панелями).
enum InvertedFeedGeometry {
    /// Смещение, при котором лента стоит на самом низу переписки.
    static func bottomOffset(insetTop: CGFloat) -> CGFloat { -insetTop }

    /// Смещение у верхнего края загруженного (самые старые сообщения).
    static func topOffset(contentHeight: CGFloat, boundsHeight: CGFloat, insetTop: CGFloat, insetBottom: CGFloat) -> CGFloat {
        max(-insetTop, contentHeight - boundsHeight + insetBottom)
    }

    /// Насколько лента ушла вверх от низа переписки.
    static func distanceFromBottom(offset: CGFloat, insetTop: CGFloat) -> CGFloat {
        offset + insetTop
    }

    /// Где на экране ленты (сверху вниз) стоит точка содержимого `contentY`.
    static func visualY(contentY: CGFloat, offset: CGFloat, boundsHeight: CGFloat) -> CGFloat {
        boundsHeight - (contentY - offset)
    }

    /// Далёкий переход, как в Telegram: сначала встать в одном экране от цели, а остаток
    /// проехать анимацией. `nil` — цель ближе `nearScreens` экранов, ехать от текущего.
    static func approachStart(current: CGFloat, target: CGFloat, screen: CGFloat, nearScreens: CGFloat) -> CGFloat? {
        let distance = target - current
        guard abs(distance) > screen * nearScreens else { return nil }
        return target - (distance > 0 ? screen : -screen)
    }

    /// Смещение ленты, при котором строка `minY…maxY` стоит у верхнего края видимого
    /// (`atTop`, первое непрочитанное) или посередине. Видимое — между отступами;
    /// результат зажат в пределы прокрутки.
    static func focusOffset(
        minY: CGFloat,
        maxY: CGFloat,
        atTop: Bool,
        inverted: Bool,
        boundsHeight: CGFloat,
        contentHeight: CGFloat,
        insetTop: CGFloat,
        insetBottom: CGFloat
    ) -> CGFloat {
        let visible = boundsHeight - insetTop - insetBottom
        let raw: CGFloat
        if atTop {
            // Верх строки на экране — её `maxY` в перевёрнутой ленте.
            raw = inverted ? maxY - boundsHeight + insetBottom : minY - insetTop
        } else {
            raw = (minY + maxY) / 2 - insetTop - visible / 2
        }
        let lowest = -insetTop
        let highest = max(lowest, contentHeight - boundsHeight + insetBottom)
        return min(max(raw, lowest), highest)
    }

    /// Порядок строк ленты: в перевёрнутой — от нового к старому, и дни, и сообщения в них.
    static func order<Day, Item>(_ days: [(Day, [Item])], inverted: Bool) -> [(Day, [Item])] {
        guard inverted else { return days }
        return days.reversed().map { ($0.0, Array($0.1.reversed())) }
    }
}

/// Поворот содержимого ячеек и строк дат в перевёрнутой ленте; в прежней — тождество.
/// Свои сдвиги (свайп, вдавливание, въезд) ставятся поверх него, а не вместо.
@MainActor
enum ChatFeedOrientation {
    static var contentTransform: CGAffineTransform {
        PerformanceFlags.chatInvertedFeed ? CGAffineTransform(scaleX: 1, y: -1) : .identity
    }
}

/// Плавная прокрутка display link'ом с живой целью: строки по пути досчитывают высоты, и
/// цель перечитывается на каждом кадре — лента приезжает точно, без второго рывка. Касание
/// прерывает её (как прокрутку к сообщению в Telegram).
@MainActor
final class ChatScrollAnimator {
    weak var scrollView: UIScrollView?

    private var link: CADisplayLink?
    private var start: CGFloat = 0
    private var startTime: CFTimeInterval?
    private var duration: TimeInterval = ChatFeedMetrics.scrollDuration
    private var curve = MotionCurve.telegram
    private var target: () -> CGFloat? = { nil }
    private var completion: (() -> Void)?
    /// Едет ли прокрутка к низу переписки — от этого зависят решения ленты на её ходу.
    private(set) var towardBottom = false

    var isRunning: Bool { link != nil }

    /// Поехать к `target` за `duration`. Цель `nil` на каком-то кадре — строки больше нет,
    /// прокрутка обрывается без завершения. Идущая прокрутка заменяется новой с текущего
    /// места (`IOS_RULES` 3.5.2).
    func animate(
        duration: TimeInterval = ChatFeedMetrics.scrollDuration,
        curve: MotionCurve = .telegram,
        towardBottom: Bool = false,
        target: @escaping () -> CGFloat?,
        completion: (() -> Void)? = nil
    ) {
        cancel()
        guard let scrollView, let goal = target() else { return }
        if abs(scrollView.contentOffset.y - goal) < 0.5 {
            if abs(scrollView.contentOffset.y - goal) > 0.01 { scrollView.contentOffset.y = goal }
            completion?()
            return
        }
        start = scrollView.contentOffset.y
        startTime = nil
        self.duration = duration
        self.curve = curve
        self.target = target
        self.completion = completion
        self.towardBottom = towardBottom
        let link = CADisplayLink(target: AnimatorTicker(owner: self), selector: #selector(AnimatorTicker.tick(_:)))
        link.preferredFrameRateRange = CAFrameRateRange(minimum: 60, maximum: 120, preferred: 120)
        link.add(to: .main, forMode: .common)
        self.link = link
    }

    /// Остановить там, где лента сейчас, без завершения.
    func cancel() {
        link?.invalidate()
        link = nil
        completion = nil
        towardBottom = false
    }

    fileprivate func tick(_ link: CADisplayLink) {
        // Палец на ленте — двигает её человек.
        guard let scrollView, !scrollView.isTracking, let goal = target() else {
            cancel()
            return
        }
        // Одно «сейчас» на кадр (IOS_RULES 3.5.8): время кадра, который покажут.
        let now = link.targetTimestamp
        let begin = startTime ?? link.timestamp
        startTime = begin
        let progress = duration > 0 ? min(1, max(0, (now - begin) / duration)) : 1
        let value = CGFloat(curve.value(at: progress))
        let offset = start + (goal - start) * value
        if abs(scrollView.contentOffset.y - offset) > 0.01 {
            scrollView.contentOffset.y = offset
        }
        guard progress >= 1 else { return }
        let completion = self.completion
        cancel()
        completion?()
    }
}

/// Цель `CADisplayLink`: ссылка держит её сильно, а прокрутку — нет.
@MainActor
private final class AnimatorTicker: NSObject {
    weak var owner: ChatScrollAnimator?

    init(owner: ChatScrollAnimator) {
        self.owner = owner
    }

    @objc func tick(_ link: CADisplayLink) {
        guard let owner else {
            link.invalidate()
            return
        }
        owner.tick(link)
    }
}

/// Где текст в поле ввода — отсюда вылетает своё отправленное сообщение. Поле
/// регистрируется само, попав в окно; читается в момент вставки сообщения в ленту.
@MainActor
final class ComposerTextAnchor {
    static let shared = ComposerTextAnchor()

    private weak var view: UIView?

    func register(_ view: UIView) {
        self.view = view
    }

    /// Левый верхний угол первой строки текста в координатах окна; `nil` — поля нет.
    var textOriginInWindow: CGPoint? {
        guard let view, view.window != nil else { return nil }
        var origin = CGPoint.zero
        if let text = view as? UITextView {
            origin = CGPoint(
                x: text.textContainerInset.left + text.textContainer.lineFragmentPadding,
                y: text.textContainerInset.top
            )
        }
        return view.convert(origin, to: nil)
    }
}

/// Что принёс срез перевёрнутой ленты (порядок — от нового к старому): от этого зависит,
/// въезжают ли строки анимацией. Живое — только несколько новых сообщений у низа или
/// несколько удалённых; страницы истории, смена окна и прочее встают молча.
enum FeedChange: Equatable {
    case none
    /// Новые сообщения у низа переписки, от нового к старому.
    case liveInsert([String])
    /// Удалено несколько строк, остальные на прежних местах.
    case liveDelete(count: Int)
    case other

    static func classify(previous: [String], current: [String]) -> FeedChange {
        guard previous != current else { return .none }
        guard let newestBefore = previous.first else { return .other }
        if let index = current.firstIndex(of: newestBefore), index > 0,
            index <= ChatFeedMetrics.liveInsertionLimit,
            current.count == previous.count + index,
            current[index...].elementsEqual(previous)
        {
            return .liveInsert(Array(current[..<index]))
        }
        let kept = Set(current)
        let survivors = previous.filter { kept.contains($0) }
        let removed = previous.count - survivors.count
        if removed > 0, removed <= ChatFeedMetrics.liveDeletionLimit, survivors == current {
            return .liveDelete(count: removed)
        }
        return .other
    }
}
