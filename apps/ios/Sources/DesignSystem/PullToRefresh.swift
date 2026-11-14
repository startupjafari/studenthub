import SwiftUI
import UIKit

extension View {
    /// Обновление оттягиванием, как в Telegram, — вместо голого `.refreshable`.
    ///
    /// Механика — системная (`refreshable`), поверх неё прокрутка списка доводится
    /// через UIKit (`PullTuner`): оттянуть можно не дальше предела, индикатор крутится
    /// посередине открывшейся пустоты (системный на iOS 26 прилипал под шапку, на поле
    /// поиска), в момент срабатывания — лёгкий толчок. С поиском в шапке (`listSearch`) не
    /// спорит: спрятанное поле выезжает первым, и только дальше тянется список.
    func pullToRefresh(action: @escaping @Sendable () async -> Void) -> some View {
        modifier(PullToRefreshModifier(action: action))
    }
}

/// Действие обновления, обёрнутое сигналом начала и конца для доводки.
private struct PullToRefreshModifier: ViewModifier {
    let action: @Sendable () async -> Void
    @State private var signal = PullRefreshSignal()

    func body(content: Content) -> some View {
        let signal = signal
        let action = action
        content
            .refreshable {
                await signal.begin()
                await action()
                await signal.end()
            }
            .background(PullTunerProbe(signal: signal).accessibilityHidden(true))
    }
}

/// Начало и конец обновления — от самого действия, а не догадкой по сдвигу прокрутки.
///
/// Раньше доводка читала `refreshControl.isRefreshing` только на сдвигах `contentOffset`:
/// список вставал в позицию обновления, сдвиги кончались, а флаг поднимался позже —
/// индикатор так и висел неподвижным посреди пустоты, пока шёл запрос.
@MainActor
final class PullRefreshSignal {
    fileprivate weak var tuner: PullTuner?
    fileprivate private(set) var isActive = false

    nonisolated init() {}

    func begin() {
        isActive = true
        tuner?.refreshDidBegin()
    }

    func end() {
        isActive = false
        tuner?.refreshDidEnd()
    }
}

/// Пустой вид рядом со списком: по нему находится прокрутка с обновлением.
private struct PullTunerProbe: UIViewRepresentable {
    let signal: PullRefreshSignal

    func makeUIView(context: Context) -> ProbeView { ProbeView(signal: signal) }
    func updateUIView(_ view: ProbeView, context: Context) { view.attachSoon() }

    final class ProbeView: UIView {
        /// Найденная прокрутка. Пока она жива и на экране, искать её снова незачем:
        /// `updateUIView` зовётся на каждый пересчёт экрана, а поиск — три отложенных
        /// обхода иерархии (п. 42 аудита).
        private weak var attached: UIScrollView?
        private let signal: PullRefreshSignal

        init(signal: PullRefreshSignal) {
            self.signal = signal
            super.init(frame: .zero)
            isUserInteractionEnabled = false
            backgroundColor = .clear
        }

        @available(*, unavailable)
        required init?(coder: NSCoder) { fatalError() }

        override func didMoveToWindow() {
            super.didMoveToWindow()
            attachSoon()
        }

        /// Список строится позже пробы — ищем его на следующих витках.
        func attachSoon() {
            guard window != nil, attached?.window == nil else { return }
            for delay in [0.0, 0.25, 0.8] {
                DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
                    self?.attach()
                }
            }
        }

        private func attach() {
            guard attached?.window == nil, let window, let scrollView = findScrollView(in: window) else { return }
            attached = scrollView
            PullTuner.install(on: scrollView, signal: signal)
        }

        /// Прокрутка с обновлением, внутри которой (по экрану) лежит проба: ищем вверх
        /// по предкам, в каждом — вниз по детям.
        private func findScrollView(in window: UIWindow) -> UIScrollView? {
            let center = convert(CGPoint(x: bounds.midX, y: bounds.midY), to: window)
            var ancestor: UIView? = superview
            var depth = 0
            while let current = ancestor, depth < 8 {
                if let found = Self.search(current, containing: center, in: window) { return found }
                ancestor = current.superview
                depth += 1
            }
            return nil
        }

        private static func search(_ root: UIView, containing point: CGPoint, in window: UIWindow) -> UIScrollView? {
            var queue: [UIView] = [root]
            var index = 0
            while index < queue.count, index < 400 {
                let view = queue[index]
                index += 1
                if let scroll = view as? UIScrollView, scroll.refreshControl != nil, !scroll.isHidden,
                    scroll.convert(scroll.bounds, to: window).contains(point)
                {
                    return scroll
                }
                queue.append(contentsOf: view.subviews)
            }
            return nil
        }
    }
}

