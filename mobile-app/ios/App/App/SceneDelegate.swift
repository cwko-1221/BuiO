import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    // Home Screen quick actions (Info.plist, UIApplicationShortcutItems). Nothing else can be opened this way.
    private let quickActions = ["homework": "/online-homework", "math": "/math", "pet": "/pet"]

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = BuiOViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
        if let action = connectionOptions.shortcutItem { _ = run(action) }
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        completionHandler(run(shortcutItem))
    }

    private func run(_ action: UIApplicationShortcutItem) -> Bool {
        guard let name = action.type.components(separatedBy: ".").last, let path = quickActions[name],
              let page = window?.rootViewController as? BuiOViewController else { return false }
        page.closePanels()
        page.openPage(path)
        return true
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
