#pragma once

#include <atomic>
#include <functional>
#include <mutex>
#include <string>
#include <string_view>
#include <thread>
#include <vector>

struct DBusConnection;

class MprisController {
public:
    using StateCallback = std::function<void(std::string&&)>;

    explicit MprisController(StateCallback on_state);
    ~MprisController();

    bool start();
    void stop();

    std::string build_current_snapshot();
    void handle_command(std::string_view cmd);

private:
    void event_loop();
    std::vector<std::string> list_mpris_players_locked();
    std::string query_playback_status_locked(const std::string& bus_name);
    std::string pick_best_player_locked();
    std::string snapshot_player_locked(const std::string& bus_name);
    static bool is_browser_bus(std::string_view bus_name);
    static std::string resolve_art_url(std::string_view art_url);

    StateCallback on_state_;
    DBusConnection* conn_ = nullptr;
    std::mutex dbus_mu_;
    std::atomic<bool> running_{false};
    std::thread loop_thread_;
    std::string active_bus_;
};
