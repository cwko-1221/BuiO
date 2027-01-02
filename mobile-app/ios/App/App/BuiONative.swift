import SwiftUI
import UIKit
import WebKit
import Capacitor
import SafariServices
import UserNotifications

// The parts of the app that are not a web page: the start picture, messages in the phone's
// language, the touch of the phone, the daily reminder and the app's own settings.

/// Follows the language chosen for the app in iOS Settings.
func buioSay(_ chinese: String, _ english: String) -> String {
    Bundle.main.preferredLocalizations.first?.hasPrefix("en") == true ? english : chinese
}

// MARK: - Start picture

/// The same picture as LaunchScreen.storyboard, with a sign of life when the network is slow.
final class BuiOLaunchCover: UIView {
    private let spinner = UIActivityIndicatorView(style: .medium)
    private let label = UILabel()

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = UIColor(named: "LaunchPaper") ?? .white
        let mark = UIImageView(image: UIImage(named: "LaunchMark"))
        mark.contentMode = .scaleAspectFit
        spinner.color = UIColor(red: 0.043, green: 0.447, blue: 0.463, alpha: 1)
        label.text = buioSay("網絡較慢，仍在連接…", "The network is slow. Still connecting…")
        label.font = .preferredFont(forTextStyle: .subheadline)
        label.textColor = UIColor(red: 0.43, green: 0.38, blue: 0.32, alpha: 1)
        label.textAlignment = .center
        label.numberOfLines = 0
        label.alpha = 0
        for part in [mark, spinner, label] as [UIView] {
            part.translatesAutoresizingMaskIntoConstraints = false
            addSubview(part)
        }
        NSLayoutConstraint.activate([
            mark.centerXAnchor.constraint(equalTo: centerXAnchor), mark.centerYAnchor.constraint(equalTo: centerYAnchor),
            mark.widthAnchor.constraint(equalToConstant: 200), mark.heightAnchor.constraint(equalToConstant: 200),
            spinner.centerXAnchor.constraint(equalTo: centerXAnchor), spinner.topAnchor.constraint(equalTo: mark.bottomAnchor, constant: 28),
            label.centerXAnchor.constraint(equalTo: centerXAnchor), label.topAnchor.constraint(equalTo: spinner.bottomAnchor, constant: 14),
            label.widthAnchor.constraint(lessThanOrEqualTo: widthAnchor, constant: -48)
        ])
        perform(#selector(showSpinner), with: nil, afterDelay: 1.2)
        perform(#selector(showLabel), with: nil, afterDelay: 7)
    }

    @objc private func showSpinner() { spinner.startAnimating() }
    @objc private func showLabel() {
        UIView.animate(withDuration: 0.3) { self.label.alpha = 1 }
        UIAccessibility.post(notification: .announcement, argument: label.text)
    }

    required init?(coder: NSCoder) { fatalError("BuiOLaunchCover is made in code") }

    func finish() {
        NSObject.cancelPreviousPerformRequests(withTarget: self)
        UIView.animate(withDuration: 0.25, animations: { self.alpha = 0 }, completion: { _ in self.removeFromSuperview() })
    }
}

// MARK: - Windows, questions and the camera

/// Stands in front of Capacitor's own delegate, which sends every new window to Safari (where the
/// pupil is not signed in), asks in English and gives the camera to any page.
final class BuiODialogs: NSObject, WKUIDelegate {
    /// WebKit stops the app when a page's question is dropped without an answer, or answered twice.
    private final class Answer<Value> {
        private var reply: ((Value) -> Void)?
        init(_ reply: @escaping (Value) -> Void) { self.reply = reply }
        func give(_ value: Value) {
            let reply = self.reply
            self.reply = nil
            reply?(value)
        }
    }

