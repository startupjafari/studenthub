import SwiftUI

// StudentHub Native — экраны до входа: вход, QR-вход, восстановление пароля.
//
// Компоновка одна на все три: сверху — фирменная шапка на фирменном фоне, снизу —
// панель с формой, как лист iOS. Форма у нижнего края ближе к большому пальцу, а шапка
// без картинок оставляет экрану воздух. Стекло — только у кнопок (Glass.swift): поля и
// тексты лежат на непрозрачной панели и читаются в любой теме.

// MARK: - Цвета

/// Фирменные цвета экранов до входа. Фон и шапка следуют теме системы: в тёмной —
/// тёмно-синие, как у веба, в светлой — светлые с тем же синим отсветом. Панель с формой
/// тоже следует теме.
enum AuthPalette {
    /// Верх фона: Midnight Navy `#07152F` в тёмной теме, `#E6EEFC` в светлой.
    static let backdropTop = adaptive(dark: (7, 21, 47), light: (230, 238, 252))
    /// Низ фона: `#0D1117` в тёмной теме, `#F5F7FB` в светлой.
    static let backdropBottom = adaptive(dark: (13, 17, 23), light: (245, 247, 251))
    /// Accent Blue `#1677FF` — едва заметный отсвет в углу фона.
    static let accentBlue = Color(red: 22 / 255, green: 119 / 255, blue: 255 / 255)
    /// Сила отсвета: на светлом фоне тот же синий заметнее, его меньше.
    static let accentGlow = Color(uiColor: UIColor { traits in
        UIColor(red: 22 / 255, green: 119 / 255, blue: 1, alpha: traits.userInterfaceStyle == .dark ? 0.28 : 0.16)
    })
    /// Подзаголовок шапки: Text Secondary `#A9BCD6` на тёмно-синем, `#4A5B75` на светлом.
    static let headerSecondary = adaptive(dark: (169, 188, 214), light: (74, 91, 117))
    /// Заголовок и название шапки: белые на тёмно-синем, почти чёрные на светлом.
    static let headerPrimary = adaptive(dark: (255, 255, 255), light: (13, 17, 23))

    private static func adaptive(dark: (Int, Int, Int), light: (Int, Int, Int)) -> Color {
        Color(uiColor: UIColor { traits in
            let rgb = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat(rgb.0) / 255, green: CGFloat(rgb.1) / 255, blue: CGFloat(rgb.2) / 255, alpha: 1)
        })
    }

    /// Панель с формой: в светлой теме — системный белый, в тёмной — Surface `#151B27`,
    /// на тон светлее фона, чтобы панель отделялась без рамки и тени.
    static let panel = Color(uiColor: UIColor { traits in
        traits.userInterfaceStyle == .dark
            ? UIColor(red: 21 / 255, green: 27 / 255, blue: 39 / 255, alpha: 1)
            : .systemBackground
    })

    /// Заливка поля ввода на панели.
    static let field = Color(uiColor: .tertiarySystemFill)
}

// MARK: - Фон

