#include "smtc.hpp"
#include "json_util.hpp"

#include <windows.h>
#include <wincrypt.h>

#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Storage.Streams.h>

#include <algorithm>
#include <cctype>
#include <chrono>
#include <vector>

namespace winrt_ctrl = winrt::Windows::Media::Control;
namespace winrt_streams = winrt::Windows::Storage::Streams;

namespace {

std::string hstring_to_utf8(winrt::hstring const& hs) {
    if (hs.empty()) return {};
    int needed = WideCharToMultiByte(CP_UTF8, 0, hs.c_str(), static_cast<int>(hs.size()),
                                     nullptr, 0, nullptr, nullptr);
    if (needed <= 0) return {};
    std::string out(static_cast<size_t>(needed), '\0');
    WideCharToMultiByte(CP_UTF8, 0, hs.c_str(), static_cast<int>(hs.size()),
                        out.data(), needed, nullptr, nullptr);
    return out;
}

std::string to_lower_ascii(std::string_view s) {
    std::string out;
    out.reserve(s.size());
    for (unsigned char c : s) out.push_back(static_cast<char>(std::tolower(c)));
    return out;
}

const char* playback_status_str(winrt_ctrl::GlobalSystemMediaTransportControlsSessionPlaybackStatus st) {
    using St = winrt_ctrl::GlobalSystemMediaTransportControlsSessionPlaybackStatus;
    switch (st) {
        case St::Playing:  return "playing";
        case St::Paused:   return "paused";
        case St::Stopped:  return "stopped";
        case St::Changing: return "paused";
        default:           return "idle";
    }
}

// 实时读取 Thumbnail 并编码为 Data URI；返回后调用方推完即释放，不在本地常驻缓存。
std::string read_thumbnail_data_uri(winrt_streams::IRandomAccessStreamReference const& thumb_ref) {
    if (!thumb_ref) return {};
    try {
        auto stream = thumb_ref.OpenReadAsync().get();
        if (!stream) return {};
        uint64_t raw_size = stream.Size();
        // 安全上限 2MB，兼容高清专辑封面同时防止极端大图撑爆内存
        if (raw_size == 0 || raw_size > 2u * 1024u * 1024u) return {};

        stream.Seek(0);
        std::vector<uint8_t> bytes;
        bytes.reserve(static_cast<size_t>(raw_size));

        winrt_streams::Buffer chunk_buf(static_cast<uint32_t>(std::min<uint64_t>(raw_size, 65536u)));
        while (bytes.size() < raw_size) {
            uint32_t want = static_cast<uint32_t>(std::min<uint64_t>(raw_size - bytes.size(), chunk_buf.Capacity()));
            auto read_buf = stream.ReadAsync(chunk_buf, want, winrt_streams::InputStreamOptions::None).get();
            uint32_t got = read_buf.Length();
            if (got == 0) break;
            size_t prev = bytes.size();
            bytes.resize(prev + got);
            auto reader = winrt_streams::DataReader::FromBuffer(read_buf);
            reader.ReadBytes(winrt::array_view<uint8_t>(bytes.data() + prev, bytes.data() + prev + got));
        }
        uint32_t len = static_cast<uint32_t>(bytes.size());
        if (len == 0) return {};

        // 优先依据魔数精确识别单一 MIME（Windows WinRT ContentType 可能返回 "image/jpeg,image/jpe,image/jpg" 逗号列表，会破坏 data URI）
        std::string mime;
        if (len >= 4 && bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47) {
            mime = "image/png";
        } else if (len >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF) {
            mime = "image/jpeg";
        } else if (len >= 12 && bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F' &&
                   bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P') {
            mime = "image/webp";
        } else if (len >= 4 && bytes[0] == 'G' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == '8') {
            mime = "image/gif";
        } else if (len >= 2 && bytes[0] == 'B' && bytes[1] == 'M') {
            mime = "image/bmp";
        } else {
            mime = hstring_to_utf8(stream.ContentType());
            size_t sep = mime.find_first_of(",;");
            if (sep != std::string::npos) mime.resize(sep);
            if (mime.empty() || mime.rfind("image/", 0) != 0) mime = "image/jpeg";
        }

        DWORD b64_len = 0;
        DWORD flags = CRYPT_STRING_BASE64 | CRYPT_STRING_NOCRLF;
        if (!CryptBinaryToStringA(bytes.data(), len, flags, nullptr, &b64_len) || b64_len == 0) {
            return {};
        }

        std::string data_uri;
        data_uri.reserve(5 + mime.size() + 8 + b64_len);
        data_uri.append("data:");
        data_uri.append(mime);
        data_uri.append(";base64,");
        size_t prefix_len = data_uri.size();
        data_uri.resize(prefix_len + b64_len);
        if (!CryptBinaryToStringA(bytes.data(), len, flags, data_uri.data() + prefix_len, &b64_len)) {
            return {};
        }
        while (!data_uri.empty() && data_uri.back() == '\0') data_uri.pop_back();
        // 显式清空临时字节缓冲区
        bytes.clear();
        bytes.shrink_to_fit();
        return data_uri;
    } catch (...) {
        return {};
    }
}

} // namespace

