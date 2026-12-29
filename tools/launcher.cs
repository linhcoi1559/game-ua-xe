using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace VongPhoHaNoi {
    internal static class Launcher {
        private static readonly Dictionary<string, string> MimeTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
            { ".html", "text/html; charset=utf-8" },
            { ".htm", "text/html; charset=utf-8" },
            { ".js", "application/javascript; charset=utf-8" },
            { ".mjs", "application/javascript; charset=utf-8" },
            { ".css", "text/css; charset=utf-8" },
            { ".json", "application/json; charset=utf-8" },
            { ".webmanifest", "application/manifest+json; charset=utf-8" },
            { ".svg", "image/svg+xml" },
            { ".png", "image/png" },
            { ".jpg", "image/jpeg" },
            { ".jpeg", "image/jpeg" },
            { ".webp", "image/webp" },
            { ".ico", "image/x-icon" },
            { ".woff", "font/woff" },
            { ".woff2", "font/woff2" },
            { ".glb", "model/gltf-binary" },
            { ".gltf", "model/gltf+json" },
            { ".bin", "application/octet-stream" },
            { ".car", "application/octet-stream" },
            { ".txt", "text/plain; charset=utf-8" },
        };

        private static string _rootDir;
        private static volatile bool _running = true;

        [STAThread]
        private static int Main(string[] args) {
            bool selfTest = false;
            foreach (string a in args) {
                if (string.Equals(a, "--self-test", StringComparison.OrdinalIgnoreCase)) selfTest = true;
            }

            string exeDir = AppDomain.CurrentDomain.BaseDirectory;
            string gameDir = Path.Combine(exeDir, "game");
            if (!File.Exists(Path.Combine(gameDir, "index.html"))) {
                string altDir = Path.Combine(exeDir, "dist");
                if (File.Exists(Path.Combine(altDir, "index.html"))) gameDir = altDir;
            }
            if (!File.Exists(Path.Combine(gameDir, "index.html"))) {
                if (!selfTest) {
                    MessageBox.Show(
                        "Khong tim thay thu muc du lieu game (game\\index.html).\nVui long giai nen day du toan bo thu muc truoc khi mo.",
                        "Vong Pho — Ha Noi",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error
                    );
                }
                return 2;
            }

            _rootDir = Path.GetFullPath(gameDir);
            if (!_rootDir.EndsWith(Path.DirectorySeparatorChar.ToString())) {
                _rootDir += Path.DirectorySeparatorChar;
            }

            // Prefer fixed loopback port 18473 so saved lap times & settings in localStorage persist!
            TcpListener listener = null;
            int port = 18473;
            try {
                listener = new TcpListener(IPAddress.Loopback, port);
                listener.Start();
            } catch {
                listener = new TcpListener(IPAddress.Loopback, 0);
                listener.Start();
                port = ((IPEndPoint)listener.LocalEndpoint).Port;
            }

            Thread serverThread = new Thread(() => ServeLoop(listener)) { IsBackground = true };
            serverThread.Start();

            string baseUrl = "http://127.0.0.1:" + port + "/";

            if (selfTest) {
                int code = RunSelfTest(baseUrl);
                _running = false;
                try { listener.Stop(); } catch { }
                return code;
            }

            try {
                string browser = FindAppBrowser();
                if (browser != null) {
                    string profileDir = Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                        "VongPho-HaNoi",
                        "profile"
                    );
                    Directory.CreateDirectory(profileDir);

                    var psi = new ProcessStartInfo {
                        FileName = browser,
                        Arguments = string.Format(
                            "--app=\"{0}\" --user-data-dir=\"{1}\" --window-size=1440,900 --no-first-run --no-default-browser-check",
                            baseUrl,
                            profileDir
                        ),
                        UseShellExecute = false,
                    };
                    using (Process proc = Process.Start(psi)) {
                        if (proc != null) {
                            proc.WaitForExit();
                        }
                    }
                } else {
                    Process.Start(new ProcessStartInfo { FileName = baseUrl, UseShellExecute = true });
                    MessageBox.Show(
                        "Game da mo trong trinh duyet tai:\n" + baseUrl + "\n\nNhan OK sau khi choi xong de tat may chu cuc bo.",
                        "Vong Pho — Ha Noi",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information
                    );
                }
            } finally {
                _running = false;
                try { listener.Stop(); } catch { }
            }
            return 0;
        }

        private static string FindAppBrowser() {
            string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string[] candidates = new[] {
                Path.Combine(pf86, @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(pf, @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(pf, @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(pf86, @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(local, @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(pf, @"BraveSoftware\Brave-Browser\Application\brave.exe"),
                Path.Combine(local, @"BraveSoftware\Brave-Browser\Application\brave.exe"),
            };
            foreach (string path in candidates) {
                if (!string.IsNullOrEmpty(path) && File.Exists(path)) return path;
            }
            return null;
        }

        private static int RunSelfTest(string baseUrl) {
            string[] probes = new[] {
                "",
                "manifest.webmanifest",
                "sw.js",
                "models/0.car",
                "strada/villages.bin",
                "models/hanoi/pole-and-cables.glb",
            };
            foreach (string rel in probes) {
                try {
                    var req = (HttpWebRequest)WebRequest.Create(baseUrl + rel);
                    req.Method = "GET";
                    req.Timeout = 5000;
                    using (var resp = (HttpWebResponse)req.GetResponse()) {
                        if ((int)resp.StatusCode != 200 || resp.ContentLength <= 0) return 3;
                    }
                } catch {
                    return 4;
                }
            }
            return 0;
        }

        private static void ServeLoop(TcpListener listener) {
            while (_running) {
                try {
                    TcpClient client = listener.AcceptTcpClient();
                    ThreadPool.QueueUserWorkItem(_ => HandleClient(client));
                } catch {
                    if (!_running) break;
                }
            }
        }

        private static void HandleClient(TcpClient client) {
            using (client) {
                client.ReceiveTimeout = 5000;
                client.SendTimeout = 15000;
                try {
                    using (NetworkStream stream = client.GetStream())
                    using (var reader = new StreamReader(stream, Encoding.ASCII, false, 4096, true)) {
                        string requestLine = reader.ReadLine();
                        if (string.IsNullOrEmpty(requestLine)) return;
                        string[] parts = requestLine.Split(' ');
                        if (parts.Length < 2) return;
                        string method = parts[0];
                        string rawTarget = parts[1];

                        // Drain HTTP headers
                        string line;
                        while (!string.IsNullOrEmpty(line = reader.ReadLine())) { }

                        if (method != "GET" && method != "HEAD") {
                            WriteError(stream, 405, "Method Not Allowed");
                            return;
                        }

                        int qIdx = rawTarget.IndexOf('?');
                        string pathPart = qIdx >= 0 ? rawTarget.Substring(0, qIdx) : rawTarget;
                        pathPart = Uri.UnescapeDataString(pathPart);
                        if (string.IsNullOrEmpty(pathPart) || pathPart == "/") pathPart = "/index.html";

                        string relPath = pathPart.TrimStart('/').Replace('/', Path.DirectorySeparatorChar);
                        string fullPath = Path.GetFullPath(Path.Combine(_rootDir, relPath));
                        if (!fullPath.StartsWith(_rootDir, StringComparison.OrdinalIgnoreCase)) {
                            WriteError(stream, 403, "Forbidden");
                            return;
                        }
                        if (Directory.Exists(fullPath)) {
                            fullPath = Path.Combine(fullPath, "index.html");
                        }
                        if (!File.Exists(fullPath)) {
                            WriteError(stream, 404, "Not Found");
                            return;
                        }

                        string ext = Path.GetExtension(fullPath);
                        string mime;
                        if (!MimeTypes.TryGetValue(ext, out mime)) mime = "application/octet-stream";
                        string cache = ext.Equals(".html", StringComparison.OrdinalIgnoreCase)
                            ? "no-cache"
                            : "public, max-age=3600";

                        FileInfo fi = new FileInfo(fullPath);
                        string header = string.Format(
                            "HTTP/1.1 200 OK\r\nContent-Type: {0}\r\nContent-Length: {1}\r\nCache-Control: {2}\r\nConnection: close\r\n\r\n",
                            mime,
                            fi.Length,
                            cache
                        );
                        byte[] headerBytes = Encoding.ASCII.GetBytes(header);
                        stream.Write(headerBytes, 0, headerBytes.Length);

                        if (method == "GET") {
                            using (FileStream fs = File.OpenRead(fullPath)) {
                                fs.CopyTo(stream, 65536);
                            }
                        }
                        stream.Flush();
                    }
                } catch {
                    // Client closed connection early
                }
            }
        }

        private static void WriteError(Stream stream, int code, string reason) {
            byte[] body = Encoding.UTF8.GetBytes(code + " " + reason);
            string header = string.Format(
                "HTTP/1.1 {0} {1}\r\nContent-Type: text/plain\r\nContent-Length: {2}\r\nConnection: close\r\n\r\n",
                code, reason, body.Length
            );
            byte[] hb = Encoding.ASCII.GetBytes(header);
            stream.Write(hb, 0, hb.Length);
            stream.Write(body, 0, body.Length);
        }
    }
}