    weak var owner: BuiOViewController?
    let original: WKUIDelegate
    private var decline: (() -> Void)?
    init(owner: BuiOViewController, original: WKUIDelegate) { self.owner = owner; self.original = original }
    override func responds(to selector: Selector!) -> Bool { super.responds(to: selector) || original.responds(to: selector) }
    override func forwardingTarget(for selector: Selector!) -> Any? {
        original.responds(to: selector) ? original : super.forwardingTarget(for: selector)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let url = navigationAction.request.url else { return nil }
        if owner?.isPlatform(url) == true {
            webView.load(navigationAction.request)
        } else if url.scheme == "blob" {
            owner?.saveFile(navigationAction.request)
        } else if ["https", "http", "mailto", "tel"].contains(url.scheme ?? "") {
            UIApplication.shared.open(url)
        }
        return nil
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        // iOS has already asked the person, in the words of Info.plist.
        decisionHandler(owner?.isPlatform(origin) == true ? .grant : .deny)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let answer = Answer<Void> { completionHandler() }
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: buioSay("知道了", "OK"), style: .default) { _ in answer.give(()) })
        show(alert) { answer.give(()) }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let answer = Answer<Bool>(completionHandler)
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: buioSay("取消", "Cancel"), style: .cancel) { _ in answer.give(false) })
        alert.addAction(UIAlertAction(title: buioSay("確定", "OK"), style: .default) { _ in answer.give(true) })
        show(alert) { answer.give(false) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        // Capacitor passes some of its own calls through this panel, as JSON.
        if prompt.hasPrefix("{") {
            original.webView?(webView, runJavaScriptTextInputPanelWithPrompt: prompt, defaultText: defaultText, initiatedByFrame: frame, completionHandler: completionHandler)
            return
        }
        let answer = Answer<String?>(completionHandler)
        let alert = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        alert.addTextField { $0.text = defaultText }
        alert.addAction(UIAlertAction(title: buioSay("取消", "Cancel"), style: .cancel) { _ in answer.give(nil) })
        alert.addAction(UIAlertAction(title: buioSay("確定", "OK"), style: .default) { [weak alert] _ in answer.give(alert?.textFields?.first?.text ?? "") })
        show(alert) { answer.give(nil) }
    }

    /// Answers "no" for the question on the screen, before something other than its buttons closes it.
    func answerOpen() {
        let waiting = decline
        decline = nil
        waiting?()
    }

    /// The page waits for an answer, so one is always given.
    private func show(_ alert: UIAlertController, otherwise: @escaping () -> Void) {
        answerOpen() // already answered by its button: this then does nothing
        guard let owner = owner, owner.viewIfLoaded?.window != nil else { otherwise(); return }
        var top: UIViewController = owner
        while let next = top.presentedViewController, !next.isBeingDismissed { top = next }
        if top is UIAlertController { otherwise(); return }
        decline = otherwise
        top.present(alert, animated: true)
    }
}

// MARK: - What a page may ask of the phone

/// Haptics, printing, the settings sheet and the answers to the question about AI services. Only the
/// platform's own pages are heard, and nothing about the pupil is handed over.
final class BuiONativeHandler: NSObject, WKScriptMessageHandler {
    weak var owner: BuiOViewController?
    init(owner: BuiOViewController) { self.owner = owner }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        // The page for "no connection" comes with the app; it may only use the touch and its own practice.
        let origin = message.frameInfo.securityOrigin, local = origin.protocol == "capacitor" && origin.host == "localhost"
        guard message.frameInfo.isMainFrame, let owner = owner, local || owner.isPlatform(message.frameInfo.securityOrigin),
              let body = message.body as? [String: Any] else { return }
        if let kind = body["haptic"] as? String { BuiOHaptics.play(kind) }
        if let action = body["store"] as? String, let name = body["name"] as? String { BuiOPracticeStore.answer(action, name, body, in: message.webView) }
        if local { return }
        if let shell = body["shell"] as? [String: Any], let url = message.webView?.url,
           owner.isPlatform(url), url.path == "/" { owner.nativeShell.update(shell) }
        if let title = body["print"] as? String { owner.printPage(title) }
        if body["open"] as? String == "settings" { BuiOSettingsController.show(over: owner) }
        if let action = body["consent"] as? String, let key = body["key"] as? String, !key.isEmpty, key.count <= 160 {
            if action == "give" { BuiOConsents.give(key) }
            if action == "read", let number = body["id"] as? Int {
                message.webView?.evaluateJavaScript("window.BuiOAnswer?.(\(number),\(BuiOConsents.has(key)))")
            }
        }
    }
}

@MainActor enum BuiOHaptics {
    private static let selection = UISelectionFeedbackGenerator()
    private static let result = UINotificationFeedbackGenerator()

    static func play(_ kind: String) {
        switch kind {
        case "success": result.notificationOccurred(.success)
        case "warning": result.notificationOccurred(.warning)
        case "error": result.notificationOccurred(.error)
        default: selection.selectionChanged()
        }
    }
}