/// Фирменный фон с одним мягким отсветом: тёмно-синий в тёмной теме, светлый — в
/// светлой. Без картинок и неона: отсвет — радиальный градиент, а не размытие, и
/// занимает угол, а не центр.
struct AuthBackdrop: View {
    var body: some View {
        ZStack {
            LinearGradient(colors: [AuthPalette.backdropTop, AuthPalette.backdropBottom], startPoint: .top, endPoint: .bottom)
            RadialGradient(
                colors: [AuthPalette.accentGlow, .clear],
                center: .topTrailing,
                startRadius: 0,
                endRadius: 420
            )
            // Под полосой «Домой» — цвет панели: панель продолжается до края, без тёмной
            // щели. Полоса ниже любой панели — иначе она закрыла бы её верхние скругления.
            VStack(spacing: 0) {
                Spacer(minLength: 0)
                AuthPalette.panel.frame(height: 60)
            }
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

// MARK: - Знак

/// Знак StudentHub — изометрическая «SH»: объёмная синяя «S» и «H» цвета текста. Тот же
/// рисунок, что `apps/web/public/brand/mark-*.svg` и знак в QR и документах сервера
/// (`common/brand/brand-mark.ts`): восемь граней в сетке 442×437.
///
/// Рисуется векторно на `Canvas`, а не картинкой из каталога ассетов: знак чёткий в любом
/// размере, а сборка без Mac (xtool) каталог не компилирует — картинки в ней бы не было.
/// «H» следует теме: белая на тёмном фоне, тёмно-синяя на светлом.
struct StudentHubMark: View {
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        let scheme = colorScheme
        Canvas { context, size in
            Self.draw(in: context, rect: CGRect(origin: .zero, size: size), scheme: scheme)
        }
        .aspectRatio(Self.box.width / Self.box.height, contentMode: .fit)
        .accessibilityHidden(true)
    }

    /// Сетка исходника: `viewBox="0 0 442 437"`.
    static let box = CGSize(width: 442, height: 437)

    /// Голубой «Hub» в названии — `#00ADFB`, как в `logo-*.png`.
    static let hubBlue = color(0x00ADFB)

    /// Рисует знак в `rect` по центру, с сохранением пропорций. Отдельно от вида — для
    /// чужих `Canvas`: QR-код ставит знак в свой центр.
    static func draw(in context: GraphicsContext, rect: CGRect, scheme: ColorScheme) {
        let s = min(rect.width / box.width, rect.height / box.height)
        let ox = rect.midX - box.width / 2 * s
        let oy = rect.midY - box.height / 2 * s
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: ox + x * s, y: oy + y * s) }
        func face(_ points: [(CGFloat, CGFloat)]) -> Path {
            var path = Path()
            path.addLines(points.map { p($0.0, $0.1) })
            path.closeSubpath()
            return path
        }
        func gradient(_ from: UInt32, _ to: UInt32, _ start: CGPoint, _ end: CGPoint) -> GraphicsContext.Shading {
            .linearGradient(Gradient(colors: [color(from), color(to)]), startPoint: start, endPoint: end)
        }

        // «S»: верх, тёмная полоска под ним, середина, правая стенка, низ.
        context.fill(face([(214, 0), (214, 70), (73, 157), (0, 125)]), with: .color(color(0x00B3FB)))
        context.fill(face([(214, 70), (214, 102), (103, 169), (73, 157)]), with: .color(color(0x0068DC)))
        context.fill(
            face([(0, 125), (73, 157), (103, 169), (214, 228), (148, 273), (0, 197)]),
            with: gradient(0x01C8FD, 0x0072FC, p(14, 124), p(160, 271))
        )
        context.fill(face([(214, 228), (214, 437), (148, 399), (148, 273)]), with: .color(color(0x0059FB)))
        context.fill(
            face([(0, 238), (148, 316), (148, 399), (0, 315)]),
            with: gradient(0x01B4FC, 0x0067FD, p(-2, 256), p(151, 378))
        )

        // «H»: лицевая сторона и правая стойка — цветом текста, её бок — на тон мягче.
        let isDark = scheme == .dark
        let front = GraphicsContext.Shading.color(color(isDark ? 0xFDFDFD : 0x0F172A))
        let side = GraphicsContext.Shading.color(color(isDark ? 0xD9E7FB : 0x334155))
        context.fill(
            face([(242, 7), (308, 49), (308, 159), (378, 193), (378, 279), (308, 241), (308, 393), (242, 434)]),
            with: front
        )
        context.fill(face([(378, 89), (442, 125), (442, 148), (378, 166)]), with: front)
        context.fill(face([(378, 166), (442, 148), (442, 313), (378, 352)]), with: side)
    }

    private static func color(_ rgb: UInt32) -> Color {
        Color(
            red: Double((rgb >> 16) & 0xFF) / 255,
            green: Double((rgb >> 8) & 0xFF) / 255,
            blue: Double(rgb & 0xFF) / 255
        )
    }
}

/// Название рядом со знаком — как в `logo-*.png`: «Student» цветом текста, «Hub» —
/// голубым. Шрифт задаёт место вызова.
struct StudentHubName: View {
    var color: Color

    var body: some View {
        (Text(verbatim: "Student").foregroundStyle(color)
            + Text(verbatim: "Hub").foregroundStyle(StudentHubMark.hubBlue))
    }
}

// MARK: - Движение

