import UIKit

/// Ответ свайпом влево, как в Telegram (`TELEGRAM_CHAT_ANALYSIS.md` §6): пузырь уезжает
/// за пальцем, за его правым краем проявляется кружок со стрелкой; на пороге — тяжёлый
/// толчок и «пульс» кружка, отпустил дальше порога — ответ на это сообщение.
///
/// Жест — на ленте целиком (UIKit), а не в пузыре: он начинается только при явном
/// движении влево и не спорит с прокруткой, долгим нажатием (меню) и свайпом «назад»
/// от левого края.
@MainActor
final class SwipeToReply: NSObject, UIGestureRecognizerDelegate {
    struct Target {
        let cell: UICollectionViewCell
        let message: MessageRecord
        let isOwn: Bool
    }

    /// Сообщение под пальцем, на которое можно ответить; `nil` — свайп не начинается.
    var target: (CGPoint) -> Target? = { _ in nil }
    var onReply: (MessageRecord) -> Void = { _ in }
    /// Свайп начался — ожидающее меню долгого нажатия отменяется (IOS_RULES 5.3.2).
    var onBegin: () -> Void = {}

    private weak var collectionView: UICollectionView?
    let pan = UIPanGestureRecognizer()
    private let arrow = UIImageView()
    private let feedback = UIImpactFeedbackGenerator(style: .heavy)
    private var current: Target?
    private var threshold: CGFloat = SwipeReplyMetrics.threshold(isOwn: false)
    /// Порог уже пройден в этом жесте: толчок — один раз за жест, как в Telegram.
    private var crossed = false
    private var returnAnimator: UIViewPropertyAnimator?

    func attach(to collectionView: UICollectionView) {
        self.collectionView = collectionView
        pan.addTarget(self, action: #selector(handle(_:)))
        pan.delegate = self
        collectionView.addGestureRecognizer(pan)
        // Прокрутка ждёт решения свайпа: он отказывается сразу, если движение не влево.
        collectionView.panGestureRecognizer.require(toFail: pan)

        let side = SwipeReplyMetrics.iconSide
        let symbol = UIImage.SymbolConfiguration(pointSize: 15, weight: .semibold)
        arrow.image = UIImage(systemName: "arrowshape.turn.up.left.fill", withConfiguration: symbol)
        arrow.tintColor = .white
        arrow.contentMode = .center
        arrow.backgroundColor = UIColor.black.withAlphaComponent(0.35)
        arrow.bounds = CGRect(x: 0, y: 0, width: side, height: side)
        arrow.layer.cornerRadius = side / 2
        arrow.clipsToBounds = true
        arrow.isUserInteractionEnabled = false
        arrow.isAccessibilityElement = false
    }

    /// Кружок — над лентой, в её родителе: перевёрнутая лента перевернула бы стрелку.
    private var host: UIView? { collectionView?.superview ?? collectionView }

    func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
        guard gestureRecognizer === pan, let collectionView else { return true }
        let velocity = pan.velocity(in: collectionView)
        // Скорость — в координатах ленты: горизонталь у перевёрнутой та же.
        guard velocity.x < 0, abs(velocity.x) > abs(velocity.y) * 1.5 else { return false }
        return target(pan.location(in: collectionView)) != nil
    }

