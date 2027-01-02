import UIKit
import Capacitor
import WebKit

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        return true
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}

// Keep the native additions small: no token extraction, request rewriting,
// custom cookie stores or changes to the game's simulation/network timing.
@objc(BuiOViewController)
class BuiOViewController: CAPBridgeViewController {
    lazy var nativeShell = BuiOShellHost(owner: self)
    private var keyboardBottom: NSLayoutConstraint?
    // What the page asks for (web/presentation.js). A phone stays upright unless a play
    // screen says otherwise; an iPad is never turned for the pupil.
    private enum Position { case upright, any, sideways }
    private var position = Position.upright
    private var immersive = false
    private var isPhone: Bool { UIDevice.current.userInterfaceIdiom == .phone }
    private var lastInsets = ""
    private var lastOrientationLock = false
    private var downloadDelegate: BuiODownloadDelegate?
    private var pendingExports: [URL] = []
    private var exportPresentationPending = false
    private var sharedFile: URL?
    private var dialogs: BuiODialogs?
    private var cover: BuiOLaunchCover?
    private var triedAddresses: Set<String> = []
    private static let paper = UIColor(red: 1, green: 253 / 255, blue: 248 / 255, alpha: 1)

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let webView = webView else { return }

        // Paint edge to edge. Each module places its controls within CSS safe
        // areas; the native host must not create white strips around the page.
        let container = UIView(frame: webView.frame)
        container.backgroundColor = Self.paper
        view = container
        webView.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(webView)
        let bottom = webView.bottomAnchor.constraint(equalTo: container.bottomAnchor)
        keyboardBottom = bottom
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: container.topAnchor),
            webView.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: container.trailingAnchor), bottom
        ])
        webView.isOpaque = false
        webView.scrollView.showsVerticalScrollIndicator = false
        webView.scrollView.showsHorizontalScrollIndicator = false
        webView.allowsBackForwardNavigationGestures = true
        webView.allowsLinkPreview = false
        NotificationCenter.default.addObserver(self, selector: #selector(keyboardFrameChanged(_:)),
            name: UIResponder.keyboardWillChangeFrameNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(resumeExports),
            name: UIApplication.didBecomeActiveNotification, object: nil)
        let controller = webView.configuration.userContentController
        controller.add(BuiOLayoutHandler(owner: self), name: "buioLayout")
        controller.add(BuiONativeHandler(owner: self), name: "buioNative")
        if let original = webView.navigationDelegate {
            let downloads = BuiODownloadDelegate(owner: self, original: original)
            downloadDelegate = downloads
            webView.navigationDelegate = downloads
        }
        if let original = webView.uiDelegate {
            let panels = BuiODialogs(owner: self, original: original)
            dialogs = panels
            webView.uiDelegate = panels
        }

        // Capacitor replaces the configuration's userContentController when
        // creating its bridge. Install our script on the final controller,
        // before viewDidLoad starts the first navigation.
        if let url = Bundle.main.url(forResource: "runtime", withExtension: "js", subdirectory: "public"),
           let source = try? String(contentsOf: url, encoding: .utf8) {
            webView.configuration.userContentController.addUserScript(WKUserScript(
                source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }

        // The start picture stays until the first page can be seen, so that no blank page shows.
        let cover = BuiOLaunchCover(frame: container.bounds)
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        container.addSubview(cover)
        self.cover = cover
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        startWatchdog()
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    /// Closes whatever lies over the page before another page is opened from the Home Screen.
    /// The page's own question is answered first, and a file being shared is let go.
    func closePanels() {
        dialogs?.answerOpen()
        if let share = presentedViewController as? UIActivityViewController { share.completionWithItemsHandler = nil }
        exportPresentationPending = false
        if let file = sharedFile { try? FileManager.default.removeItem(at: file.deletingLastPathComponent()) }
        sharedFile = nil
        UIPrintInteractionController.shared.dismiss(animated: false)
        if presentedViewController != nil { dismiss(animated: false) { [weak self] in self?.presentNextExport() } }
    }

    // MARK: - Opening pages, and what to do without a connection

    /// Opens a page of the platform: from the Home Screen's quick actions and the page for no connection.
    func openPage(_ path: String) {
        guard path.hasPrefix("/"), !path.hasPrefix("//"), let webView = webView, let server = bridge?.config.serverURL else { return }
        let current = webView.url.flatMap { isPlatform($0) ? $0 : nil } ?? server
        guard let url = URL(string: path, relativeTo: current)?.absoluteURL, isPlatform(url) else { return }
        webView.load(URLRequest(url: url))
    }

    /// The platform has two addresses on two networks. When one does not answer, the same page is
    /// opened at the other; when neither does, the app shows its own page with a way back.
    fileprivate func recover(from error: Error) -> Bool {
        let problem = error as NSError
        guard problem.domain == NSURLErrorDomain, let webView = webView, let server = bridge?.config.serverURL else { return false }
        let failed = (problem.userInfo[NSURLErrorFailingURLErrorKey] as? URL) ?? webView.url ?? server
        guard isPlatform(failed), let host = failed.host else { return false }
        triedAddresses.insert(host)
        // The review site stands alone: its pages are not at the school's addresses.
        if platformHosts.contains(host), problem.code != NSURLErrorNotConnectedToInternet, let next = platformHosts.first(where: { !triedAddresses.contains($0) }),
           var parts = URLComponents(url: failed, resolvingAgainstBaseURL: true) {
            parts.host = next
            if let url = parts.url {
                webView.load(URLRequest(url: url))
                startWatchdog()
                return true
            }
        }
        showOffline(instead: failed)
        return true
    }

    private func showOffline(instead page: URL) {
        triedAddresses.removeAll()
        stopWatchdog()
        present(position: .upright, immersive: false, light: false, background: Self.paper, awake: false)
        webView?.allowsBackForwardNavigationGestures = true
        guard let offline = bridge?.config.errorPathURL, var parts = URLComponents(url: offline, resolvingAgainstBaseURL: false) else { return }
        // The page that was wanted travels in the fragment; offline.js accepts only a path.
        parts.fragment = page.path.isEmpty ? "/" : page.path + (page.query.map { "?" + $0 } ?? "")
        if let url = parts.url { webView?.load(URLRequest(url: url)) }
    }

    /// A phone on a weak network can wait a minute before iOS gives up. Do not leave a pupil looking at a picture.
    private func startWatchdog() {
        stopWatchdog()
        #if DEBUG
        if bridge?.config.serverURL.host == "127.0.0.1" { return }
        #endif
        perform(#selector(waitedTooLong), with: nil, afterDelay: 20)
    }

    @objc private func waitedTooLong() {
        guard let webView = webView else { return }
        let wanted = webView.url ?? bridge?.config.serverURL
        webView.stopLoading()
        var details: [String: Any] = [:]
        if let wanted = wanted { details[NSURLErrorFailingURLErrorKey] = wanted }
        _ = recover(from: NSError(domain: NSURLErrorDomain, code: NSURLErrorTimedOut, userInfo: details))
    }

    private func stopWatchdog() { NSObject.cancelPreviousPerformRequests(withTarget: self, selector: #selector(waitedTooLong), object: nil) }

    /// Something of the page has arrived.
    fileprivate func pageStarted() {
        nativeShell.dismiss()
        stopWatchdog()
        webView?.allowsBackForwardNavigationGestures = true // a new page: the page before may have switched it off
        if let url = webView?.url, isPlatform(url) { triedAddresses.removeAll() }
        // A style file that never arrives must not keep the start picture for ever.
        if cover != nil { perform(#selector(pageReady), with: nil, afterDelay: 10) }
    }

    @objc fileprivate func pageReady() {
        NSObject.cancelPreviousPerformRequests(withTarget: self, selector: #selector(pageReady), object: nil)
        guard let cover = cover else { return }
        self.cover = nil
        cover.finish()
    }

    // The school's own addresses. One takes over when another does not answer.
    private var platformHosts: [String] {
        guard let config = bridge?.config, let first = config.serverURL.host else { return [] }
        return [first] + ["app.buioplatform.com", "app2.buioplatform.com"].filter { $0 != first && config.shouldAllowNavigation(to: $0) }
    }

    // Also trusted: the demonstration school for App Review, which has its own data.
    static let demoHost = "buio-review.onrender.com"
    private var trustedHosts: [String] {
        platformHosts + [Self.demoHost].filter { bridge?.config.shouldAllowNavigation(to: $0) == true }
    }

    @objc private func keyboardFrameChanged(_ notification: Notification) {
        guard let frame = notification.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect else { return }
        let local = view.convert(frame, from: nil)
        // A floating iPad keyboard should not collapse the entire canvas.
        let docked = local.width >= view.bounds.width * 0.8 && local.maxY >= view.bounds.maxY
        keyboardBottom?.constant = docked ? -max(0, view.bounds.maxY - local.minY) : 0
        let duration = notification.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double ?? 0.25
        UIView.animate(withDuration: duration) { self.view.layoutIfNeeded() }
    }

    fileprivate func applyLayout(_ message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,
              let url = message.frameInfo.request.url, let expected = bridge?.config.serverURL, isPlatform(url),
              let body = message.body as? [String: Any] else { return }
        #if DEBUG
        if expected.host == "127.0.0.1", body["dismissFixtureExport"] as? Bool == true,
           let activity = presentedViewController as? UIActivityViewController {
            activity.completionWithItemsHandler?(nil, false, nil, nil)
            return
        }
        #endif
        var background = Self.paper
        if let hex = body["background"] as? String, hex.range(of: "^#[0-9a-fA-F]{6}$", options: .regularExpression) != nil,
           let value = UInt32(hex.dropFirst(), radix: 16) {
            background = UIColor(red: CGFloat((value >> 16) & 255) / 255,
                green: CGFloat((value >> 8) & 255) / 255, blue: CGFloat(value & 255) / 255, alpha: 1)
        }
        let immersive = body["immersive"] as? Bool == true
        present(position: body["landscape"] as? Bool == true ? .sideways : (immersive ? .any : .upright), immersive: immersive,
            light: body["lightStatus"] as? Bool == true, background: background, awake: body["awake"] as? Bool == true)
        // <html data-app-stay>: a page that would lose work or leave a class (web/presentation.js).
        webView?.allowsBackForwardNavigationGestures = !immersive && body["swipeBack"] as? Bool != false
        pageReady()
        publishLayout(force: true)
    }

    private func present(position: Position, immersive: Bool, light: Bool, background: UIColor, awake: Bool) {
        self.immersive = immersive
        setStatusBarVisible(!immersive)
        setStatusBarStyle(light ? .lightContent : .darkContent)
        setNeedsUpdateOfScreenEdgesDeferringSystemGestures()
        webView?.scrollView.bounces = !immersive
        webView?.scrollView.pinchGestureRecognizer?.isEnabled = !immersive
        UIApplication.shared.isIdleTimerDisabled = awake
        view.backgroundColor = background
        webView?.backgroundColor = background
        webView?.scrollView.backgroundColor = background
        if self.position != position {
            self.position = position
            updateOrientation()
        }
    }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        guard isPhone else { return .all }
        switch position {
        case .upright: return .portrait
        case .any: return .allButUpsideDown
        case .sideways: return .landscape
        }
    }
    override var preferredInterfaceOrientationForPresentation: UIInterfaceOrientation {
        if !isPhone { return view.window?.windowScene?.interfaceOrientation ?? .portrait }
        return position == .sideways ? .landscapeRight : .portrait
    }
    @available(iOS 26.0, *)
    override var prefersInterfaceOrientationLocked: Bool { isPhone && position == .sideways && view.bounds.width > view.bounds.height }

    // A swipe near the edge during a game needs a second swipe before it leaves the app.
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { immersive ? .all : [] }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        updateOrientation()
        presentNextExport()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        if #available(iOS 26.0, *) {
            let locked = prefersInterfaceOrientationLocked
            if locked != lastOrientationLock {
                lastOrientationLock = locked
                setNeedsUpdateOfPrefersInterfaceOrientationLocked()
            }
        }
        publishLayout()
    }

    private func publishLayout(force: Bool = false) {
        guard let webView = webView else { return }
        let insets = view.safeAreaInsets
        let edges: [String: Double] = ["top": Double(insets.top), "right": Double(insets.right),
            "bottom": keyboardBottom?.constant == 0 ? Double(insets.bottom) : 0, "left": Double(insets.left)]
        guard let data = try? JSONSerialization.data(withJSONObject: edges, options: .sortedKeys),
              let json = String(data: data, encoding: .utf8) else { return }
        var script = "window.BuiOApplyInsets?.(\(json));"
        var layoutState = json
        #if DEBUG
        // Anonymous loopback CI fixture only; absent from the release app.
        if bridge?.config.serverURL.host == "127.0.0.1" {
            let values: [String: Double] = [
                "containerWidth": Double(view.bounds.width), "containerHeight": Double(view.bounds.height),
                "width": Double(webView.bounds.width), "height": Double(webView.bounds.height),
                "x": Double(webView.frame.minX), "y": Double(webView.frame.minY),
                "top": Double(insets.top), "right": Double(insets.right),
                "bottom": Double(insets.bottom), "left": Double(insets.left)
            ]
            if let data = try? JSONSerialization.data(withJSONObject: values, options: .sortedKeys), let json = String(data: data, encoding: .utf8) {
                layoutState += json
                script += "window.BuiONativeLayout=\(json);window.dispatchEvent(new Event('buio:native-layout'));"
            }
        }
        #endif
        if force || layoutState != lastInsets {
            lastInsets = layoutState
            webView.evaluateJavaScript(script)
        }
    }

    private func updateOrientation() {
        if #available(iOS 16.0, *) {
            setNeedsUpdateOfSupportedInterfaceOrientations()
            if #available(iOS 26.0, *) { setNeedsUpdateOfPrefersInterfaceOrientationLocked() }
            DispatchQueue.main.async { [weak self] in
                // This also turns a phone whose rotation lock is on.
                guard let self = self, self.isPhone, self.position != .any else { return }
                self.view.window?.windowScene?.requestGeometryUpdate(.iOS(interfaceOrientations: self.supportedInterfaceOrientations)) { error in
                    NSLog("BuiO orientation request: %@", error.localizedDescription)
                }
            }
        } else { UIViewController.attemptRotationToDeviceOrientation() }
    }

    fileprivate func permitsExportURL(_ url: URL?) -> Bool {
        guard let url = url else { return false }
        if url.scheme == "blob" {
            guard let source = URL(string: String(url.absoluteString.dropFirst("blob:".count))) else { return false }
            return isPlatform(source)
        }
        if url.scheme == "data" { return true }
        return isPlatform(url)
    }

    // app.<domain> and app2.<domain> are one site on two network paths; the
    // website changes over by itself when a connection stalls.
    func isPlatform(_ url: URL) -> Bool {
        guard let expected = bridge?.config.serverURL, let host = url.host, url.scheme == expected.scheme, url.port == expected.port else { return false }
        return trustedHosts.contains(host)
    }

    func isPlatform(_ origin: WKSecurityOrigin) -> Bool {
        guard let expected = bridge?.config.serverURL else { return false }
        let port = expected.port ?? 0
        return origin.protocol == expected.scheme && trustedHosts.contains(origin.host) && (origin.port == port || (port == 0 && origin.port == 443))
    }

    fileprivate func shareExport(_ url: URL) {
        pendingExports.append(url)
        #if DEBUG
        if bridge?.config.serverURL.host == "127.0.0.1" {
            let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
            let details: [String: Any] = ["name": url.lastPathComponent, "bytes": size]
            if let data = try? JSONSerialization.data(withJSONObject: details), let json = String(data: data, encoding: .utf8) {
                webView?.evaluateJavaScript("window.BuiODownloads=window.BuiODownloads||[];window.BuiODownloads.push(\(json));window.BuiODownloadReady=true;window.dispatchEvent(new Event('buio:native-layout'));")
            }
        }
        #endif
        presentNextExport()
    }

    private func presentNextExport() {
        guard !exportPresentationPending, presentedViewController == nil, !pendingExports.isEmpty,
              viewIfLoaded?.window?.windowScene?.activationState == .foregroundActive else { return }
        exportPresentationPending = true
        let url = pendingExports.removeFirst()
        sharedFile = url
        let share = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        if let popover = share.popoverPresentationController {
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        share.completionWithItemsHandler = { [weak self, weak share] _, _, _, _ in
            try? FileManager.default.removeItem(at: url.deletingLastPathComponent())
            let advance: () -> Void = { [weak self] in
                self?.exportPresentationPending = false
                self?.sharedFile = nil
                self?.presentNextExport()
            }
            if let share = share, share.presentingViewController != nil {
                if share.isBeingDismissed, let transition = share.transitionCoordinator,
                   transition.animate(alongsideTransition: nil, completion: { _ in DispatchQueue.main.async(execute: advance) }) { return }
                share.dismiss(animated: true, completion: advance)
            } else { DispatchQueue.main.async(execute: advance) }
        }
        present(share, animated: true) { [weak self] in
            #if DEBUG
            if self?.bridge?.config.serverURL.host == "127.0.0.1" {
                self?.webView?.evaluateJavaScript("window.BuiOSharePresented=true;window.BuiOShareCount=(window.BuiOShareCount||0)+1;window.dispatchEvent(new Event('buio:native-layout'));")
            }
            #endif
        }
    }

    /// window.print() of a page (web/runtime.js). WebKit lays the page out again with its print styles.
    func printPage(_ title: String) {
        guard let webView = webView, presentedViewController == nil else { return }
        guard UIPrintInteractionController.isPrintingAvailable else {
            let alert = UIAlertController(title: buioSay("這部裝置不能列印", "This device cannot print"), message: nil, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: buioSay("知道了", "OK"), style: .default))
            present(alert, animated: true)
            return
        }
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = title.isEmpty ? buioSay("杯澳學習平台", "BuiO Learning") : String(title.prefix(120))
        let printer = UIPrintInteractionController.shared
        printer.printInfo = info
        printer.printFormatter = webView.viewPrintFormatter()
        if isPhone {
            printer.present(animated: true, completionHandler: nil)
        } else {
            printer.present(from: CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1), in: view, animated: true, completionHandler: nil)
        }
    }

    /// A file the page made itself and opened in a new window.
    func saveFile(_ request: URLRequest) {
        guard permitsExportURL(request.url) else { return }
        webView?.startDownload(using: request) { [weak self] download in download.delegate = self?.downloadDelegate }
    }

    @objc private func resumeExports() { presentNextExport() }

    fileprivate func exportFailed() {
        guard presentedViewController == nil else { return }
        let alert = UIAlertController(title: buioSay("匯出未完成", "The file was not saved"),
            message: buioSay("請返回原來頁面再試一次。", "Please go back to the page and try again."), preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: buioSay("知道了", "OK"), style: .default))
        present(alert, animated: true)
    }

    override func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        let configuration = super.webViewConfiguration(for: instanceConfiguration)
        configuration.websiteDataStore = .default()
        configuration.allowsInlineMediaPlayback = true
        // Follow normal iOS audio rules: learning audio starts with a gesture.
        configuration.mediaTypesRequiringUserActionForPlayback = .audio
        return configuration
    }
}