/// Движение экранов до входа — одно на все: смена шага, фазы и раскладки под клавиатуру.
///
/// С «уменьшением движения» раскладка всё равно меняется плавно, но без сдвигов и
/// масштаба: элементы только растворяются (смена прозрачности — не движение, HIG).
/// Мгновенный скачок тут хуже: клавиатура едет своей анимацией, и шапка, сжавшаяся
/// рывком на её фоне, выглядит сбоем.
enum AuthMotion {
    static func layout(reduceMotion: Bool) -> Animation {
        reduceMotion ? .easeInOut(duration: Motion.Duration.layer) : Motion.calm
    }

    /// Движение клавиатуры iOS (кривая 7 из её уведомлений — пружина, эта её повторяет).
    /// Всё, что меняется из-за клавиатуры — сжатие шапки, отступ панели, докрутка, — идёт
    /// этой же пружиной: панель едет вместе с клавиатурой, а не догоняет её своей.
    /// Без поблажки «уменьшить движение»: клавиатура всё равно выезжает, и экран должен
    /// двигаться с ней в такт, а части шапки при этом и так лишь гаснут (`collapse`).
    static let keyboard = Animation.interpolatingSpring(mass: 3, stiffness: 1000, damping: 500, initialVelocity: 0)

    /// Уход и появление частей шапки, когда она сжимается.
    static func collapse(reduceMotion: Bool) -> AnyTransition {
        reduceMotion ? .opacity : .opacity.combined(with: .scale(scale: 0.92, anchor: .topLeading))
    }
}

// MARK: - Шапка

/// Фирменная шапка экранов до входа: знак и название, затем заголовок и подзаголовок.
/// Заголовок — крупный и жирный, как большие заголовки iOS; растёт с Dynamic Type.
///
/// Пока открыта клавиатура, шапка сжимается до заголовка (и инструкции, без которой
/// экран непонятен): высота уходит форме, а не фону. Сжатие плавное и идёт вместе с
/// клавиатурой (`AuthScaffold`).
struct StudentHubBrandHeader: View {
    var title: String
    var subtitle: String?
    /// На вложенных экранах (QR, восстановление) знак без названия: название уже было.
    var showsWordmark = true
    /// Подзаголовок — инструкция, без которой экран непонятен: на низком экране и с
    /// клавиатурой он остаётся, а прячется знак.
    var subtitleIsEssential = false
    /// Знак над заголовком. На экране QR его нет: место отдано коду.
    var showsLogo = true
    /// С клавиатурой шапка уходит целиком: у панели свой заголовок (шаг 2FA), и лозунг
    /// над ней только выталкивал бы форму прокруткой под стрелку «назад».
    var collapsesWithKeyboard = false

    @Environment(\.authIsCompact) private var isCompact
    @Environment(\.authKeyboardShown) private var keyboardShown
    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @Environment(\.motionReduced) private var reduceMotion

    /// Места мало: низкий экран или крупный шрифт специальных возможностей.
    private var isTight: Bool { isCompact || dynamicTypeSize.isAccessibilitySize }

    private var showsLogoRow: Bool {
        showsLogo && !keyboardShown && !(isTight && subtitleIsEssential)
    }

    private var showsSubtitle: Bool {
        subtitle != nil && (subtitleIsEssential || (!isTight && !keyboardShown))
    }

    var body: some View {
        if collapsesWithKeyboard, keyboardShown {
            // Пустая строка вместо шапки: каркас не схлопывает отступы рывком.
            Color.clear.frame(height: 0).frame(maxWidth: .infinity)
        } else {
            content
                .transition(AuthMotion.collapse(reduceMotion: reduceMotion))
        }
    }

