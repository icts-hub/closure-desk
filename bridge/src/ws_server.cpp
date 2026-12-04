#include "ws_server.hpp"

#include <ws2tcpip.h>
#include <windows.h>
#include <bcrypt.h>
#include <wincrypt.h>

#include <algorithm>
#include <cctype>
#include <cstring>

#ifndef BLOG_ALLOWED_ORIGIN
#define BLOG_ALLOWED_ORIGIN "https://icts-blog.pages.dev"
#endif

namespace {

bool iequals(std::string_view a, std::string_view b) {
    if (a.size() != b.size()) return false;
    for (size_t i = 0; i < a.size(); ++i) {
        if (std::tolower(static_cast<unsigned char>(a[i])) !=
            std::tolower(static_cast<unsigned char>(b[i]))) {
            return false;
        }
    }
    return true;
}

std::string_view trim_sv(std::string_view s) {
    while (!s.empty() && (s.front() == ' ' || s.front() == '\t' || s.front() == '\r' || s.front() == '\n')) {
        s.remove_prefix(1);
    }
    while (!s.empty() && (s.back() == ' ' || s.back() == '\t' || s.back() == '\r' || s.back() == '\n')) {
        s.remove_suffix(1);
    }
    return s;
}

bool is_loopback_origin(std::string_view origin, std::string_view prefix) {
    if (origin.size() < prefix.size()) return false;
    if (!iequals(origin.substr(0, prefix.size()), prefix)) return false;
    if (origin.size() == prefix.size()) return true;
    if (origin[prefix.size()] != ':') return false;
    auto port_part = origin.substr(prefix.size() + 1);
    if (port_part.empty() || port_part.size() > 5) return false;
    for (char c : port_part) {
        if (c < '0' || c > '9') return false;
    }
    return true;
}

} // namespace

WsServer::WsServer(
    uint16_t port,
    CommandCallback on_command,
    ConnCountCallback on_conn_count,
    InitialPayloadProvider initial_payload
)
    : port_(port)
    , on_command_(std::move(on_command))
    , on_conn_count_(std::move(on_conn_count))
    , initial_payload_(std::move(initial_payload)) {}

WsServer::~WsServer() {
    stop();
}

bool WsServer::start() {
    WSADATA wsa{};
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) {
        return false;
    }

    listen_sock_ = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (listen_sock_ == INVALID_SOCKET) {
        WSACleanup();
        return false;
    }

    int opt = 1;
    setsockopt(listen_sock_, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char*>(&opt), sizeof(opt));

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_port = htons(port_);
    inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr);

    if (bind(listen_sock_, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) == SOCKET_ERROR ||
        listen(listen_sock_, 8) == SOCKET_ERROR) {
        closesocket(listen_sock_);
        listen_sock_ = INVALID_SOCKET;
        WSACleanup();
        return false;
    }

    running_.store(true, std::memory_order_release);
    accept_thread_ = std::thread(&WsServer::accept_loop, this);
    return true;
}

void WsServer::stop() {
    if (!running_.exchange(false, std::memory_order_acq_rel)) {
        return;
    }
    if (listen_sock_ != INVALID_SOCKET) {
        closesocket(listen_sock_);
        listen_sock_ = INVALID_SOCKET;
    }
    {
        std::lock_guard<std::mutex> lock(clients_mu_);
        for (SOCKET s : clients_) {
            shutdown(s, SD_BOTH);
            closesocket(s);
        }
        clients_.clear();
    }
    if (accept_thread_.joinable()) {
        accept_thread_.join();
    }
    WSACleanup();
}

void WsServer::accept_loop() {
    while (running_.load(std::memory_order_acquire)) {
        SOCKET client = accept(listen_sock_, nullptr, nullptr);
        if (client == INVALID_SOCKET) {
            if (!running_.load(std::memory_order_acquire)) break;
            continue;
        }
        int nodelay = 1;
        setsockopt(client, IPPROTO_TCP, TCP_NODELAY, reinterpret_cast<const char*>(&nodelay), sizeof(nodelay));
        std::thread(&WsServer::handle_client, this, client).detach();
    }
}

bool WsServer::is_origin_allowed(std::string_view origin) {
    if (origin.empty()) return false;
    if (iequals(origin, BLOG_ALLOWED_ORIGIN)) return true;
    if (is_loopback_origin(origin, "http://localhost")) return true;
    if (is_loopback_origin(origin, "http://127.0.0.1")) return true;
    return false;
}

