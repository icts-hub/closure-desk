#pragma once

#include <atomic>
#include <condition_variable>
#include <functional>
#include <mutex>
#include <string>
#include <string_view>
#include <thread>

#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Media.Control.h>

class SmtcController {
public:
    using StateCallback = std::function<void(std::string&&)>;

    explicit SmtcController(StateCallback on_state);
    ~SmtcController();

    bool start();
    void stop();

    // 供新接入 WebSocket 按需构建完整快照（封面转完即释放，不驻留缓存）
    std::string build_current_snapshot();
    void handle_command(std::string_view cmd);

private:
    using SessionManager = winrt::Windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;
    using Session = winrt::Windows::Media::Control::GlobalSystemMediaTransportControlsSession;

    void worker_loop();
    void request_refresh(bool reselect_session);
    void rebind_session_locked();
    void detach_session_locked();
    Session pick_best_session_locked();
    static bool is_browser_aumid(winrt::hstring const& aumid);
    std::string snapshot_session(Session const& session);

    StateCallback on_state_;

    std::mutex mu_;
    std::condition_variable cv_;
    bool running_ = false;
    bool pending_refresh_ = false;
    bool pending_reselect_ = false;
    std::thread worker_;

    SessionManager manager_{nullptr};
    Session active_session_{nullptr};

    winrt::event_token mgr_current_token_{};
    winrt::event_token mgr_sessions_token_{};
    winrt::event_token media_props_token_{};
    winrt::event_token playback_info_token_{};
    winrt::event_token timeline_token_{};
};