    private var content: some View {
        VStack(alignment: .leading, spacing: isTight || keyboardShown ? Spacing.md : Spacing.xl) {
            if showsLogoRow {
                HStack(spacing: Spacing.md) {
                    StudentHubMark()
                        .frame(width: isTight ? 32 : 40, height: isTight ? 32 : 40)
                    if showsWordmark {
                        StudentHubName(color: AuthPalette.headerPrimary)
                            .font(.system(.title2, weight: .bold))
                    }
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel(Text(verbatim: "StudentHub"))
                .transition(AuthMotion.collapse(reduceMotion: reduceMotion))
            }

            VStack(alignment: .leading, spacing: Spacing.sm) {
                Text(title)
                    .font(.system(isTight ? .title2 : .title, weight: .bold))
                    .foregroundStyle(AuthPalette.headerPrimary)
                    .fixedSize(horizontal: false, vertical: true)
                    .accessibilityAddTraits(.isHeader)
                if showsSubtitle, let subtitle {
                    Text(subtitle)
                        .font(.subheadline)
                        .foregroundStyle(AuthPalette.headerSecondary)
                        .fixedSize(horizontal: false, vertical: true)
                        .transition(AuthMotion.collapse(reduceMotion: reduceMotion))
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Каркас экрана

private struct AuthCompactKey: EnvironmentKey {
    static let defaultValue = false
}

private struct AuthKeyboardShownKey: EnvironmentKey {
    static let defaultValue = false
}

extension EnvironmentValues {
    /// Экран низкий (iPhone SE, mini): шапка сжимается, чтобы форма помещалась без
    /// прокрутки. Считается по высоте без клавиатуры — иначе каждое её открытие меняло
    /// бы шрифт заголовка рывком.
    var authIsCompact: Bool {
        get { self[AuthCompactKey.self] }
        set { self[AuthCompactKey.self] = newValue }
    }

    /// Открыта клавиатура: шапка сжата до заголовка, у панели отступ над клавиатурой.
    var authKeyboardShown: Bool {
        get { self[AuthKeyboardShownKey.self] }
        set { self[AuthKeyboardShownKey.self] = newValue }
    }
}

/// Что держать над клавиатурой (`AuthScaffold.keyboardTarget`).
enum AuthScrollTarget: Hashable {
    /// Главная кнопка формы: её видно — видно и поля над ней.
    case primary
}

/// Шапка сверху, панель с формой снизу; свободное место — вокруг шапки, а не дырой
/// посередине. На низком экране, с клавиатурой или крупным шрифтом экран прокручивается.
///
/// Клавиатура. Экран ужимается по её безопасной области сам; каркас лишь сжимает
/// шапку и докручивает до `keyboardTarget`: в короткой форме — до главной кнопки (поле в
/// фокусе над ней, и кнопку не нужно искать под клавиатурой), в длинной — до поля в
/// фокусе. Ширина ограничена — на iPhone Pro Max форма не растягивается.
struct AuthScaffold<Header: View, Panel: View>: View {
    /// `nil` — держать нечего (экран без полей).
    var keyboardTarget: AnyHashable? = AnyHashable(AuthScrollTarget.primary)
    var keyboardAnchor: UnitPoint = .bottom
    @ViewBuilder var header: () -> Header
    @ViewBuilder var panel: () -> Panel

    /// Открыта экранная клавиатура — по уведомлениям системы, а не по разнице высот.
    /// Раньше высота «без клавиатуры» мерилась вместе с ней: шапка не узнавала о
    /// клавиатуре вовсе (на шаге 2FA уезжала под стрелку «назад»), а на экране
    /// приглашения сжималась рывком — менялся шрифт заголовка, без анимации.
    @State private var keyboardShown = false
    /// Высота экрана в покое — наибольшая из замеренных: клавиатура её только уменьшает,
    /// и экран не становится «низким» оттого, что её открыли.
    @State private var restingHeight: CGFloat = 0

    var body: some View {
        GeometryReader { proxy in
            ScrollViewReader { scroller in
                ScrollView {
                    VStack(spacing: 0) {
                        Spacer(minLength: 0)
                        header()
                            .padding(.horizontal, Spacing.xxl)
                            .padding(.vertical, Spacing.md)
                        Spacer(minLength: Spacing.md)
                        AuthBottomPanel(content: panel)
                    }
                    .environment(\.authIsCompact, restingHeight > 0 && restingHeight < 650)
                    .environment(\.authKeyboardShown, keyboardShown)
                    .frame(maxWidth: 560)
                    .frame(maxWidth: .infinity, minHeight: proxy.size.height, alignment: .top)
                }
                .scrollBounceBehavior(.basedOnSize)
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: keyboardShown) { _, shown in
                    if shown { reveal(with: scroller) }
                }
                .onChange(of: keyboardTarget) { _, _ in
                    if keyboardShown { reveal(with: scroller) }
                }
            }
            .onChange(of: proxy.size.height, initial: true) { _, height in
                restingHeight = max(restingHeight, height)
            }
        }
        // Порог отсекает панель подсказок аппаратной клавиатуры: ради полоски в полсотни
        // точек шапку не сжимаем.
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { note in
            let frame = note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect
            setKeyboardShown((frame?.height ?? 0) > 80)
        }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in
            setKeyboardShown(false)
        }
        .background(AuthBackdrop())
        // Статус-бар и стрелка «назад» следуют теме, как и фон; у верхнего края шапка при
        // прокрутке мягко размывается (iOS 26).
        .softTopEdge()
    }

    /// Клавиатура показалась или ушла. Раньше флаг менялся без анимации, а шапку сжимала
    /// своя пружина (`Motion.calm`) — длиннее и мягче клавиатурной: панель сначала отставала
    /// от клавиатуры, потом догоняла её рывком. Теперь шапка, отступ панели и докрутка идут
    /// одной пружиной клавиатуры. Повторное «показалась» (смена поля, полоска подсказок)
    /// ничего не трогает: раскладка уже та.
    private func setKeyboardShown(_ shown: Bool) {
        guard shown != keyboardShown else { return }
        withAnimation(AuthMotion.keyboard) { keyboardShown = shown }
    }

    /// Докрутка — на следующем такте: к этому моменту раскладка уже знает новую высоту
    /// над клавиатурой, и цель встаёт ровно над ней. Пружина та же, что у клавиатуры, —
    /// иначе докрутка шла бы вторым движением поверх первого.
    private func reveal(with scroller: ScrollViewProxy) {
        guard let keyboardTarget else { return }
        let anchor = keyboardAnchor
        Task { @MainActor in
            withAnimation(AuthMotion.keyboard) { scroller.scrollTo(keyboardTarget, anchor: anchor) }
        }
    }
}

/// Нижняя панель с формой: крупные скругления сверху, как у листа iOS 26, низ уходит
/// под полосу «Домой» (её закрывает фон того же цвета, `AuthBackdrop`).
struct AuthBottomPanel<Content: View>: View {
    @ViewBuilder var content: () -> Content

    @Environment(\.authKeyboardShown) private var keyboardShown

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.lg, content: content)
            .padding(.horizontal, Spacing.xxl)
            .padding(.top, Spacing.xxl)
            // Без клавиатуры низ панели продолжает полоса «Домой»; с клавиатурой кнопка
            // не должна лежать на ней вплотную.
            .padding(.bottom, keyboardShown ? Spacing.xl : Spacing.md)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(
                AuthPalette.panel,
                in: UnevenRoundedRectangle(
                    topLeadingRadius: AuthMetrics.panelRadius,
                    topTrailingRadius: AuthMetrics.panelRadius,
                    style: .continuous
                )
            )
    }
}

/// Размеры экранов до входа. Скругления концентричны: поле внутри панели скруглено
/// мельче, кнопки — капсулы, как у системных кнопок iOS 26.
enum AuthMetrics {
    static let panelRadius: CGFloat = 32
    static let fieldRadius: CGFloat = Radius.xl
    /// Высота поля — та же, что у главной кнопки (`PrimaryButtonStyle`), и растёт со
    /// шрифтом.
    static let fieldHeight: CGFloat = 50
}

/// Заголовок панели: «Вход в аккаунт» и подпись под ним.
struct AuthPanelTitle: View {
    let title: String
    var subtitle: String?

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.xs) {
            Text(title)
                .font(.system(.title2, weight: .bold))
                .foregroundStyle(Palette.foreground)
            if let subtitle {
                Text(subtitle)
                    .font(.subheadline)
                    .foregroundStyle(Palette.mutedForeground)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

// MARK: - Поля

/// Поле формы: подпись, само поле на мягкой заливке и ошибка под ним. Рамки нет —
/// только у поля в фокусе (тонкая, фирменного цвета) и у поля с ошибкой (красная).
struct StudentHubField<Field: View, Accessory: View>: View {
    /// Подпись над полем. `nil` — без подписи: смысл поля несёт подсказка внутри, а
    /// VoiceOver читает ярлык самого поля.
    let label: String?
    var error: String?
    var isFocused = false
    /// Поставить фокус в поле — по касанию коробки вокруг строки текста.
    var focus: (() -> Void)?
    /// Заливка поля: мягкая на панели входа; на сером фоне экрана — карточкой.
    var fill: Color = AuthPalette.field
    @ViewBuilder var field: () -> Field
    @ViewBuilder var accessory: () -> Accessory

    @ScaledMetric(relativeTo: .body) private var height = AuthMetrics.fieldHeight

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            if let label {
                Text(label)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(Palette.mutedForeground)
                    .accessibilityHidden(true)
            }
            HStack(spacing: Spacing.md) {
                field()
                    .font(.body)
                    .foregroundStyle(Palette.foreground)
                    .frame(maxWidth: .infinity, minHeight: height, alignment: .leading)
                    // Ошибка читается вместе с полем: VoiceOver, вернувшись в поле, слышит,
                    // что в нём не так, а не только его название.
                    .accessibilityHint(Text(verbatim: error ?? ""))
                accessory()
            }
            .padding(.leading, Spacing.xl)
            .padding(.trailing, Spacing.md)
            .contentShape(shape)
            .onTapGesture { focus?() }
            .keepsKeyboardOnTap()
            .background(fill, in: shape)
            .overlay(shape.strokeBorder(borderColor, lineWidth: error == nil && !isFocused ? 0 : 1.5))
            FieldError(message: error)
        }
        .sensoryFeedback(.error, trigger: error) { old, new in old == nil && new != nil }
        .onChange(of: error) { old, new in
            if old == nil, let new { AccessibilityNotification.Announcement(new).post() }
        }
    }

    private var shape: RoundedRectangle {
        RoundedRectangle(cornerRadius: AuthMetrics.fieldRadius, style: .continuous)
    }

    private var borderColor: Color {
        if error != nil { return Palette.destructive }
        return isFocused ? Palette.primary : .clear
    }
}

extension StudentHubField where Accessory == EmptyView {
    init(
        label: String?,
        error: String? = nil,
        isFocused: Bool = false,
        focus: (() -> Void)? = nil,
        @ViewBuilder field: @escaping () -> Field
    ) {
        self.init(label: label, error: error, isFocused: isFocused, focus: focus, field: field, accessory: { EmptyView() })
    }
}

/// Кнопка «показать пароль» внутри поля: 44×44 — цель касания HIG.
struct PasswordVisibilityToggle: View {
    @Binding var isVisible: Bool

    var body: some View {
        Button {
            isVisible.toggle()
        } label: {
            Image(systemName: isVisible ? "eye.slash" : "eye")
                .font(.body)
                .foregroundStyle(Palette.mutedForeground)
                .frame(width: 44, height: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(isVisible
            ? String(localized: "auth.hidePassword", defaultValue: "Скрыть пароль")
            : String(localized: "auth.showPassword", defaultValue: "Показать пароль")))
    }
}

/// Поле нового пароля: подпись, «показать пароль» и полоска надёжности под ним. Одно на
/// сброс пароля и регистрацию — политика у них общая (`PasswordPolicy`).
struct NewPasswordField: View {
    let label: String
    @Binding var password: String
    @Binding var isVisible: Bool
    var error: String?
    var focus: FocusState<Bool>.Binding
    var submitLabel: SubmitLabel = .done
    let submit: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: Spacing.sm) {
            StudentHubField(
                label: label,
                error: error,
                isFocused: focus.wrappedValue,
                focus: { focus.wrappedValue = true }
            ) {
                Group {
                    if isVisible {
                        TextField(text: $password, prompt: Text(label)) { Text(label) }
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                    } else {
                        SecureField(text: $password, prompt: Text(label)) { Text(label) }
                    }
                }
                // `.newPassword` — iOS предлагает надёжный пароль и сохраняет его в связку.
                .textContentType(.newPassword)
                .submitLabel(submitLabel)
                .focused(focus)
                .onSubmit(submit)
            } accessory: {
                PasswordVisibilityToggle(isVisible: $isVisible)
            }
            if !password.isEmpty, error == nil {
                PasswordStrengthMeter(password: password)
            }
        }
    }
}

/// Надёжность пароля по критериям политики: четыре деления и подпись, как в вебе.
struct PasswordStrengthMeter: View {
    let password: String

