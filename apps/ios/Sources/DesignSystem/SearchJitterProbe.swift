import UIKit

/// Датчик дрожания поля поиска в шапке — только отладочная сборка и только с
/// `SH_SEARCH_PROBE=1` (UI-тест `SearchJitterUITests`).
///
/// Пока палец ведёт список и ещё 0,8 с после отпускания (доводка, торможение), на каждом
/// сдвиге прокрутки записывает верх поля поиска в окне, смещение списка и отступ шапки.
/// Итог жеста — сколько раз поле поиска и список меняли направление (палец при этом шёл
/// в одну сторону — это и есть «дёргается») и самые большие скачки за один сдвиг. Итог
/// кладётся в невидимую надпись `debug.searchProbe` окна, её читает тест.
@MainActor
final class SearchJitterProbe {
    static let isEnabled: Bool = {
        #if DEBUG
            ProcessInfo.processInfo.environment["SH_SEARCH_PROBE"] == "1"
        #else
            false
        #endif
    }()

    private struct Sample {
        let offset: CGFloat
        let inset: CGFloat
        let barTop: CGFloat?
    }

    private var samples: [Sample] = []
    private var recording = false
    private var gesture = 0

    func begin() {
        guard Self.isEnabled else { return }
        gesture += 1
        samples = []
        recording = true
    }

    func record(offset: CGFloat, inset: CGFloat, barTop: CGFloat?) {
        guard Self.isEnabled, recording else { return }
        samples.append(Sample(offset: offset, inset: inset, barTop: barTop))
    }

    /// Палец отпустил список: дописать доводку и через 0,8 с выложить итог.
    func end(in window: UIWindow?) {
        guard Self.isEnabled, recording else { return }
        let current = gesture
        Task { @MainActor [weak self, weak window] in
            try? await Task.sleep(for: .milliseconds(800))
            guard let self, self.gesture == current else { return }
            self.recording = false
            Self.publish(self.summary(), in: window)
        }
    }

    private func summary() -> String {
        let bars = samples.compactMap(\.barTop)
        let offsets = samples.map(\.offset)
        let insets = samples.map(\.inset)
        return [
            "samples=\(samples.count)",
            "barRev=\(Self.reversals(bars))",
            String(format: "maxBarStep=%.1f", Self.maxStep(bars)),
            "offRev=\(Self.reversals(offsets))",
            String(format: "maxOffStep=%.1f", Self.maxStep(offsets)),
            "insetJumps=\(Self.jumps(insets, over: 4))",
            String(format: "maxInsetStep=%.1f", Self.maxStep(insets)),
            String(format: "barRange=%.0f…%.0f", bars.min() ?? 0, bars.max() ?? 0),
        ].joined(separator: " ")
    }

    /// Смены направления движения (шаги меньше 0,3 pt — шум, не считаются).
    private static func reversals(_ values: [CGFloat]) -> Int {
        var count = 0
        var direction: CGFloat = 0
        for (previous, next) in zip(values, values.dropFirst()) {
            let delta = next - previous
            guard abs(delta) >= 0.3 else { continue }
            let sign: CGFloat = delta > 0 ? 1 : -1
            if direction != 0, sign != direction { count += 1 }
            direction = sign
        }
        return count
    }

    private static func maxStep(_ values: [CGFloat]) -> CGFloat {
        zip(values, values.dropFirst()).map { abs($1 - $0) }.max() ?? 0
    }

    private static func jumps(_ values: [CGFloat], over threshold: CGFloat) -> Int {
        zip(values, values.dropFirst()).filter { abs($1 - $0) > threshold }.count
    }

    private static func publish(_ text: String, in window: UIWindow?) {
        guard let window else { return }
        let label = (window.viewWithTag(Self.labelTag) as? UILabel) ?? {
            let label = UILabel(frame: CGRect(x: 0, y: 0, width: 2, height: 2))
            label.tag = Self.labelTag
            label.alpha = 0.02
            label.isAccessibilityElement = true
            label.accessibilityIdentifier = "debug.searchProbe"
            window.addSubview(label)
            return label
        }()
        label.text = text
        label.accessibilityLabel = "g\(Int.random(in: 0..<1_000_000)) " + text
        window.bringSubviewToFront(label)
    }

    private static let labelTag = 0x5EA2C4
}
