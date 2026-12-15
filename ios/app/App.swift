// App.swift — vo iOS (WKWebView) cho CASIO EMU.
//
// App nay chi la cai khung: toan bo UI/emulator la lab/ (play.html + WASM
// casio-emu-rs) duoc nhung vao CasioEmu.app/web/.
//
// Vi sao dung WKURLSchemeHandler "casio://" thay vi file://:
//   - file:// khong cho ES module + fetch(wasm) mot cach on dinh trong WKWebView
//   - custom scheme phuc vu duoc text/javascript, application/wasm... tu bundle
//     => play.html, runner.js, casio_emu_web_bg.wasm chay y nhu tren web.
//
// KHONG nhung ROM: ROM la firmware co ban quyen cua CASIO, nguoi dung tu chon
// rom.bin trong app (input type=file -> Files).

import UIKit
import WebKit

// MARK: - Phuc vu file trong bundle qua casio://

final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let root: URL
    private let rootPath: String

    init(root: URL) {
        self.root = root.standardizedFileURL
        self.rootPath = self.root.path
        super.init()
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else {
            task.didFailWithError(NSError(domain: "casio", code: 400))
            return
        }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/play.html" }
        while path.hasPrefix("/") { path.removeFirst() }
        let fileURL = root.appendingPathComponent(path).standardizedFileURL
        let inside = fileURL.path == rootPath || fileURL.path.hasPrefix(rootPath + "/")
        guard inside, let data = try? Data(contentsOf: fileURL) else {
            let err = NSError(domain: "casio", code: 404,
                              userInfo: [NSLocalizedDescriptionKey: "Not found: " + url.path])
            task.didFailWithError(err)
            return
        }
        let ext = fileURL.pathExtension.lowercased()
        let mime = BundleSchemeHandler.mime(for: ext)
        let response = URLResponse(url: url,
                                   mimeType: mime,
                                   expectedContentLength: data.count,
                                   textEncodingName: mime.hasPrefix("text/") ? "utf-8" : nil)
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        // khong co gi can huy
    }

    static func mime(for ext: String) -> String {
        switch ext {
        case "html", "htm": return "text/html"
        case "js", "mjs": return "text/javascript"
        case "wasm": return "application/wasm"
        case "css": return "text/css"
        case "json": return "application/json"
        case "webmanifest": return "application/manifest+json"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "svg": return "image/svg+xml"
        case "hex", "txt", "md": return "text/plain"
        default: return "application/octet-stream"
        }
    }
}

// MARK: - Man hinh chinh: WKWebView toan man hinh

final class EmuViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var webView: WKWebView!
    private var pendingOpenPanel: (([URL]?) -> Void)?

    override func viewDidLoad() {
        super.viewDidLoad()
        // Nen toi: trung mau thanh tinh nang cua play.html. Truoc day de mau
        // sang nen luc app mo lai (web process bi iOS kill) se lo ra mot man
        // hinh TRANG truoc khi trang kip ve.
        view.backgroundColor = UIColor(red: 58.0 / 255.0, green: 59.0 / 255.0, blue: 62.0 / 255.0, alpha: 1.0)

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        if let res = Bundle.main.resourceURL {
            let webRoot = res.appendingPathComponent("web", isDirectory: true)
            config.setURLSchemeHandler(BundleSchemeHandler(root: webRoot), forURLScheme: "casio")
        }
        // Bo gioi han accept cua <input type=file> de chon duoc rom.bin tu Files
        // (iOS co the lam mo file .bin/.rom neu con thuoc tinh accept).
        let script = "document.querySelectorAll('input[type=file]').forEach(function (i) { i.removeAttribute('accept'); });"
        config.userContentController.addUserScript(
            WKUserScript(source: script, injectionTime: .atDocumentEnd, forMainFrameOnly: true)
        )

        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])

        loadStartPage()
    }

    /// Mo trang chinh (goi ca khi web content process bi iOS giet luc app
    /// chay nen => khong con man hinh trang khi mo lai).
    private func loadStartPage() {
        guard let url = URL(string: "casio://local/play.html") else { return }
        webView.load(URLRequest(url: url))
    }

    /// iOS co the kill WebKit content process khi app o nen lau. Neu khong bat
    /// su kien nay, quay lai app se chi thay mot khung TRANG.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        loadStartPage()
    }

    /// Quay lai foreground ma trang khong con noi dung => tai lai.
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        if webView.url == nil {
            loadStartPage()
        }
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    // WKWebView khong tu mo hop thoai chon file: phai tu lam.
    // SDK moi (iOS 18.4+) danh dau WKOpenPanelParameters la 18.4+, nen phai co
    // @available de build duoc voi deployment target 15.0. Availability chi la
    // kiem tra luc bien dich: selector van duoc dang ky va WKWebView van goi
    // phuong thuc nay tren iOS cu.
    // Khong co phan nay thi bam "Nạp rom.bin" trong app iOS se khong lam gi.
    @available(iOS 18.4, *)
    func webView(_ webView: WKWebView,
                 runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping ([URL]?) -> Void) {
        pendingOpenPanel = completionHandler
        let picker = UIDocumentPickerViewController(documentTypes: ["public.data"], in: .import)
        picker.allowsMultipleSelection = parameters.allowsMultipleSelection
        picker.delegate = self
        present(picker, animated: true)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        showError("Không mở được play.html", error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        showError("Lỗi tải trang", error)
    }

    private func showError(_ title: String, _ error: Error) {
        let msg = title + ": " + error.localizedDescription
        let alert = UIAlertController(title: "CASIO EMU", message: msg, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }
}

// MARK: - Chon file tu Files

extension EmuViewController: UIDocumentPickerDelegate {
    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        let fm = FileManager.default
        let tmp = URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)
        var out: [URL] = []
        for url in urls {
            let dst = tmp.appendingPathComponent(url.lastPathComponent)
            try? fm.removeItem(at: dst)
            if (try? fm.copyItem(at: url, to: dst)) != nil { out.append(dst) }
        }
        pendingOpenPanel?(out.isEmpty ? nil : out)
        pendingOpenPanel = nil
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        pendingOpenPanel?(nil)
        pendingOpenPanel = nil
    }
}

// MARK: - AppDelegate

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let win = UIWindow(frame: UIScreen.main.bounds)
        win.rootViewController = EmuViewController()
        win.makeKeyAndVisible()
        self.window = win
        return true
    }
}