bool WsServer::compute_accept_key(std::string_view ws_key, std::string& out_accept) {
    static constexpr std::string_view kGuid = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    std::string combined;
    combined.reserve(ws_key.size() + kGuid.size());
    combined.append(ws_key);
    combined.append(kGuid);

    BCRYPT_ALG_HANDLE alg = nullptr;
    BCRYPT_HASH_HANDLE hash = nullptr;
    BYTE digest[20]{};

    bool ok = false;
    if (BCryptOpenAlgorithmProvider(&alg, BCRYPT_SHA1_ALGORITHM, nullptr, 0) >= 0) {
        if (BCryptCreateHash(alg, &hash, nullptr, 0, nullptr, 0, 0) >= 0) {
            if (BCryptHashData(hash, reinterpret_cast<PUCHAR>(combined.data()),
                               static_cast<ULONG>(combined.size()), 0) >= 0 &&
                BCryptFinishHash(hash, digest, sizeof(digest), 0) >= 0) {
                DWORD b64_len = 0;
                DWORD flags = CRYPT_STRING_BASE64 | CRYPT_STRING_NOCRLF;
                if (CryptBinaryToStringA(digest, sizeof(digest), flags, nullptr, &b64_len) && b64_len > 0) {
                    out_accept.resize(b64_len);
                    if (CryptBinaryToStringA(digest, sizeof(digest), flags, out_accept.data(), &b64_len)) {
                        while (!out_accept.empty() && out_accept.back() == '\0') out_accept.pop_back();
                        ok = true;
                    }
                }
            }
            BCryptDestroyHash(hash);
        }
        BCryptCloseAlgorithmProvider(alg, 0);
    }
    return ok;
}

bool WsServer::perform_handshake(SOCKET sock) {
    DWORD timeout_ms = 3000;
    setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout_ms), sizeof(timeout_ms));

    std::string req;
    req.reserve(1024);
    char buf[1024];
    while (req.find("\r\n\r\n") == std::string::npos) {
        int n = recv(sock, buf, sizeof(buf), 0);
        if (n <= 0) return false;
        req.append(buf, static_cast<size_t>(n));
        if (req.size() > 8192) return false;
    }

    // 取消握手阶段短超时，后续进入长连接阻塞读
    DWORD zero_timeout = 0;
    setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&zero_timeout), sizeof(zero_timeout));

    std::string_view sv(req);
    size_t first_crlf = sv.find("\r\n");
    if (first_crlf == std::string_view::npos) return false;
    if (sv.substr(0, 4) != "GET ") return false;

    std::string_view ws_key;
    std::string_view origin;
    bool has_upgrade_ws = false;

    size_t pos = first_crlf + 2;
    while (pos < sv.size()) {
        size_t eol = sv.find("\r\n", pos);
        if (eol == std::string_view::npos || eol == pos) break;
        std::string_view line = sv.substr(pos, eol - pos);
        size_t colon = line.find(':');
        if (colon != std::string_view::npos) {
            auto name = trim_sv(line.substr(0, colon));
            auto val = trim_sv(line.substr(colon + 1));
            if (iequals(name, "Sec-WebSocket-Key")) ws_key = val;
            else if (iequals(name, "Origin")) origin = val;
            else if (iequals(name, "Upgrade") && iequals(val, "websocket")) has_upgrade_ws = true;
        }
        pos = eol + 2;
    }

    if (!is_origin_allowed(origin)) {
        static constexpr char kForbidden[] =
            "HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
        send_all(sock, kForbidden, sizeof(kForbidden) - 1);
        return false;
    }

    if (!has_upgrade_ws || ws_key.empty()) {
        static constexpr char kBadReq[] =
            "HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
        send_all(sock, kBadReq, sizeof(kBadReq) - 1);
        return false;
    }

    std::string accept_key;
    if (!compute_accept_key(ws_key, accept_key)) return false;

    std::string resp;
    resp.reserve(200);
    resp.append("HTTP/1.1 101 Switching Protocols\r\n");
    resp.append("Upgrade: websocket\r\n");
    resp.append("Connection: Upgrade\r\n");
    resp.append("Sec-WebSocket-Accept: ");
    resp.append(accept_key);
    resp.append("\r\n\r\n");
    return send_all(sock, resp.data(), resp.size());
}

bool WsServer::send_all(SOCKET sock, const char* data, size_t len) {
    size_t sent = 0;
    while (sent < len) {
        int n = send(sock, data + sent, static_cast<int>(std::min<size_t>(len - sent, 65536)), 0);
        if (n <= 0) return false;
        sent += static_cast<size_t>(n);
    }
    return true;
}

bool WsServer::recv_exact(SOCKET sock, char* buf, size_t len) {
    size_t got = 0;
    while (got < len) {
        int n = recv(sock, buf + got, static_cast<int>(len - got), 0);
        if (n <= 0) return false;
        got += static_cast<size_t>(n);
    }
    return true;
}