    var body: some View {
        let score = PasswordPolicy.score(password)
        VStack(alignment: .leading, spacing: Spacing.xs) {
            HStack(spacing: 4) {
                ForEach(0..<4, id: \.self) { index in
                    Capsule()
                        .fill(index < score ? tint(score) : Palette.muted)
                        .frame(height: 4)
                }
            }
            HStack(spacing: 4) {
                Text(String(localized: "auth.passwordStrengthLabel", defaultValue: "Надёжность"))
                    .foregroundStyle(Palette.mutedForeground)
                Text(level(score))
                    .foregroundStyle(tint(score))
            }
            .font(.footnote)
        }
        .accessibilityElement(children: .combine)
    }

    private func level(_ score: Int) -> String {
        switch score {
        case 4: return String(localized: "auth.passwordStrength.strong", defaultValue: "Отличный")
        case 3: return String(localized: "auth.passwordStrength.good", defaultValue: "Хороший")
        case 2: return String(localized: "auth.passwordStrength.fair", defaultValue: "Средний")
        default: return String(localized: "auth.passwordStrength.weak", defaultValue: "Слабый")
        }
    }

    private func tint(_ score: Int) -> Color {
        switch score {
        case 4: return Palette.success
        case 3: return Palette.info
        case 2: return Palette.warning
        default: return Palette.destructive
        }
    }
}

// MARK: - Кнопки

/// Главное действие: на iOS 26 — капсула тонированного стекла (`PrimaryButtonStyle`),
/// во время запроса — индикатор, повторное нажатие не уходит.
struct StudentHubPrimaryButton: View {
    let title: String
    var isLoading = false
    let action: () -> Void