    @objc private func handle(_ pan: UIPanGestureRecognizer) {
        guard let collectionView else { return }
        switch pan.state {
        case .began:
            guard let found = target(pan.location(in: collectionView)) else { return }
            onBegin()
            // Возврат прошлого свайпа ещё идёт — довести его до конца сразу: иначе прошлая
            // строка так и осталась бы сдвинутой.
            if let running = returnAnimator, running.state == .active {
                running.stopAnimation(false)
                running.finishAnimation(at: .end)
            }
            returnAnimator = nil
            current = found
            threshold = SwipeReplyMetrics.threshold(isOwn: found.isOwn)
            crossed = false
            feedback.prepare()
            arrow.alpha = 0
            arrow.transform = CGAffineTransform(scaleX: SwipeReplyMetrics.iconScale(progress: 0), y: SwipeReplyMetrics.iconScale(progress: 0))
            host?.addSubview(arrow)
            place(shift: 0)
        case .changed:
            guard let current else { return }
            let pulled = max(0, -pan.translation(in: collectionView).x)
            let shift = SwipeReplyMetrics.offset(pulled: pulled, threshold: threshold)
            current.cell.contentView.transform = CGAffineTransform(translationX: -shift, y: 0)
                .concatenating(ChatFeedOrientation.contentTransform)
            place(shift: shift)
            let progress = pulled / threshold
            arrow.alpha = min(1, progress)
            if progress >= 1, !crossed {
                crossed = true
                feedback.impactOccurred()
                pulse()
            } else if !crossed || progress < 1 {
                let scale = SwipeReplyMetrics.iconScale(progress: progress)
                arrow.layer.removeAnimation(forKey: "pulse")
                arrow.transform = CGAffineTransform(scaleX: scale, y: scale)
            }
        case .ended, .cancelled, .failed:
            // Ответ — по сырому сдвигу пальца за порогом в момент отпускания.
            let pulled = max(0, -pan.translation(in: collectionView).x)
            if pan.state == .ended, pulled >= threshold, let message = current?.message { onReply(message) }
            reset()
        default:
            break
        }
    }

    /// «Успех» на пороге: кружок 1 → 1,1 за 0,2 с и обратно за 0,15 с.
    private func pulse() {
        arrow.transform = .identity
        guard !Motion.isReducedNow else { return }
        let pulse = CAKeyframeAnimation(keyPath: "transform.scale")
        pulse.values = [1, 1.1, 1]
        pulse.keyTimes = [0, NSNumber(value: 0.2 / 0.35), 1]
        pulse.duration = 0.35
        pulse.timingFunctions = [CAMediaTimingFunction(name: .easeOut), CAMediaTimingFunction(name: .easeInEaseOut)]
        arrow.layer.add(pulse, forKey: "pulse")
    }

    /// Кружок — за правым краем уезжающего пузыря (у своих — дальше от края, у чужих —
    /// ближе), но не за краем экрана.
    private func place(shift: CGFloat) {
        guard let current, let host else { return }
        let side = SwipeReplyMetrics.iconSide
        let row = host.convert(current.cell.bounds, from: current.cell)
        let bubbleInWindow = BubbleAnchors.shared.rect(for: current.message.id, part: .bubble)
        // Пузырь уже сдвинут: его рамка в окне — со сдвигом.
        let bubble = bubbleInWindow.map { host.convert($0, from: nil) }
        let bubbleRight = bubble?.maxX ?? (row.maxX - shift)
        let gap: CGFloat = current.isOwn ? 10 : 12
        let x = min(row.maxX - side / 2 - 8, bubbleRight + gap + side / 2)
        let center = CGPoint(x: x, y: bubble?.midY ?? row.midY)
        guard abs(arrow.center.x - center.x) > 0.01 || abs(arrow.center.y - center.y) > 0.01 else { return }
        arrow.center = center
    }

    /// Пузырь возвращается за 0,3 с кривой Telegram, кружок гаснет и сжимается до 0,2.
    private func reset() {
        let cell = current?.cell
        current = nil
        crossed = false
        let arrow = self.arrow
        let finish = {
            cell?.contentView.transform = ChatFeedOrientation.contentTransform
            arrow.alpha = 0
            arrow.transform = CGAffineTransform(scaleX: 0.2, y: 0.2)
        }
        // Без движения — сразу на место, без анимации нулевой длительности (IOS_RULES 3.5.1).
        guard !Motion.isReducedNow else {
            finish()
            arrow.removeFromSuperview()
            return
        }
        let curve = MotionCurve.telegram
        let animator = UIViewPropertyAnimator(
            duration: 0.3,
            controlPoint1: CGPoint(x: curve.x1, y: curve.y1),
            controlPoint2: CGPoint(x: curve.x2, y: curve.y2),
            animations: finish
        )
        animator.isUserInteractionEnabled = true
        animator.addCompletion { [weak self] _ in
            // Новый свайп мог начаться, пока ехала эта анимация.
            if self?.current == nil { arrow.removeFromSuperview() }
        }
        returnAnimator = animator
        animator.startAnimation()
    }
}
