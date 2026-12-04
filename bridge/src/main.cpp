#include "ws_server.hpp"
#include "smtc.hpp"

#include <windows.h>
#include <shellapi.h>
#include <winrt/base.h>

#include <atomic>
#include <cstdlib>
#include <cwchar>
#include <memory>
#include <string>

namespace {

constexpr uint16_t kWsPort = 28990;
constexpr wchar_t kMutexName[] = L"Local\\ClosureDesk_BlogSMTC_Bridge_v1";
constexpr wchar_t kWndClass[] = L"ClosureDeskBlogSmtcTrayWnd";

constexpr UINT WM_APP_TRAY = WM_APP + 1;
constexpr UINT WM_APP_CONN_CHANGE = WM_APP + 2;

constexpr UINT_PTR kTimerStartupIdle = 1;
constexpr UINT_PTR kTimerEmptyGrace = 2;
constexpr UINT kStartupIdleMs = 60'000; // 启动后 60 秒无前端连入自动退出
constexpr UINT kEmptyGraceMs = 3'000;   // 连接归零后 3 秒宽限期防刷新误杀

constexpr UINT kTrayIconId = 1001;
constexpr UINT kMenuExitId = 2001;

HWND g_hwnd = nullptr;
NOTIFYICONDATAW g_nid{};
bool g_tray_added = false;
std::atomic<bool> g_ever_connected{false};
std::unique_ptr<WsServer> g_server;
std::unique_ptr<SmtcController> g_smtc;

bool set_reg_sz(HKEY root, const wchar_t* subkey, const wchar_t* value_name, const std::wstring& data) {
    HKEY hkey = nullptr;
    if (RegCreateKeyExW(root, subkey, 0, nullptr, REG_OPTION_NON_VOLATILE,
                        KEY_SET_VALUE, nullptr, &hkey, nullptr) != ERROR_SUCCESS) {
        return false;
    }
    DWORD bytes = static_cast<DWORD>((data.size() + 1) * sizeof(wchar_t));
    LSTATUS st = RegSetValueExW(hkey, value_name, 0, REG_SZ,
                                reinterpret_cast<const BYTE*>(data.c_str()), bytes);
    RegCloseKey(hkey);
    return st == ERROR_SUCCESS;
}

// 静默自举落户到 %LOCALAPPDATA%\BlogSMTC\bridge.exe，并注册 HKCU URL Scheme（无需 UAC，不写开机自启）
void install_self_and_register_scheme() {
    wchar_t self_path[MAX_PATH]{};
    DWORD n = GetModuleFileNameW(nullptr, self_path, MAX_PATH);
    if (n == 0 || n >= MAX_PATH) return;

    wchar_t local_app[MAX_PATH]{};
    DWORD len = GetEnvironmentVariableW(L"LOCALAPPDATA", local_app, MAX_PATH);
    if (len == 0 || len >= MAX_PATH) return;

    std::wstring target_dir = std::wstring(local_app) + L"\\BlogSMTC";
    CreateDirectoryW(target_dir.c_str(), nullptr);
    std::wstring target_exe = target_dir + L"\\bridge.exe";

    if (_wcsicmp(self_path, target_exe.c_str()) != 0) {
        CopyFileW(self_path, target_exe.c_str(), FALSE);
    }

    // 注册自定义协议 blog-smtc:// 到当前用户 HKCU
    set_reg_sz(HKEY_CURRENT_USER, L"Software\\Classes\\blog-smtc", nullptr, L"URL:Blog SMTC Bridge Protocol");
    set_reg_sz(HKEY_CURRENT_USER, L"Software\\Classes\\blog-smtc", L"URL Protocol", L"");
    set_reg_sz(HKEY_CURRENT_USER, L"Software\\Classes\\blog-smtc\\DefaultIcon", nullptr, L"\"" + target_exe + L"\",0");
    set_reg_sz(HKEY_CURRENT_USER, L"Software\\Classes\\blog-smtc\\shell\\open\\command", nullptr, L"\"" + target_exe + L"\" \"%1\"");
}

void remove_tray_icon() {
    if (g_tray_added) {
        Shell_NotifyIconW(NIM_DELETE, &g_nid);
        g_tray_added = false;
    }
}

void shutdown_and_exit() {
    remove_tray_icon();
    if (g_smtc) g_smtc->stop();
    if (g_server) g_server->stop();
    std::exit(0);
}

void show_tray_menu(HWND hwnd) {
    HMENU menu = CreatePopupMenu();
    if (!menu) return;
    AppendMenuW(menu, MF_STRING, kMenuExitId, L"退出 Blog SMTC Bridge");

    POINT pt{};
    GetCursorPos(&pt);
    SetForegroundWindow(hwnd);
    UINT cmd = TrackPopupMenu(menu, TPM_RETURNCMD | TPM_RIGHTBUTTON | TPM_NONOTIFY,
                              pt.x, pt.y, 0, hwnd, nullptr);
    DestroyMenu(menu);
    if (cmd == kMenuExitId) {
        PostQuitMessage(0);
    }
}

LRESULT CALLBACK tray_wnd_proc(HWND hwnd, UINT msg, WPARAM wparam, LPARAM lparam) {
    switch (msg) {
        case WM_APP_TRAY:
            if (lparam == WM_RBUTTONUP || lparam == WM_CONTEXTMENU) {
                show_tray_menu(hwnd);
            }
            return 0;

        case WM_APP_CONN_CHANGE: {
            int count = static_cast<int>(wparam);
            if (count > 0) {
                g_ever_connected.store(true, std::memory_order_relaxed);
                KillTimer(hwnd, kTimerStartupIdle);
                KillTimer(hwnd, kTimerEmptyGrace);
            } else if (g_ever_connected.load(std::memory_order_relaxed)) {
                SetTimer(hwnd, kTimerEmptyGrace, kEmptyGraceMs, nullptr);
            }
            return 0;
        }

        case WM_TIMER:
            if (wparam == kTimerStartupIdle) {
                KillTimer(hwnd, kTimerStartupIdle);
                if (!g_ever_connected.load(std::memory_order_relaxed) &&
                    (!g_server || g_server->active_connections() == 0)) {
                    shutdown_and_exit();
                }
            } else if (wparam == kTimerEmptyGrace) {
                KillTimer(hwnd, kTimerEmptyGrace);
                if (!g_server || g_server->active_connections() == 0) {
                    shutdown_and_exit();
                }
            }
            return 0;

        case WM_DESTROY:
            remove_tray_icon();
            PostQuitMessage(0);
            return 0;

        default:
            return DefWindowProcW(hwnd, msg, wparam, lparam);
    }
}

bool init_tray_window(HINSTANCE hinst) {
    WNDCLASSEXW wc{};
    wc.cbSize = sizeof(wc);
    wc.lpfnWndProc = tray_wnd_proc;
    wc.hInstance = hinst;
    wc.lpszClassName = kWndClass;
    if (!RegisterClassExW(&wc)) return false;

    g_hwnd = CreateWindowExW(0, kWndClass, L"Blog SMTC Bridge", 0,
                             0, 0, 0, 0, nullptr, nullptr, hinst, nullptr);
    if (!g_hwnd) return false;

    g_nid.cbSize = sizeof(g_nid);
    g_nid.hWnd = g_hwnd;
    g_nid.uID = kTrayIconId;
    g_nid.uFlags = NIF_ICON | NIF_MESSAGE | NIF_TIP;
    g_nid.uCallbackMessage = WM_APP_TRAY;
    g_nid.hIcon = LoadIconW(nullptr, IDI_APPLICATION);
    wcscpy_s(g_nid.szTip, L"Blog SMTC Bridge (127.0.0.1:28990)");
    g_tray_added = Shell_NotifyIconW(NIM_ADD, &g_nid) != FALSE;
    return true;
}

} // namespace