    var body: some View {
        Button(action: { if !isLoading { action() } }) {
            Text(title)
        }
        .buttonStyle(PrimaryButtonStyle(isLoading: isLoading))
        .accessibilityAddTraits(isLoading ? .updatesFrequently : [])
        // По этой метке каркас держит кнопку над клавиатурой. Метка выступает под
        // кнопкой на `Spacing.xl`: кнопка встаёт не вплотную к клавиатуре, а с зазором.
        .background(alignment: .bottom) {
            Color.clear
                .frame(height: Spacing.xl)
                .alignmentGuide(.bottom) { $0[.top] }
                .id(AuthScrollTarget.primary)
                .accessibilityHidden(true)
        }
    }
}

/// Второстепенное действие с иконкой: прозрачное стекло на iOS 26.
struct StudentHubSecondaryButton: View {
    let title: String
    var systemImage: String?
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            if let systemImage {
                Label(title, systemImage: systemImage)
            } else {
                Text(title)
            }
        }
        .buttonStyle(QuietButtonStyle())
    }
}

/// Текстовая ссылка формы: «Забыли пароль?», «Вернуться ко входу».
struct AuthTextLink: View {
    let title: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Palette.primary)
                .frame(minHeight: 44)
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

/// Разделитель «или» между способами входа.
struct AuthOrDivider: View {
    @Environment(\.displayScale) private var displayScale