private final class BuiOLayoutHandler: NSObject, WKScriptMessageHandler {
    weak var owner: BuiOViewController?
    init(owner: BuiOViewController) { self.owner = owner }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        owner?.applyLayout(message)
    }
}

// Keep Capacitor's normal navigation, authentication challenges and lifecycle
// delegate intact. Only file-download policies are handled here; WebKit keeps
// the original cookie context and streams the file directly to the sandbox.
private final class BuiODownloadDelegate: NSObject, WKNavigationDelegate, WKDownloadDelegate {
    weak var owner: BuiOViewController?
    let original: WKNavigationDelegate
    private var files: [ObjectIdentifier: URL] = [:]
    init(owner: BuiOViewController, original: WKNavigationDelegate) { self.owner = owner; self.original = original }
    override func responds(to selector: Selector!) -> Bool { super.responds(to: selector) || original.responds(to: selector) }
    override func forwardingTarget(for selector: Selector!) -> Any? {
        original.responds(to: selector) ? original : super.forwardingTarget(for: selector)
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload, owner?.permitsExportURL(action.sourceFrame.request.url) == true,
           owner?.permitsExportURL(action.request.url) == true {
            decisionHandler(.download); return
        }
        if original.responds(to: NSSelectorFromString("webView:decidePolicyForNavigationAction:decisionHandler:")) {
            original.webView?(webView, decidePolicyFor: action, decisionHandler: decisionHandler)
        } else { decisionHandler(.allow) }
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let attachment = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition")?.lowercased().contains("attachment") == true
        // A PDF or picture in place of the page would leave the pupil without a way back: offer it as a file.
        let http = response.response as? HTTPURLResponse
        let document = http?.statusCode == 200 && !["text/html", "application/xhtml+xml"].contains(response.response.mimeType ?? "text/html")
        if response.isForMainFrame, (attachment || document || !response.canShowMIMEType), owner?.permitsExportURL(response.response.url) == true {
            decisionHandler(.download); return
        }
        // The address answers but the platform behind it does not (a restart, or Cloudflare without its origin).
        if response.isForMainFrame, let status = (response.response as? HTTPURLResponse)?.statusCode,
           (502...504).contains(status) || (520...530).contains(status), let url = response.response.url, owner?.isPlatform(url) == true {
            decisionHandler(.cancel)
            DispatchQueue.main.async { [weak self] in
                _ = self?.owner?.recover(from: NSError(domain: NSURLErrorDomain, code: NSURLErrorBadServerResponse, userInfo: [NSURLErrorFailingURLErrorKey: url]))
            }
            return
        }
        if original.responds(to: NSSelectorFromString("webView:decidePolicyForNavigationResponse:decisionHandler:")) {
            original.webView?(webView, decidePolicyFor: response, decisionHandler: decisionHandler)
        } else { decisionHandler(.allow) }
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
    private func expectedInterruption(_ error: Error) -> Bool {
        let value = error as NSError
        if value.domain == NSURLErrorDomain && value.code == NSURLErrorCancelled { return true }
        // WebKit reports a page turned into a download, or stopped by the rules above, as a
        // policy interruption (legacy WebKit code 102). It is not a network failure.
        return value.code == 102 && ["WebKitErrorDomain", WKErrorDomain].contains(value.domain)
    }
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        owner?.pageStarted()
        original.webView?(webView, didCommit: navigation)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        owner?.pageReady()
        original.webView?(webView, didFinish: navigation)
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if !expectedInterruption(error) { original.webView?(webView, didFail: navigation, withError: error) }
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if expectedInterruption(error) || owner?.recover(from: error) == true { return }
        original.webView?(webView, didFailProvisionalNavigation: navigation, withError: error)
    }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent("BuiO-Exports", isDirectory: true).appendingPathComponent(UUID().uuidString, isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            let name = (suggestedFilename as NSString).lastPathComponent
            let safe = name.isEmpty || name == "." || name == ".." ? "export" : String(name.prefix(160))
            let url = directory.appendingPathComponent(safe)
            files[ObjectIdentifier(download)] = url
            completionHandler(url)
        } catch { completionHandler(nil); owner?.exportFailed() }
    }
    func downloadDidFinish(_ download: WKDownload) {
        if let url = files.removeValue(forKey: ObjectIdentifier(download)) { owner?.shareExport(url) }
    }
    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let url = files.removeValue(forKey: ObjectIdentifier(download)) { try? FileManager.default.removeItem(at: url.deletingLastPathComponent()) }
        owner?.exportFailed()
    }
}