/// Who has agreed to the use of AI services, kept on this device only.
enum BuiOConsents {
    private static let name = "buioServiceConsents"
    private static var all: [String] { UserDefaults.standard.stringArray(forKey: name) ?? [] }
    static var isEmpty: Bool { all.isEmpty }
    static func has(_ key: String) -> Bool { all.contains(key) }
    static func give(_ key: String) { if !has(key) { UserDefaults.standard.set(Array((all + [key]).suffix(400)), forKey: name) } }
    static func withdrawAll() { UserDefaults.standard.removeObject(forKey: name) }
}

// MARK: - Practice without a network

/// Two private files for web/practice.js: what the pupil can do offline, and what was done and not sent yet.
/// Only text goes in and out, and every message gets an answer: a full disk must not look like saved work. Not in the device's backup, and unreadable before the first unlock.
@MainActor enum BuiOPracticeStore {
    private static let names = ["lists", "results"]

    private static func file(_ name: String) -> URL? {
        guard names.contains(name),
              let folder = try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true) else { return nil }
        return folder.appendingPathComponent("offline-" + name + ".json")
    }

    static func answer(_ action: String, _ name: String, _ body: [String: Any], in webView: WKWebView?) {
        guard let number = body["id"] as? Int else { return }
        var literal = "null"
        if action == "write" {
            literal = write(name, body["text"] as? String) ? "true" : "false"
        } else if action == "read", let place = file(name) {
            // A file that is there but cannot be read is no empty file: null, and the page changes nothing.
            var text: String? = ""
            if FileManager.default.fileExists(atPath: place.path) { text = try? String(contentsOf: place, encoding: .utf8) }
            // As a JSON string, so that nothing in the file can be read as code.
            if let text = text, let quoted = try? JSONEncoder().encode(text), let string = String(data: quoted, encoding: .utf8) { literal = string }
        }
        webView?.evaluateJavaScript("window.BuiOStored?.(\(number),\(literal))")
    }

    /// True when the file is as the page wants it, on the disk.
    private static func write(_ name: String, _ text: String?) -> Bool {
        guard let text = text, text.utf8.count <= 4_000_000, var place = file(name) else { return false }
        do {
            if text.isEmpty {
                if FileManager.default.fileExists(atPath: place.path) { try FileManager.default.removeItem(at: place) }
                return true
            }
            try Data(text.utf8).write(to: place, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        } catch { return false }
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? place.setResourceValues(values)
        return true
    }
}

// MARK: - Daily reminder

/// A reminder made by the phone itself on school days. No server and no push service is involved.
enum BuiOReminder {
    private static let hourKey = "buioReminderHour", minuteKey = "buioReminderMinute", onKey = "buioReminderOn"
    private static let identifiers = (2...6).map { "buio-homework-\($0)" } // Monday to Friday

    static var isOn: Bool { UserDefaults.standard.bool(forKey: onKey) }
    static var time: DateComponents {
        let store = UserDefaults.standard
        guard store.object(forKey: hourKey) != nil else { return DateComponents(hour: 17, minute: 0) }
        return DateComponents(hour: store.integer(forKey: hourKey), minute: store.integer(forKey: minuteKey))
    }

    static func set(time: DateComponents) {
        UserDefaults.standard.set(time.hour ?? 17, forKey: hourKey)
        UserDefaults.standard.set(time.minute ?? 0, forKey: minuteKey)
        if isOn { schedule() }
    }

    static func turnOff() {
        UserDefaults.standard.set(false, forKey: onKey)
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: identifiers)
    }

    /// Asks for permission the first time. The answer comes back on the main queue.
    static func turnOn(done: @escaping (Bool) -> Void) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { allowed, _ in
            DispatchQueue.main.async {
                UserDefaults.standard.set(allowed, forKey: onKey)
                if allowed { schedule() }
                done(allowed)
            }
        }
    }

    private static func schedule() {
        let center = UNUserNotificationCenter.current(), content = UNMutableNotificationContent()
        center.removePendingNotificationRequests(withIdentifiers: identifiers)
        content.title = buioSay("今天的功課", "Today’s homework")
        content.body = buioSay("看看有沒有新的功課和練習。", "See whether there is new homework or practice.")
        content.sound = .default
        for (index, identifier) in identifiers.enumerated() {
            var date = time
            date.weekday = index + 2
            center.add(UNNotificationRequest(identifier: identifier, content: content,
                trigger: UNCalendarNotificationTrigger(dateMatching: date, repeats: true)))
        }
    }
}

