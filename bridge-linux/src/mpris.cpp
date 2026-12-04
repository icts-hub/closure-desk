#include "mpris.hpp"
#include "codec.hpp"

#include <dbus/dbus.h>

#include <algorithm>
#include <cctype>
#include <cstdint>
#include <fstream>
#include <vector>

namespace {

constexpr const char* kMprisPrefix = "org.mpris.MediaPlayer2.";
constexpr const char* kMprisPath = "/org/mpris/MediaPlayer2";
constexpr const char* kMprisPlayerIface = "org.mpris.MediaPlayer2.Player";
constexpr const char* kPropsIface = "org.freedesktop.DBus.Properties";

std::string to_lower_ascii(std::string_view s) {
    std::string out;
    out.reserve(s.size());
    for (unsigned char c : s) out.push_back(static_cast<char>(std::tolower(c)));
    return out;
}

std::string percent_decode(std::string_view s) {
    std::string out;
    out.reserve(s.size());
    auto hex = [](char c) -> int {
        if (c >= '0' && c <= '9') return c - '0';
        if (c >= 'a' && c <= 'f') return c - 'a' + 10;
        if (c >= 'A' && c <= 'F') return c - 'A' + 10;
        return -1;
    };
    for (size_t i = 0; i < s.size(); ++i) {
        if (s[i] == '%' && i + 2 < s.size()) {
            int hi = hex(s[i + 1]);
            int lo = hex(s[i + 2]);
            if (hi >= 0 && lo >= 0) {
                out.push_back(static_cast<char>((hi << 4) | lo));
                i += 2;
                continue;
            }
        }
        out.push_back(s[i]);
    }
    return out;
}

std::string normalize_status(std::string_view s) {
    if (s == "Playing") return "playing";
    if (s == "Paused")  return "paused";
    if (s == "Stopped") return "stopped";
    return "idle";
}

DBusMessage* get_property(DBusConnection* conn, const std::string& bus_name, const char* prop) {
    DBusMessage* msg = dbus_message_new_method_call(bus_name.c_str(), kMprisPath, kPropsIface, "Get");
    if (!msg) return nullptr;
    const char* iface = kMprisPlayerIface;
    dbus_message_append_args(msg, DBUS_TYPE_STRING, &iface, DBUS_TYPE_STRING, &prop, DBUS_TYPE_INVALID);
    DBusError err;
    dbus_error_init(&err);
    DBusMessage* reply = dbus_connection_send_with_reply_and_block(conn, msg, 400, &err);
    dbus_message_unref(msg);
    if (dbus_error_is_set(&err)) {
        dbus_error_free(&err);
        if (reply) dbus_message_unref(reply);
        return nullptr;
    }
    return reply;
}

} // namespace

MprisController::MprisController(StateCallback on_state)
    : on_state_(std::move(on_state)) {}

MprisController::~MprisController() {
    stop();
}

bool MprisController::is_browser_bus(std::string_view bus_name) {
    auto lower = to_lower_ascii(bus_name);
    static constexpr std::string_view kBrowsers[] = {
        "chromium", "chrome", "firefox", "brave", "edge", "opera",
        "vivaldi", "waterfox", "zen", "floorp", "plasma-browser-integration"
    };
    for (auto kw : kBrowsers) {
        if (lower.find(kw) != std::string::npos) return true;
    }
    return false;
}