SmtcController::SmtcController(StateCallback on_state)
    : on_state_(std::move(on_state)) {}

SmtcController::~SmtcController() {
    stop();
}

bool SmtcController::is_browser_aumid(winrt::hstring const& aumid) {
    auto lower = to_lower_ascii(hstring_to_utf8(aumid));
    static constexpr std::string_view kBrowsers[] = {
        "chrome", "msedge", "edge", "firefox", "brave",
        "opera", "vivaldi", "arc", "waterfox", "zen", "floorp", "librewolf"
    };
    for (auto kw : kBrowsers) {
        if (lower.find(kw) != std::string::npos) return true;
    }
    return false;
}

bool SmtcController::start() {
    try {
        manager_ = SessionManager::RequestAsync().get();
        if (!manager_) return false;

        mgr_current_token_ = manager_.CurrentSessionChanged(
            [this](SessionManager const&, auto const&) {
                request_refresh(true);
            });
        mgr_sessions_token_ = manager_.SessionsChanged(
            [this](SessionManager const&, auto const&) {
                request_refresh(true);
            });

        {
            std::lock_guard<std::mutex> lock(mu_);
            running_ = true;
            rebind_session_locked();
        }
        worker_ = std::thread(&SmtcController::worker_loop, this);
        return true;
    } catch (...) {
        return false;
    }
}

void SmtcController::stop() {
    {
        std::lock_guard<std::mutex> lock(mu_);
        if (!running_) return;
        running_ = false;
    }
    cv_.notify_all();
    if (worker_.joinable()) {
        worker_.join();
    }

    std::lock_guard<std::mutex> lock(mu_);
    detach_session_locked();
    if (manager_) {
        try {
            if (mgr_current_token_) manager_.CurrentSessionChanged(mgr_current_token_);
            if (mgr_sessions_token_) manager_.SessionsChanged(mgr_sessions_token_);
        } catch (...) {}
        mgr_current_token_ = {};
        mgr_sessions_token_ = {};
        manager_ = nullptr;
    }
}

void SmtcController::request_refresh(bool reselect_session) {
    {
        std::lock_guard<std::mutex> lock(mu_);
        if (!running_) return;
        pending_refresh_ = true;
        if (reselect_session) pending_reselect_ = true;
    }
    cv_.notify_one();
}

void SmtcController::detach_session_locked() {
    if (!active_session_) return;
    try {
        if (media_props_token_) active_session_.MediaPropertiesChanged(media_props_token_);
        if (playback_info_token_) active_session_.PlaybackInfoChanged(playback_info_token_);
        if (timeline_token_) active_session_.TimelinePropertiesChanged(timeline_token_);
    } catch (...) {}
    media_props_token_ = {};
    playback_info_token_ = {};
    timeline_token_ = {};
    active_session_ = nullptr;
}

SmtcController::Session SmtcController::pick_best_session_locked() {
    if (!manager_) return nullptr;
    Session cur{nullptr};
    try {
        cur = manager_.GetCurrentSession();
    } catch (...) {
        cur = nullptr;
    }

    using St = winrt_ctrl::GlobalSystemMediaTransportControlsSessionPlaybackStatus;
    bool cur_is_paused_browser = false;
    if (cur) {
        try {
            auto info = cur.GetPlaybackInfo();
            bool playing = info && info.PlaybackStatus() == St::Playing;
            if (is_browser_aumid(cur.SourceAppUserModelId()) && !playing) {
                cur_is_paused_browser = true;
            }
        } catch (...) {}
    }

    // 若当前活跃会话为空，或当前是已暂停的浏览器自身（如刚暂停博客塞壬唱片），
    // 优先遍历 GetSessions() 查找其他本地音乐播放器会话（正在播放 > 暂停），避免读到博客自己。
    if (!cur || cur_is_paused_browser) {
        Session playing_native{nullptr};
        Session paused_native{nullptr};
        try {
            auto sessions = manager_.GetSessions();
            for (auto const& s : sessions) {
                if (!s) continue;
                if (is_browser_aumid(s.SourceAppUserModelId())) continue;
                auto info = s.GetPlaybackInfo();
                if (!info) continue;
                auto st = info.PlaybackStatus();
                if (st == St::Playing && !playing_native) {
                    playing_native = s;
                } else if ((st == St::Paused || st == St::Changing || st == St::Opened) && !paused_native) {
                    paused_native = s;
                }
            }
        } catch (...) {}

        if (playing_native) return playing_native;
        if (paused_native) return paused_native;
    }
    return cur;
}