int WINAPI wWinMain(HINSTANCE hinst, HINSTANCE, PWSTR, int) {
    // 1. 单实例命名 Mutex，已运行则静默退出
    HANDLE mutex = CreateMutexW(nullptr, TRUE, kMutexName);
    if (!mutex || GetLastError() == ERROR_ALREADY_EXISTS) {
        if (mutex) CloseHandle(mutex);
        return 0;
    }

    // 2. 静默复制自身至 %LOCALAPPDATA%\BlogSMTC\bridge.exe 并注册 blog-smtc://
    install_self_and_register_scheme();

    // 3. 初始化 WinRT（MTA）与极简系统托盘
    winrt::init_apartment(winrt::apartment_type::multi_threaded);
    if (!init_tray_window(hinst)) {
        CloseHandle(mutex);
        return 1;
    }

    // 4. 启动 SMTC 事件监听与极简 RFC 6455 WebSocket 服务
    g_smtc = std::make_unique<SmtcController>([](std::string&& json) {
        if (g_server) g_server->broadcast_text(json);
    });

    g_server = std::make_unique<WsServer>(
        kWsPort,
        [](std::string_view cmd) {
            if (g_smtc) g_smtc->handle_command(cmd);
        },
        [](int active_count) {
            if (g_hwnd) {
                PostMessageW(g_hwnd, WM_APP_CONN_CHANGE, static_cast<WPARAM>(active_count), 0);
            }
        },
        []() -> std::string {
            return g_smtc ? g_smtc->build_current_snapshot() : std::string{};
        }
    );

    if (!g_smtc->start() || !g_server->start()) {
        remove_tray_icon();
        g_smtc.reset();
        g_server.reset();
        CloseHandle(mutex);
        return 1;
    }

    // 5. 启动 60 秒空闲超时定时，并主动修剪工作集内存
    SetTimer(g_hwnd, kTimerStartupIdle, kStartupIdleMs, nullptr);
    SetProcessWorkingSetSize(GetCurrentProcess(), static_cast<SIZE_T>(-1), static_cast<SIZE_T>(-1));

    MSG msg{};
    while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }

    remove_tray_icon();
    g_smtc->stop();
    g_server->stop();
    g_smtc.reset();
    g_server.reset();
    CloseHandle(mutex);
    return 0;
}