std::string MprisController::resolve_art_url(std::string_view art_url) {
    if (art_url.empty()) return {};
    if (art_url.rfind("https://", 0) == 0 || art_url.rfind("http://", 0) == 0 || art_url.rfind("data:image/", 0) == 0) {
        return std::string(art_url);
    }
    if (art_url.rfind("file://", 0) != 0) return {};

    std::string path = percent_decode(art_url.substr(7));
    std::ifstream ifs(path, std::ios::binary | std::ios::ate);
    if (!ifs) return {};
    auto sz = ifs.tellg();
    if (sz <= 0 || sz > 2 * 1024 * 1024) return {};

    std::vector<uint8_t> bytes(static_cast<size_t>(sz));
    ifs.seekg(0);
    if (!ifs.read(reinterpret_cast<char*>(bytes.data()), sz)) return {};

    std::string mime = "image/jpeg";
    if (bytes.size() >= 4 && bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47) {
        mime = "image/png";
    } else if (bytes.size() >= 12 && bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F' &&
               bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P') {
        mime = "image/webp";
    } else if (bytes.size() >= 4 && bytes[0] == 'G' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == '8') {
        mime = "image/gif";
    } else if (bytes.size() >= 2 && bytes[0] == 'B' && bytes[1] == 'M') {
        mime = "image/bmp";
    }

    std::string data_uri = "data:" + mime + ";base64," + codec::base64_encode(bytes.data(), bytes.size());
    bytes.clear();
    bytes.shrink_to_fit();
    return data_uri;
}

bool MprisController::start() {
    dbus_threads_init_default();
    DBusError err;
    dbus_error_init(&err);
    conn_ = dbus_bus_get_private(DBUS_BUS_SESSION, &err);
    if (dbus_error_is_set(&err) || !conn_) {
        dbus_error_free(&err);
        return false;
    }
    dbus_connection_set_exit_on_disconnect(conn_, FALSE);

    static constexpr const char* kRules[] = {
        "type='signal',interface='org.freedesktop.DBus.Properties',member='PropertiesChanged',path='/org/mpris/MediaPlayer2'",
        "type='signal',interface='org.mpris.MediaPlayer2.Player',member='Seeked'",
        "type='signal',interface='org.freedesktop.DBus',member='NameOwnerChanged'"
    };
    for (const char* rule : kRules) {
        dbus_bus_add_match(conn_, rule, &err);
        if (dbus_error_is_set(&err)) dbus_error_free(&err);
    }
    dbus_connection_flush(conn_);

    running_.store(true, std::memory_order_release);
    loop_thread_ = std::thread(&MprisController::event_loop, this);
    return true;
}

void MprisController::stop() {
    if (!running_.exchange(false, std::memory_order_acq_rel)) return;
    if (loop_thread_.joinable()) loop_thread_.join();
    std::lock_guard<std::mutex> lock(dbus_mu_);
    if (conn_) {
        dbus_connection_close(conn_);
        dbus_connection_unref(conn_);
        conn_ = nullptr;
    }
}

std::vector<std::string> MprisController::list_mpris_players_locked() {
    std::vector<std::string> out;
    if (!conn_) return out;
    DBusMessage* msg = dbus_message_new_method_call("org.freedesktop.DBus", "/org/freedesktop/DBus",
                                                    "org.freedesktop.DBus", "ListNames");
    if (!msg) return out;
    DBusError err;
    dbus_error_init(&err);
    DBusMessage* reply = dbus_connection_send_with_reply_and_block(conn_, msg, 400, &err);
    dbus_message_unref(msg);
    if (dbus_error_is_set(&err) || !reply) {
        dbus_error_free(&err);
        if (reply) dbus_message_unref(reply);
        return out;
    }

    DBusMessageIter iter, arr;
    if (dbus_message_iter_init(reply, &iter) && dbus_message_iter_get_arg_type(&iter) == DBUS_TYPE_ARRAY) {
        dbus_message_iter_recurse(&iter, &arr);
        while (dbus_message_iter_get_arg_type(&arr) == DBUS_TYPE_STRING) {
            const char* name = nullptr;
            dbus_message_iter_get_basic(&arr, &name);
            if (name && std::string_view(name).rfind(kMprisPrefix, 0) == 0) {
                out.emplace_back(name);
            }
            dbus_message_iter_next(&arr);
        }
    }
    dbus_message_unref(reply);
    return out;
}