void SmtcController::rebind_session_locked() {
    Session best = pick_best_session_locked();
    if (best == active_session_) return;

    detach_session_locked();
    active_session_ = best;
    if (!active_session_) return;

    try {
        media_props_token_ = active_session_.MediaPropertiesChanged(
            [this](Session const&, auto const&) {
                request_refresh(false);
            });
        playback_info_token_ = active_session_.PlaybackInfoChanged(
            [this](Session const&, auto const&) {
                // 播放态变化时重新择优，防止浏览器暂停后仍占用焦点
                request_refresh(true);
            });
        timeline_token_ = active_session_.TimelinePropertiesChanged(
            [this](Session const&, auto const&) {
                request_refresh(false);
            });
    } catch (...) {
        detach_session_locked();
    }
}

std::string SmtcController::snapshot_session(Session const& session) {
    if (!session) {
        return json_util::build_smtc_payload("idle", "", "", "", "", 0.0, 0.0);
    }

    std::string status = "idle";
    std::string title;
    std::string artist;
    std::string album;
    std::string cover;
    double position = 0.0;
    double duration = 0.0;

    try {
        if (auto info = session.GetPlaybackInfo()) {
            status = playback_status_str(info.PlaybackStatus());
        }
    } catch (...) {}

    try {
        if (auto tl = session.GetTimelineProperties()) {
            auto to_sec = [](winrt::Windows::Foundation::TimeSpan ts) -> double {
                return std::chrono::duration<double>(ts).count();
            };
            double start_s = to_sec(tl.StartTime());
            double end_s = to_sec(tl.EndTime());
            double pos_s = to_sec(tl.Position());
            if (end_s > start_s) {
                duration = end_s - start_s;
                position = std::clamp(pos_s - start_s, 0.0, duration);
            } else if (pos_s > 0.0) {
                position = pos_s;
            }
        }
    } catch (...) {}

    try {
        auto props = session.TryGetMediaPropertiesAsync().get();
        if (props) {
            title = hstring_to_utf8(props.Title());
            artist = hstring_to_utf8(props.Artist());
            album = hstring_to_utf8(props.AlbumTitle());
            cover = read_thumbnail_data_uri(props.Thumbnail());
        }
    } catch (...) {}

    std::string json = json_util::build_smtc_payload(status, title, artist, album, cover, position, duration);
    // 封面 Base64 拼入 JSON 后立即释放局部字符串，不驻留缓存
    cover.clear();
    cover.shrink_to_fit();
    return json;
}

std::string SmtcController::build_current_snapshot() {
    Session session{nullptr};
    {
        std::lock_guard<std::mutex> lock(mu_);
        rebind_session_locked();
        session = active_session_;
    }
    return snapshot_session(session);
}

void SmtcController::worker_loop() {
    winrt::init_apartment(winrt::apartment_type::multi_threaded);
    while (true) {
        Session session{nullptr};
        {
            std::unique_lock<std::mutex> lock(mu_);
            cv_.wait(lock, [this] { return !running_ || pending_refresh_; });
            if (!running_) break;

            bool reselect = pending_reselect_;
            pending_refresh_ = false;
            pending_reselect_ = false;

            if (reselect) {
                rebind_session_locked();
            }
            session = active_session_;
        }

        // 在锁外执行 WinRT 异步读取与封面编码，避免阻塞回调线程
        std::string payload = snapshot_session(session);
        if (on_state_) {
            on_state_(std::move(payload));
        }
        // 推送完毕后主动修剪工作集，保持极低常驻内存
        SetProcessWorkingSetSize(GetCurrentProcess(), static_cast<SIZE_T>(-1), static_cast<SIZE_T>(-1));
    }
}

void SmtcController::handle_command(std::string_view cmd) {
    Session session{nullptr};
    {
        std::lock_guard<std::mutex> lock(mu_);
        if (!active_session_) rebind_session_locked();
        session = active_session_;
    }
    if (!session) return;

    try {
        if (cmd == "toggle") {
            session.TryTogglePlayPauseAsync();
        } else if (cmd == "next") {
            session.TrySkipNextAsync();
        } else if (cmd == "prev") {
            session.TrySkipPreviousAsync();
        }
    } catch (...) {}
}