// MARK: - The app's own settings

final class BuiOSettingsController: UITableViewController {
    private enum Row { case reminder, time, privacy, support, consent, system, version }
    private weak var host: BuiOViewController?
    private let toggle = UISwitch()
    private let picker = UIDatePicker()

    private struct Part { var title: String?; var footer: String?; var rows: [Row] }
    private var sections: [Part] {
        var reminder = Part(title: buioSay("提示", "Reminder"), footer: nil, rows: [.reminder])
        reminder.footer = buioSay("逢星期一至五，由這部裝置自己提示。", "Monday to Friday, made by this device itself.")
        if BuiOReminder.isOn { reminder.rows.append(.time) }
        var help = Part(title: buioSay("私隱及支援", "Privacy and help"), footer: nil, rows: [.privacy, .support])
        if !BuiOConsents.isEmpty {
            help.rows.append(.consent)
            help.footer = buioSay("收回後，再使用 AI 或朗讀評分時會重新詢問。", "After this, the app asks again before AI or reading scores are used.")
        }
        var phone = Part(title: nil, footer: nil, rows: [.system, .version])
        phone.footer = buioSay("鏡頭、麥克風、通知和 App 語言。", "Camera, microphone, notifications and the app’s language.")
        return [reminder, help, phone]
    }

    static func show(over host: BuiOViewController) {
        guard host.presentedViewController == nil else { return }
        let settings = BuiOSettingsController(style: .insetGrouped)
        settings.host = host
        let navigation = UINavigationController(rootViewController: settings)
        navigation.modalPresentationStyle = .formSheet
        if let sheet = navigation.sheetPresentationController {
            sheet.detents = [.medium(), .large()]
            sheet.prefersGrabberVisible = true
        }
        host.present(navigation, animated: true)
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        title = buioSay("App 設定", "App settings")
        view.tintColor = UIColor(red: 0.043, green: 0.447, blue: 0.463, alpha: 1)
        navigationItem.rightBarButtonItem = UIBarButtonItem(barButtonSystemItem: .done, target: self, action: #selector(finish))
        toggle.isOn = BuiOReminder.isOn
        toggle.onTintColor = view.tintColor
        toggle.addTarget(self, action: #selector(reminderChanged), for: .valueChanged)
        picker.datePickerMode = .time
        picker.preferredDatePickerStyle = .compact
        picker.date = Calendar.current.date(from: BuiOReminder.time) ?? Date()
        picker.addTarget(self, action: #selector(timeChanged), for: .valueChanged)
    }

    @objc private func finish() { dismiss(animated: true) }

    @objc private func timeChanged() {
        BuiOReminder.set(time: Calendar.current.dateComponents([.hour, .minute], from: picker.date))
    }

    @objc private func reminderChanged() {
        guard toggle.isOn else { BuiOReminder.turnOff(); tableView.reloadData(); return }
        BuiOReminder.turnOn { [weak self] allowed in
            guard let self = self else { return }
            self.toggle.setOn(allowed, animated: true)
            self.tableView.reloadData()
            if allowed { return }
            let alert = UIAlertController(title: buioSay("未開啟通知", "Notifications are off"),
                message: buioSay("請在 iOS 設定中准許這個 App 傳送通知。", "Please allow notifications for this app in iOS Settings."), preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: buioSay("取消", "Cancel"), style: .cancel))
            alert.addAction(UIAlertAction(title: buioSay("前往設定", "Open Settings"), style: .default) { _ in Self.openSystemSettings() })
            self.present(alert, animated: true)
        }
    }

    private static func openSystemSettings() {
        if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
    }

    override func numberOfSections(in tableView: UITableView) -> Int { sections.count }
    override func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { sections[section].rows.count }
    override func tableView(_ tableView: UITableView, titleForHeaderInSection section: Int) -> String? { sections[section].title }
    override func tableView(_ tableView: UITableView, titleForFooterInSection section: Int) -> String? { sections[section].footer }

    override func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = UITableViewCell(style: .value1, reuseIdentifier: nil)
        var content = UIListContentConfiguration.valueCell()
        switch sections[indexPath.section].rows[indexPath.row] {
        case .reminder:
            content.text = buioSay("提示我做功課", "Remind me about homework")
            cell.accessoryView = toggle
            cell.selectionStyle = .none
            toggle.accessibilityLabel = content.text
        case .time:
            content.text = buioSay("時間", "Time")
            picker.sizeToFit()
            cell.accessoryView = picker
            cell.selectionStyle = .none
            picker.accessibilityLabel = content.text
        case .privacy:
            content.text = buioSay("私隱政策", "Privacy policy")
            cell.accessoryType = .disclosureIndicator
        case .support:
            content.text = buioSay("支援", "Support")
            cell.accessoryType = .disclosureIndicator
        case .consent:
            content.text = buioSay("收回 AI 及語音服務同意", "Withdraw consent for AI and speech services")
            content.textProperties.color = .systemRed
        case .system:
            content.text = buioSay("權限及語言", "Permissions and language")
            cell.accessoryType = .disclosureIndicator
        case .version:
            let info = Bundle.main.infoDictionary
            content.text = buioSay("版本", "Version")
            content.secondaryText = "\(info?["CFBundleShortVersionString"] as? String ?? "") (\(info?["CFBundleVersion"] as? String ?? ""))"
            cell.selectionStyle = .none
        }
        cell.contentConfiguration = content
        return cell
    }

    override func tableView(_ tableView: UITableView, didSelectRowAt indexPath: IndexPath) {
        tableView.deselectRow(at: indexPath, animated: true)
        switch sections[indexPath.section].rows[indexPath.row] {
        case .privacy: read("/privacy")
        case .support: read("/support")
        case .system: Self.openSystemSettings()
        case .consent:
            let alert = UIAlertController(title: buioSay("收回同意？", "Withdraw consent?"),
                message: buioSay("這部裝置上所有帳戶的同意都會收回。", "This applies to every account used on this device."), preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: buioSay("取消", "Cancel"), style: .cancel))
            alert.addAction(UIAlertAction(title: buioSay("收回", "Withdraw"), style: .destructive) { [weak self] _ in
                BuiOConsents.withdrawAll()
                self?.tableView.reloadData()
                // The page that is open asks again before it can be used.
                self?.host?.openPage("/")
            })
            present(alert, animated: true)
        case .reminder, .time, .version: break
        }
    }