    var body: some View {
        HStack(spacing: Spacing.lg) {
            line
            Text(String(localized: "auth.or", defaultValue: "или"))
                .font(.footnote)
                .foregroundStyle(Palette.mutedForeground)
            line
        }
        .accessibilityHidden(true)
    }

    private var line: some View {
        Rectangle()
            .fill(Palette.border)
            .frame(height: 1 / displayScale)
            .frame(maxWidth: .infinity)
    }
}

// MARK: - Юридические ссылки

/// Куда ведут экраны до входа.
enum AuthRoute: Hashable {
    case qrSignIn
    case forgotPassword
    case legal(LegalDocument)
    /// Вставить ссылку из письма: приглашение или новый пароль.
    case pasteLink
    case resetPassword(token: String)
    case register(token: String)
}

/// Ссылки на политику и соглашение внизу панели. Нативные экраны документа, а не
/// браузер: документ нужен до входа, и его должно быть удобно читать на телефоне.
struct StudentHubLegalLinks: View {
    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: Spacing.sm) { links(separator: true) }
            VStack(spacing: Spacing.xs) { links(separator: false) }
        }
        .font(.footnote)
        .frame(maxWidth: .infinity)
    }

    @ViewBuilder
    private func links(separator: Bool) -> some View {
        NavigationLink(value: AuthRoute.legal(.privacy)) {
            Text(LegalDocument.privacy.title).frame(minHeight: 36)
        }
        if separator {
            Text(verbatim: "·").foregroundStyle(Palette.mutedForeground).accessibilityHidden(true)
        }
        NavigationLink(value: AuthRoute.legal(.terms)) {
            Text(LegalDocument.terms.title).frame(minHeight: 36)
        }
    }
}