/// Доводка прокрутки с системным обновлением. Одна на прокрутку: держится за неё
/// связанным объектом и живёт, пока жива она.
@MainActor
final class PullTuner: NSObject {
    /// Дальше этого список не оттягивается.
    private static let maxPull: CGFloat = 130
    private static var key: UInt8 = 0

    private weak var scrollView: UIScrollView?
    private weak var signal: PullRefreshSignal?
    private var observation: NSKeyValueObservation?
    private let spinner = UIActivityIndicatorView(style: .medium)
    private let feedback = UIImpactFeedbackGenerator(style: .light)
    /// Отступ сверху без добавки, которую система даёт на время обновления.
    private var baseInset: CGFloat = 0
    private var wasRefreshing = false
    private var isClamping = false
    /// Поле поиска в шапке экрана (`listSearch`); `nil` — поиска нет или ещё не найдено.
    private weak var searchBar: UISearchBar?
    private var searchLookedUp = false
    /// Высота поля поиска, замеренная, когда оно было видно.
    private var searchHeight: CGFloat = 0
    /// Отступ сверху, когда поле поиска спрятано прокруткой (список прокручен вниз).
    private var collapsedInset: CGFloat?
    /// Отступ сверху, когда поле поиска открыто и список стоит в начале.
    private var expandedInset: CGFloat?
    /// Верх поля поиска в окне, когда список не оттянут: от него меряется пустота, которая
    /// на iOS 26 открывается над полем, — поле едет вниз вместе со списком.
    private var restSearchTop: CGFloat?
    /// Датчик дрожания поиска (только Debug, `SH_SEARCH_PROBE=1`).
    private let probe = SearchJitterProbe()
    /// Отладка: без доводки поля поиска после отпускания — для сравнения в замере.
    private static let searchGuardDisabled: Bool = {
        #if DEBUG
            ProcessInfo.processInfo.environment["SH_PULL_NO_SEARCH_GUARD"] == "1"
        #else
            false
        #endif
    }()