    private func read(_ path: String) {
        guard let base = host?.bridge?.config.serverURL, let url = URL(string: path, relativeTo: base)?.absoluteURL,
              ["http", "https"].contains(url.scheme ?? "") else { return }
        let page = SFSafariViewController(url: url)
        page.preferredControlTintColor = view.tintColor
        present(page, animated: true)
    }
}

// MARK: - Root navigation. No account secrets or module permissions are persisted here.

private struct ShellItem: Identifiable, Decodable {
    let id, title, icon: String
    let badge: Int
    let tab: Bool
    var symbol: String {
        ["home":"house.fill", "people":"person.2.fill", "grid":"square.grid.2x2.fill",
         "gear":"gearshape.fill", "chat":"bubble.left.fill", "book":"book.fill",
         "pencil":"pencil", "game":"gamecontroller.fill", "star":"star.fill"][icon] ?? "square.grid.2x2"
    }
}

private struct ShellPage: Decodable {
    let mode: String
    let english, busy: Bool?
    let error, active, name: String?
    let items: [ShellItem]?
}

final class BuiOShellHost {
    private weak var owner: BuiOViewController?
    private var host: UIHostingController<ShellScreen>?
    private var mode = ""
    init(owner: BuiOViewController) { self.owner = owner }

    func dismiss() {
        host?.willMove(toParent: nil)
        host?.view.removeFromSuperview()
        host?.removeFromParent()
        host = nil
        mode = ""
        owner?.webView?.accessibilityElementsHidden = false
    }

