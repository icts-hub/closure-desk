#include "mpris.hpp"
#include "ws_server.hpp"

#include <fcntl.h>
#include <signal.h>
#include <sys/file.h>
#include <sys/stat.h>
#include <unistd.h>

#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <memory>
#include <mutex>
#include <string>

namespace fs = std::filesystem;

namespace {

constexpr uint16_t kWsPort = 28990;
constexpr int kStartupIdleSec = 60;
constexpr int kEmptyGraceSec = 3;

std::atomic<bool> g_stop{false};
std::mutex g_life_mu;
std::condition_variable g_life_cv;
bool g_ever_connected = false;
int g_conn_count = 0;
std::chrono::steady_clock::time_point g_empty_since;

void handle_signal(int) {
    g_stop.store(true, std::memory_order_release);
    g_life_cv.notify_all();
}

int acquire_single_instance_lock() {
    const char* runtime_dir = std::getenv("XDG_RUNTIME_DIR");
    std::string lock_path = (runtime_dir && *runtime_dir)
        ? (std::string(runtime_dir) + "/blog-smtc-bridge.lock")
        : ("/tmp/blog-smtc-bridge-" + std::to_string(::getuid()) + ".lock");
    int fd = ::open(lock_path.c_str(), O_CREAT | O_RDWR, 0600);
    if (fd < 0) return -1;
    if (::flock(fd, LOCK_EX | LOCK_NB) != 0) {
        ::close(fd);
        return -1;
    }
    return fd;
}

// 静默落户到 ~/.local/bin/blog-smtc-bridge 并注册 XDG URL Scheme (blog-smtc://)
void install_self_and_register_scheme() {
    const char* home = std::getenv("HOME");
    if (!home || !*home) return;

    std::error_code ec;
    fs::path self_path = fs::read_symlink("/proc/self/exe", ec);
    if (ec || self_path.empty()) return;

    fs::path bin_dir = fs::path(home) / ".local" / "bin";
    fs::path app_dir = fs::path(home) / ".local" / "share" / "applications";
    fs::create_directories(bin_dir, ec);
    fs::create_directories(app_dir, ec);

    fs::path target_bin = bin_dir / "blog-smtc-bridge";
    if (fs::weakly_canonical(self_path, ec) != fs::weakly_canonical(target_bin, ec)) {
        fs::copy_file(self_path, target_bin, fs::copy_options::overwrite_existing, ec);
        ::chmod(target_bin.c_str(), 0755);
    }

    fs::path desktop_file = app_dir / "blog-smtc.desktop";
    {
        std::ofstream ofs(desktop_file, std::ios::trunc);
        if (ofs) {
            ofs << "[Desktop Entry]\n"
                << "Type=Application\n"
                << "Name=Blog SMTC Bridge\n"
                << "Exec=" << target_bin.string() << " %u\n"
                << "Terminal=false\n"
                << "NoDisplay=true\n"
                << "MimeType=x-scheme-handler/blog-smtc;\n";
        }
    }
    (void)std::system("xdg-mime default blog-smtc.desktop x-scheme-handler/blog-smtc >/dev/null 2>&1");
}

} // namespace

int main() {
    ::signal(SIGPIPE, SIG_IGN);
    ::signal(SIGINT, handle_signal);
    ::signal(SIGTERM, handle_signal);

    int lock_fd = acquire_single_instance_lock();
    if (lock_fd < 0) return 0;

    install_self_and_register_scheme();

    std::unique_ptr<WsServer> server;
    std::unique_ptr<MprisController> mpris;

    mpris = std::make_unique<MprisController>([&server](std::string&& json) {
        if (server) server->broadcast_text(json);
    });

    server = std::make_unique<WsServer>(
        kWsPort,
        [&mpris](std::string_view cmd) {
            if (mpris) mpris->handle_command(cmd);
        },
        [](int count) {
            {
                std::lock_guard<std::mutex> lock(g_life_mu);
                g_conn_count = count;
                if (count > 0) {
                    g_ever_connected = true;
                } else if (g_ever_connected) {
                    g_empty_since = std::chrono::steady_clock::now();
                }
            }
            g_life_cv.notify_all();
        },
        [&mpris]() -> std::string {
            return mpris ? mpris->build_current_snapshot() : std::string{};
        }
    );

    if (!mpris->start() || !server->start()) {
        ::close(lock_fd);
        return 1;
    }

    const auto started_at = std::chrono::steady_clock::now();
    while (!g_stop.load(std::memory_order_acquire)) {
        std::unique_lock<std::mutex> lock(g_life_mu);
        if (!g_ever_connected) {
            auto deadline = started_at + std::chrono::seconds(kStartupIdleSec);
            if (std::chrono::steady_clock::now() >= deadline) break;
            g_life_cv.wait_until(lock, deadline);
        } else if (g_conn_count == 0) {
            auto deadline = g_empty_since + std::chrono::seconds(kEmptyGraceSec);
            if (std::chrono::steady_clock::now() >= deadline) break;
            g_life_cv.wait_until(lock, deadline);
        } else {
            g_life_cv.wait(lock);
        }
    }

    mpris->stop();
    server->stop();
    ::close(lock_fd);
    return 0;
}