bool WsServer::send_frame(SOCKET sock, uint8_t opcode, const char* data, size_t len) {
    uint8_t header[10];
    size_t hlen = 0;
    header[0] = static_cast<uint8_t>(0x80u | (opcode & 0x0Fu));
    if (len <= 125) {
        header[1] = static_cast<uint8_t>(len);
        hlen = 2;
    } else if (len <= 65535) {
        header[1] = 126;
        header[2] = static_cast<uint8_t>((len >> 8) & 0xFFu);
        header[3] = static_cast<uint8_t>(len & 0xFFu);
        hlen = 4;
    } else {
        header[1] = 127;
        uint64_t l64 = static_cast<uint64_t>(len);
        for (int i = 0; i < 8; ++i) {
            header[2 + i] = static_cast<uint8_t>((l64 >> (56 - i * 8)) & 0xFFu);
        }
        hlen = 10;
    }
    if (!send_all(sock, reinterpret_cast<const char*>(header), hlen)) return false;
    if (len > 0 && !send_all(sock, data, len)) return false;
    return true;
}

void WsServer::remove_client(SOCKET sock) {
    std::lock_guard<std::mutex> lock(clients_mu_);
    auto it = std::find(clients_.begin(), clients_.end(), sock);
    if (it != clients_.end()) {
        clients_.erase(it);
    }
}

void WsServer::broadcast_text(std::string_view payload) {
    std::lock_guard<std::mutex> lock(clients_mu_);
    for (auto it = clients_.begin(); it != clients_.end();) {
        if (!send_frame(*it, 0x1, payload.data(), payload.size())) {
            shutdown(*it, SD_BOTH);
            it = clients_.erase(it);
        } else {
            ++it;
        }
    }
}

void WsServer::handle_client(SOCKET sock) {
    if (!perform_handshake(sock)) {
        closesocket(sock);
        return;
    }

    {
        std::lock_guard<std::mutex> lock(clients_mu_);
        clients_.push_back(sock);
    }
    int cnt = active_conns_.fetch_add(1, std::memory_order_acq_rel) + 1;
    if (on_conn_count_) on_conn_count_(cnt);

    // 建连后立即推送一次当前 SMTC 快照（含按需生成的封面，推完即释放）
    if (initial_payload_) {
        std::string snap = initial_payload_();
        if (!snap.empty()) {
            std::lock_guard<std::mutex> lock(clients_mu_);
            send_frame(sock, 0x1, snap.data(), snap.size());
        }
    }

    // 读取 RFC 6455 帧
    while (running_.load(std::memory_order_acquire)) {
        uint8_t hdr[2]{};
        if (!recv_exact(sock, reinterpret_cast<char*>(hdr), 2)) break;

        uint8_t opcode = hdr[0] & 0x0Fu;
        bool masked = (hdr[1] & 0x80u) != 0;
        uint64_t plen = hdr[1] & 0x7Fu;

        if (plen == 126) {
            uint8_t ext[2]{};
            if (!recv_exact(sock, reinterpret_cast<char*>(ext), 2)) break;
            plen = (static_cast<uint64_t>(ext[0]) << 8) | ext[1];
        } else if (plen == 127) {
            uint8_t ext[8]{};
            if (!recv_exact(sock, reinterpret_cast<char*>(ext), 8)) break;
            plen = 0;
            for (int i = 0; i < 8; ++i) plen = (plen << 8) | ext[i];
        }

        // 前端仅发送极短控制指令，限制最大帧 4KB 防止异常内存占用
        if (plen > 4096) break;

        uint8_t mask_key[4]{};
        if (masked) {
            if (!recv_exact(sock, reinterpret_cast<char*>(mask_key), 4)) break;
        }

        std::string payload(static_cast<size_t>(plen), '\0');
        if (plen > 0 && !recv_exact(sock, payload.data(), static_cast<size_t>(plen))) break;

        if (masked) {
            for (size_t i = 0; i < payload.size(); ++i) {
                payload[i] = static_cast<char>(static_cast<uint8_t>(payload[i]) ^ mask_key[i % 4]);
            }
        }

        if (opcode == 0x8) {
            std::lock_guard<std::mutex> lock(clients_mu_);
            send_frame(sock, 0x8, nullptr, 0);
            break;
        } else if (opcode == 0x9) {
            std::lock_guard<std::mutex> lock(clients_mu_);
            send_frame(sock, 0xA, payload.data(), payload.size());
        } else if (opcode == 0x1) {
            auto cmd = trim_sv(payload);
            if (!cmd.empty() && on_command_) {
                on_command_(cmd);
            }
        }
    }

    remove_client(sock);
    closesocket(sock);
    int left = active_conns_.fetch_sub(1, std::memory_order_acq_rel) - 1;
    if (on_conn_count_) on_conn_count_(left);
}