    static func install(on scrollView: UIScrollView, signal: PullRefreshSignal) {
        if let tuner = objc_getAssociatedObject(scrollView, &key) as? PullTuner {
            tuner.signal = signal
            signal.tuner = tuner
            return
        }
        let tuner = PullTuner(scrollView: scrollView, signal: signal)
        objc_setAssociatedObject(scrollView, &key, tuner, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
    }

    private init(scrollView: UIScrollView, signal: PullRefreshSignal) {
        self.scrollView = scrollView
        self.signal = signal
        super.init()
        signal.tuner = self
        spinner.hidesWhenStopped = false
        spinner.alpha = 0
        spinner.isUserInteractionEnabled = false
        scrollView.addSubview(spinner)
        // Системный индикатор прячем: его место решаем сами.
        scrollView.refreshControl?.tintColor = .clear
        baseInset = scrollView.adjustedContentInset.top
        observation = scrollView.observe(\.contentOffset, options: [.new]) { [weak self] _, _ in
            MainActor.assumeIsolated { self?.update() }
        }
        scrollView.panGestureRecognizer.addTarget(self, action: #selector(panChanged(_:)))
    }

    /// Обновление идёт: действие ещё не вернулось или система держит индикатор.
    private var isRefreshing: Bool {
        signal?.isActive == true || scrollView?.refreshControl?.isRefreshing == true
    }

    /// Действие началось — индикатор крутится сразу, не дожидаясь следующего сдвига.
    fileprivate func refreshDidBegin() {
        update()
    }

    /// Действие вернулось. Система должна сама снять обновление и вернуть список, но
    /// бывало, что список так и оставался оттянутым: снимаем и возвращаем сами.
    fileprivate func refreshDidEnd() {
        DispatchQueue.main.async { [weak self] in
            guard let self, let scrollView = self.scrollView, self.signal?.isActive != true else { return }
            if scrollView.refreshControl?.isRefreshing == true {
                scrollView.refreshControl?.endRefreshing()
            }
            self.update()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { [weak self] in
                self?.settleIfStuck()
            }
        }
    }

    /// Обновления нет, пальца на списке нет, а он всё ещё оттянут — довести до верха.
    private func settleIfStuck() {
        guard let scrollView, !isRefreshing, !scrollView.isTracking, !scrollView.isDecelerating else { return }
        let rest = -scrollView.adjustedContentInset.top
        if scrollView.contentOffset.y < rest - 1 {
            scrollView.setContentOffset(CGPoint(x: scrollView.contentOffset.x, y: rest), animated: true)
        }
        hideSpinner()
    }

    private func hideSpinner() {
        guard spinner.alpha > 0 || spinner.isAnimating else { return }
        UIView.animate(withDuration: 0.2) { self.spinner.alpha = 0 } completion: { _ in
            if !self.isRefreshing { self.spinner.stopAnimating() }
        }
    }

    private func update() {
        guard let scrollView, !isClamping else { return }
        if SearchJitterProbe.isEnabled {
            resolveSearchBar()
            let barTop = searchBar.flatMap { bar in bar.window.map { bar.convert(CGPoint.zero, to: $0).y } }
            probe.record(offset: scrollView.contentOffset.y, inset: scrollView.adjustedContentInset.top, barTop: barTop)
        }
        let control = scrollView.refreshControl
        let refreshing = isRefreshing
        // Отступ шапки берём живым всегда, кроме пальца на списке (большой заголовок
        // растягивается под ним) и самого обновления (система добавляет свой). Раньше
        // он не обновлялся и по инерции — после броска к верху отступ оставался старым,
        // и в покое над первой строкой висел неподвижный индикатор.
        let liveInset = scrollView.adjustedContentInset.top
        if !refreshing, !scrollView.isTracking {
            baseInset = liveInset
        }
        // Поле поиска в шапке (`listSearch`), спрятанное прокруткой, выезжает под пальцем
        // первым: шапка растёт на его высоту, и это не оттягивание списка. Раньше рост
        // шапки считался оттягиванием — индикатор появлялся, пока выезжал поиск, а предел
        // оттягивания дёргал список. Рост сверх высоты поля — растяжение большого
        // заголовка — по-прежнему не мешает индикатору.
        var base = baseInset
        if scrollView.isTracking, !refreshing, liveInset > baseInset {
            base += min(liveInset - baseInset, searchBarHeight)
        }
        // Сколько открыто над первой строкой.
        let pull = -(scrollView.contentOffset.y + base)
        // Насколько поле поиска уехало вниз вместе со списком (iOS 26: пустота — над ним).
        let searchGap = noteSearch(in: scrollView, liveInset: liveInset, pull: pull, refreshing: refreshing)
        // Список прокручен вниз, его не тянут и не обновляют, индикатор спрятан: на
        // каждом кадре прокрутки делать нечего (п. 42) — раньше здесь каждый кадр
        // ставились цвет и `prepare()` тактильного отклика.
        if pull <= 0, (searchGap ?? 0) <= 0, !refreshing, !wasRefreshing, spinner.alpha == 0 { return }

        if scrollView.isTracking, pull > Self.maxPull {
            isClamping = true
            scrollView.contentOffset.y = -(base + Self.maxPull)
            isClamping = false
        }

        if refreshing, !wasRefreshing { feedback.impactOccurred() }
        if !refreshing { feedback.prepare() }
        wasRefreshing = refreshing

        if control?.tintColor != .clear { control?.tintColor = .clear }
        let shown = min(max(pull, searchGap ?? 0), Self.maxPull)
        if shown > 8 || refreshing {
            if let searchGap, searchGap > 8, let rest = restSearchTop, let window = scrollView.window {
                // Поле поиска уехало вниз вместе со списком — пустота над ним, между
                // заголовком и полем: индикатор посередине неё, а не на поле.
                let center = CGPoint(x: window.bounds.midX, y: rest + searchGap / 2)
                spinner.center = scrollView.convert(center, from: window)
            } else {
                // Посередине пустоты между шапкой и первой строкой.
                let top = scrollView.contentOffset.y + base
                spinner.center = CGPoint(x: scrollView.bounds.midX, y: top / 2)
            }
            // Системный индикатор крутится с первого появления, как в других
            // приложениях, — и пока тянут, и пока идёт обновление. Раньше до начала
            // обновления он стоял: пустота над списком открывалась с неподвижным значком.
            // Пока тянут, он проявляется и подрастает вслед за пальцем.
            let progress = refreshing ? 1 : min(1, shown / 60)
            spinner.alpha = progress
            spinner.transform = CGAffineTransform(scaleX: 0.6 + 0.4 * progress, y: 0.6 + 0.4 * progress)
            if !spinner.isAnimating { spinner.startAnimating() }
            scrollView.bringSubviewToFront(spinner)
        } else {
            spinner.alpha = 0
            if spinner.isAnimating { spinner.stopAnimating() }
        }
    }

    /// Высота поля поиска в шапке экрана; 0 — поиска нет.
    private var searchBarHeight: CGFloat {
        resolveSearchBar()
        return searchHeight
    }

    private func resolveSearchBar() {
        guard searchBar == nil, !searchLookedUp, let scrollView, scrollView.window != nil,
            let controller = Self.viewController(of: scrollView)
        else { return }
        searchLookedUp = true
        searchBar = (controller.navigationItem.searchController ?? controller.parent?.navigationItem.searchController)?.searchBar
    }

    /// Положение поля поиска: запоминает высоту поля, отступ при спрятанном поле и верх
    /// поля в покое. Возвращает, на сколько поле уехало вниз от места покоя (`nil` — поиска
    /// нет или поле не видно).
    private func noteSearch(in scrollView: UIScrollView, liveInset: CGFloat, pull: CGFloat, refreshing: Bool) -> CGFloat? {
        resolveSearchBar()
        guard let bar = searchBar, let window = scrollView.window, bar.window != nil else { return nil }
        let visible = bar.alpha > 0.01 && !bar.isHidden && bar.bounds.height > 1
        if visible { searchHeight = max(searchHeight, bar.bounds.height) }
        let atRest = !scrollView.isTracking && !scrollView.isDecelerating && !refreshing
        // Список прокручен вниз — поле спрятано: это отступ «без поиска».
        if atRest, scrollView.contentOffset.y > -liveInset + 80 {
            collapsedInset = liveInset
        }
        // Сдвиг поля меряется только у верха списка: прокрученный вниз список поле прячет,
        // оно уезжает вверх, и это не оттягивание.
        let atTop = scrollView.contentOffset.y <= -liveInset + 1
        guard visible, atTop else { return nil }
        let top = bar.convert(CGPoint.zero, to: window).y
        // Место поля в покое — только когда список стоит ровно в начале и не оттянут.
        if atRest, abs(scrollView.contentOffset.y + liveInset) < 1 {
            restSearchTop = top
            if liveInset > (collapsedInset ?? 0) + 1 { expandedInset = liveInset }
        }
        guard let rest = restSearchTop else { return nil }
        return max(0, top - rest)
    }

    /// Конец жеста прокрутки. Поле поиска открывает только палец, и без рывков:
    /// - отпустили, когда поле выехало наполовину, — оно плавно доходит до ближайшего
    ///   положения (открыто или спрятано), а не прыгает;
    /// - бросили список к верху при спрятанном поле — он доезжает до верха и встаёт,
    ///   поле остаётся спрятанным (раньше инерция открывала его сама).
    @objc private func panChanged(_ pan: UIPanGestureRecognizer) {
        switch pan.state {
        case .began: probe.begin()
        case .ended, .cancelled: probe.end(in: scrollView?.window)
        default: break
        }
        guard !Self.searchGuardDisabled else { return }
        guard pan.state == .ended, let scrollView, !isRefreshing, searchBarHeight > 0,
            let collapsed = collapsedInset, let expanded = expandedInset, expanded > collapsed + 1
        else { return }
        let live = scrollView.adjustedContentInset.top
        let offset = scrollView.contentOffset.y
        // Оттянули дальше верха — это уже обновление, его ведёт система.
        guard offset >= -live - 1 else { return }
        if live > collapsed + 1, live < expanded - 1 {
            let open = live - collapsed > (expanded - collapsed) / 2
            scrollView.setContentOffset(CGPoint(x: scrollView.contentOffset.x, y: open ? -expanded : -collapsed), animated: true)
            return
        }
        let velocity = pan.velocity(in: scrollView).y
        guard live <= collapsed + 1, velocity > 0, offset > -live + 1 else { return }
        // Куда докатится инерция: путь торможения `UIScrollView` (скорость в pt/с).
        let rate = scrollView.decelerationRate.rawValue
        let travel = velocity * rate / (1 - rate) / 1000
        if offset - travel < -live {
            scrollView.setContentOffset(CGPoint(x: scrollView.contentOffset.x, y: -live), animated: true)
        }
    }

    private static func viewController(of view: UIView) -> UIViewController? {
        var responder: UIResponder? = view
        while let current = responder {
            if let controller = current as? UIViewController { return controller }
            responder = current.next
        }
        return nil
    }
}