std::string MprisController::query_playback_status_locked(const std::string& bus_name) {
    DBusMessage* reply = get_property(conn_, bus_name, "PlaybackStatus");
    if (!reply) return "Stopped";
    std::string status = "Stopped";
    DBusMessageIter iter, var;
    if (dbus_message_iter_init(reply, &iter) && dbus_message_iter_get_arg_type(&iter) == DBUS_TYPE_VARIANT) {
        dbus_message_iter_recurse(&iter, &var);
        if (dbus_message_iter_get_arg_type(&var) == DBUS_TYPE_STRING) {
            const char* val = nullptr;
            dbus_message_iter_get_basic(&var, &val);
            if (val) status = val;
        }
    }
    dbus_message_unref(reply);
    return status;
}

std::string MprisController::pick_best_player_locked() {
    auto players = list_mpris_players_locked();
    if (players.empty()) return {};

    std::string playing_native, paused_native, playing_browser, fallback;
    for (const auto& name : players) {
        bool browser = is_browser_bus(name);
        std::string st = query_playback_status_locked(name);
        if (!browser && st == "Playing" && playing_native.empty()) playing_native = name;
        else if (!browser && st == "Paused" && paused_native.empty()) paused_native = name;
        else if (browser && st == "Playing" && playing_browser.empty()) playing_browser = name;
        if (fallback.empty() && !browser) fallback = name;
    }

    if (!playing_native.empty()) return playing_native;
    if (!paused_native.empty()) return paused_native;
    if (!playing_browser.empty()) return playing_browser;
    if (!fallback.empty()) return fallback;
    return players.front();
}

std::string MprisController::snapshot_player_locked(const std::string& bus_name) {
    if (bus_name.empty() || !conn_) {
        return codec::build_smtc_payload("idle", "", "", "", "", 0.0, 0.0);
    }

    std::string status = normalize_status(query_playback_status_locked(bus_name));
    std::string title, artist, album, art_url;
    double position = 0.0;
    double duration = 0.0;

    if (DBusMessage* reply = get_property(conn_, bus_name, "Position")) {
        DBusMessageIter iter, var;
        if (dbus_message_iter_init(reply, &iter) && dbus_message_iter_get_arg_type(&iter) == DBUS_TYPE_VARIANT) {
            dbus_message_iter_recurse(&iter, &var);
            if (dbus_message_iter_get_arg_type(&var) == DBUS_TYPE_INT64) {
                dbus_int64_t us = 0;
                dbus_message_iter_get_basic(&var, &us);
                if (us > 0) position = static_cast<double>(us) / 1'000'000.0;
            }
        }
        dbus_message_unref(reply);
    }

    if (DBusMessage* reply = get_property(conn_, bus_name, "Metadata")) {
        DBusMessageIter iter, var, arr;
        if (dbus_message_iter_init(reply, &iter) && dbus_message_iter_get_arg_type(&iter) == DBUS_TYPE_VARIANT) {
            dbus_message_iter_recurse(&iter, &var);
            if (dbus_message_iter_get_arg_type(&var) == DBUS_TYPE_ARRAY) {
                dbus_message_iter_recurse(&var, &arr);
                while (dbus_message_iter_get_arg_type(&arr) == DBUS_TYPE_DICT_ENTRY) {
                    DBusMessageIter entry, v;
                    dbus_message_iter_recurse(&arr, &entry);
                    const char* key = nullptr;
                    if (dbus_message_iter_get_arg_type(&entry) == DBUS_TYPE_STRING) {
                        dbus_message_iter_get_basic(&entry, &key);
                    }
                    if (key && dbus_message_iter_next(&entry) && dbus_message_iter_get_arg_type(&entry) == DBUS_TYPE_VARIANT) {
                        dbus_message_iter_recurse(&entry, &v);
                        int t = dbus_message_iter_get_arg_type(&v);
                        std::string_view k(key);
                        if (k == "xesam:title" && t == DBUS_TYPE_STRING) {
                            const char* s = nullptr; dbus_message_iter_get_basic(&v, &s);
                            if (s) title = s;
                        } else if (k == "xesam:album" && t == DBUS_TYPE_STRING) {
                            const char* s = nullptr; dbus_message_iter_get_basic(&v, &s);
                            if (s) album = s;
                        } else if (k == "mpris:artUrl" && t == DBUS_TYPE_STRING) {
                            const char* s = nullptr; dbus_message_iter_get_basic(&v, &s);
                            if (s) art_url = s;
                        } else if (k == "xesam:artist" && t == DBUS_TYPE_ARRAY) {
                            DBusMessageIter a;
                            dbus_message_iter_recurse(&v, &a);
                            while (dbus_message_iter_get_arg_type(&a) == DBUS_TYPE_STRING) {
                                const char* s = nullptr; dbus_message_iter_get_basic(&a, &s);
                                if (s && *s) {
                                    if (!artist.empty()) artist.append(" / ");
                                    artist.append(s);
                                }
                                dbus_message_iter_next(&a);
                            }
                        } else if (k == "mpris:length") {
                            if (t == DBUS_TYPE_INT64) {
                                dbus_int64_t us = 0; dbus_message_iter_get_basic(&v, &us);
                                if (us > 0) duration = static_cast<double>(us) / 1'000'000.0;
                            } else if (t == DBUS_TYPE_UINT64) {
                                dbus_uint64_t us = 0; dbus_message_iter_get_basic(&v, &us);
                                if (us > 0) duration = static_cast<double>(us) / 1'000'000.0;
                            }
                        }
                    }
                    dbus_message_iter_next(&arr);
                }
            }
        }
        dbus_message_unref(reply);
    }

    std::string cover = resolve_art_url(art_url);
    std::string payload = codec::build_smtc_payload(status, title, artist, album, cover, position, duration);
    cover.clear();
    cover.shrink_to_fit();
    return payload;
}