// MARK: - Состояния

/// Карточка состояния экранов до входа: нет связи, ошибка, код истёк, готово.
/// Одна на все экраны — человек узнаёт её сразу, а не разбирает каждый раз новую плашку.
struct AuthNotice: View {
    enum Kind {
        case offline
        case error
        case expired
        case success

        var symbol: String {
            switch self {
            case .offline: return "wifi.slash"
            case .error: return "exclamationmark.triangle.fill"
            case .expired: return "clock.arrow.circlepath"
            case .success: return "checkmark"
            }
        }

        var tint: Color {
            switch self {
            case .offline: return Palette.warning
            case .error: return Palette.destructive
            case .expired: return Palette.mutedForeground
            case .success: return Palette.success
            }
        }
    }

    let kind: Kind
    let title: String
    var message: String?
    var actionTitle: String?
    var action: (() -> Void)?
    /// В квадрате кода — по центру, над формой — в строку.
    var isCentered = false

    var body: some View {
        Group {
            if isCentered {
                VStack(spacing: Spacing.md) {
                    icon(size: 56)
                    texts(alignment: .center)
                    button
                }
                .padding(Spacing.xl)
            } else {
                HStack(alignment: .top, spacing: Spacing.lg) {
                    icon(size: 36)
                    VStack(alignment: .leading, spacing: Spacing.md) {
                        texts(alignment: .leading)
                        button
                    }
                    Spacer(minLength: 0)
                }
                .padding(Spacing.lg)
                .background(kind.tint.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            }
        }
        .accessibilityElement(children: .contain)
    }

    private func icon(size: CGFloat) -> some View {
        Image(systemName: kind.symbol)
            .font(.system(size: size * 0.42, weight: .semibold))
            .foregroundStyle(kind.tint)
            .frame(width: size, height: size)
            .background(kind.tint.opacity(0.14), in: Circle())
            .accessibilityHidden(true)
    }

    private func texts(alignment: HorizontalAlignment) -> some View {
        VStack(alignment: alignment, spacing: 2) {
            Text(title)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Palette.foreground)
            if let message {
                Text(message)
                    .font(.footnote)
                    .foregroundStyle(Palette.mutedForeground)
            }
        }
        .multilineTextAlignment(alignment == .center ? .center : .leading)
        .fixedSize(horizontal: false, vertical: true)
    }

    @ViewBuilder
    private var button: some View {
        if let actionTitle, let action {
            Button(action: action) {
                Label(actionTitle, systemImage: "arrow.clockwise")
                    .font(.subheadline.weight(.semibold))
            }
            .glassProminentButton()
            .controlSize(isCentered ? .large : .regular)
        }
    }
}

extension AuthNotice {
    /// «Нет связи с сервером» — одним текстом на всех экранах.
    static func offline(retry: (() -> Void)? = nil, centered: Bool = false) -> AuthNotice {
        AuthNotice(
            kind: .offline,
            title: String(localized: "error.network", defaultValue: "Нет связи с сервером"),
            message: String(
                localized: "auth.offline.hint",
                defaultValue: "Проверьте интернет — как только связь появится, попробуйте ещё раз."
            ),
            actionTitle: retry == nil ? nil : String(localized: "common.retry", defaultValue: "Повторить"),
            action: retry,
            isCentered: centered
        )
    }
}

/// Ошибка формы: «нет связи» — карточкой с подсказкой и повтором, остальное — той же
/// карточкой с текстом сервера.
struct AuthFormError: View {
    let message: String?
    var isOffline = false
    var retry: (() -> Void)?

    var body: some View {
        if let message {
            Group {
                if isOffline {
                    AuthNotice.offline(retry: retry)
                } else {
                    AuthNotice(kind: .error, title: message)
                }
            }
            .accessibilityIdentifier("auth.error")
            // Ошибка появляется над формой, часто вне взгляда: о ней говорят отклик и
            // VoiceOver, а не только красная карточка.
            .onAppear { Self.signal(message) }
            .onChange(of: message) { _, new in Self.signal(new) }
        }
    }

    private static func signal(_ message: String) {
        UINotificationFeedbackGenerator().notificationOccurred(.error)
        AccessibilityNotification.Announcement(message).post()
    }
}