    func update(_ dict: [String: Any]) {
        guard let owner = owner, let web = owner.webView,
              let data = try? JSONSerialization.data(withJSONObject: dict),
              let page = try? JSONDecoder().decode(ShellPage.self, from: data),
              ["login", "home", "tabs"].contains(page.mode) else { dismiss(); return }
        let content = ShellScreen(page: page, canDemo: owner.isPlatform(URL(string: "https://" + BuiOViewController.demoHost + "/")!), demo: web.url?.host == BuiOViewController.demoHost) { [weak self] action, value, password in
            self?.send(action, value, password)
        }
        if mode == page.mode, let host = host { host.rootView = content; return }
        dismiss()
        mode = page.mode
        let controller = UIHostingController(rootView: content)
        host = controller
        owner.addChild(controller)
        let overlay = controller.view!
        overlay.translatesAutoresizingMaskIntoConstraints = false
        owner.view.insertSubview(overlay, aboveSubview: web)
        let top = page.mode == "tabs"
            ? overlay.topAnchor.constraint(equalTo: owner.view.safeAreaLayoutGuide.bottomAnchor, constant: -58)
            : overlay.topAnchor.constraint(equalTo: owner.view.topAnchor)
        NSLayoutConstraint.activate([top, overlay.bottomAnchor.constraint(equalTo: owner.view.bottomAnchor),
            overlay.leadingAnchor.constraint(equalTo: owner.view.leadingAnchor),
            overlay.trailingAnchor.constraint(equalTo: owner.view.trailingAnchor)])
        controller.didMove(toParent: owner)
        web.accessibilityElementsHidden = page.mode != "tabs"
    }

    private func send(_ action: String, _ value: String, _ password: String) {
        guard let owner = owner, let web = owner.webView, let url = web.url,
              owner.isPlatform(url), url.path == "/", let address = URLComponents(url: url, resolvingAgainstBaseURL: false),
              let scheme = address.scheme, let hostName = address.host else { dismiss(); return }
        let origin = scheme + "://" + hostName + (address.port.map { ":" + String($0) } ?? "")
        // Switch schools in native code, without handing either page credentials.
        if action == "demo" || action == "school" {
            let destination = action == "demo" ? URL(string: "https://"+BuiOViewController.demoHost+"/") : owner.bridge?.config.serverURL
            guard let destination = destination, owner.isPlatform(destination) else { return }
            dismiss()
            web.load(URLRequest(url: destination))
            return
        }
        if action == "web" { dismiss() }
        web.callAsyncJavaScript("""
            if (location.origin !== expected || location.pathname !== '/' || !window.BuiOShellAction) return false;
            window.BuiOShellAction(action, value, secret);
            return true;
            """, arguments: ["expected": origin, "action": action, "value": value, "secret": password],
            in: nil, in: .page) { [weak self] result in
                guard case .success(let success) = result, success as? Bool == true else { self?.dismiss(); return }
            }
    }
}