std::string MprisController::build_current_snapshot() {
    std::lock_guard<std::mutex> lock(dbus_mu_);
    active_bus_ = pick_best_player_locked();
    return snapshot_player_locked(active_bus_);
}

void MprisController::handle_command(std::string_view cmd) {
    const char* method = nullptr;
    if (cmd == "toggle") method = "PlayPause";
    else if (cmd == "next") method = "Next";
    else if (cmd == "prev") method = "Previous";
    else return;

    std::lock_guard<std::mutex> lock(dbus_mu_);
    if (active_bus_.empty()) active_bus_ = pick_best_player_locked();
    if (active_bus_.empty() || !conn_) return;

    DBusMessage* msg = dbus_message_new_method_call(active_bus_.c_str(), kMprisPath, kMprisPlayerIface, method);
    if (!msg) return;
    dbus_connection_send(conn_, msg, nullptr);
    dbus_connection_flush(conn_);
    dbus_message_unref(msg);
}

void MprisController::event_loop() {
    while (running_.load(std::memory_order_acquire)) {
        bool has_event = false;
        {
            std::lock_guard<std::mutex> lock(dbus_mu_);
            if (!conn_) break;
            dbus_connection_read_write(conn_, 200);
            while (DBusMessage* msg = dbus_connection_pop_message(conn_)) {
                if (dbus_message_is_signal(msg, kPropsIface, "PropertiesChanged") ||
                    dbus_message_is_signal(msg, kMprisPlayerIface, "Seeked")) {
                    has_event = true;
                } else if (dbus_message_is_signal(msg, "org.freedesktop.DBus", "NameOwnerChanged")) {
                    const char* name = nullptr;
                    if (dbus_message_get_args(msg, nullptr, DBUS_TYPE_STRING, &name, DBUS_TYPE_INVALID) &&
                        name && std::string_view(name).rfind(kMprisPrefix, 0) == 0) {
                        has_event = true;
                    }
                }
                dbus_message_unref(msg);
            }
        }
        if (has_event && on_state_) {
            std::string snap = build_current_snapshot();
            on_state_(std::move(snap));
        }
    }
}