private struct ShellScreen: View {
    let page: ShellPage
    let canDemo: Bool
    let demo: Bool
    let send: (String, String, String) -> Void
    @State private var warming = false
    @State private var unavailable = false
    @State private var account = ""
    @State private var password = ""
    private var items: [ShellItem] { page.items ?? [] }
    private let ocean = Color(red: 0.02, green: 0.39, blue: 0.40)
    private func say(_ zh: String, _ en: String) -> String { page.english == true ? en : zh }
    private func login() {
        guard !account.isEmpty, !password.isEmpty, page.busy != true else { return }
        let id = account.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
        if canDemo && !demo && ["REVIEW-TEACHER", "REVIEW-PUPIL"].contains(id) {
            account = ""
            warming = true
        } else {
            send("login", account, password)
        }
        password = ""
    }
    @MainActor private func waitForDemo() async {
        unavailable = false
        let url = URL(string: "https://" + BuiOViewController.demoHost + "/health/live")!
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
        request.httpShouldHandleCookies = false
        let session = URLSession(configuration: .ephemeral)
        defer { session.invalidateAndCancel() }
        let deadline = Date().addingTimeInterval(95)
        while Date() < deadline && !Task.isCancelled && warming {
            if let (data, response) = try? await session.data(for: request),
               response.url == url, (response as? HTTPURLResponse)?.statusCode == 200,
               let result = try? JSONDecoder().decode([String:String].self, from: data),
               result["status"] == "ok" {
                guard warming && !Task.isCancelled else { return }
                warming = false
                send("demo", "", "")
                return
            }
            try? await Task.sleep(nanoseconds: 3_000_000_000)
        }
        if !Task.isCancelled && warming { warming = false; unavailable = true }
    }
    private var signIn: some View {
        VStack(alignment: .leading, spacing: 18) {
            Image(systemName: "books.vertical.fill").font(.system(size: 44)).foregroundColor(ocean)
            Text(say("杯澳學習平台", "BuiO Learning")).font(.largeTitle.bold())
            if warming {
                ProgressView(say("正在啟動示範學校，可能要等約一分鐘。", "Starting demo school. This may take a minute."))
                    .task { await waitForDemo() }
                Button(say("取消", "Cancel")) { warming = false }.frame(minHeight: 44)
            } else {
                if unavailable {
                    Text(say("示範學校暫時未能連線，請重試。", "Demo school unavailable. Please try again.")).foregroundColor(.red)
                }
                if canDemo {
                    Button(demo ? say("示範學校 · 回到正式站", "Demo school · Return to school") : say("進入示範學校", "Open demo school")) {
                        account = ""
                        password = ""
                        if demo { send("school", "", "") } else { warming = true }
                    }.frame(minHeight: 44).disabled(page.busy == true)
                }
                if demo {
                    Picker(say("示範帳戶", "Demo account"), selection: $account) {
                        Text(say("教師", "Teacher")).tag("REVIEW-TEACHER")
                        Text(say("學生", "Student")).tag("REVIEW-PUPIL")
                    }.pickerStyle(.segmented).onAppear { account = "REVIEW-TEACHER" }
                } else {
                    TextField(say("學號或教師號", "Student or teacher ID"), text: $account)
                        .textContentType(.username).textInputAutocapitalization(.characters).disableAutocorrection(true)
                        .padding().background(.background, in: RoundedRectangle(cornerRadius: 14))
                }
                SecureField(say("密碼", "Password"), text: $password).textContentType(.password)
                    .submitLabel(.go).onSubmit(login).padding().background(.background, in: RoundedRectangle(cornerRadius: 14))
                if let error = page.error, !error.isEmpty { Text(error).foregroundColor(.red) }
                Button(action: login) {
                    Text(page.busy == true ? say("登入中…", "Signing in…") : say("登入", "Sign in"))
                        .font(.headline).frame(maxWidth: .infinity, minHeight: 44)
                }.buttonStyle(.borderedProminent).disabled(account.isEmpty || password.isEmpty || page.busy == true)
                Button(say("語言、私隱及登入協助", "Language, privacy and sign-in help")) { send("web", "", "") }
                    .frame(minHeight: 44)
            }
        }.frame(maxWidth: 430).padding(.top, 38)
    }
    private var dashboard: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text(say("你好，", "Hello, ") + (page.name ?? "")).font(.largeTitle.bold())
            Button { send("web", "", "") } label: {
                Label(say("查看今日課堂和功課詳情", "Today's lessons and homework"), systemImage: "calendar")
                    .frame(maxWidth: .infinity, minHeight: 48)
            }.buttonStyle(.borderedProminent)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 144), spacing: 12)], spacing: 12) {
                ForEach(items.filter { !$0.tab }) { item in
                    Button { send("open", item.id, "") } label: {
                        VStack(alignment: .leading, spacing: 12) {
                            HStack {
                                Image(systemName: item.symbol).font(.title2)
                                Spacer()
                                if item.badge > 0 { Text(String(item.badge)).font(.headline).foregroundColor(.orange) }
                            }
                            Text(item.title).font(.headline).multilineTextAlignment(.leading)
                        }.padding().frame(maxWidth: .infinity, minHeight: 104, alignment: .leading)
                            .background(.background, in: RoundedRectangle(cornerRadius: 18))
                    }
                }
            }
        }.frame(maxWidth: 920)
    }
    var body: some View {
        VStack(spacing: 0) {
            if page.mode != "tabs" {
                ScrollView {
                    Group { if page.mode == "login" { signIn } else { dashboard } }
                        .padding(20).frame(maxWidth: .infinity)
                }.background(Color(uiColor: .secondarySystemBackground))
            }
            if page.mode != "login" {
                Divider()
                HStack(spacing: 0) {
                    ForEach(items.filter { $0.tab }) { item in
                        Button { send("open", item.id, "") } label: {
                            VStack(spacing: 3) {
                                Image(systemName: item.symbol).font(.headline)
                                Text(item.title).font(.caption).lineLimit(1).minimumScaleFactor(0.75)
                            }.frame(maxWidth: .infinity, minHeight: 50)
                        }.foregroundColor(page.active == item.id ? ocean : .secondary)
                         .accessibilityAddTraits(page.active == item.id ? .isSelected : [])
                    }
                }.frame(height: 57).background(.background)
            }
        }.tint(ocean)
    }
}
